import type {
  EntitlementEvaluation,
  EntitlementUsageCategory,
  FinoraDeploymentMode,
} from "@finora/shared";
import { parseFinoraMode } from "../env.js";
import { AppError } from "../services/portfolioService.js";
import {
  EntitlementRegistry,
  defaultEntitlementRegistry,
} from "./entitlementRegistry.js";

export interface PolicyCheckParams {
  providerCode: string;
  usageCategory: EntitlementUsageCategory;
  instrumentScope?: string;
  now?: Date;
}

/**
 * Centralized server-side policy guard enforcing all six MF-1 entitlement categories
 * and server-controlled FINORA_MODE ("local" | "public") with fail-closed semantics.
 */
export class MarketDataPolicyGuard {
  private readonly registry: EntitlementRegistry;
  private readonly modeResolver: () => FinoraDeploymentMode;

  constructor(
    registry: EntitlementRegistry = defaultEntitlementRegistry,
    modeResolver: () => FinoraDeploymentMode = () => parseFinoraMode(),
  ) {
    this.registry = registry;
    this.modeResolver = modeResolver;
  }

  getDeploymentMode(): FinoraDeploymentMode {
    return this.modeResolver();
  }

  getDisplayCategory(mode = this.getDeploymentMode()): EntitlementUsageCategory {
    return mode === "public" ? "public_display" : "personal_local_display";
  }

  /**
   * Evaluate entitlement fail-closed. Any unexpected evaluation error denies access.
   */
  authorize(params: PolicyCheckParams): EntitlementEvaluation {
    let mode: FinoraDeploymentMode = "public";
    try {
      mode = this.modeResolver();
      return this.registry.evaluate({
        providerCode: params.providerCode,
        usageCategory: params.usageCategory,
        deploymentMode: mode,
        instrumentScope: params.instrumentScope,
        now: params.now,
      });
    } catch (err) {
      return {
        providerCode: params.providerCode,
        instrumentScope: params.instrumentScope ?? "*",
        usageCategory: params.usageCategory,
        deploymentMode: mode,
        permitted: false,
        effectiveStatus: "UNKNOWN",
        isExpired: false,
        reason:
          err instanceof Error
            ? `Policy evaluation failed closed: ${err.message}`
            : "Policy evaluation failed closed.",
        termsReference: null,
        reviewedAt: null,
        expiresAt: null,
      };
    }
  }

  /**
   * Assert permission or throw HTTP 403 AppError.
   */
  assertAuthorized(params: PolicyCheckParams): EntitlementEvaluation {
    const evaluation = this.authorize(params);
    if (!evaluation.permitted) {
      throw new AppError(
        `ENTITLEMENT_DENIED: Market data access denied for ${evaluation.providerCode} (${evaluation.usageCategory}, mode=${evaluation.deploymentMode}): ${evaluation.reason}`,
        403,
      );
    }
    return evaluation;
  }

  authorizeDisplay(
    providerCode: string,
    instrumentScope = "*",
    now?: Date,
  ): EntitlementEvaluation {
    const mode = this.getDeploymentMode();
    return this.authorize({
      providerCode,
      usageCategory: this.getDisplayCategory(mode),
      instrumentScope,
      now,
    });
  }

  authorizeStorage(
    providerCode: string,
    instrumentScope = "*",
    now?: Date,
  ): EntitlementEvaluation {
    return this.authorize({
      providerCode,
      usageCategory: "storage_historical_retention",
      instrumentScope,
      now,
    });
  }

  authorizeAnalytics(
    providerCode: string,
    instrumentScope = "*",
    now?: Date,
  ): EntitlementEvaluation {
    return this.authorize({
      providerCode,
      usageCategory: "derived_calculations_analytics",
      instrumentScope,
      now,
    });
  }

  authorizePaperTrading(
    providerCode: string,
    instrumentScope = "*",
    now?: Date,
  ): EntitlementEvaluation {
    return this.authorize({
      providerCode,
      usageCategory: "paper_trading_usage",
      instrumentScope,
      now,
    });
  }

  authorizeRedistribution(
    providerCode: string,
    instrumentScope = "*",
    now?: Date,
  ): EntitlementEvaluation {
    return this.authorize({
      providerCode,
      usageCategory: "redistribution_export",
      instrumentScope,
      now,
    });
  }
}

export const defaultPolicyGuard = new MarketDataPolicyGuard();

const NON_PROVIDER_PRICE_SOURCES = new Set(["illustrative_seed", "synthetic_test"]);

const PROVENANCE_ASSET_CLASS_TO_SCOPE: Record<string, string> = {
  mutual_fund: "MUTUAL_FUND",
  equity: "NSE_EQUITY",
  index: "INDEX",
  etf: "ETF",
  reit: "REIT",
  invit: "InvIT",
  gold: "GOLD",
  bonds: "BONDS",
  ppf: "PPF",
  fixed_deposit: "FIXED_DEPOSIT",
  gsec: "GSEC",
};

export type ProvenanceUsageRequirement = "display" | EntitlementUsageCategory;

export interface InstrumentProvenanceInput {
  priceSource: string | null | undefined;
  assetClass: string;
  exchange?: string | null;
  amfiSchemeCode?: string | null;
}

export interface InstrumentProvenanceResult {
  permitted: boolean;
  isProviderBacked: boolean;
  providerCode: string | null;
  instrumentScope: string | null;
  valuationStatus: "VERIFIED" | "ILLUSTRATIVE" | "RESTRICTED" | "UNAVAILABLE";
  reason: string;
}

/**
 * Authoritatively evaluate an instrument's price provenance and required entitlements.
 * Fails closed for missing, malformed, conflicting, or unknown provider attribution.
 */
export function evaluateInstrumentProvenance(
  instrument: InstrumentProvenanceInput,
  requiredUsages: readonly ProvenanceUsageRequirement[] = ["display"],
  policyGuard: MarketDataPolicyGuard = defaultPolicyGuard,
): InstrumentProvenanceResult {
  const rawSource = (instrument.priceSource ?? "").trim();
  if (!rawSource) {
    return {
      permitted: false,
      isProviderBacked: false,
      providerCode: null,
      instrumentScope: null,
      valuationStatus: "UNAVAILABLE",
      reason: "Missing instrument priceSource provenance.",
    };
  }

  const exchangeUpper = (instrument.exchange ?? "").trim().toUpperCase();
  const hasAmfiScheme = Boolean(
    instrument.amfiSchemeCode && instrument.amfiSchemeCode.trim().length > 0,
  );
  const lowerSource = rawSource.toLowerCase();
  const upperSource = rawSource.toUpperCase();

  if (NON_PROVIDER_PRICE_SOURCES.has(lowerSource)) {
    if (hasAmfiScheme || exchangeUpper === "AMFI") {
      return {
        permitted: false,
        isProviderBacked: true,
        providerCode: "AMFI",
        instrumentScope: null,
        valuationStatus: "RESTRICTED",
        reason: `Conflicting provider attribution: priceSource "${rawSource}" conflicts with AMFI exchange/scheme metadata.`,
      };
    }
    return {
      permitted: true,
      isProviderBacked: false,
      providerCode: null,
      instrumentScope: null,
      valuationStatus: "ILLUSTRATIVE",
      reason: "Non-provider-backed illustrative/synthetic reference price.",
    };
  }

  if ((hasAmfiScheme || exchangeUpper === "AMFI") && upperSource !== "AMFI") {
    return {
      permitted: false,
      isProviderBacked: true,
      providerCode: upperSource,
      instrumentScope: null,
      valuationStatus: "RESTRICTED",
      reason: `Conflicting provider attribution: priceSource "${upperSource}" conflicts with AMFI metadata.`,
    };
  }

  const scope = PROVENANCE_ASSET_CLASS_TO_SCOPE[(instrument.assetClass ?? "").trim().toLowerCase()];
  if (!scope) {
    return {
      permitted: false,
      isProviderBacked: true,
      providerCode: upperSource,
      instrumentScope: null,
      valuationStatus: "UNAVAILABLE",
      reason: `Unrecognized instrument assetClass "${instrument.assetClass}".`,
    };
  }

  for (const req of requiredUsages) {
    const evalResult =
      req === "display"
        ? policyGuard.authorizeDisplay(upperSource, scope)
        : policyGuard.authorize({
            providerCode: upperSource,
            usageCategory: req,
            instrumentScope: scope,
          });
    if (!evalResult.permitted) {
      return {
        permitted: false,
        isProviderBacked: true,
        providerCode: upperSource,
        instrumentScope: scope,
        valuationStatus: "RESTRICTED",
        reason: evalResult.reason,
      };
    }
  }

  return {
    permitted: true,
    isProviderBacked: true,
    providerCode: upperSource,
    instrumentScope: scope,
    valuationStatus: "VERIFIED",
    reason: "Authorized provider-backed instrument reference price.",
  };
}

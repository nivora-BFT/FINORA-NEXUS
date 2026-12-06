import type {
  EntitlementEvaluation,
  EntitlementRecord,
  EntitlementUsageCategory,
  FinoraDeploymentMode,
} from "@finora/shared";

export const ALL_ENTITLEMENT_CATEGORIES: readonly EntitlementUsageCategory[] = [
  "personal_local_display",
  "public_display",
  "storage_historical_retention",
  "derived_calculations_analytics",
  "paper_trading_usage",
  "redistribution_export",
] as const;

const REVIEWED_DATE = "2026-12-05T00:00:00.000Z";

/**
 * Baseline six-part entitlement registry.
 * Unknown or unverified permissions remain DENIED/UNKNOWN (fail-closed).
 */
export const DEFAULT_ENTITLEMENT_RECORDS: readonly EntitlementRecord[] = [
  // ── AMFI (NAVAll.txt) ──
  {
    providerCode: "AMFI",
    instrumentScope: "MUTUAL_FUND",
    usageCategory: "personal_local_display",
    status: "ALLOWED",
    termsReference: "docs/DATA_SOURCE_LICENSING_REGISTER.md (AMFI NAVAll.txt)",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "Permitted for personal, non-commercial local display only.",
  },
  {
    providerCode: "AMFI",
    instrumentScope: "MUTUAL_FUND",
    usageCategory: "public_display",
    status: "UNKNOWN",
    termsReference: "docs/DATA_SOURCE_LICENSING_REGISTER.md (AMFI commercial clearance unresolved)",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "Public/multi-user display requires explicit commercial clearance; fail-closed.",
  },
  {
    providerCode: "AMFI",
    instrumentScope: "MUTUAL_FUND",
    usageCategory: "storage_historical_retention",
    status: "ALLOWED",
    termsReference: "docs/DATA_SOURCE_LICENSING_REGISTER.md (Personal/local archive)",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "Allowed for personal/local historical NAV tracking only.",
  },
  {
    providerCode: "AMFI",
    instrumentScope: "MUTUAL_FUND",
    usageCategory: "derived_calculations_analytics",
    status: "ALLOWED",
    termsReference: "docs/DATA_SOURCE_LICENSING_REGISTER.md (Personal portfolio analytics)",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "Allowed for personal/local deterministic analytics.",
  },
  {
    providerCode: "AMFI",
    instrumentScope: "MUTUAL_FUND",
    usageCategory: "paper_trading_usage",
    status: "ALLOWED",
    termsReference: "docs/DATA_SOURCE_LICENSING_REGISTER.md (Personal paper simulation)",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "Allowed for personal/local non-commercial paper simulation only.",
  },
  {
    providerCode: "AMFI",
    instrumentScope: "MUTUAL_FUND",
    usageCategory: "redistribution_export",
    status: "DENIED",
    termsReference: "docs/DATA_SOURCE_LICENSING_REGISTER.md (Not Cleared for Commercial Redistribution)",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "Commercial or public redistribution of AMFI NAVAll data is not cleared.",
  },

  // ── UPSTOX (Personal Broker API) ──
  {
    providerCode: "UPSTOX",
    instrumentScope: "*",
    usageCategory: "personal_local_display",
    status: "ALLOWED",
    termsReference: "Upstox API v2/v3 Developer Terms (account holder private terminal)",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "Restricted strictly to the credential owner's private local terminal.",
  },
  {
    providerCode: "UPSTOX",
    instrumentScope: "*",
    usageCategory: "public_display",
    status: "DENIED",
    termsReference: "Upstox API Usage Policy",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "Prohibited from displaying market data to other users, even on free platforms.",
  },
  {
    providerCode: "UPSTOX",
    instrumentScope: "*",
    usageCategory: "storage_historical_retention",
    status: "ALLOWED",
    termsReference: "Upstox API v2/v3 Developer Terms",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "Allowed for account holder's private research only.",
  },
  {
    providerCode: "UPSTOX",
    instrumentScope: "*",
    usageCategory: "derived_calculations_analytics",
    status: "ALLOWED",
    termsReference: "Upstox API v2/v3 Developer Terms",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "Allowed for account holder's private analytics only.",
  },
  {
    providerCode: "UPSTOX",
    instrumentScope: "*",
    usageCategory: "paper_trading_usage",
    status: "DENIED",
    termsReference: "Upstox API Usage Policy",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "Upstox terms prohibit using its market data on paper-trading platforms.",
  },
  {
    providerCode: "UPSTOX",
    instrumentScope: "*",
    usageCategory: "redistribution_export",
    status: "DENIED",
    termsReference: "Upstox API Usage Policy",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "Redistribution or export to third parties is strictly prohibited.",
  },

  // ── TRUEDATA (Free Workspace has NO API access) ──
  ...ALL_ENTITLEMENT_CATEGORIES.map((cat) => ({
    providerCode: "TRUEDATA",
    instrumentScope: "*",
    usageCategory: cat,
    status: "DENIED" as const,
    termsReference: "TrueData Free Workspace Plan Terms",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "TrueData Free Workspace provides web/Sheets UI only; API access is not included at ₹0.",
  })),

  // ── NSE_OFFICIAL & BSE_OFFICIAL (Paid/Agreement Required) ──
  ...(["NSE_OFFICIAL", "BSE_OFFICIAL"] as const).flatMap((code) =>
    ALL_ENTITLEMENT_CATEGORIES.map((cat) => ({
      providerCode: code,
      instrumentScope: "*",
      usageCategory: cat,
      status: "DENIED" as const,
      termsReference: `${code} Data Vendor & Dissemination Agreement`,
      reviewedAt: REVIEWED_DATE,
      expiresAt: null,
      restrictionReason: "Requires executed exchange data license and fee schedule.",
    })),
  ),

  // ── SYNTHETIC_TEST (Isolated test fixture adapter only) ──
  {
    providerCode: "SYNTHETIC_TEST",
    instrumentScope: "*",
    usageCategory: "personal_local_display",
    status: "ALLOWED",
    termsReference: "Internal synthetic unit/integration test fixture",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "Allowed exclusively for isolated automated testing; never real market data.",
  },
  {
    providerCode: "SYNTHETIC_TEST",
    instrumentScope: "*",
    usageCategory: "public_display",
    status: "DENIED",
    termsReference: "FINORA Financial Integrity Policy",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "Synthetic test prices must never be displayed as public market data.",
  },
  {
    providerCode: "SYNTHETIC_TEST",
    instrumentScope: "*",
    usageCategory: "derived_calculations_analytics",
    status: "ALLOWED",
    termsReference: "Internal synthetic unit/integration test fixture",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "Allowed for isolated quant/pipeline verification tests only.",
  },
  {
    providerCode: "SYNTHETIC_TEST",
    instrumentScope: "*",
    usageCategory: "redistribution_export",
    status: "DENIED",
    termsReference: "FINORA Financial Integrity Policy",
    reviewedAt: REVIEWED_DATE,
    expiresAt: null,
    restrictionReason: "Synthetic fixtures cannot be redistributed as market feeds.",
  },
];

export class EntitlementRegistry {
  private records: EntitlementRecord[];

  constructor(records: readonly EntitlementRecord[] = DEFAULT_ENTITLEMENT_RECORDS) {
    this.records = [...records];
  }

  /**
   * Look up all matching entitlement records (exact instrumentScope first, then "*").
   */
  findMatchingRecords(
    providerCode: string,
    usageCategory: EntitlementUsageCategory,
    instrumentScope = "*",
  ): EntitlementRecord[] {
    const code = providerCode.trim().toUpperCase();
    const scope = instrumentScope.trim().toUpperCase();

    const exact = this.records.filter(
      (r) =>
        r.providerCode.toUpperCase() === code &&
        r.usageCategory === usageCategory &&
        r.instrumentScope.toUpperCase() === scope,
    );
    if (exact.length > 0) return exact;

    return this.records.filter(
      (r) =>
        r.providerCode.toUpperCase() === code &&
        r.usageCategory === usageCategory &&
        r.instrumentScope === "*",
    );
  }

  /**
   * Look up the most specific entitlement record (exact instrumentScope first, then "*").
   */
  findRecord(
    providerCode: string,
    usageCategory: EntitlementUsageCategory,
    instrumentScope = "*",
  ): EntitlementRecord | null {
    return this.findMatchingRecords(providerCode, usageCategory, instrumentScope)[0] ?? null;
  }

  /**
   * Fail-closed entitlement evaluation.
   * Unknown, missing, conflicting, expired, or unparseable records are ALWAYS denied.
   */
  evaluate(params: {
    providerCode: string;
    usageCategory: EntitlementUsageCategory;
    deploymentMode: FinoraDeploymentMode;
    instrumentScope?: string;
    now?: Date;
  }): EntitlementEvaluation {
    const scope = params.instrumentScope ?? "*";
    const now = params.now ?? new Date();
    const matches = this.findMatchingRecords(params.providerCode, params.usageCategory, scope);

    if (matches.length === 0) {
      return {
        providerCode: params.providerCode,
        instrumentScope: scope,
        usageCategory: params.usageCategory,
        deploymentMode: params.deploymentMode,
        permitted: false,
        effectiveStatus: "UNKNOWN",
        isExpired: false,
        reason: "No verified entitlement record found; fail-closed denial.",
        termsReference: null,
        reviewedAt: null,
        expiresAt: null,
      };
    }

    // Order-independent conflict check: if multiple matching records exist and disagree
    // (or any matching record is not ALLOWED), fail closed.
    if (matches.length > 1) {
      const hasDenial = matches.some((m) => m.status === "DENIED");
      const hasNonAllowed = matches.some((m) => m.status !== "ALLOWED");
      const distinctStatuses = new Set(matches.map((m) => m.status));
      if (hasNonAllowed || distinctStatuses.size > 1) {
        const ref = matches.find((m) => m.status !== "ALLOWED") ?? matches[0];
        return {
          providerCode: ref.providerCode,
          instrumentScope: ref.instrumentScope,
          usageCategory: params.usageCategory,
          deploymentMode: params.deploymentMode,
          permitted: false,
          effectiveStatus: hasDenial ? "DENIED" : "UNKNOWN",
          isExpired: false,
          reason: "Conflicting entitlement records detected; fail-closed denial.",
          termsReference: ref.termsReference,
          reviewedAt: ref.reviewedAt,
          expiresAt: ref.expiresAt,
        };
      }
    }

    const record = matches[0];

    // Validate evidence (termsReference) & review/expiry timestamps strictly
    if (!record.termsReference || record.termsReference.trim().length === 0) {
      return {
        providerCode: record.providerCode,
        instrumentScope: record.instrumentScope,
        usageCategory: params.usageCategory,
        deploymentMode: params.deploymentMode,
        permitted: false,
        effectiveStatus: "UNKNOWN",
        isExpired: false,
        reason: "Missing or empty termsReference evidence; fail-closed denial.",
        termsReference: record.termsReference ?? null,
        reviewedAt: record.reviewedAt,
        expiresAt: record.expiresAt,
      };
    }

    // Validate review & expiry timestamps strictly
    const reviewedMs = Date.parse(record.reviewedAt);
    if (Number.isNaN(reviewedMs)) {
      return {
        providerCode: record.providerCode,
        instrumentScope: record.instrumentScope,
        usageCategory: params.usageCategory,
        deploymentMode: params.deploymentMode,
        permitted: false,
        effectiveStatus: "UNKNOWN",
        isExpired: true,
        reason: "Invalid reviewedAt timestamp; fail-closed denial.",
        termsReference: record.termsReference,
        reviewedAt: record.reviewedAt,
        expiresAt: record.expiresAt,
      };
    }

    let isExpired = false;
    if (record.expiresAt !== null) {
      const expMs = Date.parse(record.expiresAt);
      if (Number.isNaN(expMs) || expMs <= now.getTime()) {
        isExpired = true;
      }
    }

    if (isExpired) {
      return {
        providerCode: record.providerCode,
        instrumentScope: record.instrumentScope,
        usageCategory: params.usageCategory,
        deploymentMode: params.deploymentMode,
        permitted: false,
        effectiveStatus: "DENIED",
        isExpired: true,
        reason: "Entitlement evidence has expired and requires re-review.",
        termsReference: record.termsReference,
        reviewedAt: record.reviewedAt,
        expiresAt: record.expiresAt,
      };
    }

    if (record.status !== "ALLOWED") {
      return {
        providerCode: record.providerCode,
        instrumentScope: record.instrumentScope,
        usageCategory: params.usageCategory,
        deploymentMode: params.deploymentMode,
        permitted: false,
        effectiveStatus: record.status,
        isExpired: false,
        reason: record.restrictionReason,
        termsReference: record.termsReference,
        reviewedAt: record.reviewedAt,
        expiresAt: record.expiresAt,
      };
    }

    // Public deployment mode must ALSO verify public_display permission and disallow personal-only categories
    if (params.deploymentMode === "public") {
      if (params.usageCategory === "personal_local_display") {
        return {
          providerCode: record.providerCode,
          instrumentScope: record.instrumentScope,
          usageCategory: params.usageCategory,
          deploymentMode: params.deploymentMode,
          permitted: false,
          effectiveStatus: "DENIED",
          isExpired: false,
          reason: "personal_local_display is not permitted in public deployment mode.",
          termsReference: record.termsReference,
          reviewedAt: record.reviewedAt,
          expiresAt: record.expiresAt,
        };
      }

      if (params.usageCategory !== "public_display") {
        const pubCheck = this.evaluate({
          providerCode: params.providerCode,
          usageCategory: "public_display",
          deploymentMode: "public",
          instrumentScope: scope,
          now,
        });
        if (!pubCheck.permitted) {
          return {
            providerCode: record.providerCode,
            instrumentScope: record.instrumentScope,
            usageCategory: params.usageCategory,
            deploymentMode: params.deploymentMode,
            permitted: false,
            effectiveStatus: pubCheck.effectiveStatus,
            isExpired: pubCheck.isExpired,
            reason: `Public mode denied because public_display is ${pubCheck.effectiveStatus}: ${pubCheck.reason}`,
            termsReference: pubCheck.termsReference,
            reviewedAt: pubCheck.reviewedAt,
            expiresAt: pubCheck.expiresAt,
          };
        }
      }
    }

    return {
      providerCode: record.providerCode,
      instrumentScope: record.instrumentScope,
      usageCategory: params.usageCategory,
      deploymentMode: params.deploymentMode,
      permitted: true,
      effectiveStatus: "ALLOWED",
      isExpired: false,
      reason: record.restrictionReason,
      termsReference: record.termsReference,
      reviewedAt: record.reviewedAt,
      expiresAt: record.expiresAt,
    };
  }

  listRecords(providerCode?: string): EntitlementRecord[] {
    if (!providerCode) return [...this.records];
    const code = providerCode.trim().toUpperCase();
    return this.records.filter((r) => r.providerCode.toUpperCase() === code);
  }
}

export const defaultEntitlementRegistry = new EntitlementRegistry();

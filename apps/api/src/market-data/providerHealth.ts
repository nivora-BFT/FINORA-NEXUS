import type {
  MarketFeedFreshness,
  ProviderAvailabilityStatus,
  ProviderCapabilities,
} from "@finora/shared";
import type { DelayedMarketFeedProvider } from "./feedProvider.js";
import type { MarketDataPolicyGuard } from "./policyGuard.js";

export interface ProviderHealthState {
  providerCode: string;
  providerName: string;
  configured: boolean;
  availabilityStatus: ProviderAvailabilityStatus;
  licensedForCurrentMode: boolean;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastFailureReason: string | null;
  capabilities: ProviderCapabilities;
  dataFreshness: MarketFeedFreshness | null;
}

/**
 * Safe provider health & availability tracker.
 * Never activates external feeds and never implies licensing clearance.
 */
export class ProviderHealthMonitor {
  private states = new Map<string, ProviderHealthState>();

  async checkProvider(
    provider: DelayedMarketFeedProvider,
    policyGuard: MarketDataPolicyGuard,
    instrumentScope = "*",
    now = new Date(),
  ): Promise<ProviderHealthState> {
    const code = provider.metadata.sourceId.toUpperCase();
    const prev = this.states.get(code);
    const displayEval = policyGuard.authorizeDisplay(code, instrumentScope, now);
    const nowIso = now.toISOString();

    let availabilityStatus: ProviderAvailabilityStatus = "UNAVAILABLE_NOT_CONFIGURED";
    let lastSuccessAt = prev?.lastSuccessAt ?? null;
    let lastFailureAt = prev?.lastFailureAt ?? null;
    let lastFailureReason = prev?.lastFailureReason ?? null;

    if (!displayEval.permitted) {
      availabilityStatus = "DISABLED_BY_ENTITLEMENT";
      lastFailureAt = nowIso;
      lastFailureReason = displayEval.reason;
    } else {
      try {
        availabilityStatus = await provider.getAvailabilityStatus();
        if (availabilityStatus === "READY") {
          lastSuccessAt = nowIso;
        } else {
          lastFailureAt = nowIso;
          lastFailureReason = `Provider reported status: ${availabilityStatus}`;
        }
      } catch (err) {
        availabilityStatus = "DEGRADED";
        lastFailureAt = nowIso;
        lastFailureReason = err instanceof Error ? err.message : "Health check error";
      }
    }

    const next: ProviderHealthState = {
      providerCode: code,
      providerName: provider.metadata.providerName,
      configured: availabilityStatus === "READY",
      availabilityStatus,
      licensedForCurrentMode: displayEval.permitted,
      lastSuccessAt,
      lastFailureAt,
      lastFailureReason,
      capabilities: provider.capabilities,
      dataFreshness: availabilityStatus === "READY" ? "DELAYED" : "UNAVAILABLE",
    };

    this.states.set(code, next);
    return next;
  }

  getState(providerCode: string): ProviderHealthState | null {
    return this.states.get(providerCode.trim().toUpperCase()) ?? null;
  }

  listStates(): ProviderHealthState[] {
    return Array.from(this.states.values());
  }
}

export const defaultProviderHealthMonitor = new ProviderHealthMonitor();

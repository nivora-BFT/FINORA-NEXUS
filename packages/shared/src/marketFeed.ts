/**
 * Stage MF-1: Provider-independent Market Feed & Data Entitlement Contracts.
 * Pure TypeScript definitions shared across backend, quant, and frontend workspaces.
 */

export type FinoraDeploymentMode = "local" | "public";

export type EntitlementUsageCategory =
  | "personal_local_display"
  | "public_display"
  | "storage_historical_retention"
  | "derived_calculations_analytics"
  | "paper_trading_usage"
  | "redistribution_export";

export type EntitlementDecisionStatus = "ALLOWED" | "DENIED" | "UNKNOWN";

export type MarketDataClassification =
  | "VERIFIED_DELAYED"
  | "VERIFIED_EOD"
  | "VERIFIED_DAILY_NAV"
  | "VERIFIED_PERSONAL_LIVE"
  | "SYNTHETIC_TEST"
  | "UNAVAILABLE";

export type MarketFeedFreshness =
  | "FRESH"
  | "DELAYED"
  | "STALE"
  | "MARKET_CLOSED"
  | "NAV_PENDING"
  | "UNAVAILABLE";

export type FeedValidationStatus =
  | "VALID"
  | "REJECTED_MISSING_TIMESTAMP"
  | "REJECTED_UNKNOWN_SOURCE"
  | "REJECTED_INVALID_VALUE";

export type MarketSessionPhase = "PRE_OPEN" | "OPEN" | "POST_CLOSE" | "CLOSED";

export interface MarketSessionStatus {
  exchange: string;
  phase: MarketSessionPhase;
  isOpen: boolean;
  checkedAt: string;
  timezone: "Asia/Kolkata";
  note: string;
}

export interface DataSourceMetadata {
  sourceId: string;
  providerName: string;
  attributionText: string;
  termsReference: string;
  commercialCleared: boolean;
  personalNonCommercialOnly: boolean;
}

export interface ProviderCapabilities {
  supportsInstrumentSearch: boolean;
  supportsLatestQuote: boolean;
  supportsHistoricalCandles: boolean;
  supportedCandleIntervals: ("1d" | "15m" | "5m" | "1m")[];
  maxDelayMinutes: number | null;
  requiresCredentials: boolean;
}

export type ProviderAvailabilityStatus =
  | "READY"
  | "UNAVAILABLE_NOT_CONFIGURED"
  | "DISABLED_BY_ENTITLEMENT"
  | "DEGRADED";

export interface MarketFeedInstrument {
  instrumentId: string;
  symbol: string;
  name: string;
  exchange: string;
  assetClass: string;
  currency: "INR";
  isin?: string | null;
  externalToken?: string | null;
  sourceId: string;
}

export interface NormalizedMarketQuote {
  instrumentId: string;
  symbol: string;
  exchange: string;
  currency: "INR";
  price: number | null;
  previousClose: number | null;
  change: number | null;
  changePct: number | null;
  volume: number | null;
  sourceId: string;
  sourceTimestamp: string | null;
  retrievalTimestamp: string;
  dataClassification: MarketDataClassification;
  delayMinutes: number | null;
  validationStatus: FeedValidationStatus;
  freshnessStatus: MarketFeedFreshness;
  isSyntheticTestData?: boolean;
  reasonIfUnavailable?: string | null;
}

export interface NormalizedOhlcvCandle {
  instrumentId: string;
  symbol: string;
  currency: "INR";
  interval: "1d" | "15m" | "5m" | "1m";
  candleTimestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  sourceId: string;
  sourceTimestamp: string;
  retrievalTimestamp: string;
  dataClassification: MarketDataClassification;
  delayMinutes: number | null;
  validationStatus: FeedValidationStatus;
  freshnessStatus: MarketFeedFreshness;
  isSyntheticTestData?: boolean;
}

export interface EntitlementRecord {
  providerCode: string;
  instrumentScope: string; // e.g. "*" | "MUTUAL_FUND" | "NSE_EQUITY"
  usageCategory: EntitlementUsageCategory;
  status: EntitlementDecisionStatus;
  termsReference: string;
  reviewedAt: string; // ISO timestamp
  expiresAt: string | null; // ISO timestamp or null if no fixed expiry
  restrictionReason: string;
}

export interface EntitlementEvaluation {
  providerCode: string;
  instrumentScope: string;
  usageCategory: EntitlementUsageCategory;
  deploymentMode: FinoraDeploymentMode;
  permitted: boolean;
  effectiveStatus: EntitlementDecisionStatus;
  isExpired: boolean;
  reason: string;
  termsReference: string | null;
  reviewedAt: string | null;
  expiresAt: string | null;
}

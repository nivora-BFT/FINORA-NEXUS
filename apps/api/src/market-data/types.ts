import type { DataFreshnessStatus } from "@finora/shared";

export type PriceType = "DAILY_NAV" | "EOD_CLOSE" | "INDEX_CLOSE";

export interface NormalizedPriceObservation {
  externalId: string; // e.g. AMFI Scheme Code
  schemeName: string;
  priceDate: string;  // ISO YYYY-MM-DD
  price: number;
  currency: "INR";
  priceType: PriceType;
  sourceReference: string;
  sourceTimestamp: Date | null;
}

export interface InvalidObservation {
  rawIdentifier: string;
  reason: string;
}

export interface ParsedFeedResult {
  totalRows: number;
  observations: NormalizedPriceObservation[];
  invalidRows: InvalidObservation[];
}

export interface MarketDataProviderAdapter {
  readonly providerCode: string;
  readonly providerName: string;
  readonly baseUrl: string;
  readonly dataType: PriceType;
  readonly updateFrequency: string;
  readonly commercialPermitted: boolean;
  readonly licenseNotes: string;
  fetchAndParse(): Promise<ParsedFeedResult>;
}

export interface IngestionSummary {
  jobId: string;
  providerCode: string;
  status: "SUCCESS" | "PARTIAL_SUCCESS" | "FAILED";
  totalRows: number;
  matchedCount: number;
  insertedCount: number;
  duplicateCount: number;
  invalidCount: number;
  unmatchedCount: number;
  errorMessage: string | null;
}

export type { DataFreshnessStatus };

import { z } from "zod";
import type {
  MarketFeedFreshness,
  NormalizedMarketQuote,
  NormalizedOhlcvCandle,
} from "@finora/shared";

/**
 * Strict ISO-8601 datetime validator. Rejects empty, malformed, or unparseable timestamps.
 */
export const isoTimestampSchema = z
  .string()
  .trim()
  .min(10)
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: "Invalid ISO timestamp",
  });

export const marketDataClassificationSchema = z.enum([
  "VERIFIED_DELAYED",
  "VERIFIED_EOD",
  "VERIFIED_DAILY_NAV",
  "VERIFIED_PERSONAL_LIVE",
  "SYNTHETIC_TEST",
  "UNAVAILABLE",
]);

export const marketFeedFreshnessSchema = z.enum([
  "FRESH",
  "DELAYED",
  "STALE",
  "MARKET_CLOSED",
  "NAV_PENDING",
  "UNAVAILABLE",
]);

export const feedValidationStatusSchema = z.enum([
  "VALID",
  "REJECTED_MISSING_TIMESTAMP",
  "REJECTED_UNKNOWN_SOURCE",
  "REJECTED_INVALID_VALUE",
]);

export const entitlementUsageCategorySchema = z.enum([
  "personal_local_display",
  "public_display",
  "storage_historical_retention",
  "derived_calculations_analytics",
  "paper_trading_usage",
  "redistribution_export",
]);

export const entitlementDecisionStatusSchema = z.enum(["ALLOWED", "DENIED", "UNKNOWN"]);

export const dataSourceMetadataSchema = z.object({
  sourceId: z.string().trim().min(1).max(64),
  providerName: z.string().trim().min(1).max(160),
  attributionText: z.string().trim().min(1).max(300),
  termsReference: z.string().trim().min(1).max(300),
  commercialCleared: z.boolean(),
  personalNonCommercialOnly: z.boolean(),
});

export const marketFeedInstrumentSchema = z.object({
  instrumentId: z.string().trim().min(1),
  symbol: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(200),
  exchange: z.string().trim().min(1).max(32),
  assetClass: z.string().trim().min(1).max(32),
  currency: z.literal("INR"),
  isin: z.string().trim().max(24).nullable().optional(),
  externalToken: z.string().trim().max(80).nullable().optional(),
  sourceId: z.string().trim().min(1).max(64),
});

export const normalizedMarketQuoteSchema = z.object({
  instrumentId: z.string().trim().min(1),
  symbol: z.string().trim().min(1).max(40),
  exchange: z.string().trim().min(1).max(32),
  currency: z.literal("INR"),
  price: z.number().finite().positive().nullable(),
  previousClose: z.number().finite().positive().nullable(),
  change: z.number().finite().nullable(),
  changePct: z.number().finite().nullable(),
  volume: z.number().finite().nonnegative().nullable(),
  sourceId: z.string().trim().min(1).max(64),
  sourceTimestamp: isoTimestampSchema.nullable(),
  retrievalTimestamp: isoTimestampSchema,
  dataClassification: marketDataClassificationSchema,
  delayMinutes: z.number().int().nonnegative().nullable(),
  validationStatus: feedValidationStatusSchema,
  freshnessStatus: marketFeedFreshnessSchema,
  isSyntheticTestData: z.boolean().optional(),
  reasonIfUnavailable: z.string().max(300).nullable().optional(),
});

export const normalizedOhlcvCandleSchema = z
  .object({
    instrumentId: z.string().trim().min(1),
    symbol: z.string().trim().min(1).max(40),
    currency: z.literal("INR"),
    interval: z.enum(["1d", "15m", "5m", "1m"]),
    candleTimestamp: isoTimestampSchema,
    open: z.number().finite().positive(),
    high: z.number().finite().positive(),
    low: z.number().finite().positive(),
    close: z.number().finite().positive(),
    volume: z.number().finite().nonnegative(),
    sourceId: z.string().trim().min(1).max(64),
    sourceTimestamp: isoTimestampSchema,
    retrievalTimestamp: isoTimestampSchema,
    dataClassification: marketDataClassificationSchema,
    delayMinutes: z.number().int().nonnegative().nullable(),
    validationStatus: feedValidationStatusSchema,
    freshnessStatus: marketFeedFreshnessSchema,
    isSyntheticTestData: z.boolean().optional(),
  })
  .refine((c) => c.high >= c.low && c.high >= c.open && c.high >= c.close && c.low <= c.open && c.low <= c.close, {
    message: "Invalid OHLC relationship: high/low bounds violated",
  });

export const MAX_FUTURE_CLOCK_SKEW_MS = 60_000;

/**
 * Validate a raw quote observation against strict Stage MF-1 rules.
 * Never treats missing timestamps, invalid supplied retrieval timestamps, future timestamps (>60s),
 * unknown sources, or non-positive prices as verified data.
 */
export function validateQuoteObservation(
  raw: {
    instrumentId: string;
    symbol: string;
    exchange: string;
    price: number | null;
    previousClose?: number | null;
    volume?: number | null;
    sourceId?: string | null;
    sourceTimestamp?: string | null;
    retrievalTimestamp?: string | null;
    dataClassification: NormalizedMarketQuote["dataClassification"];
    delayMinutes?: number | null;
    isSyntheticTestData?: boolean;
  },
  knownSourceIds: ReadonlySet<string>,
  now = new Date(),
): NormalizedMarketQuote {
  const hasExplicitRetrieval =
    raw.retrievalTimestamp !== undefined && raw.retrievalTimestamp !== null;
  const retrievalValid =
    !hasExplicitRetrieval ||
    (raw.retrievalTimestamp!.trim().length >= 10 &&
      !Number.isNaN(Date.parse(raw.retrievalTimestamp!)));
  const retrievalTimestamp = hasExplicitRetrieval && retrievalValid
    ? raw.retrievalTimestamp!
    : now.toISOString();

  const sourceId = (raw.sourceId ?? "").trim();
  if (!sourceId || !knownSourceIds.has(sourceId)) {
    return {
      instrumentId: raw.instrumentId,
      symbol: raw.symbol,
      exchange: raw.exchange,
      currency: "INR",
      price: null,
      previousClose: null,
      change: null,
      changePct: null,
      volume: null,
      sourceId: sourceId || "UNKNOWN",
      sourceTimestamp: null,
      retrievalTimestamp,
      dataClassification: "UNAVAILABLE",
      delayMinutes: null,
      validationStatus: "REJECTED_UNKNOWN_SOURCE",
      freshnessStatus: "UNAVAILABLE",
      isSyntheticTestData: raw.isSyntheticTestData,
      reasonIfUnavailable: `Unknown or unregistered data source: ${sourceId || "(empty)"}`,
    };
  }

  if (!retrievalValid) {
    return {
      instrumentId: raw.instrumentId,
      symbol: raw.symbol,
      exchange: raw.exchange,
      currency: "INR",
      price: null,
      previousClose: null,
      change: null,
      changePct: null,
      volume: null,
      sourceId,
      sourceTimestamp: null,
      retrievalTimestamp: now.toISOString(),
      dataClassification: "UNAVAILABLE",
      delayMinutes: null,
      validationStatus: "REJECTED_MISSING_TIMESTAMP",
      freshnessStatus: "UNAVAILABLE",
      isSyntheticTestData: raw.isSyntheticTestData,
      reasonIfUnavailable: "Invalid explicitly supplied retrievalTimestamp; cannot verify observation.",
    };
  }

  if (!raw.sourceTimestamp || raw.sourceTimestamp.trim().length < 10 || Number.isNaN(Date.parse(raw.sourceTimestamp))) {
    return {
      instrumentId: raw.instrumentId,
      symbol: raw.symbol,
      exchange: raw.exchange,
      currency: "INR",
      price: null,
      previousClose: null,
      change: null,
      changePct: null,
      volume: null,
      sourceId,
      sourceTimestamp: null,
      retrievalTimestamp,
      dataClassification: "UNAVAILABLE",
      delayMinutes: null,
      validationStatus: "REJECTED_MISSING_TIMESTAMP",
      freshnessStatus: "UNAVAILABLE",
      isSyntheticTestData: raw.isSyntheticTestData,
      reasonIfUnavailable: "Missing or invalid sourceTimestamp; cannot verify observation.",
    };
  }

  const srcMs = Date.parse(raw.sourceTimestamp);
  if (srcMs - now.getTime() > MAX_FUTURE_CLOCK_SKEW_MS) {
    return {
      instrumentId: raw.instrumentId,
      symbol: raw.symbol,
      exchange: raw.exchange,
      currency: "INR",
      price: null,
      previousClose: null,
      change: null,
      changePct: null,
      volume: null,
      sourceId,
      sourceTimestamp: raw.sourceTimestamp,
      retrievalTimestamp,
      dataClassification: "UNAVAILABLE",
      delayMinutes: null,
      validationStatus: "REJECTED_INVALID_VALUE",
      freshnessStatus: "UNAVAILABLE",
      isSyntheticTestData: raw.isSyntheticTestData,
      reasonIfUnavailable: "Future sourceTimestamp exceeds 60-second clock-skew tolerance.",
    };
  }

  if (raw.price === null || !Number.isFinite(raw.price) || raw.price <= 0) {
    return {
      instrumentId: raw.instrumentId,
      symbol: raw.symbol,
      exchange: raw.exchange,
      currency: "INR",
      price: null,
      previousClose: null,
      change: null,
      changePct: null,
      volume: null,
      sourceId,
      sourceTimestamp: raw.sourceTimestamp,
      retrievalTimestamp,
      dataClassification: "UNAVAILABLE",
      delayMinutes: null,
      validationStatus: "REJECTED_INVALID_VALUE",
      freshnessStatus: "UNAVAILABLE",
      isSyntheticTestData: raw.isSyntheticTestData,
      reasonIfUnavailable: "Price must be a finite positive number.",
    };
  }

  const prev =
    raw.previousClose != null && Number.isFinite(raw.previousClose) && raw.previousClose > 0
      ? raw.previousClose
      : null;
  const change = prev !== null ? Number((raw.price - prev).toFixed(4)) : null;
  const changePct = prev !== null ? Number((((raw.price - prev) / prev) * 100).toFixed(2)) : null;

  const ageMinutes = (now.getTime() - Date.parse(raw.sourceTimestamp)) / 60_000;
  let freshnessStatus: MarketFeedFreshness = "FRESH";
  if (raw.dataClassification === "VERIFIED_DELAYED") {
    freshnessStatus = ageMinutes > 60 ? "STALE" : "DELAYED";
  } else if (raw.dataClassification === "VERIFIED_EOD" || raw.dataClassification === "VERIFIED_DAILY_NAV") {
    freshnessStatus = ageMinutes > 4 * 24 * 60 ? "STALE" : "FRESH";
  } else if (ageMinutes > 15) {
    freshnessStatus = "STALE";
  }

  const candidate: NormalizedMarketQuote = {
    instrumentId: raw.instrumentId,
    symbol: raw.symbol,
    exchange: raw.exchange,
    currency: "INR",
    price: raw.price,
    previousClose: prev,
    change,
    changePct,
    volume: raw.volume ?? null,
    sourceId,
    sourceTimestamp: raw.sourceTimestamp,
    retrievalTimestamp,
    dataClassification: raw.dataClassification,
    delayMinutes: raw.delayMinutes ?? null,
    validationStatus: "VALID",
    freshnessStatus,
    isSyntheticTestData: raw.isSyntheticTestData,
    reasonIfUnavailable: null,
  };

  normalizedMarketQuoteSchema.parse(candidate);
  return candidate;
}

/**
 * Validate an OHLCV candle strictly against Zod bounds.
 */
export function validateCandleObservation(
  raw: Omit<NormalizedOhlcvCandle, "validationStatus" | "freshnessStatus" | "currency">,
  knownSourceIds: ReadonlySet<string>,
  now = new Date(),
): { valid: true; candle: NormalizedOhlcvCandle } | { valid: false; status: "REJECTED_UNKNOWN_SOURCE" | "REJECTED_MISSING_TIMESTAMP" | "REJECTED_INVALID_VALUE"; reason: string } {
  if (!raw.sourceId || !knownSourceIds.has(raw.sourceId.trim())) {
    return { valid: false, status: "REJECTED_UNKNOWN_SOURCE", reason: `Unknown sourceId: ${raw.sourceId}` };
  }
  if (
    !raw.sourceTimestamp ||
    raw.sourceTimestamp.trim().length < 10 ||
    Number.isNaN(Date.parse(raw.sourceTimestamp)) ||
    !raw.candleTimestamp ||
    raw.candleTimestamp.trim().length < 10 ||
    Number.isNaN(Date.parse(raw.candleTimestamp)) ||
    !raw.retrievalTimestamp ||
    raw.retrievalTimestamp.trim().length < 10 ||
    Number.isNaN(Date.parse(raw.retrievalTimestamp))
  ) {
    return { valid: false, status: "REJECTED_MISSING_TIMESTAMP", reason: "Missing or invalid candle, source, or retrieval timestamp" };
  }

  if (Date.parse(raw.sourceTimestamp) - now.getTime() > MAX_FUTURE_CLOCK_SKEW_MS) {
    return {
      valid: false,
      status: "REJECTED_INVALID_VALUE",
      reason: "Future sourceTimestamp exceeds 60-second clock-skew tolerance",
    };
  }

  const candidate: NormalizedOhlcvCandle = {
    ...raw,
    currency: "INR",
    validationStatus: "VALID",
    freshnessStatus: raw.dataClassification === "VERIFIED_DELAYED" ? "DELAYED" : "FRESH",
  };

  const parsed = normalizedOhlcvCandleSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      valid: false,
      status: "REJECTED_INVALID_VALUE",
      reason: parsed.error.issues.map((i) => i.message).join("; "),
    };
  }
  return { valid: true, candle: parsed.data };
}

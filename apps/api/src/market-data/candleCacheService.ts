import { and, desc, eq } from "drizzle-orm";
import type {
  MarketFeedFreshness,
  NormalizedOhlcvCandle,
} from "@finora/shared";
import { db } from "../db/index.js";
import { instrumentCandles } from "../db/schema.js";
import { validateCandleObservation } from "./contracts.js";
import { MarketDataPolicyGuard, defaultPolicyGuard } from "./policyGuard.js";
import { AppError } from "../services/portfolioService.js";

const ASSET_CLASS_TO_SCOPE: Record<string, string> = {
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

/**
 * Derive authoritative entitlement scope from server-side instrument assetClass.
 * Rejects unrecognized asset classes fail-closed.
 */
export function resolveInstrumentScopeFromAssetClass(assetClass: string): string {
  const key = assetClass.trim().toLowerCase();
  const mapped = ASSET_CLASS_TO_SCOPE[key];
  if (!mapped) {
    throw new AppError(`ENTITLEMENT_DENIED: Unrecognized instrument assetClass "${assetClass}"`, 403);
  }
  return mapped;
}

export interface CachedCandleReadResult {
  providerCode: string;
  instrumentId: string;
  interval: "1d" | "15m" | "5m" | "1m";
  candles: NormalizedOhlcvCandle[];
  freshness: MarketFeedFreshness;
  attribution: string;
}

/**
 * Policy-enforced delayed-candle cache backed by `instrument_candles`.
 * Enforces `storage_historical_retention` before writing or serving cached candles.
 */
export class CandleCacheService {
  private readonly policyGuard: MarketDataPolicyGuard;

  constructor(policyGuard: MarketDataPolicyGuard = defaultPolicyGuard) {
    this.policyGuard = policyGuard;
  }

  async storeCandles(params: {
    providerCode: string;
    instrumentId: string;
    instrumentScope?: string;
    candles: Omit<NormalizedOhlcvCandle, "validationStatus" | "freshnessStatus" | "currency">[];
    knownSources?: ReadonlySet<string>;
    now?: Date;
  }): Promise<{ insertedCount: number; rejectedCount: number }> {
    const code = params.providerCode.trim().toUpperCase();
    const now = params.now ?? new Date();

    // Enforce storage_historical_retention BEFORE any write
    this.policyGuard.assertAuthorized({
      providerCode: code,
      usageCategory: "storage_historical_retention",
      instrumentScope: params.instrumentScope,
      now,
    });

    const known = params.knownSources ?? new Set([code]);
    let insertedCount = 0;
    let rejectedCount = 0;

    for (const raw of params.candles) {
      if (raw.sourceId.trim().toUpperCase() !== code) {
        rejectedCount += 1;
        continue;
      }

      const validated = validateCandleObservation(raw, known, now);
      if (!validated.valid) {
        rejectedCount += 1;
        continue;
      }

      const res = await db
        .insert(instrumentCandles)
        .values({
          instrumentId: params.instrumentId,
          providerCode: code,
          interval: validated.candle.interval,
          candleTime: new Date(validated.candle.candleTimestamp),
          open: validated.candle.open.toFixed(4),
          high: validated.candle.high.toFixed(4),
          low: validated.candle.low.toFixed(4),
          close: validated.candle.close.toFixed(4),
          volume: String(Math.round(validated.candle.volume)),
        })
        .onConflictDoNothing({
          target: [
            instrumentCandles.instrumentId,
            instrumentCandles.providerCode,
            instrumentCandles.interval,
            instrumentCandles.candleTime,
          ],
        })
        .returning({ id: instrumentCandles.id });

      if (res.length > 0) insertedCount += 1;
    }

    return { insertedCount, rejectedCount };
  }

  async getCachedCandles(params: {
    providerCode: string;
    instrumentId: string;
    symbol: string;
    interval: "1d" | "15m" | "5m" | "1m";
    instrumentScope?: string;
    maxFreshAgeMinutes?: number;
    limit?: number;
    now?: Date;
  }): Promise<CachedCandleReadResult> {
    const code = params.providerCode.trim().toUpperCase();
    const now = params.now ?? new Date();
    const maxAgeMin = params.maxFreshAgeMinutes ?? (params.interval === "1d" ? 2880 : 60);

    // Enforce BOTH storage_historical_retention AND current-mode display entitlement
    this.policyGuard.assertAuthorized({
      providerCode: code,
      usageCategory: "storage_historical_retention",
      instrumentScope: params.instrumentScope,
      now,
    });
    this.policyGuard.assertAuthorized({
      providerCode: code,
      usageCategory: this.policyGuard.getDisplayCategory(),
      instrumentScope: params.instrumentScope,
      now,
    });

    const rows = await db
      .select()
      .from(instrumentCandles)
      .where(
        and(
          eq(instrumentCandles.instrumentId, params.instrumentId),
          eq(instrumentCandles.providerCode, code),
          eq(instrumentCandles.interval, params.interval),
        ),
      )
      .orderBy(desc(instrumentCandles.candleTime))
      .limit(params.limit ?? 100);

    if (rows.length === 0) {
      return {
        providerCode: code,
        instrumentId: params.instrumentId,
        interval: params.interval,
        candles: [],
        freshness: "UNAVAILABLE",
        attribution: `Source: ${code} (no cached candles available)`,
      };
    }

    const candles: NormalizedOhlcvCandle[] = rows.map((r) => {
      const candleTs = r.candleTime.toISOString();
      const ageMin = (now.getTime() - r.candleTime.getTime()) / 60_000;
      const freshness: MarketFeedFreshness =
        ageMin > maxAgeMin ? "STALE" : params.interval === "1d" ? "FRESH" : "DELAYED";

      return {
        instrumentId: r.instrumentId,
        symbol: params.symbol,
        currency: "INR",
        interval: params.interval,
        candleTimestamp: candleTs,
        open: Number(r.open),
        high: Number(r.high),
        low: Number(r.low),
        close: Number(r.close),
        volume: Number(r.volume),
        sourceId: code,
        sourceTimestamp: candleTs,
        retrievalTimestamp: r.createdAt.toISOString(),
        dataClassification: code === "SYNTHETIC_TEST" ? "SYNTHETIC_TEST" : "VERIFIED_DELAYED",
        delayMinutes: params.interval === "1d" ? null : 15,
        validationStatus: "VALID",
        freshnessStatus: freshness,
        isSyntheticTestData: code === "SYNTHETIC_TEST",
      };
    });

    const latestFreshness = candles[0]?.freshnessStatus ?? "UNAVAILABLE";

    return {
      providerCode: code,
      instrumentId: params.instrumentId,
      interval: params.interval,
      candles,
      freshness: latestFreshness,
      attribution: `Source: ${code} (cached ${params.interval} observations; delayed/historical)`,
    };
  }
}

export const defaultCandleCacheService = new CandleCacheService();

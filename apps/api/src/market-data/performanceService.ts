import { asc, eq, inArray } from "drizzle-orm";
import type { PortfolioPerformanceResponse } from "@finora/shared";
import {
  absoluteReturn,
  annualizedVolatility,
  maxDrawdown,
  moneyWeightedReturnXirr,
  timeWeightedReturn,
} from "@finora/quant";
import { db } from "../db/index.js";
import {
  instrumentPriceHistory,
  instruments,
  marketDataProviders,
  paperTransactions,
  portfolioValuationSnapshots,
} from "../db/schema.js";
import { resolvePortfolio } from "../services/portfolioService.js";
import { defaultPolicyGuard } from "./policyGuard.js";
import { resolveInstrumentScopeFromAssetClass } from "./candleCacheService.js";

/**
 * Compute genuine historical portfolio valuation & risk metrics.
 * - Uses persisted VERIFIED_MARKET_DATA snapshots or reconstructs holdings
 *   from `paper_transactions` + `instrument_price_history`.
 * - Never applies today's holdings retroactively without transaction reconstruction.
 * - Never fabricates missing historical prices.
 */
export async function getPortfolioPerformanceHistory(
  portfolioId?: string,
  investorId?: string,
): Promise<PortfolioPerformanceResponse> {
  const portfolio = await resolvePortfolio(portfolioId, investorId);

  // 1. Check persisted verified valuation snapshots
  const snapshots = await db
    .select()
    .from(portfolioValuationSnapshots)
    .where(eq(portfolioValuationSnapshots.portfolioId, portfolio.id))
    .orderBy(asc(portfolioValuationSnapshots.snapshotDate));

  const verifiedSnapshots = snapshots.filter(
    (s) => s.valuationBasis === "VERIFIED_MARKET_DATA",
  );

  if (verifiedSnapshots.length >= 2) {
    const series = verifiedSnapshots.map((s) => ({
      date: s.snapshotDate,
      totalValue: Number(s.totalValue),
      holdingsValue: Number(s.holdingsValue),
      cashValue: Number(s.cashValue),
      valuationBasis: s.valuationBasis,
    }));
    const values = series.map((s) => s.totalValue);
    const periodicReturns: number[] = [];
    for (let i = 1; i < values.length; i++) {
      if (values[i - 1] > 0) {
        periodicReturns.push((values[i] - values[i - 1]) / values[i - 1]);
      }
    }

    const absRet = absoluteReturn(values[0], values[values.length - 1]);
    const twr = timeWeightedReturn(periodicReturns);
    const vol = annualizedVolatility(periodicReturns);
    const mdd = maxDrawdown(values);

    const txs = await db
      .select()
      .from(paperTransactions)
      .where(eq(paperTransactions.portfolioId, portfolio.id))
      .orderBy(asc(paperTransactions.executedAt));

    const cashFlows = [
      ...txs.map((t) => ({
        date: t.executedAt.toISOString().slice(0, 10),
        amount: t.side === "BUY" ? -Number(t.netAmount) : Number(t.netAmount),
      })),
      {
        date: series[series.length - 1].date,
        amount: series[series.length - 1].totalValue,
      },
    ];
    const xirr = moneyWeightedReturnXirr(cashFlows);

    return {
      hasVerifiedHistory: true,
      reasonIfUnavailable: null,
      series,
      metrics: {
        absoluteReturnPct: Number((absRet * 100).toFixed(2)),
        timeWeightedReturnPct: twr !== null ? Number((twr * 100).toFixed(2)) : null,
        moneyWeightedXirrPct: xirr !== null ? Number((xirr * 100).toFixed(2)) : null,
        annualizedVolatilityPct: vol !== null ? Number((vol * 100).toFixed(2)) : null,
        maxDrawdownPct: mdd !== null ? Number((mdd * 100).toFixed(2)) : null,
      },
    };
  }

  // 2. Otherwise try reconstructing from paper_transactions + verified instrument_price_history
  const txs = await db
    .select()
    .from(paperTransactions)
    .where(eq(paperTransactions.portfolioId, portfolio.id))
    .orderBy(asc(paperTransactions.executedAt));

  if (txs.length === 0) {
    return {
      hasVerifiedHistory: false,
      reasonIfUnavailable:
        "No transactions or verified valuation snapshots exist for this portfolio.",
      series: [],
      metrics: {
        absoluteReturnPct: null,
        timeWeightedReturnPct: null,
        moneyWeightedXirrPct: null,
        annualizedVolatilityPct: null,
        maxDrawdownPct: null,
      },
    };
  }

  const instIds = Array.from(new Set(txs.map((t) => t.instrumentId)));
  const rawPriceRows = await db
    .select({
      obs: instrumentPriceHistory,
      providerCode: marketDataProviders.code,
      assetClass: instruments.assetClass,
    })
    .from(instrumentPriceHistory)
    .innerJoin(
      marketDataProviders,
      eq(instrumentPriceHistory.providerId, marketDataProviders.id),
    )
    .innerJoin(
      instruments,
      eq(instrumentPriceHistory.instrumentId, instruments.id),
    )
    .where(inArray(instrumentPriceHistory.instrumentId, instIds))
    .orderBy(asc(instrumentPriceHistory.priceDate));

  // Enforce analytics + display entitlements per observation BEFORE any calculation
  const authorizedRows = rawPriceRows.filter((row) => {
    try {
      const scope = resolveInstrumentScopeFromAssetClass(row.assetClass);
      const analyticsOk = defaultPolicyGuard.authorizeAnalytics(
        row.providerCode,
        scope,
      ).permitted;
      const displayOk = defaultPolicyGuard.authorizeDisplay(
        row.providerCode,
        scope,
      ).permitted;
      return analyticsOk && displayOk;
    } catch {
      return false;
    }
  });

  if (rawPriceRows.length > 0 && authorizedRows.length === 0) {
    return {
      hasVerifiedHistory: false,
      reasonIfUnavailable:
        "Verified price history is restricted under the current deployment mode and entitlements.",
      series: [],
      metrics: {
        absoluteReturnPct: null,
        timeWeightedReturnPct: null,
        moneyWeightedXirrPct: null,
        annualizedVolatilityPct: null,
        maxDrawdownPct: null,
      },
    };
  }

  // Group authorized prices by date -> instrumentId -> price
  const pricesByDate = new Map<string, Map<string, number>>();
  for (const row of authorizedRows) {
    if (!pricesByDate.has(row.obs.priceDate)) {
      pricesByDate.set(row.obs.priceDate, new Map());
    }
    pricesByDate.get(row.obs.priceDate)!.set(row.obs.instrumentId, Number(row.obs.price));
  }

  const sortedDates = Array.from(pricesByDate.keys()).sort();
  const series: PortfolioPerformanceResponse["series"] = [];

  for (const d of sortedDates) {
    const dayPrices = pricesByDate.get(d)!;
    // Reconstruct holdings as of end of date d
    const qtyByInst = new Map<string, number>();
    for (const t of txs) {
      const txDate = t.executedAt.toISOString().slice(0, 10);
      if (txDate <= d) {
        const prev = qtyByInst.get(t.instrumentId) ?? 0;
        const delta = t.side === "BUY" ? Number(t.quantity) : -Number(t.quantity);
        qtyByInst.set(t.instrumentId, prev + delta);
      }
    }

    // Only include date if ALL held instruments on that date have a verified price
    let allPriced = true;
    let holdingsVal = 0;
    for (const [instId, qty] of qtyByInst.entries()) {
      if (qty <= 0) continue;
      const p = dayPrices.get(instId);
      if (p === undefined) {
        allPriced = false;
        break;
      }
      holdingsVal += qty * p;
    }

    if (allPriced && holdingsVal > 0) {
      series.push({
        date: d,
        totalValue: Number(holdingsVal.toFixed(2)),
        holdingsValue: Number(holdingsVal.toFixed(2)),
        cashValue: 0,
        valuationBasis: "VERIFIED_MARKET_DATA",
      });
    }
  }

  if (series.length < 2) {
    return {
      hasVerifiedHistory: false,
      reasonIfUnavailable:
        "Insufficient verified historical price observations across held instruments. Portfolio uses illustrative reference prices until instruments are mapped to verified feeds.",
      series: [],
      metrics: {
        absoluteReturnPct: null,
        timeWeightedReturnPct: null,
        moneyWeightedXirrPct: null,
        annualizedVolatilityPct: null,
        maxDrawdownPct: null,
      },
    };
  }

  const values = series.map((s) => s.totalValue);
  const periodicReturns: number[] = [];
  for (let i = 1; i < values.length; i++) {
    if (values[i - 1] > 0) {
      periodicReturns.push((values[i] - values[i - 1]) / values[i - 1]);
    }
  }
  const absRet = absoluteReturn(values[0], values[values.length - 1]);
  const twr = timeWeightedReturn(periodicReturns);
  const vol = annualizedVolatility(periodicReturns);
  const mdd = maxDrawdown(values);
  const xirr = moneyWeightedReturnXirr([
    ...txs.map((t) => ({
      date: t.executedAt.toISOString().slice(0, 10),
      amount: t.side === "BUY" ? -Number(t.netAmount) : Number(t.netAmount),
    })),
    {
      date: series[series.length - 1].date,
      amount: series[series.length - 1].totalValue,
    },
  ]);

  return {
    hasVerifiedHistory: true,
    reasonIfUnavailable: null,
    series,
    metrics: {
      absoluteReturnPct: Number((absRet * 100).toFixed(2)),
      timeWeightedReturnPct: twr !== null ? Number((twr * 100).toFixed(2)) : null,
      moneyWeightedXirrPct: xirr !== null ? Number((xirr * 100).toFixed(2)) : null,
      annualizedVolatilityPct: vol !== null ? Number((vol * 100).toFixed(2)) : null,
      maxDrawdownPct: mdd !== null ? Number((mdd * 100).toFixed(2)) : null,
    },
  };
}

import { desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  computeLiquidityBreakdown,
  runDeterministicStressTests,
} from "@finora/quant";
import { db } from "../db/index.js";
import { portfolioActivity, riskLimits, riskSnapshots } from "../db/schema.js";
import { getMarketDataOverview } from "../market-data/ingestionService.js";
import { getPortfolioPerformanceHistory } from "../market-data/performanceService.js";
import { getPortfolioSummary, resolvePortfolio } from "../services/portfolioService.js";

const querySchema = z.object({
  portfolioId: z.string().uuid().optional(),
});

const headerSchema = z.object({
  "x-investor-id": z.string().uuid().optional(),
});

const limitsPatchSchema = z.object({
  portfolioId: z.string().uuid().optional(),
  maxSingleHoldingPct: z.number().min(5).max(100),
  minCashPct: z.number().min(0).max(50),
  maxEquityPct: z.number().min(10).max(100),
});

async function buildRiskReport(portfolioId?: string, investorId?: string) {
  const portfolio = await resolvePortfolio(portfolioId, investorId);
  const [summary, marketData, performance] = await Promise.all([
    getPortfolioSummary(portfolio.id, investorId),
    getMarketDataOverview(),
    getPortfolioPerformanceHistory(portfolio.id, investorId),
  ]);

  let [limits] = await db
    .select()
    .from(riskLimits)
    .where(eq(riskLimits.portfolioId, portfolio.id))
    .limit(1);

  if (!limits) {
    [limits] = await db
      .insert(riskLimits)
      .values({
        portfolioId: portfolio.id,
        maxSingleHoldingPct: "35.00",
        minCashPct: "5.00",
        maxEquityPct: "75.00",
      })
      .onConflictDoNothing({ target: riskLimits.portfolioId })
      .returning();

    if (!limits) {
      [limits] = await db
        .select()
        .from(riskLimits)
        .where(eq(riskLimits.portfolioId, portfolio.id))
        .limit(1);
    }
  }

  const totalValue = summary.totalValue;
  const valuedHoldings = summary.holdings.filter((h) => h.currentValue !== null);
  const sorted = [...valuedHoldings].sort(
    (a, b) => (b.currentValue ?? 0) - (a.currentValue ?? 0),
  );
  const largest = sorted[0] ?? null;
  const largestHoldingPct =
    largest && totalValue > 0
      ? Number((((largest.currentValue ?? 0) / totalValue) * 100).toFixed(2))
      : 0;
  const top3Pct =
    totalValue > 0
      ? Number(
          (
            (sorted.slice(0, 3).reduce((s, h) => s + (h.currentValue ?? 0), 0) / totalValue) *
            100
          ).toFixed(2),
        )
      : 0;
  const cashPct =
    totalValue > 0
      ? Number(((summary.cashAvailable / totalValue) * 100).toFixed(2))
      : 0;

  const equityExposurePct =
    totalValue > 0
      ? Number(
          (
            (valuedHoldings
              .filter((h) => h.assetClass === "equity" || h.assetClass === "mutual_fund")
              .reduce((s, h) => s + (h.currentValue ?? 0), 0) /
              totalValue) *
            100
          ).toFixed(2),
        )
      : 0;

  const weights = [
    ...valuedHoldings.map((h) =>
      totalValue > 0 ? ((h.currentValue ?? 0) / totalValue) * 100 : 0,
    ),
    cashPct,
  ];
  const hhiScore = Number(weights.reduce((s, w) => s + w * w, 0).toFixed(2));

  const maxSingleLimit = Number(limits.maxSingleHoldingPct);
  const minCashLimit = Number(limits.minCashPct);
  const maxEquityLimit = Number(limits.maxEquityPct);

  const breaches: string[] = [];
  if (largestHoldingPct > maxSingleLimit && largest) {
    breaches.push(
      `Single holding concentration (${largest.ticker} at ${largestHoldingPct}%) exceeds limit (${maxSingleLimit}%).`,
    );
  }
  if (cashPct < minCashLimit) {
    breaches.push(`Cash allocation (${cashPct}%) is below minimum limit (${minCashLimit}%).`);
  }
  if (equityExposurePct > maxEquityLimit) {
    breaches.push(
      `Equity/MF exposure (${equityExposurePct}%) exceeds maximum limit (${maxEquityLimit}%).`,
    );
  }

  const holdingInstIds = new Set(summary.holdings.map((h) => h.instrumentId));
  const staleOrUnavailableCount = marketData.instruments.filter(
    (i) => holdingInstIds.has(i.instrumentId) && (i.freshness === "stale" || i.freshness === "unavailable"),
  ).length;

  const liquidity = computeLiquidityBreakdown(
    summary.holdings,
    summary.cashAvailable,
    totalValue,
  );
  const stressTests = runDeterministicStressTests(
    summary.holdings,
    summary.cashAvailable,
    totalValue,
  );

  const snapshots = await db
    .select()
    .from(riskSnapshots)
    .where(eq(riskSnapshots.portfolioId, portfolio.id))
    .orderBy(desc(riskSnapshots.createdAt))
    .limit(10);

  return {
    portfolioId: portfolio.id,
    currency: summary.currency,
    methodology:
      "Deterministic holding-weight concentration, liquidity tiering, and sensitivity stress shocks from PostgreSQL records. Historical-series metrics remain null when verified series are absent.",
    dataSufficiency: {
      hasVerifiedHistory: performance.hasVerifiedHistory,
      observationCount: performance.series.length,
      staleOrUnavailableHoldingFeeds: staleOrUnavailableCount,
    },
    metrics: {
      largestHoldingTicker: largest?.ticker ?? null,
      largestHoldingPct,
      top3Pct,
      cashPct,
      equityExposurePct,
      hhiScore,
      currencyExposure: [{ currency: summary.currency, pct: 100 }],
      liquidity,
      annualizedVolatilityPct: performance.metrics.annualizedVolatilityPct,
      maxDrawdownPct: performance.metrics.maxDrawdownPct,
      sharpeRatio: null as number | null,
      sortinoRatio: null as number | null,
    },
    limits: {
      maxSingleHoldingPct: maxSingleLimit,
      minCashPct: minCashLimit,
      maxEquityPct: maxEquityLimit,
    },
    breaches,
    stressTests,
    snapshots: snapshots.map((s) => ({
      id: s.id,
      largestHoldingPct: Number(s.largestHoldingPct),
      top3Pct: Number(s.top3Pct),
      cashPct: Number(s.cashPct),
      hhiScore: Number(s.hhiScore),
      breaches: s.breaches,
      staleInstrumentCount: Number(s.staleInstrumentCount),
      createdAt: s.createdAt.toISOString(),
    })),
  };
}

export async function riskRoutes(app: FastifyInstance) {
  app.get("/api/risk/report", async (req, reply) => {
    const query = querySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const data = await buildRiskReport(query.portfolioId, headers["x-investor-id"]);
    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.patch("/api/risk/limits", async (req, reply) => {
    const body = limitsPatchSchema.parse(req.body);
    const headers = headerSchema.parse(req.headers);
    const portfolio = await resolvePortfolio(body.portfolioId, headers["x-investor-id"]);

    await db.transaction(async (tx) => {
      await tx
        .insert(riskLimits)
        .values({
          portfolioId: portfolio.id,
          maxSingleHoldingPct: body.maxSingleHoldingPct.toFixed(2),
          minCashPct: body.minCashPct.toFixed(2),
          maxEquityPct: body.maxEquityPct.toFixed(2),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: riskLimits.portfolioId,
          set: {
            maxSingleHoldingPct: body.maxSingleHoldingPct.toFixed(2),
            minCashPct: body.minCashPct.toFixed(2),
            maxEquityPct: body.maxEquityPct.toFixed(2),
            updatedAt: new Date(),
          },
        });

      await tx.insert(portfolioActivity).values({
        portfolioId: portfolio.id,
        investorId: portfolio.investorId,
        activityType: "RISK_LIMITS_UPDATED",
        title: "Risk Limits Updated",
        description: `Max Single: ${body.maxSingleHoldingPct}%, Min Cash: ${body.minCashPct}%, Max Equity: ${body.maxEquityPct}%`,
        isIllustrative: portfolio.isIllustrative,
      });
    });

    const data = await buildRiskReport(portfolio.id, headers["x-investor-id"]);
    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/risk/snapshots", async (req, reply) => {
    const query = querySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const report = await buildRiskReport(query.portfolioId, headers["x-investor-id"]);
    const portfolio = await resolvePortfolio(report.portfolioId, headers["x-investor-id"]);

    const [created] = await db.transaction(async (tx) => {
      const [snap] = await tx
        .insert(riskSnapshots)
        .values({
          portfolioId: portfolio.id,
          largestHoldingPct: report.metrics.largestHoldingPct.toFixed(2),
          top3Pct: report.metrics.top3Pct.toFixed(2),
          cashPct: report.metrics.cashPct.toFixed(2),
          hhiScore: report.metrics.hhiScore.toFixed(2),
          breaches: report.breaches,
          staleInstrumentCount: String(report.dataSufficiency.staleOrUnavailableHoldingFeeds),
        })
        .returning();

      await tx.insert(portfolioActivity).values({
        portfolioId: portfolio.id,
        investorId: portfolio.investorId,
        activityType: "RISK_SNAPSHOT_RECORDED",
        title: "Risk Snapshot Recorded",
        description: `HHI ${report.metrics.hhiScore}, Breaches: ${report.breaches.length}`,
        isIllustrative: portfolio.isIllustrative,
      });

      return [snap];
    });

    return reply.code(201).send({
      success: true,
      data: {
        id: created.id,
        createdAt: created.createdAt.toISOString(),
      },
      timestamp: new Date().toISOString(),
    });
  });
}

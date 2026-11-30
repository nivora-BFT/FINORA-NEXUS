import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./index.js";
import { db, pool } from "./db/index.js";
import {
  cashBalances,
  dataQualityEvents,
  ingestionJobs,
  instrumentPriceHistory,
  instruments,
  investors,
  paperOrders,
  paperTransactions,
  portfolioActivity,
  portfolioHoldings,
  portfolios,
} from "./db/schema.js";
import { parseAmfiDate, parseAmfiNavText } from "./market-data/amfiAdapter.js";
import { evaluateFreshness } from "./market-data/freshness.js";
import { runAmfiIngestion } from "./market-data/ingestionService.js";

describe("Phase 2C: Market Data Foundation", () => {
  let app: FastifyInstance;
  const runId = randomUUID().slice(0, 8);
  const schemeCode = `99${Math.floor(1000 + Math.random() * 8999)}`;

  let investorId: string;
  let otherInvestorId: string;
  let portfolioId: string;
  let mappedInstrumentId: string;
  const createdJobIds: string[] = [];

  before(async () => {
    app = await buildApp({ logger: false });
    await app.ready();

    const [inv] = await db
      .insert(investors)
      .values({
        email: `md-test-${runId}@finora.test`,
        fullName: "MD Test Investor",
        riskProfile: "moderate",
        isDemo: false,
      })
      .returning();
    investorId = inv.id;

    const [otherInv] = await db
      .insert(investors)
      .values({
        email: `md-other-${runId}@finora.test`,
        fullName: "MD Other Investor",
        riskProfile: "moderate",
        isDemo: false,
      })
      .returning();
    otherInvestorId = otherInv.id;

    const [port] = await db
      .insert(portfolios)
      .values({
        investorId,
        name: `MD Test Portfolio (${runId})`,
        currency: "INR",
        status: "paper_only",
        isIllustrative: true,
      })
      .returning();
    portfolioId = port.id;

    await db.insert(cashBalances).values({
      portfolioId,
      currency: "INR",
      availableAmount: "100000.0000",
      reservedAmount: "0.0000",
    });

    const [inst] = await db
      .insert(instruments)
      .values({
        symbol: `TESTMF_${runId.toUpperCase()}`,
        name: `Test Mutual Fund ${runId}`,
        assetClass: "mutual_fund",
        exchange: "AMFI",
        currency: "INR",
        referencePrice: "100.0000",
        priceSource: "synthetic_test",
        amfiSchemeCode: schemeCode,
      })
      .returning();
    mappedInstrumentId = inst.id;
  });

  after(async () => {
    if (createdJobIds.length > 0) {
      await db
        .delete(dataQualityEvents)
        .where(inArray(dataQualityEvents.jobId, createdJobIds));
      await db.delete(ingestionJobs).where(inArray(ingestionJobs.id, createdJobIds));
    }
    if (mappedInstrumentId) {
      await db
        .delete(instrumentPriceHistory)
        .where(eq(instrumentPriceHistory.instrumentId, mappedInstrumentId));
    }
    if (portfolioId) {
      await db.delete(portfolioActivity).where(eq(portfolioActivity.portfolioId, portfolioId));
      await db.delete(paperTransactions).where(eq(paperTransactions.portfolioId, portfolioId));
      await db.delete(paperOrders).where(eq(paperOrders.portfolioId, portfolioId));
      await db.delete(portfolioHoldings).where(eq(portfolioHoldings.portfolioId, portfolioId));
      await db.delete(cashBalances).where(eq(cashBalances.portfolioId, portfolioId));
      await db.delete(portfolios).where(eq(portfolios.id, portfolioId));
    }
    if (mappedInstrumentId) {
      await db.delete(instruments).where(eq(instruments.id, mappedInstrumentId));
    }
    const iIds = [investorId, otherInvestorId].filter(Boolean);
    if (iIds.length > 0) {
      await db.delete(investors).where(inArray(investors.id, iIds));
    }
    await app.close();
    await pool.end();
  });

  it("1. parses AMFI NAVAll.txt format and rejects invalid NAVs and dates", () => {
    assert.equal(parseAmfiDate("27-Nov-2026"), "2026-11-27");
    assert.equal(parseAmfiDate("31-Feb-2026"), null);

    const sample = [
      "Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date",
      "Open Ended Schemes(Equity)",
      `${schemeCode};INF000X0101;-;Test Nifty Fund;Direct Plan;Growth Option;105.2500;27-Nov-2026`,
      "123456;INF000X0102;-;Invalid NAV Fund;Direct Plan;Growth;N.A.;27-Nov-2026",
      "123457;INF000X0103;-;Negative NAV Fund;Direct Plan;Growth;-5.00;27-Nov-2026",
      "123458;INF000X0104;-;Bad Date Fund;Direct Plan;Growth;42.10;99-Xyz-2026",
    ].join("\n");

    const parsed = parseAmfiNavText(sample);
    assert.equal(parsed.totalRows, 4);
    assert.equal(parsed.observations.length, 1);
    assert.equal(parsed.invalidRows.length, 3);
    assert.equal(parsed.observations[0].externalId, schemeCode);
    assert.equal(parsed.observations[0].price, 105.25);
    assert.equal(parsed.observations[0].priceDate, "2026-11-27");
  });

  it("2. evaluates all data freshness states deterministically", () => {
    assert.equal(evaluateFreshness({ priceDate: null, priceType: "DAILY_NAV" }), "unavailable");

    const monday = new Date("2026-11-30T10:00:00+05:30");
    assert.equal(
      evaluateFreshness({ priceDate: "2026-11-30", priceType: "DAILY_NAV", now: monday }),
      "fresh",
    );
    assert.equal(
      evaluateFreshness({ priceDate: "2026-11-27", priceType: "DAILY_NAV", now: monday }),
      "delayed",
    );
    assert.equal(
      evaluateFreshness({ priceDate: "2026-11-20", priceType: "DAILY_NAV", now: monday }),
      "stale",
    );

    const sunday = new Date("2026-11-29T12:00:00+05:30");
    assert.equal(
      evaluateFreshness({ priceDate: "2026-11-27", priceType: "DAILY_NAV", now: sunday }),
      "market_closed",
    );

    const mondayLate = new Date("2026-11-30T22:00:00+05:30");
    assert.equal(
      evaluateFreshness({ priceDate: "2026-11-29", priceType: "DAILY_NAV", now: mondayLate }),
      "nav_pending",
    );
  });

  it("3. ingests AMFI NAVs idempotently and detects duplicates", async () => {
    const sample = [
      "Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date",
      `${schemeCode};INF000X0101;-;Test Nifty Fund;Direct Plan;Growth Option;102.0000;25-Nov-2026`,
      `${schemeCode};INF000X0101;-;Test Nifty Fund;Direct Plan;Growth Option;104.5000;26-Nov-2026`,
      `${schemeCode};INF000X0101;-;Test Nifty Fund;Direct Plan;Growth Option;105.2500;27-Nov-2026`,
      "9999999;INF000X9999;-;Unmatched Scheme;Direct Plan;Growth;50.0000;27-Nov-2026",
      "8888888;INF000X8888;-;Broken Row;Direct Plan;Growth;N.A.;27-Nov-2026",
    ].join("\n");

    const run1 = await runAmfiIngestion(sample);
    createdJobIds.push(run1.jobId);
    assert.equal(run1.status, "PARTIAL_SUCCESS");
    assert.equal(run1.matchedCount, 3);
    assert.equal(run1.insertedCount, 3);
    assert.equal(run1.duplicateCount, 0);
    assert.equal(run1.unmatchedCount, 1);
    assert.equal(run1.invalidCount, 1);

    // Second run with identical feed -> 0 inserted, 3 duplicates
    const run2 = await runAmfiIngestion(sample);
    createdJobIds.push(run2.jobId);
    assert.equal(run2.matchedCount, 3);
    assert.equal(run2.insertedCount, 0);
    assert.equal(run2.duplicateCount, 3);
  });

  it("4. retrieves historical observations via API", async () => {
    const histRes = await app.inject({
      method: "GET",
      url: `/api/market-data/history/${mappedInstrumentId}`,
    });
    assert.equal(histRes.statusCode, 200);
    const history = JSON.parse(histRes.payload).data;
    assert.equal(history.length, 3);
    assert.equal(history[0].priceDate, "2026-11-27");
    assert.equal(history[0].price, 105.25);

    const statusRes = await app.inject({
      method: "GET",
      url: "/api/market-data/status",
    });
    assert.equal(statusRes.statusCode, 200);
    const statusBody = JSON.parse(statusRes.payload).data;
    assert.ok(statusBody.providers.some((p: { code: string }) => p.code === "AMFI"));
  });

  it("5. computes portfolio performance from verified history + transactions and enforces ownership", async () => {
    // Place a backdated transaction on 2026-11-25 so reconstruction has 3 priced dates
    await db.insert(paperTransactions).values({
      portfolioId,
      instrumentId: mappedInstrumentId,
      side: "BUY",
      quantity: "100.000000",
      fillPrice: "100.0000",
      grossAmount: "10000.0000",
      fees: "0.0000",
      netAmount: "10000.0000",
      currency: "INR",
      executedAt: new Date("2026-11-25T10:00:00+05:30"),
    });

    const perfRes = await app.inject({
      method: "GET",
      url: `/api/portfolio/performance?portfolioId=${portfolioId}`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(perfRes.statusCode, 200);
    const perf = JSON.parse(perfRes.payload).data;
    assert.equal(perf.hasVerifiedHistory, true);
    assert.equal(perf.series.length, 3);
    assert.equal(perf.series[0].totalValue, 10200);
    assert.equal(perf.series[2].totalValue, 10525);
    assert.ok(perf.metrics.timeWeightedReturnPct !== null);
    assert.ok(perf.metrics.annualizedVolatilityPct !== null);
    assert.ok(perf.metrics.maxDrawdownPct !== null);

    // Cross-owner isolation -> 403
    const crossRes = await app.inject({
      method: "GET",
      url: `/api/portfolio/performance?portfolioId=${portfolioId}`,
      headers: { "x-investor-id": otherInvestorId },
    });
    assert.equal(crossRes.statusCode, 403);

    // Demo portfolio with unmapped illustrative instruments -> hasVerifiedHistory: false
    const demoPerf = await app.inject({
      method: "GET",
      url: "/api/portfolio/performance",
    });
    assert.equal(demoPerf.statusCode, 200);
    assert.equal(JSON.parse(demoPerf.payload).data.hasVerifiedHistory, false);
  });
});

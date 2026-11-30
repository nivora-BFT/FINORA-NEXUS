import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./index.js";
import { checkDatabaseConnection, db, pool } from "./db/index.js";
import {
  cashBalances,
  financialGoals,
  instruments,
  investors,
  paperOrders,
  paperTransactions,
  portfolioActivity,
  portfolioHoldings,
  portfolios,
} from "./db/schema.js";

describe("Phase 2A: Database & Persistent Portfolio Integration", () => {
  let app: FastifyInstance;
  const runId = randomUUID().slice(0, 8);

  let investorAId: string;
  let investorBId: string;
  let portfolioAId: string;
  let portfolioBId: string;
  let testInstrumentId: string;

  before(async () => {
    app = await buildApp({ logger: false });
    await app.ready();

    // Create two isolated synthetic investors & portfolios (never touching demo data)
    const [invA] = await db
      .insert(investors)
      .values({
        email: `test-a-${runId}@finora.test`,
        fullName: "Synthetic Investor A",
        riskProfile: "moderate",
        isDemo: false,
      })
      .returning();
    investorAId = invA.id;

    const [invB] = await db
      .insert(investors)
      .values({
        email: `test-b-${runId}@finora.test`,
        fullName: "Synthetic Investor B",
        riskProfile: "aggressive",
        isDemo: false,
      })
      .returning();
    investorBId = invB.id;

    const [portA] = await db
      .insert(portfolios)
      .values({
        investorId: investorAId,
        name: `Test Portfolio A (${runId})`,
        currency: "INR",
        status: "paper_only",
        isIllustrative: true,
      })
      .returning();
    portfolioAId = portA.id;

    const [portB] = await db
      .insert(portfolios)
      .values({
        investorId: investorBId,
        name: `Test Portfolio B (${runId})`,
        currency: "INR",
        status: "paper_only",
        isIllustrative: true,
      })
      .returning();
    portfolioBId = portB.id;

    await db.insert(cashBalances).values([
      {
        portfolioId: portfolioAId,
        currency: "INR",
        availableAmount: "100000.0000",
        reservedAmount: "0.0000",
      },
      {
        portfolioId: portfolioBId,
        currency: "INR",
        availableAmount: "50000.0000",
        reservedAmount: "0.0000",
      },
    ]);

    const [inst] = await db
      .insert(instruments)
      .values({
        symbol: `TESTEQ_${runId.toUpperCase()}`,
        name: `Test Equity ${runId}`,
        assetClass: "equity",
        exchange: "PAPER",
        currency: "INR",
        referencePrice: "1000.0000",
        priceSource: "synthetic_test",
      })
      .returning();
    testInstrumentId = inst.id;
  });

  after(async () => {
    // Clean up ONLY the synthetic records created for this test run
    const pIds = [portfolioAId, portfolioBId].filter(Boolean);
    const iIds = [investorAId, investorBId].filter(Boolean);
    if (pIds.length > 0) {
      await db.delete(portfolioActivity).where(inArray(portfolioActivity.portfolioId, pIds));
      await db.delete(paperTransactions).where(inArray(paperTransactions.portfolioId, pIds));
      await db.delete(paperOrders).where(inArray(paperOrders.portfolioId, pIds));
      await db.delete(financialGoals).where(inArray(financialGoals.portfolioId, pIds));
      await db.delete(portfolioHoldings).where(inArray(portfolioHoldings.portfolioId, pIds));
      await db.delete(cashBalances).where(inArray(cashBalances.portfolioId, pIds));
      await db.delete(portfolios).where(inArray(portfolios.id, pIds));
    }
    if (testInstrumentId) {
      await db.delete(instruments).where(eq(instruments.id, testInstrumentId));
    }
    if (iIds.length > 0) {
      await db.delete(investors).where(inArray(investors.id, iIds));
    }
    await app.close();
    await pool.end();
  });

  it("1. verifies database connectivity", async () => {
    const ok = await checkDatabaseConnection();
    assert.equal(ok, true);
  });

  it("2. verifies all 9 relational tables exist from Drizzle migrations", async () => {
    const res = await pool.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
    `);
    const names = new Set(res.rows.map((r: { table_name: string }) => r.table_name));
    for (const expected of [
      "investors",
      "portfolios",
      "cash_balances",
      "instruments",
      "portfolio_holdings",
      "financial_goals",
      "paper_orders",
      "paper_transactions",
      "portfolio_activity",
    ]) {
      assert.ok(names.has(expected), `Missing table: ${expected}`);
    }
  });

  it("3. enforces Zod API validation on invalid inputs", async () => {
    const badGoal = await app.inject({
      method: "POST",
      url: "/api/goals",
      headers: { "x-investor-id": investorAId },
      payload: {
        portfolioId: portfolioAId,
        name: "",
        targetAmount: -500,
        targetDate: "invalid-date",
      },
    });
    assert.equal(badGoal.statusCode, 400);
    assert.equal(JSON.parse(badGoal.payload).success, false);

    const badOrder = await app.inject({
      method: "POST",
      url: "/api/orders",
      headers: { "x-investor-id": investorAId },
      payload: {
        portfolioId: portfolioAId,
        instrumentId: "not-a-uuid",
        side: "HOLD",
        quantity: -10,
      },
    });
    assert.equal(badOrder.statusCode, 400);
    assert.equal(JSON.parse(badOrder.payload).success, false);
  });

  it("4. persists paper BUY and SELL orders and maintains cash & holding consistency", async () => {
    // BUY 10 units @ ₹1,000 = ₹10,000 (cash: 100,000 -> 90,000)
    const buyRes = await app.inject({
      method: "POST",
      url: "/api/orders",
      headers: { "x-investor-id": investorAId },
      payload: {
        portfolioId: portfolioAId,
        instrumentId: testInstrumentId,
        side: "BUY",
        orderType: "MARKET",
        quantity: 10,
      },
    });
    assert.equal(buyRes.statusCode, 201);
    const buyBody = JSON.parse(buyRes.payload);
    assert.equal(buyBody.data.order.status, "FILLED");
    assert.equal(buyBody.data.transaction.grossAmount, 10_000);

    // Verify cash = 90,000
    const cashAfterBuy = await app.inject({
      method: "GET",
      url: `/api/portfolio/cash?portfolioId=${portfolioAId}`,
      headers: { "x-investor-id": investorAId },
    });
    assert.equal(JSON.parse(cashAfterBuy.payload).data.availableAmount, 90_000);

    // SELL 4 units @ ₹1,000 = ₹4,000 (cash: 90,000 -> 94,000, qty: 10 -> 6)
    const sellRes = await app.inject({
      method: "POST",
      url: "/api/orders",
      headers: { "x-investor-id": investorAId },
      payload: {
        portfolioId: portfolioAId,
        instrumentId: testInstrumentId,
        side: "SELL",
        orderType: "MARKET",
        quantity: 4,
      },
    });
    assert.equal(sellRes.statusCode, 201);

    const summaryRes = await app.inject({
      method: "GET",
      url: `/api/portfolio?portfolioId=${portfolioAId}`,
      headers: { "x-investor-id": investorAId },
    });
    assert.equal(summaryRes.statusCode, 200);
    const summary = JSON.parse(summaryRes.payload).data;
    assert.equal(summary.cashAvailable, 94_000);
    assert.equal(summary.holdingsValue, 6_000);
    assert.equal(summary.totalValue, 100_000);
    assert.equal(summary.holdings.length, 1);
    assert.equal(summary.holdings[0].quantity, 6);
  });

  it("5. persists financial goals and retrieves them", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/api/goals",
      headers: { "x-investor-id": investorAId },
      payload: {
        portfolioId: portfolioAId,
        name: "Synthetic Goal",
        icon: "🚀",
        targetAmount: 500_000,
        currentAmount: 125_000,
        targetDate: "2028-12-31",
      },
    });
    assert.equal(createRes.statusCode, 201);

    const listRes = await app.inject({
      method: "GET",
      url: `/api/goals?portfolioId=${portfolioAId}`,
      headers: { "x-investor-id": investorAId },
    });
    assert.equal(listRes.statusCode, 200);
    const goals = JSON.parse(listRes.payload).data;
    assert.equal(goals.length, 1);
    assert.equal(goals[0].name, "Synthetic Goal");
    assert.equal(goals[0].progressPct, 25);
  });

  it("6. rolls back transaction completely when paper order fails (insufficient cash or holdings)", async () => {
    const beforeCashRes = await app.inject({
      method: "GET",
      url: `/api/portfolio/cash?portfolioId=${portfolioAId}`,
      headers: { "x-investor-id": investorAId },
    });
    const cashBefore = JSON.parse(beforeCashRes.payload).data.availableAmount;

    const beforeOrdersRes = await app.inject({
      method: "GET",
      url: `/api/orders?portfolioId=${portfolioAId}`,
      headers: { "x-investor-id": investorAId },
    });
    const orderCountBefore = JSON.parse(beforeOrdersRes.payload).data.length;

    // Attempt BUY of 1,000 units @ ₹1,000 = ₹10,00,000 (> ₹94,000 available)
    const failBuy = await app.inject({
      method: "POST",
      url: "/api/orders",
      headers: { "x-investor-id": investorAId },
      payload: {
        portfolioId: portfolioAId,
        instrumentId: testInstrumentId,
        side: "BUY",
        quantity: 1000,
      },
    });
    assert.equal(failBuy.statusCode, 400);

    // Attempt SELL of 50 units (> 6 held)
    const failSell = await app.inject({
      method: "POST",
      url: "/api/orders",
      headers: { "x-investor-id": investorAId },
      payload: {
        portfolioId: portfolioAId,
        instrumentId: testInstrumentId,
        side: "SELL",
        quantity: 50,
      },
    });
    assert.equal(failSell.statusCode, 400);

    // Verify zero partial mutations occurred
    const afterCashRes = await app.inject({
      method: "GET",
      url: `/api/portfolio/cash?portfolioId=${portfolioAId}`,
      headers: { "x-investor-id": investorAId },
    });
    assert.equal(JSON.parse(afterCashRes.payload).data.availableAmount, cashBefore);

    const afterOrdersRes = await app.inject({
      method: "GET",
      url: `/api/orders?portfolioId=${portfolioAId}`,
      headers: { "x-investor-id": investorAId },
    });
    assert.equal(JSON.parse(afterOrdersRes.payload).data.length, orderCountBefore);
  });

  it("7. returns 404 for missing portfolio or instrument", async () => {
    const missingPortfolio = await app.inject({
      method: "GET",
      url: `/api/portfolio?portfolioId=${randomUUID()}`,
      headers: { "x-investor-id": investorAId },
    });
    assert.equal(missingPortfolio.statusCode, 404);

    const missingInstrument = await app.inject({
      method: "POST",
      url: "/api/orders",
      headers: { "x-investor-id": investorAId },
      payload: {
        portfolioId: portfolioAId,
        instrumentId: randomUUID(),
        side: "BUY",
        quantity: 1,
      },
    });
    assert.equal(missingInstrument.statusCode, 404);
  });

  it("8. enforces strict isolation between different portfolio owners", async () => {
    // Investor B trying to read Investor A's portfolio -> 403
    const crossRead = await app.inject({
      method: "GET",
      url: `/api/portfolio?portfolioId=${portfolioAId}`,
      headers: { "x-investor-id": investorBId },
    });
    assert.equal(crossRead.statusCode, 403);

    // Investor B trying to place an order on Investor A's portfolio -> 403
    const crossOrder = await app.inject({
      method: "POST",
      url: "/api/orders",
      headers: { "x-investor-id": investorBId },
      payload: {
        portfolioId: portfolioAId,
        instrumentId: testInstrumentId,
        side: "BUY",
        quantity: 1,
      },
    });
    assert.equal(crossOrder.statusCode, 403);

    // Investor B reading their own portfolio -> 200 with ₹50,000 cash and 0 holdings
    const ownRead = await app.inject({
      method: "GET",
      url: `/api/portfolio?portfolioId=${portfolioBId}`,
      headers: { "x-investor-id": investorBId },
    });
    assert.equal(ownRead.statusCode, 200);
    const ownData = JSON.parse(ownRead.payload).data;
    assert.equal(ownData.cashAvailable, 50_000);
    assert.equal(ownData.holdings.length, 0);
  });

  it("9. prevents duplicate paper order execution via idempotencyKey", async () => {
    const idempKey = `idem-${runId}-buy-2`;
    const beforeCashRes = await app.inject({
      method: "GET",
      url: `/api/portfolio/cash?portfolioId=${portfolioAId}`,
      headers: { "x-investor-id": investorAId },
    });
    const cashBefore = JSON.parse(beforeCashRes.payload).data.availableAmount;

    const first = await app.inject({
      method: "POST",
      url: "/api/orders",
      headers: { "x-investor-id": investorAId },
      payload: {
        portfolioId: portfolioAId,
        instrumentId: testInstrumentId,
        side: "BUY",
        orderType: "MARKET",
        quantity: 2,
        idempotencyKey: idempKey,
      },
    });
    assert.equal(first.statusCode, 201);
    const firstBody = JSON.parse(first.payload).data;
    assert.equal(firstBody.deduplicated, false);

    // Retry with identical idempotencyKey -> 200 deduplicated, same order ID, cash only deducted once
    const second = await app.inject({
      method: "POST",
      url: "/api/orders",
      headers: { "x-investor-id": investorAId },
      payload: {
        portfolioId: portfolioAId,
        instrumentId: testInstrumentId,
        side: "BUY",
        orderType: "MARKET",
        quantity: 2,
        idempotencyKey: idempKey,
      },
    });
    assert.equal(second.statusCode, 200);
    const secondBody = JSON.parse(second.payload).data;
    assert.equal(secondBody.deduplicated, true);
    assert.equal(secondBody.order.id, firstBody.order.id);

    const afterCashRes = await app.inject({
      method: "GET",
      url: `/api/portfolio/cash?portfolioId=${portfolioAId}`,
      headers: { "x-investor-id": investorAId },
    });
    assert.equal(JSON.parse(afterCashRes.payload).data.availableAmount, cashBefore - 2000);
  });

  it("10. updates financial goals safely with validation and cross-owner isolation", async () => {
    const listRes = await app.inject({
      method: "GET",
      url: `/api/goals?portfolioId=${portfolioAId}`,
      headers: { "x-investor-id": investorAId },
    });
    const goalId = JSON.parse(listRes.payload).data[0].id as string;

    // Cross-owner update -> 403
    const crossUpdate = await app.inject({
      method: "PATCH",
      url: `/api/goals/${goalId}`,
      headers: { "x-investor-id": investorBId },
      payload: { currentAmount: 250_000 },
    });
    assert.equal(crossUpdate.statusCode, 403);

    // Invalid empty body -> 400
    const badUpdate = await app.inject({
      method: "PATCH",
      url: `/api/goals/${goalId}`,
      headers: { "x-investor-id": investorAId },
      payload: {},
    });
    assert.equal(badUpdate.statusCode, 400);

    // Valid update -> 200
    const okUpdate = await app.inject({
      method: "PATCH",
      url: `/api/goals/${goalId}`,
      headers: { "x-investor-id": investorAId },
      payload: { currentAmount: 250_000, status: "active" },
    });
    assert.equal(okUpdate.statusCode, 200);
    const updated = JSON.parse(okUpdate.payload).data;
    assert.equal(updated.currentAmount, 250_000);
    assert.equal(updated.progressPct, 50);
  });

  it("11. preserves seeded illustrative demo portfolio records untouched", async () => {
    const demoRes = await app.inject({
      method: "GET",
      url: "/api/portfolio",
    });
    assert.equal(demoRes.statusCode, 200);
    const demo = JSON.parse(demoRes.payload).data;
    assert.equal(demo.isIllustrative, true);
    assert.ok(demo.holdings.length >= 5);
    assert.ok(demo.goals.length >= 3);
  });
});

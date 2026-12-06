import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./index.js";
import { db, pool } from "./db/index.js";
import {
  agentMandates,
  agentProposals,
  cashBalances,
  financialGoals,
  investors,
  paperOrders,
  paperTransactions,
  portfolioActivity,
  portfolioHoldings,
  portfolios,
} from "./db/schema.js";

describe("Phase 6: Autonomous Paper Wealth Agent Workflow", () => {
  let app: FastifyInstance;
  const runId = randomUUID().slice(0, 8);
  let investorId: string;
  let otherInvestorId: string;
  let portfolioId: string;

  before(async () => {
    app = await buildApp({ logger: false });
    await app.ready();

    const [inv] = await db
      .insert(investors)
      .values({
        email: `agent-${runId}@finora.test`,
        fullName: "Agent Synthetic Investor",
        riskProfile: "moderate",
        isDemo: false,
      })
      .returning();
    investorId = inv.id;

    const [other] = await db
      .insert(investors)
      .values({
        email: `agent-other-${runId}@finora.test`,
        fullName: "Agent Other Investor",
        riskProfile: "moderate",
        isDemo: false,
      })
      .returning();
    otherInvestorId = other.id;

    const [port] = await db
      .insert(portfolios)
      .values({
        investorId,
        name: `Agent Portfolio (${runId})`,
        currency: "INR",
        status: "paper_only",
        isIllustrative: true,
      })
      .returning();
    portfolioId = port.id;

    await db.insert(cashBalances).values({
      portfolioId,
      currency: "INR",
      availableAmount: "150000.0000",
      reservedAmount: "0.0000",
    });
  });

  after(async () => {
    if (portfolioId) {
      await db.delete(portfolioActivity).where(eq(portfolioActivity.portfolioId, portfolioId));
      await db.delete(paperTransactions).where(eq(paperTransactions.portfolioId, portfolioId));
      await db.delete(paperOrders).where(eq(paperOrders.portfolioId, portfolioId));
      await db.delete(portfolioHoldings).where(eq(portfolioHoldings.portfolioId, portfolioId));
      await db.delete(agentProposals).where(eq(agentProposals.portfolioId, portfolioId));
      await db.delete(financialGoals).where(eq(financialGoals.portfolioId, portfolioId));
      await db.delete(agentMandates).where(eq(agentMandates.portfolioId, portfolioId));
      await db.delete(cashBalances).where(eq(cashBalances.portfolioId, portfolioId));
      await db.delete(portfolios).where(eq(portfolios.id, portfolioId));
    }
    const iIds = [investorId, otherInvestorId].filter(Boolean);
    if (iIds.length > 0) {
      await db.delete(investors).where(inArray(investors.id, iIds));
    }
    await app.close();
    await pool.end();
  });

  it("1. blocks proposals when paused, then proposes, approves, paper-executes & reconciles", async () => {
    // Pause agent
    const pauseRes = await app.inject({
      method: "PATCH",
      url: "/api/agent/mandate",
      headers: { "x-investor-id": investorId },
      payload: { portfolioId, isPaused: true },
    });
    assert.equal(pauseRes.statusCode, 200);
    assert.equal(JSON.parse(pauseRes.payload).data.isPaused, true);

    const blockedRun = await app.inject({
      method: "POST",
      url: `/api/agent/run?portfolioId=${portfolioId}`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(blockedRun.statusCode, 201);
    assert.equal(JSON.parse(blockedRun.payload).data.status, "BLOCKED");

    // Resume agent
    await app.inject({
      method: "PATCH",
      url: "/api/agent/mandate",
      headers: { "x-investor-id": investorId },
      payload: { portfolioId, isPaused: false, maxSingleTradeInr: 10000, minCashReserveInr: 50000 },
    });

    const propRun = await app.inject({
      method: "POST",
      url: `/api/agent/run?portfolioId=${portfolioId}`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(propRun.statusCode, 201);
    const proposal = JSON.parse(propRun.payload).data;
    assert.equal(proposal.status, "PENDING_APPROVAL");
    assert.ok(proposal.proposedOrders.length >= 1);

    // Cross-owner cannot approve -> 403
    const crossApprove = await app.inject({
      method: "POST",
      url: `/api/agent/proposals/${proposal.id}/approve-execute`,
      headers: { "x-investor-id": otherInvestorId },
    });
    assert.equal(crossApprove.statusCode, 403);

    // Investor approves & executes
    const execRes = await app.inject({
      method: "POST",
      url: `/api/agent/proposals/${proposal.id}/approve-execute`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(execRes.statusCode, 200);
    const executed = JSON.parse(execRes.payload).data;
    assert.equal(executed.status, "EXECUTED");
    assert.ok(executed.reconciliationSummary.includes("Reconciled:"));
  });

  it("2. P1/P2/P3: supports separate approve/execute, edit-resets-approval, reject/cancel, cash simulation, goals, strategy, and ledger reconciliation", async () => {
    // P2: Create goal with priority & monthlyContribution, then archive
    const goalRes = await app.inject({
      method: "POST",
      url: "/api/goals",
      headers: { "x-investor-id": investorId },
      payload: {
        portfolioId,
        name: "P2 Retirement Corpus",
        targetAmount: 1_500_000,
        currentAmount: 100_000,
        targetDate: "2029-12-31",
        priority: "high",
        monthlyContribution: 5000,
      },
    });
    assert.equal(goalRes.statusCode, 201);
    const goal = JSON.parse(goalRes.payload).data;
    assert.equal(goal.priority, "high");
    assert.equal(goal.monthlyContribution, 5000);
    assert.equal(typeof goal.projectedShortfallInr, "number");

    // P3: Cash deposit & withdrawal simulation
    const depRes = await app.inject({
      method: "POST",
      url: "/api/portfolio/cash/simulate",
      headers: { "x-investor-id": investorId },
      payload: { portfolioId, type: "DEPOSIT", amount: 10000, note: "SIP top-up" },
    });
    assert.equal(depRes.statusCode, 201);

    const overWithdraw = await app.inject({
      method: "POST",
      url: "/api/portfolio/cash/simulate",
      headers: { "x-investor-id": investorId },
      payload: { portfolioId, type: "WITHDRAWAL", amount: 9_999_999 },
    });
    assert.equal(overWithdraw.statusCode, 400);

    // P1: Run cycle -> separate approve -> edit clears approval -> re-approve -> execute -> duplicate execute blocked
    const run1 = await app.inject({
      method: "POST",
      url: `/api/agent/run?portfolioId=${portfolioId}`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(run1.statusCode, 201);
    const p1 = JSON.parse(run1.payload).data;
    assert.equal(p1.status, "PENDING_APPROVAL");
    assert.ok(p1.metadata?.expiresAt);
    assert.ok(p1.proposedOrders.length >= 1);

    const appOnly = await app.inject({
      method: "POST",
      url: `/api/agent/proposals/${p1.id}/approve`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(appOnly.statusCode, 200);
    assert.equal(JSON.parse(appOnly.payload).data.status, "APPROVED");

    const editRes = await app.inject({
      method: "PATCH",
      url: `/api/agent/proposals/${p1.id}`,
      headers: { "x-investor-id": investorId },
      payload: {
        orders: [
          {
            instrumentId: p1.proposedOrders[0].instrumentId,
            quantity: Math.max(1, p1.proposedOrders[0].quantity - 1),
          },
        ],
      },
    });
    assert.equal(editRes.statusCode, 200);
    const edited = JSON.parse(editRes.payload).data;
    assert.equal(edited.status, "PENDING_APPROVAL");
    assert.equal(edited.metadata.approvedAt, null);

    // Cannot execute while PENDING_APPROVAL
    const execEarly = await app.inject({
      method: "POST",
      url: `/api/agent/proposals/${p1.id}/execute`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(execEarly.statusCode, 400);

    // Re-approve & execute
    await app.inject({
      method: "POST",
      url: `/api/agent/proposals/${p1.id}/approve`,
      headers: { "x-investor-id": investorId },
    });
    const execOk = await app.inject({
      method: "POST",
      url: `/api/agent/proposals/${p1.id}/execute`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(execOk.statusCode, 200);
    assert.equal(JSON.parse(execOk.payload).data.status, "EXECUTED");

    // Duplicate execution blocked
    const execDup = await app.inject({
      method: "POST",
      url: `/api/agent/proposals/${p1.id}/execute`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(execDup.statusCode, 400);

    // Reject & Cancel lifecycles
    const run2 = await app.inject({
      method: "POST",
      url: `/api/agent/run?portfolioId=${portfolioId}`,
      headers: { "x-investor-id": investorId },
    });
    const p2Id = JSON.parse(run2.payload).data.id;
    const rejRes = await app.inject({
      method: "POST",
      url: `/api/agent/proposals/${p2Id}/reject`,
      headers: { "x-investor-id": investorId },
      payload: { reason: "Waiting for lower NAV" },
    });
    assert.equal(rejRes.statusCode, 200);
    assert.equal(JSON.parse(rejRes.payload).data.status, "REJECTED");

    const run3 = await app.inject({
      method: "POST",
      url: `/api/agent/run?portfolioId=${portfolioId}`,
      headers: { "x-investor-id": investorId },
    });
    const p3Id = JSON.parse(run3.payload).data.id;
    const canRes = await app.inject({
      method: "POST",
      url: `/api/agent/proposals/${p3Id}/cancel`,
      headers: { "x-investor-id": investorId },
      payload: { reason: "Changed mind" },
    });
    assert.equal(canRes.statusCode, 200);
    assert.equal(JSON.parse(canRes.payload).data.status, "CANCELLED");

    // P3: Ledger reconciliation
    const recRes = await app.inject({
      method: "GET",
      url: `/api/portfolio/reconcile?portfolioId=${portfolioId}`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(recRes.statusCode, 200);
    const rec = JSON.parse(recRes.payload).data;
    assert.equal(rec.balanced, true);
    assert.deepEqual(rec.discrepancies, []);

    // P2: Strategy architect cross-module facts
    const stratRes = await app.inject({
      method: "GET",
      url: `/api/strategy/architect?portfolioId=${portfolioId}`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(stratRes.statusCode, 200);
    const strat = JSON.parse(stratRes.payload).data;
    assert.ok(Array.isArray(strat.currentAllocation));
    assert.ok(Array.isArray(strat.driftFromPrimaryModel));
    assert.equal(strat.activeGoalsCount, 1);

    // Archive goal
    const archRes = await app.inject({
      method: "PATCH",
      url: `/api/goals/${goal.id}`,
      headers: { "x-investor-id": investorId },
      payload: { status: "archived" },
    });
    assert.equal(archRes.statusCode, 200);
    assert.equal(JSON.parse(archRes.payload).data.status, "archived");
  });

  it("3. Adversarial concurrency & idempotency: blocks simultaneous double-execution, mismatched idempotency payloads, duplicate cash simulation, and expired proposals", async () => {
    const runRes = await app.inject({
      method: "POST",
      url: `/api/agent/run?portfolioId=${portfolioId}`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(runRes.statusCode, 201);
    const prop = JSON.parse(runRes.payload).data;
    assert.equal(prop.status, "PENDING_APPROVAL");

    const appRes = await app.inject({
      method: "POST",
      url: `/api/agent/proposals/${prop.id}/approve`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(appRes.statusCode, 200);

    const ordersBefore = await db
      .select()
      .from(paperOrders)
      .where(eq(paperOrders.portfolioId, portfolioId));

    // Fire two simultaneous execution requests
    const [r1, r2] = await Promise.all([
      app.inject({
        method: "POST",
        url: `/api/agent/proposals/${prop.id}/execute`,
        headers: { "x-investor-id": investorId },
      }),
      app.inject({
        method: "POST",
        url: `/api/agent/proposals/${prop.id}/execute`,
        headers: { "x-investor-id": investorId },
      }),
    ]);

    const codes = [r1.statusCode, r2.statusCode].sort((a, b) => a - b);
    assert.equal(codes[0], 200);
    assert.ok(codes[1] === 400 || codes[1] === 409, `Expected 400/409, got ${codes[1]}`);

    const ordersAfter = await db
      .select()
      .from(paperOrders)
      .where(eq(paperOrders.portfolioId, portfolioId));
    assert.equal(ordersAfter.length - ordersBefore.length, prop.proposedOrders.length);

    // Order idempotency: same key + same payload = 200 deduplicated; same key + different qty = 409
    const instId = prop.proposedOrders[0].instrumentId;
    const ordKey = `adv-ord-${runId}`;
    const o1 = await app.inject({
      method: "POST",
      url: "/api/orders",
      headers: { "x-investor-id": investorId },
      payload: {
        portfolioId,
        instrumentId: instId,
        side: "BUY",
        orderType: "MARKET",
        quantity: 1,
        idempotencyKey: ordKey,
      },
    });
    assert.equal(o1.statusCode, 201);

    const o2 = await app.inject({
      method: "POST",
      url: "/api/orders",
      headers: { "x-investor-id": investorId },
      payload: {
        portfolioId,
        instrumentId: instId,
        side: "BUY",
        orderType: "MARKET",
        quantity: 1,
        idempotencyKey: ordKey,
      },
    });
    assert.equal(o2.statusCode, 200);
    assert.equal(JSON.parse(o2.payload).data.deduplicated, true);

    const oMismatch = await app.inject({
      method: "POST",
      url: "/api/orders",
      headers: { "x-investor-id": investorId },
      payload: {
        portfolioId,
        instrumentId: instId,
        side: "BUY",
        orderType: "MARKET",
        quantity: 2,
        idempotencyKey: ordKey,
      },
    });
    assert.equal(oMismatch.statusCode, 409);

    // Cash simulation idempotency: same key + same payload = 200 deduplicated; different amount = 409
    const cashKey = `adv-cash-${runId}`;
    const c1 = await app.inject({
      method: "POST",
      url: "/api/portfolio/cash/simulate",
      headers: { "x-investor-id": investorId },
      payload: { portfolioId, type: "DEPOSIT", amount: 2500, idempotencyKey: cashKey },
    });
    assert.equal(c1.statusCode, 201);
    const balAfterC1 = JSON.parse(c1.payload).data.availableAmount;

    const c2 = await app.inject({
      method: "POST",
      url: "/api/portfolio/cash/simulate",
      headers: { "x-investor-id": investorId },
      payload: { portfolioId, type: "DEPOSIT", amount: 2500, idempotencyKey: cashKey },
    });
    assert.equal(c2.statusCode, 200);
    assert.equal(JSON.parse(c2.payload).data.deduplicated, true);
    assert.equal(JSON.parse(c2.payload).data.availableAmount, balAfterC1);

    const cMismatch = await app.inject({
      method: "POST",
      url: "/api/portfolio/cash/simulate",
      headers: { "x-investor-id": investorId },
      payload: { portfolioId, type: "DEPOSIT", amount: 3000, idempotencyKey: cashKey },
    });
    assert.equal(cMismatch.statusCode, 409);

    // Expired proposal cannot be approved
    const expRun = await app.inject({
      method: "POST",
      url: `/api/agent/run?portfolioId=${portfolioId}`,
      headers: { "x-investor-id": investorId },
    });
    const expProp = JSON.parse(expRun.payload).data;
    await db
      .update(agentProposals)
      .set({
        metadata: {
          ...(expProp.metadata ?? {}),
          expiresAt: "2020-01-01T00:00:00.000Z",
        },
      })
      .where(eq(agentProposals.id, expProp.id));

    const expApprove = await app.inject({
      method: "POST",
      url: `/api/agent/proposals/${expProp.id}/approve`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(expApprove.statusCode, 400);
    assert.match(expApprove.payload, /expired/i);
  });
});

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
    assert.equal(proposal.status, "PROPOSED");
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
});

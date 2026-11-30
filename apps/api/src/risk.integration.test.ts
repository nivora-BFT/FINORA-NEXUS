import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./index.js";
import { db, pool } from "./db/index.js";
import {
  cashBalances,
  investors,
  portfolioActivity,
  portfolios,
  riskLimits,
  riskSnapshots,
} from "./db/schema.js";

describe("Phase 5: Advanced Risk Intelligence & Monitoring", () => {
  let app: FastifyInstance;
  const runId = randomUUID().slice(0, 8);
  let investorId: string;
  let portfolioId: string;

  before(async () => {
    app = await buildApp({ logger: false });
    await app.ready();

    const [inv] = await db
      .insert(investors)
      .values({
        email: `risk-${runId}@finora.test`,
        fullName: "Risk Synthetic Investor",
        riskProfile: "moderate",
        isDemo: false,
      })
      .returning();
    investorId = inv.id;

    const [port] = await db
      .insert(portfolios)
      .values({
        investorId,
        name: `Risk Portfolio (${runId})`,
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
  });

  after(async () => {
    if (portfolioId) {
      await db.delete(portfolioActivity).where(eq(portfolioActivity.portfolioId, portfolioId));
      await db.delete(riskSnapshots).where(eq(riskSnapshots.portfolioId, portfolioId));
      await db.delete(riskLimits).where(eq(riskLimits.portfolioId, portfolioId));
      await db.delete(cashBalances).where(eq(cashBalances.portfolioId, portfolioId));
      await db.delete(portfolios).where(eq(portfolios.id, portfolioId));
    }
    if (investorId) {
      await db.delete(investors).where(eq(investors.id, investorId));
    }
    await app.close();
    await pool.end();
  });

  it("1. computes risk report, keeps unavailable metrics null, updates limits, and records snapshots", async () => {
    const repRes = await app.inject({
      method: "GET",
      url: `/api/risk/report?portfolioId=${portfolioId}`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(repRes.statusCode, 200);
    const rep = JSON.parse(repRes.payload).data;
    assert.equal(rep.metrics.cashPct, 100);
    assert.equal(rep.metrics.sharpeRatio, null);
    assert.equal(rep.metrics.annualizedVolatilityPct, null);

    const limRes = await app.inject({
      method: "PATCH",
      url: "/api/risk/limits",
      headers: { "x-investor-id": investorId },
      payload: {
        portfolioId,
        maxSingleHoldingPct: 25,
        minCashPct: 10,
        maxEquityPct: 60,
      },
    });
    assert.equal(limRes.statusCode, 200);
    assert.equal(JSON.parse(limRes.payload).data.limits.maxSingleHoldingPct, 25);

    const snapRes = await app.inject({
      method: "POST",
      url: `/api/risk/snapshots?portfolioId=${portfolioId}`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(snapRes.statusCode, 201);
  });
});

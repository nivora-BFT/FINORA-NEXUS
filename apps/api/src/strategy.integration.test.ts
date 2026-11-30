import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./index.js";
import { db, pool } from "./db/index.js";
import {
  investorProfileAudits,
  investorProfiles,
  investors,
  portfolioActivity,
  portfolios,
  strategyProposals,
} from "./db/schema.js";

describe("Phase 4: Financial Goals & Portfolio Strategy Engine", () => {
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
        email: `strat-${runId}@finora.test`,
        fullName: "Strategy Synthetic Investor",
        riskProfile: "moderate",
        isDemo: false,
      })
      .returning();
    investorId = inv.id;

    const [port] = await db
      .insert(portfolios)
      .values({
        investorId,
        name: `Strategy Portfolio (${runId})`,
        currency: "INR",
        status: "paper_only",
        isIllustrative: true,
      })
      .returning();
    portfolioId = port.id;

    await db.insert(investorProfiles).values({
      investorId,
      excludedAssetClasses: ["gold"],
    });
  });

  after(async () => {
    if (portfolioId) {
      await db.delete(portfolioActivity).where(eq(portfolioActivity.portfolioId, portfolioId));
      await db.delete(strategyProposals).where(eq(strategyProposals.portfolioId, portfolioId));
      await db.delete(portfolios).where(eq(portfolios.id, portfolioId));
    }
    if (investorId) {
      await db
        .delete(investorProfileAudits)
        .where(eq(investorProfileAudits.investorId, investorId));
      await db.delete(investorProfiles).where(eq(investorProfiles.investorId, investorId));
      await db.delete(investors).where(eq(investors.id, investorId));
    }
    await app.close();
    await pool.end();
  });

  it("1. computes deterministic multi-scenario inflation-adjusted goal plan", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/strategy/goal-plan",
      payload: {
        currentAmountInr: 100_000,
        targetAmountInr: 1_000_000,
        monthlyContributionInr: 10_000,
        years: 5,
        annualInflationRate: 0.06,
      },
    });
    assert.equal(res.statusCode, 200);
    const data = JSON.parse(res.payload).data;
    assert.ok(data.inflationAdjustedTargetInr > 1_300_000);
    assert.equal(data.scenarios.length, 3);
    assert.ok(data.requiredMonthlySipBaseInr > 0);
  });

  it("2. builds Portfolio Architect models respecting excluded assets and persists proposals", async () => {
    const archRes = await app.inject({
      method: "GET",
      url: `/api/strategy/architect?portfolioId=${portfolioId}`,
      headers: { "x-investor-id": investorId },
    });
    assert.equal(archRes.statusCode, 200);
    const arch = JSON.parse(archRes.payload).data;
    assert.equal(arch.models.length, 3);
    for (const model of arch.models) {
      assert.ok(!model.weights.some((w: { assetClass: string }) => w.assetClass === "gold"));
      const sum = model.weights.reduce(
        (s: number, w: { weightPct: number }) => s + w.weightPct,
        0,
      );
      assert.ok(Math.abs(sum - 100) < 0.2, `Weights must sum to 100, got ${sum}`);
    }

    const propRes = await app.inject({
      method: "POST",
      url: "/api/strategy/proposals",
      headers: { "x-investor-id": investorId },
      payload: { portfolioId, modelType: "risk_parity", approve: true },
    });
    assert.equal(propRes.statusCode, 201);
    assert.equal(JSON.parse(propRes.payload).data.status, "APPROVED");
  });
});

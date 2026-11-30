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
} from "./db/schema.js";

describe("Phase 3: Investor Intelligence & Onboarding", () => {
  let app: FastifyInstance;
  const runId = randomUUID().slice(0, 8);
  let investorId: string;

  before(async () => {
    app = await buildApp({ logger: false });
    await app.ready();

    const [inv] = await db
      .insert(investors)
      .values({
        email: `onboard-${runId}@finora.test`,
        fullName: "Onboarding Synthetic User",
        riskProfile: "moderate",
        isDemo: false,
      })
      .returning();
    investorId = inv.id;
  });

  after(async () => {
    if (investorId) {
      await db
        .delete(investorProfileAudits)
        .where(eq(investorProfileAudits.investorId, investorId));
      await db
        .delete(investorProfiles)
        .where(eq(investorProfiles.investorId, investorId));
      await db.delete(investors).where(eq(investors.id, investorId));
    }
    await app.close();
    await pool.end();
  });

  it("1. returns null capacity without inferring missing financial details", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/investor/profile",
      headers: { "x-investor-id": investorId },
    });
    assert.equal(res.statusCode, 200);
    const data = JSON.parse(res.payload).data;
    assert.equal(data.monthlyIncomeInr, null);
    assert.equal(data.riskCapacityScore, null);
    assert.equal(data.riskCapacityBand, "insufficient_data");
    assert.equal(data.onboardingCompleted, false);
  });

  it("2. saves onboarding progress, separates risk tolerance & capacity, records consent & audit", async () => {
    const step1 = await app.inject({
      method: "PATCH",
      url: "/api/investor/profile",
      headers: { "x-investor-id": investorId },
      payload: {
        monthlyIncomeInr: 150_000,
        monthlyExpensesInr: 60_000,
        totalAssetsInr: 2_000_000,
        totalLiabilitiesInr: 200_000,
        dependantsCount: 1,
        horizonYears: 12,
        riskToleranceScore: 35,
        consentDataProcessing: true,
        consentDisclaimerAck: true,
        onboardingStep: 5,
        onboardingCompleted: true,
      },
    });
    assert.equal(step1.statusCode, 200);
    const saved = JSON.parse(step1.payload).data;
    assert.equal(saved.riskToleranceBand, "conservative");
    assert.equal(saved.riskCapacityBand, "high");
    assert.ok(saved.riskCapacityScore >= 70);
    assert.ok(saved.consentTimestamp !== null);
    assert.equal(saved.onboardingCompleted, true);

    const auditsRes = await app.inject({
      method: "GET",
      url: "/api/investor/profile/audits",
      headers: { "x-investor-id": investorId },
    });
    assert.equal(auditsRes.statusCode, 200);
    const audits = JSON.parse(auditsRes.payload).data;
    assert.equal(audits.length, 1);
    assert.ok(audits[0].changedFields.includes("monthlyIncomeInr"));
  });

  it("3. rejects invalid negative financial inputs via Zod", async () => {
    const bad = await app.inject({
      method: "PATCH",
      url: "/api/investor/profile",
      headers: { "x-investor-id": investorId },
      payload: { monthlyIncomeInr: -5000 },
    });
    assert.equal(bad.statusCode, 400);
  });
});

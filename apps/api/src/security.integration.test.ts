import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./index.js";
import { db, pool } from "./db/index.js";
import {
  authSessions,
  cashBalances,
  financialGoals,
  investors,
  portfolioActivity,
  portfolios,
  securityAuditLogs,
} from "./db/schema.js";
import { hashPassword, verifyPassword } from "./services/authService.js";

describe("Phase 7: Security & Multi-User Authentication", () => {
  let app: FastifyInstance;
  const runId = randomUUID().slice(0, 8);
  const email = `sec-${runId}@finora.test`;
  const password = "StrongPassword#2026";
  let createdInvestorId: string | null = null;

  before(async () => {
    app = await buildApp({ logger: false, enableRateLimit: false });
    await app.ready();
  });

  after(async () => {
    if (createdInvestorId) {
      const ports = await db
        .select()
        .from(portfolios)
        .where(eq(portfolios.investorId, createdInvestorId));
      for (const p of ports) {
        await db.delete(portfolioActivity).where(eq(portfolioActivity.portfolioId, p.id));
        await db.delete(financialGoals).where(eq(financialGoals.portfolioId, p.id));
        await db.delete(cashBalances).where(eq(cashBalances.portfolioId, p.id));
        await db.delete(portfolios).where(eq(portfolios.id, p.id));
      }
      await db.delete(authSessions).where(eq(authSessions.investorId, createdInvestorId));
      await db
        .delete(securityAuditLogs)
        .where(eq(securityAuditLogs.investorId, createdInvestorId));
      await db.delete(investors).where(eq(investors.id, createdInvestorId));
    }
    await app.close();
    await pool.end();
  });

  it("1. hashes passwords with scrypt and never stores plaintext", () => {
    const hash = hashPassword(password);
    assert.ok(!hash.includes(password));
    assert.equal(verifyPassword(password, hash), true);
    assert.equal(verifyPassword("wrong", hash), false);
  });

  it("2. registers user, issues HttpOnly cookie, enforces CSRF, blocks spoofed headers, and revokes on logout", async () => {
    const reg = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { email, fullName: "Security Tester", password },
    });
    assert.equal(reg.statusCode, 201);
    assert.equal(reg.headers["x-content-type-options"], "nosniff");
    assert.equal(reg.headers["x-frame-options"], "DENY");

    const regBody = JSON.parse(reg.payload).data;
    createdInvestorId = regBody.investor.id;
    const csrfToken = regBody.csrfToken as string;
    const setCookie = reg.headers["set-cookie"] as string;
    assert.ok(setCookie.includes("HttpOnly"));
    const cookiePair = setCookie.split(";")[0];

    // Authenticated /api/auth/me
    const me = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { cookie: cookiePair },
    });
    assert.equal(JSON.parse(me.payload).data.authenticated, true);

    // Mutating request without CSRF token -> 403
    const noCsrf = await app.inject({
      method: "POST",
      url: "/api/goals",
      headers: { cookie: cookiePair },
      payload: { name: "CSRF Test", targetAmount: 10000, targetDate: "2028-01-01" },
    });
    assert.equal(noCsrf.statusCode, 403);

    // Mutating request WITH valid CSRF token -> 201 (even if spoofed x-investor-id sent, session wins)
    const withCsrf = await app.inject({
      method: "POST",
      url: "/api/goals",
      headers: {
        cookie: cookiePair,
        "x-csrf-token": csrfToken,
        "x-investor-id": randomUUID(),
      },
      payload: { name: "Auth Goal", targetAmount: 50000, targetDate: "2028-01-01" },
    });
    assert.equal(withCsrf.statusCode, 201);

    // Logout revokes session
    const out = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { cookie: cookiePair, "x-csrf-token": csrfToken },
    });
    assert.equal(out.statusCode, 200);

    // Reusing revoked cookie -> 401
    const afterLogout = await app.inject({
      method: "GET",
      url: "/api/portfolio",
      headers: { cookie: cookiePair },
    });
    assert.equal(afterLogout.statusCode, 401);
  });
});

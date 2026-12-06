import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./index.js";
import { db, pool } from "./db/index.js";
import {
  cashBalances,
  instrumentPriceHistory,
  instruments,
  investors,
  portfolios,
  securityAuditLogs,
} from "./db/schema.js";
import type { FirebaseTokenVerifier } from "./services/firebaseAuthAdapter.js";
import { ingestSheetsStagingBatch } from "./market-data/sheetsIngestionService.js";

describe("Firebase Auth Adapter & Google Sheets Staging Integration", () => {
  let app: FastifyInstance;
  const runId = randomUUID().slice(0, 8);
  const testEmail = `fb-${runId}@finora.test`;
  const createdInvestorIds: string[] = [];
  let testInstrumentId: string;

  const mockVerifier: FirebaseTokenVerifier = {
    async verifyIdToken(idToken: string) {
      if (idToken === "valid-firebase-token") {
        return {
          uid: `fb-uid-${runId}`,
          email: testEmail,
          emailVerified: true,
          name: "Firebase Test Investor",
        };
      }
      if (idToken === "other-firebase-token") {
        return {
          uid: `fb-other-${runId}`,
          email: `other-${runId}@finora.test`,
          emailVerified: true,
          name: "Other Firebase Investor",
        };
      }
      if (idToken === "conflict-uid-same-email-token") {
        return {
          uid: `fb-conflict-${runId}`,
          email: testEmail,
          emailVerified: true,
          name: "Conflicting UID",
        };
      }
      if (idToken === "revoked-firebase-token") {
        throw new Error("Firebase ID token has been revoked.");
      }
      if (idToken === "unverified-email-token") {
        return {
          uid: `fb-unv-${runId}`,
          email: `unv-${runId}@finora.test`,
          emailVerified: false,
          name: "Unverified User",
        };
      }
      throw new Error("Invalid Firebase token");
    },
  };

  before(async () => {
    app = await buildApp({
      logger: false,
      firebaseTokenVerifier: mockVerifier,
      requireFirebaseConfigured: true,
    });
    await app.ready();

    const [inst] = await db
      .insert(instruments)
      .values({
        symbol: `GS_MF_${runId.toUpperCase()}`,
        name: "Sheets Test Mutual Fund",
        assetClass: "mutual_fund",
        exchange: "AMFI",
        currency: "INR",
        referencePrice: "105.0000",
        priceSource: "AMFI",
        isActive: true,
      })
      .returning();
    testInstrumentId = inst.id;
  });

  after(async () => {
    if (testInstrumentId) {
      await db
        .delete(instrumentPriceHistory)
        .where(eq(instrumentPriceHistory.instrumentId, testInstrumentId));
      await db.delete(instruments).where(eq(instruments.id, testInstrumentId));
    }
    const foundInvs = await db
      .select()
      .from(investors)
      .where(inArray(investors.email, [testEmail, `other-${runId}@finora.test`]));
    for (const inv of foundInvs) createdInvestorIds.push(inv.id);
    const uniqueInvIds = Array.from(new Set(createdInvestorIds));
    if (uniqueInvIds.length > 0) {
      const pfs = await db
        .select()
        .from(portfolios)
        .where(inArray(portfolios.investorId, uniqueInvIds));
      const pfIds = pfs.map((p) => p.id);
      if (pfIds.length > 0) {
        await db.delete(cashBalances).where(inArray(cashBalances.portfolioId, pfIds));
        await db.delete(portfolios).where(inArray(portfolios.id, pfIds));
      }
      await db
        .delete(securityAuditLogs)
        .where(inArray(securityAuditLogs.investorId, uniqueInvIds));
      await db.delete(investors).where(inArray(investors.id, uniqueInvIds));
    }
    await app.close();
    await pool.end();
  });

  it("1. verifies Firebase Bearer tokens fail-closed, provisions once without duplicates, and ignores spoofed headers", async () => {
    const provRes = await app.inject({ method: "GET", url: "/api/auth/providers" });
    assert.equal(provRes.statusCode, 200);
    assert.equal(JSON.parse(provRes.payload).data.localCookieAuth, true);

    // Invalid token -> 401
    const badRes = await app.inject({
      method: "GET",
      url: "/api/portfolio",
      headers: { authorization: "Bearer bad-token" },
    });
    assert.equal(badRes.statusCode, 401);

    // Unverified email -> 403
    const unvRes = await app.inject({
      method: "GET",
      url: "/api/portfolio",
      headers: { authorization: "Bearer unverified-email-token" },
    });
    assert.equal(unvRes.statusCode, 403);

    // Valid token + spoofed x-investor-id -> resolves verified investor, overrides spoofed header
    const ok1 = await app.inject({
      method: "GET",
      url: "/api/portfolio",
      headers: {
        authorization: "Bearer valid-firebase-token",
        "x-investor-id": randomUUID(),
      },
    });
    assert.equal(ok1.statusCode, 200);
    const pfId1 = JSON.parse(ok1.payload).data.portfolioId;

    // Second login does not create duplicate investor
    const ok2 = await app.inject({
      method: "GET",
      url: "/api/portfolio",
      headers: { authorization: "Bearer valid-firebase-token" },
    });
    assert.equal(ok2.statusCode, 200);
    assert.equal(JSON.parse(ok2.payload).data.portfolioId, pfId1);

    // Revoked token -> 401
    const revRes = await app.inject({
      method: "GET",
      url: "/api/portfolio",
      headers: { authorization: "Bearer revoked-firebase-token" },
    });
    assert.equal(revRes.statusCode, 401);

    // Empty Bearer token -> 401
    const emptyBearer = await app.inject({
      method: "GET",
      url: "/api/portfolio",
      headers: { authorization: "Bearer   " },
    });
    assert.equal(emptyBearer.statusCode, 401);

    // Account-linking conflict: same email with a different UID -> 409 Conflict
    const conflictRes = await app.inject({
      method: "GET",
      url: "/api/portfolio",
      headers: { authorization: "Bearer conflict-uid-same-email-token" },
    });
    assert.equal(conflictRes.statusCode, 409);

    // Cross-investor portfolio isolation -> 403 Forbidden
    const crossRes = await app.inject({
      method: "GET",
      url: `/api/portfolio?portfolioId=${pfId1}`,
      headers: { authorization: "Bearer other-firebase-token" },
    });
    assert.equal(crossRes.statusCode, 403);

    // /api/auth/me & /api/auth/firebase/exchange agree on Firebase identity
    const meRes = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { authorization: "Bearer valid-firebase-token" },
    });
    assert.equal(meRes.statusCode, 200);
    assert.equal(JSON.parse(meRes.payload).data.authMode, "firebase");

    const exRes = await app.inject({
      method: "POST",
      url: "/api/auth/firebase/exchange",
      headers: { authorization: "Bearer valid-firebase-token" },
    });
    assert.equal(exRes.statusCode, 200);
    assert.equal(JSON.parse(exRes.payload).data.authMode, "firebase_bearer");

    // Public mode blocks demo-login
    const prevMode = process.env.FINORA_MODE;
    process.env.FINORA_MODE = "public";
    try {
      const demoPub = await app.inject({ method: "POST", url: "/api/auth/demo-login" });
      assert.equal(demoPub.statusCode, 403);
    } finally {
      process.env.FINORA_MODE = prevMode ?? "local";
    }
  });

  it("2. protects Google Sheets ingestion with secret, rejects invalid/future/unentitled rows, and deduplicates valid local rows", async () => {
    const prevSecret = process.env.SHEETS_INGESTION_SECRET;
    const prevMode = process.env.FINORA_MODE;
    process.env.SHEETS_INGESTION_SECRET = "test-sheets-secret-12345";
    process.env.FINORA_MODE = "local";

    try {
      // Missing/wrong secret -> 401
      const unauth = await app.inject({
        method: "POST",
        url: "/api/market-data/ingest/sheets",
        headers: { "x-finora-sheets-secret": "wrong-secret" },
        payload: { sourceSystem: "GOOGLE_SHEETS", batchId: "b0", rows: [] },
      });
      assert.equal(unauth.statusCode, 401);

      const sym = `GS_MF_${runId.toUpperCase()}`;
      const validTs = new Date(Date.now() - 60_000).toISOString();
      const futureTs = new Date(Date.now() + 3_600_000).toISOString();

      // Mixed batch: 1 valid local AMFI row, 1 future timestamp, 1 DENIED TRUEDATA row, 1 SYNTHETIC_TEST row
      const res1 = await app.inject({
        method: "POST",
        url: "/api/market-data/ingest/sheets",
        headers: { "x-finora-sheets-secret": "test-sheets-secret-12345" },
        payload: {
          sourceSystem: "GOOGLE_SHEETS",
          batchId: `batch-${runId}-1`,
          rows: [
            {
              symbol: sym,
              assetClass: "mutual_fund",
              exchange: "AMFI",
              providerCode: "AMFI",
              priceOrNav: 106.25,
              currency: "INR",
              sourceTimestamp: validTs,
              priceType: "DAILY_NAV",
              provenance: "DELAYED",
              sourceReference: "sheets_test_1",
            },
            {
              symbol: sym,
              assetClass: "mutual_fund",
              exchange: "AMFI",
              providerCode: "AMFI",
              priceOrNav: 107.0,
              currency: "INR",
              sourceTimestamp: futureTs,
              priceType: "DAILY_NAV",
              provenance: "DELAYED",
              sourceReference: "sheets_future",
            },
            {
              symbol: sym,
              assetClass: "equity",
              exchange: "NSE",
              providerCode: "TRUEDATA",
              priceOrNav: 2500.0,
              currency: "INR",
              sourceTimestamp: validTs,
              priceType: "EOD_CLOSE",
              provenance: "DELAYED",
              sourceReference: "sheets_denied",
            },
            {
              symbol: sym,
              assetClass: "mutual_fund",
              exchange: "AMFI",
              providerCode: "SYNTHETIC_TEST",
              priceOrNav: 99.0,
              currency: "INR",
              sourceTimestamp: validTs,
              priceType: "SYNTHETIC_TEST",
              provenance: "SYNTHETIC_TEST",
              sourceReference: "sheets_synth",
            },
          ],
        },
      });
      assert.equal(res1.statusCode, 200);
      const d1 = JSON.parse(res1.payload).data;
      assert.equal(d1.insertedCount, 1);
      assert.equal(d1.rejectedCount, 3);

      // Replay same valid row -> deduplicated
      const resDup = await ingestSheetsStagingBatch({
        sourceSystem: "GOOGLE_SHEETS",
        batchId: `batch-${runId}-2`,
        rows: [
          {
            symbol: sym,
            assetClass: "mutual_fund",
            exchange: "AMFI",
            providerCode: "AMFI",
            priceOrNav: 106.25,
            currency: "INR",
            sourceTimestamp: validTs,
            priceType: "DAILY_NAV",
            provenance: "DELAYED",
            sourceReference: "sheets_test_1",
          },
        ],
      });
      assert.equal(resDup.insertedCount, 0);
      assert.equal(resDup.duplicateCount, 1);

      // Public mode blocks AMFI storage from Sheets
      process.env.FINORA_MODE = "public";
      const resPub = await ingestSheetsStagingBatch({
        sourceSystem: "GOOGLE_SHEETS",
        batchId: `batch-${runId}-3`,
        rows: [
          {
            symbol: sym,
            assetClass: "mutual_fund",
            exchange: "AMFI",
            providerCode: "AMFI",
            priceOrNav: 108.0,
            currency: "INR",
            sourceTimestamp: validTs,
            priceType: "DAILY_NAV",
            provenance: "DELAYED",
            sourceReference: "sheets_pub_blocked",
          },
        ],
      });
      assert.equal(resPub.insertedCount, 0);
      assert.equal(resPub.rejectedCount, 1);
    } finally {
      process.env.SHEETS_INGESTION_SECRET = prevSecret;
      process.env.FINORA_MODE = prevMode ?? "local";
    }
  });
});

import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { db, pool } from "./db/index.js";
import { dataEntitlementRecords, instruments, marketDataProviders } from "./db/schema.js";
import {
  normalizedMarketQuoteSchema,
  normalizedOhlcvCandleSchema,
  validateCandleObservation,
  validateQuoteObservation,
} from "./market-data/contracts.js";
import {
  ALL_ENTITLEMENT_CATEGORIES,
  EntitlementRegistry,
  defaultEntitlementRegistry,
} from "./market-data/entitlementRegistry.js";
import {
  SyntheticTestMarketFeedProvider,
  UnavailableMarketFeedProvider,
} from "./market-data/feedProvider.js";

describe("Stage MF-1: Market Feed Foundation & Data Entitlement Architecture", () => {
  after(async () => {
    // Clean up any synthetic test entitlement rows created during tests
    await db
      .delete(dataEntitlementRecords)
      .where(eq(dataEntitlementRecords.providerCode, "SYNTHETIC_TEST_TMP"));
    await pool.end();
  });

  it("1. validates synthetic quotes and OHLCV candles with strict Zod bounds", () => {
    const known = new Set(["SYNTHETIC_TEST"]);
    const now = new Date("2026-12-05T10:30:00.000Z");
    const srcTs = "2026-12-05T10:15:00.000Z";

    const q = validateQuoteObservation(
      {
        instrumentId: "syn-1",
        symbol: "SYNTH_ALPHA",
        exchange: "TEST_EX",
        price: 105.5,
        previousClose: 100.0,
        volume: 2500,
        sourceId: "SYNTHETIC_TEST",
        sourceTimestamp: srcTs,
        retrievalTimestamp: now.toISOString(),
        dataClassification: "VERIFIED_DELAYED",
        delayMinutes: 15,
        isSyntheticTestData: true,
      },
      known,
      now,
    );

    assert.equal(q.validationStatus, "VALID");
    assert.equal(q.freshnessStatus, "DELAYED");
    assert.equal(q.change, 5.5);
    assert.equal(q.changePct, 5.5);
    assert.equal(q.isSyntheticTestData, true);
    assert.doesNotThrow(() => normalizedMarketQuoteSchema.parse(q));

    const validCandle = validateCandleObservation(
      {
        instrumentId: "syn-1",
        symbol: "SYNTH_ALPHA",
        interval: "1d",
        candleTimestamp: srcTs,
        open: 100,
        high: 108,
        low: 99,
        close: 105.5,
        volume: 2500,
        sourceId: "SYNTHETIC_TEST",
        sourceTimestamp: srcTs,
        retrievalTimestamp: now.toISOString(),
        dataClassification: "SYNTHETIC_TEST",
        delayMinutes: 15,
        isSyntheticTestData: true,
      },
      known,
    );
    assert.equal(validCandle.valid, true);
    if (validCandle.valid) {
      assert.doesNotThrow(() => normalizedOhlcvCandleSchema.parse(validCandle.candle));
    }

    // Invalid OHLC bounds (high < open) must fail
    const badCandle = validateCandleObservation(
      {
        instrumentId: "syn-1",
        symbol: "SYNTH_ALPHA",
        interval: "1d",
        candleTimestamp: srcTs,
        open: 110,
        high: 105,
        low: 99,
        close: 102,
        volume: 100,
        sourceId: "SYNTHETIC_TEST",
        sourceTimestamp: srcTs,
        retrievalTimestamp: now.toISOString(),
        dataClassification: "SYNTHETIC_TEST",
        delayMinutes: 15,
        isSyntheticTestData: true,
      },
      known,
    );
    assert.equal(badCandle.valid, false);
    if (!badCandle.valid) {
      assert.equal(badCandle.status, "REJECTED_INVALID_VALUE");
    }
  });

  it("2. rejects missing/invalid timestamps and unknown providers without treating them as verified", () => {
    const known = new Set(["SYNTHETIC_TEST"]);
    const now = new Date("2026-12-05T10:30:00.000Z");

    const missingTs = validateQuoteObservation(
      {
        instrumentId: "syn-1",
        symbol: "SYNTH_ALPHA",
        exchange: "TEST_EX",
        price: 100,
        sourceId: "SYNTHETIC_TEST",
        sourceTimestamp: null,
        dataClassification: "VERIFIED_DELAYED",
      },
      known,
      now,
    );
    assert.equal(missingTs.validationStatus, "REJECTED_MISSING_TIMESTAMP");
    assert.equal(missingTs.dataClassification, "UNAVAILABLE");
    assert.equal(missingTs.freshnessStatus, "UNAVAILABLE");
    assert.equal(missingTs.price, null);

    const unknownSource = validateQuoteObservation(
      {
        instrumentId: "syn-1",
        symbol: "SYNTH_ALPHA",
        exchange: "TEST_EX",
        price: 100,
        sourceId: "UNREGISTERED_SCRAPER",
        sourceTimestamp: "2026-12-05T10:15:00.000Z",
        dataClassification: "VERIFIED_DELAYED",
      },
      known,
      now,
    );
    assert.equal(unknownSource.validationStatus, "REJECTED_UNKNOWN_SOURCE");
    assert.equal(unknownSource.dataClassification, "UNAVAILABLE");
    assert.equal(unknownSource.price, null);
  });

  it("3. enforces 6-part entitlement allow/deny/unknown rules and fail-closed public mode", () => {
    // Unknown provider -> fail-closed UNKNOWN / permitted=false
    for (const cat of ALL_ENTITLEMENT_CATEGORIES) {
      const ev = defaultEntitlementRegistry.evaluate({
        providerCode: "NON_EXISTENT_PROVIDER",
        usageCategory: cat,
        deploymentMode: "local",
      });
      assert.equal(ev.permitted, false);
      assert.equal(ev.effectiveStatus, "UNKNOWN");
    }

    // AMFI in local mode: personal_local_display allowed, redistribution_export denied
    const amfiLocal = defaultEntitlementRegistry.evaluate({
      providerCode: "AMFI",
      usageCategory: "personal_local_display",
      instrumentScope: "MUTUAL_FUND",
      deploymentMode: "local",
    });
    assert.equal(amfiLocal.permitted, true);

    const amfiRedist = defaultEntitlementRegistry.evaluate({
      providerCode: "AMFI",
      usageCategory: "redistribution_export",
      instrumentScope: "MUTUAL_FUND",
      deploymentMode: "local",
    });
    assert.equal(amfiRedist.permitted, false);
    assert.equal(amfiRedist.effectiveStatus, "DENIED");

    // AMFI in public mode: public_display is UNKNOWN -> denied fail-closed
    const amfiPublic = defaultEntitlementRegistry.evaluate({
      providerCode: "AMFI",
      usageCategory: "public_display",
      instrumentScope: "MUTUAL_FUND",
      deploymentMode: "public",
    });
    assert.equal(amfiPublic.permitted, false);
    assert.equal(amfiPublic.effectiveStatus, "UNKNOWN");

    // Upstox in local mode: personal_local_display allowed, paper_trading_usage denied
    const upstoxPersonal = defaultEntitlementRegistry.evaluate({
      providerCode: "UPSTOX",
      usageCategory: "personal_local_display",
      deploymentMode: "local",
    });
    assert.equal(upstoxPersonal.permitted, true);

    const upstoxPaper = defaultEntitlementRegistry.evaluate({
      providerCode: "UPSTOX",
      usageCategory: "paper_trading_usage",
      deploymentMode: "local",
    });
    assert.equal(upstoxPaper.permitted, false);
    assert.equal(upstoxPaper.effectiveStatus, "DENIED");

    // TrueData Free Workspace: all categories denied at ₹0 (no API access)
    const truedataLocal = defaultEntitlementRegistry.evaluate({
      providerCode: "TRUEDATA",
      usageCategory: "personal_local_display",
      deploymentMode: "local",
    });
    assert.equal(truedataLocal.permitted, false);
    assert.equal(truedataLocal.effectiveStatus, "DENIED");
  });

  it("4. denies expired or invalid entitlement evidence fail-closed", () => {
    const customReg = new EntitlementRegistry([
      {
        providerCode: "TEST_PROV",
        instrumentScope: "*",
        usageCategory: "personal_local_display",
        status: "ALLOWED",
        termsReference: "Temporary eval terms",
        reviewedAt: "2026-01-01T00:00:00.000Z",
        expiresAt: "2026-06-01T00:00:00.000Z",
        restrictionReason: "Expired test grant",
      },
    ]);

    const res = customReg.evaluate({
      providerCode: "TEST_PROV",
      usageCategory: "personal_local_display",
      deploymentMode: "local",
      now: new Date("2026-12-05T00:00:00.000Z"),
    });
    assert.equal(res.permitted, false);
    assert.equal(res.isExpired, true);
    assert.equal(res.effectiveStatus, "DENIED");
  });

  it("5. UnavailableMarketFeedProvider & SyntheticTestMarketFeedProvider behave safely", async () => {
    const unavail = new UnavailableMarketFeedProvider(
      {
        sourceId: "NSE_OFFICIAL",
        providerName: "NSE Data & Analytics",
        attributionText: "NSE license required",
        termsReference: "NSE Data Agreement",
        commercialCleared: false,
        personalNonCommercialOnly: false,
      },
      "No licensed NSE feed configured",
    );

    assert.equal(await unavail.getAvailabilityStatus(), "UNAVAILABLE_NOT_CONFIGURED");
    const unavailQuotes = await unavail.getLatestQuotes(["NIFTY 50"]);
    assert.equal(unavailQuotes.length, 1);
    assert.equal(unavailQuotes[0]?.price, null);
    assert.equal(unavailQuotes[0]?.freshnessStatus, "UNAVAILABLE");
    assert.deepEqual(await unavail.searchInstruments("NIFTY"), []);

    const syn = new SyntheticTestMarketFeedProvider();
    assert.equal(await syn.getAvailabilityStatus(), "READY");
    const synQuotes = await syn.getLatestQuotes(["SYNTH_ALPHA"]);
    assert.equal(synQuotes[0]?.isSyntheticTestData, true);
    assert.equal(synQuotes[0]?.dataClassification, "SYNTHETIC_TEST");
    assert.equal(synQuotes[0]?.validationStatus, "VALID");
    const synCandles = await syn.getHistoricalCandles(
      "SYNTH_ALPHA",
      "1d",
      new Date("2026-12-04T00:00:00.000Z"),
      new Date("2026-12-05T00:00:00.000Z"),
    );
    assert.equal(synCandles.length, 1);
    assert.equal(synCandles[0]?.isSyntheticTestData, true);
  });

  it("6. verifies additive Drizzle migration in isolated finora_dev without mutating existing records", async () => {
    // Existing synthetic seed instruments must remain intact
    const existingInstruments = await db.select().from(instruments);
    assert.ok(existingInstruments.length >= 1);

    // New columns on market_data_providers must be queryable
    const providers = await db.select().from(marketDataProviders);
    assert.ok(Array.isArray(providers));

    // Insert & verify a synthetic entitlement record in data_entitlement_records
    const [inserted] = await db
      .insert(dataEntitlementRecords)
      .values({
        providerCode: "SYNTHETIC_TEST_TMP",
        instrumentScope: "*",
        usageCategory: "personal_local_display",
        status: "ALLOWED",
        termsReference: "Isolated Stage MF-1 test",
        restrictionReason: "Synthetic migration check",
        reviewedAt: new Date("2026-12-05T00:00:00.000Z"),
      })
      .returning();

    assert.equal(inserted?.providerCode, "SYNTHETIC_TEST_TMP");
    assert.equal(inserted?.status, "ALLOWED");
  });

  it("7. rejects empty/whitespace termsReference and conflicting ALLOWED/DENIED records in both orders", () => {
    const emptyTermsReg = new EntitlementRegistry([
      {
        providerCode: "SYNTH_EVIDENCE",
        instrumentScope: "*",
        usageCategory: "personal_local_display",
        status: "ALLOWED",
        termsReference: "",
        reviewedAt: "2026-12-05T00:00:00.000Z",
        expiresAt: null,
        restrictionReason: "Empty terms",
      },
      {
        providerCode: "SYNTH_WS_EVIDENCE",
        instrumentScope: "*",
        usageCategory: "personal_local_display",
        status: "ALLOWED",
        termsReference: "   \t\n  ",
        reviewedAt: "2026-12-05T00:00:00.000Z",
        expiresAt: null,
        restrictionReason: "Whitespace terms",
      },
    ]);

    const r1 = emptyTermsReg.evaluate({
      providerCode: "SYNTH_EVIDENCE",
      usageCategory: "personal_local_display",
      deploymentMode: "local",
    });
    assert.equal(r1.permitted, false);

    const r2 = emptyTermsReg.evaluate({
      providerCode: "SYNTH_WS_EVIDENCE",
      usageCategory: "personal_local_display",
      deploymentMode: "local",
    });
    assert.equal(r2.permitted, false);

    const allowedRec = {
      providerCode: "SYNTH_CONFLICT",
      instrumentScope: "*",
      usageCategory: "personal_local_display" as const,
      status: "ALLOWED" as const,
      termsReference: "Synthetic terms A",
      reviewedAt: "2026-12-05T00:00:00.000Z",
      expiresAt: null,
      restrictionReason: "Allowed entry",
    };
    const deniedRec = {
      providerCode: "SYNTH_CONFLICT",
      instrumentScope: "*",
      usageCategory: "personal_local_display" as const,
      status: "DENIED" as const,
      termsReference: "Synthetic terms B",
      reviewedAt: "2026-12-05T00:00:00.000Z",
      expiresAt: null,
      restrictionReason: "Denied entry",
    };

    const conflictOrderA = new EntitlementRegistry([allowedRec, deniedRec]);
    const conflictOrderB = new EntitlementRegistry([deniedRec, allowedRec]);

    const evalA = conflictOrderA.evaluate({
      providerCode: "SYNTH_CONFLICT",
      usageCategory: "personal_local_display",
      deploymentMode: "local",
    });
    const evalB = conflictOrderB.evaluate({
      providerCode: "SYNTH_CONFLICT",
      usageCategory: "personal_local_display",
      deploymentMode: "local",
    });
    assert.equal(evalA.permitted, false);
    assert.equal(evalA.effectiveStatus, "DENIED");
    assert.equal(evalB.permitted, false);
    assert.equal(evalB.effectiveStatus, "DENIED");
  });

  it("8. enforces exact expiry boundary, invalid review/expiry timestamps, scope mismatch, and public-mode isolation", () => {
    const boundaryNow = new Date("2026-12-05T10:00:00.000Z");
    const reg = new EntitlementRegistry([
      {
        providerCode: "SYNTH_BOUNDARY",
        instrumentScope: "*",
        usageCategory: "personal_local_display",
        status: "ALLOWED",
        termsReference: "Synthetic boundary terms",
        reviewedAt: "2026-12-01T00:00:00.000Z",
        expiresAt: "2026-12-05T10:00:00.000Z", // exact boundary === now
        restrictionReason: "Boundary check",
      },
      {
        providerCode: "SYNTH_BAD_TS",
        instrumentScope: "*",
        usageCategory: "personal_local_display",
        status: "ALLOWED",
        termsReference: "Synthetic bad timestamp terms",
        reviewedAt: "not-a-date",
        expiresAt: null,
        restrictionReason: "Bad reviewedAt",
      },
      {
        providerCode: "SYNTH_BAD_EXP",
        instrumentScope: "*",
        usageCategory: "personal_local_display",
        status: "ALLOWED",
        termsReference: "Synthetic bad expiry terms",
        reviewedAt: "2026-12-01T00:00:00.000Z",
        expiresAt: "invalid-expiry",
        restrictionReason: "Bad expiresAt",
      },
      {
        providerCode: "SYNTH_PUB_ONLY",
        instrumentScope: "*",
        usageCategory: "public_display",
        status: "ALLOWED",
        termsReference: "Synthetic public display terms",
        reviewedAt: "2026-12-01T00:00:00.000Z",
        expiresAt: null,
        restrictionReason: "Public display only",
      },
      {
        providerCode: "SYNTH_PUB_ONLY",
        instrumentScope: "*",
        usageCategory: "personal_local_display",
        status: "ALLOWED",
        termsReference: "Synthetic personal display terms",
        reviewedAt: "2026-12-01T00:00:00.000Z",
        expiresAt: null,
        restrictionReason: "Personal local only",
      },
    ]);

    // Exact expiry boundary must deny
    const boundaryEval = reg.evaluate({
      providerCode: "SYNTH_BOUNDARY",
      usageCategory: "personal_local_display",
      deploymentMode: "local",
      now: boundaryNow,
    });
    assert.equal(boundaryEval.permitted, false);
    assert.equal(boundaryEval.isExpired, true);

    // Invalid reviewedAt & expiresAt must deny
    assert.equal(
      reg.evaluate({
        providerCode: "SYNTH_BAD_TS",
        usageCategory: "personal_local_display",
        deploymentMode: "local",
        now: boundaryNow,
      }).permitted,
      false,
    );
    assert.equal(
      reg.evaluate({
        providerCode: "SYNTH_BAD_EXP",
        usageCategory: "personal_local_display",
        deploymentMode: "local",
        now: boundaryNow,
      }).permitted,
      false,
    );

    // Provider/instrument scope mismatch (AMFI only covers MUTUAL_FUND, not NSE_EQUITY)
    const scopeMismatch = defaultEntitlementRegistry.evaluate({
      providerCode: "AMFI",
      instrumentScope: "NSE_EQUITY",
      usageCategory: "personal_local_display",
      deploymentMode: "local",
    });
    assert.equal(scopeMismatch.permitted, false);
    assert.equal(scopeMismatch.effectiveStatus, "UNKNOWN");

    // Public mode must deny personal_local_display even when ALLOWED
    const publicPersonal = reg.evaluate({
      providerCode: "SYNTH_PUB_ONLY",
      usageCategory: "personal_local_display",
      deploymentMode: "public",
      now: boundaryNow,
    });
    assert.equal(publicPersonal.permitted, false);
    assert.equal(publicPersonal.effectiveStatus, "DENIED");

    // Public display permission must NOT implicitly grant other categories (e.g. storage, analytics, paper, redistribution)
    for (const cat of [
      "storage_historical_retention",
      "derived_calculations_analytics",
      "paper_trading_usage",
      "redistribution_export",
    ] as const) {
      const implicitCheck = reg.evaluate({
        providerCode: "SYNTH_PUB_ONLY",
        usageCategory: cat,
        deploymentMode: "public",
        now: boundaryNow,
      });
      assert.equal(implicitCheck.permitted, false);
      assert.equal(implicitCheck.effectiveStatus, "UNKNOWN");
    }
  });

  it("9. enforces 60-second future clock-skew tolerance and rejects invalid retrieval timestamps on quotes and candles", () => {
    const known = new Set(["SYNTHETIC_TEST"]);
    const now = new Date("2026-12-05T10:30:00.000Z");
    const withinSkew = new Date(now.getTime() + 45_000).toISOString(); // +45s (allowed)
    const beyondSkew = new Date(now.getTime() + 61_000).toISOString(); // +61s (rejected)

    // Quote within 60s skew -> VALID
    const qOk = validateQuoteObservation(
      {
        instrumentId: "syn-1",
        symbol: "SYNTH_ALPHA",
        exchange: "TEST_EX",
        price: 100,
        sourceId: "SYNTHETIC_TEST",
        sourceTimestamp: withinSkew,
        retrievalTimestamp: now.toISOString(),
        dataClassification: "SYNTHETIC_TEST",
        isSyntheticTestData: true,
      },
      known,
      now,
    );
    assert.equal(qOk.validationStatus, "VALID");

    // Quote beyond 60s skew -> REJECTED_INVALID_VALUE / UNAVAILABLE
    const qFuture = validateQuoteObservation(
      {
        instrumentId: "syn-1",
        symbol: "SYNTH_ALPHA",
        exchange: "TEST_EX",
        price: 100,
        sourceId: "SYNTHETIC_TEST",
        sourceTimestamp: beyondSkew,
        retrievalTimestamp: now.toISOString(),
        dataClassification: "VERIFIED_DELAYED",
        isSyntheticTestData: true,
      },
      known,
      now,
    );
    assert.equal(qFuture.validationStatus, "REJECTED_INVALID_VALUE");
    assert.equal(qFuture.freshnessStatus, "UNAVAILABLE");
    assert.equal(qFuture.dataClassification, "UNAVAILABLE");
    assert.equal(qFuture.price, null);

    // Invalid explicitly supplied quote retrievalTimestamp -> REJECTED_MISSING_TIMESTAMP / UNAVAILABLE
    const qBadRetrieval = validateQuoteObservation(
      {
        instrumentId: "syn-1",
        symbol: "SYNTH_ALPHA",
        exchange: "TEST_EX",
        price: 100,
        sourceId: "SYNTHETIC_TEST",
        sourceTimestamp: now.toISOString(),
        retrievalTimestamp: "not-a-timestamp",
        dataClassification: "VERIFIED_DELAYED",
        isSyntheticTestData: true,
      },
      known,
      now,
    );
    assert.equal(qBadRetrieval.validationStatus, "REJECTED_MISSING_TIMESTAMP");
    assert.equal(qBadRetrieval.freshnessStatus, "UNAVAILABLE");
    assert.equal(qBadRetrieval.price, null);

    // Candle beyond 60s skew -> rejected
    const cFuture = validateCandleObservation(
      {
        instrumentId: "syn-1",
        symbol: "SYNTH_ALPHA",
        interval: "1d",
        candleTimestamp: now.toISOString(),
        open: 98,
        high: 102,
        low: 97,
        close: 100,
        volume: 1000,
        sourceId: "SYNTHETIC_TEST",
        sourceTimestamp: beyondSkew,
        retrievalTimestamp: now.toISOString(),
        dataClassification: "SYNTHETIC_TEST",
        delayMinutes: 15,
        isSyntheticTestData: true,
      },
      known,
      now,
    );
    assert.equal(cFuture.valid, false);
    if (!cFuture.valid) {
      assert.equal(cFuture.status, "REJECTED_INVALID_VALUE");
    }

    // Candle with invalid retrievalTimestamp -> rejected
    const cBadRetrieval = validateCandleObservation(
      {
        instrumentId: "syn-1",
        symbol: "SYNTH_ALPHA",
        interval: "1d",
        candleTimestamp: now.toISOString(),
        open: 98,
        high: 102,
        low: 97,
        close: 100,
        volume: 1000,
        sourceId: "SYNTHETIC_TEST",
        sourceTimestamp: now.toISOString(),
        retrievalTimestamp: "bad-retrieval-ts",
        dataClassification: "SYNTHETIC_TEST",
        delayMinutes: 15,
        isSyntheticTestData: true,
      },
      known,
      now,
    );
    assert.equal(cBadRetrieval.valid, false);
    if (!cBadRetrieval.valid) {
      assert.equal(cBadRetrieval.status, "REJECTED_MISSING_TIMESTAMP");
    }
  });
});

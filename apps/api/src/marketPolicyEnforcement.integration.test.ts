import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./index.js";
import { db, pool } from "./db/index.js";
import {
  agentMandates,
  agentProposals,
  cashBalances,
  instrumentCandles,
  instrumentPriceHistory,
  instruments,
  investors,
  paperOrders,
  paperTransactions,
  portfolioActivity,
  portfolioHoldings,
  portfolios,
  riskLimits,
} from "./db/schema.js";
import { evaluateFreshness } from "./market-data/freshness.js";
import { buildGroundedPortfolioContext } from "./ai/wealthAgent.js";
import { getPortfolioPerformanceHistory } from "./market-data/performanceService.js";
import { env, parseFinoraMode } from "./env.js";
import { ALL_ENTITLEMENT_CATEGORIES, EntitlementRegistry } from "./market-data/entitlementRegistry.js";
import {
  MarketDataPolicyGuard,
  evaluateInstrumentProvenance,
} from "./market-data/policyGuard.js";
import { listInstruments, placePaperOrder } from "./services/portfolioService.js";
import { runWealthAgentProposal } from "./services/wealthAgentWorkflow.js";
import { ProviderHealthMonitor } from "./market-data/providerHealth.js";
import {
  SyntheticTestMarketFeedProvider,
  UnavailableMarketFeedProvider,
  type DelayedMarketFeedProvider,
} from "./market-data/feedProvider.js";
import {
  CandleCacheService,
  resolveInstrumentScopeFromAssetClass,
} from "./market-data/candleCacheService.js";
import {
  addPersonalAmfiInstrument,
  ensureProviderRegistered,
  getInstrumentPriceHistory,
  getMarketDataOverview,
  ingestParsedFeed,
  mapInstrumentToAmfiScheme,
  runAmfiIngestion,
  searchAmfiSchemes,
} from "./market-data/ingestionService.js";
import { AmfiNavAdapter } from "./market-data/amfiAdapter.js";
import { MarketDataStreamEngine } from "./market-data/streamingEngine.js";
import { getInvestigatedProvidersForMode } from "./market-data/providerRegistry.js";

describe("Stage MF-2: Policy Guard & Runtime Enforcement", () => {
  let app: FastifyInstance;
  let sampleInstrumentId: string;
  let isolatedInvestorId: string | null = null;
  let isolatedPortfolioId: string | null = null;
  let isolatedMfInstrumentId: string | null = null;

  before(async () => {
    app = await buildApp({ logger: false, enableRateLimit: false });
    const [inst] = await db.select().from(instruments).limit(1);
    assert.ok(inst, "Expected at least one seed instrument in isolated finora_dev");
    sampleInstrumentId = inst.id;
  });

  after(async () => {
    delete process.env.FINORA_MODE;
    await db
      .delete(instrumentCandles)
      .where(
        and(
          eq(instrumentCandles.instrumentId, sampleInstrumentId),
          eq(instrumentCandles.providerCode, "SYNTHETIC_TEST"),
        ),
      );
    if (isolatedPortfolioId) {
      await db.delete(paperTransactions).where(eq(paperTransactions.portfolioId, isolatedPortfolioId));
      await db.delete(cashBalances).where(eq(cashBalances.portfolioId, isolatedPortfolioId));
      await db.delete(portfolios).where(eq(portfolios.id, isolatedPortfolioId));
    }
    if (isolatedMfInstrumentId) {
      await db.delete(instrumentPriceHistory).where(eq(instrumentPriceHistory.instrumentId, isolatedMfInstrumentId));
      await db.delete(instruments).where(eq(instruments.id, isolatedMfInstrumentId));
    }
    if (isolatedInvestorId) {
      await db.delete(investors).where(eq(investors.id, isolatedInvestorId));
    }
    await app.close();
    await pool.end();
  });

  it("1. validates FINORA_MODE strictly, defaults to local, and rejects invalid values", () => {
    assert.equal(parseFinoraMode(undefined), "local");
    assert.equal(parseFinoraMode(""), "local");
    assert.equal(parseFinoraMode("local"), "local");
    assert.equal(parseFinoraMode("  PUBLIC "), "public");
    assert.throws(() => parseFinoraMode("staging"), /Invalid FINORA_MODE/);
    assert.throws(() => parseFinoraMode("production"), /Invalid FINORA_MODE/);
  });

  it("2. enforces local vs public modes across all 6 categories without bypassing denials", () => {
    const localGuard = new MarketDataPolicyGuard(undefined, () => "local");
    const publicGuard = new MarketDataPolicyGuard(undefined, () => "public");

    // Local mode: AMFI allowed for personal/storage/analytics/paper, denied for redistribution
    assert.equal(localGuard.authorizeDisplay("AMFI", "MUTUAL_FUND").permitted, true);
    assert.equal(localGuard.authorizeStorage("AMFI", "MUTUAL_FUND").permitted, true);
    assert.equal(localGuard.authorizeAnalytics("AMFI", "MUTUAL_FUND").permitted, true);
    assert.equal(localGuard.authorizePaperTrading("AMFI", "MUTUAL_FUND").permitted, true);
    assert.equal(localGuard.authorizeRedistribution("AMFI", "MUTUAL_FUND").permitted, false);

    // Local mode cannot bypass explicit Upstox paper-trading denial
    assert.equal(localGuard.authorizeDisplay("UPSTOX").permitted, true);
    assert.equal(localGuard.authorizePaperTrading("UPSTOX").permitted, false);
    assert.equal(localGuard.authorizeRedistribution("UPSTOX").permitted, false);

    // Public mode: denies all 6 categories for AMFI, UPSTOX, TRUEDATA, NSE_OFFICIAL, BSE_OFFICIAL
    for (const code of ["AMFI", "UPSTOX", "TRUEDATA", "NSE_OFFICIAL", "BSE_OFFICIAL"]) {
      const scope = code === "AMFI" ? "MUTUAL_FUND" : "*";
      for (const cat of ALL_ENTITLEMENT_CATEGORIES) {
        const res = publicGuard.authorize({
          providerCode: code,
          usageCategory: cat,
          instrumentScope: scope,
        });
        assert.equal(res.permitted, false, `Expected ${code}/${cat} denied in public mode`);
      }
    }

    // Fail-closed if registry throws unexpectedly
    const brokenGuard = new MarketDataPolicyGuard(
      {
        evaluate: () => {
          throw new Error("Simulated registry failure");
        },
      } as unknown as EntitlementRegistry,
      () => "local",
    );
    const failedClosed = brokenGuard.authorizeDisplay("AMFI", "MUTUAL_FUND");
    assert.equal(failedClosed.permitted, false);
    assert.equal(failedClosed.effectiveStatus, "UNKNOWN");
  });

  it("3. tracks provider health safely without external calls or implying licensing", async () => {
    const monitor = new ProviderHealthMonitor();
    const localGuard = new MarketDataPolicyGuard(undefined, () => "local");
    const publicGuard = new MarketDataPolicyGuard(undefined, () => "public");

    const synProvider = new SyntheticTestMarketFeedProvider();
    const localState = await monitor.checkProvider(synProvider, localGuard);
    assert.equal(localState.availabilityStatus, "READY");
    assert.equal(localState.configured, true);
    assert.equal(localState.licensedForCurrentMode, true);
    assert.ok(localState.lastSuccessAt);

    // In public mode, same provider is DISABLED_BY_ENTITLEMENT
    const pubState = await monitor.checkProvider(synProvider, publicGuard);
    assert.equal(pubState.availabilityStatus, "DISABLED_BY_ENTITLEMENT");
    assert.equal(pubState.licensedForCurrentMode, false);
    assert.ok(pubState.lastFailureAt);

    // Unavailable provider remains explicitly unavailable
    const unavail = new UnavailableMarketFeedProvider(
      {
        sourceId: "NSE_OFFICIAL",
        providerName: "NSE Data",
        attributionText: "NSE license required",
        termsReference: "NSE Agreement",
        commercialCleared: false,
        personalNonCommercialOnly: false,
      },
      "Not configured",
    );
    const nseState = await monitor.checkProvider(unavail, localGuard);
    assert.equal(nseState.availabilityStatus, "DISABLED_BY_ENTITLEMENT");
    assert.equal(nseState.licensedForCurrentMode, false);

    // Degraded provider error handling
    const faultyProvider: DelayedMarketFeedProvider = {
      metadata: { ...synProvider.metadata },
      capabilities: { ...synProvider.capabilities },
      getAvailabilityStatus: async () => {
        throw new Error("Health probe timeout");
      },
      searchInstruments: synProvider.searchInstruments.bind(synProvider),
      getLatestQuotes: synProvider.getLatestQuotes.bind(synProvider),
      getHistoricalCandles: synProvider.getHistoricalCandles.bind(synProvider),
    };
    const degraded = await monitor.checkProvider(faultyProvider, localGuard);
    assert.equal(degraded.availabilityStatus, "DEGRADED");
    assert.equal(degraded.lastFailureReason, "Health probe timeout");
  });

  it("4. enforces storage entitlement before writing or serving delayed candles and flags stale data", async () => {
    // Default SYNTHETIC_TEST lacks storage_historical_retention -> must deny write
    const defaultGuard = new MarketDataPolicyGuard(undefined, () => "local");
    const deniedCache = new CandleCacheService(defaultGuard);
    const now = new Date("2026-12-05T12:00:00.000Z");
    const staleCandleTs = new Date(now.getTime() - 120 * 60_000).toISOString(); // 120 mins old

    await assert.rejects(
      () =>
        deniedCache.storeCandles({
          providerCode: "SYNTHETIC_TEST",
          instrumentId: sampleInstrumentId,
          candles: [
            {
              instrumentId: sampleInstrumentId,
              symbol: "SYNTH_ALPHA",
              interval: "15m",
              candleTimestamp: staleCandleTs,
              open: 100,
              high: 105,
              low: 99,
              close: 103,
              volume: 500,
              sourceId: "SYNTHETIC_TEST",
              sourceTimestamp: staleCandleTs,
              retrievalTimestamp: now.toISOString(),
              dataClassification: "SYNTHETIC_TEST",
              delayMinutes: 15,
              isSyntheticTestData: true,
            },
          ],
          now,
        }),
      /Market data access denied/,
    );

    // Registry permitting SYNTHETIC_TEST storage + personal_local_display in local mode
    const testRegistry = new EntitlementRegistry([
      {
        providerCode: "SYNTHETIC_TEST",
        instrumentScope: "*",
        usageCategory: "storage_historical_retention",
        status: "ALLOWED",
        termsReference: "Isolated MF-2 cache test",
        reviewedAt: "2026-12-05T00:00:00.000Z",
        expiresAt: null,
        restrictionReason: "Test storage grant",
      },
      {
        providerCode: "SYNTHETIC_TEST",
        instrumentScope: "*",
        usageCategory: "personal_local_display",
        status: "ALLOWED",
        termsReference: "Isolated MF-2 cache test",
        reviewedAt: "2026-12-05T00:00:00.000Z",
        expiresAt: null,
        restrictionReason: "Test display grant",
      },
    ]);

    const localTestGuard = new MarketDataPolicyGuard(testRegistry, () => "local");
    const allowedCache = new CandleCacheService(localTestGuard);
    const stored = await allowedCache.storeCandles({
      providerCode: "SYNTHETIC_TEST",
      instrumentId: sampleInstrumentId,
      candles: [
        {
          instrumentId: sampleInstrumentId,
          symbol: "SYNTH_ALPHA",
          interval: "15m",
          candleTimestamp: staleCandleTs,
          open: 100,
          high: 105,
          low: 99,
          close: 103,
          volume: 500,
          sourceId: "SYNTHETIC_TEST",
          sourceTimestamp: staleCandleTs,
          retrievalTimestamp: now.toISOString(),
          dataClassification: "SYNTHETIC_TEST",
          delayMinutes: 15,
          isSyntheticTestData: true,
        },
      ],
      now,
    });
    assert.equal(stored.insertedCount, 1);

    // Reading 120-min-old 15m candle with maxFreshAgeMinutes=60 must label STALE (not FRESH)
    const readBack = await allowedCache.getCachedCandles({
      providerCode: "SYNTHETIC_TEST",
      instrumentId: sampleInstrumentId,
      symbol: "SYNTH_ALPHA",
      interval: "15m",
      maxFreshAgeMinutes: 60,
      now,
    });
    assert.equal(readBack.candles.length, 1);
    assert.equal(readBack.freshness, "STALE");
    assert.equal(readBack.candles[0]?.freshnessStatus, "STALE");

    // Switching to public mode must deny reading the cached synthetic candles
    const publicTestGuard = new MarketDataPolicyGuard(testRegistry, () => "public");
    const publicDeniedCache = new CandleCacheService(publicTestGuard);
    await assert.rejects(
      () =>
        publicDeniedCache.getCachedCandles({
          providerCode: "SYNTHETIC_TEST",
          instrumentId: sampleInstrumentId,
          symbol: "SYNTH_ALPHA",
          interval: "15m",
          now,
        }),
      /Market data access denied/,
    );
  });

  it("5. enforces policy guard on API routes and blocks client-supplied provider manipulation", async () => {
    process.env.FINORA_MODE = "local";
    const statusRes = await app.inject({ method: "GET", url: "/api/market-data/policy/status" });
    assert.equal(statusRes.statusCode, 200);
    const statusBody = statusRes.json();
    assert.equal(statusBody.data.deploymentMode, "local");

    // Client-supplied unentitled providerCode on /candles must return 403
    for (const badProvider of ["TRUEDATA", "NSE_OFFICIAL", "UNKNOWN_SCRAPER"]) {
      const badRes = await app.inject({
        method: "GET",
        url: `/api/market-data/candles/${sampleInstrumentId}?providerCode=${badProvider}&interval=1d`,
      });
      assert.equal(badRes.statusCode, 403);
      assert.match(badRes.body, /ENTITLEMENT_DENIED/);
    }

    // In public mode, AMFI search & ingestion must be denied (403) and market-watch hides personal AMFI prices
    process.env.FINORA_MODE = "public";
    const amfiSearchPublic = await app.inject({
      method: "GET",
      url: "/api/market-data/amfi/search?q=Nifty",
    });
    assert.equal(amfiSearchPublic.statusCode, 403);

    const amfiIngestPublic = await app.inject({
      method: "POST",
      url: "/api/market-data/ingest/amfi",
    });
    assert.equal(amfiIngestPublic.statusCode, 403);

    const mwPublic = await app.inject({
      method: "GET",
      url: "/api/market-watch",
    });
    assert.equal(mwPublic.statusCode, 200);
    const mwBody = mwPublic.json();
    assert.equal(mwBody.data.deploymentMode, "public");
    assert.deepEqual(mwBody.data.activeLiveProviders, []);

    process.env.FINORA_MODE = "local";
  });

  it("6. enforces defense-in-depth at service boundaries, ignores client scope, and masks public provider metadata", async () => {
    const prevUpstox = process.env.UPSTOX_ACCESS_TOKEN;
    try {
      process.env.UPSTOX_ACCESS_TOKEN = "synthetic-test-token-do-not-use";
      process.env.FINORA_MODE = "public";
      assert.equal(env.finoraMode, "public");

      // 1. Public mode REST /status and /history/:id return 403 ENTITLEMENT_DENIED
      const statusPub = await app.inject({ method: "GET", url: "/api/market-data/status" });
      assert.equal(statusPub.statusCode, 403);
      assert.match(statusPub.body, /ENTITLEMENT_DENIED/);

      const histPub = await app.inject({
        method: "GET",
        url: `/api/market-data/history/${sampleInstrumentId}`,
      });
      assert.equal(histPub.statusCode, 403);
      assert.match(histPub.body, /ENTITLEMENT_DENIED/);

      // 2. Direct service calls in public mode never leak AMFI prices or history
      const overviewPub = await getMarketDataOverview();
      for (const inst of overviewPub.instruments) {
        assert.equal(inst.verifiedPrice, null);
        assert.equal(inst.providerCode, null);
      }
      const directHistPub = await getInstrumentPriceHistory(sampleInstrumentId);
      assert.deepEqual(directHistPub, []);

      // 3. Risk and Reports consumers still work safely in public mode without crashing
      const riskPub = await app.inject({ method: "GET", url: "/api/risk/report" });
      assert.equal(riskPub.statusCode, 200);
      const repPub = await app.inject({ method: "GET", url: "/api/reports/statement" });
      assert.equal(repPub.statusCode, 200);

      // 4. Direct ingestParsedFeed() & runAmfiIngestion() fail closed BEFORE persistence/fetch
      await assert.rejects(
        () =>
          ingestParsedFeed(new AmfiNavAdapter(), {
            totalRows: 0,
            observations: [],
            invalidRows: [],
          }),
        /ENTITLEMENT_DENIED/,
      );
      await assert.rejects(
        () => runAmfiIngestion("Scheme Code;ISIN;Scheme Name;Net Asset Value;Date\n"),
        /ENTITLEMENT_DENIED/,
      );

      // 5. Direct MarketDataStreamEngine.processIncomingTick() rejects UPSTOX in public mode
      const engine = new MarketDataStreamEngine();
      const tickRes = engine.processIncomingTick({
        instrumentId: "1",
        exchange: "NSE",
        symbol: "SYNTH_ALPHA",
        ltp: 100,
        open: 99,
        high: 101,
        low: 98,
        previousClose: 99,
        volume: 100,
        lastTradedTimestamp: "2026-12-05T10:00:00.000Z",
        sourceTimestamp: "2026-12-05T10:00:00.000Z",
        providerId: "UPSTOX",
        dataType: "LIVE_TICK",
      });
      assert.equal(tickRes.validationStatus, "REJECTED_INVALID");
      assert.equal(tickRes.dataFreshness, "UNAVAILABLE");
      assert.equal(engine.getTickWithFreshness("SYNTH_ALPHA"), null);

      // 6. Configured UPSTOX token does NOT mark UPSTOX activeInFinora in public mode
      const pubProviders = getInvestigatedProvidersForMode("public");
      const upstoxPub = pubProviders.find((p) => p.code === "UPSTOX");
      assert.equal(upstoxPub?.activeInFinora, false);

      const mwPub = await app.inject({ method: "GET", url: "/api/market-watch" });
      assert.equal(mwPub.statusCode, 200);
      const mwPubProviders = mwPub.json().data.providers as { code: string; activeInFinora: boolean }[];
      assert.equal(mwPubProviders.find((p) => p.code === "UPSTOX")?.activeInFinora, false);

      // 7. Client-supplied instrumentScope cannot bypass server-derived scope on /candles
      process.env.FINORA_MODE = "local";
      const [equityInst] = await db
        .select()
        .from(instruments)
        .where(eq(instruments.assetClass, "equity"))
        .limit(1);
      if (equityInst) {
        const spoofedScopeRes = await app.inject({
          method: "GET",
          url: `/api/market-data/candles/${equityInst.id}?providerCode=AMFI&instrumentScope=MUTUAL_FUND&interval=1d`,
        });
        assert.equal(spoofedScopeRes.statusCode, 403);
        assert.match(spoofedScopeRes.body, /ENTITLEMENT_DENIED/);
      }

      // 8. Unrecognized assetClass fails closed
      assert.throws(() => resolveInstrumentScopeFromAssetClass("crypto_unlicensed"), /ENTITLEMENT_DENIED/);
    } finally {
      process.env.FINORA_MODE = "local";
      if (prevUpstox === undefined) {
        delete process.env.UPSTOX_ACCESS_TOKEN;
      } else {
        process.env.UPSTOX_ACCESS_TOKEN = prevUpstox;
      }
    }
  });

  it("7. blocks AMFI-derived portfolio performance, risk history, and wealth-agent analytics in public mode", async () => {
    try {
      process.env.FINORA_MODE = "local";
      const [inv] = await db
        .insert(investors)
        .values({
          email: `mf2d-${Date.now()}@finora.local`,
          fullName: "MF2D Synthetic Investor",
          passwordHash: "synthetic-test-hash",
        })
        .returning();
      isolatedInvestorId = inv.id;

      const [pf] = await db
        .insert(portfolios)
        .values({
          investorId: inv.id,
          name: "MF2D Synthetic Portfolio",
          currency: "INR",
          isIllustrative: true,
        })
        .returning();
      isolatedPortfolioId = pf.id;

      await db.insert(cashBalances).values({
        portfolioId: pf.id,
        availableAmount: "5000.0000",
        currency: "INR",
      });

      const [mfInst] = await db
        .insert(instruments)
        .values({
          symbol: `SYNTH_MF_${Date.now()}`,
          name: "Synthetic Mutual Fund MF2D",
          assetClass: "mutual_fund",
          exchange: "AMFI",
          currency: "INR",
          referencePrice: "100.0000",
          priceSource: "illustrative_seed",
          amfiSchemeCode: "999001",
          isActive: true,
        })
        .returning();
      isolatedMfInstrumentId = mfInst.id;

      const amfiProvider = await ensureProviderRegistered(new AmfiNavAdapter());
      await db.insert(paperTransactions).values({
        portfolioId: pf.id,
        instrumentId: mfInst.id,
        side: "BUY",
        quantity: "10.000000",
        fillPrice: "100.0000",
        grossAmount: "1000.0000",
        fees: "0.0000",
        netAmount: "1000.0000",
        currency: "INR",
        executedAt: new Date("2026-12-01T10:00:00.000Z"),
      });

      await db.insert(instrumentPriceHistory).values([
        {
          instrumentId: mfInst.id,
          providerId: amfiProvider.id,
          priceDate: "2026-12-02",
          price: "102.0000",
          currency: "INR",
          priceType: "DAILY_NAV",
          dataStatus: "verified",
          sourceReference: "synthetic-mf2d-1",
          sourceTimestamp: new Date("2026-12-02T15:30:00+05:30"),
        },
        {
          instrumentId: mfInst.id,
          providerId: amfiProvider.id,
          priceDate: "2026-12-03",
          price: "105.0000",
          currency: "INR",
          priceType: "DAILY_NAV",
          dataStatus: "verified",
          sourceReference: "synthetic-mf2d-2",
          sourceTimestamp: new Date("2026-12-03T15:30:00+05:30"),
        },
      ]);

      // In local mode, AMFI history is permitted -> hasVerifiedHistory: true
      const localPerf = await getPortfolioPerformanceHistory(pf.id, inv.id);
      assert.equal(localPerf.hasVerifiedHistory, true);
      assert.equal(localPerf.series.length, 2);

      // In public mode, AMFI history MUST be excluded before any calculation
      process.env.FINORA_MODE = "public";
      const publicPerf = await getPortfolioPerformanceHistory(pf.id, inv.id);
      assert.equal(publicPerf.hasVerifiedHistory, false);
      assert.deepEqual(publicPerf.series, []);
      assert.equal(publicPerf.metrics.absoluteReturnPct, null);
      assert.equal(publicPerf.metrics.timeWeightedReturnPct, null);
      assert.equal(publicPerf.metrics.annualizedVolatilityPct, null);
      assert.equal(publicPerf.metrics.maxDrawdownPct, null);
      assert.match(publicPerf.reasonIfUnavailable ?? "", /restricted/i);

      // /api/portfolio/performance in public mode must not expose AMFI-derived metrics
      const perfHttp = await app.inject({
        method: "GET",
        url: `/api/portfolio/performance?portfolioId=${pf.id}`,
        headers: { "x-investor-id": inv.id },
      });
      assert.equal(perfHttp.statusCode, 200);
      assert.equal(perfHttp.json().data.hasVerifiedHistory, false);
      assert.deepEqual(perfHttp.json().data.series, []);

      // Wealth Agent grounded context in public mode must not contain verified AMFI prices
      const aiCtx = await buildGroundedPortfolioContext(pf.id, inv.id);
      assert.ok(
        aiCtx.sources.unavailableMetrics.some((m) => m.includes("insufficient verified historical prices")),
      );
    } finally {
      process.env.FINORA_MODE = "local";
    }
  });

  it("8. enforces policy inside AMFI helpers before any DB operation and hardens streaming provider identity", async () => {
    try {
      process.env.FINORA_MODE = "public";
      await assert.rejects(() => searchAmfiSchemes("Nifty"), /ENTITLEMENT_DENIED/);
      // "999999" does not exist in amfi_schemes — ENTITLEMENT_DENIED proves auth ran BEFORE DB lookup!
      await assert.rejects(
        () => mapInstrumentToAmfiScheme(sampleInstrumentId, "999999"),
        /ENTITLEMENT_DENIED/,
      );
      await assert.rejects(() => addPersonalAmfiInstrument("999999"), /ENTITLEMENT_DENIED/);

      process.env.FINORA_MODE = "local";
      const localSearch = await searchAmfiSchemes("NonExistentSyntheticQueryXYZ");
      assert.ok(Array.isArray(localSearch));

      // Streaming provider identity hardening
      const engine = new MarketDataStreamEngine();
      const sentPublic: string[] = [];
      const sentPrivate: string[] = [];
      engine.addSubscriber({
        id: "pub-sub",
        socket: { readyState: 1, send: (m: string) => sentPublic.push(m) } as never,
        investorId: null,
        subscribedSymbols: new Set(["RELIANCE"]),
        allowPrivateBrokerFeed: false,
      });
      engine.addSubscriber({
        id: "priv-sub",
        socket: { readyState: 1, send: (m: string) => sentPrivate.push(m) } as never,
        investorId: "inv-1",
        subscribedSymbols: new Set(["RELIANCE"]),
        allowPrivateBrokerFeed: true,
      });

      const ts = "2026-12-05T10:00:00.000Z";
      // Unknown provider rejected
      const unk = engine.processIncomingTick({
        instrumentId: "1",
        exchange: "NSE",
        symbol: "RELIANCE",
        ltp: 100,
        open: null,
        high: null,
        low: null,
        previousClose: null,
        volume: null,
        lastTradedTimestamp: ts,
        sourceTimestamp: ts,
        providerId: "UNKNOWN_FEED",
        dataType: "LIVE_TICK",
      });
      assert.equal(unk.validationStatus, "REJECTED_INVALID");

      // AMFI DAILY_NAV rejected as LIVE_TICK
      const amfiLive = engine.processIncomingTick({
        instrumentId: "1",
        exchange: "AMFI",
        symbol: "RELIANCE",
        ltp: 100,
        open: null,
        high: null,
        low: null,
        previousClose: null,
        volume: null,
        lastTradedTimestamp: ts,
        sourceTimestamp: ts,
        providerId: "AMFI",
        dataType: "LIVE_TICK",
      });
      assert.equal(amfiLive.validationStatus, "REJECTED_INVALID");

      // UPSTOX with explicit isPrivateBrokerFeed: false rejected
      const mismatch = engine.processIncomingTick(
        {
          instrumentId: "1",
          exchange: "NSE",
          symbol: "RELIANCE",
          ltp: 100,
          open: null,
          high: null,
          low: null,
          previousClose: null,
          volume: null,
          lastTradedTimestamp: ts,
          sourceTimestamp: ts,
          providerId: "UPSTOX",
          dataType: "LIVE_TICK",
        },
        { isPrivateBrokerFeed: false },
      );
      assert.equal(mismatch.validationStatus, "REJECTED_INVALID");
      assert.equal(sentPublic.length, 0);
      assert.equal(sentPrivate.length, 0);
      assert.equal(engine.getTickWithFreshness("RELIANCE"), null);

      // Valid local-mode UPSTOX private tick broadcasts ONLY to private subscriber
      const okTick = engine.processIncomingTick(
        {
          instrumentId: "1",
          exchange: "NSE",
          symbol: "RELIANCE",
          ltp: 100,
          open: null,
          high: null,
          low: null,
          previousClose: null,
          volume: null,
          lastTradedTimestamp: ts,
          sourceTimestamp: ts,
          providerId: "UPSTOX",
          dataType: "LIVE_TICK",
        },
        { isPrivateBrokerFeed: true },
      );
      assert.equal(okTick.validationStatus, "VALID");
      assert.equal(sentPublic.length, 0);
      assert.equal(sentPrivate.length, 1);
    } finally {
      process.env.FINORA_MODE = "local";
    }
  });

  it("10. MF-4/5/6: fails closed on future freshness dates and redacts restricted provider holdings in public reports & AI context", async () => {
    const monday = new Date("2026-11-30T10:00:00+05:30");
    assert.equal(
      evaluateFreshness({ priceDate: "2026-12-02", priceType: "DAILY_NAV", now: monday }),
      "unavailable",
    );

    const prevMode = process.env.FINORA_MODE;
    const tag = Date.now().toString();
    let testInvestorId: string | null = null;
    let testPortfolioId: string | null = null;
    let testInstId: string | null = null;

    try {
      const [inv] = await db
        .insert(investors)
        .values({
          fullName: "MF4 Export Test",
          email: `mf4-export-${tag}@finora.local`,
        })
        .returning();
      testInvestorId = inv.id;

      const [pf] = await db
        .insert(portfolios)
        .values({
          investorId: inv.id,
          name: "MF4 Export Portfolio",
        })
        .returning();
      testPortfolioId = pf.id;

      await db.insert(cashBalances).values({
        portfolioId: pf.id,
        availableAmount: "10000.00",
      });

      const [inst] = await db
        .insert(instruments)
        .values({
          symbol: `AMFI_MF4_${tag}`,
          name: "MF4 Restricted AMFI Holding",
          assetClass: "mutual_fund",
          exchange: "AMFI",
          currency: "INR",
          referencePrice: "123.45",
          priceSource: "AMFI",
          isActive: true,
        })
        .returning();
      testInstId = inst.id;

      await db.insert(portfolioHoldings).values({
        portfolioId: pf.id,
        instrumentId: inst.id,
        quantity: "10.0000",
        avgCostPrice: "100.00",
      });

      // Local mode preserves authorized AMFI price
      process.env.FINORA_MODE = "local";
      const localRes = await app.inject({
        method: "GET",
        url: `/api/portfolio?portfolioId=${pf.id}`,
        headers: { "x-investor-id": inv.id },
      });
      assert.equal(localRes.statusCode, 200);
      const localJson = JSON.parse(localRes.body) as {
        data: {
          totalPnl: number;
          valuationStatus: string;
          holdings: {
            currentPrice: number | null;
            currentValue: number | null;
            unrealizedPnl: number | null;
            valuationStatus: string;
          }[];
        };
      };
      assert.equal(localJson.data.valuationStatus, "COMPLETE");
      assert.equal(localJson.data.holdings[0].currentPrice, 123.45);
      assert.equal(localJson.data.holdings[0].currentValue, 1234.5);
      assert.equal(localJson.data.holdings[0].unrealizedPnl, 234.5);
      assert.equal(localJson.data.holdings[0].valuationStatus, "VERIFIED");

      // Public mode redacts restricted AMFI price to null (never 0) and prevents fake -100% loss
      process.env.FINORA_MODE = "public";

      const csvRes = await app.inject({
        method: "GET",
        url: `/api/reports/export/csv?type=holdings&portfolioId=${pf.id}`,
        headers: { "x-investor-id": inv.id },
      });
      assert.equal(csvRes.statusCode, 200);
      assert.ok(csvRes.body.includes("UNAVAILABLE (RESTRICTED)"));
      assert.ok(csvRes.body.includes("RESTRICTED_IN_PUBLIC_MODE"));
      assert.ok(!csvRes.body.includes("123.45"));

      const stmtRes = await app.inject({
        method: "GET",
        url: `/api/reports/statement?portfolioId=${pf.id}`,
        headers: { "x-investor-id": inv.id },
      });
      assert.equal(stmtRes.statusCode, 200);
      const stmtJson = JSON.parse(stmtRes.body) as {
        data: {
          deploymentMode: string;
          portfolio: {
            totalInvested: number;
            holdingsValue: number;
            totalPnl: number;
            valuationStatus: string;
            restrictedHoldingsCount: number;
            restrictedInvestedValue: number;
            allocation: { assetClass: string; percentage: number }[];
            holdings: {
              priceSource: string;
              valuationStatus: string;
              currentPrice: number | null;
              currentValue: number | null;
              unrealizedPnl: number | null;
              unrealizedPnlPct: number | null;
            }[];
          };
        };
      };
      assert.equal(stmtJson.data.deploymentMode, "public");
      assert.equal(stmtJson.data.portfolio.valuationStatus, "UNAVAILABLE");
      assert.equal(stmtJson.data.portfolio.restrictedHoldingsCount, 1);
      assert.equal(stmtJson.data.portfolio.totalInvested, 1000);
      assert.equal(stmtJson.data.portfolio.restrictedInvestedValue, 1000);
      assert.equal(stmtJson.data.portfolio.holdingsValue, 0);
      assert.equal(stmtJson.data.portfolio.totalPnl, 0);
      assert.deepEqual(
        stmtJson.data.portfolio.allocation.map((a) => a.assetClass),
        ["cash"],
      );
      const pubH = stmtJson.data.portfolio.holdings[0];
      assert.equal(pubH.priceSource, "restricted_public_mode");
      assert.equal(pubH.valuationStatus, "RESTRICTED");
      assert.equal(pubH.currentPrice, null);
      assert.equal(pubH.currentValue, null);
      assert.equal(pubH.unrealizedPnl, null);
      assert.equal(pubH.unrealizedPnlPct, null);

      const riskRes = await app.inject({
        method: "GET",
        url: `/api/risk/report?portfolioId=${pf.id}`,
        headers: { "x-investor-id": inv.id },
      });
      assert.equal(riskRes.statusCode, 200);
      const riskJson = JSON.parse(riskRes.body) as {
        data: { metrics: { largestHoldingPct: number; cashPct: number } };
      };
      assert.equal(riskJson.data.metrics.largestHoldingPct, 0);
      assert.equal(riskJson.data.metrics.cashPct, 100);

      const aiCtx = await buildGroundedPortfolioContext(pf.id, inv.id);
      assert.equal(aiCtx.factSheet.deploymentMode, "public");
      assert.equal(aiCtx.factSheet.restrictedHoldingsCount, 1);
      assert.equal(aiCtx.factSheet.holdings[0].refPriceInr, null);
      assert.equal(aiCtx.factSheet.holdings[0].valueInr, null);
      assert.equal(aiCtx.factSheet.holdings[0].unrealizedPnlPct, null);
      assert.equal(aiCtx.factSheet.holdings[0].valuationStatus, "RESTRICTED");
      assert.ok(
        aiCtx.factSheet.unavailableMetrics.some((m) =>
          m.includes("restricted in Public Mode"),
        ),
      );
    } finally {
      process.env.FINORA_MODE = prevMode ?? "local";
      if (testPortfolioId) {
        await db.delete(riskLimits).where(eq(riskLimits.portfolioId, testPortfolioId));
        await db.delete(agentMandates).where(eq(agentMandates.portfolioId, testPortfolioId));
        await db.delete(portfolioHoldings).where(eq(portfolioHoldings.portfolioId, testPortfolioId));
        await db.delete(cashBalances).where(eq(cashBalances.portfolioId, testPortfolioId));
        await db.delete(portfolios).where(eq(portfolios.id, testPortfolioId));
      }
      if (testInvestorId) {
        await db.delete(investors).where(eq(investors.id, testInvestorId));
      }
      if (testInstId) {
        await db.delete(instruments).where(eq(instruments.id, testInstId));
      }
    }
  });

  it("11. MF-10A: enforces provenance & entitlements on listInstruments, placePaperOrder, runWealthAgentProposal, and getMarketDataOverview", async () => {
    const prevMode = process.env.FINORA_MODE;
    const tag = Date.now().toString();
    const secretAmfiPrice = 876.54;
    let testInvestorId: string | null = null;
    let testPortfolioId: string | null = null;
    let amfiInstId: string | null = null;
    let seedInstId: string | null = null;
    let unknownInstId: string | null = null;

    try {
      const [inv] = await db
        .insert(investors)
        .values({
          fullName: "MF10A Test Investor",
          email: `mf10a-${tag}@finora.local`,
        })
        .returning();
      testInvestorId = inv.id;

      const [pf] = await db
        .insert(portfolios)
        .values({
          investorId: inv.id,
          name: "MF10A Test Portfolio",
        })
        .returning();
      testPortfolioId = pf.id;

      await db.insert(cashBalances).values({
        portfolioId: pf.id,
        availableAmount: "50000.00",
      });

      const [amfiInst] = await db
        .insert(instruments)
        .values({
          symbol: `AMFI_MF10A_${tag}`,
          name: "MF10A Restricted AMFI Scheme",
          assetClass: "mutual_fund",
          exchange: "AMFI",
          currency: "INR",
          referencePrice: secretAmfiPrice.toFixed(4),
          priceSource: "AMFI",
          amfiSchemeCode: `99${tag.slice(-4)}`,
          isActive: true,
        })
        .returning();
      amfiInstId = amfiInst.id;

      const [seedInst] = await db
        .insert(instruments)
        .values({
          symbol: `SEED_MF10A_${tag}`,
          name: "MF10A Illustrative Seed Fund",
          assetClass: "bonds",
          exchange: "PAPER",
          currency: "INR",
          referencePrice: "100.0000",
          priceSource: "illustrative_seed",
          isActive: true,
        })
        .returning();
      seedInstId = seedInst.id;

      const [unknownInst] = await db
        .insert(instruments)
        .values({
          symbol: `UNK_MF10A_${tag}`,
          name: "MF10A Unknown Provider Inst",
          assetClass: "equity",
          exchange: "NSE",
          currency: "INR",
          referencePrice: "555.0000",
          priceSource: "UNKNOWN_VENDOR",
          isActive: true,
        })
        .returning();
      unknownInstId = unknownInst.id;

      // C. Fail-closed provenance unit checks
      assert.equal(
        evaluateInstrumentProvenance({ priceSource: "", assetClass: "mutual_fund" }).permitted,
        false,
      );
      assert.equal(
        evaluateInstrumentProvenance({ priceSource: "UNKNOWN_VENDOR", assetClass: "equity" }).permitted,
        false,
      );
      assert.equal(
        evaluateInstrumentProvenance({
          priceSource: "illustrative_seed",
          assetClass: "mutual_fund",
          amfiSchemeCode: "119551",
        }).permitted,
        false,
      );
      assert.equal(
        evaluateInstrumentProvenance(
          { priceSource: "UPSTOX", assetClass: "equity" },
          ["paper_trading_usage"],
        ).permitted,
        false,
      );

      // A. Local mode: AMFI instrument reference price, paper order, and proposal work
      process.env.FINORA_MODE = "local";
      const localList = await listInstruments();
      const localAmfi = localList.find((i) => i.id === amfiInst.id);
      assert.equal(localAmfi?.referencePrice, secretAmfiPrice);
      assert.equal(localAmfi?.valuationStatus, "VERIFIED");

      const localOverview = await getMarketDataOverview();
      const localOvAmfi = localOverview.instruments.find((i) => i.instrumentId === amfiInst.id);
      assert.equal(localOvAmfi?.referencePrice, secretAmfiPrice);

      const localOrderRes = await placePaperOrder({
        portfolioId: pf.id,
        instrumentId: amfiInst.id,
        side: "BUY",
        orderType: "MARKET",
        quantity: 2,
        idempotencyKey: `mf10a-local-${tag}`,
      });
      assert.equal(localOrderRes.order.status, "FILLED");
      assert.equal(localOrderRes.transaction.fillPrice, secretAmfiPrice);

      // B. Public mode: AMFI price redacted in listInstruments & getMarketDataOverview; blocked in placePaperOrder & runWealthAgentProposal
      process.env.FINORA_MODE = "public";
      const pubList = await listInstruments();
      const pubAmfi = pubList.find((i) => i.id === amfiInst.id);
      assert.equal(pubAmfi?.referencePrice, null);
      assert.equal(pubAmfi?.priceSource, "restricted_public_mode");
      assert.equal(pubAmfi?.valuationStatus, "RESTRICTED");
      assert.equal(pubAmfi?.amfiSchemeCode, null);

      const pubUnknown = pubList.find((i) => i.id === unknownInst.id);
      assert.equal(pubUnknown?.referencePrice, null);
      assert.equal(pubUnknown?.valuationStatus, "RESTRICTED");

      const pubOverview = await getMarketDataOverview();
      const pubOvAmfi = pubOverview.instruments.find((i) => i.instrumentId === amfiInst.id);
      assert.equal(pubOvAmfi?.referencePrice, null);
      assert.equal(pubOvAmfi?.referencePriceSource, "restricted_public_mode");

      // Verify placePaperOrder rejects restricted AMFI & unknown provider BEFORE creating any order rows
      const ordersBefore = await db
        .select()
        .from(paperOrders)
        .where(eq(paperOrders.portfolioId, pf.id));

      await assert.rejects(
        () =>
          placePaperOrder({
            portfolioId: pf.id,
            instrumentId: amfiInst.id,
            side: "BUY",
            orderType: "MARKET",
            quantity: 1,
            idempotencyKey: `mf10a-pub-amfi-${tag}`,
          }),
        /ENTITLEMENT_DENIED/,
      );
      await assert.rejects(
        () =>
          placePaperOrder({
            portfolioId: pf.id,
            instrumentId: unknownInst.id,
            side: "BUY",
            orderType: "MARKET",
            quantity: 1,
            idempotencyKey: `mf10a-pub-unk-${tag}`,
          }),
        /ENTITLEMENT_DENIED/,
      );

      const ordersAfter = await db
        .select()
        .from(paperOrders)
        .where(eq(paperOrders.portfolioId, pf.id));
      assert.equal(ordersAfter.length, ordersBefore.length);

      // Verify runWealthAgentProposal cannot consume restricted AMFI price or leak 876.54
      const proposal = await runWealthAgentProposal(pf.id, inv.id);
      const proposalStr = JSON.stringify(proposal);
      assert.ok(!proposalStr.includes("876.54"));
      assert.ok(!proposalStr.includes(amfiInst.symbol));

      // D. Preservation: illustrative_seed still works in public mode
      const pubSeed = pubList.find((i) => i.id === seedInst.id);
      assert.equal(pubSeed?.referencePrice, 100);
      assert.equal(pubSeed?.valuationStatus, "ILLUSTRATIVE");

      const seedOrder = await placePaperOrder({
        portfolioId: pf.id,
        instrumentId: seedInst.id,
        side: "BUY",
        orderType: "MARKET",
        quantity: 2,
        idempotencyKey: `mf10a-pub-seed-${tag}`,
      });
      assert.equal(seedOrder.order.status, "FILLED");
      assert.equal(seedOrder.transaction.fillPrice, 100);
    } finally {
      process.env.FINORA_MODE = prevMode ?? "local";
      if (testPortfolioId) {
        await db.delete(agentProposals).where(eq(agentProposals.portfolioId, testPortfolioId));
        await db.delete(portfolioActivity).where(eq(portfolioActivity.portfolioId, testPortfolioId));
        await db.delete(paperTransactions).where(eq(paperTransactions.portfolioId, testPortfolioId));
        await db.delete(paperOrders).where(eq(paperOrders.portfolioId, testPortfolioId));
        await db.delete(riskLimits).where(eq(riskLimits.portfolioId, testPortfolioId));
        await db.delete(agentMandates).where(eq(agentMandates.portfolioId, testPortfolioId));
        await db.delete(portfolioHoldings).where(eq(portfolioHoldings.portfolioId, testPortfolioId));
        await db.delete(cashBalances).where(eq(cashBalances.portfolioId, testPortfolioId));
        await db.delete(portfolios).where(eq(portfolios.id, testPortfolioId));
      }
      if (testInvestorId) {
        await db.delete(investors).where(eq(investors.id, testInvestorId));
      }
      for (const id of [amfiInstId, seedInstId, unknownInstId]) {
        if (id) {
          await db.delete(instruments).where(eq(instruments.id, id));
        }
      }
    }
  });
});

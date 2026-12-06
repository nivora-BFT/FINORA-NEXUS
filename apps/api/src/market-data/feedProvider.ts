import type {
  DataSourceMetadata,
  MarketFeedInstrument,
  NormalizedMarketQuote,
  NormalizedOhlcvCandle,
  ProviderAvailabilityStatus,
  ProviderCapabilities,
} from "@finora/shared";
import { validateCandleObservation, validateQuoteObservation } from "./contracts.js";

/**
 * Provider-independent market feed adapter interface (Stage MF-1).
 * Real external delayed providers will implement this contract in later stages
 * once licensing/entitlement checks are cleared.
 */
export interface DelayedMarketFeedProvider {
  readonly metadata: DataSourceMetadata;
  readonly capabilities: ProviderCapabilities;
  getAvailabilityStatus(): Promise<ProviderAvailabilityStatus>;
  searchInstruments(query: string): Promise<MarketFeedInstrument[]>;
  getLatestQuotes(symbols: string[]): Promise<NormalizedMarketQuote[]>;
  getHistoricalCandles(
    symbol: string,
    interval: "1d" | "15m" | "5m" | "1m",
    from: Date,
    to: Date,
  ): Promise<NormalizedOhlcvCandle[]>;
}

/**
 * Safe default adapter for unconfigured or unlicensed providers.
 * Always returns explicit UNAVAILABLE observations rather than fabricated prices.
 */
export class UnavailableMarketFeedProvider implements DelayedMarketFeedProvider {
  readonly metadata: DataSourceMetadata;
  readonly capabilities: ProviderCapabilities = {
    supportsInstrumentSearch: false,
    supportsLatestQuote: false,
    supportsHistoricalCandles: false,
    supportedCandleIntervals: [],
    maxDelayMinutes: null,
    requiresCredentials: false,
  };

  private readonly reason: string;

  constructor(metadata: DataSourceMetadata, reason: string) {
    this.metadata = metadata;
    this.reason = reason;
  }

  async getAvailabilityStatus(): Promise<ProviderAvailabilityStatus> {
    return "UNAVAILABLE_NOT_CONFIGURED";
  }

  async searchInstruments(_query: string): Promise<MarketFeedInstrument[]> {
    return [];
  }

  async getLatestQuotes(symbols: string[]): Promise<NormalizedMarketQuote[]> {
    const now = new Date().toISOString();
    return symbols.map((sym) => ({
      instrumentId: `unavailable-${sym.toLowerCase()}`,
      symbol: sym.toUpperCase(),
      exchange: "UNAVAILABLE",
      currency: "INR",
      price: null,
      previousClose: null,
      change: null,
      changePct: null,
      volume: null,
      sourceId: this.metadata.sourceId,
      sourceTimestamp: null,
      retrievalTimestamp: now,
      dataClassification: "UNAVAILABLE",
      delayMinutes: null,
      validationStatus: "REJECTED_MISSING_TIMESTAMP",
      freshnessStatus: "UNAVAILABLE",
      reasonIfUnavailable: this.reason,
    }));
  }

  async getHistoricalCandles(
    _symbol: string,
    _interval: "1d" | "15m" | "5m" | "1m",
    _from: Date,
    _to: Date,
  ): Promise<NormalizedOhlcvCandle[]> {
    return [];
  }
}

/**
 * Isolated synthetic test adapter for automated verification ONLY.
 * Explicitly labels all outputs with `isSyntheticTestData: true` and `dataClassification: "SYNTHETIC_TEST"`.
 */
export class SyntheticTestMarketFeedProvider implements DelayedMarketFeedProvider {
  readonly metadata: DataSourceMetadata = {
    sourceId: "SYNTHETIC_TEST",
    providerName: "FINORA Synthetic Test Feed (Tests Only)",
    attributionText: "SYNTHETIC TEST DATA — NOT REAL MARKET PRICES",
    termsReference: "Internal isolated test fixture",
    commercialCleared: false,
    personalNonCommercialOnly: true,
  };

  readonly capabilities: ProviderCapabilities = {
    supportsInstrumentSearch: true,
    supportsLatestQuote: true,
    supportsHistoricalCandles: true,
    supportedCandleIntervals: ["1d", "15m"],
    maxDelayMinutes: 15,
    requiresCredentials: false,
  };

  private readonly knownSources = new Set(["SYNTHETIC_TEST"]);

  async getAvailabilityStatus(): Promise<ProviderAvailabilityStatus> {
    return "READY";
  }

  async searchInstruments(query: string): Promise<MarketFeedInstrument[]> {
    const fixtures: MarketFeedInstrument[] = [
      {
        instrumentId: "syn-inst-1",
        symbol: "SYNTH_ALPHA",
        name: "Synthetic Test Equity Alpha",
        exchange: "TEST_EX",
        assetClass: "equity",
        currency: "INR",
        sourceId: "SYNTHETIC_TEST",
      },
      {
        instrumentId: "syn-inst-2",
        symbol: "SYNTH_INDEX",
        name: "Synthetic Test Index 50",
        exchange: "TEST_EX",
        assetClass: "index",
        currency: "INR",
        sourceId: "SYNTHETIC_TEST",
      },
    ];
    const q = query.trim().toLowerCase();
    return fixtures.filter(
      (f) => f.symbol.toLowerCase().includes(q) || f.name.toLowerCase().includes(q),
    );
  }

  async getLatestQuotes(symbols: string[]): Promise<NormalizedMarketQuote[]> {
    const now = new Date();
    const delayedSourceTs = new Date(now.getTime() - 15 * 60_000).toISOString();
    return symbols.map((sym) =>
      validateQuoteObservation(
        {
          instrumentId: `syn-${sym.toLowerCase()}`,
          symbol: sym.toUpperCase(),
          exchange: "TEST_EX",
          price: 100.0,
          previousClose: 99.0,
          volume: 1000,
          sourceId: "SYNTHETIC_TEST",
          sourceTimestamp: delayedSourceTs,
          retrievalTimestamp: now.toISOString(),
          dataClassification: "SYNTHETIC_TEST",
          delayMinutes: 15,
          isSyntheticTestData: true,
        },
        this.knownSources,
        now,
      ),
    );
  }

  async getHistoricalCandles(
    symbol: string,
    interval: "1d" | "15m" | "5m" | "1m",
    from: Date,
    _to: Date,
  ): Promise<NormalizedOhlcvCandle[]> {
    const nowIso = new Date().toISOString();
    const res = validateCandleObservation(
      {
        instrumentId: `syn-${symbol.toLowerCase()}`,
        symbol: symbol.toUpperCase(),
        interval,
        candleTimestamp: from.toISOString(),
        open: 98.0,
        high: 102.0,
        low: 97.5,
        close: 100.0,
        volume: 5000,
        sourceId: "SYNTHETIC_TEST",
        sourceTimestamp: from.toISOString(),
        retrievalTimestamp: nowIso,
        dataClassification: "SYNTHETIC_TEST",
        delayMinutes: 15,
        isSyntheticTestData: true,
      },
      this.knownSources,
    );
    return res.valid ? [res.candle] : [];
  }
}

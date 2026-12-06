import type {
  DataFreshnessStatus,
  MarketWatchItem,
  NormalizedMarketTick,
} from "@finora/shared";
import type { WebSocket } from "ws";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { instruments } from "../db/schema.js";
import { getMarketDataOverview } from "./ingestionService.js";
import {
  INDIAN_MARKET_COVERAGE_CATALOG,
  INVESTIGATED_PROVIDERS,
} from "./providerRegistry.js";
import { defaultPolicyGuard } from "./policyGuard.js";

export interface StreamSubscriber {
  id: string;
  socket: WebSocket;
  investorId: string | null;
  subscribedSymbols: Set<string>;
  allowPrivateBrokerFeed: boolean;
}

/**
 * Determine whether Indian equity markets (NSE/BSE) are currently open (Mon-Fri 09:15-15:30 IST).
 */
export function isIndianMarketOpen(now = new Date()): boolean {
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  const day = ist.getUTCDay();
  if (day === 0 || day === 6) return false;
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  return mins >= 9 * 60 + 15 && mins <= 15 * 60 + 30;
}

export class MarketDataStreamEngine {
  private latestTicks = new Map<string, NormalizedMarketTick>();
  private subscribers = new Map<string, StreamSubscriber>();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private staleThresholdMs = 15_000;

  startHeartbeat(intervalMs = 20_000) {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = setInterval(() => {
      for (const sub of this.subscribers.values()) {
        if (sub.socket.readyState === 1) {
          sub.socket.send(
            JSON.stringify({
              type: "heartbeat",
              timestamp: new Date().toISOString(),
            }),
          );
        }
      }
    }, intervalMs);
  }

  stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  addSubscriber(sub: StreamSubscriber) {
    this.subscribers.set(sub.id, sub);
  }

  removeSubscriber(id: string) {
    this.subscribers.delete(id);
  }

  getSubscriberCount(): number {
    return this.subscribers.size;
  }

  /**
   * Validate, deduplicate, order-check, cache, and broadcast an incoming market tick.
   * Never manufactures ticks; preserves original sourceTimestamp.
   */
  processIncomingTick(
    raw: Omit<
      NormalizedMarketTick,
      "receiveTimestamp" | "dataFreshness" | "validationStatus"
    >,
    options: { isPrivateBrokerFeed?: boolean; now?: Date } = {},
  ): NormalizedMarketTick {
    const receiveTimestamp = (options.now ?? new Date()).toISOString();

    if (!Number.isFinite(raw.ltp) || raw.ltp <= 0 || !raw.symbol || !raw.sourceTimestamp) {
      return {
        ...raw,
        receiveTimestamp,
        dataFreshness: "UNAVAILABLE",
        validationStatus: "REJECTED_INVALID",
      };
    }

    const providerMeta = INVESTIGATED_PROVIDERS.find(
      (p) => p.code.toUpperCase() === raw.providerId.trim().toUpperCase(),
    );
    if (!providerMeta) {
      return {
        ...raw,
        receiveTimestamp,
        dataFreshness: "UNAVAILABLE",
        validationStatus: "REJECTED_INVALID",
      };
    }

    // Reject tick-type mismatches (e.g., AMFI DAILY_NAV cannot be ingested as LIVE_TICK)
    if (raw.dataType === "LIVE_TICK" && providerMeta.latencyType !== "REAL_TIME") {
      return {
        ...raw,
        receiveTimestamp,
        dataFreshness: "UNAVAILABLE",
        validationStatus: "REJECTED_INVALID",
      };
    }

    // Reject explicit non-private feed classification for FREE_PERSONAL_ONLY providers
    if (
      providerMeta.eligibility === "FREE_PERSONAL_ONLY" &&
      options.isPrivateBrokerFeed === false
    ) {
      return {
        ...raw,
        receiveTimestamp,
        dataFreshness: "UNAVAILABLE",
        validationStatus: "REJECTED_INVALID",
      };
    }

    const scope = providerMeta.code === "AMFI" ? "MUTUAL_FUND" : "*";
    const displayAuth = defaultPolicyGuard.authorizeDisplay(providerMeta.code, scope);
    if (!displayAuth.permitted) {
      return {
        ...raw,
        receiveTimestamp,
        dataFreshness: "UNAVAILABLE",
        validationStatus: "REJECTED_INVALID",
      };
    }

    const srcMs = Date.parse(raw.sourceTimestamp);
    if (Number.isNaN(srcMs)) {
      return {
        ...raw,
        receiveTimestamp,
        dataFreshness: "UNAVAILABLE",
        validationStatus: "REJECTED_INVALID",
      };
    }

    const key = raw.symbol.toUpperCase();
    const prev = this.latestTicks.get(key);
    if (prev) {
      const prevMs = Date.parse(prev.sourceTimestamp);
      if (srcMs < prevMs) {
        return {
          ...raw,
          receiveTimestamp,
          dataFreshness: prev.dataFreshness,
          validationStatus: "OUT_OF_ORDER",
        };
      }
      if (srcMs === prevMs && raw.ltp === prev.ltp) {
        return {
          ...raw,
          receiveTimestamp,
          dataFreshness: prev.dataFreshness,
          validationStatus: "DUPLICATE",
        };
      }
    }

    const normalized: NormalizedMarketTick = {
      ...raw,
      providerId: providerMeta.code,
      receiveTimestamp,
      dataFreshness: raw.dataType === "LIVE_TICK" ? "LIVE" : "FRESH",
      validationStatus: "VALID",
    };

    const effectivePrivateFeed =
      Boolean(options.isPrivateBrokerFeed) ||
      providerMeta.eligibility === "FREE_PERSONAL_ONLY";

    this.latestTicks.set(key, normalized);
    this.broadcastTick(normalized, effectivePrivateFeed);
    return normalized;
  }

  private broadcastTick(tick: NormalizedMarketTick, isPrivateBrokerFeed: boolean) {
    const providerMeta = INVESTIGATED_PROVIDERS.find(
      (p) => p.code.toUpperCase() === tick.providerId.trim().toUpperCase(),
    );
    if (!providerMeta) return;

    const scope = providerMeta.code === "AMFI" ? "MUTUAL_FUND" : "*";
    if (!defaultPolicyGuard.authorizeDisplay(providerMeta.code, scope).permitted) {
      return;
    }

    const requiresPrivate =
      isPrivateBrokerFeed || providerMeta.eligibility === "FREE_PERSONAL_ONLY";
    const payload = JSON.stringify({ type: "tick", data: tick });
    const sym = tick.symbol.toUpperCase();

    for (const sub of this.subscribers.values()) {
      if (sub.socket.readyState !== 1) continue;
      if (requiresPrivate && !sub.allowPrivateBrokerFeed) continue;
      if (sub.subscribedSymbols.size > 0 && !sub.subscribedSymbols.has(sym)) continue;
      sub.socket.send(payload);
    }
  }

  getTickWithFreshness(symbol: string, now = new Date()): NormalizedMarketTick | null {
    const tick = this.latestTicks.get(symbol.toUpperCase());
    if (!tick) return null;

    const ageMs = now.getTime() - Date.parse(tick.receiveTimestamp);
    let freshness: DataFreshnessStatus = tick.dataFreshness;

    if (tick.dataType === "LIVE_TICK") {
      if (!isIndianMarketOpen(now) && ageMs > this.staleThresholdMs) {
        freshness = "MARKET_CLOSED";
      } else if (ageMs > this.staleThresholdMs) {
        freshness = "STALE";
      } else {
        freshness = "LIVE";
      }
    }

    return { ...tick, dataFreshness: freshness };
  }

  clearCacheForTests() {
    this.latestTicks.clear();
  }
}

export const streamEngine = new MarketDataStreamEngine();

export async function buildMarketWatchList(
  allowPrivateBrokerFeed = false,
  allowPersonalAmfiDisplay = true,
): Promise<MarketWatchItem[]> {
  const [overview, dbInstruments] = await Promise.all([
    getMarketDataOverview(),
    db.select().from(instruments).where(eq(instruments.isActive, true)),
  ]);

  const overviewById = new Map(overview.instruments.map((i) => [i.instrumentId, i]));
  const items: MarketWatchItem[] = [];
  const seenSymbols = new Set<string>();

  // 1. Persisted DB instruments (including AMFI-mapped mutual funds & paper holdings)
  for (const inst of dbInstruments) {
    seenSymbols.add(inst.symbol.toUpperCase());
    const md = overviewById.get(inst.id);
    const liveTick = allowPrivateBrokerFeed
      ? streamEngine.getTickWithFreshness(inst.symbol)
      : null;

    const amfiPermitted = Boolean(inst.amfiSchemeCode) && allowPersonalAmfiDisplay;
    const freshnessUpper = (
      liveTick?.dataFreshness ??
      (amfiPermitted ? md?.freshness : undefined) ??
      "UNAVAILABLE"
    ).toUpperCase() as DataFreshnessStatus;

    items.push({
      instrumentId: inst.id,
      symbol: inst.symbol,
      name: inst.name,
      exchange: inst.exchange,
      assetClass: inst.assetClass,
      category: inst.assetClass === "mutual_fund" ? "Mutual Fund" : inst.assetClass.toUpperCase(),
      ltp: liveTick?.ltp ?? (amfiPermitted ? md?.verifiedPrice ?? null : null),
      previousClose: liveTick?.previousClose ?? null,
      changePct:
        liveTick?.ltp && liveTick.previousClose
          ? Number(
              (((liveTick.ltp - liveTick.previousClose) / liveTick.previousClose) * 100).toFixed(2),
            )
          : null,
      volume: liveTick?.volume ?? null,
      providerCode: liveTick?.providerId ?? (amfiPermitted ? md?.providerCode ?? null : null),
      eligibility: inst.amfiSchemeCode ? "FREE_EOD" : "UNSUPPORTED",
      dataType:
        liveTick?.dataType ??
        (amfiPermitted ? md?.priceType ?? "DAILY_NAV" : null),
      freshness: freshnessUpper,
      sourceTimestamp: liveTick?.sourceTimestamp ?? (amfiPermitted ? md?.priceDate ?? null : null),
      receiveTimestamp: liveTick?.receiveTimestamp ?? (amfiPermitted ? md?.receivedAt ?? null : null),
      delayNote: inst.amfiSchemeCode
        ? allowPersonalAmfiDisplay
          ? "AMFI Daily NAV (personal/non-commercial use only; not intraday live)."
          : "UNAVAILABLE IN PUBLIC MODE — AMFI personal/non-commercial clearance only."
        : "LIVE DATA UNAVAILABLE — illustrative reference price only.",
    });
  }

  // 2. Indian Market Coverage Catalog entries not yet in DB
  for (const cat of INDIAN_MARKET_COVERAGE_CATALOG) {
    if (seenSymbols.has(cat.symbol.toUpperCase())) continue;
    const liveTick = allowPrivateBrokerFeed
      ? streamEngine.getTickWithFreshness(cat.symbol)
      : null;

    items.push({
      instrumentId: `catalog-${cat.symbol.toLowerCase().replace(/\s+/g, "-")}`,
      symbol: cat.symbol,
      name: cat.name,
      exchange: cat.exchange,
      assetClass: cat.assetClass,
      category: cat.category,
      ltp: liveTick?.ltp ?? null,
      previousClose: liveTick?.previousClose ?? null,
      changePct:
        liveTick?.ltp && liveTick.previousClose
          ? Number(
              (((liveTick.ltp - liveTick.previousClose) / liveTick.previousClose) * 100).toFixed(2),
            )
          : null,
      volume: liveTick?.volume ?? null,
      providerCode: liveTick?.providerId ?? null,
      eligibility: cat.eligibility,
      dataType: liveTick?.dataType ?? null,
      freshness: liveTick?.dataFreshness ?? "UNAVAILABLE",
      sourceTimestamp: liveTick?.sourceTimestamp ?? null,
      receiveTimestamp: liveTick?.receiveTimestamp ?? null,
      delayNote: cat.delayNote,
    });
  }

  return items;
}

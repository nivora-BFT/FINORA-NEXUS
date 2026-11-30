import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./index.js";
import { pool } from "./db/index.js";
import {
  MarketDataStreamEngine,
  isIndianMarketOpen,
} from "./market-data/streamingEngine.js";

describe("Phase 11: Real-Time Market Data Engine & WebSocket", () => {
  let app: FastifyInstance;
  let baseUrl: string;

  before(async () => {
    app = await buildApp({ logger: false, enableRateLimit: false });
    const addr = await app.listen({ port: 0, host: "127.0.0.1" });
    baseUrl = addr.replace("http://", "ws://");
  });

  after(async () => {
    await app.close();
    await pool.end();
  });

  it("1. validates ticks, rejects invalid prices, detects duplicates and out-of-order events", () => {
    const engine = new MarketDataStreamEngine();
    const t1 = "2026-11-30T10:00:00.000+05:30";
    const t0 = "2026-11-30T09:59:55.000+05:30";

    const invalid = engine.processIncomingTick({
      instrumentId: "1",
      exchange: "NSE",
      symbol: "RELIANCE",
      ltp: -10,
      open: null,
      high: null,
      low: null,
      previousClose: null,
      volume: null,
      lastTradedTimestamp: t1,
      sourceTimestamp: t1,
      providerId: "UPSTOX",
      dataType: "LIVE_TICK",
    });
    assert.equal(invalid.validationStatus, "REJECTED_INVALID");

    const valid = engine.processIncomingTick({
      instrumentId: "1",
      exchange: "NSE",
      symbol: "RELIANCE",
      ltp: 2950.5,
      open: 2940,
      high: 2960,
      low: 2935,
      previousClose: 2930,
      volume: 10000,
      lastTradedTimestamp: t1,
      sourceTimestamp: t1,
      providerId: "UPSTOX",
      dataType: "LIVE_TICK",
    });
    assert.equal(valid.validationStatus, "VALID");
    assert.equal(valid.dataFreshness, "LIVE");

    const dup = engine.processIncomingTick({
      instrumentId: "1",
      exchange: "NSE",
      symbol: "RELIANCE",
      ltp: 2950.5,
      open: null,
      high: null,
      low: null,
      previousClose: null,
      volume: null,
      lastTradedTimestamp: t1,
      sourceTimestamp: t1,
      providerId: "UPSTOX",
      dataType: "LIVE_TICK",
    });
    assert.equal(dup.validationStatus, "DUPLICATE");

    const outOfOrder = engine.processIncomingTick({
      instrumentId: "1",
      exchange: "NSE",
      symbol: "RELIANCE",
      ltp: 2948,
      open: null,
      high: null,
      low: null,
      previousClose: null,
      volume: null,
      lastTradedTimestamp: t0,
      sourceTimestamp: t0,
      providerId: "UPSTOX",
      dataType: "LIVE_TICK",
    });
    assert.equal(outOfOrder.validationStatus, "OUT_OF_ORDER");
  });

  it("2. detects stale feeds and market closure accurately", () => {
    const engine = new MarketDataStreamEngine();
    const monday10am = new Date("2026-11-30T10:00:00+05:30");
    assert.equal(isIndianMarketOpen(monday10am), true);

    engine.processIncomingTick(
      {
        instrumentId: "1",
        exchange: "NSE",
        symbol: "TCS",
        ltp: 4100,
        open: null,
        high: null,
        low: null,
        previousClose: null,
        volume: null,
        lastTradedTimestamp: monday10am.toISOString(),
        sourceTimestamp: monday10am.toISOString(),
        providerId: "UPSTOX",
        dataType: "LIVE_TICK",
      },
      { now: monday10am },
    );

    const fresh = engine.getTickWithFreshness("TCS", new Date(monday10am.getTime() + 5000));
    assert.equal(fresh?.dataFreshness, "LIVE");

    const stale = engine.getTickWithFreshness("TCS", new Date(monday10am.getTime() + 25_000));
    assert.equal(stale?.dataFreshness, "STALE");

    const sunday = new Date("2026-12-06T12:00:00+05:30");
    assert.equal(isIndianMarketOpen(sunday), false);
    const closed = engine.getTickWithFreshness("TCS", sunday);
    assert.equal(closed?.dataFreshness, "MARKET_CLOSED");
  });

  it("3. enforces private broker feed isolation across WebSocket subscribers", () => {
    const engine = new MarketDataStreamEngine();
    const receivedPublic: string[] = [];
    const receivedPrivate: string[] = [];

    const mockSocket = (bag: string[]) =>
      ({
        readyState: 1,
        send: (msg: string) => bag.push(msg),
      }) as unknown as WebSocket;

    engine.addSubscriber({
      id: "pub",
      socket: mockSocket(receivedPublic),
      investorId: "inv-1",
      subscribedSymbols: new Set(["RELIANCE"]),
      allowPrivateBrokerFeed: false,
    });
    engine.addSubscriber({
      id: "priv",
      socket: mockSocket(receivedPrivate),
      investorId: "owner",
      subscribedSymbols: new Set(["RELIANCE"]),
      allowPrivateBrokerFeed: true,
    });

    engine.processIncomingTick(
      {
        instrumentId: "1",
        exchange: "NSE",
        symbol: "RELIANCE",
        ltp: 2955,
        open: null,
        high: null,
        low: null,
        previousClose: null,
        volume: null,
        lastTradedTimestamp: "2026-11-30T10:01:00+05:30",
        sourceTimestamp: "2026-11-30T10:01:00+05:30",
        providerId: "UPSTOX",
        dataType: "LIVE_TICK",
      },
      { isPrivateBrokerFeed: true },
    );

    assert.equal(receivedPublic.length, 0);
    assert.equal(receivedPrivate.length, 1);
  });

  it("4. serves /api/market-watch with Indian coverage and provider permissions", async () => {
    const res = await app.inject({ method: "GET", url: "/api/market-watch" });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.payload).data;
    assert.ok(body.providers.length >= 7);
    assert.ok(body.items.some((i: { symbol: string }) => i.symbol === "NIFTY 50"));
    assert.ok(body.items.some((i: { symbol: string }) => i.symbol === "SENSEX"));
    assert.ok(body.items.some((i: { symbol: string }) => i.symbol === "INDIA VIX"));
  });

  it("5. handles live WebSocket connect, ping/pong, and symbol subscription", async () => {
    const ws = new WebSocket(`${baseUrl}/ws/market-data`);
    const messages: { type: string; symbols?: string[] }[] = [];

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("WS timeout")), 5000);
      ws.on("message", (buf: Buffer) => {
        const parsed = JSON.parse(buf.toString()) as { type: string; symbols?: string[] };
        messages.push(parsed);
        if (parsed.type === "connected") {
          ws.send(JSON.stringify({ action: "ping" }));
        } else if (parsed.type === "pong") {
          ws.send(JSON.stringify({ action: "subscribe", symbols: ["NIFTY 50"] }));
        } else if (parsed.type === "subscribed") {
          clearTimeout(timeout);
          resolve();
        }
      });
      ws.on("error", reject);
    });

    ws.close();
    assert.ok(messages.some((m) => m.type === "connected"));
    assert.ok(messages.some((m) => m.type === "pong"));
    assert.ok(messages.some((m) => m.type === "subscribed" && m.symbols?.includes("NIFTY 50")));
  });
});

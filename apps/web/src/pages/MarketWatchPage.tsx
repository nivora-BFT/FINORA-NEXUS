import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  EntitlementUsageCategory,
  MarketWatchItem,
  NormalizedMarketTick,
} from "@finora/shared";
import { DataProvenanceBadge } from "../components/DataProvenanceBadge";
import {
  ApiRequestError,
  type ApiErrorKind,
  fetchInstrumentCandles,
  fetchMarketDataPolicyStatus,
  fetchMarketWatch,
  formatInrExact,
  getApiBaseUrl,
  isStaticHostingWithoutApi,
  type CachedCandleReadResponse,
  type MarketDataPolicyStatusResponse,
} from "../lib/api";
import { ApiErrorState } from "../components/ApiErrorState";

const CATEGORIES = [
  "All",
  "Index",
  "NSE Equity",
  "BSE Equity",
  "ETF",
  "REIT",
  "InvIT",
  "Mutual Fund",
  "G-Sec",
];

const ENTITLEMENT_COLUMNS: { key: EntitlementUsageCategory; label: string }[] = [
  { key: "personal_local_display", label: "Personal" },
  { key: "public_display", label: "Public" },
  { key: "storage_historical_retention", label: "Storage" },
  { key: "derived_calculations_analytics", label: "Analytics" },
  { key: "paper_trading_usage", label: "Paper" },
  { key: "redistribution_export", label: "Redist." },
];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatLocalTimestamp(iso: string | null): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  return `${new Date(ms).toLocaleString("en-IN")} (source: ${iso})`;
}

function getRowProvenanceKind(item: MarketWatchItem, isPublicMode: boolean): string {
  if (isPublicMode && item.ltp === null && item.eligibility === "FREE_EOD") {
    return "RESTRICTED";
  }
  const f = String(item.freshness).toUpperCase();
  if (f === "FRESH" && item.providerCode) return "VERIFIED";
  return f;
}

export function MarketWatchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get("q") ?? "";

  const [data, setData] = useState<Awaited<ReturnType<typeof fetchMarketWatch>> | null>(
    null,
  );
  const [policyStatus, setPolicyStatus] =
    useState<MarketDataPolicyStatusResponse | null>(null);
  const [items, setItems] = useState<MarketWatchItem[]>([]);
  const [search, setSearch] = useState(initialQ);
  const [category, setCategory] = useState("All");
  const [wsStatus, setWsStatus] = useState<"connecting" | "connected" | "disconnected">(
    "connecting",
  );
  const [lastBatchRender, setLastBatchRender] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<ApiErrorKind | null>(null);

  // Selected instrument & delayed-candle inspection drawer
  const [selectedItem, setSelectedItem] = useState<MarketWatchItem | null>(null);
  const [candleInterval, setCandleInterval] = useState<"1d" | "15m">("1d");
  const [candleData, setCandleData] = useState<CachedCandleReadResponse | null>(null);
  const [candleLoading, setCandleLoading] = useState(false);
  const [candleError, setCandleError] = useState<{
    restricted: boolean;
    message: string;
  } | null>(null);

  // 1-second batch buffer for incoming verified ticks
  const pendingTicksRef = useRef<Map<string, NormalizedMarketTick>>(new Map());

  // Sync URL ?q= changes into local search input
  useEffect(() => {
    const qParam = searchParams.get("q") ?? "";
    setSearch(qParam);
  }, [searchParams]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setErrorKind(null);
    try {
      const [mwRes, polRes] = await Promise.allSettled([
        fetchMarketWatch(),
        fetchMarketDataPolicyStatus(),
      ]);
      if (mwRes.status === "rejected") {
        throw mwRes.reason;
      }
      setData(mwRes.value);
      setItems(mwRes.value.items);
      if (polRes.status === "fulfilled") {
        setPolicyStatus(polRes.value);
      } else {
        setPolicyStatus(null);
      }
    } catch (err) {
      setErrorKind(err instanceof ApiRequestError ? err.kind : "http");
      setError(err instanceof Error ? err.message : "Failed to load Market Watch");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // WebSocket client with automatic reconnection + 1-second batched UI updates
  useEffect(() => {
    let closed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempts = 0;
    const MAX_WS_RECONNECT_ATTEMPTS = 5;

    const connect = () => {
      if (closed) return;
      if (isStaticHostingWithoutApi()) {
        setWsStatus("disconnected");
        return;
      }
      const apiBase = getApiBaseUrl();
      let wsUrl: string;
      if (apiBase) {
        const parsed = new URL(apiBase, window.location.origin);
        const wsProto = parsed.protocol === "https:" ? "wss:" : "ws:";
        wsUrl = `${wsProto}//${parsed.host}/ws/market-data`;
      } else {
        const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
        wsUrl = `${proto}//${window.location.host}/ws/market-data`;
      }
      setWsStatus("connecting");
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        reconnectAttempts = 0;
        setWsStatus("connected");
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as {
            type: string;
            data?: NormalizedMarketTick;
          };
          if (msg.type === "tick" && msg.data && msg.data.validationStatus === "VALID") {
            pendingTicksRef.current.set(msg.data.symbol.toUpperCase(), msg.data);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        setWsStatus("disconnected");
        if (!closed && reconnectAttempts < MAX_WS_RECONNECT_ATTEMPTS) {
          const backoffMs = Math.min(3000 * 2 ** reconnectAttempts, 30000);
          reconnectAttempts += 1;
          reconnectTimer = setTimeout(connect, backoffMs);
        }
      };
    };

    connect();

    const batchInterval = setInterval(() => {
      if (pendingTicksRef.current.size === 0) return;
      const updates = new Map(pendingTicksRef.current);
      pendingTicksRef.current.clear();

      setItems((prev) =>
        prev.map((item) => {
          const tick = updates.get(item.symbol.toUpperCase());
          if (!tick) return item;
          const changePct =
            tick.previousClose && tick.previousClose > 0
              ? Number(
                  (((tick.ltp - tick.previousClose) / tick.previousClose) * 100).toFixed(2),
                )
              : item.changePct;
          return {
            ...item,
            ltp: tick.ltp,
            previousClose: tick.previousClose ?? item.previousClose,
            changePct,
            volume: tick.volume ?? item.volume,
            providerCode: tick.providerId,
            dataType: tick.dataType,
            freshness: tick.dataFreshness,
            sourceTimestamp: tick.sourceTimestamp,
            receiveTimestamp: tick.receiveTimestamp,
          };
        }),
      );
      setLastBatchRender(new Date().toLocaleTimeString("en-IN"));
    }, 1000);

    return () => {
      closed = true;
      clearInterval(batchInterval);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  // Load delayed/cached candles whenever selectedItem or candleInterval changes
  const loadCandles = useCallback(
    async (item: MarketWatchItem, interval: "1d" | "15m") => {
      // Clear previous response immediately so stale/restricted data is never retained
      setCandleData(null);
      setCandleError(null);

      if (!UUID_REGEX.test(item.instrumentId)) {
        setCandleLoading(false);
        setCandleError({
          restricted: false,
          message:
            "Catalog reference instrument — no persisted historical candles are stored for this symbol.",
        });
        return;
      }

      setCandleLoading(true);
      try {
        const providerCode = item.providerCode || "AMFI";
        const res = await fetchInstrumentCandles(item.instrumentId, {
          providerCode,
          interval,
        });
        setCandleData(res);
      } catch (err) {
        setCandleData(null);
        if (err instanceof ApiRequestError && err.status === 403) {
          setCandleError({
            restricted: true,
            message: err.message || "Historical candle access is restricted in the current mode.",
          });
        } else {
          setCandleError({
            restricted: false,
            message: err instanceof Error ? err.message : "Failed to load instrument candles",
          });
        }
      } finally {
        setCandleLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (selectedItem) {
      void loadCandles(selectedItem, candleInterval);
    }
  }, [selectedItem, candleInterval, loadCandles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const catOk =
        category === "All" ||
        item.category.toLowerCase() === category.toLowerCase() ||
        item.assetClass.toLowerCase() === category.toLowerCase();
      if (!catOk) return false;
      if (!q) return true;
      return (
        item.symbol.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.exchange.toLowerCase().includes(q)
      );
    });
  }, [items, search, category]);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (value.trim()) {
      setSearchParams({ q: value }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const resetFilters = () => {
    setSearch("");
    setCategory("All");
    setSearchParams({}, { replace: true });
  };

  if (loading) {
    return (
      <div
        className="h-72 rounded-2xl border border-[#00C9F5]/15 bg-[#071B49]/60 animate-pulse"
        aria-busy="true"
      />
    );
  }

  if (error || !data) {
    return (
      <ApiErrorState
        title="Unable to load Market Watch"
        error={error}
        errorKind={errorKind}
        onRetry={() => void load()}
      />
    );
  }

  const deploymentMode =
    policyStatus?.deploymentMode ?? data.deploymentMode ?? "local";
  const isPublicMode = deploymentMode === "public";
  const verifiedCount = items.filter((i) => i.ltp !== null).length;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* A. Market Overview & Mode Banner */}
      <div className="glass-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                isPublicMode
                  ? "bg-rose-500/15 text-rose-300 border-rose-400/35"
                  : "bg-[#00C9F5]/14 text-[#8DEEFF] border-[#00C9F5]/35"
              }`}
            >
              {isPublicMode ? "Public Mode" : "Local Personal Mode"}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                wsStatus === "connected"
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                  : "bg-[#F5B928]/14 text-[#FFD86B] border-[#F5B928]/35"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  wsStatus === "connected" ? "bg-emerald-400" : "bg-[#F5B928]"
                }`}
              />
              WS Stream: {wsStatus}
            </span>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-[#087BEE]/15 text-[#8DEEFF] border-[#087BEE]/35">
              NSE/BSE Session: {data.marketOpen ? "Open" : "Market Closed"}
            </span>
            <span
              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
              style={{
                background: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Active Live Feeds:{" "}
              {data.activeLiveProviders.length > 0
                ? data.activeLiveProviders.join(", ")
                : "None"}
            </span>
            <span
              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border tabular-nums"
              style={{
                background: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              Priced: {verifiedCount}/{items.length}
            </span>
          </div>

          <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-muted)" }}>
            {isPublicMode ? (
              <>
                <strong className="text-rose-300">Public Mode active:</strong> Personal-only AMFI
                mutual-fund NAVs and private broker feeds are disabled. NSE/BSE equity and index
                feeds remain <strong style={{ color: "var(--text-primary)" }}>UNAVAILABLE</strong>{" "}
                at ₹0 without exchange redistribution licensing.
              </>
            ) : (
              <>
                <strong className="text-[#8DEEFF]">Local Personal Mode:</strong> AMFI daily NAVs
                are available only for personal, non-commercial mutual-fund tracking (commercial
                redistribution unresolved). Without a private authenticated broker session, live
                NSE/BSE ticks remain{" "}
                <strong style={{ color: "var(--text-primary)" }}>UNAVAILABLE</strong>.
              </>
            )}
            {lastBatchRender ? ` Last tick render: ${lastBatchRender}.` : ""}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          className="btn-secondary text-xs px-3.5 py-2 self-start lg:self-center flex-shrink-0"
        >
          Refresh
        </button>
      </div>

      {/* B. Filters & Search */}
      <div className="glass-card p-4 flex flex-col md:flex-row gap-3 md:items-center justify-between">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`px-3 py-1 rounded-xl text-[11px] font-semibold border transition-colors ${
                category === c
                  ? "bg-[#087BEE] text-white border-[#00C9F5] shadow-sm"
                  : "hover:border-[#00C9F5]/40"
              }`}
              style={
                category === c
                  ? undefined
                  : {
                      background: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }
              }
            >
              {c}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <input
            type="text"
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search symbol, name, exchange..."
            aria-label="Search market watch instruments"
            className="rounded-xl border px-3.5 py-2 text-xs w-full md:w-64 outline-none focus:border-[#00C9F5]"
            style={{
              background: "var(--bg-input)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
          {(search || category !== "All") && (
            <button
              type="button"
              onClick={resetFilters}
              className="btn-secondary text-[11px] px-2.5 py-2 flex-shrink-0"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* C. Instrument Detail & Delayed-Candle Drawer */}
      {selectedItem && (
        <div className="glass-card p-6 space-y-4 border border-[#00C9F5]/30 animate-fade-in">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>
                  {selectedItem.symbol} — {selectedItem.name}
                </h2>
                <DataProvenanceBadge
                  kind={getRowProvenanceKind(selectedItem, isPublicMode)}
                />
              </div>
              <p className="text-[11px] mt-1" style={{ color: "var(--text-muted)" }}>
                Exchange: {selectedItem.exchange} · Asset Class: {selectedItem.assetClass} ·{" "}
                {selectedItem.providerCode
                  ? `Source: ${selectedItem.providerCode} (${selectedItem.dataType ?? "OBSERVATION"})`
                  : `Eligibility: ${selectedItem.eligibility}`}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div
                className="inline-flex rounded-xl p-0.5 border"
                style={{
                  background: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {(["1d", "15m"] as const).map((iv) => (
                  <button
                    key={iv}
                    type="button"
                    onClick={() => setCandleInterval(iv)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                      candleInterval === iv
                        ? "bg-[#087BEE] text-white"
                        : "hover:text-[#00C9F5]"
                    }`}
                  >
                    {iv}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedItem(null);
                  setCandleData(null);
                  setCandleError(null);
                }}
                className="btn-secondary text-[11px] px-3 py-1.5"
              >
                Close
              </button>
            </div>
          </div>

          {candleLoading && (
            <div className="h-44 rounded-xl bg-[#071B49]/60 animate-pulse" aria-busy="true" />
          )}

          {!candleLoading && candleError && (
            <div
              className={`rounded-xl border p-4 text-xs space-y-2 ${
                candleError.restricted
                  ? "bg-rose-500/[0.06] border-rose-400/30 text-rose-200"
                  : "border-[var(--border-subtle)] text-[var(--text-muted)]"
              }`}
              style={
                candleError.restricted
                  ? undefined
                  : { background: "var(--bg-surface-subtle)" }
              }
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <DataProvenanceBadge
                    kind={candleError.restricted ? "RESTRICTED" : "UNAVAILABLE"}
                  />
                  <span className="font-semibold">
                    {candleError.restricted
                      ? "Access Restricted by Market-Data Policy"
                      : "Historical Candles Unavailable"}
                  </span>
                </div>
                {!candleError.restricted && UUID_REGEX.test(selectedItem.instrumentId) && (
                  <button
                    type="button"
                    onClick={() => void loadCandles(selectedItem, candleInterval)}
                    className="btn-secondary text-[11px] px-2.5 py-1"
                  >
                    Retry
                  </button>
                )}
              </div>
              <p className="text-[11px] opacity-90">{candleError.message}</p>
            </div>
          )}

          {!candleLoading && !candleError && candleData && candleData.candles.length === 0 && (
            <div
              className="rounded-xl border p-4 text-xs space-y-1"
              style={{
                background: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <div className="flex items-center gap-2">
                <DataProvenanceBadge kind="UNAVAILABLE" />
                <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  No Cached Candles Available ({candleData.interval})
                </span>
              </div>
              <p className="text-[11px]">{candleData.attribution}</p>
            </div>
          )}

          {!candleLoading && !candleError && candleData && candleData.candles.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2">
                  <DataProvenanceBadge kind={candleData.freshness} />
                  {candleData.candles[0]?.isSyntheticTestData && (
                    <DataProvenanceBadge kind="SYNTHETIC" />
                  )}
                  <span style={{ color: "var(--text-secondary)" }}>
                    {candleData.attribution}
                  </span>
                </div>
                <span className="tabular-nums" style={{ color: "var(--text-muted)" }}>
                  {candleData.candles.length} observations ({candleData.interval})
                </span>
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={[...candleData.candles]
                      .reverse()
                      .map((c) => ({
                        time: c.candleTimestamp.slice(0, 10),
                        close: c.close,
                      }))}
                    margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="mwCandleFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#00C9F5" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#00C9F5" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis
                      dataKey="time"
                      tick={{ fontSize: 10, fill: "#94A3B8" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: "#94A3B8" }}
                      axisLine={false}
                      tickLine={false}
                      domain={["auto", "auto"]}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "#060D1E",
                        border: "1px solid rgba(0,201,245,0.3)",
                        borderRadius: 12,
                        fontSize: 11,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="close"
                      stroke="#00C9F5"
                      strokeWidth={2}
                      fill="url(#mwCandleFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Market Watch Table */}
      <div className="glass-card p-6">
        {filtered.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
              No matching instruments found
            </p>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Try adjusting your search query or category filter.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="btn-secondary text-xs px-4 py-2"
            >
              Clear Search &amp; Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr
                  className="border-b text-left text-[10px] uppercase tracking-wider"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  <th className="py-2 pr-3">Instrument</th>
                  <th className="py-2 pr-3">Exchange</th>
                  <th className="py-2 pr-3">LTP / NAV</th>
                  <th className="py-2 pr-3">Status &amp; Provenance</th>
                  <th className="py-2 pr-3">Source &amp; Type</th>
                  <th className="py-2 pr-3">Timestamp / Note</th>
                  <th className="py-2 text-right">Details</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const provKind = getRowProvenanceKind(item, isPublicMode);
                  const formattedTs = formatLocalTimestamp(item.sourceTimestamp);
                  const isSelected = selectedItem?.instrumentId === item.instrumentId;
                  return (
                    <tr
                      key={item.instrumentId}
                      className={`border-b last:border-0 transition-colors hover:bg-white/[0.02] ${
                        isSelected ? "bg-[#00C9F5]/[0.06]" : ""
                      }`}
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <td className="py-3 pr-3">
                        <p className="font-bold" style={{ color: "var(--text-primary)" }}>
                          {item.symbol}
                        </p>
                        <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                          {item.name} · {item.category}
                        </p>
                      </td>
                      <td className="py-3 pr-3" style={{ color: "var(--text-secondary)" }}>
                        {item.exchange}
                      </td>
                      <td
                        className="py-3 pr-3 font-mono font-bold tabular-nums whitespace-nowrap"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {item.ltp !== null
                          ? formatInrExact(item.ltp)
                          : isPublicMode && item.eligibility === "FREE_EOD"
                            ? "RESTRICTED IN PUBLIC MODE"
                            : "LIVE DATA UNAVAILABLE"}
                      </td>
                      <td className="py-3 pr-3">
                        <DataProvenanceBadge kind={provKind} />
                      </td>
                      <td className="py-3 pr-3 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                        {item.providerCode ? `${item.providerCode} (${item.dataType})` : item.eligibility}
                      </td>
                      <td
                        className="py-3 pr-3 text-[10px] max-w-xs tabular-nums"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {formattedTs ? `${formattedTs} · ` : ""}
                        {item.delayNote}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedItem(item)}
                          className="btn-secondary text-[11px] px-2.5 py-1"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* E. Provider Policy, Health & Six-Part Entitlement Matrix */}
      {policyStatus && (
        <div className="glass-card p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                Provider Policy &amp; Six-Part Entitlement Matrix ({policyStatus.deploymentMode.toUpperCase()} Mode)
              </h2>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                Configured status or health checks never imply licensing or public redistribution clearance.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr
                  className="border-b text-left text-[10px] uppercase tracking-wider"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  <th className="py-2 pr-3">Provider</th>
                  <th className="py-2 pr-3">Active</th>
                  <th className="py-2 pr-3">Health</th>
                  {ENTITLEMENT_COLUMNS.map((col) => (
                    <th key={col.key} className="py-2 pr-2">
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {policyStatus.providers.map((p) => (
                  <tr
                    key={p.code}
                    className="border-b last:border-0 transition-colors hover:bg-white/[0.02]"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <td className="py-2.5 pr-3 font-semibold" style={{ color: "var(--text-primary)" }}>
                      {p.code}
                    </td>
                    <td className="py-2.5 pr-3 text-[11px]">
                      {p.activeInFinora ? "Yes" : "No"}
                    </td>
                    <td
                      className="py-2.5 pr-3 text-[10px] font-mono"
                      style={{ color: "var(--text-muted)" }}
                      title={
                        p.health
                          ? `Last success: ${p.health.lastSuccessAt ?? "Never"} | Last failure: ${p.health.lastFailureAt ?? "None"}${p.health.lastFailureReason ? ` (${p.health.lastFailureReason})` : ""}`
                          : "No health check recorded; unconfigured"
                      }
                    >
                      <div>{p.health?.availabilityStatus ?? "UNAVAILABLE_NOT_CONFIGURED"}</div>
                      {p.health?.lastFailureReason && (
                        <div className="text-[9px] text-rose-300/80 truncate max-w-[180px]">
                          {p.health.lastFailureReason}
                        </div>
                      )}
                    </td>
                    {ENTITLEMENT_COLUMNS.map((col) => {
                      const ev = p.entitlements[col.key];
                      return (
                        <td key={col.key} className="py-2.5 pr-2">
                          <span
                            title={ev?.reason}
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              ev?.permitted
                                ? "bg-[#00C9F5]/14 text-[#8DEEFF] border-[#00C9F5]/35"
                                : ev?.effectiveStatus === "UNKNOWN"
                                  ? "bg-[#F5B928]/14 text-[#FFD86B] border-[#F5B928]/35"
                                  : "bg-rose-500/12 text-rose-300 border-rose-400/30"
                            }`}
                          >
                            {ev?.permitted ? "ALLOWED" : ev?.effectiveStatus ?? "DENIED"}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Provider Eligibility Matrix */}
      <div className="glass-card p-6 space-y-3">
        <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
          Indian Market-Data Provider Eligibility &amp; Licensing Matrix (₹0 Audit)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr
                className="border-b text-left text-[10px] uppercase tracking-wider"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                <th className="py-2 pr-3">Provider</th>
                <th className="py-2 pr-3">Classification</th>
                <th className="py-2 pr-3">WS</th>
                <th className="py-2 pr-3">Personal</th>
                <th className="py-2 pr-3">Multi-User</th>
                <th className="py-2">Notes</th>
              </tr>
            </thead>
            <tbody>
              {data.providers.map((p) => (
                <tr
                  key={p.code}
                  className="border-b last:border-0 transition-colors hover:bg-white/[0.02]"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <td className="py-2.5 pr-3 font-semibold" style={{ color: "var(--text-primary)" }}>
                    {p.name}
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-[10px]">{p.eligibility}</td>
                  <td className="py-2.5 pr-3">{p.hasWebSocket ? "Yes" : "No"}</td>
                  <td className="py-2.5 pr-3">{p.personalUseAllowed ? "Yes" : "No"}</td>
                  <td className="py-2.5 pr-3">{p.multiUserDisplayAllowed ? "Yes" : "No"}</td>
                  <td className="py-2.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
                    {p.notes}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

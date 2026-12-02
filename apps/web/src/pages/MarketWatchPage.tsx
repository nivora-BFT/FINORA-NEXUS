import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MarketWatchItem, NormalizedMarketTick } from "@finora/shared";
import { fetchMarketWatch, formatInrExact } from "../lib/api";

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

function freshnessBadgeClass(status: string): string {
  switch (status.toUpperCase()) {
    case "LIVE":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-400/35";
    case "FRESH":
      return "bg-[#00C9F5]/14 text-[#8DEEFF] border-[#00C9F5]/35";
    case "DELAYED":
      return "bg-[#F5B928]/14 text-[#FFD86B] border-[#F5B928]/35";
    case "STALE":
      return "bg-rose-500/15 text-rose-300 border-rose-400/35";
    case "MARKET_CLOSED":
      return "bg-[#087BEE]/15 text-[#8DEEFF] border-[#087BEE]/35";
    case "NAV_PENDING":
      return "bg-[#087BEE]/15 text-[#D4E4FF] border-[#8DEEFF]/30";
    default:
      return "bg-[#071B49]/70 text-[#8FA6CF] border-[#8FA6CF]/25";
  }
}

export function MarketWatchPage() {
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchMarketWatch>> | null>(
    null,
  );
  const [items, setItems] = useState<MarketWatchItem[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [wsStatus, setWsStatus] = useState<"connecting" | "connected" | "disconnected">(
    "connecting",
  );
  const [lastBatchRender, setLastBatchRender] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 1-second batch buffer for incoming verified ticks
  const pendingTicksRef = useRef<Map<string, NormalizedMarketTick>>(new Map());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchMarketWatch();
      setData(res);
      setItems(res.items);
    } catch (err) {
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

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${proto}//${window.location.host}/ws/market-data`;
      setWsStatus("connecting");
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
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
        if (!closed) {
          reconnectTimer = setTimeout(connect, 3000);
        }
      };
    };

    connect();

    // Batch visual rendering at most once per second (1,000 ms) when genuine ticks arrive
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
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-base font-bold" style={{ color: "var(--text-primary)" }}>
          Unable to load Market Watch
        </p>
        <p className="text-xs mt-1 mb-4" style={{ color: "var(--text-muted)" }}>
          {error}
        </p>
        <button onClick={() => void load()} className="btn-primary text-xs">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Connection & Market Status Banner */}
      <div className="glass-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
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
              NSE/BSE: {data.marketOpen ? "Open" : "Market Closed"}
            </span>
            <span
              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
              style={{
                background: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Live Feed Providers:{" "}
              {data.activeLiveProviders.length > 0
                ? data.activeLiveProviders.join(", ")
                : "None (₹0 Multi-User Mode)"}
            </span>
          </div>
          <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            1-second UI batching active. Without a personal broker token, live exchange ticks are{" "}
            <strong style={{ color: "var(--text-primary)" }}>UNAVAILABLE</strong>; AMFI daily NAVs remain active for personal/local mutual fund tracking.
            {lastBatchRender ? ` Last tick render: ${lastBatchRender}.` : ""}
          </p>
        </div>
      </div>

      {/* Filters */}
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

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search symbol, name, exchange..."
          className="rounded-xl border px-3.5 py-2 text-xs w-full md:w-64 outline-none focus:border-[#00C9F5]"
          style={{
            background: "var(--bg-input)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
      </div>

      {/* Market Watch Table */}
      <div className="glass-card p-6">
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
                <th className="py-2 pr-3">Freshness</th>
                <th className="py-2 pr-3">Source &amp; Type</th>
                <th className="py-2">Timestamp / Note</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr
                  key={item.instrumentId}
                  className="border-b last:border-0 transition-colors hover:bg-white/[0.02]"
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
                    {item.ltp !== null ? formatInrExact(item.ltp) : "LIVE DATA UNAVAILABLE"}
                  </td>
                  <td className="py-3 pr-3">
                    <span
                      className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full border ${freshnessBadgeClass(item.freshness)}`}
                    >
                      {item.freshness}
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                    {item.providerCode ? `${item.providerCode} (${item.dataType})` : item.eligibility}
                  </td>
                  <td className="py-3 text-[10px] max-w-xs tabular-nums" style={{ color: "var(--text-muted)" }}>
                    {item.sourceTimestamp ? `${item.sourceTimestamp} · ` : ""}
                    {item.delayNote}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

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

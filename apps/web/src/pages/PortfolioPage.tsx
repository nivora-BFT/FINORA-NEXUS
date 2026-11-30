import { useCallback, useEffect, useState } from "react";
import type {
  DataFreshnessStatus,
  MarketDataOverview,
  PortfolioSummary,
} from "@finora/shared";
import {
  fetchMarketDataStatus,
  fetchPortfolioSummary,
  formatInrCompact,
  formatInrExact,
  triggerAmfiIngestion,
} from "../lib/api";
import { StatCard } from "../components/StatCard";
import { AssetAllocation } from "../components/AssetAllocation";

const FRESHNESS_BADGE: Record<
  DataFreshnessStatus,
  { label: string; cls: string }
> = {
  fresh: { label: "Fresh", cls: "bg-emerald-50 text-finora-emerald border-emerald-200" },
  delayed: { label: "Delayed", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  stale: { label: "Stale", cls: "bg-red-50 text-red-600 border-red-200" },
  unavailable: { label: "Unavailable", cls: "bg-gray-100 text-gray-600 border-gray-200" },
  market_closed: { label: "Market Closed", cls: "bg-blue-50 text-finora-blue border-blue-200" },
  nav_pending: { label: "NAV Pending", cls: "bg-violet-50 text-finora-violet border-violet-200" },
};

export function PortfolioPage() {
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [marketData, setMarketData] = useState<MarketDataOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sum, md] = await Promise.all([
        fetchPortfolioSummary(),
        fetchMarketDataStatus(),
      ]);
      setPortfolio(sum);
      setMarketData(md);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load portfolio");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAmfiSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await triggerAmfiIngestion();
      setSyncMessage(
        `AMFI sync (${res.status}): ${res.totalRows} rows parsed, ${res.matchedCount} matched, ${res.insertedCount} inserted, ${res.unmatchedCount} unmatched.`,
      );
      await load();
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : "AMFI sync failed");
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse" aria-busy="true">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-gray-200/70" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-gray-200/70" />
      </div>
    );
  }

  if (error || !portfolio) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-base font-bold text-gray-900">Unable to load Portfolio</p>
        <p className="text-xs text-gray-500 mt-1 mb-4">{error}</p>
        <button onClick={() => void load()} className="btn-primary text-xs">
          Retry
        </button>
      </div>
    );
  }

  const pnlPos = portfolio.totalPnl >= 0;
  const statusByInstId = new Map(
    (marketData?.instruments ?? []).map((i) => [i.instrumentId, i]),
  );

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Portfolio"
          value={formatInrCompact(portfolio.totalValue)}
          change={`${portfolio.isIllustrative ? "Illustrative / Paper" : "Paper"}`}
          icon="💼"
          iconBg="#dbeafe"
          iconColor="#3b82f6"
        />
        <StatCard
          label="Holdings Value"
          value={formatInrCompact(portfolio.holdingsValue)}
          change={`Invested ${formatInrCompact(portfolio.totalInvested)}`}
          icon="📈"
          iconBg="#d1fae5"
          iconColor="#10b981"
        />
        <StatCard
          label="Paper Cash"
          value={formatInrExact(portfolio.cashAvailable)}
          change="INR available"
          icon="💵"
          iconBg="#ede9fe"
          iconColor="#8b5cf6"
        />
        <StatCard
          label="Unrealized P&L"
          value={formatInrCompact(portfolio.totalPnl)}
          change={`${pnlPos ? "+" : ""}${portfolio.totalPnlPct.toFixed(2)}% (Ref prices)`}
          changeType={pnlPos ? "positive" : "negative"}
          icon="⚡"
          iconBg="#fef3c7"
          iconColor="#f59e0b"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 glass-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-gray-900">Holdings Detail</h2>
              <p className="text-[11px] text-gray-500">
                Reference valuations are kept separate from verified market data feeds.
              </p>
            </div>
          </div>

          {portfolio.holdings.length === 0 ? (
            <p className="text-xs text-gray-500 py-8 text-center">
              No holdings in this portfolio yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-[10px] uppercase text-gray-500">
                    <th className="py-2 pr-3">Instrument</th>
                    <th className="py-2 pr-3">Qty</th>
                    <th className="py-2 pr-3">Ref Price</th>
                    <th className="py-2 pr-3">Market Feed</th>
                    <th className="py-2 pr-3">Value</th>
                    <th className="py-2">Unrealized P&L</th>
                  </tr>
                </thead>
                <tbody>
                  {portfolio.holdings.map((h) => {
                    const md = statusByInstId.get(h.instrumentId);
                    const freshness = md?.freshness ?? "unavailable";
                    const badge = FRESHNESS_BADGE[freshness];
                    return (
                      <tr key={h.id} className="border-b border-gray-100 last:border-0">
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-gray-900">{h.name}</p>
                          <p className="text-[10px] text-gray-500">
                            {h.ticker} · {h.assetClass.replace("_", " ")}
                          </p>
                        </td>
                        <td className="py-3 pr-3 font-mono">{h.quantity}</td>
                        <td className="py-3 pr-3">
                          <p className="font-mono">{formatInrExact(h.currentPrice)}</p>
                          <p className="text-[10px] text-gray-400">{h.priceSource}</p>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full border ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                          {md?.verifiedPrice !== null && md?.priceDate ? (
                            <p className="text-[10px] text-gray-500 mt-0.5">
                              {formatInrExact(md.verifiedPrice)} · {md.priceDate} ({md.providerCode})
                            </p>
                          ) : (
                            <p className="text-[10px] text-gray-400 mt-0.5">
                              No verified feed
                            </p>
                          )}
                        </td>
                        <td className="py-3 pr-3 font-bold text-gray-900">
                          {formatInrCompact(h.currentValue)}
                        </td>
                        <td
                          className={`py-3 font-semibold ${
                            h.unrealizedPnl > 0
                              ? "text-finora-emerald"
                              : h.unrealizedPnl < 0
                                ? "text-red-500"
                                : "text-gray-500"
                          }`}
                        >
                          {h.unrealizedPnl > 0 ? "+" : ""}
                          {formatInrCompact(h.unrealizedPnl)} ({h.unrealizedPnlPct.toFixed(2)}%)
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-2 space-y-6">
          <AssetAllocation
            allocation={portfolio.allocation}
            isIllustrative={portfolio.isIllustrative}
          />

          {/* Market Data & Ingestion Transparency */}
          {marketData && (
            <div className="glass-card p-6 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-gray-900">
                    Market Data Providers
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    Official free daily NAV feed (personal/non-commercial)
                  </p>
                </div>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => void handleAmfiSync()}
                  className="btn-secondary text-[11px] px-3 py-1.5 disabled:opacity-50"
                >
                  {syncing ? "Syncing..." : "Sync AMFI NAVs"}
                </button>
              </div>

              {syncMessage && (
                <p className="text-[11px] rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-blue-900">
                  {syncMessage}
                </p>
              )}

              {marketData.latestJob ? (
                <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-3 text-[11px] space-y-1">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Last Ingestion ({marketData.latestJob.providerCode})</span>
                    <span className="font-bold text-gray-900">{marketData.latestJob.status}</span>
                  </div>
                  <p className="text-gray-600">
                    Rows: {marketData.latestJob.totalRows} · Matched:{" "}
                    {marketData.latestJob.matchedCount} · Inserted:{" "}
                    {marketData.latestJob.insertedCount} · Unmatched:{" "}
                    {marketData.latestJob.unmatchedCount}
                  </p>
                </div>
              ) : (
                <p className="text-[11px] text-gray-500">
                  No AMFI ingestion run recorded yet.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

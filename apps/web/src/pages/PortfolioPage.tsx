import { useCallback, useEffect, useState } from "react";
import type { PortfolioSummary } from "@finora/shared";
import {
  fetchPortfolioSummary,
  formatInrCompact,
  formatInrExact,
} from "../lib/api";
import { StatCard } from "../components/StatCard";
import { AssetAllocation } from "../components/AssetAllocation";

export function PortfolioPage() {
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPortfolio(await fetchPortfolioSummary());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load portfolio");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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
                Reference valuations from PostgreSQL — not verified live market prices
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
                    <th className="py-2 pr-3">Class</th>
                    <th className="py-2 pr-3">Qty</th>
                    <th className="py-2 pr-3">Avg Cost</th>
                    <th className="py-2 pr-3">Ref Price</th>
                    <th className="py-2 pr-3">Value</th>
                    <th className="py-2">Unrealized P&L</th>
                  </tr>
                </thead>
                <tbody>
                  {portfolio.holdings.map((h) => (
                    <tr key={h.id} className="border-b border-gray-100 last:border-0">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-gray-900">{h.name}</p>
                        <p className="text-[10px] text-gray-500">
                          {h.ticker} · {h.priceSource}
                        </p>
                      </td>
                      <td className="py-3 pr-3 uppercase text-[10px] text-gray-600">
                        {h.assetClass.replace("_", " ")}
                      </td>
                      <td className="py-3 pr-3 font-mono">{h.quantity}</td>
                      <td className="py-3 pr-3 font-mono">{formatInrExact(h.avgCostPrice)}</td>
                      <td className="py-3 pr-3 font-mono">{formatInrExact(h.currentPrice)}</td>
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-2">
          <AssetAllocation
            allocation={portfolio.allocation}
            isIllustrative={portfolio.isIllustrative}
          />
        </div>
      </div>
    </div>
  );
}

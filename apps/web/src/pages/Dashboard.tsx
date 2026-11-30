import { useCallback, useEffect, useState } from "react";
import type {
  PortfolioActivity,
  PortfolioPerformanceResponse,
  PortfolioSummary,
} from "@finora/shared";
import {
  fetchPortfolioActivity,
  fetchPortfolioPerformance,
  fetchPortfolioSummary,
  formatInrCompact,
} from "../lib/api";
import { StatCard } from "../components/StatCard";
import { AssetAllocation } from "../components/AssetAllocation";
import { FinancialGoals } from "../components/FinancialGoals";
import { AIWealthAgent } from "../components/AIWealthAgent";
import { PortfolioChart } from "../components/PortfolioChart";
import { HoldingsTable } from "../components/HoldingsTable";
import { ActivityFeed } from "../components/ActivityFeed";

export function Dashboard() {
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [activities, setActivities] = useState<PortfolioActivity[]>([]);
  const [performance, setPerformance] = useState<PortfolioPerformanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [summary, activityList, perf] = await Promise.all([
        fetchPortfolioSummary(),
        fetchPortfolioActivity(),
        fetchPortfolioPerformance(),
      ]);
      setPortfolio(summary);
      setActivities(activityList);
      setPerformance(perf);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load portfolio data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-in" aria-busy="true">
        <div className="h-16 rounded-2xl bg-gray-200/70 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-gray-200/70 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3 h-72 rounded-2xl bg-gray-200/70 animate-pulse" />
          <div className="lg:col-span-2 h-72 rounded-2xl bg-gray-200/70 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !portfolio) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-2xl mb-2">⚠️</p>
        <h2 className="text-base font-bold text-gray-900">
          Unable to load portfolio
        </h2>
        <p className="text-xs text-gray-500 mt-1 mb-5">
          {error || "No portfolio data returned from API."}
        </p>
        <button onClick={() => void loadData()} className="btn-primary text-xs">
          Retry
        </button>
      </div>
    );
  }

  const pnlPositive = portfolio.totalPnl >= 0;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Welcome header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold tracking-[1.5px] text-finora-blue uppercase">
            Wealth Dashboard
          </p>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-gray-900 mt-1">
            {portfolio.portfolioName}
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Persisted in PostgreSQL ·{" "}
            <span className="font-semibold text-amber-600">
              {portfolio.isIllustrative ? "Illustrative / Paper Portfolio" : "Paper Portfolio"}
            </span>{" "}
            — reference prices are not live market feeds.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => void loadData()} className="btn-secondary text-xs">
            Refresh
          </button>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Portfolio"
          value={formatInrCompact(portfolio.totalValue)}
          change={`${pnlPositive ? "↑" : "↓"} ${formatInrCompact(Math.abs(portfolio.totalPnl))} (${portfolio.totalPnlPct.toFixed(1)}%)`}
          changeType={pnlPositive ? "positive" : "negative"}
          icon="💰"
          iconBg="#dbeafe"
          iconColor="#3b82f6"
        />
        <StatCard
          label="Holdings Value"
          value={formatInrCompact(portfolio.holdingsValue)}
          change={`Invested ${formatInrCompact(portfolio.totalInvested)}`}
          changeType="neutral"
          icon="📈"
          iconBg="#d1fae5"
          iconColor="#10b981"
        />
        <StatCard
          label="Paper Cash"
          value={formatInrCompact(portfolio.cashAvailable)}
          change="Available for paper orders"
          changeType="neutral"
          icon="💵"
          iconBg="#ede9fe"
          iconColor="#8b5cf6"
        />
        <StatCard
          label="Active Goals"
          value={`${portfolio.goals.length}`}
          change={`${portfolio.holdings.length} paper holdings`}
          changeType="neutral"
          icon="🎯"
          iconBg="#fef3c7"
          iconColor="#f59e0b"
        />
      </div>

      {/* Main content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Left column — 3/5 */}
        <div className="lg:col-span-3 space-y-6">
          <PortfolioChart performance={performance} />
          <HoldingsTable holdings={portfolio.holdings} />
        </div>

        {/* Right column — 2/5 */}
        <div className="lg:col-span-2 space-y-6">
          <AssetAllocation
            allocation={portfolio.allocation}
            isIllustrative={portfolio.isIllustrative}
          />
          <FinancialGoals goals={portfolio.goals} />
        </div>
      </div>

      {/* Bottom row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ActivityFeed activities={activities} />
        <AIWealthAgent />
      </div>

      {/* Footer disclaimer */}
      <div className="text-center py-4 border-t border-gray-200">
        <p className="text-[10px] text-gray-400">
          ⚠️ Portfolio data is persisted in local PostgreSQL as an Illustrative / Paper
          portfolio. Reference prices are static seed values, not live market data.
          AI Wealth Agent and live brokerages are not connected.
        </p>
      </div>
    </div>
  );
}

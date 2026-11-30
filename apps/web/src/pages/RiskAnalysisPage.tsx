import { useCallback, useEffect, useMemo, useState } from "react";
import type { PortfolioPerformanceResponse, PortfolioSummary } from "@finora/shared";
import {
  fetchPortfolioPerformance,
  fetchPortfolioSummary,
  formatInrCompact,
} from "../lib/api";
import { StatCard } from "../components/StatCard";

const TARGET_TEMPLATES = {
  balanced: {
    label: "Illustrative Balanced (40% Equity/MF · 40% Debt/PPF · 10% Gold · 10% Cash)",
    targets: {
      equity_mf: 40,
      debt_ppf: 40,
      gold: 10,
      cash: 10,
    },
  },
  growth: {
    label: "Illustrative Growth (60% Equity/MF · 25% Debt/PPF · 10% Gold · 5% Cash)",
    targets: {
      equity_mf: 60,
      debt_ppf: 25,
      gold: 10,
      cash: 5,
    },
  },
};

export function RiskAnalysisPage() {
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [performance, setPerformance] = useState<PortfolioPerformanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [templateKey, setTemplateKey] = useState<"balanced" | "growth">("balanced");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sum, perf] = await Promise.all([
        fetchPortfolioSummary(),
        fetchPortfolioPerformance(),
      ]);
      setPortfolio(sum);
      setPerformance(perf);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load risk data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const metrics = useMemo(() => {
    if (!portfolio || portfolio.totalValue <= 0) return null;

    const sortedHoldings = [...portfolio.holdings].sort(
      (a, b) => b.currentValue - a.currentValue,
    );
    const largest = sortedHoldings[0] ?? null;
    const largestPct = largest ? (largest.currentValue / portfolio.totalValue) * 100 : 0;
    const top3Pct =
      (sortedHoldings.slice(0, 3).reduce((s, h) => s + h.currentValue, 0) /
        portfolio.totalValue) *
      100;
    const cashPct = (portfolio.cashAvailable / portfolio.totalValue) * 100;

    // Herfindahl-Hirschman Index across holdings + cash (0 to 10,000)
    const weightsPct = [
      ...portfolio.holdings.map((h) => (h.currentValue / portfolio.totalValue) * 100),
      cashPct,
    ];
    const hhi = weightsPct.reduce((sum, w) => sum + w * w, 0);

    // Bucketed exposure vs selected illustrative target template
    const equityMf = portfolio.holdings
      .filter((h) => h.assetClass === "equity" || h.assetClass === "mutual_fund")
      .reduce((s, h) => s + h.currentValue, 0);
    const debtPpf = portfolio.holdings
      .filter((h) =>
        ["ppf", "bonds", "fixed_deposit", "nps"].includes(h.assetClass),
      )
      .reduce((s, h) => s + h.currentValue, 0);
    const goldVal = portfolio.holdings
      .filter((h) => h.assetClass === "gold")
      .reduce((s, h) => s + h.currentValue, 0);

    const actualBuckets = {
      equity_mf: (equityMf / portfolio.totalValue) * 100,
      debt_ppf: (debtPpf / portfolio.totalValue) * 100,
      gold: (goldVal / portfolio.totalValue) * 100,
      cash: cashPct,
    };

    const template = TARGET_TEMPLATES[templateKey];
    const driftRows = [
      {
        bucket: "Equities & Mutual Funds",
        actual: actualBuckets.equity_mf,
        target: template.targets.equity_mf,
      },
      {
        bucket: "Debt, PPF & Bonds",
        actual: actualBuckets.debt_ppf,
        target: template.targets.debt_ppf,
      },
      {
        bucket: "Gold",
        actual: actualBuckets.gold,
        target: template.targets.gold,
      },
      {
        bucket: "Paper Cash",
        actual: actualBuckets.cash,
        target: template.targets.cash,
      },
    ].map((r) => ({ ...r, drift: r.actual - r.target }));

    return {
      largest,
      largestPct,
      top3Pct,
      cashPct,
      hhi,
      driftRows,
    };
  }, [portfolio, templateKey]);

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse" aria-busy="true">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-gray-200/70" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-gray-200/70" />
      </div>
    );
  }

  if (error || !portfolio || !metrics) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-base font-bold text-gray-900">
          {error ? "Unable to load Risk Analysis" : "No portfolio data to analyze"}
        </p>
        <p className="text-xs text-gray-500 mt-1 mb-4">{error}</p>
        <button onClick={() => void load()} className="btn-primary text-xs">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Largest Holding"
          value={`${metrics.largestPct.toFixed(1)}%`}
          change={
            metrics.largest
              ? `${metrics.largest.ticker} (${formatInrCompact(metrics.largest.currentValue)})`
              : "None"
          }
          icon="🎯"
          iconBg="#dbeafe"
          iconColor="#3b82f6"
        />
        <StatCard
          label="Top 3 Concentration"
          value={`${metrics.top3Pct.toFixed(1)}%`}
          change="Share of total portfolio"
          icon="📊"
          iconBg="#ede9fe"
          iconColor="#8b5cf6"
        />
        <StatCard
          label="Cash Allocation"
          value={`${metrics.cashPct.toFixed(1)}%`}
          change={formatInrCompact(portfolio.cashAvailable)}
          icon="💵"
          iconBg="#d1fae5"
          iconColor="#10b981"
        />
        <StatCard
          label="Concentration (HHI)"
          value={`${Math.round(metrics.hhi)}`}
          change={metrics.hhi > 2500 ? "High concentration" : "Moderately diversified"}
          icon="🛡️"
          iconBg="#fef3c7"
          iconColor="#f59e0b"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Allocation Drift */}
        <div className="glass-card p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-gray-900">
                Allocation Drift vs. Reference Template
              </h2>
              <p className="text-[11px] text-gray-500">
                Calculated from persisted holdings & cash
              </p>
            </div>
            <select
              value={templateKey}
              onChange={(e) => setTemplateKey(e.target.value as "balanced" | "growth")}
              className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs"
              aria-label="Target allocation template"
            >
              <option value="balanced">Balanced (40/40/10/10)</option>
              <option value="growth">Growth (60/25/10/5)</option>
            </select>
          </div>

          <div className="space-y-3">
            {metrics.driftRows.map((row) => (
              <div key={row.bucket} className="rounded-xl border border-gray-200/80 p-3">
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-gray-900">{row.bucket}</span>
                  <span
                    className={`font-bold ${
                      Math.abs(row.drift) > 10 ? "text-amber-600" : "text-finora-emerald"
                    }`}
                  >
                    {row.drift >= 0 ? "+" : ""}
                    {row.drift.toFixed(1)}% drift
                  </span>
                </div>
                <div className="flex justify-between text-[11px] text-gray-500">
                  <span>Actual: {row.actual.toFixed(1)}%</span>
                  <span>Target: {row.target.toFixed(1)}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Unavailable Metrics Transparency */}
        <div className="glass-card p-6 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-gray-900">
              Metrics Requiring Historical Price Data
            </h2>
            <p className="text-[11px] text-gray-500">
              Finora never fabricates risk numbers when historical time-series are absent.
            </p>
          </div>

          <div className="space-y-2.5">
            {[
              {
                name: "Annualized Volatility (σ)",
                value:
                  performance?.hasVerifiedHistory &&
                  performance.metrics.annualizedVolatilityPct !== null
                    ? `${performance.metrics.annualizedVolatilityPct}%`
                    : null,
                reason:
                  performance?.reasonIfUnavailable ||
                  "Cannot be calculated — historical daily NAV/price series not available.",
              },
              {
                name: "Maximum Drawdown",
                value:
                  performance?.hasVerifiedHistory &&
                  performance.metrics.maxDrawdownPct !== null
                    ? `${performance.metrics.maxDrawdownPct}%`
                    : null,
                reason:
                  performance?.reasonIfUnavailable ||
                  "Cannot be calculated — requires historical peak-to-trough valuation curve.",
              },
              {
                name: "Sharpe & Sortino Ratios",
                value: null,
                reason: "Cannot be calculated — requires return volatility & risk-free series.",
              },
              {
                name: "Portfolio Beta (vs. Nifty 50)",
                value: null,
                reason: "Cannot be calculated — requires covariance with benchmark return history.",
              },
            ].map((item) => (
              <div
                key={item.name}
                className="rounded-xl border border-gray-200/80 bg-gray-50/70 p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-800">{item.name}</span>
                  {item.value ? (
                    <span className="text-xs font-bold text-finora-emerald">{item.value}</span>
                  ) : (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-200 text-gray-700">
                      Unavailable
                    </span>
                  )}
                </div>
                {!item.value && (
                  <p className="text-[11px] text-gray-500 mt-1">{item.reason}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

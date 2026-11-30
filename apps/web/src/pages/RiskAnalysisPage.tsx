import { useCallback, useEffect, useState } from "react";
import {
  fetchRiskReport,
  formatInrExact,
  recordRiskSnapshot,
  updateRiskLimits,
} from "../lib/api";
import { StatCard } from "../components/StatCard";

export function RiskAnalysisPage() {
  const [report, setReport] = useState<Awaited<ReturnType<typeof fetchRiskReport>> | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [maxSingle, setMaxSingle] = useState("35");
  const [minCash, setMinCash] = useState("5");
  const [maxEquity, setMaxEquity] = useState("75");
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetchRiskReport();
      setReport(r);
      setMaxSingle(String(r.limits.maxSingleHoldingPct));
      setMinCash(String(r.limits.minCashPct));
      setMaxEquity(String(r.limits.maxEquityPct));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load risk report");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    await updateRiskLimits({
      maxSingleHoldingPct: Number(maxSingle),
      minCashPct: Number(minCash),
      maxEquityPct: Number(maxEquity),
    });
    setNotice("Risk limits updated and logged to audit trail.");
    await load();
  };

  const handleSnapshot = async () => {
    setNotice(null);
    await recordRiskSnapshot();
    setNotice("Point-in-time risk snapshot recorded.");
    await load();
  };

  if (loading) {
    return <div className="h-72 rounded-2xl bg-gray-200/70 animate-pulse" aria-busy="true" />;
  }

  if (error || !report) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-base font-bold text-gray-900">Unable to load Risk Report</p>
        <p className="text-xs text-gray-500 mt-1 mb-4">{error}</p>
        <button onClick={() => void load()} className="btn-primary text-xs">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          {notice}
        </div>
      )}

      {report.breaches.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 space-y-1">
          <p className="font-bold">Risk Limit Breaches Detected:</p>
          {report.breaches.map((b) => (
            <p key={b}>• {b}</p>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Largest Holding"
          value={`${report.metrics.largestHoldingPct}%`}
          change={report.metrics.largestHoldingTicker || "None"}
          icon="🎯"
          iconBg="#dbeafe"
          iconColor="#3b82f6"
        />
        <StatCard
          label="Top 3 Concentration"
          value={`${report.metrics.top3Pct}%`}
          change={`HHI: ${report.metrics.hhiScore}`}
          icon="📊"
          iconBg="#ede9fe"
          iconColor="#8b5cf6"
        />
        <StatCard
          label="Cash Allocation"
          value={`${report.metrics.cashPct}%`}
          change={`Equity/MF: ${report.metrics.equityExposurePct}%`}
          icon="💵"
          iconBg="#d1fae5"
          iconColor="#10b981"
        />
        <StatCard
          label="Stale / Unavailable Feeds"
          value={`${report.dataSufficiency.staleOrUnavailableHoldingFeeds}`}
          change={`Verified obs: ${report.dataSufficiency.observationCount}`}
          icon="🛡️"
          iconBg="#fef3c7"
          iconColor="#f59e0b"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Stress Tests */}
        <div className="glass-card p-6 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-gray-900">
              Deterministic Stress Tests
            </h2>
            <p className="text-[11px] text-gray-500">{report.methodology}</p>
          </div>
          {report.stressTests.map((st) => (
            <div key={st.name} className="rounded-xl border border-gray-200 p-3 text-xs">
              <div className="flex justify-between font-bold">
                <span>{st.name}</span>
                <span className="text-red-600">
                  {formatInrExact(st.impactInr)} ({st.impactPct}%)
                </span>
              </div>
              <p className="text-[11px] text-gray-500 mt-1">{st.assumptions}</p>
            </div>
          ))}
        </div>

        {/* Liquidity & Unavailable Historical Metrics */}
        <div className="glass-card p-6 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-gray-900">
              Liquidity & Data Sufficiency
            </h2>
            <div className="grid grid-cols-3 gap-2 mt-2 text-xs">
              <div className="rounded-xl bg-gray-50 p-2.5">
                <p className="text-[10px] text-gray-500">Immediate Cash</p>
                <p className="font-bold">{report.metrics.liquidity.immediateCashPct}%</p>
              </div>
              <div className="rounded-xl bg-gray-50 p-2.5">
                <p className="text-[10px] text-gray-500">Marketable</p>
                <p className="font-bold">{report.metrics.liquidity.nearTermMarketablePct}%</p>
              </div>
              <div className="rounded-xl bg-gray-50 p-2.5">
                <p className="text-[10px] text-gray-500">Locked / PPF</p>
                <p className="font-bold">{report.metrics.liquidity.lockedOrIlliquidPct}%</p>
              </div>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            {[
              {
                name: "Annualized Volatility (σ)",
                val: report.metrics.annualizedVolatilityPct,
              },
              { name: "Maximum Drawdown", val: report.metrics.maxDrawdownPct },
              { name: "Sharpe Ratio", val: report.metrics.sharpeRatio },
              { name: "Sortino Ratio", val: report.metrics.sortinoRatio },
            ].map((m) => (
              <div
                key={m.name}
                className="flex justify-between items-center rounded-xl bg-gray-50 border border-gray-200 px-3 py-2"
              >
                <span className="font-semibold text-gray-800">{m.name}</span>
                {m.val !== null ? (
                  <span className="font-bold text-finora-emerald">{m.val}%</span>
                ) : (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-200 text-gray-700">
                    Unavailable (no verified history)
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Configurable Risk Limits & Snapshots */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card p-6 space-y-3">
          <h3 className="text-sm font-bold text-gray-900">Configurable Risk Limits</h3>
          <form onSubmit={(e) => void handleSaveLimits(e)} className="grid grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-[10px] text-gray-500 mb-1">Max Single (%)</label>
              <input
                type="number"
                value={maxSingle}
                onChange={(e) => setMaxSingle(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-[10px] text-gray-500 mb-1">Min Cash (%)</label>
              <input
                type="number"
                value={minCash}
                onChange={(e) => setMinCash(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-[10px] text-gray-500 mb-1">Max Equity (%)</label>
              <input
                type="number"
                value={maxEquity}
                onChange={(e) => setMaxEquity(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2"
              />
            </div>
            <button type="submit" className="col-span-3 btn-primary text-xs py-2">
              Save Risk Limits
            </button>
          </form>
        </div>

        <div className="glass-card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-900">Historical Risk Snapshots</h3>
            <button type="button" onClick={() => void handleSnapshot()} className="btn-secondary text-[11px] px-3 py-1.5">
              Record Snapshot
            </button>
          </div>
          {report.snapshots.length === 0 ? (
            <p className="text-xs text-gray-500">No risk snapshots recorded yet.</p>
          ) : (
            <div className="space-y-1.5 text-xs">
              {report.snapshots.slice(0, 5).map((s) => (
                <div key={s.id} className="flex justify-between border-b border-gray-100 pb-1.5">
                  <span>
                    HHI {s.hhiScore} · Max {s.largestHoldingPct}% · Breaches {s.breaches.length}
                  </span>
                  <span className="text-[10px] text-gray-400">
                    {new Date(s.createdAt).toLocaleString("en-IN")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

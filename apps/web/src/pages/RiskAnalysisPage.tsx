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
  const [savingLimits, setSavingLimits] = useState(false);
  const [recordingSnapshot, setRecordingSnapshot] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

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
    if (savingLimits) return;
    setNotice(null);
    setActionError(null);

    const nextMaxSingle = Number(maxSingle);
    const nextMinCash = Number(minCash);
    const nextMaxEquity = Number(maxEquity);
    if (
      !Number.isFinite(nextMaxSingle) ||
      !Number.isFinite(nextMinCash) ||
      !Number.isFinite(nextMaxEquity) ||
      nextMaxSingle < 0 ||
      nextMaxSingle > 100 ||
      nextMinCash < 0 ||
      nextMinCash > 100 ||
      nextMaxEquity < 0 ||
      nextMaxEquity > 100
    ) {
      setActionError("Risk limits must be valid percentages between 0 and 100.");
      return;
    }

    setSavingLimits(true);
    try {
      await updateRiskLimits({
        maxSingleHoldingPct: nextMaxSingle,
        minCashPct: nextMinCash,
        maxEquityPct: nextMaxEquity,
      });
      setNotice("Risk limits updated and logged to audit trail.");
      await load();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update risk limits.",
      );
    } finally {
      setSavingLimits(false);
    }
  };

  const handleSnapshot = async () => {
    if (recordingSnapshot) return;
    setNotice(null);
    setActionError(null);
    setRecordingSnapshot(true);
    try {
      await recordRiskSnapshot();
      setNotice("Point-in-time risk snapshot recorded.");
      await load();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to record risk snapshot.",
      );
    } finally {
      setRecordingSnapshot(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse" aria-busy="true">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl border border-[#00C9F5]/15 bg-[#0B1F52]/55"
            />
          ))}
        </div>
        <div className="h-72 rounded-2xl border border-[#00C9F5]/15 bg-[#071B49]/60" />
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-base font-bold" style={{ color: "var(--text-primary)" }}>
          Unable to load Risk Report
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
      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-4 py-3 text-xs text-emerald-200"
        >
          {notice}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/35 bg-rose-500/12 px-4 py-3 text-xs text-rose-200"
        >
          {actionError}
        </div>
      )}

      {report.breaches.length > 0 && (
        <div className="rounded-xl border border-[#F5B928]/35 bg-[#F5B928]/12 px-4 py-3 text-xs text-[#FFD86B] space-y-1">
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
          iconBg="rgba(0, 201, 245, 0.14)"
          iconColor="#00C9F5"
        />
        <StatCard
          label="Top 3 Concentration"
          value={`${report.metrics.top3Pct}%`}
          change={`HHI: ${report.metrics.hhiScore}`}
          icon="📊"
          iconBg="rgba(8, 123, 238, 0.16)"
          iconColor="#8DEEFF"
        />
        <StatCard
          label="Cash Allocation"
          value={`${report.metrics.cashPct}%`}
          change={`Equity/MF: ${report.metrics.equityExposurePct}%`}
          icon="💵"
          iconBg="rgba(16, 185, 129, 0.14)"
          iconColor="#34d399"
        />
        <StatCard
          label="Stale / Unavailable Feeds"
          value={`${report.dataSufficiency.staleOrUnavailableHoldingFeeds}`}
          change={`Verified obs: ${report.dataSufficiency.observationCount}`}
          icon="🛡️"
          iconBg="rgba(245, 185, 40, 0.14)"
          iconColor="#F5B928"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Stress Tests */}
        <div className="glass-card p-6 space-y-3 min-w-0">
          <div>
            <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
              Deterministic Stress Tests
            </h2>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {report.methodology}
            </p>
          </div>
          {report.stressTests.map((st) => (
            <div
              key={st.name}
              className="rounded-xl border p-3 text-xs"
              style={{
                background: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex justify-between gap-2 font-bold">
                <span style={{ color: "var(--text-primary)" }}>{st.name}</span>
                <span className="text-rose-400 tabular-nums whitespace-nowrap">
                  {formatInrExact(st.impactInr)} ({st.impactPct}%)
                </span>
              </div>
              <p className="text-[11px] mt-1" style={{ color: "var(--text-muted)" }}>
                {st.assumptions}
              </p>
            </div>
          ))}
        </div>

        {/* Liquidity & Unavailable Historical Metrics */}
        <div className="glass-card p-6 space-y-4 min-w-0">
          <div>
            <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
              Liquidity &amp; Data Sufficiency
            </h2>
            <div className="grid grid-cols-3 gap-2 mt-2 text-xs">
              <div
                className="rounded-xl border p-2.5"
                style={{
                  background: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                  Immediate Cash
                </p>
                <p className="font-bold tabular-nums mt-0.5" style={{ color: "var(--text-primary)" }}>
                  {report.metrics.liquidity.immediateCashPct}%
                </p>
              </div>
              <div
                className="rounded-xl border p-2.5"
                style={{
                  background: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                  Marketable
                </p>
                <p className="font-bold tabular-nums mt-0.5" style={{ color: "var(--text-primary)" }}>
                  {report.metrics.liquidity.nearTermMarketablePct}%
                </p>
              </div>
              <div
                className="rounded-xl border p-2.5"
                style={{
                  background: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                  Locked / PPF
                </p>
                <p className="font-bold tabular-nums mt-0.5" style={{ color: "var(--text-primary)" }}>
                  {report.metrics.liquidity.lockedOrIlliquidPct}%
                </p>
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
                className="flex justify-between items-center gap-2 rounded-xl border px-3 py-2"
                style={{
                  background: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span className="font-semibold" style={{ color: "var(--text-secondary)" }}>
                  {m.name}
                </span>
                {m.val !== null ? (
                  <span className="font-bold text-[#34d399] tabular-nums">{m.val}%</span>
                ) : (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border border-[#8FA6CF]/25 bg-[#071B49]/70 text-[#8FA6CF]">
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
        <div className="glass-card p-6 space-y-3 min-w-0">
          <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
            Configurable Risk Limits
          </h3>
          <form onSubmit={(e) => void handleSaveLimits(e)} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-[10px] mb-1" style={{ color: "var(--text-muted)" }}>
                Max Single (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                value={maxSingle}
                onChange={(e) => setMaxSingle(e.target.value)}
                disabled={savingLimits}
                className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5] tabular-nums disabled:opacity-60"
                style={{
                  background: "var(--bg-input)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
            <div>
              <label className="block text-[10px] mb-1" style={{ color: "var(--text-muted)" }}>
                Min Cash (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                value={minCash}
                onChange={(e) => setMinCash(e.target.value)}
                disabled={savingLimits}
                className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5] tabular-nums disabled:opacity-60"
                style={{
                  background: "var(--bg-input)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
            <div>
              <label className="block text-[10px] mb-1" style={{ color: "var(--text-muted)" }}>
                Max Equity (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                value={maxEquity}
                onChange={(e) => setMaxEquity(e.target.value)}
                disabled={savingLimits}
                className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5] tabular-nums disabled:opacity-60"
                style={{
                  background: "var(--bg-input)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
            <button
              type="submit"
              disabled={savingLimits}
              className="sm:col-span-3 btn-primary text-xs py-2 disabled:opacity-60"
            >
              {savingLimits ? "Saving Risk Limits..." : "Save Risk Limits"}
            </button>
          </form>
        </div>

        <div className="glass-card p-6 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
              Historical Risk Snapshots
            </h3>
            <button
              type="button"
              disabled={recordingSnapshot}
              onClick={() => void handleSnapshot()}
              className="btn-secondary text-[11px] px-3 py-1.5 disabled:opacity-60 flex-shrink-0"
            >
              {recordingSnapshot ? "Recording..." : "Record Snapshot"}
            </button>
          </div>
          {report.snapshots.length === 0 ? (
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              No risk snapshots recorded yet.
            </p>
          ) : (
            <div className="space-y-1.5 text-xs">
              {report.snapshots.slice(0, 5).map((s) => (
                <div
                  key={s.id}
                  className="flex justify-between gap-2 border-b pb-1.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <span className="tabular-nums" style={{ color: "var(--text-secondary)" }}>
                    HHI {s.hhiScore} · Max {s.largestHoldingPct}% · Breaches {s.breaches.length}
                  </span>
                  <span className="text-[10px] tabular-nums flex-shrink-0" style={{ color: "var(--text-muted)" }}>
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

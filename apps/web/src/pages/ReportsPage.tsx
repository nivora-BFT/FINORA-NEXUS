import { useCallback, useEffect, useState } from "react";
import {
  fetchReportStatement,
  formatInrExact,
  getCsvExportUrl,
} from "../lib/api";

export function ReportsPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [statement, setStatement] = useState<
    Awaited<ReturnType<typeof fetchReportStatement>> | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStatement(
        await fetchReportStatement({
          from: from || undefined,
          to: to || undefined,
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load statement");
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div
        className="h-72 rounded-2xl border border-[#00C9F5]/15 bg-[#071B49]/60 animate-pulse"
        aria-busy="true"
      />
    );
  }

  if (error || !statement) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-base font-bold" style={{ color: "var(--text-primary)" }}>
          Unable to load Reports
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

  const inputStyle = {
    background: "var(--bg-input)",
    borderColor: "var(--border-subtle)",
    color: "var(--text-primary)",
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="rounded-2xl border border-[#F5B928]/35 bg-[#F5B928]/10 px-5 py-3.5 text-xs text-[#FFD86B]">
        <strong>{statement.disclaimer}</strong>
      </div>

      {/* Filters & Export */}
      <div className="glass-card p-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <div>
            <label className="block text-[10px] mb-1" style={{ color: "var(--text-muted)" }}>
              From Date
            </label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5] tabular-nums"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-[10px] mb-1" style={{ color: "var(--text-muted)" }}>
              To Date
            </label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5] tabular-nums"
              style={inputStyle}
            />
          </div>
          <button type="button" onClick={() => void load()} className="btn-primary text-xs py-2">
            Apply Filter
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={getCsvExportUrl("holdings", from || undefined, to || undefined)}
            className="btn-secondary text-xs py-2"
          >
            Holdings CSV
          </a>
          <a
            href={getCsvExportUrl("transactions", from || undefined, to || undefined)}
            className="btn-secondary text-xs py-2"
          >
            Transactions CSV
          </a>
          <a
            href={getCsvExportUrl("activity", from || undefined, to || undefined)}
            className="btn-secondary text-xs py-2"
          >
            Audit CSV
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-primary text-xs py-2"
          >
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Reconciliation Summary */}
      <div className="glass-card p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
            Statement &amp; Reconciliation Summary
          </h2>
          <span
            className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
              statement.reconciliation.balanced
                ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                : "bg-rose-500/15 text-rose-300 border-rose-400/35"
            }`}
          >
            {statement.reconciliation.balanced ? "Reconciled ✓" : "Mismatch"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div
            className="rounded-xl border p-3.5"
            style={{
              background: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              Holdings Valuation
            </p>
            <p className="text-sm font-extrabold tabular-nums mt-0.5" style={{ color: "var(--text-primary)" }}>
              {formatInrExact(statement.reconciliation.holdingsValue)}
            </p>
          </div>
          <div
            className="rounded-xl border p-3.5"
            style={{
              background: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              Paper Cash Balance
            </p>
            <p className="text-sm font-extrabold tabular-nums mt-0.5 text-[#FFD86B]">
              {formatInrExact(statement.reconciliation.cashAvailable)}
            </p>
          </div>
          <div
            className="rounded-xl border p-3.5"
            style={{
              background: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              Total Reconciled Value
            </p>
            <p className="text-sm font-extrabold tabular-nums mt-0.5 text-[#8DEEFF]">
              {formatInrExact(statement.reconciliation.totalValue)}
            </p>
          </div>
        </div>
      </div>

      {/* Statement Transactions */}
      <div className="glass-card p-6">
        <h3 className="text-sm font-bold mb-3 tabular-nums" style={{ color: "var(--text-primary)" }}>
          Transactions in Period ({statement.transactions.length})
        </h3>
        {statement.transactions.length === 0 ? (
          <p className="text-xs py-4" style={{ color: "var(--text-muted)" }}>
            No transactions in selected range.
          </p>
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
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Symbol</th>
                  <th className="py-2 pr-3">Side</th>
                  <th className="py-2 pr-3">Qty</th>
                  <th className="py-2 pr-3">Price</th>
                  <th className="py-2">Net</th>
                </tr>
              </thead>
              <tbody>
                {statement.transactions.map((t) => (
                  <tr
                    key={t.id}
                    className="border-b last:border-0 transition-colors hover:bg-white/[0.02]"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <td
                      className="py-2.5 pr-3 text-[11px] tabular-nums whitespace-nowrap"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {t.executedAt.slice(0, 10)}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold" style={{ color: "var(--text-primary)" }}>
                      {t.symbol}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          t.side === "BUY"
                            ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                            : "bg-rose-500/15 text-rose-300 border-rose-400/35"
                        }`}
                      >
                        {t.side}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums">{t.quantity}</td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums whitespace-nowrap">
                      {formatInrExact(t.fillPrice)}
                    </td>
                    <td
                      className="py-2.5 font-bold tabular-nums whitespace-nowrap"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {formatInrExact(t.netAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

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
    return <div className="h-72 rounded-2xl bg-gray-200/70 animate-pulse" aria-busy="true" />;
  }

  if (error || !statement) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-base font-bold text-gray-900">Unable to load Reports</p>
        <p className="text-xs text-gray-500 mt-1 mb-4">{error}</p>
        <button onClick={() => void load()} className="btn-primary text-xs">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="rounded-2xl border border-amber-300 bg-amber-50/90 px-5 py-3 text-xs text-amber-900">
        <strong>{statement.disclaimer}</strong>
      </div>

      {/* Filters & Export */}
      <div className="glass-card p-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <div>
            <label className="block text-[10px] text-gray-500 mb-1">From Date</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-xl border border-gray-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-[10px] text-gray-500 mb-1">To Date</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-xl border border-gray-200 px-3 py-2"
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
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-gray-900">
            Statement & Reconciliation Summary
          </h2>
          <span
            className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
              statement.reconciliation.balanced
                ? "bg-emerald-50 text-finora-emerald"
                : "bg-red-50 text-red-600"
            }`}
          >
            {statement.reconciliation.balanced ? "Reconciled ✓" : "Mismatch"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="rounded-xl bg-gray-50 p-3">
            <p className="text-gray-500">Holdings Valuation</p>
            <p className="text-sm font-extrabold">
              {formatInrExact(statement.reconciliation.holdingsValue)}
            </p>
          </div>
          <div className="rounded-xl bg-gray-50 p-3">
            <p className="text-gray-500">Paper Cash Balance</p>
            <p className="text-sm font-extrabold">
              {formatInrExact(statement.reconciliation.cashAvailable)}
            </p>
          </div>
          <div className="rounded-xl bg-gray-50 p-3">
            <p className="text-gray-500">Total Reconciled Value</p>
            <p className="text-sm font-extrabold">
              {formatInrExact(statement.reconciliation.totalValue)}
            </p>
          </div>
        </div>
      </div>

      {/* Statement Transactions */}
      <div className="glass-card p-6">
        <h3 className="text-sm font-bold text-gray-900 mb-3">
          Transactions in Period ({statement.transactions.length})
        </h3>
        {statement.transactions.length === 0 ? (
          <p className="text-xs text-gray-500">No transactions in selected range.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gray-200 text-left text-[10px] uppercase text-gray-500">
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
                  <tr key={t.id} className="border-b border-gray-100 last:border-0">
                    <td className="py-2 pr-3 text-[11px] text-gray-500">
                      {t.executedAt.slice(0, 10)}
                    </td>
                    <td className="py-2 pr-3 font-semibold">{t.symbol}</td>
                    <td className="py-2 pr-3">{t.side}</td>
                    <td className="py-2 pr-3 font-mono">{t.quantity}</td>
                    <td className="py-2 pr-3 font-mono">{formatInrExact(t.fillPrice)}</td>
                    <td className="py-2 font-bold">{formatInrExact(t.netAmount)}</td>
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

import { useCallback, useEffect, useMemo, useState } from "react";
import type { PaperTransaction } from "@finora/shared";
import { fetchTransactions, formatInrExact } from "../lib/api";

export function TransactionsPage() {
  const [transactions, setTransactions] = useState<PaperTransaction[]>([]);
  const [search, setSearch] = useState("");
  const [sideFilter, setSideFilter] = useState<"ALL" | "BUY" | "SELL">("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setTransactions(await fetchTransactions());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load transactions");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (sideFilter !== "ALL" && tx.side !== sideFilter) return false;
      if (!q) return true;
      return (
        tx.symbol.toLowerCase().includes(q) ||
        tx.instrumentName.toLowerCase().includes(q)
      );
    });
  }, [transactions, search, sideFilter]);

  if (loading) {
    return (
      <div
        className="h-64 rounded-2xl border border-[#00C9F5]/15 bg-[#071B49]/60 animate-pulse"
        aria-busy="true"
      />
    );
  }

  if (error) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-base font-bold" style={{ color: "var(--text-primary)" }}>
          Unable to load Transactions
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
    <div className="glass-card p-6 space-y-4 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
            Immutable Paper Transaction Ledger
          </h2>
          <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
            Simulated fills persisted in PostgreSQL (`paper_transactions`)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl p-0.5 border" style={{ background: "var(--bg-surface-subtle)", borderColor: "var(--border-subtle)" }}>
            {(["ALL", "BUY", "SELL"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSideFilter(s)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-colors ${
                  sideFilter === s
                    ? "bg-[#087BEE] text-white shadow-sm"
                    : "hover:text-[#00C9F5]"
                }`}
                style={sideFilter === s ? undefined : { color: "var(--text-muted)" }}
              >
                {s}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter symbol..."
            className="rounded-xl border px-3 py-1.5 text-xs w-40 sm:w-48 outline-none focus:border-[#00C9F5]"
            style={{
              background: "var(--bg-input)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
          <span
            className="text-[11px] font-semibold px-2.5 py-1 rounded-full border tabular-nums"
            style={{
              background: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            {filtered.length} records
          </span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="text-xs py-8 text-center" style={{ color: "var(--text-muted)" }}>
          {transactions.length === 0
            ? "No paper transactions recorded yet."
            : "No transactions match the current filter."}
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
                <th className="py-2 pr-3">Executed</th>
                <th className="py-2 pr-3">Instrument</th>
                <th className="py-2 pr-3">Side</th>
                <th className="py-2 pr-3">Qty</th>
                <th className="py-2 pr-3">Fill Price</th>
                <th className="py-2 pr-3">Fees</th>
                <th className="py-2">Net Amount</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((tx) => (
                <tr
                  key={tx.id}
                  className="border-b last:border-0 transition-colors hover:bg-white/[0.02]"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <td
                    className="py-3 pr-3 text-[11px] tabular-nums whitespace-nowrap"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {new Date(tx.executedAt).toLocaleString("en-IN")}
                  </td>
                  <td className="py-3 pr-3">
                    <p className="font-semibold" style={{ color: "var(--text-primary)" }}>
                      {tx.instrumentName}
                    </p>
                    <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                      {tx.symbol}
                    </p>
                  </td>
                  <td className="py-3 pr-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        tx.side === "BUY"
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                          : "bg-rose-500/15 text-rose-300 border-rose-400/35"
                      }`}
                    >
                      {tx.side}
                    </span>
                  </td>
                  <td className="py-3 pr-3 font-mono tabular-nums">{tx.quantity}</td>
                  <td className="py-3 pr-3 font-mono tabular-nums whitespace-nowrap">
                    {formatInrExact(tx.fillPrice)}
                  </td>
                  <td className="py-3 pr-3 font-mono tabular-nums whitespace-nowrap">
                    {formatInrExact(tx.fees)}
                  </td>
                  <td
                    className={`py-3 font-bold tabular-nums whitespace-nowrap ${
                      tx.side === "BUY" ? "text-[#8DEEFF]" : "text-emerald-300"
                    }`}
                  >
                    {formatInrExact(tx.netAmount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

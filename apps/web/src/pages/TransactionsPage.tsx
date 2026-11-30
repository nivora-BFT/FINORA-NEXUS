import { useCallback, useEffect, useState } from "react";
import type { PaperTransaction } from "@finora/shared";
import { fetchTransactions, formatInrExact } from "../lib/api";

export function TransactionsPage() {
  const [transactions, setTransactions] = useState<PaperTransaction[]>([]);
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

  if (loading) {
    return <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" aria-busy="true" />;
  }

  if (error) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-base font-bold text-gray-900">Unable to load Transactions</p>
        <p className="text-xs text-gray-500 mt-1 mb-4">{error}</p>
        <button onClick={() => void load()} className="btn-primary text-xs">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="glass-card p-6 animate-fade-in">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-sm font-bold text-gray-900">
            Immutable Paper Transaction Ledger
          </h2>
          <p className="text-[11px] text-gray-500">
            Simulated fills persisted in PostgreSQL (`paper_transactions`)
          </p>
        </div>
        <span className="text-[11px] text-gray-500">{transactions.length} records</span>
      </div>

      {transactions.length === 0 ? (
        <p className="text-xs text-gray-500 py-8 text-center">
          No paper transactions recorded yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-gray-200 text-left text-[10px] uppercase text-gray-500">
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
              {transactions.map((tx) => (
                <tr key={tx.id} className="border-b border-gray-100 last:border-0">
                  <td className="py-3 pr-3 text-[11px] text-gray-500">
                    {new Date(tx.executedAt).toLocaleString("en-IN")}
                  </td>
                  <td className="py-3 pr-3">
                    <p className="font-semibold text-gray-900">{tx.instrumentName}</p>
                    <p className="text-[10px] text-gray-500">{tx.symbol}</p>
                  </td>
                  <td className="py-3 pr-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        tx.side === "BUY"
                          ? "bg-emerald-50 text-finora-emerald"
                          : "bg-red-50 text-red-600"
                      }`}
                    >
                      {tx.side}
                    </span>
                  </td>
                  <td className="py-3 pr-3 font-mono">{tx.quantity}</td>
                  <td className="py-3 pr-3 font-mono">{formatInrExact(tx.fillPrice)}</td>
                  <td className="py-3 pr-3 font-mono">{formatInrExact(tx.fees)}</td>
                  <td className="py-3 font-bold text-gray-900">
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

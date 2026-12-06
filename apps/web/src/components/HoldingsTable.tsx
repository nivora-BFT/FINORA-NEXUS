import { Link } from "react-router-dom";
import type { Holding } from "@finora/shared";
import { formatInrCompact } from "../lib/api";

const ASSET_LABELS: Record<string, string> = {
  mutual_fund: "MF",
  ppf: "PPF",
  bonds: "BOND",
  equity: "EQ",
  gold: "GOLD",
  cash: "CASH",
};

export function HoldingsTable({ holdings }: { holdings: Holding[] }) {
  return (
    <div className="glass-card p-6 animate-fade-in">
      <div className="flex items-center justify-between gap-2 mb-5">
        <div>
          <h3 className="text-sm font-bold">Portfolio Holdings</h3>
          <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
            Paper positions · Reference prices (not live)
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span
            className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full border"
            style={{
              background: "rgba(8, 123, 238, 0.14)",
              borderColor: "rgba(0, 201, 245, 0.3)",
              color: "#00C9F5",
            }}
          >
            {holdings.length} positions
          </span>
          <Link
            to="/portfolio"
            className="text-xs font-semibold text-[#00C9F5] hover:underline"
          >
            Full View →
          </Link>
        </div>
      </div>

      {holdings.length === 0 ? (
        <p className="text-xs py-8 text-center" style={{ color: "var(--text-muted)" }}>
          No holdings in this paper portfolio yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr
                className="border-b text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)", borderColor: "var(--border-subtle)" }}
              >
                <th className="pb-2.5 pr-3">Asset</th>
                <th className="pb-2.5 px-2 text-right">Qty</th>
                <th className="pb-2.5 px-2 text-right hidden sm:table-cell">Avg Cost</th>
                <th className="pb-2.5 px-2 text-right">Value</th>
                <th className="pb-2.5 pl-2 text-right">Gain / Loss</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
              {holdings.map((holding) => {
                const isUnavailable =
                  holding.currentValue === null ||
                  holding.unrealizedPnl === null ||
                  holding.unrealizedPnlPct === null;
                const pnlPos = !isUnavailable && holding.unrealizedPnl! > 0;
                const pnlNeg = !isUnavailable && holding.unrealizedPnl! < 0;
                const sign = pnlPos ? "+" : "";
                return (
                  <tr key={holding.id} className="text-xs">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="text-[9px] font-bold px-1.5 py-0.5 rounded-md border flex-shrink-0"
                          style={{
                            background: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                            color: "#8DEEFF",
                          }}
                        >
                          {ASSET_LABELS[holding.assetClass] ?? "AST"}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{holding.name}</p>
                          <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                            {holding.ticker} · {holding.isIllustrative ? "Illustrative" : "Paper"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-[11px]">
                      {holding.quantity.toLocaleString("en-IN")}
                    </td>
                    <td
                      className="py-3 px-2 text-right font-mono text-[11px] hidden sm:table-cell"
                      style={{ color: "var(--text-muted)" }}
                    >
                      ₹{holding.avgCostPrice.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-2 text-right font-bold">
                      {holding.currentValue !== null ? (
                        formatInrCompact(holding.currentValue)
                      ) : (
                        <span className="text-[11px] text-amber-300">
                          {holding.valuationStatus === "RESTRICTED" ? "Restricted" : "Unavailable"}
                        </span>
                      )}
                    </td>
                    <td
                      className={`py-3 pl-2 text-right font-semibold ${
                        pnlPos
                          ? "text-emerald-400"
                          : pnlNeg
                            ? "text-rose-400"
                            : ""
                      }`}
                    >
                      {isUnavailable ? (
                        <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                          Unavailable
                        </span>
                      ) : (
                        <>
                          <div>
                            {sign}
                            {holding.unrealizedPnlPct!.toFixed(2)}%
                          </div>
                          <div className="text-[10px] opacity-80">
                            {sign}
                            {formatInrCompact(holding.unrealizedPnl!)}
                          </div>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

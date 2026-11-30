import type { Holding } from "@finora/shared";
import { formatInrCompact } from "../lib/api";

const ASSET_ICONS: Record<string, string> = {
  mutual_fund: "📈",
  ppf: "🏛️",
  bonds: "📊",
  equity: "🏦",
  gold: "🪙",
  cash: "💵",
};

export function HoldingsTable({ holdings }: { holdings: Holding[] }) {
  return (
    <div className="glass-card p-6 animate-fade-in">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-sm font-bold text-gray-900">Portfolio Holdings</h3>
          <p className="text-[11px] text-gray-500 mt-0.5">
            Paper positions · Reference prices (not live)
          </p>
        </div>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-finora-blue border border-blue-200">
          {holdings.length} positions
        </span>
      </div>

      {holdings.length === 0 ? (
        <p className="text-xs text-gray-500 py-8 text-center">
          No holdings in this paper portfolio yet.
        </p>
      ) : (
        <div className="space-y-3">
          {holdings.map((holding) => {
            const changeType =
              holding.unrealizedPnl > 0
                ? "positive"
                : holding.unrealizedPnl < 0
                  ? "negative"
                  : "neutral";
            const sign = holding.unrealizedPnl > 0 ? "+" : "";
            return (
              <div
                key={holding.id}
                className="flex items-center justify-between py-2.5 border-b border-gray-100 last:border-0"
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg">
                    {ASSET_ICONS[holding.assetClass] || "💼"}
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-gray-900">
                      {holding.name}
                    </p>
                    <p className="text-[10px] text-gray-500">
                      {holding.ticker} · {holding.quantity.toLocaleString("en-IN")} units ·{" "}
                      {holding.isIllustrative ? "Illustrative" : "Paper"}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold text-gray-900">
                    {formatInrCompact(holding.currentValue)}
                  </p>
                  <p
                    className={`text-[10px] font-semibold ${
                      changeType === "positive"
                        ? "text-finora-emerald"
                        : changeType === "negative"
                          ? "text-red-500"
                          : "text-gray-500"
                    }`}
                  >
                    {sign}
                    {holding.unrealizedPnlPct.toFixed(2)}%
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

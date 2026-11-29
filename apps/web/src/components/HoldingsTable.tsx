const HOLDINGS = [
  {
    name: "Nifty 50 Index Fund",
    ticker: "NIFTY50",
    type: "Mutual Fund",
    value: "₹7.68L",
    change: "+13.78%",
    changeType: "positive" as const,
    icon: "📈",
  },
  {
    name: "PPF Account",
    ticker: "PPF",
    type: "PPF",
    value: "₹9.42L",
    change: "+10.82%",
    changeType: "positive" as const,
    icon: "🏛️",
  },
  {
    name: "Corporate Bond Fund",
    ticker: "CORPBOND",
    type: "Bonds",
    value: "₹5.00L",
    change: "0.00%",
    changeType: "neutral" as "positive" | "negative" | "neutral",
    icon: "📊",
  },
  {
    name: "HDFC Bank",
    ticker: "HDFCBANK",
    type: "Equity",
    value: "₹3.30L",
    change: "+11.49%",
    changeType: "positive" as const,
    icon: "🏦",
  },
  {
    name: "Sovereign Gold Bond 2029",
    ticker: "SGB2029",
    type: "Gold",
    value: "₹3.08L",
    change: "+18.27%",
    changeType: "positive" as const,
    icon: "🪙",
  },
];

export function HoldingsTable() {
  return (
    <div className="glass-card p-6 animate-fade-in">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-sm font-bold text-gray-900">Top Holdings</h3>
          <p className="text-[11px] text-gray-500 mt-0.5">
            Illustrative positions
          </p>
        </div>
        <button className="text-[11px] text-finora-blue font-semibold hover:underline">
          View All →
        </button>
      </div>

      <div className="space-y-3">
        {HOLDINGS.map((holding) => (
          <div
            key={holding.ticker}
            className="flex items-center justify-between py-2.5 border-b border-gray-100 last:border-0"
          >
            <div className="flex items-center gap-3">
              <span className="text-lg">{holding.icon}</span>
              <div>
                <p className="text-xs font-semibold text-gray-900">
                  {holding.name}
                </p>
                <p className="text-[10px] text-gray-500">
                  {holding.ticker} · {holding.type}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs font-bold text-gray-900">{holding.value}</p>
              <p
                className={`text-[10px] font-semibold ${
                  holding.changeType === "positive"
                    ? "text-finora-emerald"
                    : holding.changeType === "negative"
                      ? "text-red-500"
                      : "text-gray-500"
                }`}
              >
                {holding.change}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

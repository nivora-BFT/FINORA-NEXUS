import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

const ALLOCATION_DATA = [
  { name: "PPF", value: 33.08, color: "#8b5cf6", amount: "₹9.42L" },
  { name: "Mutual Funds", value: 26.97, color: "#10b981", amount: "₹7.68L" },
  { name: "Bonds", value: 17.56, color: "#3b82f6", amount: "₹5.00L" },
  { name: "Equities", value: 11.59, color: "#06b6d4", amount: "₹3.30L" },
  { name: "Gold", value: 10.80, color: "#f59e0b", amount: "₹3.08L" },
];

export function AssetAllocation() {
  return (
    <div className="glass-card p-6 animate-fade-in">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-sm font-bold text-gray-900">Asset Allocation</h3>
          <p className="text-[11px] text-gray-500 mt-0.5">Illustrative distribution</p>
        </div>
        <button className="text-[11px] text-finora-blue font-semibold hover:underline">
          Rebalance
        </button>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6">
        {/* Pie chart */}
        <div className="w-40 h-40 flex-shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={ALLOCATION_DATA}
                cx="50%"
                cy="50%"
                innerRadius={45}
                outerRadius={70}
                paddingAngle={3}
                dataKey="value"
                stroke="none"
              >
                {ALLOCATION_DATA.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value: number) => [`${value.toFixed(1)}%`, "Weight"]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                  fontSize: "12px",
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Legend */}
        <div className="flex-1 space-y-2.5 w-full">
          {ALLOCATION_DATA.map((item) => (
            <div key={item.name} className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span className="text-xs font-medium text-gray-700">
                  {item.name}
                </span>
              </div>
              <div className="text-right">
                <span className="text-xs font-bold text-gray-900">
                  {item.value.toFixed(1)}%
                </span>
                <span className="text-[10px] text-gray-500 ml-2">
                  {item.amount}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

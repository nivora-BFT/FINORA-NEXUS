import type { AllocationSlice } from "@finora/shared";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { formatInrCompact } from "../lib/api";

export function AssetAllocation({
  allocation,
  isIllustrative,
}: {
  allocation: AllocationSlice[];
  isIllustrative: boolean;
}) {
  return (
    <div className="glass-card p-6 animate-fade-in">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-sm font-bold text-gray-900">Asset Allocation</h3>
          <p className="text-[11px] text-gray-500 mt-0.5">
            {isIllustrative ? "Illustrative / Paper distribution" : "Portfolio distribution"}
          </p>
        </div>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
          {isIllustrative ? "Illustrative" : "Paper"}
        </span>
      </div>

      {allocation.length === 0 ? (
        <p className="text-xs text-gray-500 py-8 text-center">
          No holdings or cash allocated yet.
        </p>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="w-40 h-40 flex-shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={allocation}
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={70}
                  paddingAngle={3}
                  dataKey="percentage"
                  nameKey="label"
                  stroke="none"
                >
                  {allocation.map((entry) => (
                    <Cell key={entry.assetClass} fill={entry.color} />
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

          <div className="flex-1 space-y-2.5 w-full">
            {allocation.map((item) => (
              <div key={item.assetClass} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-xs font-medium text-gray-700">
                    {item.label}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold text-gray-900">
                    {item.percentage.toFixed(1)}%
                  </span>
                  <span className="text-[10px] text-gray-500 ml-2">
                    {formatInrCompact(item.value)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

import type { AllocationSlice } from "@finora/shared";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { useTheme } from "../context/ThemeContext";
import { formatInrCompact } from "../lib/api";

export function AssetAllocation({
  allocation,
  isIllustrative,
}: {
  allocation: AllocationSlice[];
  isIllustrative: boolean;
}) {
  const { isDark } = useTheme();
  const topSlice = [...allocation].sort((a, b) => b.percentage - a.percentage)[0];

  return (
    <div className="glass-card p-6 h-full flex flex-col justify-between animate-fade-in">
      <div className="flex items-center justify-between gap-2 mb-5">
        <div className="min-w-0">
          <h3 className="text-sm font-bold tracking-tight">Asset Allocation</h3>
          <p className="text-[11px] mt-0.5 truncate" style={{ color: "var(--text-muted)" }}>
            {isIllustrative ? "Illustrative / Paper distribution" : "Portfolio distribution"}
          </p>
        </div>
        <span
          className="text-[10px] font-semibold px-2.5 py-1 rounded-full border flex-shrink-0"
          style={{
            background: "rgba(245, 185, 40, 0.12)",
            borderColor: "rgba(245, 185, 40, 0.32)",
            color: "#F5B928",
          }}
        >
          {isIllustrative ? "Illustrative" : "Paper"}
        </span>
      </div>

      {allocation.length === 0 ? (
        <p className="text-xs py-8 text-center" style={{ color: "var(--text-muted)" }}>
          No holdings or cash allocated yet.
        </p>
      ) : (
        <div className="flex flex-col sm:flex-row xl:flex-col 2xl:flex-row items-center gap-5 my-auto">
          <div className="w-44 h-44 flex-shrink-0 relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={allocation}
                  cx="50%"
                  cy="50%"
                  innerRadius={54}
                  outerRadius={78}
                  paddingAngle={3.5}
                  cornerRadius={4}
                  dataKey="percentage"
                  nameKey="label"
                  stroke="none"
                >
                  {allocation.map((entry) => (
                    <Cell key={entry.assetClass} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(
                    value: number,
                    _name: string,
                    item: { payload?: AllocationSlice },
                  ) => [
                    `${value.toFixed(1)}% · ${formatInrCompact(item.payload?.value ?? 0)}`,
                    item.payload?.label ?? "Allocation",
                  ]}
                  contentStyle={{
                    backgroundColor: isDark ? "rgba(6, 17, 47, 0.96)" : "#FFFFFF",
                    borderColor: isDark ? "rgba(0, 201, 245, 0.38)" : "rgba(7, 87, 200, 0.22)",
                    borderRadius: "12px",
                    color: isDark ? "#FFFFFF" : "#071B49",
                    fontSize: "12px",
                    boxShadow: "0 12px 28px rgba(3, 10, 28, 0.45)",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            {topSlice && (
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-lg font-extrabold tabular-nums">
                  {topSlice.percentage.toFixed(0)}%
                </span>
                <span className="text-[10px] truncate max-w-[82px]" style={{ color: "var(--text-muted)" }}>
                  {topSlice.label}
                </span>
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-2.5 w-full">
            {allocation.map((item) => (
              <div
                key={item.assetClass}
                className="flex items-center justify-between gap-2 min-w-0 rounded-lg px-2 py-1 transition-colors hover:bg-white/[0.03]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-2.5 h-2.5 rounded-full flex-shrink-0 ring-2 ring-white/10"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-xs font-medium truncate">
                    {item.label}
                  </span>
                </div>
                <div className="text-right flex-shrink-0 whitespace-nowrap tabular-nums">
                  <span className="text-xs font-bold">
                    {item.percentage.toFixed(1)}%
                  </span>
                  <span
                    className="text-[11px] ml-2"
                    style={{ color: "var(--text-muted)" }}
                  >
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

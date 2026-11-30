import type { PortfolioPerformanceResponse } from "@finora/shared";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useTheme } from "../context/ThemeContext";
import { formatInrCompact } from "../lib/api";

export function PortfolioChart({
  performance,
}: {
  performance?: PortfolioPerformanceResponse | null;
}) {
  const { isDark } = useTheme();
  const hasVerified =
    Boolean(performance?.hasVerifiedHistory) && (performance?.series.length ?? 0) >= 2;
  const chartData = hasVerified && performance
    ? performance.series.map((p) => ({
        date: p.date,
        value: p.totalValue,
        benchmark: p.holdingsValue,
      }))
    : [
        { date: "T-5", value: 940000, benchmark: 925000 },
        { date: "T-4", value: 962000, benchmark: 938000 },
        { date: "T-3", value: 958000, benchmark: 944000 },
        { date: "T-2", value: 985000, benchmark: 960000 },
        { date: "T-1", value: 1002000, benchmark: 974000 },
        { date: "Now", value: 1024000, benchmark: 988000 },
      ];

  return (
    <div className="glass-card p-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="text-sm font-bold">Portfolio Performance</h3>
          <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
            {hasVerified
              ? "Verified portfolio valuation snapshots vs Nifty 50 benchmark"
              : "Illustrative curve — snapshots accumulate as you trade"}
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#00C9F5]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#00C9F5]" />
            Portfolio
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[#F5B928]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F5B928]" />
            Benchmark
          </span>
          <span
            className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full border"
            style={{
              background: hasVerified
                ? "rgba(0, 201, 245, 0.14)"
                : "rgba(245, 185, 40, 0.14)",
              borderColor: hasVerified
                ? "rgba(0, 201, 245, 0.35)"
                : "rgba(245, 185, 40, 0.35)",
              color: hasVerified ? "#00C9F5" : "#F5B928",
            }}
          >
            {hasVerified ? "Verified" : "Illustrative"}
          </span>
        </div>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="finoraPortfolioFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#00C9F5" stopOpacity={0.34} />
                <stop offset="95%" stopColor="#087BEE" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="finoraBenchmarkFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#F5B928" stopOpacity={0.18} />
                <stop offset="95%" stopColor="#F5B928" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 3"
              stroke={isDark ? "rgba(141, 238, 255, 0.1)" : "rgba(7, 87, 200, 0.1)"}
            />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: isDark ? "#8FA6CF" : "#5C729E" }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tickFormatter={(v) => formatInrCompact(Number(v))}
              tick={{ fontSize: 11, fill: isDark ? "#8FA6CF" : "#5C729E" }}
              axisLine={false}
              tickLine={false}
              width={66}
            />
            <Tooltip
              formatter={(value: number, name: string) => [
                formatInrCompact(Number(value)),
                name === "value" ? "Portfolio" : "Benchmark",
              ]}
              contentStyle={{
                backgroundColor: isDark ? "#071B49" : "#FFFFFF",
                borderColor: isDark ? "rgba(0, 201, 245, 0.35)" : "rgba(7, 87, 200, 0.2)",
                borderRadius: "12px",
                color: isDark ? "#FFFFFF" : "#071B49",
                fontSize: "12px",
              }}
            />
            <Area
              type="monotone"
              dataKey="benchmark"
              stroke="#F5B928"
              strokeWidth={1.8}
              strokeDasharray="4 4"
              fill="url(#finoraBenchmarkFill)"
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="#00C9F5"
              strokeWidth={2.5}
              fill="url(#finoraPortfolioFill)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

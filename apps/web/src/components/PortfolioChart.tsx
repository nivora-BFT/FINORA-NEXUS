import { useState } from "react";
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

const TIMEFRAMES = ["1M", "3M", "6M", "1Y", "ALL"] as const;
type Timeframe = (typeof TIMEFRAMES)[number];

export function PortfolioChart({
  performance,
}: {
  performance?: PortfolioPerformanceResponse | null;
}) {
  const { isDark } = useTheme();
  const [timeframe, setTimeframe] = useState<Timeframe>("6M");

  const hasVerified =
    Boolean(performance?.hasVerifiedHistory) &&
    (performance?.series.length ?? 0) >= 2;

  const fullVerified = hasVerified && performance
    ? performance.series.map((p) => ({
        date: p.date,
        value: p.totalValue,
        benchmark: p.holdingsValue,
      }))
    : [];

  const sliceCount =
    timeframe === "1M"
      ? 30
      : timeframe === "3M"
        ? 90
        : timeframe === "6M"
          ? 180
          : timeframe === "1Y"
            ? 365
            : fullVerified.length;

  const chartData = hasVerified
    ? fullVerified.slice(-Math.max(2, sliceCount))
    : [
        { date: "T-5", value: 940000, benchmark: 925000 },
        { date: "T-4", value: 962000, benchmark: 938000 },
        { date: "T-3", value: 958000, benchmark: 944000 },
        { date: "T-2", value: 985000, benchmark: 960000 },
        { date: "T-1", value: 1002000, benchmark: 974000 },
        { date: "Now", value: 1024000, benchmark: 988000 },
      ];

  const firstVal = chartData[0]?.value ?? 0;
  const lastVal = chartData[chartData.length - 1]?.value ?? 0;
  const periodDelta = lastVal - firstVal;
  const periodDeltaPct = firstVal > 0 ? (periodDelta / firstVal) * 100 : 0;
  const deltaPositive = periodDelta >= 0;

  return (
    <div className="glass-card p-6 h-full flex flex-col justify-between animate-fade-in">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold tracking-tight">Portfolio Performance</h3>
            {chartData.length >= 2 && (
              <span
                className={`text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-full border ${
                  deltaPositive
                    ? "bg-[#00C9F5]/10 border-[#00C9F5]/30 text-[#8DEEFF]"
                    : "bg-rose-500/10 border-rose-400/30 text-rose-300"
                }`}
              >
                {deltaPositive ? "▲" : "▼"} {formatInrCompact(Math.abs(periodDelta))} (
                {deltaPositive ? "+" : ""}
                {periodDeltaPct.toFixed(1)}%)
              </span>
            )}
          </div>
          <p className="text-[11px] mt-1" style={{ color: "var(--text-muted)" }}>
            {hasVerified
              ? "Verified portfolio valuation snapshots vs holdings cost basis"
              : "Illustrative curve — verified snapshots accumulate as you trade"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div
            className="inline-flex rounded-xl p-0.5 border"
            style={{
              background: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all ${
                  timeframe === tf
                    ? "bg-[#087BEE] text-white shadow-sm"
                    : "hover:text-[#00C9F5]"
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
          <span
            className="text-[10px] font-semibold px-2.5 py-1 rounded-full border"
            style={{
              background: hasVerified
                ? "rgba(0, 201, 245, 0.12)"
                : "rgba(245, 185, 40, 0.12)",
              borderColor: hasVerified
                ? "rgba(0, 201, 245, 0.32)"
                : "rgba(245, 185, 40, 0.32)",
              color: hasVerified ? "#00C9F5" : "#F5B928",
            }}
          >
            {hasVerified ? "Verified" : "Illustrative"}
          </span>
        </div>
      </div>

      <div className="h-64 sm:h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="finoraPortfolioFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#00C9F5" stopOpacity={0.34} />
                <stop offset="55%" stopColor="#087BEE" stopOpacity={0.12} />
                <stop offset="95%" stopColor="#087BEE" stopOpacity={0.01} />
              </linearGradient>
              <linearGradient id="finoraBenchmarkFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#F5B928" stopOpacity={0.14} />
                <stop offset="95%" stopColor="#F5B928" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke={isDark ? "rgba(141, 238, 255, 0.09)" : "rgba(7, 87, 200, 0.1)"}
            />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: isDark ? "#8FA6CF" : "#5C729E" }}
              axisLine={false}
              tickLine={false}
              dy={6}
            />
            <YAxis
              tickFormatter={(v) => formatInrCompact(Number(v))}
              tick={{ fontSize: 11, fill: isDark ? "#8FA6CF" : "#5C729E" }}
              axisLine={false}
              tickLine={false}
              width={68}
            />
            <Tooltip
              formatter={(value: number, name: string) => [
                formatInrCompact(Number(value)),
                name === "value" ? "Portfolio Value" : "Holdings Basis",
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
            <Area
              type="monotone"
              dataKey="benchmark"
              stroke="#F5B928"
              strokeWidth={1.6}
              strokeDasharray="4 4"
              fill="url(#finoraBenchmarkFill)"
              activeDot={{ r: 4, stroke: "#FFD86B", strokeWidth: 1.5, fill: "#F5B928" }}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="#00C9F5"
              strokeWidth={2.5}
              fill="url(#finoraPortfolioFill)"
              activeDot={{ r: 5, stroke: "#8DEEFF", strokeWidth: 2, fill: "#00C9F5" }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

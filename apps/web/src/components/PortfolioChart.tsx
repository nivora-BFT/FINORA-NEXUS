import type { PortfolioPerformanceResponse } from "@finora/shared";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { formatInrCompact } from "../lib/api";

const ILLUSTRATIVE_CURVE = [
  { label: "Jun", portfolio: 24.2, benchmark: 22.0 },
  { label: "Jul", portfolio: 25.1, benchmark: 22.8 },
  { label: "Aug", portfolio: 24.8, benchmark: 23.1 },
  { label: "Sep", portfolio: 26.5, benchmark: 23.9 },
  { label: "Oct", portfolio: 27.2, benchmark: 24.3 },
  { label: "Nov", portfolio: 28.5, benchmark: 25.0 },
];

export function PortfolioChart({
  performance,
}: {
  performance?: PortfolioPerformanceResponse | null;
}) {
  const hasVerified = Boolean(
    performance?.hasVerifiedHistory && performance.series.length >= 2,
  );

  if (hasVerified && performance) {
    return (
      <div className="glass-card p-6 animate-fade-in">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-sm font-bold text-gray-900">
              Verified Portfolio Performance
            </h3>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Reconstructed from persisted transactions & verified market prices
            </p>
          </div>
          <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-finora-emerald border border-emerald-200">
            Verified History
          </span>
        </div>

        <div className="h-[200px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={performance.series}>
              <defs>
                <linearGradient id="verifiedGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="date"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 10, fill: "#94a3b8" }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 10, fill: "#94a3b8" }}
                tickFormatter={(v: number) => formatInrCompact(v)}
              />
              <Tooltip
                formatter={(value: number) => [formatInrCompact(value), "Total Value"]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                  fontSize: "12px",
                }}
              />
              <Area
                type="monotone"
                dataKey="totalValue"
                stroke="#10b981"
                strokeWidth={2.5}
                fill="url(#verifiedGradient)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="flex flex-wrap gap-4 mt-3 text-[11px] text-gray-600">
          {performance.metrics.timeWeightedReturnPct !== null && (
            <span>
              TWR: <strong>{performance.metrics.timeWeightedReturnPct}%</strong>
            </span>
          )}
          {performance.metrics.moneyWeightedXirrPct !== null && (
            <span>
              XIRR: <strong>{performance.metrics.moneyWeightedXirrPct}%</strong>
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="glass-card p-6 animate-fade-in">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-sm font-bold text-gray-900">
            Portfolio Performance
          </h3>
          <p className="text-[11px] text-amber-700 mt-0.5">
            Illustrative sample curve — {performance?.reasonIfUnavailable || "no verified historical market series yet."}
          </p>
        </div>
        <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
          Illustrative
        </span>
      </div>

      <div className="h-[200px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={ILLUSTRATIVE_CURVE}>
            <defs>
              <linearGradient id="portfolioGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.2} />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="benchmarkGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity={0.1} />
                <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: "#94a3b8" }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: "#94a3b8" }}
              tickFormatter={(v) => `₹${v}L`}
            />
            <Tooltip
              contentStyle={{
                borderRadius: "12px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                fontSize: "12px",
              }}
              formatter={(value: number) => [`₹${value}L (Illustrative)`, ""]}
            />
            <Area
              type="monotone"
              dataKey="portfolio"
              name="Illustrative Portfolio"
              stroke="#3b82f6"
              strokeWidth={2.5}
              fill="url(#portfolioGradient)"
            />
            <Area
              type="monotone"
              dataKey="benchmark"
              name="Illustrative Benchmark"
              stroke="#10b981"
              strokeWidth={2}
              fill="url(#benchmarkGradient)"
              strokeDasharray="5 5"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="flex gap-5 mt-3">
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-finora-blue" />
          <span className="text-[11px] text-gray-500">Illustrative Portfolio</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-finora-emerald" />
          <span className="text-[11px] text-gray-500">Illustrative Benchmark</span>
        </div>
      </div>
    </div>
  );
}

interface StatCardProps {
  label: string;
  value: string;
  change?: string;
  changeType?: "positive" | "negative" | "neutral";
  icon: string;
  iconBg: string;
  iconColor: string;
  sparkline?: number[];
}

export function StatCard({
  label,
  value,
  change,
  changeType = "neutral",
  icon,
  iconBg,
  iconColor,
  sparkline,
}: StatCardProps) {
  const changeColors = {
    positive: "text-[#00C9F5]",
    negative: "text-rose-400",
    neutral: "text-[#8FA6CF]",
  };

  const strokeColor =
    changeType === "negative"
      ? "#fb7185"
      : changeType === "positive"
        ? "#00C9F5"
        : "#F5B928";

  const points =
    sparkline && sparkline.length >= 2
      ? sparkline
          .map((v, idx) => {
            const min = Math.min(...sparkline);
            const max = Math.max(...sparkline);
            const x = (idx / (sparkline.length - 1)) * 68;
            const y = max === min ? 12 : 22 - ((v - min) / (max - min)) * 18;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(" ")
      : null;

  return (
    <div className="glass-card p-5 animate-fade-in group overflow-hidden">
      <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#00C9F5]/65 to-transparent opacity-60 group-hover:opacity-100 transition-opacity" />
      <div className="flex items-center justify-between mb-2.5">
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {label}
        </span>
        <div
          className="w-8 h-8 rounded-xl flex items-center justify-center text-sm border border-[#00C9F5]/25 shadow-sm transition-transform duration-200 group-hover:scale-105"
          style={{ background: iconBg, color: iconColor }}
        >
          {icon}
        </div>
      </div>

      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xl sm:text-2xl font-extrabold tracking-tight tabular-nums" style={{ color: "var(--text-primary)" }}>
            {value}
          </p>
          {change && (
            <p className={`text-xs font-semibold mt-1 truncate ${changeColors[changeType]}`}>
              {change}
            </p>
          )}
        </div>
        {points && (
          <svg
            width="56"
            height="22"
            viewBox="0 0 68 24"
            className="hidden 2xl:block flex-shrink-0 opacity-85"
            aria-hidden="true"
          >
            <polyline
              fill="none"
              stroke={strokeColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={points}
            />
          </svg>
        )}
      </div>
    </div>
  );
}

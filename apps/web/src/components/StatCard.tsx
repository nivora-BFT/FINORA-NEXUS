interface StatCardProps {
  label: string;
  value: string;
  change?: string;
  changeType?: "positive" | "negative" | "neutral";
  icon: string;
  iconBg: string;
  iconColor: string;
}

export function StatCard({
  label,
  value,
  change,
  changeType = "neutral",
  icon,
  iconBg,
  iconColor,
}: StatCardProps) {
  const changeColors = {
    positive: "text-[#00C9F5]",
    negative: "text-rose-400",
    neutral: "text-[#8FA6CF]",
  };

  return (
    <div className="glass-card p-5 animate-fade-in group overflow-hidden">
      <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#00C9F5]/60 to-transparent opacity-60 group-hover:opacity-100 transition-opacity" />
      <div className="flex items-center justify-between mb-3">
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {label}
        </span>
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center text-base border border-[#00C9F5]/25 shadow-sm transition-transform duration-200 group-hover:scale-105"
          style={{ background: iconBg, color: iconColor }}
        >
          {icon}
        </div>
      </div>
      <p className="stat-value">{value}</p>
      {change && (
        <p className={`text-xs font-semibold mt-1.5 ${changeColors[changeType]}`}>
          {change}
        </p>
      )}
    </div>
  );
}

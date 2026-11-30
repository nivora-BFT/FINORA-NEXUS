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
    <div className="glass-card p-5 animate-fade-in transition-all duration-200 hover:border-[#00C9F5]/40">
      <div className="flex items-center justify-between mb-3">
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {label}
        </span>
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center text-base border border-[#00C9F5]/20"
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

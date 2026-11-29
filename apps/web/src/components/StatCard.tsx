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
    positive: "text-finora-emerald",
    negative: "text-red-500",
    neutral: "text-gray-500",
  };

  return (
    <div className="glass-card p-5 animate-fade-in">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
          {label}
        </span>
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center text-sm"
          style={{ background: iconBg, color: iconColor }}
        >
          {icon}
        </div>
      </div>
      <p className="stat-value text-gray-900">{value}</p>
      {change && (
        <p className={`text-xs font-semibold mt-1 ${changeColors[changeType]}`}>
          {change}
        </p>
      )}
    </div>
  );
}

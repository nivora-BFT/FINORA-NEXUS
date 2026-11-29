const ACTIVITY = [
  {
    id: 1,
    icon: "📥",
    title: "SIP Installment",
    desc: "Nifty 50 Index Fund — ₹10,000",
    time: "Today, 9:30 AM",
    type: "credit" as const,
  },
  {
    id: 2,
    icon: "📊",
    title: "Portfolio Rebalanced",
    desc: "Equity → Debt shift of ₹25,000",
    time: "Yesterday, 2:15 PM",
    type: "info" as const,
  },
  {
    id: 3,
    icon: "🎯",
    title: "Goal Milestone",
    desc: "Emergency Fund reached 80%",
    time: "Nov 27, 2026",
    type: "success" as const,
  },
  {
    id: 4,
    icon: "🛡️",
    title: "Risk Score Updated",
    desc: "Moderate risk — Score 62/100",
    time: "Nov 25, 2026",
    type: "info" as const,
  },
];

export function ActivityFeed() {
  return (
    <div className="glass-card p-6 animate-fade-in">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-sm font-bold text-gray-900">Recent Activity</h3>
          <p className="text-[11px] text-gray-500 mt-0.5">
            Illustrative activity log
          </p>
        </div>
      </div>

      <div className="space-y-1">
        {ACTIVITY.map((item) => (
          <div
            key={item.id}
            className="flex items-start gap-3 py-3 border-b border-gray-100 last:border-0"
          >
            <div className="w-8 h-8 rounded-lg bg-gray-50 flex items-center justify-center flex-shrink-0 text-sm">
              {item.icon}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-gray-900">
                {item.title}
              </p>
              <p className="text-[11px] text-gray-500 truncate">{item.desc}</p>
            </div>
            <span className="text-[10px] text-gray-400 flex-shrink-0">
              {item.time}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

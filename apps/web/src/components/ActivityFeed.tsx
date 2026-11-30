import type { PortfolioActivity } from "@finora/shared";

const ACTIVITY_ICONS: Record<string, string> = {
  PAPER_ORDER_FILLED: "📝",
  GOAL_CREATED: "🎯",
  GOAL_PROGRESS: "🎯",
  CASH_DEPOSIT: "💵",
};

export function ActivityFeed({ activities }: { activities: PortfolioActivity[] }) {
  return (
    <div className="glass-card p-6 animate-fade-in">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-sm font-bold text-gray-900">Recent Activity</h3>
          <p className="text-[11px] text-gray-500 mt-0.5">
            Persisted audit & ledger events
          </p>
        </div>
      </div>

      {activities.length === 0 ? (
        <p className="text-xs text-gray-500 py-8 text-center">
          No portfolio activity recorded yet.
        </p>
      ) : (
        <div className="space-y-1">
          {activities.slice(0, 6).map((item) => (
            <div
              key={item.id}
              className="flex items-start gap-3 py-3 border-b last:border-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div
                className="w-8 h-8 rounded-xl border flex items-center justify-center flex-shrink-0 text-sm"
                style={{
                  background: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {ACTIVITY_ICONS[item.activityType] || "📋"}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-gray-900">
                  {item.title}
                </p>
                <p className="text-[11px] text-gray-500 truncate">{item.description}</p>
              </div>
              <span className="text-[10px] text-gray-400 flex-shrink-0">
                {new Date(item.createdAt).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                })}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

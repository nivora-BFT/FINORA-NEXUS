import { Link } from "react-router-dom";
import type { FinancialGoal } from "@finora/shared";
import { formatInrCompact } from "../lib/api";

const GOAL_GRADIENTS = [
  "from-[#0757C8] via-[#087BEE] to-[#00C9F5]",
  "from-[#087BEE] via-[#00C9F5] to-[#8DEEFF]",
  "from-[#0757C8] via-[#00C9F5] to-[#F5B928]",
];

export function FinancialGoals({ goals }: { goals: FinancialGoal[] }) {
  return (
    <div className="glass-card p-6 animate-fade-in">
      <div className="flex items-center justify-between gap-2 mb-5">
        <div>
          <h3 className="text-sm font-bold">Financial Goals</h3>
          <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
            Persisted in PostgreSQL (Illustrative)
          </p>
        </div>
        <Link
          to="/goals"
          className="text-xs font-semibold text-[#00C9F5] hover:underline"
        >
          View Goals →
        </Link>
      </div>

      {goals.length === 0 ? (
        <p className="text-xs py-8 text-center" style={{ color: "var(--text-muted)" }}>
          No financial goals recorded yet.
        </p>
      ) : (
        <div className="space-y-4">
          {goals.map((goal, idx) => (
            <div key={goal.id} className="group">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-sm border flex-shrink-0"
                    style={{
                      background: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {goal.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{goal.name}</p>
                    <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                      Target: {formatInrCompact(goal.targetAmount)} · Remaining:{" "}
                      {formatInrCompact(Math.max(0, goal.targetAmount - goal.currentAmount))} ·{" "}
                      {goal.targetDate}
                    </p>
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-xs font-bold">
                    {formatInrCompact(goal.currentAmount)}
                  </p>
                  <p className="text-[10px] font-semibold text-[#00C9F5]">
                    {goal.progressPct}%
                  </p>
                </div>
              </div>
              <div className="progress-track">
                <div
                  className={`progress-fill bg-gradient-to-r ${GOAL_GRADIENTS[idx % GOAL_GRADIENTS.length]}`}
                  style={{ width: `${Math.min(goal.progressPct, 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

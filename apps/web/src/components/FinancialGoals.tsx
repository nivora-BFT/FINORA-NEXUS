import type { FinancialGoal } from "@finora/shared";
import { formatInrCompact } from "../lib/api";

const GOAL_GRADIENTS = [
  "from-finora-emerald to-finora-turquoise",
  "from-finora-blue to-finora-violet",
  "from-finora-violet to-finora-gold",
];

export function FinancialGoals({ goals }: { goals: FinancialGoal[] }) {
  return (
    <div className="glass-card p-6 animate-fade-in">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-sm font-bold text-gray-900">Financial Goals</h3>
          <p className="text-[11px] text-gray-500 mt-0.5">
            Persisted in PostgreSQL (Illustrative)
          </p>
        </div>
      </div>

      {goals.length === 0 ? (
        <p className="text-xs text-gray-500 py-8 text-center">
          No financial goals recorded yet.
        </p>
      ) : (
        <div className="space-y-4">
          {goals.map((goal, idx) => (
            <div key={goal.id} className="group">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-lg">{goal.icon}</span>
                  <div>
                    <p className="text-xs font-semibold text-gray-900">
                      {goal.name}
                    </p>
                    <p className="text-[10px] text-gray-500">
                      Target: {formatInrCompact(goal.targetAmount)} · {goal.targetDate}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold text-gray-900">
                    {formatInrCompact(goal.currentAmount)}
                  </p>
                  <p className="text-[10px] font-semibold text-finora-emerald">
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

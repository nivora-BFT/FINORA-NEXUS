const GOALS = [
  {
    id: "g1",
    name: "Emergency Fund",
    icon: "🛡️",
    target: "₹6.00L",
    current: "₹4.80L",
    progress: 80,
    targetDate: "Jun 2027",
    color: "from-finora-emerald to-finora-turquoise",
  },
  {
    id: "g2",
    name: "Home Down Payment",
    icon: "🏠",
    target: "₹30.00L",
    current: "₹12.00L",
    progress: 40,
    targetDate: "Jan 2030",
    color: "from-finora-blue to-finora-violet",
  },
  {
    id: "g3",
    name: "Retirement Corpus",
    icon: "🌅",
    target: "₹5.00Cr",
    current: "₹28.48L",
    progress: 5.7,
    targetDate: "Jan 2055",
    color: "from-finora-violet to-finora-gold",
  },
];

export function FinancialGoals() {
  return (
    <div className="glass-card p-6 animate-fade-in">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-sm font-bold text-gray-900">Financial Goals</h3>
          <p className="text-[11px] text-gray-500 mt-0.5">Illustrative progress</p>
        </div>
        <button className="text-[11px] text-finora-blue font-semibold hover:underline">
          + New Goal
        </button>
      </div>

      <div className="space-y-4">
        {GOALS.map((goal) => (
          <div key={goal.id} className="group">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="text-lg">{goal.icon}</span>
                <div>
                  <p className="text-xs font-semibold text-gray-900">
                    {goal.name}
                  </p>
                  <p className="text-[10px] text-gray-500">
                    Target: {goal.target} · {goal.targetDate}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs font-bold text-gray-900">{goal.current}</p>
                <p className="text-[10px] font-semibold text-finora-emerald">
                  {goal.progress}%
                </p>
              </div>
            </div>
            <div className="progress-track">
              <div
                className={`progress-fill bg-gradient-to-r ${goal.color}`}
                style={{ width: `${Math.min(goal.progress, 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

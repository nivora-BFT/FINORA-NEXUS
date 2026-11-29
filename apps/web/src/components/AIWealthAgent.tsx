export function AIWealthAgent() {
  return (
    <div className="glass-card-dark p-6 animate-fade-in relative overflow-hidden">
      {/* Decorative gradient orb */}
      <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full bg-gradient-to-br from-finora-blue/30 to-finora-violet/30 blur-2xl" />
      <div className="absolute -bottom-8 -left-8 w-24 h-24 rounded-full bg-gradient-to-br from-finora-emerald/20 to-finora-turquoise/20 blur-2xl" />

      <div className="relative z-10">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-finora-blue to-finora-violet flex items-center justify-center">
            <span className="text-lg">🤖</span>
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">AI Wealth Agent</h3>
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
              <span className="text-[10px] text-gray-400">Not connected — Phase 2</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-gray-300 leading-relaxed mb-4">
          Your personal AI wealth advisor will analyze your portfolio,
          suggest optimal allocations, and help plan your financial future.
          Powered by local AI — completely private, ₹0 cost.
        </p>

        <div className="space-y-2 mb-4">
          {[
            "Portfolio analysis & insights",
            "Risk-adjusted recommendations",
            "Tax-loss harvesting suggestions",
            "Goal-based investment planning",
          ].map((feature) => (
            <div key={feature} className="flex items-center gap-2">
              <div className="w-4 h-4 rounded-full bg-finora-emerald/20 flex items-center justify-center">
                <svg className="w-2.5 h-2.5 text-finora-emerald" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <span className="text-[11px] text-gray-400">{feature}</span>
            </div>
          ))}
        </div>

        <button className="w-full btn-primary text-xs py-2.5 opacity-60 cursor-not-allowed" disabled>
          Coming in Phase 2
        </button>
      </div>
    </div>
  );
}

export function AIAgentPage() {
  return (
    <div className="space-y-6 animate-fade-in max-w-4xl mx-auto">
      <div className="glass-card-dark p-8 relative overflow-hidden">
        <div className="absolute -top-12 -right-12 w-44 h-44 rounded-full bg-gradient-to-br from-finora-blue/30 to-finora-violet/30 blur-3xl" />
        <div className="relative z-10 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-finora-blue to-finora-violet flex items-center justify-center text-2xl">
              🤖
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-white">AI Wealth Agent</h1>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-amber-400" />
                <span className="text-xs font-semibold text-amber-300">
                  Agent Status: Not Connected
                </span>
              </div>
            </div>
          </div>

          <p className="text-xs text-gray-300 leading-relaxed max-w-2xl">
            In Phase 2B, the AI Wealth Agent is intentionally disconnected. Finora
            never simulates AI responses or presents placeholder answers as real
            financial analysis. Local Ollama integration is scheduled for a future
            approved phase at ₹0 cost.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass-card p-6">
          <h2 className="text-sm font-bold text-gray-900 mb-3">
            Working Now (Phase 2B)
          </h2>
          <ul className="space-y-2 text-xs text-gray-700">
            <li>✅ PostgreSQL 16 persistent portfolio & cash ledger</li>
            <li>✅ Atomic paper trading (BUY / SELL) with idempotency protection</li>
            <li>✅ Financial goals creation, tracking & updates</li>
            <li>✅ Deterministic concentration & allocation drift risk metrics</li>
            <li>✅ Immutable transaction fills & audit activity log</li>
          </ul>
        </div>

        <div className="glass-card p-6">
          <h2 className="text-sm font-bold text-gray-900 mb-3">
            Planned Future AI Capabilities (Not Active)
          </h2>
          <ul className="space-y-2 text-xs text-gray-500">
            <li>⏳ Local Ollama (`qwen3:1.7b`) portfolio explanation adapter</li>
            <li>⏳ Deterministic quant-grounded rebalancing commentary</li>
            <li>⏳ Goal feasibility & SIP projection Q&A</li>
            <li>⏳ Educational Indian tax-lot (STCG/LTCG) summaries</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { AiStatusResponse } from "@finora/shared";
import { fetchAiStatus } from "../lib/api";

export function AIWealthAgent() {
  const [status, setStatus] = useState<AiStatusResponse | null>(null);

  useEffect(() => {
    void fetchAiStatus()
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  const connected = Boolean(status?.connected);

  return (
    <div className="glass-card-dark p-6 animate-fade-in relative overflow-hidden">
      <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full bg-gradient-to-br from-finora-blue/30 to-finora-violet/30 blur-2xl" />
      <div className="absolute -bottom-8 -left-8 w-24 h-24 rounded-full bg-gradient-to-br from-finora-emerald/20 to-finora-turquoise/20 blur-2xl" />

      <div className="relative z-10">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0757C8] to-[#00C9F5] flex items-center justify-center shadow-sm">
            <span className="text-lg">🤖</span>
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">AI Wealth Agent</h3>
            <div className="flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  connected ? "bg-[#00C9F5]" : "bg-[#F5B928]"
                }`}
              />
              <span className="text-[10px] text-[#8FA6CF]">
                {connected
                  ? `Connected · ${status?.provider} (${status?.model})`
                  : status?.reason || "Offline / Unavailable"}
              </span>
            </div>
          </div>
        </div>

        <p className="text-xs text-[#D4E4FF] leading-relaxed mb-4">
          Grounded exclusively on your PostgreSQL portfolio, goals, and
          deterministic quant metrics via local Ollama — ₹0 cost, 100% private.
        </p>

        <Link
          to="/ai-agent"
          className="inline-block w-full text-center btn-primary text-xs py-2.5"
        >
          Open AI Wealth Agent
        </Link>
      </div>
    </div>
  );
}

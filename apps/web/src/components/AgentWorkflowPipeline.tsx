import { Link } from "react-router-dom";

export interface AgentWorkflowState {
  observed: boolean;
  analyzed: boolean;
  planned: boolean;
  validated: boolean;
  proposed: boolean;
  approved: boolean;
  executed: boolean;
  reconciled: boolean;
  mandateStatus: string;
}

const STAGES: Array<{ key: keyof Omit<AgentWorkflowState, "mandateStatus">; label: string }> = [
  { key: "observed", label: "OBSERVE" },
  { key: "analyzed", label: "ANALYZE" },
  { key: "planned", label: "PLAN" },
  { key: "validated", label: "VALIDATE" },
  { key: "proposed", label: "PROPOSE" },
  { key: "approved", label: "APPROVE" },
  { key: "executed", label: "PAPER EXECUTE" },
  { key: "reconciled", label: "RECONCILE" },
];

export function AgentWorkflowPipeline({ state }: { state: AgentWorkflowState }) {
  const completedCount = STAGES.filter((s) => state[s.key]).length;

  return (
    <div className="glass-card p-5 sm:p-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold">Autonomous Agent Workflow</h3>
            <span
              className="text-[10px] font-semibold px-2 py-0.5 rounded-full border"
              style={{
                background:
                  state.mandateStatus === "active"
                    ? "rgba(0, 201, 245, 0.14)"
                    : "rgba(245, 185, 40, 0.14)",
                borderColor:
                  state.mandateStatus === "active"
                    ? "rgba(0, 201, 245, 0.35)"
                    : "rgba(245, 185, 40, 0.35)",
                color: state.mandateStatus === "active" ? "#00C9F5" : "#F5B928",
              }}
            >
              Mandate: {state.mandateStatus}
            </span>
          </div>
          <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
            Verified pipeline state ({completedCount}/{STAGES.length} stages confirmed in PostgreSQL)
          </p>
        </div>
        <Link
          to="/agent-control"
          className="text-xs font-semibold text-[#00C9F5] hover:underline"
        >
          Agent Control →
        </Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        {STAGES.map((stage, idx) => {
          const done = state[stage.key];
          const prevDone = idx === 0 || state[STAGES[idx - 1].key];
          const active = !done && prevDone;

          return (
            <div
              key={stage.key}
              className="rounded-xl px-2.5 py-2.5 border flex flex-col justify-between transition-colors"
              style={{
                background: done
                  ? "rgba(0, 201, 245, 0.12)"
                  : active
                    ? "rgba(8, 123, 238, 0.12)"
                    : "var(--bg-surface-subtle)",
                borderColor: done
                  ? "rgba(0, 201, 245, 0.4)"
                  : active
                    ? "rgba(8, 123, 238, 0.35)"
                    : "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-1 mb-1">
                <span
                  className="text-[9px] font-mono font-bold"
                  style={{ color: "var(--text-muted)" }}
                >
                  0{idx + 1}
                </span>
                <span
                  className={`h-2 w-2 rounded-full ${
                    done
                      ? "bg-[#00C9F5] shadow-[0_0_8px_#00C9F5]"
                      : active
                        ? "bg-[#F5B928] animate-pulse"
                        : "bg-[#7183A8]/40"
                  }`}
                />
              </div>
              <p
                className="text-[10px] font-bold tracking-wide truncate"
                style={{
                  color: done
                    ? "#8DEEFF"
                    : active
                      ? "#FFD86B"
                      : "var(--text-muted)",
                }}
              >
                {stage.label}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import {
  approveAgentProposal,
  fetchAgentMandate,
  fetchAgentProposals,
  formatInrExact,
  rejectAgentProposal,
  runAgentProposalCycle,
  updateAgentMandate,
} from "../lib/api";

export function AgentControlPage() {
  const [mandate, setMandate] = useState<Awaited<ReturnType<typeof fetchAgentMandate>> | null>(
    null,
  );
  const [proposals, setProposals] = useState<
    Awaited<ReturnType<typeof fetchAgentProposals>>
  >([]);
  const [maxTrade, setMaxTrade] = useState("50000");
  const [minCash, setMinCash] = useState("50000");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [m, p] = await Promise.all([fetchAgentMandate(), fetchAgentProposals()]);
      setMandate(m);
      setProposals(p);
      setMaxTrade(String(m.maxSingleTradeInr));
      setMinCash(String(m.minCashReserveInr));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load agent control state");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleTogglePause = async () => {
    if (!mandate || busy) return;
    setNotice(null);
    setError(null);
    setBusy(true);
    try {
      await updateAgentMandate({ isPaused: !mandate.isPaused });
      setNotice(mandate.isPaused ? "Wealth Agent resumed." : "Wealth Agent paused.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update agent state");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMandate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setNotice(null);
    setError(null);
    setBusy(true);
    try {
      await updateAgentMandate({
        maxSingleTradeInr: Number(maxTrade),
        minCashReserveInr: Number(minCash),
      });
      setNotice("Mandate constraints updated.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save mandate");
    } finally {
      setBusy(false);
    }
  };

  const handleRunCycle = async () => {
    if (busy) return;
    setNotice(null);
    setError(null);
    setBusy(true);
    try {
      await runAgentProposalCycle();
      setNotice("Observe → Analyze → Plan → Validate cycle completed.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Agent cycle failed");
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async (id: string) => {
    if (busy) return;
    setNotice(null);
    setError(null);
    setBusy(true);
    try {
      await approveAgentProposal(id);
      setNotice("Paper proposal approved, executed, and reconciled.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval failed");
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (id: string) => {
    if (busy) return;
    setNotice(null);
    setError(null);
    setBusy(true);
    try {
      await rejectAgentProposal(id);
      setNotice("Proposal rejected.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rejection failed");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div
        className="h-72 rounded-2xl border border-[#00C9F5]/15 bg-[#071B49]/60 animate-pulse"
        aria-busy="true"
      />
    );
  }

  const inputStyle = {
    background: "var(--bg-input)",
    borderColor: "var(--border-subtle)",
    color: "var(--text-primary)",
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="rounded-2xl border border-[#F5B928]/35 bg-[#F5B928]/10 px-5 py-3.5 text-xs text-[#FFD86B]">
        <strong>PAPER AGENT CONTROL CENTER — HUMAN APPROVAL REQUIRED:</strong>{" "}
        Proposals are policy-validated against your mandate and never execute without your explicit approval. Paper trading only.
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-4 py-3 text-xs text-emerald-200"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/35 bg-rose-500/12 px-4 py-3 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      {mandate && (
        <div className="glass-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                  Mandate &amp; Guardrails
                </h2>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border border-[#00C9F5]/35 bg-[#00C9F5]/12 text-[#8DEEFF]">
                  requireApproval: true (Enforced)
                </span>
              </div>
              <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                Status:{" "}
                <strong className={mandate.isPaused ? "text-[#FFD86B]" : "text-emerald-300"}>
                  {mandate.isPaused ? "PAUSED" : "ACTIVE"}
                </strong>{" "}
                · Paper execution only
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleTogglePause()}
                className="btn-secondary text-xs disabled:opacity-50"
              >
                {mandate.isPaused ? "Resume Agent" : "Pause Agent"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRunCycle()}
                className="btn-primary text-xs disabled:opacity-50"
              >
                Run Observe → Plan Cycle
              </button>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleSaveMandate(e)}
            className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-end"
          >
            <div>
              <label className="block text-[10px] mb-1" style={{ color: "var(--text-muted)" }}>
                Max Single Paper Trade (₹)
              </label>
              <input
                type="number"
                value={maxTrade}
                onChange={(e) => setMaxTrade(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5] tabular-nums"
                style={inputStyle}
              />
            </div>
            <div>
              <label className="block text-[10px] mb-1" style={{ color: "var(--text-muted)" }}>
                Min Paper Cash Reserve (₹)
              </label>
              <input
                type="number"
                value={minCash}
                onChange={(e) => setMinCash(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5] tabular-nums"
                style={inputStyle}
              />
            </div>
            <button type="submit" disabled={busy} className="btn-secondary text-xs py-2 disabled:opacity-50">
              Save Mandate
            </button>
          </form>
        </div>
      )}

      <div className="glass-card p-6 space-y-4">
        <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
          Agent Proposals &amp; Reconciliation
        </h2>
        {proposals.length === 0 ? (
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            No proposals yet. Click &ldquo;Run Observe → Plan Cycle&rdquo; above.
          </p>
        ) : (
          <div className="space-y-4">
            {proposals.map((p) => {
              const statusCls =
                p.status === "EXECUTED"
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                  : p.status === "REJECTED"
                    ? "bg-rose-500/15 text-rose-300 border-rose-400/35"
                    : "bg-[#00C9F5]/14 text-[#8DEEFF] border-[#00C9F5]/35";

              return (
                <div
                  key={p.id}
                  className="rounded-xl border p-4 space-y-2.5 text-xs"
                  style={{
                    background: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusCls}`}>
                      {p.status}
                    </span>
                    <span className="text-[10px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                      {new Date(p.createdAt).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <p style={{ color: "var(--text-secondary)" }}>{p.explanation}</p>
                  {p.proposedOrders.map((o, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border px-3 py-2 text-[11px] tabular-nums"
                      style={{
                        background: "var(--bg-input)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <strong style={{ color: "var(--text-primary)" }}>
                        {o.side} {o.quantity} {o.symbol}
                      </strong>{" "}
                      (Est. {formatInrExact(o.estimatedValueInr)}) — {o.reason}
                    </div>
                  ))}
                  {p.reconciliationSummary && (
                    <p className="text-[11px] text-emerald-300 font-medium">
                      {p.reconciliationSummary}
                    </p>
                  )}
                  {p.status === "PROPOSED" && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleApprove(p.id)}
                        className="btn-primary text-[11px] px-4 py-1.5 disabled:opacity-50"
                      >
                        Approve &amp; Paper Execute
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReject(p.id)}
                        className="btn-secondary text-[11px] px-4 py-1.5 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

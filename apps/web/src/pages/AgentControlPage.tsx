import { useCallback, useEffect, useState } from "react";
import type { AgentProposalDto } from "@finora/shared";
import {
  approveAgentProposalOnly,
  cancelAgentProposal,
  editAgentProposal,
  executeAgentProposalOnly,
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
  const [proposals, setProposals] = useState<AgentProposalDto[]>([]);
  const [maxTrade, setMaxTrade] = useState("50000");
  const [minCash, setMinCash] = useState("50000");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQuantities, setEditQuantities] = useState<Record<string, string>>({});
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});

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
    const maxNum = Number(maxTrade);
    const minNum = Number(minCash);
    if (!Number.isFinite(maxNum) || maxNum < 1000 || !Number.isFinite(minNum) || minNum < 0) {
      setError("Max single trade must be at least ₹1,000 and min cash reserve cannot be negative.");
      return;
    }
    setNotice(null);
    setError(null);
    setBusy(true);
    try {
      await updateAgentMandate({
        maxSingleTradeInr: maxNum,
        minCashReserveInr: minNum,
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

  const startEdit = (p: AgentProposalDto) => {
    const next: Record<string, string> = {};
    for (const o of p.proposedOrders) {
      next[o.instrumentId] = String(o.quantity);
    }
    setEditQuantities(next);
    setEditingId(p.id);
    setNotice(null);
    setError(null);
  };

  const handleSaveEdit = async (p: AgentProposalDto) => {
    if (busy) return;
    const orders = p.proposedOrders.map((o) => ({
      instrumentId: o.instrumentId,
      quantity: Number(editQuantities[o.instrumentId] ?? o.quantity),
    }));
    if (orders.some((o) => !Number.isFinite(o.quantity) || o.quantity <= 0)) {
      setError("All edited quantities must be greater than 0.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await editAgentProposal(p.id, orders);
      setEditingId(null);
      setNotice("Proposal updated and re-validated. Prior approval (if any) was cleared.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to edit proposal");
    } finally {
      setBusy(false);
    }
  };

  const handleApproveOnly = async (id: string) => {
    if (busy) return;
    setNotice(null);
    setError(null);
    setBusy(true);
    try {
      await approveAgentProposalOnly(id);
      setNotice("Proposal approved by investor. Ready for separate Paper Execution.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval failed");
    } finally {
      setBusy(false);
    }
  };

  const handleExecuteOnly = async (id: string) => {
    if (busy) return;
    setNotice(null);
    setError(null);
    setBusy(true);
    try {
      await executeAgentProposalOnly(id);
      setNotice("Approved paper proposal executed atomically and portfolio reconciled.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Paper execution failed");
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
      await rejectAgentProposal(id, reasonDrafts[id]);
      setNotice("Proposal rejected.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rejection failed");
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (id: string) => {
    if (busy) return;
    setNotice(null);
    setError(null);
    setBusy(true);
    try {
      await cancelAgentProposal(id, reasonDrafts[id]);
      setNotice("Proposal cancelled.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cancellation failed");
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

  if (error && !mandate) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-base font-bold" style={{ color: "var(--text-primary)" }}>
          Unable to load Agent Control Center
        </p>
        <p className="text-xs mt-1 mb-4" style={{ color: "var(--text-muted)" }}>
          {error}
        </p>
        <button type="button" onClick={() => void load()} className="btn-primary text-xs">
          Retry
        </button>
      </div>
    );
  }

  const inputStyle = {
    background: "var(--bg-input)",
    borderColor: "var(--border-subtle)",
    color: "var(--text-primary)",
  };

  const pendingProposals = proposals.filter((p) =>
    ["PENDING_APPROVAL", "APPROVED"].includes(p.status),
  );
  const historyProposals = proposals.filter(
    (p) => !["PENDING_APPROVAL", "APPROVED"].includes(p.status),
  );

  const renderProposalCard = (p: AgentProposalDto) => {
    const statusCls =
      p.status === "EXECUTED"
        ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
        : p.status === "APPROVED"
          ? "bg-cyan-500/15 text-cyan-200 border-cyan-400/40"
          : ["REJECTED", "FAILED", "BLOCKED", "CANCELLED", "EXPIRED"].includes(p.status)
            ? "bg-rose-500/15 text-rose-300 border-rose-400/35"
            : "bg-[#00C9F5]/14 text-[#8DEEFF] border-[#00C9F5]/35";

    const isActionable = ["PENDING_APPROVAL", "APPROVED"].includes(p.status);
    const isEditing = editingId === p.id;

    return (
      <div
        key={p.id}
        className="rounded-xl border p-4 space-y-3 text-xs"
        style={{
          background: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusCls}`}>
              {p.status}
            </span>
            {p.metadata?.expiresAt && isActionable && (
              <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                Expires {new Date(p.metadata.expiresAt).toLocaleString("en-IN")}
              </span>
            )}
          </div>
          <span className="text-[10px] tabular-nums" style={{ color: "var(--text-muted)" }}>
            {new Date(p.createdAt).toLocaleString("en-IN")}
          </span>
        </div>

        <p style={{ color: "var(--text-secondary)" }}>{p.explanation}</p>

        {p.metadata && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
            <div
              className="rounded-lg border px-3 py-2"
              style={{ background: "var(--bg-input)", borderColor: "var(--border-subtle)" }}
            >
              <span className="text-[10px] uppercase" style={{ color: "var(--text-muted)" }}>
                Cash Required
              </span>
              <p className="font-bold tabular-nums" style={{ color: "var(--text-primary)" }}>
                {formatInrExact(p.metadata.cashRequiredInr ?? 0)}
              </p>
            </div>
            <div
              className="rounded-lg border px-3 py-2"
              style={{ background: "var(--bg-input)", borderColor: "var(--border-subtle)" }}
            >
              <span className="text-[10px] uppercase" style={{ color: "var(--text-muted)" }}>
                Risk &amp; Goal Impact
              </span>
              <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {p.metadata.riskImpact ?? "Policy-bounded"} {p.metadata.goalImpact ? `· ${p.metadata.goalImpact}` : ""}
              </p>
            </div>
            <div
              className="rounded-lg border px-3 py-2"
              style={{ background: "var(--bg-input)", borderColor: "var(--border-subtle)" }}
            >
              <span className="text-[10px] uppercase" style={{ color: "var(--text-muted)" }}>
                Data Provenance
              </span>
              <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {p.metadata.provenanceSummary ?? "Authorized paper reference"}
              </p>
            </div>
          </div>
        )}

        {p.proposedOrders.map((o, idx) => (
          <div
            key={idx}
            className="rounded-lg border px-3 py-2 text-[11px] tabular-nums flex flex-wrap items-center justify-between gap-2"
            style={{
              background: "var(--bg-input)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <div>
              <strong style={{ color: "var(--text-primary)" }}>
                {o.side} {o.quantity} {o.symbol}
              </strong>{" "}
              (Est. {formatInrExact(o.estimatedValueInr)}) — {o.reason}
            </div>
            {isEditing && (
              <div className="flex items-center gap-1.5">
                <label className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                  Qty:
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={editQuantities[o.instrumentId] ?? String(o.quantity)}
                  onChange={(e) =>
                    setEditQuantities((prev) => ({
                      ...prev,
                      [o.instrumentId]: e.target.value,
                    }))
                  }
                  className="w-20 rounded-lg border px-2 py-1 text-xs outline-none focus:border-[#00C9F5]"
                  style={inputStyle}
                />
              </div>
            )}
          </div>
        ))}

        {p.policyChecks.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {p.policyChecks.map((chk, idx) => (
              <span
                key={idx}
                title={chk.detail}
                className={`px-2 py-0.5 rounded-full text-[10px] border ${
                  chk.passed
                    ? "bg-emerald-500/10 text-emerald-300 border-emerald-400/30"
                    : "bg-rose-500/10 text-rose-300 border-rose-400/30"
                }`}
              >
                {chk.passed ? "✓" : "✕"} {chk.rule}
              </span>
            ))}
          </div>
        )}

        {p.reconciliationSummary && (
          <p className="text-[11px] text-emerald-300 font-medium">{p.reconciliationSummary}</p>
        )}

        {(p.metadata?.rejectionReason || p.metadata?.cancellationReason) && (
          <p className="text-[11px] text-rose-300">
            Reason: {p.metadata.rejectionReason || p.metadata.cancellationReason}
          </p>
        )}

        {isActionable && (
          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {p.status === "PENDING_APPROVAL" && !isEditing && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleApproveOnly(p.id)}
                    className="btn-primary text-[11px] px-4 py-1.5 disabled:opacity-50"
                  >
                    Approve Proposal
                  </button>
                )}

              {p.status === "APPROVED" && !isEditing && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleExecuteOnly(p.id)}
                  className="btn-primary text-[11px] px-4 py-1.5 disabled:opacity-50"
                >
                  Execute Paper Order
                </button>
              )}

              {p.proposedOrders.length > 0 && !isEditing && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => startEdit(p)}
                  className="btn-secondary text-[11px] px-3 py-1.5 disabled:opacity-50"
                >
                  Edit Quantities
                </button>
              )}

              {isEditing && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveEdit(p)}
                    className="btn-primary text-[11px] px-3 py-1.5 disabled:opacity-50"
                  >
                    Save &amp; Re-Validate
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setEditingId(null)}
                    className="btn-secondary text-[11px] px-3 py-1.5 disabled:opacity-50"
                  >
                    Cancel Edit
                  </button>
                </>
              )}

              <input
                type="text"
                placeholder="Optional rejection/cancel reason..."
                value={reasonDrafts[p.id] ?? ""}
                onChange={(e) =>
                  setReasonDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                }
                className="rounded-lg border px-2.5 py-1 text-[11px] outline-none focus:border-[#00C9F5] min-w-[180px]"
                style={inputStyle}
              />

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleReject(p.id)}
                className="btn-secondary text-[11px] px-3 py-1.5 disabled:opacity-50"
              >
                Reject
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCancel(p.id)}
                className="btn-secondary text-[11px] px-3 py-1.5 disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    );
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

      {/* Pending Approval & Execution Queue */}
      <div className="glass-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
            Pending Approval &amp; Execution Queue ({pendingProposals.length})
          </h2>
        </div>
        {pendingProposals.length === 0 ? (
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            No pending proposals. Click &ldquo;Run Observe → Plan Cycle&rdquo; above to generate one.
          </p>
        ) : (
          <div className="space-y-4">{pendingProposals.map(renderProposalCard)}</div>
        )}
      </div>

      {/* Proposal & Execution History */}
      <div className="glass-card p-6 space-y-4">
        <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
          Execution &amp; Decision History ({historyProposals.length})
        </h2>
        {historyProposals.length === 0 ? (
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            No completed, rejected, or cancelled proposals yet.
          </p>
        ) : (
          <div className="space-y-4">{historyProposals.map(renderProposalCard)}</div>
        )}
      </div>
    </div>
  );
}

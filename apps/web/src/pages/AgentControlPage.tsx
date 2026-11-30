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
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [m, p] = await Promise.all([fetchAgentMandate(), fetchAgentProposals()]);
      setMandate(m);
      setProposals(p);
      setMaxTrade(String(m.maxSingleTradeInr));
      setMinCash(String(m.minCashReserveInr));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleTogglePause = async () => {
    if (!mandate) return;
    await updateAgentMandate({ isPaused: !mandate.isPaused });
    setNotice(mandate.isPaused ? "Wealth Agent resumed." : "Wealth Agent paused.");
    await load();
  };

  const handleSaveMandate = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateAgentMandate({
      maxSingleTradeInr: Number(maxTrade),
      minCashReserveInr: Number(minCash),
    });
    setNotice("Mandate constraints updated.");
    await load();
  };

  const handleRunCycle = async () => {
    await runAgentProposalCycle();
    setNotice("Observe → Analyze → Plan → Validate cycle completed.");
    await load();
  };

  const handleApprove = async (id: string) => {
    await approveAgentProposal(id);
    setNotice("Paper proposal approved, executed, and reconciled.");
    await load();
  };

  const handleReject = async (id: string) => {
    await rejectAgentProposal(id);
    setNotice("Proposal rejected.");
    await load();
  };

  if (loading) {
    return <div className="h-72 rounded-2xl bg-gray-200/70 animate-pulse" aria-busy="true" />;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="rounded-2xl border border-amber-300 bg-amber-50/90 px-5 py-3 text-xs text-amber-900">
        <strong>PAPER AGENT CONTROL CENTER — HUMAN APPROVAL REQUIRED:</strong>{" "}
        Proposals are policy-validated against your mandate and never execute without your explicit approval. Paper trading only.
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          {notice}
        </div>
      )}

      {mandate && (
        <div className="glass-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-gray-900">Mandate & Guardrails</h2>
              <p className="text-[11px] text-gray-500">
                Status: {mandate.isPaused ? "PAUSED" : "ACTIVE"} · Approval Required: Yes
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleTogglePause()}
                className="btn-secondary text-xs"
              >
                {mandate.isPaused ? "Resume Agent" : "Pause Agent"}
              </button>
              <button
                type="button"
                onClick={() => void handleRunCycle()}
                className="btn-primary text-xs"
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
              <label className="block text-[10px] text-gray-500 mb-1">
                Max Single Paper Trade (₹)
              </label>
              <input
                type="number"
                value={maxTrade}
                onChange={(e) => setMaxTrade(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-[10px] text-gray-500 mb-1">
                Min Paper Cash Reserve (₹)
              </label>
              <input
                type="number"
                value={minCash}
                onChange={(e) => setMinCash(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2"
              />
            </div>
            <button type="submit" className="btn-secondary text-xs py-2">
              Save Mandate
            </button>
          </form>
        </div>
      )}

      <div className="glass-card p-6 space-y-4">
        <h2 className="text-sm font-bold text-gray-900">Agent Proposals & Reconciliation</h2>
        {proposals.length === 0 ? (
          <p className="text-xs text-gray-500">
            No proposals yet. Click &ldquo;Run Observe → Plan Cycle&rdquo; above.
          </p>
        ) : (
          <div className="space-y-4">
            {proposals.map((p) => (
              <div key={p.id} className="rounded-xl border border-gray-200 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-gray-900">{p.status}</span>
                  <span className="text-[10px] text-gray-400">
                    {new Date(p.createdAt).toLocaleString("en-IN")}
                  </span>
                </div>
                <p className="text-gray-700">{p.explanation}</p>
                {p.proposedOrders.map((o, idx) => (
                  <div key={idx} className="rounded-lg bg-gray-50 px-3 py-2 text-[11px]">
                    <strong>
                      {o.side} {o.quantity} {o.symbol}
                    </strong>{" "}
                    (Est. {formatInrExact(o.estimatedValueInr)}) — {o.reason}
                  </div>
                ))}
                {p.reconciliationSummary && (
                  <p className="text-[11px] text-finora-emerald font-medium">
                    {p.reconciliationSummary}
                  </p>
                )}
                {p.status === "PROPOSED" && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleApprove(p.id)}
                      className="btn-primary text-[11px] px-4 py-1.5"
                    >
                      Approve & Paper Execute
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReject(p.id)}
                      className="btn-secondary text-[11px] px-4 py-1.5"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

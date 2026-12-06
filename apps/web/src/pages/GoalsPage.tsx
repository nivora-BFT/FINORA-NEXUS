import { useCallback, useEffect, useState } from "react";
import type { FinancialGoal, GoalPriority } from "@finora/shared";
import {
  createGoal,
  fetchGoals,
  formatInrCompact,
  formatInrExact,
  updateGoal,
} from "../lib/api";

export function GoalsPage() {
  const [goals, setGoals] = useState<FinancialGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Create form
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("🎯");
  const [targetAmount, setTargetAmount] = useState("");
  const [currentAmount, setCurrentAmount] = useState("0");
  const [targetDate, setTargetDate] = useState("2028-12-31");
  const [priority, setPriority] = useState<GoalPriority>("medium");
  const [monthlyContribution, setMonthlyContribution] = useState("5000");
  const [creating, setCreating] = useState(false);

  // Edit form
  const [editingGoal, setEditingGoal] = useState<FinancialGoal | null>(null);
  const [editName, setEditName] = useState("");
  const [editTarget, setEditTarget] = useState("");
  const [editCurrent, setEditCurrent] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editStatus, setEditStatus] = useState<FinancialGoal["status"]>("active");
  const [savingEdit, setSavingEdit] = useState(false);

  const loadGoals = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchGoals();
      setGoals(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load goals");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGoals();
  }, [loadGoals]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const targetNum = Number(targetAmount);
    const currentNum = Number(currentAmount || "0");
    if (!name.trim()) {
      setFeedback({ type: "error", message: "Goal name is required." });
      return;
    }
    if (!Number.isFinite(targetNum) || targetNum <= 0) {
      setFeedback({ type: "error", message: "Target amount must be greater than 0." });
      return;
    }
    if (!Number.isFinite(currentNum) || currentNum < 0) {
      setFeedback({ type: "error", message: "Current amount cannot be negative." });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      setFeedback({ type: "error", message: "Target date must be YYYY-MM-DD." });
      return;
    }

    const monthlyNum = Number(monthlyContribution || "0");
    if (!Number.isFinite(monthlyNum) || monthlyNum < 0) {
      setFeedback({ type: "error", message: "Monthly contribution cannot be negative." });
      return;
    }

    setCreating(true);
    try {
      await createGoal({
        name: name.trim(),
        icon: icon.trim() || "🎯",
        targetAmount: targetNum,
        currentAmount: currentNum,
        targetDate,
        priority,
        monthlyContribution: monthlyNum,
      });
      setName("");
      setTargetAmount("");
      setCurrentAmount("0");
      setFeedback({ type: "success", message: "Financial goal created." });
      await loadGoals();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to create goal",
      });
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (goal: FinancialGoal) => {
    setEditingGoal(goal);
    setEditName(goal.name);
    setEditTarget(String(goal.targetAmount));
    setEditCurrent(String(goal.currentAmount));
    setEditDate(goal.targetDate);
    setEditStatus(goal.status);
    setFeedback(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGoal) return;
    const targetNum = Number(editTarget);
    const currentNum = Number(editCurrent);
    if (!editName.trim() || !Number.isFinite(targetNum) || targetNum <= 0 || currentNum < 0) {
      setFeedback({ type: "error", message: "Enter valid goal name, target, and current amounts." });
      return;
    }

    setSavingEdit(true);
    try {
      await updateGoal(editingGoal.id, {
        name: editName.trim(),
        targetAmount: targetNum,
        currentAmount: currentNum,
        targetDate: editDate,
        status: editStatus,
      });
      setEditingGoal(null);
      setFeedback({ type: "success", message: "Financial goal updated." });
      await loadGoals();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to update goal",
      });
    } finally {
      setSavingEdit(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse" aria-busy="true">
        <div className="h-32 rounded-2xl border border-[#00C9F5]/15 bg-[#0B1F52]/55" />
        <div className="h-64 rounded-2xl border border-[#00C9F5]/15 bg-[#071B49]/60" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-base font-bold" style={{ color: "var(--text-primary)" }}>
          Unable to load goals
        </p>
        <p className="text-xs mt-1 mb-4" style={{ color: "var(--text-muted)" }}>
          {error}
        </p>
        <button onClick={() => void loadGoals()} className="btn-primary text-xs">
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

  return (
    <div className="space-y-6 animate-fade-in">
      {feedback && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "success"
              ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
              : "border-rose-400/35 bg-rose-500/12 text-rose-200"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        {/* Create Goal Form */}
        <div className="lg:col-span-2 min-w-0 glass-card p-6">
          <h2 className="text-sm font-bold mb-4" style={{ color: "var(--text-primary)" }}>
            Create Financial Goal
          </h2>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-3.5">
            <div>
              <label
                htmlFor="goal-name"
                className="block text-[11px] font-semibold mb-1"
                style={{ color: "var(--text-muted)" }}
              >
                Goal Name
              </label>
              <input
                id="goal-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Child Education Fund"
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5]"
                style={inputStyle}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label
                  htmlFor="goal-icon"
                  className="block text-[11px] font-semibold mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Icon
                </label>
                <input
                  id="goal-icon"
                  type="text"
                  value={icon}
                  onChange={(e) => setIcon(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5]"
                  style={inputStyle}
                />
              </div>
              <div className="col-span-2">
                <label
                  htmlFor="goal-date"
                  className="block text-[11px] font-semibold mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Target Date
                </label>
                <input
                  id="goal-date"
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="goal-priority"
                  className="block text-[11px] font-semibold mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Priority
                </label>
                <select
                  id="goal-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as GoalPriority)}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5]"
                  style={inputStyle}
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="goal-monthly"
                  className="block text-[11px] font-semibold mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Monthly SIP (₹)
                </label>
                <input
                  id="goal-monthly"
                  type="number"
                  min="0"
                  step="any"
                  value={monthlyContribution}
                  onChange={(e) => setMonthlyContribution(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="goal-target"
                  className="block text-[11px] font-semibold mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Target Amount (₹)
                </label>
                <input
                  id="goal-target"
                  type="number"
                  min="1"
                  step="any"
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  placeholder="500000"
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                />
              </div>
              <div>
                <label
                  htmlFor="goal-current"
                  className="block text-[11px] font-semibold mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Current Amount (₹)
                </label>
                <input
                  id="goal-current"
                  type="number"
                  min="0"
                  step="any"
                  value={currentAmount}
                  onChange={(e) => setCurrentAmount(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="goal-priority"
                  className="block text-[11px] font-semibold mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Priority
                </label>
                <select
                  id="goal-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as GoalPriority)}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5]"
                  style={inputStyle}
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="goal-monthly"
                  className="block text-[11px] font-semibold mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Monthly SIP (₹)
                </label>
                <input
                  id="goal-monthly"
                  type="number"
                  min="0"
                  step="any"
                  value={monthlyContribution}
                  onChange={(e) => setMonthlyContribution(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full btn-primary text-xs py-2.5 disabled:opacity-50"
            >
              {creating ? "Saving..." : "+ Create Goal"}
            </button>
          </form>
        </div>

        {/* Goals List */}
        <div className="lg:col-span-3 min-w-0 space-y-4">
          {editingGoal && (
            <div className="glass-card p-6 border border-[#00C9F5]/45">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                  Edit Goal: {editingGoal.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingGoal(null)}
                  className="text-xs font-semibold text-[#8DEEFF] hover:text-white"
                >
                  Close
                </button>
              </div>
              <form onSubmit={(e) => void handleSaveEdit(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5]"
                  style={inputStyle}
                  aria-label="Edit goal name"
                />
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as FinancialGoal["status"])}
                  className="rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5]"
                  style={inputStyle}
                  aria-label="Edit goal status"
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="completed">Completed</option>
                  <option value="archived">Archived</option>
                </select>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={editTarget}
                  onChange={(e) => setEditTarget(e.target.value)}
                  className="rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                  aria-label="Edit target amount"
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={editCurrent}
                  onChange={(e) => setEditCurrent(e.target.value)}
                  className="rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                  aria-label="Edit current amount"
                />
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                  aria-label="Edit target date"
                />
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="btn-primary text-xs py-2 disabled:opacity-50"
                >
                  {savingEdit ? "Updating..." : "Save Changes"}
                </button>
              </form>
            </div>
          )}

          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                Persisted Financial Goals
              </h2>
              <span className="text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                {goals.length} goals
              </span>
            </div>

            {goals.length === 0 ? (
              <p className="text-xs py-8 text-center" style={{ color: "var(--text-muted)" }}>
                No financial goals yet. Create your first goal on the left.
              </p>
            ) : (
              <div className="space-y-4">
                {goals.map((goal) => {
                  const statusBadgeCls =
                    goal.status === "completed"
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                      : goal.status === "paused"
                        ? "bg-[#F5B928]/14 text-[#FFD86B] border-[#F5B928]/35"
                        : "bg-[#00C9F5]/14 text-[#8DEEFF] border-[#00C9F5]/35";

                  return (
                    <div
                      key={goal.id}
                      className="rounded-xl border p-4 space-y-2.5 transition-colors hover:border-[#00C9F5]/35"
                      style={{
                        background: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xl flex-shrink-0">{goal.icon}</span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p
                                className="text-xs font-bold truncate"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {goal.name}
                              </p>
                              {goal.priority && (
                                <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded-full border border-white/15 text-[#D4E4FF]">
                                  {goal.priority}
                                </span>
                              )}
                              {goal.projectedShortfallInr !== undefined &&
                                goal.projectedShortfallInr !== null && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded-full border border-[#F5B928]/30 bg-[#F5B928]/10 text-[#FFD86B] tabular-nums">
                                    {goal.projectedShortfallInr === 0
                                      ? "On track (illustrative 10%)"
                                      : `Est. shortfall ${formatInrCompact(goal.projectedShortfallInr)}`}
                                  </span>
                                )}
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full border uppercase font-semibold ${statusBadgeCls}`}
                              >
                                {goal.status}
                              </span>
                            </div>
                            <p
                              className="text-[11px] mt-0.5 tabular-nums"
                              style={{ color: "var(--text-muted)" }}
                            >
                              Target: {formatInrExact(goal.targetAmount)} · Due {goal.targetDate}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => startEdit(goal)}
                          className="text-[11px] font-semibold text-[#00C9F5] hover:text-[#8DEEFF] hover:underline flex-shrink-0"
                        >
                          Edit
                        </button>
                      </div>

                      <div className="progress-track">
                        <div
                          className="progress-fill bg-gradient-to-r from-[#087BEE] to-[#00C9F5]"
                          style={{ width: `${Math.min(goal.progressPct, 100)}%` }}
                        />
                      </div>

                      <div
                        className="flex justify-between text-[11px] tabular-nums"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <span>Saved: {formatInrCompact(goal.currentAmount)}</span>
                        <span className="font-bold text-[#8DEEFF]">
                          {goal.progressPct}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

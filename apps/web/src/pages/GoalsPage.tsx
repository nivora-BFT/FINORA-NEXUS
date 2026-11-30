import { useCallback, useEffect, useState } from "react";
import type { FinancialGoal } from "@finora/shared";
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

    setCreating(true);
    try {
      await createGoal({
        name: name.trim(),
        icon: icon.trim() || "🎯",
        targetAmount: targetNum,
        currentAmount: currentNum,
        targetDate,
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
        <div className="h-32 rounded-2xl bg-gray-200/70" />
        <div className="h-64 rounded-2xl bg-gray-200/70" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="glass-card p-8 text-center max-w-lg mx-auto mt-10">
        <p className="text-base font-bold text-gray-900">Unable to load goals</p>
        <p className="text-xs text-gray-500 mt-1 mb-4">{error}</p>
        <button onClick={() => void loadGoals()} className="btn-primary text-xs">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {feedback && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Create Goal Form */}
        <div className="lg:col-span-2 glass-card p-6">
          <h2 className="text-sm font-bold text-gray-900 mb-4">
            Create Financial Goal
          </h2>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-3.5">
            <div>
              <label htmlFor="goal-name" className="block text-[11px] font-semibold text-gray-600 mb-1">
                Goal Name
              </label>
              <input
                id="goal-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Child Education Fund"
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="goal-icon" className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Icon
                </label>
                <input
                  id="goal-icon"
                  type="text"
                  value={icon}
                  onChange={(e) => setIcon(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900"
                />
              </div>
              <div className="col-span-2">
                <label htmlFor="goal-date" className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Target Date
                </label>
                <input
                  id="goal-date"
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="goal-target" className="block text-[11px] font-semibold text-gray-600 mb-1">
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
                  className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900"
                />
              </div>
              <div>
                <label htmlFor="goal-current" className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Current Amount (₹)
                </label>
                <input
                  id="goal-current"
                  type="number"
                  min="0"
                  step="any"
                  value={currentAmount}
                  onChange={(e) => setCurrentAmount(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900"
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
        <div className="lg:col-span-3 space-y-4">
          {editingGoal && (
            <div className="glass-card p-6 border-2 border-finora-blue/40">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-gray-900">
                  Edit Goal: {editingGoal.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingGoal(null)}
                  className="text-xs text-gray-500 hover:text-gray-800"
                >
                  Close
                </button>
              </div>
              <form onSubmit={(e) => void handleSaveEdit(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs"
                  aria-label="Edit goal name"
                />
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as FinancialGoal["status"])}
                  className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs"
                  aria-label="Edit goal status"
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="completed">Completed</option>
                </select>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={editTarget}
                  onChange={(e) => setEditTarget(e.target.value)}
                  className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs"
                  aria-label="Edit target amount"
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={editCurrent}
                  onChange={(e) => setEditCurrent(e.target.value)}
                  className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs"
                  aria-label="Edit current amount"
                />
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs"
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
              <h2 className="text-sm font-bold text-gray-900">
                Persisted Financial Goals
              </h2>
              <span className="text-[11px] text-gray-500">{goals.length} goals</span>
            </div>

            {goals.length === 0 ? (
              <p className="text-xs text-gray-500 py-8 text-center">
                No financial goals yet. Create your first goal on the left.
              </p>
            ) : (
              <div className="space-y-4">
                {goals.map((goal) => (
                  <div
                    key={goal.id}
                    className="rounded-xl border border-gray-200/80 bg-white/60 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="text-xl">{goal.icon}</span>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-bold text-gray-900">
                              {goal.name}
                            </p>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 uppercase font-semibold">
                              {goal.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-500">
                            Target: {formatInrExact(goal.targetAmount)} · Due {goal.targetDate}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => startEdit(goal)}
                        className="text-[11px] font-semibold text-finora-blue hover:underline"
                      >
                        Edit
                      </button>
                    </div>

                    <div className="progress-track">
                      <div
                        className="progress-fill bg-gradient-to-r from-finora-emerald to-finora-blue"
                        style={{ width: `${Math.min(goal.progressPct, 100)}%` }}
                      />
                    </div>

                    <div className="flex justify-between text-[11px] text-gray-600">
                      <span>Saved: {formatInrCompact(goal.currentAmount)}</span>
                      <span className="font-bold text-finora-emerald">
                        {goal.progressPct}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

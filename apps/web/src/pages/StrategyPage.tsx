import { useCallback, useEffect, useState } from "react";
import type { StrategyProposalDto } from "@finora/shared";
import {
  fetchStrategyArchitect,
  formatInrExact,
  runGoalPlan,
  saveStrategyProposal,
} from "../lib/api";

export function StrategyPage() {
  const [architect, setArchitect] = useState<{
    excludedAssetClasses: string[];
    models: {
      modelType: "strategic" | "min_variance" | "risk_parity";
      title: string;
      description: string;
      weights: { assetClass: string; weightPct: number }[];
      assumptions: string[];
    }[];
    proposals: StrategyProposalDto[];
  } | null>(null);

  const [currentAmount, setCurrentAmount] = useState("500000");
  const [targetAmount, setTargetAmount] = useState("2500000");
  const [monthlySip, setMonthlySip] = useState("15000");
  const [years, setYears] = useState("8");
  const [inflationPct, setInflationPct] = useState("6");
  const [planResult, setPlanResult] = useState<Awaited<ReturnType<typeof runGoalPlan>> | null>(
    null,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setArchitect(await fetchStrategyArchitect());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCalculatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runGoalPlan({
      currentAmountInr: Number(currentAmount) || 0,
      targetAmountInr: Math.max(1, Number(targetAmount) || 1),
      monthlyContributionInr: Number(monthlySip) || 0,
      years: Math.max(1, Number(years) || 1),
      annualInflationRate: (Number(inflationPct) || 0) / 100,
    });
    setPlanResult(res);
  };

  const handlePropose = async (
    modelType: "strategic" | "min_variance" | "risk_parity",
    approve: boolean,
  ) => {
    const saved = await saveStrategyProposal({ modelType, approve });
    setMessage(`${saved.status}: ${saved.title}`);
    await load();
  };

  if (loading) {
    return <div className="h-72 rounded-2xl bg-gray-200/70 animate-pulse" aria-busy="true" />;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          {message}
        </div>
      )}

      {/* Goal Projection & Shortfall Simulator */}
      <div className="glass-card p-6 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-gray-900">
            Deterministic Goal Projection & Shortfall Analyzer
          </h2>
          <p className="text-[11px] text-gray-500">
            Inflation-adjusted multi-scenario projections (Conservative 6% · Base 10% · Optimistic 13% — illustrative, not guaranteed).
          </p>
        </div>

        <form
          onSubmit={(e) => void handleCalculatePlan(e)}
          className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs items-end"
        >
          <div>
            <label className="block text-[10px] font-semibold text-gray-500 mb-1">
              Current Saved (₹)
            </label>
            <input
              type="number"
              value={currentAmount}
              onChange={(e) => setCurrentAmount(e.target.value)}
              className="w-full rounded-xl border border-gray-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-gray-500 mb-1">
              Today's Target (₹)
            </label>
            <input
              type="number"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              className="w-full rounded-xl border border-gray-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-gray-500 mb-1">
              Monthly SIP (₹)
            </label>
            <input
              type="number"
              value={monthlySip}
              onChange={(e) => setMonthlySip(e.target.value)}
              className="w-full rounded-xl border border-gray-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-gray-500 mb-1">
              Years
            </label>
            <input
              type="number"
              min="1"
              max="60"
              value={years}
              onChange={(e) => setYears(e.target.value)}
              className="w-full rounded-xl border border-gray-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-gray-500 mb-1">
              Inflation (% p.a.)
            </label>
            <input
              type="number"
              step="0.5"
              value={inflationPct}
              onChange={(e) => setInflationPct(e.target.value)}
              className="w-full rounded-xl border border-gray-200 px-3 py-2"
            />
          </div>
          <button type="submit" className="btn-primary text-xs py-2">
            Simulate
          </button>
        </form>

        {planResult && (
          <div className="space-y-3 pt-2">
            <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3 flex flex-wrap gap-6 text-xs">
              <span>
                Inflation-Adjusted Target:{" "}
                <strong>{formatInrExact(planResult.inflationAdjustedTargetInr)}</strong>
              </span>
              <span>
                Required Monthly SIP (Base 10%):{" "}
                <strong>{formatInrExact(planResult.requiredMonthlySipBaseInr)}/mo</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {planResult.scenarios.map((s) => (
                <div key={s.label} className="rounded-xl border border-gray-200 p-3 text-xs">
                  <div className="flex justify-between font-bold">
                    <span>
                      {s.label} ({s.annualReturnPct}%)
                    </span>
                    <span className={s.onTrack ? "text-finora-emerald" : "text-amber-600"}>
                      {s.onTrack ? "On Track" : "Shortfall"}
                    </span>
                  </div>
                  <p className="text-sm font-extrabold mt-1">
                    {formatInrExact(s.projectedValueInr)}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    {s.onTrack
                      ? `Surplus: ${formatInrExact(s.surplusInr)}`
                      : `Shortfall: ${formatInrExact(s.shortfallInr)}`}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Portfolio Architect Models */}
      {architect && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {architect.models.map((m) => (
            <div key={m.modelType} className="glass-card p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-gray-900">{m.title}</h3>
                  <p className="text-[11px] text-gray-500 mt-1">{m.description}</p>
                </div>

                <div className="space-y-1.5">
                  {m.weights.map((w) => (
                    <div key={w.assetClass} className="flex justify-between text-xs">
                      <span className="uppercase text-gray-600">
                        {w.assetClass.replace("_", " ")}
                      </span>
                      <span className="font-bold text-gray-900">{w.weightPct}%</span>
                    </div>
                  ))}
                </div>

                <ul className="text-[10px] text-gray-500 list-disc pl-4 space-y-0.5">
                  {m.assumptions.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => void handlePropose(m.modelType, false)}
                  className="flex-1 btn-secondary text-[11px] py-2"
                >
                  Save Proposal
                </button>
                <button
                  type="button"
                  onClick={() => void handlePropose(m.modelType, true)}
                  className="flex-1 btn-primary text-[11px] py-2"
                >
                  Approve
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import type { InvestorProfileAuditItem, InvestorProfileDto } from "@finora/shared";
import {
  fetchInvestorProfile,
  fetchInvestorProfileAudits,
  formatInrExact,
  updateInvestorProfile,
} from "../lib/api";

const STEPS = [
  "1. Personal & Horizon",
  "2. Income & Balance Sheet",
  "3. Risk Tolerance",
  "4. Preferences & Consents",
  "5. Profile Summary",
];

const ASSET_OPTIONS = ["equity", "mutual_fund", "bonds", "gold", "ppf", "nps", "fixed_deposit"];

export function OnboardingPage() {
  const [profile, setProfile] = useState<InvestorProfileDto | null>(null);
  const [audits, setAudits] = useState<InvestorProfileAuditItem[]>([]);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Form states (nullable where unentered — never inferred)
  const [fullName, setFullName] = useState("");
  const [residencyCountry, setResidencyCountry] = useState("India");
  const [experienceLevel, setExperienceLevel] = useState<string>("");
  const [horizonYears, setHorizonYears] = useState<string>("");
  const [dependantsCount, setDependantsCount] = useState<string>("");
  const [emergencyMonths, setEmergencyMonths] = useState<string>("");

  const [monthlyIncome, setMonthlyIncome] = useState<string>("");
  const [monthlyExpenses, setMonthlyExpenses] = useState<string>("");
  const [monthlySavings, setMonthlySavings] = useState<string>("");
  const [totalAssets, setTotalAssets] = useState<string>("");
  const [totalLiabilities, setTotalLiabilities] = useState<string>("");

  const [q1, setQ1] = useState<number>(2);
  const [q2, setQ2] = useState<number>(2);
  const [q3, setQ3] = useState<number>(2);

  const [excluded, setExcluded] = useState<string[]>([]);
  const [preferred, setPreferred] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [consentData, setConsentData] = useState(false);
  const [consentDisclaimer, setConsentDisclaimer] = useState(false);

  const hydrateForm = (p: InvestorProfileDto) => {
    setFullName(p.fullName);
    setResidencyCountry(p.residencyCountry);
    setExperienceLevel(p.experienceLevel ?? "");
    setHorizonYears(p.horizonYears !== null ? String(p.horizonYears) : "");
    setDependantsCount(p.dependantsCount !== null ? String(p.dependantsCount) : "");
    setEmergencyMonths(
      p.emergencyMonthsRequired !== null ? String(p.emergencyMonthsRequired) : "",
    );
    setMonthlyIncome(p.monthlyIncomeInr !== null ? String(p.monthlyIncomeInr) : "");
    setMonthlyExpenses(p.monthlyExpensesInr !== null ? String(p.monthlyExpensesInr) : "");
    setMonthlySavings(p.monthlySavingsInr !== null ? String(p.monthlySavingsInr) : "");
    setTotalAssets(p.totalAssetsInr !== null ? String(p.totalAssetsInr) : "");
    setTotalLiabilities(
      p.totalLiabilitiesInr !== null ? String(p.totalLiabilitiesInr) : "",
    );
    setExcluded(p.excludedAssetClasses);
    setPreferred(p.preferredAssetClasses);
    setNotes(p.notes ?? "");
    setConsentData(p.consentDataProcessing);
    setConsentDisclaimer(p.consentDisclaimerAck);
    setStep(p.onboardingStep || 1);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, a] = await Promise.all([
        fetchInvestorProfile(),
        fetchInvestorProfileAudits(),
      ]);
      setProfile(p);
      setAudits(a);
      hydrateForm(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load investor profile");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toNumOrNull = (val: string) => (val.trim() === "" ? null : Number(val));

  const saveStep = async (nextStep: number, markCompleted = false) => {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const toleranceScore = Math.round(((q1 + q2 + q3) / 9) * 100);
      const payload: Record<string, unknown> = {
        fullName: fullName.trim() || undefined,
        residencyCountry: residencyCountry.trim() || "India",
        experienceLevel: experienceLevel || null,
        horizonYears: toNumOrNull(horizonYears),
        dependantsCount: toNumOrNull(dependantsCount),
        emergencyMonthsRequired: toNumOrNull(emergencyMonths),
        monthlyIncomeInr: toNumOrNull(monthlyIncome),
        monthlyExpensesInr: toNumOrNull(monthlyExpenses),
        monthlySavingsInr: toNumOrNull(monthlySavings),
        totalAssetsInr: toNumOrNull(totalAssets),
        totalLiabilitiesInr: toNumOrNull(totalLiabilities),
        ...(step === 3 || markCompleted ? { riskToleranceScore: toleranceScore } : {}),
        excludedAssetClasses: excluded,
        preferredAssetClasses: preferred,
        notes: notes.trim() || null,
        consentDataProcessing: consentData,
        consentDisclaimerAck: consentDisclaimer,
        onboardingStep: nextStep,
        ...(markCompleted ? { onboardingCompleted: true } : {}),
      };

      const updated = await updateInvestorProfile(payload);
      setProfile(updated);
      setAudits(await fetchInvestorProfileAudits());
      setStep(nextStep);
      setMessage(
        markCompleted
          ? "Onboarding completed and saved to PostgreSQL."
          : `Progress saved (Step ${nextStep}).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-72 rounded-2xl bg-gray-200/70 animate-pulse" aria-busy="true" />;
  }

  return (
    <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
      {/* Stepper */}
      <div className="glass-card p-4 flex flex-wrap gap-2">
        {STEPS.map((label, idx) => {
          const num = idx + 1;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setStep(num)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                step === num
                  ? "bg-finora-blue text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Step Content */}
      <div className="glass-card p-6 space-y-5">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-sm font-bold text-gray-900">Personal & Horizon</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-600 mb-1">Full Name</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-600 mb-1">Residency</label>
                <input
                  value={residencyCountry}
                  onChange={(e) => setResidencyCountry(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-600 mb-1">
                  Investment Experience
                </label>
                <select
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2 bg-white"
                >
                  <option value="">Not specified</option>
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="experienced">Experienced</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-gray-600 mb-1">
                  Investment Horizon (Years)
                </label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={horizonYears}
                  onChange={(e) => setHorizonYears(e.target.value)}
                  placeholder="e.g. 10"
                  className="w-full rounded-xl border border-gray-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-600 mb-1">Dependants</label>
                <input
                  type="number"
                  min="0"
                  max="20"
                  value={dependantsCount}
                  onChange={(e) => setDependantsCount(e.target.value)}
                  placeholder="e.g. 2"
                  className="w-full rounded-xl border border-gray-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-600 mb-1">
                  Emergency Liquidity Reserve (Months)
                </label>
                <input
                  type="number"
                  min="0"
                  max="36"
                  value={emergencyMonths}
                  onChange={(e) => setEmergencyMonths(e.target.value)}
                  placeholder="e.g. 6"
                  className="w-full rounded-xl border border-gray-200 px-3 py-2"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveStep(2)}
                className="btn-primary text-xs"
              >
                Save & Continue →
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-sm font-bold text-gray-900">
              Income, Expenses & Balance Sheet (Never Inferred)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-600 mb-1">
                  Monthly Income (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={monthlyIncome}
                  onChange={(e) => setMonthlyIncome(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-600 mb-1">
                  Monthly Expenses (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={monthlyExpenses}
                  onChange={(e) => setMonthlyExpenses(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-600 mb-1">
                  Monthly Savings (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={monthlySavings}
                  onChange={(e) => setMonthlySavings(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-600 mb-1">
                  Total Assets (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={totalAssets}
                  onChange={(e) => setTotalAssets(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-600 mb-1">
                  Total Liabilities (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={totalLiabilities}
                  onChange={(e) => setTotalLiabilities(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2"
                />
              </div>
            </div>
            <div className="flex justify-between">
              <button type="button" onClick={() => setStep(1)} className="btn-secondary text-xs">
                ← Back
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveStep(3)}
                className="btn-primary text-xs"
              >
                Save & Continue →
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4 text-xs">
            <h2 className="text-sm font-bold text-gray-900">
              Risk Tolerance Questionnaire (Separate from Financial Risk Capacity)
            </h2>
            <div className="space-y-3">
              <div>
                <p className="font-semibold text-gray-700 mb-1">
                  1. If your portfolio dropped 15% in a market downturn, what would you do?
                </p>
                <select
                  value={q1}
                  onChange={(e) => setQ1(Number(e.target.value))}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2 bg-white"
                >
                  <option value={1}>Sell everything to prevent further loss</option>
                  <option value={2}>Hold steady and wait for recovery</option>
                  <option value={3}>Invest additional capital at lower prices</option>
                </select>
              </div>
              <div>
                <p className="font-semibold text-gray-700 mb-1">
                  2. What is your primary investment priority?
                </p>
                <select
                  value={q2}
                  onChange={(e) => setQ2(Number(e.target.value))}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2 bg-white"
                >
                  <option value={1}>Capital preservation with minimal fluctuations</option>
                  <option value={2}>Balanced growth and stability</option>
                  <option value={3}>Long-term wealth maximization</option>
                </select>
              </div>
              <div>
                <p className="font-semibold text-gray-700 mb-1">
                  3. How comfortable are you with equity market volatility?
                </p>
                <select
                  value={q3}
                  onChange={(e) => setQ3(Number(e.target.value))}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2 bg-white"
                >
                  <option value={1}>Low comfort</option>
                  <option value={2}>Moderate comfort</option>
                  <option value={3}>High comfort</option>
                </select>
              </div>
            </div>
            <div className="flex justify-between">
              <button type="button" onClick={() => setStep(2)} className="btn-secondary text-xs">
                ← Back
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveStep(4)}
                className="btn-primary text-xs"
              >
                Save & Continue →
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4 text-xs">
            <h2 className="text-sm font-bold text-gray-900">
              Preferences, Restrictions & Consents
            </h2>
            <div>
              <p className="font-semibold text-gray-700 mb-1.5">Preferred Asset Classes</p>
              <div className="flex flex-wrap gap-2">
                {ASSET_OPTIONS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() =>
                      setPreferred((prev) =>
                        prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a],
                      )
                    }
                    className={`px-3 py-1 rounded-full border uppercase text-[10px] font-semibold ${
                      preferred.includes(a)
                        ? "bg-emerald-50 border-finora-emerald text-finora-emerald"
                        : "bg-white border-gray-200 text-gray-600"
                    }`}
                  >
                    {a.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="font-semibold text-gray-700 mb-1.5">Excluded / Restricted Assets</p>
              <div className="flex flex-wrap gap-2">
                {ASSET_OPTIONS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() =>
                      setExcluded((prev) =>
                        prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a],
                      )
                    }
                    className={`px-3 py-1 rounded-full border uppercase text-[10px] font-semibold ${
                      excluded.includes(a)
                        ? "bg-red-50 border-red-400 text-red-600"
                        : "bg-white border-gray-200 text-gray-600"
                    }`}
                  >
                    {a.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-gray-600 mb-1">Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2"
              />
            </div>

            <div className="space-y-2 rounded-xl bg-gray-50 border border-gray-200 p-3">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentData}
                  onChange={(e) => setConsentData(e.target.checked)}
                />
                <span>
                  I consent to storing my profile locally in PostgreSQL for paper-portfolio
                  planning.
                </span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentDisclaimer}
                  onChange={(e) => setConsentDisclaimer(e.target.checked)}
                />
                <span>
                  I acknowledge Finora is an educational/paper-trading tool and does not
                  provide SEBI-registered suitability certification or investment advice.
                </span>
              </label>
            </div>

            <div className="flex justify-between">
              <button type="button" onClick={() => setStep(3)} className="btn-secondary text-xs">
                ← Back
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveStep(5, true)}
                className="btn-primary text-xs"
              >
                Complete & View Summary →
              </button>
            </div>
          </div>
        )}

        {step === 5 && profile && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-gray-900">
                Transparent Investor Profile Summary
              </h2>
              <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                Educational Only — Not Regulatory Suitability Certification
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-gray-200 p-4 space-y-1.5">
                <p className="font-bold text-gray-900">Risk Tolerance (Questionnaire)</p>
                <p className="text-lg font-extrabold text-finora-blue">
                  {profile.riskToleranceScore !== null
                    ? `${profile.riskToleranceScore}/100 (${profile.riskToleranceBand})`
                    : "Not completed"}
                </p>
                <p className="text-[11px] text-gray-500">
                  Reflects psychological comfort with market fluctuations.
                </p>
              </div>

              <div className="rounded-xl border border-gray-200 p-4 space-y-1.5">
                <p className="font-bold text-gray-900">
                  Financial Risk Capacity (Deterministic)
                </p>
                <p className="text-lg font-extrabold text-finora-emerald">
                  {profile.riskCapacityScore !== null
                    ? `${profile.riskCapacityScore}/100 (${profile.riskCapacityBand})`
                    : "Insufficient data"}
                </p>
                <ul className="text-[11px] text-gray-600 list-disc pl-4">
                  {profile.riskCapacityFactors.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="rounded-xl bg-gray-50 border border-gray-200 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <p className="text-gray-500">Monthly Income</p>
                <p className="font-bold">
                  {profile.monthlyIncomeInr !== null
                    ? formatInrExact(profile.monthlyIncomeInr)
                    : "Not provided"}
                </p>
              </div>
              <div>
                <p className="text-gray-500">Monthly Expenses</p>
                <p className="font-bold">
                  {profile.monthlyExpensesInr !== null
                    ? formatInrExact(profile.monthlyExpensesInr)
                    : "Not provided"}
                </p>
              </div>
              <div>
                <p className="text-gray-500">Total Assets</p>
                <p className="font-bold">
                  {profile.totalAssetsInr !== null
                    ? formatInrExact(profile.totalAssetsInr)
                    : "Not provided"}
                </p>
              </div>
              <div>
                <p className="text-gray-500">Consents</p>
                <p className="font-bold">
                  {profile.consentTimestamp
                    ? `Recorded ${new Date(profile.consentTimestamp).toLocaleDateString("en-IN")}`
                    : "Pending"}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Audit History */}
      <div className="glass-card p-6 space-y-3">
        <h3 className="text-sm font-bold text-gray-900">Profile Change Audit Trail</h3>
        {audits.length === 0 ? (
          <p className="text-xs text-gray-500">No profile changes recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {audits.slice(0, 8).map((a) => (
              <div
                key={a.id}
                className="flex justify-between items-center text-xs border-b border-gray-100 pb-2 last:border-0"
              >
                <span className="text-gray-700">{a.changeSummary}</span>
                <span className="text-[10px] text-gray-400">
                  {new Date(a.createdAt).toLocaleString("en-IN")}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

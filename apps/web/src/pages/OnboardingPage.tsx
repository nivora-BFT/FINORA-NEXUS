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
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                step === num
                  ? "bg-[#087BEE] text-white border-[#00C9F5] shadow-sm"
                  : "hover:border-[#00C9F5]/40"
              }`}
              style={
                step === num
                  ? undefined
                  : {
                      background: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }
              }
            >
              {label}
            </button>
          );
        })}
      </div>

      {message && (
        <div
          role="status"
          className="rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-4 py-3 text-xs text-emerald-200"
        >
          {message}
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

      {/* Step Content */}
      <div className="glass-card p-6 space-y-5">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
              Personal &amp; Horizon
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
                  Full Name
                </label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5]"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
                  Residency
                </label>
                <input
                  value={residencyCountry}
                  onChange={(e) => setResidencyCountry(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5]"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
                  Investment Experience
                </label>
                <select
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5]"
                  style={inputStyle}
                >
                  <option value="">Not specified</option>
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="experienced">Experienced</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
                  Investment Horizon (Years)
                </label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={horizonYears}
                  onChange={(e) => setHorizonYears(e.target.value)}
                  placeholder="e.g. 10"
                  className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
                  Dependants
                </label>
                <input
                  type="number"
                  min="0"
                  max="20"
                  value={dependantsCount}
                  onChange={(e) => setDependantsCount(e.target.value)}
                  placeholder="e.g. 2"
                  className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
                  Emergency Liquidity Reserve (Months)
                </label>
                <input
                  type="number"
                  min="0"
                  max="36"
                  value={emergencyMonths}
                  onChange={(e) => setEmergencyMonths(e.target.value)}
                  placeholder="e.g. 6"
                  className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveStep(2)}
                className="btn-primary text-xs disabled:opacity-50"
              >
                Save &amp; Continue →
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
              Income, Expenses &amp; Balance Sheet (Never Inferred)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
                  Monthly Income (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={monthlyIncome}
                  onChange={(e) => setMonthlyIncome(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
                  Monthly Expenses (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={monthlyExpenses}
                  onChange={(e) => setMonthlyExpenses(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
                  Monthly Savings (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={monthlySavings}
                  onChange={(e) => setMonthlySavings(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
                  Total Assets (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={totalAssets}
                  onChange={(e) => setTotalAssets(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
                  Total Liabilities (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={totalLiabilities}
                  onChange={(e) => setTotalLiabilities(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5] tabular-nums"
                  style={inputStyle}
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
                className="btn-primary text-xs disabled:opacity-50"
              >
                Save &amp; Continue →
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4 text-xs">
            <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
              Risk Tolerance Questionnaire (Separate from Financial Risk Capacity)
            </h2>
            <div className="space-y-3">
              <div>
                <p className="font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>
                  1. If your portfolio dropped 15% in a market downturn, what would you do?
                </p>
                <select
                  value={q1}
                  onChange={(e) => setQ1(Number(e.target.value))}
                  className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5]"
                  style={inputStyle}
                >
                  <option value={1}>Sell everything to prevent further loss</option>
                  <option value={2}>Hold steady and wait for recovery</option>
                  <option value={3}>Invest additional capital at lower prices</option>
                </select>
              </div>
              <div>
                <p className="font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>
                  2. What is your primary investment priority?
                </p>
                <select
                  value={q2}
                  onChange={(e) => setQ2(Number(e.target.value))}
                  className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5]"
                  style={inputStyle}
                >
                  <option value={1}>Capital preservation with minimal fluctuations</option>
                  <option value={2}>Balanced growth and stability</option>
                  <option value={3}>Long-term wealth maximization</option>
                </select>
              </div>
              <div>
                <p className="font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>
                  3. How comfortable are you with equity market volatility?
                </p>
                <select
                  value={q3}
                  onChange={(e) => setQ3(Number(e.target.value))}
                  className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5]"
                  style={inputStyle}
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
                className="btn-primary text-xs disabled:opacity-50"
              >
                Save &amp; Continue →
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4 text-xs">
            <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
              Preferences, Restrictions &amp; Consents
            </h2>
            <div>
              <p className="font-semibold mb-1.5" style={{ color: "var(--text-secondary)" }}>
                Preferred Asset Classes
              </p>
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
                    className={`px-3 py-1 rounded-full border uppercase text-[10px] font-semibold transition-colors ${
                      preferred.includes(a)
                        ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-300"
                        : "hover:border-[#00C9F5]/40"
                    }`}
                    style={
                      preferred.includes(a)
                        ? undefined
                        : {
                            background: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-muted)",
                          }
                    }
                  >
                    {a.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="font-semibold mb-1.5" style={{ color: "var(--text-secondary)" }}>
                Excluded / Restricted Assets
              </p>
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
                    className={`px-3 py-1 rounded-full border uppercase text-[10px] font-semibold transition-colors ${
                      excluded.includes(a)
                        ? "bg-rose-500/15 border-rose-400/50 text-rose-300"
                        : "hover:border-[#00C9F5]/40"
                    }`}
                    style={
                      excluded.includes(a)
                        ? undefined
                        : {
                            background: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-muted)",
                          }
                    }
                  >
                    {a.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
                Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 outline-none focus:border-[#00C9F5]"
                style={inputStyle}
              />
            </div>

            <div
              className="space-y-2 rounded-xl border p-3.5"
              style={{
                background: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentData}
                  onChange={(e) => setConsentData(e.target.checked)}
                  className="mt-0.5 accent-[#00C9F5]"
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
                  className="mt-0.5 accent-[#00C9F5]"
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
                className="btn-primary text-xs disabled:opacity-50"
              >
                Complete &amp; View Summary →
              </button>
            </div>
          </div>
        )}

        {step === 5 && profile && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                Transparent Investor Profile Summary
              </h2>
              <span className="px-2.5 py-1 rounded-full bg-[#F5B928]/14 border border-[#F5B928]/35 text-[#FFD86B] text-[10px] font-semibold">
                Educational Only — Not Regulatory Suitability Certification
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div
                className="rounded-xl border p-4 space-y-1.5"
                style={{
                  background: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <p className="font-bold" style={{ color: "var(--text-primary)" }}>
                  Risk Tolerance (Questionnaire)
                </p>
                <p className="text-lg font-extrabold text-[#8DEEFF] tabular-nums">
                  {profile.riskToleranceScore !== null
                    ? `${profile.riskToleranceScore}/100 (${profile.riskToleranceBand})`
                    : "Not completed"}
                </p>
                <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  Reflects psychological comfort with market fluctuations.
                </p>
              </div>

              <div
                className="rounded-xl border p-4 space-y-1.5"
                style={{
                  background: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <p className="font-bold" style={{ color: "var(--text-primary)" }}>
                  Financial Risk Capacity (Deterministic)
                </p>
                <p className="text-lg font-extrabold text-emerald-300 tabular-nums">
                  {profile.riskCapacityScore !== null
                    ? `${profile.riskCapacityScore}/100 (${profile.riskCapacityBand})`
                    : "Insufficient data"}
                </p>
                <ul className="text-[11px] list-disc pl-4" style={{ color: "var(--text-muted)" }}>
                  {profile.riskCapacityFactors.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div
              className="rounded-xl border p-4 grid grid-cols-2 sm:grid-cols-4 gap-3"
              style={{
                background: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div>
                <p style={{ color: "var(--text-muted)" }}>Monthly Income</p>
                <p className="font-bold tabular-nums mt-0.5" style={{ color: "var(--text-primary)" }}>
                  {profile.monthlyIncomeInr !== null
                    ? formatInrExact(profile.monthlyIncomeInr)
                    : "Not provided"}
                </p>
              </div>
              <div>
                <p style={{ color: "var(--text-muted)" }}>Monthly Expenses</p>
                <p className="font-bold tabular-nums mt-0.5" style={{ color: "var(--text-primary)" }}>
                  {profile.monthlyExpensesInr !== null
                    ? formatInrExact(profile.monthlyExpensesInr)
                    : "Not provided"}
                </p>
              </div>
              <div>
                <p style={{ color: "var(--text-muted)" }}>Total Assets</p>
                <p className="font-bold tabular-nums mt-0.5" style={{ color: "var(--text-primary)" }}>
                  {profile.totalAssetsInr !== null
                    ? formatInrExact(profile.totalAssetsInr)
                    : "Not provided"}
                </p>
              </div>
              <div>
                <p style={{ color: "var(--text-muted)" }}>Consents</p>
                <p className="font-bold tabular-nums mt-0.5" style={{ color: "var(--text-primary)" }}>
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
        <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
          Profile Change Audit Trail
        </h3>
        {audits.length === 0 ? (
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            No profile changes recorded yet.
          </p>
        ) : (
          <div className="space-y-2">
            {audits.slice(0, 8).map((a) => (
              <div
                key={a.id}
                className="flex justify-between items-center gap-2 text-xs border-b pb-2 last:border-0"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <span style={{ color: "var(--text-secondary)" }}>{a.changeSummary}</span>
                <span className="text-[10px] tabular-nums flex-shrink-0" style={{ color: "var(--text-muted)" }}>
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

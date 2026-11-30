// ── Deterministic Risk Capacity & Profile Assessment ──
// Separates psychological Risk Tolerance (questionnaire) from financial Risk Capacity.
// Never infers missing financial details; returns null if required inputs are missing.

export interface RiskCapacityInput {
  monthlyIncomeInr: number | null;
  monthlyExpensesInr: number | null;
  totalAssetsInr: number | null;
  totalLiabilitiesInr: number | null;
  dependantsCount: number | null;
  horizonYears: number | null;
}

export interface RiskCapacityResult {
  score: number | null; // 0-100
  band: "low" | "moderate" | "high" | "insufficient_data";
  savingsRatePct: number | null;
  debtToAssetRatio: number | null;
  factors: string[];
}

export function computeRiskCapacity(input: RiskCapacityInput): RiskCapacityResult {
  const {
    monthlyIncomeInr,
    monthlyExpensesInr,
    totalAssetsInr,
    totalLiabilitiesInr,
    dependantsCount,
    horizonYears,
  } = input;

  if (
    monthlyIncomeInr === null ||
    monthlyExpensesInr === null ||
    totalAssetsInr === null ||
    totalLiabilitiesInr === null ||
    horizonYears === null
  ) {
    return {
      score: null,
      band: "insufficient_data",
      savingsRatePct: null,
      debtToAssetRatio: null,
      factors: ["Complete income, expenses, assets, liabilities, and horizon to compute capacity."],
    };
  }

  let score = 50;
  const factors: string[] = [];

  const savingsRatePct =
    monthlyIncomeInr > 0
      ? ((monthlyIncomeInr - monthlyExpensesInr) / monthlyIncomeInr) * 100
      : 0;

  if (savingsRatePct >= 30) {
    score += 15;
    factors.push(`Strong monthly savings rate (${savingsRatePct.toFixed(1)}%)`);
  } else if (savingsRatePct >= 15) {
    score += 5;
    factors.push(`Moderate monthly savings rate (${savingsRatePct.toFixed(1)}%)`);
  } else {
    score -= 15;
    factors.push(`Low or negative monthly savings rate (${savingsRatePct.toFixed(1)}%)`);
  }

  const debtToAssetRatio =
    totalAssetsInr > 0 ? totalLiabilitiesInr / totalAssetsInr : totalLiabilitiesInr > 0 ? 1 : 0;

  if (debtToAssetRatio <= 0.2) {
    score += 15;
    factors.push(`Low debt-to-asset ratio (${(debtToAssetRatio * 100).toFixed(1)}%)`);
  } else if (debtToAssetRatio <= 0.5) {
    score += 0;
    factors.push(`Moderate debt-to-asset ratio (${(debtToAssetRatio * 100).toFixed(1)}%)`);
  } else {
    score -= 15;
    factors.push(`Elevated debt-to-asset ratio (${(debtToAssetRatio * 100).toFixed(1)}%)`);
  }

  if (horizonYears >= 10) {
    score += 15;
    factors.push(`Long investment horizon (${horizonYears} years)`);
  } else if (horizonYears >= 5) {
    score += 5;
    factors.push(`Medium investment horizon (${horizonYears} years)`);
  } else {
    score -= 15;
    factors.push(`Short investment horizon (${horizonYears} years)`);
  }

  if (dependantsCount !== null && dependantsCount >= 3) {
    score -= 5;
    factors.push(`Higher dependant obligations (${dependantsCount} dependants)`);
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const band = clamped >= 70 ? "high" : clamped >= 40 ? "moderate" : "low";

  return {
    score: clamped,
    band,
    savingsRatePct: Number(savingsRatePct.toFixed(1)),
    debtToAssetRatio: Number(debtToAssetRatio.toFixed(2)),
    factors,
  };
}

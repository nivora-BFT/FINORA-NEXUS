import { sipFutureValue } from "./returns.js";

export interface GoalScenarioResult {
  label: "Conservative" | "Base" | "Optimistic";
  annualReturnPct: number;
  projectedValueInr: number;
  shortfallInr: number;
  surplusInr: number;
  onTrack: boolean;
}

export interface GoalPlanResult {
  inflationAdjustedTargetInr: number;
  yearsRemaining: number;
  requiredMonthlySipBaseInr: number;
  scenarios: GoalScenarioResult[];
  assumptions: string[];
}

export function inflationAdjustedTarget(
  targetInr: number,
  annualInflationRate: number,
  years: number,
): number {
  if (targetInr <= 0 || years <= 0) return Math.max(0, targetInr);
  return targetInr * Math.pow(1 + Math.max(0, annualInflationRate), years);
}

export function computeGoalPlan(params: {
  currentAmountInr: number;
  targetAmountInr: number;
  monthlyContributionInr: number;
  years: number;
  annualInflationRate: number;
}): GoalPlanResult {
  const years = Math.max(1, params.years);
  const inflatedTarget = inflationAdjustedTarget(
    params.targetAmountInr,
    params.annualInflationRate,
    years,
  );

  const scenarioRates: { label: GoalScenarioResult["label"]; rate: number }[] = [
    { label: "Conservative", rate: 0.06 },
    { label: "Base", rate: 0.1 },
    { label: "Optimistic", rate: 0.13 },
  ];

  const scenarios: GoalScenarioResult[] = scenarioRates.map(({ label, rate }) => {
    const lumpSumFv = params.currentAmountInr * Math.pow(1 + rate, years);
    const sipFv = sipFutureValue(params.monthlyContributionInr, rate, years);
    const projected = Math.round(lumpSumFv + sipFv);
    const diff = projected - Math.round(inflatedTarget);
    return {
      label,
      annualReturnPct: Number((rate * 100).toFixed(1)),
      projectedValueInr: projected,
      shortfallInr: diff < 0 ? Math.abs(diff) : 0,
      surplusInr: diff > 0 ? diff : 0,
      onTrack: diff >= 0,
    };
  });

  // Required monthly SIP at Base 10% p.a. to close any shortfall
  const baseRate = 0.1;
  const lumpSumBase = params.currentAmountInr * Math.pow(1 + baseRate, years);
  const remainingNeeded = Math.max(0, inflatedTarget - lumpSumBase);
  const unitSipFv = sipFutureValue(1, baseRate, years);
  const requiredMonthlySipBaseInr =
    unitSipFv > 0 ? Math.ceil(remainingNeeded / unitSipFv) : 0;

  return {
    inflationAdjustedTargetInr: Math.round(inflatedTarget),
    yearsRemaining: years,
    requiredMonthlySipBaseInr,
    scenarios,
    assumptions: [
      `Assumes ${(params.annualInflationRate * 100).toFixed(1)}% annual inflation.`,
      "Illustrative scenario rates (6% / 10% / 13% p.a.) are not guaranteed returns.",
    ],
  };
}

export interface StrategyAllocationModel {
  modelType: "strategic" | "min_variance" | "risk_parity";
  title: string;
  description: string;
  weights: { assetClass: string; weightPct: number }[];
  assumptions: string[];
}

const BASE_MODELS: Record<
  StrategyAllocationModel["modelType"],
  { title: string; description: string; raw: Record<string, number>; assumptions: string[] }
> = {
  strategic: {
    title: "Strategic Multi-Asset Allocation",
    description:
      "Balanced growth & stability across Indian equities, mutual funds, debt/PPF, gold, and liquidity.",
    raw: { mutual_fund: 35, equity: 15, ppf: 20, bonds: 15, gold: 10, cash: 5 },
    assumptions: [
      "Respects investor excluded asset classes and re-normalizes remaining weights to 100%.",
      "Maintains at least 5% cash liquidity when cash is not excluded.",
    ],
  },
  min_variance: {
    title: "Minimum Variance (Capital Preservation)",
    description:
      "Emphasizes lower-volatility fixed income, PPF, and liquidity buffers to dampen drawdowns.",
    raw: { bonds: 35, ppf: 30, cash: 15, gold: 10, mutual_fund: 10 },
    assumptions: [
      "Uses asset-class volatility hierarchy (fixed income < gold < equities) rather than return chasing.",
      "Proposal only — requires explicit investor approval.",
    ],
  },
  risk_parity: {
    title: "Risk Parity (Balanced Risk Contribution)",
    description:
      "Balances risk contribution across growth, defensive debt, inflation-hedging gold, and cash.",
    raw: { bonds: 30, ppf: 20, mutual_fund: 20, gold: 15, equity: 10, cash: 5 },
    assumptions: [
      "Weights are inversely scaled to illustrative asset-class volatility buckets.",
      "Historical behaviour does not guarantee future correlation or returns.",
    ],
  },
};

export function buildPortfolioArchitectModels(params: {
  excludedAssetClasses?: string[];
}): StrategyAllocationModel[] {
  const excluded = new Set(params.excludedAssetClasses ?? []);

  return (Object.keys(BASE_MODELS) as StrategyAllocationModel["modelType"][]).map(
    (modelType) => {
      const def = BASE_MODELS[modelType];
      const filtered = Object.entries(def.raw).filter(([ac]) => !excluded.has(ac));
      const source = filtered.length > 0 ? filtered : [["cash", 100] as const];
      const total = source.reduce((s, [, w]) => s + w, 0);

      // Normalize to exactly 100%
      let running = 0;
      const weights = source.map(([assetClass, w], idx) => {
        if (idx === source.length - 1) {
          return { assetClass, weightPct: Number((100 - running).toFixed(1)) };
        }
        const pct = Number(((w / total) * 100).toFixed(1));
        running += pct;
        return { assetClass, weightPct: pct };
      });

      return {
        modelType,
        title: def.title,
        description: def.description,
        weights,
        assumptions: def.assumptions,
      };
    },
  );
}

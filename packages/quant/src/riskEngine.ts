export interface RiskHoldingInput {
  ticker: string;
  assetClass: string;
  currentValue: number | null;
}

export interface StressScenarioResult {
  name: string;
  assumptions: string;
  impactInr: number;
  impactPct: number;
  postShockValueInr: number;
}

export function computeLiquidityBreakdown(
  holdings: RiskHoldingInput[],
  cashAvailable: number,
  totalValue: number,
) {
  let immediate = cashAvailable;
  let nearTerm = 0;
  let lockedOrIlliquid = 0;

  for (const h of holdings) {
    if (h.currentValue === null || !Number.isFinite(h.currentValue)) continue;
    if (["ppf", "nps", "real_estate", "fixed_deposit"].includes(h.assetClass)) {
      lockedOrIlliquid += h.currentValue;
    } else if (h.assetClass === "cash") {
      immediate += h.currentValue;
    } else {
      nearTerm += h.currentValue;
    }
  }

  const pct = (v: number) => (totalValue > 0 ? Number(((v / totalValue) * 100).toFixed(1)) : 0);
  return {
    immediateCashPct: pct(immediate),
    nearTermMarketablePct: pct(nearTerm),
    lockedOrIlliquidPct: pct(lockedOrIlliquid),
  };
}

export function runDeterministicStressTests(
  holdings: RiskHoldingInput[],
  cashAvailable: number,
  totalValue: number,
): StressScenarioResult[] {
  if (totalValue <= 0) return [];

  const scenarios: {
    name: string;
    assumptions: string;
    shocks: Record<string, number>;
  }[] = [
    {
      name: "Equity Drawdown (-20%)",
      assumptions: "Equities & equity mutual funds -20%; other assets unchanged.",
      shocks: { equity: -0.2, mutual_fund: -0.2 },
    },
    {
      name: "Interest Rate Spike (+100 bps)",
      assumptions: "Illustrative bond duration sensitivity -4%; equities -5%.",
      shocks: { bonds: -0.04, equity: -0.05, mutual_fund: -0.05 },
    },
    {
      name: "Combined Market Stress",
      assumptions: "Equities/MF -25%, Gold -10%, Bonds -3%; Cash & PPF unchanged.",
      shocks: { equity: -0.25, mutual_fund: -0.25, gold: -0.1, bonds: -0.03 },
    },
  ];

  return scenarios.map((sc) => {
    let postHoldings = 0;
    for (const h of holdings) {
      if (h.currentValue === null || !Number.isFinite(h.currentValue)) continue;
      const shock = sc.shocks[h.assetClass] ?? 0;
      postHoldings += h.currentValue * (1 + shock);
    }
    const postTotal = postHoldings + cashAvailable;
    const impactInr = Math.round(postTotal - totalValue);
    const impactPct = Number(((impactInr / totalValue) * 100).toFixed(2));
    return {
      name: sc.name,
      assumptions: sc.assumptions,
      impactInr,
      impactPct,
      postShockValueInr: Math.round(postTotal),
    };
  });
}

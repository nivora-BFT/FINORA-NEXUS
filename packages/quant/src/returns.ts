// ── Financial Return Calculations ──
// Pure functions — no side effects, no external dependencies.

/**
 * Compound Annual Growth Rate
 * @param beginValue - starting value in INR
 * @param endValue   - ending value in INR
 * @param years      - holding period in years (> 0)
 */
export function cagr(beginValue: number, endValue: number, years: number): number {
  if (beginValue <= 0 || endValue <= 0 || years <= 0) return 0;
  return Math.pow(endValue / beginValue, 1 / years) - 1;
}

/**
 * Absolute return as a decimal fraction
 */
export function absoluteReturn(invested: number, current: number): number {
  if (invested === 0) return 0;
  return (current - invested) / invested;
}

/**
 * Simple unrealized P&L
 */
export function unrealizedPnl(
  quantity: number,
  avgCost: number,
  currentPrice: number,
): { pnl: number; pnlPct: number } {
  const invested = quantity * avgCost;
  const current = quantity * currentPrice;
  const pnl = current - invested;
  const pnlPct = invested === 0 ? 0 : (pnl / invested) * 100;
  return { pnl, pnlPct };
}

/**
 * Future value of a Systematic Investment Plan (SIP)
 * @param monthlyAmount - monthly contribution in INR
 * @param annualRate    - expected annual return as decimal (e.g. 0.12 for 12%)
 * @param years         - investment duration
 */
export function sipFutureValue(
  monthlyAmount: number,
  annualRate: number,
  years: number,
): number {
  if (monthlyAmount <= 0 || years <= 0) return 0;
  const monthlyRate = annualRate / 12;
  const months = years * 12;
  if (monthlyRate === 0) return monthlyAmount * months;
  return monthlyAmount * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate);
}

/**
 * Time-Weighted Return (TWR) from an array of sub-period decimal returns.
 * Sub-periods should be split at external cash-flow dates.
 */
export function timeWeightedReturn(subPeriodReturns: number[]): number | null {
  if (subPeriodReturns.length === 0) return null;
  let compounded = 1;
  for (const r of subPeriodReturns) {
    if (!Number.isFinite(r) || r <= -1) return null;
    compounded *= 1 + r;
  }
  return compounded - 1;
}

export interface CashFlowPoint {
  date: string;   // ISO YYYY-MM-DD
  amount: number; // negative = outflow/investment, positive = inflow/ending value
}

/**
 * Money-Weighted Return (XIRR) using Newton-Raphson.
 * Returns annualized decimal rate, or null if inputs are invalid or do not converge.
 */
export function moneyWeightedReturnXirr(cashFlows: CashFlowPoint[]): number | null {
  if (cashFlows.length < 2) return null;
  const hasPositive = cashFlows.some((c) => c.amount > 0);
  const hasNegative = cashFlows.some((c) => c.amount < 0);
  if (!hasPositive || !hasNegative) return null;

  const sorted = [...cashFlows].sort((a, b) => a.date.localeCompare(b.date));
  const t0 = new Date(sorted[0].date).getTime();
  if (Number.isNaN(t0)) return null;

  const years = sorted.map((c) => {
    const t = new Date(c.date).getTime();
    return (t - t0) / (365 * 24 * 60 * 60 * 1000);
  });

  let rate = 0.1;
  for (let iter = 0; iter < 100; iter++) {
    let npv = 0;
    let dNpv = 0;
    for (let i = 0; i < sorted.length; i++) {
      const y = years[i];
      const denom = Math.pow(1 + rate, y);
      if (!Number.isFinite(denom) || denom === 0) return null;
      npv += sorted[i].amount / denom;
      if (y !== 0) {
        dNpv -= (y * sorted[i].amount) / (denom * (1 + rate));
      }
    }
    if (Math.abs(npv) < 1e-6) return rate;
    if (Math.abs(dNpv) < 1e-12) break;
    const nextRate = rate - npv / dNpv;
    if (!Number.isFinite(nextRate) || nextRate <= -0.9999) break;
    if (Math.abs(nextRate - rate) < 1e-7) return nextRate;
    rate = nextRate;
  }
  return null;
}

/**
 * Annualized volatility from periodic returns (e.g. daily returns * sqrt(252)).
 * Returns null if fewer than 2 return observations exist.
 */
export function annualizedVolatility(
  periodicReturns: number[],
  periodsPerYear = 252,
): number | null {
  if (periodicReturns.length < 2 || periodsPerYear <= 0) return null;
  const n = periodicReturns.length;
  const mean = periodicReturns.reduce((s, r) => s + r, 0) / n;
  const variance =
    periodicReturns.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / (n - 1);
  return Math.sqrt(variance) * Math.sqrt(periodsPerYear);
}

/**
 * Maximum drawdown (as a positive fraction, e.g. 0.15 = 15% drawdown) from a value series.
 * Returns null if fewer than 2 observations exist.
 */
export function maxDrawdown(values: number[]): number | null {
  if (values.length < 2) return null;
  let peak = values[0];
  let maxDd = 0;
  for (const v of values) {
    if (v > peak) peak = v;
    if (peak > 0) {
      const dd = (peak - v) / peak;
      if (dd > maxDd) maxDd = dd;
    }
  }
  return maxDd;
}

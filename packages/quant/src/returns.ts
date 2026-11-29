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

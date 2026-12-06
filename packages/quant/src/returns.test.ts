import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  cagr,
  absoluteReturn,
  unrealizedPnl,
  sipFutureValue,
  timeWeightedReturn,
  moneyWeightedReturnXirr,
  annualizedVolatility,
  maxDrawdown,
} from "./returns.ts";
import { computeAllocation, allocationDrift } from "./allocation.ts";

describe("cagr", () => {
  it("computes 10% annual growth correctly", () => {
    const result = cagr(100_000, 110_000, 1);
    assert.ok(Math.abs(result - 0.1) < 0.0001, `Expected ~0.1, got ${result}`);
  });

  it("computes multi-year CAGR", () => {
    // 100k → 200k in 5 years ≈ 14.87%
    const result = cagr(100_000, 200_000, 5);
    assert.ok(Math.abs(result - 0.1487) < 0.001, `Expected ~0.1487, got ${result}`);
  });

  it("returns 0 for invalid inputs", () => {
    assert.equal(cagr(0, 100, 1), 0);
    assert.equal(cagr(100, 0, 1), 0);
    assert.equal(cagr(100, 200, 0), 0);
  });
});

describe("absoluteReturn", () => {
  it("computes 25% return", () => {
    assert.equal(absoluteReturn(100_000, 125_000), 0.25);
  });

  it("handles zero investment", () => {
    assert.equal(absoluteReturn(0, 100), 0);
  });
});

describe("unrealizedPnl", () => {
  it("computes gain correctly", () => {
    const { pnl, pnlPct } = unrealizedPnl(10, 100, 120);
    assert.equal(pnl, 200);
    assert.equal(pnlPct, 20);
  });

  it("computes loss correctly", () => {
    const { pnl, pnlPct } = unrealizedPnl(5, 200, 180);
    assert.equal(pnl, -100);
    assert.equal(pnlPct, -10);
  });
});

describe("sipFutureValue", () => {
  it("computes SIP future value for 12% annual return over 10 years", () => {
    const fv = sipFutureValue(10_000, 0.12, 10);
    // Expected ~₹23.23 lakhs
    assert.ok(fv > 2_300_000 && fv < 2_400_000, `Expected ~23.2L, got ${fv}`);
  });

  it("handles zero rate as simple multiplication", () => {
    const fv = sipFutureValue(10_000, 0, 10);
    assert.equal(fv, 1_200_000); // 10k × 120 months
  });

  it("returns 0 for invalid inputs", () => {
    assert.equal(sipFutureValue(0, 0.12, 10), 0);
    assert.equal(sipFutureValue(10_000, 0.12, 0), 0);
  });
});

describe("computeAllocation", () => {
  it("computes percentage allocation", () => {
    const result = computeAllocation([
      { label: "Equity", value: 60_000 },
      { label: "Debt", value: 40_000 },
    ]);
    assert.equal(result[0].percentage, 60);
    assert.equal(result[1].percentage, 40);
  });

  it("handles all-zero values", () => {
    const result = computeAllocation([
      { label: "A", value: 0 },
      { label: "B", value: 0 },
    ]);
    assert.ok(result.every((r) => r.percentage === 0));
  });
});

describe("allocationDrift", () => {
  it("identifies over and under-weight assets", () => {
    const drift = allocationDrift([
      { assetClass: "equity", targetPct: 60, actualPct: 70 },
      { assetClass: "debt", targetPct: 40, actualPct: 30 },
    ]);
    assert.equal(drift.get("equity"), 10);
    assert.equal(drift.get("debt"), -10);
  });
});

describe("timeWeightedReturn", () => {
  it("compounds sub-period returns across cash-flow boundaries", () => {
    const twr = timeWeightedReturn([0.1, -0.05]);
    assert.ok(twr !== null && Math.abs(twr - 0.045) < 1e-6);
  });

  it("returns null for empty array", () => {
    assert.equal(timeWeightedReturn([]), null);
  });
});

describe("moneyWeightedReturnXirr", () => {
  it("computes XIRR for multi-date cash flows", () => {
    const xirr = moneyWeightedReturnXirr([
      { date: "2025-01-01", amount: -100_000 },
      { date: "2026-01-01", amount: 112_000 },
    ]);
    assert.ok(xirr !== null && Math.abs(xirr - 0.12) < 0.001, `Got ${xirr}`);
  });

  it("returns null when all flows have the same sign", () => {
    assert.equal(
      moneyWeightedReturnXirr([
        { date: "2025-01-01", amount: -100 },
        { date: "2026-01-01", amount: -200 },
      ]),
      null,
    );
  });
});

describe("annualizedVolatility & maxDrawdown", () => {
  it("computes annualized volatility and max drawdown", () => {
    const vol = annualizedVolatility([0.01, -0.01, 0.02, -0.02]);
    assert.ok(vol !== null && vol > 0);
    const dd = maxDrawdown([100, 120, 90, 110]);
    assert.ok(dd !== null && Math.abs(dd - 0.25) < 1e-6);
  });

  it("returns null when fewer than 2 observations exist", () => {
    assert.equal(annualizedVolatility([0.01]), null);
    assert.equal(annualizedVolatility([]), null);
    assert.equal(maxDrawdown([100]), null);
    assert.equal(maxDrawdown([]), null);
  });

  it("handles incomplete or missing-data inputs safely without throwing", () => {
    assert.equal(moneyWeightedReturnXirr([]), null);
    assert.equal(moneyWeightedReturnXirr([{ date: "2025-01-01", amount: -1000 }]), null);
    assert.equal(cagr(-100, 100, 2), 0);
    assert.equal(cagr(100, -50, 2), 0);
    assert.equal(timeWeightedReturn([Number.NaN]), null);
  });
});

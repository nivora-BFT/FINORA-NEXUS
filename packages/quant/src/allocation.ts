// ── Asset Allocation Utilities ──

export interface AllocationWeight {
  assetClass: string;
  targetPct: number;   // 0-100
  actualPct: number;   // 0-100
}

/**
 * Compute allocation drift from target weights.
 * Returns positive values for over-weight, negative for under-weight.
 */
export function allocationDrift(weights: AllocationWeight[]): Map<string, number> {
  const drift = new Map<string, number>();
  for (const w of weights) {
    drift.set(w.assetClass, w.actualPct - w.targetPct);
  }
  return drift;
}

/**
 * Compute percentage allocation from an array of values.
 */
export function computeAllocation(
  items: { label: string; value: number }[],
): { label: string; value: number; percentage: number }[] {
  const total = items.reduce((sum, i) => sum + i.value, 0);
  if (total === 0) return items.map((i) => ({ ...i, percentage: 0 }));
  return items.map((i) => ({
    ...i,
    percentage: (i.value / total) * 100,
  }));
}

import type { DataFreshnessStatus } from "@finora/shared";

/**
 * Compute explicit data freshness state based on price date, price type, and current time.
 * Rules:
 * - No verified priceDate -> "unavailable"
 * - Weekend (Sat/Sun in IST) and age <= 3 days -> "market_closed"
 * - DAILY_NAV:
 *   - 0-1 calendar days old (or <= 3 days across weekend) -> "fresh"
 *   - 2-4 days old -> "delayed"
 *   - > 4 days old -> "stale"
 *   - If weekday after 21:30 IST and today's NAV not yet posted (age == 1) -> "nav_pending"
 * - EOD_CLOSE / INDEX_CLOSE:
 *   - <= 1 day old -> "fresh", 2-3 -> "delayed", > 3 -> "stale"
 */
export function evaluateFreshness(params: {
  priceDate: string | null;
  priceType: string | null;
  now?: Date;
}): DataFreshnessStatus {
  if (!params.priceDate) return "unavailable";

  const now = params.now ?? new Date();
  // Convert to IST (+05:30)
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const istDate = new Date(istMs);
  const todayIstStr = istDate.toISOString().slice(0, 10);
  const istDay = istDate.getUTCDay(); // 0 = Sun, 6 = Sat
  const istHour = istDate.getUTCHours();
  const istMin = istDate.getUTCMinutes();

  const priceMs = Date.parse(`${params.priceDate}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIstStr}T00:00:00Z`);
  if (Number.isNaN(priceMs) || Number.isNaN(todayMs)) return "unavailable";

  const ageDays = Math.round((todayMs - priceMs) / (24 * 60 * 60 * 1000));
  if (ageDays < 0) return "unavailable";

  const isWeekend = istDay === 0 || istDay === 6;
  if (isWeekend && ageDays <= 3) {
    return "market_closed";
  }

  if (params.priceType === "DAILY_NAV") {
    if (ageDays === 0) return "fresh";
    if (ageDays === 1) {
      // AMFI publishes daily NAVs by ~21:00 IST on business days
      if (!isWeekend && (istHour > 21 || (istHour === 21 && istMin >= 30))) {
        return "nav_pending";
      }
      return "fresh";
    }
    if (ageDays <= 4) return "delayed";
    return "stale";
  }

  if (ageDays <= 1) return "fresh";
  if (ageDays <= 3) return "delayed";
  return "stale";
}

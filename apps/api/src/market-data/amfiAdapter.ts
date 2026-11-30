import type {
  InvalidObservation,
  MarketDataProviderAdapter,
  NormalizedPriceObservation,
  ParsedFeedResult,
} from "./types.js";

export const AMFI_NAV_URL = "https://www.amfiindia.com/spages/NAVAll.txt";

const MONTHS: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

/**
 * Parse AMFI date format `DD-MMM-YYYY` (e.g. `27-Nov-2026`) into ISO `YYYY-MM-DD`.
 */
export function parseAmfiDate(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
  if (!m) return null;
  const day = m[1].padStart(2, "0");
  const month = MONTHS[m[2].toLowerCase()];
  const year = m[3];
  if (!month) return null;

  const iso = `${year}-${month}-${day}`;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) {
    return null;
  }
  return iso;
}

/**
 * Pure parser for AMFI NAVAll.txt.
 * Supports both current 8-column format:
 *   Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date
 * and legacy 6-column format:
 *   Scheme Code;ISIN Div Payout/ISIN Growth;ISIN Div Reinvestment;Scheme Name;Net Asset Value;Date
 */
export function parseAmfiNavText(rawText: string): ParsedFeedResult {
  const lines = rawText.split(/\r?\n/);
  const observations: NormalizedPriceObservation[] = [];
  const invalidRows: InvalidObservation[] = [];
  let totalRows = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || !trimmed.includes(";")) continue;

    // Skip header line
    if (trimmed.startsWith("Scheme Code;")) continue;

    totalRows++;
    const cols = trimmed.split(";").map((c) => c.trim());

    let schemeCode: string;
    let schemeName: string;
    let navRaw: string;
    let dateRaw: string;

    if (cols.length >= 8) {
      schemeCode = cols[0];
      schemeName = [cols[3], cols[4], cols[5]].filter(Boolean).join(" - ");
      navRaw = cols[6];
      dateRaw = cols[7];
    } else if (cols.length === 6) {
      schemeCode = cols[0];
      schemeName = cols[3];
      navRaw = cols[4];
      dateRaw = cols[5];
    } else {
      invalidRows.push({
        rawIdentifier: cols[0] || "unknown",
        reason: `Unexpected column count (${cols.length})`,
      });
      continue;
    }

    if (!/^\d{4,10}$/.test(schemeCode)) {
      invalidRows.push({
        rawIdentifier: schemeCode || "empty",
        reason: "Invalid AMFI scheme code",
      });
      continue;
    }

    const nav = Number(navRaw);
    if (!Number.isFinite(nav) || nav <= 0) {
      invalidRows.push({
        rawIdentifier: schemeCode,
        reason: `Invalid or non-positive NAV: "${navRaw}"`,
      });
      continue;
    }

    const priceDate = parseAmfiDate(dateRaw);
    if (!priceDate) {
      invalidRows.push({
        rawIdentifier: schemeCode,
        reason: `Invalid AMFI date: "${dateRaw}"`,
      });
      continue;
    }

    observations.push({
      externalId: schemeCode,
      schemeName,
      priceDate,
      price: nav,
      currency: "INR",
      priceType: "DAILY_NAV",
      sourceReference: `${AMFI_NAV_URL}#${schemeCode}`,
      sourceTimestamp: new Date(`${priceDate}T15:30:00+05:30`),
    });
  }

  return { totalRows, observations, invalidRows };
}

export async function fetchWithRetry(
  url: string,
  maxAttempts = 3,
  timeoutMs = 15_000,
): Promise<string> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": "Finora-Local-Dev/0.2.0 (personal-portfolio-tracker)",
        },
      });
      clearTimeout(timer);

      if (res.status === 429 || res.status >= 500) {
        throw new Error(`HTTP ${res.status} from ${url}`);
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from ${url}`);
      }
      return await res.text();
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 750));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Failed to fetch AMFI feed");
}

export class AmfiNavAdapter implements MarketDataProviderAdapter {
  readonly providerCode = "AMFI";
  readonly providerName = "Association of Mutual Funds in India (AMFI)";
  readonly baseUrl = AMFI_NAV_URL;
  readonly dataType = "DAILY_NAV" as const;
  readonly updateFrequency = "Daily (business days ~21:00 IST)";
  readonly commercialPermitted = false;
  readonly licenseNotes =
    "Official AMFI NAVAll.txt. Permitted for personal/non-commercial use per AMFI Terms of Use; commercial redistribution requires written AMFI approval.";

  async fetchAndParse(): Promise<ParsedFeedResult> {
    const raw = await fetchWithRetry(this.baseUrl);
    return parseAmfiNavText(raw);
  }
}

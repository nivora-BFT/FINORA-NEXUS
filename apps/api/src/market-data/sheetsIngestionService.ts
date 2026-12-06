import { timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import {
  dataQualityEvents,
  ingestionJobs,
  instrumentPriceHistory,
  instruments,
  marketDataProviders,
} from "../db/schema.js";
import { AppError } from "../services/portfolioService.js";
import { MAX_FUTURE_CLOCK_SKEW_MS } from "./contracts.js";
import { defaultPolicyGuard } from "./policyGuard.js";

const SHEETS_ASSET_CLASS_TO_SCOPE: Record<string, string> = {
  mutual_fund: "MUTUAL_FUND",
  equity: "NSE_EQUITY",
  index: "INDEX",
  etf: "ETF",
  reit: "REIT",
  invit: "InvIT",
  gold: "GOLD",
  bonds: "BONDS",
  currency: "FX_RATE",
  macro_indicator: "MACRO_INDICATOR",
  gsec: "GSEC",
};

export const sheetsStagingRowSchema = z.object({
  symbol: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(180).optional(),
  assetClass: z.enum([
    "equity",
    "index",
    "mutual_fund",
    "gold",
    "currency",
    "macro_indicator",
    "etf",
    "bonds",
    "reit",
    "invit",
    "gsec",
  ]),
  exchange: z.string().trim().min(1).max(24),
  providerCode: z.string().trim().min(2).max(32),
  priceOrNav: z.number().finite().positive(),
  currency: z.enum(["INR", "USD", "PCT", "INDEX_PTS"]).default("INR"),
  sourceTimestamp: z.string().datetime({ offset: true }),
  priceType: z.enum([
    "DAILY_NAV",
    "EOD_CLOSE",
    "INDEX_CLOSE",
    "FX_RATE",
    "MACRO_INDICATOR",
    "SYNTHETIC_TEST",
  ]),
  provenance: z.enum(["VERIFIED", "DELAYED", "SYNTHETIC_TEST"]),
  sourceReference: z.string().trim().min(1).max(240),
});

export const sheetsStagingBatchSchema = z.object({
  sourceSystem: z.literal("GOOGLE_SHEETS"),
  batchId: z.string().trim().min(1).max(120),
  rows: z.array(sheetsStagingRowSchema).min(1).max(500),
});

export type SheetsStagingBatch = z.infer<typeof sheetsStagingBatchSchema>;

export function verifySheetsIngestionSecret(providedSecret: string | undefined): void {
  const expected = process.env.SHEETS_INGESTION_SECRET?.trim();
  if (!expected) {
    throw new AppError("SHEETS_INGESTION_SECRET is not configured on this server.", 503);
  }
  const provided = (providedSecret ?? "").trim();
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(provided, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new AppError("Invalid Google Sheets ingestion secret.", 401);
  }
}

export async function ingestSheetsStagingBatch(
  rawPayload: unknown,
  options: { allowSyntheticTestRows?: boolean; now?: Date } = {},
) {
  const payload = sheetsStagingBatchSchema.parse(rawPayload);
  const now = options.now ?? new Date();

  let acceptedCount = 0;
  let insertedCount = 0;
  let duplicateCount = 0;
  let rejectedCount = 0;
  const rejectedReasons: { symbol: string; reason: string }[] = [];

  for (const row of payload.rows) {
    const providerCode = row.providerCode.trim().toUpperCase();
    const scope = SHEETS_ASSET_CLASS_TO_SCOPE[row.assetClass];

    // 1. Validate timestamp skew
    const tsMs = Date.parse(row.sourceTimestamp);
    if (Number.isNaN(tsMs) || tsMs > now.getTime() + MAX_FUTURE_CLOCK_SKEW_MS) {
      rejectedCount += 1;
      rejectedReasons.push({ symbol: row.symbol, reason: "Invalid or future sourceTimestamp" });
      continue;
    }

    // 2. Prevent synthetic rows from masquerading as verified production data
    if (row.provenance === "SYNTHETIC_TEST" || row.priceType === "SYNTHETIC_TEST" || providerCode === "SYNTHETIC_TEST") {
      if (!options.allowSyntheticTestRows) {
        rejectedCount += 1;
        rejectedReasons.push({
          symbol: row.symbol,
          reason: "ENTITLEMENT_DENIED: Synthetic test rows are not permitted in production ingestion.",
        });
        continue;
      }
    } else {
      // 3. Enforce six-part entitlement checks before any DB write
      const storageEval = defaultPolicyGuard.authorize({
        providerCode,
        usageCategory: "storage_historical_retention",
        instrumentScope: scope,
        now,
      });
      const displayEval = defaultPolicyGuard.authorize({
        providerCode,
        usageCategory: defaultPolicyGuard.getDisplayCategory(),
        instrumentScope: scope,
        now,
      });
      if (!storageEval.permitted || !displayEval.permitted) {
        rejectedCount += 1;
        rejectedReasons.push({
          symbol: row.symbol,
          reason: `ENTITLEMENT_DENIED: ${!storageEval.permitted ? storageEval.reason : displayEval.reason}`,
        });
        continue;
      }
    }

    const priceDate = row.sourceTimestamp.slice(0, 10);
    const [inst] = await db
      .select()
      .from(instruments)
      .where(eq(instruments.symbol, row.symbol.toUpperCase()))
      .limit(1);

    if (!inst) {
      rejectedCount += 1;
      rejectedReasons.push({ symbol: row.symbol, reason: "Unmapped instrument symbol" });
      continue;
    }

    // Ensure provider row exists for audit attribution
    let [provider] = await db
      .select()
      .from(marketDataProviders)
      .where(eq(marketDataProviders.code, providerCode))
      .limit(1);

    if (!provider) {
      [provider] = await db
        .insert(marketDataProviders)
        .values({
          code: providerCode,
          name: `Google Sheets Staging (${providerCode})`,
          baseUrl: "https://docs.google.com/spreadsheets",
          dataType: row.priceType,
          updateFrequency: "SCHEDULED",
          commercialPermitted: false,
          licenseNotes: "Staged via Google Sheets Apps Script; subject to FINORA entitlement registry.",
          isEnabled: false,
        })
        .onConflictDoNothing({ target: marketDataProviders.code })
        .returning();
      if (!provider) {
        [provider] = await db
          .select()
          .from(marketDataProviders)
          .where(eq(marketDataProviders.code, providerCode))
          .limit(1);
      }
    }

    const dataStatus = row.provenance === "SYNTHETIC_TEST" ? "synthetic_test" : "verified";
    const inserted = await db
      .insert(instrumentPriceHistory)
      .values({
        instrumentId: inst.id,
        providerId: provider.id,
        priceDate,
        price: row.priceOrNav.toFixed(4),
        currency: row.currency,
        priceType: row.priceType,
        dataStatus,
        sourceReference: row.sourceReference,
        sourceTimestamp: new Date(row.sourceTimestamp),
      })
      .onConflictDoNothing({
        target: [
          instrumentPriceHistory.instrumentId,
          instrumentPriceHistory.providerId,
          instrumentPriceHistory.priceDate,
          instrumentPriceHistory.priceType,
        ],
      })
      .returning({ id: instrumentPriceHistory.id });

    acceptedCount += 1;
    if (inserted.length > 0) {
      insertedCount += 1;
    } else {
      duplicateCount += 1;
    }
  }

  // Record audit job if at least one provider exists
  const [auditProvider] = await db.select().from(marketDataProviders).limit(1);
  if (auditProvider) {
    const [job] = await db
      .insert(ingestionJobs)
      .values({
        providerId: auditProvider.id,
        status: rejectedCount === payload.rows.length ? "FAILED" : "SUCCESS",
        totalRows: String(payload.rows.length),
        matchedCount: String(acceptedCount),
        insertedCount: String(insertedCount),
        duplicateCount: String(duplicateCount),
        invalidCount: String(rejectedCount),
        unmatchedCount: "0",
        errorMessage:
          rejectedReasons.length > 0
            ? rejectedReasons.slice(0, 5).map((r) => `${r.symbol}: ${r.reason}`).join(" | ")
            : null,
        completedAt: new Date(),
      })
      .returning();

    if (rejectedReasons.length > 0 && job) {
      await db.insert(dataQualityEvents).values(
        rejectedReasons.slice(0, 10).map((r) => ({
          providerId: auditProvider.id,
          jobId: job.id,
          severity: "WARN",
          eventType: "SHEETS_ROW_REJECTED",
          message: `${r.symbol}: ${r.reason}`,
        })),
      );
    }
  }

  return {
    batchId: payload.batchId,
    totalRows: payload.rows.length,
    acceptedCount,
    insertedCount,
    duplicateCount,
    rejectedCount,
    rejectedReasons,
  };
}

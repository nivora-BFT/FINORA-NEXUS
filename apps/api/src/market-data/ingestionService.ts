import { desc, eq, isNotNull } from "drizzle-orm";
import type {
  AssetClass,
  InstrumentMarketStatus,
  MarketDataOverview,
} from "@finora/shared";
import { db } from "../db/index.js";
import {
  dataQualityEvents,
  ingestionJobs,
  instrumentPriceHistory,
  instruments,
  marketDataProviders,
} from "../db/schema.js";
import { AmfiNavAdapter, parseAmfiNavText } from "./amfiAdapter.js";
import { evaluateFreshness } from "./freshness.js";
import type {
  IngestionSummary,
  MarketDataProviderAdapter,
  ParsedFeedResult,
} from "./types.js";

/**
 * Idempotently register a provider in `market_data_providers`.
 */
export async function ensureProviderRegistered(adapter: MarketDataProviderAdapter) {
  const [existing] = await db
    .select()
    .from(marketDataProviders)
    .where(eq(marketDataProviders.code, adapter.providerCode))
    .limit(1);

  if (existing) return existing;

  const [created] = await db
    .insert(marketDataProviders)
    .values({
      code: adapter.providerCode,
      name: adapter.providerName,
      baseUrl: adapter.baseUrl,
      dataType: adapter.dataType,
      updateFrequency: adapter.updateFrequency,
      commercialPermitted: adapter.commercialPermitted,
      licenseNotes: adapter.licenseNotes,
      isEnabled: true,
    })
    .onConflictDoNothing({ target: marketDataProviders.code })
    .returning();

  if (created) return created;

  const [fallback] = await db
    .select()
    .from(marketDataProviders)
    .where(eq(marketDataProviders.code, adapter.providerCode))
    .limit(1);
  return fallback;
}

/**
 * Ingest parsed observations from any provider adapter into `instrument_price_history`.
 * Preserves all existing records, deduplicates via unique index, and logs job + quality events.
 */
export async function ingestParsedFeed(
  adapter: MarketDataProviderAdapter,
  parsed: ParsedFeedResult,
): Promise<IngestionSummary> {
  const provider = await ensureProviderRegistered(adapter);

  const [job] = await db
    .insert(ingestionJobs)
    .values({
      providerId: provider.id,
      status: "RUNNING",
    })
    .returning();

  try {
    // Load instruments that have an AMFI scheme code mapped
    const mappedInstruments = await db
      .select()
      .from(instruments)
      .where(isNotNull(instruments.amfiSchemeCode));

    const bySchemeCode = new Map(
      mappedInstruments
        .filter((i) => i.amfiSchemeCode)
        .map((i) => [i.amfiSchemeCode!, i]),
    );

    let matchedCount = 0;
    let insertedCount = 0;
    let duplicateCount = 0;
    let unmatchedCount = 0;

    // Log up to 25 invalid row samples as data-quality events (avoid flooding DB on 10k+ rows)
    const invalidSample = parsed.invalidRows.slice(0, 25);
    if (invalidSample.length > 0) {
      await db.insert(dataQualityEvents).values(
        invalidSample.map((inv) => ({
          jobId: job.id,
          providerId: provider.id,
          severity: "WARN",
          eventType: "INVALID_ROW",
          rawIdentifier: inv.rawIdentifier,
          message: inv.reason,
        })),
      );
    }

    for (const obs of parsed.observations) {
      const inst = bySchemeCode.get(obs.externalId);
      if (!inst) {
        unmatchedCount++;
        continue;
      }
      matchedCount++;

      const inserted = await db
        .insert(instrumentPriceHistory)
        .values({
          instrumentId: inst.id,
          providerId: provider.id,
          priceDate: obs.priceDate,
          price: obs.price.toFixed(4),
          currency: obs.currency,
          priceType: obs.priceType,
          dataStatus: "verified",
          sourceReference: obs.sourceReference,
          sourceTimestamp: obs.sourceTimestamp,
        })
        .onConflictDoNothing()
        .returning({ id: instrumentPriceHistory.id });

      if (inserted.length > 0) {
        insertedCount++;
      } else {
        duplicateCount++;
      }
    }

    const finalStatus: IngestionSummary["status"] =
      parsed.invalidRows.length > 0 && matchedCount === 0
        ? "PARTIAL_SUCCESS"
        : parsed.invalidRows.length > 0
          ? "PARTIAL_SUCCESS"
          : "SUCCESS";

    await db
      .update(ingestionJobs)
      .set({
        status: finalStatus,
        totalRows: String(parsed.totalRows),
        matchedCount: String(matchedCount),
        insertedCount: String(insertedCount),
        duplicateCount: String(duplicateCount),
        invalidCount: String(parsed.invalidRows.length),
        unmatchedCount: String(unmatchedCount),
        completedAt: new Date(),
      })
      .where(eq(ingestionJobs.id, job.id));

    return {
      jobId: job.id,
      providerCode: provider.code,
      status: finalStatus,
      totalRows: parsed.totalRows,
      matchedCount,
      insertedCount,
      duplicateCount,
      invalidCount: parsed.invalidRows.length,
      unmatchedCount,
      errorMessage: null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown ingestion error";
    await db
      .update(ingestionJobs)
      .set({
        status: "FAILED",
        errorMessage: msg,
        completedAt: new Date(),
      })
      .where(eq(ingestionJobs.id, job.id));

    return {
      jobId: job.id,
      providerCode: provider.code,
      status: "FAILED",
      totalRows: parsed.totalRows,
      matchedCount: 0,
      insertedCount: 0,
      duplicateCount: 0,
      invalidCount: parsed.invalidRows.length,
      unmatchedCount: 0,
      errorMessage: msg,
    };
  }
}

export async function runAmfiIngestion(injectedRawText?: string): Promise<IngestionSummary> {
  const adapter = new AmfiNavAdapter();
  try {
    const parsed =
      injectedRawText !== undefined
        ? parseAmfiNavText(injectedRawText)
        : await adapter.fetchAndParse();
    return await ingestParsedFeed(adapter, parsed);
  } catch (err) {
    const provider = await ensureProviderRegistered(adapter);
    const msg = err instanceof Error ? err.message : "AMFI fetch failed";
    const [failedJob] = await db
      .insert(ingestionJobs)
      .values({
        providerId: provider.id,
        status: "FAILED",
        errorMessage: msg,
        completedAt: new Date(),
      })
      .returning();

    return {
      jobId: failedJob.id,
      providerCode: provider.code,
      status: "FAILED",
      totalRows: 0,
      matchedCount: 0,
      insertedCount: 0,
      duplicateCount: 0,
      invalidCount: 0,
      unmatchedCount: 0,
      errorMessage: msg,
    };
  }
}

export async function getMarketDataOverview(): Promise<MarketDataOverview> {
  // Ensure AMFI provider is visible in status even before first ingestion run
  await ensureProviderRegistered(new AmfiNavAdapter());

  const providers = await db.select().from(marketDataProviders);
  const [latestJobRow] = await db
    .select({
      job: ingestionJobs,
      provider: marketDataProviders,
    })
    .from(ingestionJobs)
    .innerJoin(marketDataProviders, eq(ingestionJobs.providerId, marketDataProviders.id))
    .orderBy(desc(ingestionJobs.startedAt))
    .limit(1);

  const allInstruments = await db
    .select()
    .from(instruments)
    .where(eq(instruments.isActive, true));

  const instrumentStatuses: InstrumentMarketStatus[] = [];
  for (const inst of allInstruments) {
    const [latestObs] = await db
      .select({
        obs: instrumentPriceHistory,
        provider: marketDataProviders,
      })
      .from(instrumentPriceHistory)
      .innerJoin(
        marketDataProviders,
        eq(instrumentPriceHistory.providerId, marketDataProviders.id),
      )
      .where(eq(instrumentPriceHistory.instrumentId, inst.id))
      .orderBy(desc(instrumentPriceHistory.priceDate))
      .limit(1);

    const priceDate = latestObs ? latestObs.obs.priceDate : null;
    const priceType = latestObs ? latestObs.obs.priceType : null;

    instrumentStatuses.push({
      instrumentId: inst.id,
      symbol: inst.symbol,
      name: inst.name,
      assetClass: inst.assetClass as AssetClass,
      referencePrice: Number(inst.referencePrice),
      referencePriceSource: inst.priceSource,
      verifiedPrice: latestObs ? Number(latestObs.obs.price) : null,
      priceDate,
      receivedAt: latestObs ? latestObs.obs.receivedTimestamp.toISOString() : null,
      providerCode: latestObs ? latestObs.provider.code : null,
      priceType,
      freshness: evaluateFreshness({ priceDate, priceType }),
    });
  }

  return {
    providers: providers.map((p) => ({
      code: p.code,
      name: p.name,
      dataType: p.dataType,
      updateFrequency: p.updateFrequency,
      commercialPermitted: p.commercialPermitted,
      isEnabled: p.isEnabled,
      licenseNotes: p.licenseNotes,
    })),
    latestJob: latestJobRow
      ? {
          id: latestJobRow.job.id,
          providerCode: latestJobRow.provider.code,
          status: latestJobRow.job.status,
          totalRows: Number(latestJobRow.job.totalRows),
          matchedCount: Number(latestJobRow.job.matchedCount),
          insertedCount: Number(latestJobRow.job.insertedCount),
          duplicateCount: Number(latestJobRow.job.duplicateCount),
          invalidCount: Number(latestJobRow.job.invalidCount),
          unmatchedCount: Number(latestJobRow.job.unmatchedCount),
          errorMessage: latestJobRow.job.errorMessage,
          startedAt: latestJobRow.job.startedAt.toISOString(),
          completedAt: latestJobRow.job.completedAt
            ? latestJobRow.job.completedAt.toISOString()
            : null,
        }
      : null,
    instruments: instrumentStatuses,
  };
}

export async function getInstrumentPriceHistory(instrumentId: string) {
  const rows = await db
    .select({
      obs: instrumentPriceHistory,
      provider: marketDataProviders,
    })
    .from(instrumentPriceHistory)
    .innerJoin(
      marketDataProviders,
      eq(instrumentPriceHistory.providerId, marketDataProviders.id),
    )
    .where(eq(instrumentPriceHistory.instrumentId, instrumentId))
    .orderBy(desc(instrumentPriceHistory.priceDate))
    .limit(365);

  return rows.map(({ obs, provider }) => ({
    id: obs.id,
    priceDate: obs.priceDate,
    price: Number(obs.price),
    currency: obs.currency,
    priceType: obs.priceType,
    dataStatus: obs.dataStatus,
    providerCode: provider.code,
    sourceReference: obs.sourceReference,
    receivedTimestamp: obs.receivedTimestamp.toISOString(),
  }));
}

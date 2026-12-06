import { desc, eq, ilike, isNotNull, or, sql } from "drizzle-orm";
import type {
  AmfiSchemeItem,
  AssetClass,
  InstrumentMarketStatus,
  MarketDataOverview,
} from "@finora/shared";
import { db } from "../db/index.js";
import {
  amfiSchemes,
  dataQualityEvents,
  ingestionJobs,
  instrumentPriceHistory,
  instruments,
  marketDataProviders,
} from "../db/schema.js";
import { AppError } from "../services/portfolioService.js";
import { AmfiNavAdapter, parseAmfiNavText } from "./amfiAdapter.js";
import { evaluateFreshness } from "./freshness.js";
import {
  defaultPolicyGuard,
  evaluateInstrumentProvenance,
} from "./policyGuard.js";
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
  const scope = adapter.providerCode === "AMFI" ? "MUTUAL_FUND" : "*";
  defaultPolicyGuard.assertAuthorized({
    providerCode: adapter.providerCode,
    usageCategory: "storage_historical_retention",
    instrumentScope: scope,
  });
  defaultPolicyGuard.assertAuthorized({
    providerCode: adapter.providerCode,
    usageCategory: defaultPolicyGuard.getDisplayCategory(),
    instrumentScope: scope,
  });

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

    // Populate local AMFI scheme catalog for personal/local search & explicit mapping
    if (adapter.providerCode === "AMFI" && parsed.observations.length > 0) {
      const dedupByCode = new Map<string, (typeof parsed.observations)[number]>();
      for (const obs of parsed.observations) {
        dedupByCode.set(obs.externalId, obs);
      }
      const catalogRows = Array.from(dedupByCode.values()).map((obs) => ({
        schemeCode: obs.externalId,
        schemeName: obs.schemeName,
        isinGrowth: null as string | null,
        lastNav: obs.price.toFixed(4),
        lastNavDate: obs.priceDate,
        updatedAt: new Date(),
      }));

      for (let i = 0; i < catalogRows.length; i += 500) {
        const chunk = catalogRows.slice(i, i + 500);
        await db
          .insert(amfiSchemes)
          .values(chunk)
          .onConflictDoUpdate({
            target: amfiSchemes.schemeCode,
            set: {
              schemeName: sql`excluded.scheme_name`,
              lastNav: sql`excluded.last_nav`,
              lastNavDate: sql`excluded.last_nav_date`,
              updatedAt: sql`excluded.updated_at`,
            },
          });
      }
    }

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
  defaultPolicyGuard.assertAuthorized({
    providerCode: "AMFI",
    usageCategory: "storage_historical_retention",
    instrumentScope: "MUTUAL_FUND",
  });
  defaultPolicyGuard.assertAuthorized({
    providerCode: "AMFI",
    usageCategory: defaultPolicyGuard.getDisplayCategory(),
    instrumentScope: "MUTUAL_FUND",
  });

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

    const obsProviderCode = latestObs?.provider.code ?? null;
    const obsScope = obsProviderCode === "AMFI" ? "MUTUAL_FUND" : "*";
    const obsPermitted = obsProviderCode
      ? defaultPolicyGuard.authorizeDisplay(obsProviderCode, obsScope).permitted
      : false;

    const priceDate = latestObs && obsPermitted ? latestObs.obs.priceDate : null;
    const priceType = latestObs && obsPermitted ? latestObs.obs.priceType : null;

    const refProv = evaluateInstrumentProvenance(inst, ["display"]);
    const rawRefPrice = Number(inst.referencePrice);
    const hasValidRefPrice = Number.isFinite(rawRefPrice) && rawRefPrice > 0;
    const safeReferencePrice = refProv.permitted && hasValidRefPrice ? rawRefPrice : null;

    instrumentStatuses.push({
      instrumentId: inst.id,
      symbol: inst.symbol,
      name: inst.name,
      assetClass: inst.assetClass as AssetClass,
      referencePrice: safeReferencePrice,
      referencePriceSource: refProv.permitted
        ? inst.priceSource
        : refProv.valuationStatus === "RESTRICTED"
          ? "restricted_public_mode"
          : "unavailable",
      valuationStatus:
        !refProv.permitted
          ? refProv.valuationStatus
          : safeReferencePrice === null
            ? "UNAVAILABLE"
            : refProv.valuationStatus,
      verifiedPrice: latestObs && obsPermitted ? Number(latestObs.obs.price) : null,
      priceDate,
      receivedAt: latestObs && obsPermitted ? latestObs.obs.receivedTimestamp.toISOString() : null,
      providerCode: obsPermitted ? obsProviderCode : null,
      priceType,
      freshness: evaluateFreshness({ priceDate, priceType }),
    });
  }

  return {
    providers: providers.map((p) => {
      const scope = p.code === "AMFI" ? "MUTUAL_FUND" : "*";
      const permitted = defaultPolicyGuard.authorizeDisplay(p.code, scope).permitted;
      return {
        code: p.code,
        name: p.name,
        dataType: p.dataType,
        updateFrequency: p.updateFrequency,
        commercialPermitted: p.commercialPermitted,
        isEnabled: p.isEnabled && permitted,
        licenseNotes: p.licenseNotes,
      };
    }),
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

  return rows
    .filter(({ provider }) => {
      const scope = provider.code === "AMFI" ? "MUTUAL_FUND" : "*";
      return (
        defaultPolicyGuard.authorizeDisplay(provider.code, scope).permitted &&
        defaultPolicyGuard.authorizeStorage(provider.code, scope).permitted
      );
    })
    .map(({ obs, provider }) => ({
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

export async function searchAmfiSchemes(query: string): Promise<AmfiSchemeItem[]> {
  defaultPolicyGuard.assertAuthorized({
    providerCode: "AMFI",
    usageCategory: defaultPolicyGuard.getDisplayCategory(),
    instrumentScope: "MUTUAL_FUND",
  });

  const q = query.trim();
  if (!q) return [];

  const rows = await db
    .select()
    .from(amfiSchemes)
    .where(
      or(
        eq(amfiSchemes.schemeCode, q),
        ilike(amfiSchemes.schemeName, `%${q}%`),
      ),
    )
    .limit(20);

  return rows.map((r) => ({
    schemeCode: r.schemeCode,
    schemeName: r.schemeName,
    isinGrowth: r.isinGrowth,
    lastNav: Number(r.lastNav),
    lastNavDate: r.lastNavDate,
  }));
}

export async function mapInstrumentToAmfiScheme(
  instrumentId: string,
  amfiSchemeCode: string,
) {
  defaultPolicyGuard.assertAuthorized({
    providerCode: "AMFI",
    usageCategory: defaultPolicyGuard.getDisplayCategory(),
    instrumentScope: "MUTUAL_FUND",
  });
  defaultPolicyGuard.assertAuthorized({
    providerCode: "AMFI",
    usageCategory: "storage_historical_retention",
    instrumentScope: "MUTUAL_FUND",
  });

  const [scheme] = await db
    .select()
    .from(amfiSchemes)
    .where(eq(amfiSchemes.schemeCode, amfiSchemeCode))
    .limit(1);

  if (!scheme) {
    throw new AppError(
      `AMFI scheme code "${amfiSchemeCode}" not found in local catalog. Run AMFI NAV sync first.`,
      404,
    );
  }

  const [inst] = await db
    .select()
    .from(instruments)
    .where(eq(instruments.id, instrumentId))
    .limit(1);

  if (!inst) {
    throw new AppError("Instrument not found", 404);
  }

  const provider = await ensureProviderRegistered(new AmfiNavAdapter());

  await db
    .update(instruments)
    .set({ amfiSchemeCode: scheme.schemeCode, updatedAt: new Date() })
    .where(eq(instruments.id, instrumentId));

  await db
    .insert(instrumentPriceHistory)
    .values({
      instrumentId: inst.id,
      providerId: provider.id,
      priceDate: scheme.lastNavDate,
      price: scheme.lastNav,
      currency: "INR",
      priceType: "DAILY_NAV",
      dataStatus: "verified",
      sourceReference: `https://www.amfiindia.com/spages/NAVAll.txt#${scheme.schemeCode}`,
      sourceTimestamp: new Date(`${scheme.lastNavDate}T15:30:00+05:30`),
    })
    .onConflictDoNothing();

  return {
    instrumentId: inst.id,
    symbol: inst.symbol,
    amfiSchemeCode: scheme.schemeCode,
    schemeName: scheme.schemeName,
    lastNav: Number(scheme.lastNav),
    lastNavDate: scheme.lastNavDate,
  };
}

export async function addPersonalAmfiInstrument(amfiSchemeCode: string) {
  defaultPolicyGuard.assertAuthorized({
    providerCode: "AMFI",
    usageCategory: defaultPolicyGuard.getDisplayCategory(),
    instrumentScope: "MUTUAL_FUND",
  });
  defaultPolicyGuard.assertAuthorized({
    providerCode: "AMFI",
    usageCategory: "storage_historical_retention",
    instrumentScope: "MUTUAL_FUND",
  });

  const [scheme] = await db
    .select()
    .from(amfiSchemes)
    .where(eq(amfiSchemes.schemeCode, amfiSchemeCode))
    .limit(1);

  if (!scheme) {
    throw new AppError(
      `AMFI scheme code "${amfiSchemeCode}" not found in local catalog. Run AMFI NAV sync first.`,
      404,
    );
  }

  const symbol = `AMFI_${scheme.schemeCode}`;
  const [existing] = await db
    .select()
    .from(instruments)
    .where(eq(instruments.symbol, symbol))
    .limit(1);

  const provider = await ensureProviderRegistered(new AmfiNavAdapter());

  const inst =
    existing ??
    (
      await db
        .insert(instruments)
        .values({
          symbol,
          name: scheme.schemeName.slice(0, 180),
          assetClass: "mutual_fund",
          exchange: "AMFI",
          currency: "INR",
          referencePrice: scheme.lastNav,
          priceSource: "AMFI",
          amfiSchemeCode: scheme.schemeCode,
          isActive: true,
        })
        .returning()
    )[0];

  await db
    .insert(instrumentPriceHistory)
    .values({
      instrumentId: inst.id,
      providerId: provider.id,
      priceDate: scheme.lastNavDate,
      price: scheme.lastNav,
      currency: "INR",
      priceType: "DAILY_NAV",
      dataStatus: "verified",
      sourceReference: `https://www.amfiindia.com/spages/NAVAll.txt#${scheme.schemeCode}`,
      sourceTimestamp: new Date(`${scheme.lastNavDate}T15:30:00+05:30`),
    })
    .onConflictDoNothing();

  return {
    id: inst.id,
    symbol: inst.symbol,
    name: inst.name,
    amfiSchemeCode: inst.amfiSchemeCode,
    lastNav: Number(scheme.lastNav),
    lastNavDate: scheme.lastNavDate,
  };
}

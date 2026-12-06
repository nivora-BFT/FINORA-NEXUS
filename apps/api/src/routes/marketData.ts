import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/index.js";
import { instruments } from "../db/schema.js";
import { AppError } from "../services/portfolioService.js";
import {
  addPersonalAmfiInstrument,
  getInstrumentPriceHistory,
  getMarketDataOverview,
  mapInstrumentToAmfiScheme,
  runAmfiIngestion,
  searchAmfiSchemes,
} from "../market-data/ingestionService.js";
import {
  ingestSheetsStagingBatch,
  verifySheetsIngestionSecret,
} from "../market-data/sheetsIngestionService.js";
import { getPortfolioPerformanceHistory } from "../market-data/performanceService.js";
import { defaultPolicyGuard } from "../market-data/policyGuard.js";
import {
  defaultCandleCacheService,
  resolveInstrumentScopeFromAssetClass,
} from "../market-data/candleCacheService.js";
import { ALL_ENTITLEMENT_CATEGORIES } from "../market-data/entitlementRegistry.js";
import { getInvestigatedProvidersForMode } from "../market-data/providerRegistry.js";
import { defaultProviderHealthMonitor } from "../market-data/providerHealth.js";

const instrumentParamsSchema = z.object({
  instrumentId: z.string().uuid(),
});

const candlesQuerySchema = z.object({
  providerCode: z.string().trim().min(1).max(32).default("AMFI"),
  interval: z.enum(["1d", "15m", "5m", "1m"]).default("1d"),
});

const portfolioQuerySchema = z.object({
  portfolioId: z.string().uuid().optional(),
});

const amfiSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
});

const mapAmfiSchema = z.object({
  amfiSchemeCode: z.string().trim().regex(/^\d{4,10}$/, "Invalid AMFI scheme code"),
});

// Development/demo-only investor isolation header (not production authentication)
const headerSchema = z.object({
  "x-investor-id": z.string().uuid().optional(),
});

export async function marketDataRoutes(app: FastifyInstance) {
  app.get("/api/market-data/status", async (_req, reply) => {
    if (defaultPolicyGuard.getDeploymentMode() === "public") {
      defaultPolicyGuard.assertAuthorized({
        providerCode: "AMFI",
        usageCategory: "public_display",
        instrumentScope: "MUTUAL_FUND",
      });
    }
    const data = await getMarketDataOverview();
    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/market-data/history/:instrumentId", async (req, reply) => {
    if (defaultPolicyGuard.getDeploymentMode() === "public") {
      defaultPolicyGuard.assertAuthorized({
        providerCode: "AMFI",
        usageCategory: "public_display",
        instrumentScope: "MUTUAL_FUND",
      });
    }
    const params = instrumentParamsSchema.parse(req.params);
    const data = await getInstrumentPriceHistory(params.instrumentId);
    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/market-data/ingest/amfi", async (_req, reply) => {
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
    const summary = await runAmfiIngestion();
    return reply.code(summary.status === "FAILED" ? 502 : 200).send({
      success: summary.status !== "FAILED",
      data: summary,
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/market-data/ingest/sheets", async (req, reply) => {
    const secretHeader =
      typeof req.headers["x-finora-sheets-secret"] === "string"
        ? req.headers["x-finora-sheets-secret"]
        : undefined;
    verifySheetsIngestionSecret(secretHeader);
    const data = await ingestSheetsStagingBatch(req.body);
    return reply.code(200).send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/market-data/amfi/search", async (req, reply) => {
    defaultPolicyGuard.assertAuthorized({
      providerCode: "AMFI",
      usageCategory: defaultPolicyGuard.getDisplayCategory(),
      instrumentScope: "MUTUAL_FUND",
    });
    const query = amfiSearchQuerySchema.parse(req.query);
    const data = await searchAmfiSchemes(query.q);
    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/market-data/instruments/:instrumentId/map-amfi", async (req, reply) => {
    defaultPolicyGuard.assertAuthorized({
      providerCode: "AMFI",
      usageCategory: defaultPolicyGuard.getDisplayCategory(),
      instrumentScope: "MUTUAL_FUND",
    });
    const params = instrumentParamsSchema.parse(req.params);
    const body = mapAmfiSchema.parse(req.body);
    const data = await mapInstrumentToAmfiScheme(params.instrumentId, body.amfiSchemeCode);
    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/market-data/instruments/amfi", async (req, reply) => {
    defaultPolicyGuard.assertAuthorized({
      providerCode: "AMFI",
      usageCategory: defaultPolicyGuard.getDisplayCategory(),
      instrumentScope: "MUTUAL_FUND",
    });
    const body = mapAmfiSchema.parse(req.body);
    const data = await addPersonalAmfiInstrument(body.amfiSchemeCode);
    return reply.code(201).send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/market-data/policy/status", async (_req, reply) => {
    const deploymentMode = defaultPolicyGuard.getDeploymentMode();
    const providers = getInvestigatedProvidersForMode(deploymentMode).map((p) => {
      const scope = p.code === "AMFI" ? "MUTUAL_FUND" : "*";
      const categories = Object.fromEntries(
        ALL_ENTITLEMENT_CATEGORIES.map((cat) => [
          cat,
          defaultPolicyGuard.authorize({
            providerCode: p.code,
            usageCategory: cat,
            instrumentScope: scope,
          }),
        ]),
      );
      return {
        code: p.code,
        name: p.name,
        activeInFinora: p.activeInFinora,
        health: defaultProviderHealthMonitor.getState(p.code),
        entitlements: categories,
      };
    });
    return reply.send({
      success: true,
      data: {
        deploymentMode,
        providers,
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/market-data/candles/:instrumentId", async (req, reply) => {
    const params = instrumentParamsSchema.parse(req.params);
    const query = candlesQuerySchema.parse(req.query);

    // Derive instrument scope strictly from server-side DB record; never trust client scope
    const [inst] = await db
      .select()
      .from(instruments)
      .where(eq(instruments.id, params.instrumentId))
      .limit(1);
    if (!inst) {
      throw new AppError("Instrument not found", 404);
    }
    const derivedScope = resolveInstrumentScopeFromAssetClass(inst.assetClass);

    const result = await defaultCandleCacheService.getCachedCandles({
      providerCode: query.providerCode,
      instrumentId: inst.id,
      symbol: inst.symbol,
      interval: query.interval,
      instrumentScope: derivedScope,
    });
    return reply.send({
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/portfolio/performance", async (req, reply) => {
    const query = portfolioQuerySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const data = await getPortfolioPerformanceHistory(
      query.portfolioId,
      headers["x-investor-id"],
    );
    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });
}

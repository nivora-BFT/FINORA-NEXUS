import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  getInstrumentPriceHistory,
  getMarketDataOverview,
  runAmfiIngestion,
} from "../market-data/ingestionService.js";
import { getPortfolioPerformanceHistory } from "../market-data/performanceService.js";

const instrumentParamsSchema = z.object({
  instrumentId: z.string().uuid(),
});

const portfolioQuerySchema = z.object({
  portfolioId: z.string().uuid().optional(),
});

// Development/demo-only investor isolation header (not production authentication)
const headerSchema = z.object({
  "x-investor-id": z.string().uuid().optional(),
});

export async function marketDataRoutes(app: FastifyInstance) {
  app.get("/api/market-data/status", async (_req, reply) => {
    const data = await getMarketDataOverview();
    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/market-data/history/:instrumentId", async (req, reply) => {
    const params = instrumentParamsSchema.parse(req.params);
    const data = await getInstrumentPriceHistory(params.instrumentId);
    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/market-data/ingest/amfi", async (_req, reply) => {
    const summary = await runAmfiIngestion();
    return reply.code(summary.status === "FAILED" ? 502 : 200).send({
      success: summary.status !== "FAILED",
      data: summary,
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

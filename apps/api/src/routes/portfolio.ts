import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  getCashBalance,
  getPortfolioHoldings,
  getPortfolioSummary,
  listInstruments,
} from "../services/portfolioService.js";

const portfolioQuerySchema = z.object({
  portfolioId: z.string().uuid().optional(),
});

const headerSchema = z.object({
  "x-investor-id": z.string().uuid().optional(),
});

export async function portfolioRoutes(app: FastifyInstance) {
  app.get("/api/portfolio", async (req, reply) => {
    const query = portfolioQuerySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const data = await getPortfolioSummary(query.portfolioId, headers["x-investor-id"]);

    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/portfolio/holdings", async (req, reply) => {
    const query = portfolioQuerySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const { holdings } = await getPortfolioHoldings(query.portfolioId, headers["x-investor-id"]);

    return reply.send({
      success: true,
      data: holdings,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/portfolio/cash", async (req, reply) => {
    const query = portfolioQuerySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const cash = await getCashBalance(query.portfolioId, headers["x-investor-id"]);

    return reply.send({
      success: true,
      data: cash,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/instruments", async (_req, reply) => {
    const data = await listInstruments();
    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });
}

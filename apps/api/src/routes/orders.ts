import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  getActivity,
  getOrders,
  getTransactions,
  placePaperOrder,
  reconcilePortfolioLedger,
  simulateCashFlow,
} from "../services/portfolioService.js";

const querySchema = z.object({
  portfolioId: z.string().uuid().optional(),
});

// Development/demo-only investor isolation header (not production authentication)
const headerSchema = z.object({
  "x-investor-id": z.string().uuid().optional(),
  "idempotency-key": z.string().trim().min(1).max(128).optional(),
});

const createOrderSchema = z.object({
  portfolioId: z.string().uuid().optional(),
  instrumentId: z.string().uuid(),
  side: z.enum(["BUY", "SELL"]),
  orderType: z.enum(["MARKET", "LIMIT"]).optional(),
  quantity: z.number().positive(),
  limitPrice: z.number().positive().optional(),
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
});

const cashSimSchema = z.object({
  portfolioId: z.string().uuid().optional(),
  type: z.enum(["DEPOSIT", "WITHDRAWAL"]),
  amount: z.number().positive(),
  note: z.string().trim().max(240).optional(),
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
});

export async function orderRoutes(app: FastifyInstance) {
  app.get("/api/orders", async (req, reply) => {
    const query = querySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const data = await getOrders(query.portfolioId, headers["x-investor-id"]);

    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/orders", async (req, reply) => {
    const body = createOrderSchema.parse(req.body);
    const headers = headerSchema.parse(req.headers);
    const idempotencyKey = body.idempotencyKey ?? headers["idempotency-key"];

    const result = await placePaperOrder(
      { ...body, idempotencyKey },
      headers["x-investor-id"],
    );

    return reply.code(result.deduplicated ? 200 : 201).send({
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/transactions", async (req, reply) => {
    const query = querySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const data = await getTransactions(query.portfolioId, headers["x-investor-id"]);

    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/activity", async (req, reply) => {
    const query = querySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const data = await getActivity(query.portfolioId, headers["x-investor-id"]);

    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/portfolio/cash/simulate", async (req, reply) => {
    const body = cashSimSchema.parse(req.body);
    const headers = headerSchema.parse(req.headers);
    const idempotencyKey = body.idempotencyKey ?? headers["idempotency-key"];
    const data = await simulateCashFlow(
      { ...body, idempotencyKey },
      headers["x-investor-id"],
    );

    return reply.code(data.deduplicated ? 200 : 201).send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/portfolio/reconcile", async (req, reply) => {
    const query = querySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const data = await reconcilePortfolioLedger(query.portfolioId, headers["x-investor-id"]);

    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });
}

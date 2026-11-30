import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  getActivity,
  getOrders,
  getTransactions,
  placePaperOrder,
} from "../services/portfolioService.js";

const querySchema = z.object({
  portfolioId: z.string().uuid().optional(),
});

const headerSchema = z.object({
  "x-investor-id": z.string().uuid().optional(),
});

const createOrderSchema = z.object({
  portfolioId: z.string().uuid().optional(),
  instrumentId: z.string().uuid(),
  side: z.enum(["BUY", "SELL"]),
  orderType: z.enum(["MARKET", "LIMIT"]).optional(),
  quantity: z.number().positive(),
  limitPrice: z.number().positive().optional(),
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
    const result = await placePaperOrder(body, headers["x-investor-id"]);

    return reply.code(201).send({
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
}

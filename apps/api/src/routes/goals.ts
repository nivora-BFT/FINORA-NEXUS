import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createGoal, getGoals } from "../services/portfolioService.js";

const querySchema = z.object({
  portfolioId: z.string().uuid().optional(),
});

const headerSchema = z.object({
  "x-investor-id": z.string().uuid().optional(),
});

const createGoalSchema = z.object({
  portfolioId: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(140),
  icon: z.string().trim().max(16).optional(),
  targetAmount: z.number().positive(),
  currentAmount: z.number().min(0).optional(),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date"),
});

export async function goalRoutes(app: FastifyInstance) {
  app.get("/api/goals", async (req, reply) => {
    const query = querySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const data = await getGoals(query.portfolioId, headers["x-investor-id"]);

    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/goals", async (req, reply) => {
    const body = createGoalSchema.parse(req.body);
    const headers = headerSchema.parse(req.headers);
    const created = await createGoal(body, headers["x-investor-id"]);

    return reply.code(201).send({
      success: true,
      data: created,
      timestamp: new Date().toISOString(),
    });
  });
}

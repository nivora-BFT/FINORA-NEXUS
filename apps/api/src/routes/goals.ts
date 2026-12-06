import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createGoal, getGoals, updateGoal } from "../services/portfolioService.js";

const querySchema = z.object({
  portfolioId: z.string().uuid().optional(),
});

// Development/demo-only investor isolation header (not production authentication)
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
  priority: z.enum(["high", "medium", "low"]).optional(),
  monthlyContribution: z.number().min(0).optional(),
  notes: z.string().trim().max(500).optional(),
});

const updateGoalParamsSchema = z.object({
  goalId: z.string().uuid(),
});

const updateGoalSchema = z
  .object({
    name: z.string().trim().min(1).max(140).optional(),
    icon: z.string().trim().max(16).optional(),
    targetAmount: z.number().positive().optional(),
    currentAmount: z.number().min(0).optional(),
    targetDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date")
      .optional(),
    priority: z.enum(["high", "medium", "low"]).optional(),
    monthlyContribution: z.number().min(0).optional(),
    notes: z.string().trim().max(500).nullable().optional(),
    status: z.enum(["active", "completed", "paused", "archived"]).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field must be provided to update",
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

  app.patch("/api/goals/:goalId", async (req, reply) => {
    const params = updateGoalParamsSchema.parse(req.params);
    const body = updateGoalSchema.parse(req.body);
    const headers = headerSchema.parse(req.headers);
    const updated = await updateGoal(params.goalId, body, headers["x-investor-id"]);

    return reply.send({
      success: true,
      data: updated,
      timestamp: new Date().toISOString(),
    });
  });
}

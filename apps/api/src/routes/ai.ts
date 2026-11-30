import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { defaultAiProvider } from "../ai/provider.js";
import {
  chatWithWealthAgent,
  deleteAiConversation,
  listAiConversations,
} from "../ai/wealthAgent.js";

const querySchema = z.object({
  portfolioId: z.string().uuid().optional(),
});

const headerSchema = z.object({
  "x-investor-id": z.string().uuid().optional(),
});

const chatSchema = z.object({
  portfolioId: z.string().uuid().optional(),
  conversationId: z.string().uuid().optional(),
  message: z.string().trim().min(1).max(1500),
  persistHistory: z.boolean().optional(),
});

const convParamsSchema = z.object({
  conversationId: z.string().uuid(),
});

export async function aiRoutes(app: FastifyInstance) {
  app.get("/api/ai/status", async (_req, reply) => {
    const status = await defaultAiProvider.checkHealth();
    return reply.send({
      success: true,
      data: status,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/ai/conversations", async (req, reply) => {
    const query = querySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const data = await listAiConversations(query.portfolioId, headers["x-investor-id"]);
    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/ai/chat", async (req, reply) => {
    const body = chatSchema.parse(req.body);
    const headers = headerSchema.parse(req.headers);
    const data = await chatWithWealthAgent(body, headers["x-investor-id"]);
    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.delete("/api/ai/conversations/:conversationId", async (req, reply) => {
    const params = convParamsSchema.parse(req.params);
    const headers = headerSchema.parse(req.headers);
    await deleteAiConversation(params.conversationId, headers["x-investor-id"]);
    return reply.send({
      success: true,
      data: { deleted: true },
      timestamp: new Date().toISOString(),
    });
  });
}

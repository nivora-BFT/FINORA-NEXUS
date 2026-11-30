import type { FastifyInstance } from "fastify";
import { checkDatabaseConnection } from "../db/index.js";
import { defaultAiProvider } from "../ai/provider.js";

export async function healthRoutes(app: FastifyInstance) {
  app.get("/api/health", async (_req, reply) => {
    const uptime = process.uptime();
    const [dbConnected, aiStatus] = await Promise.all([
      checkDatabaseConnection(),
      defaultAiProvider.checkHealth(),
    ]);

    const health = {
      success: true,
      data: {
        status: dbConnected ? ("ok" as const) : ("degraded" as const),
        version: "0.2.0",
        uptime: Math.round(uptime),
        services: {
          api: true,
          database: dbConnected,
          ai: aiStatus.connected,
        },
      },
      timestamp: new Date().toISOString(),
    };

    return reply.send(health);
  });
}

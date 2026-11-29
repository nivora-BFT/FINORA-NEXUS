import type { FastifyInstance } from "fastify";

export async function healthRoutes(app: FastifyInstance) {
  app.get("/api/health", async (_req, reply) => {
    const uptime = process.uptime();

    // Check database connectivity (not connected yet — Phase 2)
    const dbConnected = false;

    // Check AI availability (not connected yet — Phase 2)
    const aiAvailable = false;

    const health = {
      success: true,
      data: {
        status: "ok" as const,
        version: "0.1.0",
        uptime: Math.round(uptime),
        services: {
          api: true,
          database: dbConnected,
          ai: aiAvailable,
        },
      },
      timestamp: new Date().toISOString(),
    };

    return reply.send(health);
  });
}

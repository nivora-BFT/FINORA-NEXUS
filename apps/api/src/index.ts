import Fastify from "fastify";
import cors from "@fastify/cors";
import { ZodError } from "zod";
import { env } from "./env.js";
import { healthRoutes } from "./routes/health.js";
import { portfolioRoutes } from "./routes/portfolio.js";
import { goalRoutes } from "./routes/goals.js";
import { orderRoutes } from "./routes/orders.js";
import { marketDataRoutes } from "./routes/marketData.js";
import { aiRoutes } from "./routes/ai.js";
import { investorProfileRoutes } from "./routes/investorProfile.js";
import { strategyRoutes } from "./routes/strategy.js";
import { riskRoutes } from "./routes/risk.js";
import { agentWorkflowRoutes } from "./routes/agentWorkflow.js";
import { AppError } from "./services/portfolioService.js";

export async function buildApp(options: { logger?: boolean } = {}) {
  const app = Fastify({ logger: options.logger ?? true });

  await app.register(cors, { origin: true });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({
        success: false,
        error: err.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; "),
        timestamp: new Date().toISOString(),
      });
    }
    if (err instanceof AppError) {
      return reply.code(err.statusCode).send({
        success: false,
        error: err.message,
        timestamp: new Date().toISOString(),
      });
    }
    app.log.error(err);
    return reply.code(500).send({
      success: false,
      error: "Internal server error",
      timestamp: new Date().toISOString(),
    });
  });

  await app.register(healthRoutes);
  await app.register(portfolioRoutes);
  await app.register(goalRoutes);
  await app.register(orderRoutes);
  await app.register(marketDataRoutes);
  await app.register(aiRoutes);
  await app.register(investorProfileRoutes);
  await app.register(strategyRoutes);
  await app.register(riskRoutes);
  await app.register(agentWorkflowRoutes);

  return app;
}

const isMain = process.argv[1]?.endsWith("index.js") || process.argv[1]?.endsWith("index.ts");
if (isMain) {
  const app = await buildApp({ logger: true });
  try {
    await app.listen({ port: env.port, host: env.host });
    console.log(`🚀 Finora API running at http://localhost:${env.port}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

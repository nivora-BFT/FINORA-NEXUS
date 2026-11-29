import Fastify from "fastify";
import cors from "@fastify/cors";
import { env } from "./env.js";
import { healthRoutes } from "./routes/health.js";
import { portfolioRoutes } from "./routes/portfolio.js";

const app = Fastify({ logger: true });

await app.register(cors, { origin: true });

await app.register(healthRoutes);
await app.register(portfolioRoutes);

try {
  await app.listen({ port: env.port, host: env.host });
  console.log(`🚀 Finora API running at http://localhost:${env.port}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

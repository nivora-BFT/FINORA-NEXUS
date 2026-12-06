import Fastify from "fastify";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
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
import { authRoutes } from "./routes/auth.js";
import { reportRoutes } from "./routes/reports.js";
import { marketWatchRoutes } from "./routes/marketWatch.js";
import { streamEngine } from "./market-data/streamingEngine.js";
import {
  SESSION_COOKIE_NAME,
  getSessionFromToken,
  parseCookieHeader,
} from "./services/authService.js";
import {
  type FirebaseTokenVerifier,
  defaultFirebaseTokenVerifier,
  isFirebaseAuthConfigured,
  resolveOrProvisionInvestorFromFirebase,
  verifyBearerFirebaseToken,
} from "./services/firebaseAuthAdapter.js";
import { AppError } from "./services/portfolioService.js";

export async function buildApp(
  options: {
    logger?: boolean;
    enableRateLimit?: boolean;
    firebaseTokenVerifier?: FirebaseTokenVerifier;
    requireFirebaseConfigured?: boolean;
  } = {},
) {
  const app = Fastify({ logger: options.logger ?? true, trustProxy: true });

  const allowedOriginsRaw = process.env.CORS_ORIGINS?.trim();
  const allowedOrigins = allowedOriginsRaw
    ? allowedOriginsRaw.split(",").map((s) => s.trim()).filter(Boolean)
    : [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://finoranexus.web.app",
        "https://finoranexus.firebaseapp.com",
      ];

  const enforceAllowlist =
    process.env.NODE_ENV === "production" || env.finoraMode === "public";

  await app.register(cors, {
    origin: enforceAllowlist ? allowedOrigins : true,
    credentials: true,
  });
  await app.register(websocket);

  // Security headers
  app.addHook("onSend", async (_req, reply, payload) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
    reply.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    return payload;
  });

  // Simple in-memory rate limiter for auth routes (zero external dependencies)
  const authHits = new Map<string, { count: number; resetAt: number }>();
  if (options.enableRateLimit ?? process.env.NODE_ENV !== "test") {
    app.addHook("onRequest", async (req, reply) => {
      if (!req.url.startsWith("/api/auth/")) return;
      const isReadOnlyMe = req.method === "GET" && req.url.startsWith("/api/auth/me");
      const maxRequests = isReadOnlyMe ? 300 : 30;
      const bucketKey = `${req.ip || "local"}:${isReadOnlyMe ? "me" : "auth_mut"}`;
      const now = Date.now();
      const entry = authHits.get(bucketKey);
      if (!entry || now > entry.resetAt) {
        authHits.set(bucketKey, { count: 1, resetAt: now + 60_000 });
        return;
      }
      entry.count++;
      if (entry.count > maxRequests) {
        return reply.code(429).send({
          success: false,
          error: "Too many authentication requests. Please wait a minute.",
          timestamp: new Date().toISOString(),
        });
      }
    });
  }

  // Session authentication, Firebase Bearer verification & CSRF enforcement
  app.addHook("preHandler", async (req, reply) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      delete req.headers["x-investor-id"];
      const verifier = options.firebaseTokenVerifier ?? defaultFirebaseTokenVerifier;
      const requireCfg = options.requireFirebaseConfigured ?? isFirebaseAuthConfigured();
      const claims = await verifyBearerFirebaseToken(authHeader, verifier, requireCfg);
      const investor = await resolveOrProvisionInvestorFromFirebase(claims, req.ip);
      req.headers["x-investor-id"] = investor.id;
      return;
    }

    const cookies = parseCookieHeader(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (rawToken) {
      const session = await getSessionFromToken(rawToken);
      if (!session) {
        delete req.headers["x-investor-id"];
        if (!req.url.startsWith("/api/auth/")) {
          return reply.code(401).send({
            success: false,
            error: "Invalid or expired session",
            timestamp: new Date().toISOString(),
          });
        }
        return;
      }

      // Override any client-supplied header with verified session investor ID
      req.headers["x-investor-id"] = session.investor.id;

      // Enforce CSRF token on state-changing requests authenticated via cookie
      const isMutating = ["POST", "PATCH", "PUT", "DELETE"].includes(req.method);
      const isAuthExempt = [
        "/api/auth/login",
        "/api/auth/register",
        "/api/auth/demo-login",
      ].includes(req.url);
      if (isMutating && !isAuthExempt) {
        const csrfHeader = req.headers["x-csrf-token"];
        if (csrfHeader !== session.csrfToken) {
          return reply.code(403).send({
            success: false,
            error: "CSRF token missing or invalid",
            timestamp: new Date().toISOString(),
          });
        }
      }
    } else if (process.env.NODE_ENV === "production" || env.finoraMode === "public") {
      // Never trust arbitrary client identity headers in production or public mode
      delete req.headers["x-investor-id"];
    }
  });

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
  await app.register(authRoutes);
  await app.register(portfolioRoutes);
  await app.register(goalRoutes);
  await app.register(orderRoutes);
  await app.register(marketDataRoutes);
  await app.register(aiRoutes);
  await app.register(investorProfileRoutes);
  await app.register(strategyRoutes);
  await app.register(riskRoutes);
  await app.register(agentWorkflowRoutes);
  await app.register(reportRoutes);
  await app.register(marketWatchRoutes);

  return app;
}

const isMain = process.argv[1]?.endsWith("index.js") || process.argv[1]?.endsWith("index.ts");
if (isMain) {
  const app = await buildApp({ logger: true });
  streamEngine.startHeartbeat();
  try {
    await app.listen({ port: env.port, host: env.host });
    console.log(`🚀 Finora API running at http://localhost:${env.port}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

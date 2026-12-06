import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/index.js";
import { investors } from "../db/schema.js";
import {
  SESSION_COOKIE_NAME,
  getSessionFromToken,
  loginDemoInvestor,
  loginInvestor,
  logoutSession,
  parseCookieHeader,
  registerInvestor,
  rotatePasswordLocal,
} from "../services/authService.js";
import {
  isFirebaseAuthConfigured,
  resolveOrProvisionInvestorFromFirebase,
  verifyBearerFirebaseToken,
} from "../services/firebaseAuthAdapter.js";
import { defaultPolicyGuard } from "../market-data/policyGuard.js";
import { AppError } from "../services/portfolioService.js";

const registerSchema = z.object({
  email: z.string().trim().email().max(255),
  fullName: z.string().trim().min(2).max(160),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

function formatSessionCookie(token: string, maxAgeSeconds: number): string {
  const isProd = process.env.NODE_ENV === "production";
  const sameSite = isProd ? "None" : "Lax";
  const secure = isProd ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=${sameSite}; Path=/; Max-Age=${maxAgeSeconds}${secure}`;
}

export async function authRoutes(app: FastifyInstance) {
  app.post("/api/auth/register", async (req, reply) => {
    const body = registerSchema.parse(req.body);
    const result = await registerInvestor({
      ...body,
      ipAddress: req.ip,
    });
    reply.header("Set-Cookie", formatSessionCookie(result.rawToken, 7 * 24 * 3600));
    return reply.code(201).send({
      success: true,
      data: {
        investor: result.investor,
        csrfToken: result.csrfToken,
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/auth/login", async (req, reply) => {
    const body = loginSchema.parse(req.body);
    const result = await loginInvestor({
      ...body,
      ipAddress: req.ip,
    });
    reply.header("Set-Cookie", formatSessionCookie(result.rawToken, 7 * 24 * 3600));
    return reply.send({
      success: true,
      data: {
        investor: result.investor,
        csrfToken: result.csrfToken,
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/auth/demo-login", async (req, reply) => {
    if (defaultPolicyGuard.getDeploymentMode() === "public") {
      throw new AppError("Demo investor login is disabled in Public Mode.", 403);
    }
    const result = await loginDemoInvestor(req.ip);
    reply.header("Set-Cookie", formatSessionCookie(result.rawToken, 7 * 24 * 3600));
    return reply.send({
      success: true,
      data: {
        investor: result.investor,
        csrfToken: result.csrfToken,
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/auth/me", async (req, reply) => {
    const cookies = parseCookieHeader(req.headers.cookie);
    const session = await getSessionFromToken(cookies[SESSION_COOKIE_NAME]);
    if (session) {
      return reply.send({
        success: true,
        data: {
          authenticated: true,
          authMode: "local" as const,
          investor: session.investor,
          csrfToken: session.csrfToken,
        },
        timestamp: new Date().toISOString(),
      });
    }

    const authHeader = req.headers.authorization;
    const verifiedInvestorId =
      typeof req.headers["x-investor-id"] === "string" ? req.headers["x-investor-id"] : null;
    if (authHeader && authHeader.startsWith("Bearer ") && verifiedInvestorId) {
      const [investor] = await db
        .select({
          id: investors.id,
          email: investors.email,
          fullName: investors.fullName,
          role: investors.role,
        })
        .from(investors)
        .where(eq(investors.id, verifiedInvestorId))
        .limit(1);
      if (investor) {
        return reply.send({
          success: true,
          data: {
            authenticated: true,
            authMode: "firebase" as const,
            investor,
            csrfToken: null,
          },
          timestamp: new Date().toISOString(),
        });
      }
    }

    return reply.send({
      success: true,
      data: {
        authenticated: false,
        authMode: null,
        investor: null,
        csrfToken: null,
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/auth/providers", async (_req, reply) => {
    return reply.send({
      success: true,
      data: {
        localCookieAuth: true,
        firebaseAuthConfigured: isFirebaseAuthConfigured(),
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/auth/firebase/exchange", async (req, reply) => {
    const verifiedInvestorId =
      typeof req.headers["x-investor-id"] === "string" ? req.headers["x-investor-id"] : null;
    if (req.headers.authorization?.startsWith("Bearer ") && verifiedInvestorId) {
      const [investor] = await db
        .select({
          id: investors.id,
          email: investors.email,
          fullName: investors.fullName,
          role: investors.role,
        })
        .from(investors)
        .where(eq(investors.id, verifiedInvestorId))
        .limit(1);
      if (investor) {
        return reply.send({
          success: true,
          data: {
            investor,
            authMode: "firebase_bearer",
          },
          timestamp: new Date().toISOString(),
        });
      }
    }

    const body = (req.body as { idToken?: string } | undefined) ?? {};
    const authHeader =
      req.headers.authorization ??
      (typeof body.idToken === "string" ? `Bearer ${body.idToken}` : undefined);
    const claims = await verifyBearerFirebaseToken(authHeader);
    const investor = await resolveOrProvisionInvestorFromFirebase(claims, req.ip);
    return reply.send({
      success: true,
      data: {
        investor,
        authMode: "firebase_bearer",
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/auth/logout", async (req, reply) => {
    const cookies = parseCookieHeader(req.headers.cookie);
    await logoutSession(cookies[SESSION_COOKIE_NAME], req.ip);
    reply.header("Set-Cookie", formatSessionCookie("", 0));
    return reply.send({
      success: true,
      data: { loggedOut: true },
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/auth/change-password", async (req, reply) => {
    const cookies = parseCookieHeader(req.headers.cookie);
    const session = await getSessionFromToken(cookies[SESSION_COOKIE_NAME]);
    if (!session) {
      throw new AppError("Authentication required", 401);
    }
    const body = changePasswordSchema.parse(req.body);
    await rotatePasswordLocal({
      investorId: session.investor.id,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
      ipAddress: req.ip,
    });
    return reply.send({
      success: true,
      data: { updated: true },
      timestamp: new Date().toISOString(),
    });
  });
}

import type { FastifyInstance } from "fastify";
import { z } from "zod";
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
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secure}`;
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
    return reply.send({
      success: true,
      data: session
        ? {
            authenticated: true,
            investor: session.investor,
            csrfToken: session.csrfToken,
          }
        : {
            authenticated: false,
            investor: null,
            csrfToken: null,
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

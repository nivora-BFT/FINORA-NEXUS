import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { db } from "../db/index.js";
import {
  authSessions,
  cashBalances,
  investors,
  portfolios,
  securityAuditLogs,
} from "../db/schema.js";
import { DEMO_INVESTOR_EMAIL } from "../db/seed.js";
import { AppError } from "./portfolioService.js";

export const SESSION_COOKIE_NAME = "finora_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return timingSafeEqual(keyBuf, derivedBuf);
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = decodeURIComponent(part.slice(idx + 1).trim());
    map[k] = v;
  }
  return map;
}

export async function logSecurityEvent(params: {
  investorId?: string | null;
  eventType: string;
  ipAddress?: string;
  detail: string;
}) {
  await db.insert(securityAuditLogs).values({
    investorId: params.investorId ?? null,
    eventType: params.eventType,
    ipAddress: params.ipAddress ?? null,
    detail: params.detail,
  });
}

async function issueSession(investorId: string) {
  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(authSessions).values({
    investorId,
    tokenHash,
    csrfToken,
    expiresAt,
  });

  return { rawToken, csrfToken, expiresAt };
}

export async function registerInvestor(input: {
  email: string;
  fullName: string;
  password: string;
  ipAddress?: string;
}) {
  const emailNorm = input.email.trim().toLowerCase();
  const [existing] = await db
    .select()
    .from(investors)
    .where(eq(investors.email, emailNorm))
    .limit(1);

  if (existing) {
    throw new AppError("An account with this email already exists", 409);
  }

  const passwordHash = hashPassword(input.password);
  const created = await db.transaction(async (tx) => {
    const [inv] = await tx
      .insert(investors)
      .values({
        email: emailNorm,
        fullName: input.fullName.trim(),
        passwordHash,
        role: "investor",
        isDemo: false,
      })
      .returning();

    const [port] = await tx
      .insert(portfolios)
      .values({
        investorId: inv.id,
        name: `${inv.fullName}'s Paper Portfolio`,
        currency: "INR",
        status: "paper_only",
        isIllustrative: false,
      })
      .returning();

    await tx.insert(cashBalances).values({
      portfolioId: port.id,
      currency: "INR",
      availableAmount: "100000.0000",
      reservedAmount: "0.0000",
    });

    await tx.insert(securityAuditLogs).values({
      investorId: inv.id,
      eventType: "AUTH_REGISTER",
      ipAddress: input.ipAddress ?? null,
      detail: "New investor account registered",
    });

    return inv;
  });

  const session = await issueSession(created.id);
  return {
    investor: {
      id: created.id,
      email: created.email,
      fullName: created.fullName,
      role: created.role,
    },
    ...session,
  };
}

export async function loginInvestor(input: {
  email: string;
  password: string;
  ipAddress?: string;
}) {
  const emailNorm = input.email.trim().toLowerCase();
  const [inv] = await db
    .select()
    .from(investors)
    .where(eq(investors.email, emailNorm))
    .limit(1);

  if (!inv || !inv.passwordHash || !verifyPassword(input.password, inv.passwordHash)) {
    await logSecurityEvent({
      investorId: inv?.id ?? null,
      eventType: "AUTH_LOGIN_FAILED",
      ipAddress: input.ipAddress,
      detail: `Failed login attempt for ${emailNorm}`,
    });
    throw new AppError("Invalid email or password", 401);
  }

  await logSecurityEvent({
    investorId: inv.id,
    eventType: "AUTH_LOGIN",
    ipAddress: input.ipAddress,
    detail: "Investor signed in",
  });

  const session = await issueSession(inv.id);
  return {
    investor: {
      id: inv.id,
      email: inv.email,
      fullName: inv.fullName,
      role: inv.role,
    },
    ...session,
  };
}

export async function loginDemoInvestor(ipAddress?: string) {
  if (process.env.NODE_ENV === "production") {
    throw new AppError("Demo login is disabled in production", 403);
  }

  const [demo] = await db
    .select()
    .from(investors)
    .where(eq(investors.email, DEMO_INVESTOR_EMAIL))
    .limit(1);

  if (!demo) {
    throw new AppError("Demo investor not found", 404);
  }

  await logSecurityEvent({
    investorId: demo.id,
    eventType: "AUTH_DEMO_LOGIN",
    ipAddress,
    detail: "Local demo session started",
  });

  const session = await issueSession(demo.id);
  return {
    investor: {
      id: demo.id,
      email: demo.email,
      fullName: demo.fullName,
      role: demo.role,
    },
    ...session,
  };
}

export async function getSessionFromToken(rawToken?: string) {
  if (!rawToken) return null;
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();

  const [row] = await db
    .select({
      session: authSessions,
      investor: investors,
    })
    .from(authSessions)
    .innerJoin(investors, eq(authSessions.investorId, investors.id))
    .where(
      and(
        eq(authSessions.tokenHash, tokenHash),
        isNull(authSessions.revokedAt),
        gt(authSessions.expiresAt, now),
      ),
    )
    .limit(1);

  if (!row) return null;

  return {
    sessionId: row.session.id,
    csrfToken: row.session.csrfToken,
    investor: {
      id: row.investor.id,
      email: row.investor.email,
      fullName: row.investor.fullName,
      role: row.investor.role,
    },
  };
}

export async function logoutSession(rawToken?: string, ipAddress?: string) {
  if (!rawToken) return;
  const tokenHash = hashSessionToken(rawToken);
  const [revoked] = await db
    .update(authSessions)
    .set({ revokedAt: new Date() })
    .where(eq(authSessions.tokenHash, tokenHash))
    .returning();

  if (revoked) {
    await logSecurityEvent({
      investorId: revoked.investorId,
      eventType: "AUTH_LOGOUT",
      ipAddress,
      detail: "Session revoked on logout",
    });
  }
}

export async function rotatePasswordLocal(input: {
  investorId: string;
  currentPassword: string;
  newPassword: string;
  ipAddress?: string;
}) {
  const [inv] = await db
    .select()
    .from(investors)
    .where(eq(investors.id, input.investorId))
    .limit(1);

  if (!inv || !inv.passwordHash || !verifyPassword(input.currentPassword, inv.passwordHash)) {
    throw new AppError("Current password is incorrect", 401);
  }

  const newHash = hashPassword(input.newPassword);
  await db
    .update(investors)
    .set({ passwordHash: newHash, updatedAt: new Date() })
    .where(eq(investors.id, inv.id));

  await logSecurityEvent({
    investorId: inv.id,
    eventType: "AUTH_PASSWORD_CHANGED",
    ipAddress: input.ipAddress,
    detail: "Investor rotated password locally",
  });
}

/**
 * Resolve authenticated investor for a Fastify request.
 * 1. Always prefers verified HttpOnly `finora_session` cookie (ignores client headers).
 * 2. In non-production dev/test mode, allows explicit `x-investor-id` only if no session cookie.
 */
export async function resolveAuthenticatedInvestorId(
  req: FastifyRequest,
): Promise<string | undefined> {
  const cookies = parseCookieHeader(req.headers.cookie);
  const session = await getSessionFromToken(cookies[SESSION_COOKIE_NAME]);
  if (session) {
    return session.investor.id;
  }

  if (process.env.NODE_ENV !== "production") {
    const headerVal = req.headers["x-investor-id"];
    if (typeof headerVal === "string" && headerVal.length > 0) {
      return headerVal;
    }
  }
  return undefined;
}

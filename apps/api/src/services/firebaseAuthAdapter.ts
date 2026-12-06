import { eq } from "drizzle-orm";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { db } from "../db/index.js";
import { cashBalances, investors, portfolios, securityAuditLogs } from "../db/schema.js";
import { AppError } from "./portfolioService.js";

export interface VerifiedFirebaseClaims {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

export interface FirebaseTokenVerifier {
  verifyIdToken(idToken: string): Promise<VerifiedFirebaseClaims>;
}

export function isFirebaseAuthConfigured(): boolean {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID?.trim() ||
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim(),
  );
}

let cachedFirebaseApp: App | null = null;

function getOrInitFirebaseApp(): App {
  if (cachedFirebaseApp) return cachedFirebaseApp;
  const existing = getApps();
  if (existing.length > 0) {
    cachedFirebaseApp = existing[0];
    return cachedFirebaseApp;
  }

  const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();

  if (serviceAccountRaw) {
    const parsed = JSON.parse(serviceAccountRaw) as {
      project_id?: string;
      client_email?: string;
      private_key?: string;
    };
    cachedFirebaseApp = initializeApp({
      credential: cert(parsed as Parameters<typeof cert>[0]),
      projectId: projectId || parsed.project_id,
    });
    return cachedFirebaseApp;
  }

  cachedFirebaseApp = initializeApp(projectId ? { projectId } : undefined);
  return cachedFirebaseApp;
}

export const defaultFirebaseTokenVerifier: FirebaseTokenVerifier = {
  async verifyIdToken(idToken: string): Promise<VerifiedFirebaseClaims> {
    if (!isFirebaseAuthConfigured()) {
      throw new AppError("Firebase authentication is not configured on this server.", 401);
    }
    const app = getOrInitFirebaseApp();
    const decoded = await getAuth(app).verifyIdToken(idToken, true);
    if (!decoded.email) {
      throw new AppError("Firebase token does not contain a verified email claim.", 401);
    }
    return {
      uid: decoded.uid,
      email: decoded.email.toLowerCase(),
      emailVerified: Boolean(decoded.email_verified),
      name: typeof decoded.name === "string" ? decoded.name : undefined,
    };
  },
};

/**
 * Extract and verify a Firebase Bearer token fail-closed.
 * Never trusts client-supplied UIDs or unverified tokens.
 */
export async function verifyBearerFirebaseToken(
  authHeader: string | undefined,
  verifier: FirebaseTokenVerifier = defaultFirebaseTokenVerifier,
  requireConfigured = isFirebaseAuthConfigured(),
): Promise<VerifiedFirebaseClaims> {
  if (!requireConfigured) {
    throw new AppError("Firebase authentication is not configured on this server.", 401);
  }
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new AppError("Missing or malformed Authorization Bearer token.", 401);
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    throw new AppError("Empty Firebase ID token.", 401);
  }

  try {
    const claims = await verifier.verifyIdToken(token);
    if (!claims.uid || !claims.email) {
      throw new AppError("Firebase token missing required identity claims.", 401);
    }
    if (!claims.emailVerified) {
      throw new AppError("Firebase email must be verified before accessing FINORA.", 403);
    }
    return claims;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError("Invalid or expired Firebase ID token.", 401);
  }
}

/**
 * Resolve an existing PostgreSQL investor by verified Firebase UID or email, or atomically
 * provision a new investor + paper portfolio + default cash balance without duplicating accounts.
 * Rejects account-linking conflicts when an email is already bound to a different Firebase UID.
 */
export async function resolveOrProvisionInvestorFromFirebase(
  claims: VerifiedFirebaseClaims,
  ipAddress?: string,
): Promise<{ id: string; email: string; fullName: string; role: string }> {
  const normalizedEmail = claims.email.trim().toLowerCase();

  return await db.transaction(async (tx) => {
    const [byUid] = await tx
      .select()
      .from(investors)
      .where(eq(investors.firebaseUid, claims.uid))
      .limit(1);

    if (byUid) {
      if (byUid.email.toLowerCase() !== normalizedEmail) {
        throw new AppError(
          "Account linking conflict: Firebase UID is already linked to a different email.",
          409,
        );
      }
      await tx.insert(securityAuditLogs).values({
        investorId: byUid.id,
        eventType: "FIREBASE_AUTH_LOGIN",
        ipAddress: ipAddress ?? null,
        detail: `Verified Firebase login for UID ${claims.uid}`,
      });
      return {
        id: byUid.id,
        email: byUid.email,
        fullName: byUid.fullName,
        role: byUid.role,
      };
    }

    const [byEmail] = await tx
      .select()
      .from(investors)
      .where(eq(investors.email, normalizedEmail))
      .limit(1);

    if (byEmail) {
      if (byEmail.firebaseUid && byEmail.firebaseUid !== claims.uid) {
        throw new AppError(
          "Account linking conflict: email is already linked to a different Firebase UID.",
          409,
        );
      }
      if (!byEmail.firebaseUid) {
        await tx
          .update(investors)
          .set({ firebaseUid: claims.uid, updatedAt: new Date() })
          .where(eq(investors.id, byEmail.id));
      }
      await tx.insert(securityAuditLogs).values({
        investorId: byEmail.id,
        eventType: "FIREBASE_AUTH_LOGIN",
        ipAddress: ipAddress ?? null,
        detail: `Linked & verified Firebase UID ${claims.uid}`,
      });
      return {
        id: byEmail.id,
        email: byEmail.email,
        fullName: byEmail.fullName,
        role: byEmail.role,
      };
    }

    const displayName = claims.name?.trim() || normalizedEmail.split("@")[0] || "FINORA Investor";
    const [created] = await tx
      .insert(investors)
      .values({
        email: normalizedEmail,
        firebaseUid: claims.uid,
        fullName: displayName.slice(0, 160),
        riskProfile: "moderate",
        role: "USER",
        isDemo: false,
      })
      .returning();

    const [portfolio] = await tx
      .insert(portfolios)
      .values({
        investorId: created.id,
        name: `${displayName}'s Paper Portfolio`,
        currency: "INR",
        status: "paper_only",
        isIllustrative: true,
      })
      .returning();

    await tx.insert(cashBalances).values({
      portfolioId: portfolio.id,
      currency: "INR",
      availableAmount: "500000.0000",
      reservedAmount: "0.0000",
    });

    await tx.insert(securityAuditLogs).values({
      investorId: created.id,
      eventType: "FIREBASE_AUTH_REGISTER",
      ipAddress: ipAddress ?? null,
      detail: `Provisioned investor from verified Firebase UID ${claims.uid}`,
    });

    return {
      id: created.id,
      email: created.email,
      fullName: created.fullName,
      role: created.role,
    };
  });
}

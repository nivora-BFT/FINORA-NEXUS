# FINORA NEXUS — Firebase + Google Sheets Integration Guide (₹0-Compatible)

> **Proprietary Notice:** FINORA NEXUS is proprietary software (`FINORA — A NIVORA Product`). This guide documents the local-ready architecture for Firebase Hosting, Firebase Authentication, and Google Sheets + Apps Script staging.

---

## 1. Architecture & Data Flow

```
[React/Vite SPA (Firebase Hosting)]
        │  HTTPS + Firebase ID Token (or HttpOnly Cookie in local dev)
        ▼
[Fastify API (apps/api)]  ◄─── X-Finora-Sheets-Secret ─── [Google Apps Script]
        │                                                          ▲
        ├── Firebase Admin SDK (verifyIdToken)                     │
        ├── Entitlement & Provenance Guard (MF-1..MF-10A)    [Google Sheets: Staging_Feed]
        ├── Deterministic Quant (@finora/quant)
        ├── Local Ollama (qwen3:1.7b, optional)
        ▼
[PostgreSQL 16 (Authoritative Financial Database)]
```

Key architectural invariants:
- **PostgreSQL remains authoritative** for all portfolios, holdings, cash, orders, fills, goals, and audit logs.
- **Google Sheets is staging-only**: rows pushed to `POST /api/market-data/ingest/sheets` are validated by Zod, timestamp skew (`MAX_FUTURE_CLOCK_SKEW_MS = 60s`), and `defaultPolicyGuard` before any write to `instrument_price_history`.

---

## 2. Firebase Authentication Setup

1. Create a Firebase project on the free **Spark** plan and enable **Email/Password** or **Google** sign-in.
2. Backend configuration (server-only, never in `apps/web`):
   - Set `FIREBASE_PROJECT_ID` and either `GOOGLE_APPLICATION_CREDENTIALS` or `FIREBASE_SERVICE_ACCOUNT_JSON`.
   - When unset, FINORA runs with local `scrypt` + `HttpOnly` cookie sessions (`localhost` dev requires no Firebase credentials).
   - When configured, `Authorization: Bearer <idToken>` is verified by `firebase-admin` (`verifyBearerFirebaseToken` in `apps/api/src/services/firebaseAuthAdapter.ts`), failing closed on invalid, expired, or unverified-email tokens.
3. Endpoints:
   - `GET /api/auth/providers` — reports `{ localCookieAuth: true, firebaseAuthConfigured: boolean }`.
   - `POST /api/auth/firebase/exchange` — verifies a Firebase ID token and resolves/provisions the investor in PostgreSQL without duplicating existing accounts.

---

## 3. Firebase Hosting Readiness (Not Deployed)

- `firebase.json` serves `apps/web/dist` with SPA fallback rewrite (`** -> /index.html`) and security headers (`nosniff`, `DENY`, `strict-origin-when-cross-origin`).
- Copy `.firebaserc.example` to `.firebaserc` and set your project ID before running `firebase deploy --only hosting`.
- **API Routing Strategy:** Set `VITE_API_URL` at build time to your Fastify API origin (e.g. Cloud Run or reverse proxy) with CORS enabled, or attach a `/api/**` Cloud Run rewrite in `firebase.json` when deploying the backend.

---

## 4. Google Sheets + Apps Script Setup

1. Create a Google Sheet with `Staging_Feed` and `Sync_Logs` tabs matching `integrations/google-sheets/SPREADSHEET_SCHEMA.md`.
2. Open **Extensions → Apps Script** and paste `integrations/google-sheets/Code.gs`.
3. In **Project Settings → Script Properties**, set:
   - `FINORA_INGEST_URL`: `https://<your-api-host>/api/market-data/ingest/sheets`
   - `FINORA_SHEETS_SECRET`: matching `SHEETS_INGESTION_SECRET` in `apps/api/.env`
4. Run `seedSyntheticSampleRows()` to test with synthetic fixtures, then `installScheduledTriggers()` for 6-hour scheduled syncs.

---

## 5. ₹0 Budget & Billing-Account Assessment

- **Free / No Billing Required:** Firebase Hosting (Spark plan, 10 GB storage / 360 MB/day transfer), Firebase Authentication (Spark plan, Email/Google up to 50k MAUs), Google Sheets + Apps Script time-driven triggers, local Docker PostgreSQL, and local Ollama `qwen3:1.7b`.
- **May Require a Cloud Billing Account (Blaze) if Deployed Externally:** Hosting the Fastify API + PostgreSQL on Google Cloud Run / Cloud SQL, or calling external non-Google APIs from Firebase Cloud Functions. Keeping the Fastify API + PostgreSQL local or on a ₹0 self-hosted/free tier avoids Firebase Blaze billing.

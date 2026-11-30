# Finora — Operational Runbook, Security Checklist & Known Limitations

## 1. Security Checklist
- [x] Passwords hashed with `node:crypto` `scryptSync` + per-user random salt + `timingSafeEqual`.
- [x] `HttpOnly`, `SameSite=Lax` session cookies (`finora_session`) with SHA-256 hashed tokens in `auth_sessions`.
- [x] CSRF token enforcement (`X-CSRF-Token`) on cookie-authenticated mutations.
- [x] Security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`).
- [x] In-memory rate limiting on `/api/auth/*`.
- [x] `NODE_ENV=production` disables `x-investor-id` header fallback and `/api/auth/demo-login`.
- [x] `security_audit_logs` records registration, login, failed login, logout, and password rotation.

## 2. Operational Runbook
- **Health Check:** `GET /api/health` verifies PostgreSQL (`SELECT 1`) and local Ollama (`/api/tags`).
- **Manual AMFI Sync:** `npm run ingest:amfi -w apps/api` (idempotent; personal/local use only).
- **Backup & Restore:** See `docs/DATABASE_BACKUP_AND_RECOVERY.md`.

## 3. Regulatory, Legal & Known Limitations (Release Readiness Assessment)
1. **Not SEBI-Registered Advice:** Finora is an educational, paper-trading, and personal wealth-intelligence prototype. It does not provide SEBI-registered investment advice or regulatory suitability certification.
2. **Market-Data Licensing:** AMFI `NAVAll.txt` is restricted to personal/non-commercial use; live NSE/BSE equity & index feeds require paid commercial licensing.
3. **Production Readiness Status:** **Ready for local personal/educational use; NOT cleared for public commercial launch** until AMFI/exchange commercial data licenses, HTTPS TLS termination, external email/MFA recovery, and regulatory compliance reviews are completed.
4. **Known Minor UI/Technical Notes:**
   - External Google Fonts `.woff2` requests may fail in offline/sandboxed environments (system sans-serif fallback renders cleanly).
   - AI assistant responses render plain text (`whitespace-pre-wrap`), so markdown `**bold**` markers from `qwen3:1.7b` appear literally.
   - `Recharts` vendor chunk (`AssetAllocation` ~401 kB) is lazy-loaded only on chart routes.

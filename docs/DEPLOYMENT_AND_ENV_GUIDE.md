# Finora — Deployment, Environment & Migration Guide

## 1. Architecture Summary (₹0 Local / Self-Hosted Stack)
- **Frontend:** React 19 + TypeScript + Vite (`apps/web`, route-split via `React.lazy`)
- **Backend API:** Fastify 5 + TypeScript + Zod (`apps/api`)
- **Database:** PostgreSQL 16 + Drizzle ORM (`apps/api/drizzle/`, 26 tables across 9 additive migrations)
- **Quant Engine:** Pure TypeScript (`packages/quant`)
- **Shared Types:** `@finora/shared` (`packages/shared`)
- **Local AI:** Ollama (`qwen3:1.7b` at `http://localhost:11434`, backend-only)

## 2. Environment Configuration
Copy `.env.example` to `.env` and configure:
- `DATABASE_URL`: PostgreSQL 16 connection string
- `API_PORT`: `3001`, `API_HOST`: `0.0.0.0`
- `VITE_API_URL`: `http://localhost:3001`
- `OLLAMA_BASE_URL`: `http://localhost:11434`, `OLLAMA_MODEL`: `qwen3:1.7b`
- `NODE_ENV`: Set to `production` when deploying to disable demo login and `x-investor-id` header fallback.

## 3. Database Migration Guide
```bash
docker compose up -d
npm run db:migrate -w apps/api
npm run db:seed -w apps/api   # Idempotent illustrative demo seed (optional)
```

## 4. Zero-Cost Feasibility
- All software dependencies are permissive open-source (`MIT`, `ISC`, `Apache-2.0`, `BSD-3-Clause`, `CC-BY-4.0`).
- Local execution (Docker PostgreSQL + Ollama + Node.js) costs **₹0**.
- External cloud deployment is **not** performed automatically and requires separate user authorization and hosting-tier verification.

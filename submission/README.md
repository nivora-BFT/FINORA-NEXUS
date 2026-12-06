# FINORA NEXUS

**FINORA — A NIVORA Product**  
AI-powered, deterministic multi-asset wealth intelligence platform for Indian investors.  
Live Frontend Preview: https://finoranexus.web.app

---

## Problem & Solution

### The Problem
Retail and aspiring investors often rely on fragmented spreadsheets, opaque financial calculators, or generic chatbots that hallucinate return numbers, blur live vs. stale prices, and lack human-in-the-loop safety controls.

### The Solution
**FINORA NEXUS** unifies deterministic portfolio accounting (`@finora/quant`), policy-enforced market-data provenance, risk and goal modeling, simulated INR paper trading, and grounded local AI explanations (`Ollama qwen3:1.7b`) inside a privacy-first workspace designed around a **₹0-budget architecture** (local Docker PostgreSQL, local Ollama, Firebase Hosting/Auth Spark tier, and optional Google Sheets staging).

---

## Key Features & Routes

| Area | Route | Implemented Functionality |
|---|---|---|
| **Public Landing Page** | `/` | Futuristic FINORA NEXUS showcase featuring the FINORA AI Companion hero, architecture pipeline, capability modules, security principles, and `Get Started` / `Sign In` CTAs |
| **Authentication** | `/auth` | Firebase Authentication (Google Sign-In & Email/Password) plus preserved Local Dev Cookie Mode (`scrypt` + `HttpOnly` cookie + `X-CSRF-Token`), with login-first route protection |
| **Wealth Dashboard** | `/dashboard` | Protected command center with portfolio valuation (`tabular-nums`), performance chart (`1M`–`ALL`), asset allocation donut, 8-stage Agent Workflow Pipeline, Finora Intelligence cards, and AI Companion Stage |
| **Portfolio & AMFI** | `/portfolio` | Holdings valuation, unrealized P&L, freshness indicators, AMFI `NAVAll.txt` ingestion, and AMFI mutual fund scheme search |
| **Market Watch** | `/market-watch` | Multi-asset instrument coverage, category/symbol filtering, WebSocket 1-second tick batching, six-part provider entitlement matrix, and explicit `LIVE` / `DELAYED` / `STALE` / `UNAVAILABLE` disclosure |
| **Paper Trading** | `/paper-trading` | Simulated INR `BUY`/`SELL` order ticket (`MARKET`/`LIMIT`), idempotency keys, confirmation modal, and PostgreSQL paper ledger |
| **Financial Goals** | `/goals` | Persisted INR goal creation, progress tracking, and inline editing |
| **Strategy & Sim** | `/strategy` | Inflation-adjusted multi-scenario goal projection (`Conservative 6%`, `Base 10%`, `Optimistic 13%`) and Portfolio Architect models (`Strategic`, `Minimum Variance`, `Risk Parity`) |
| **Risk Analysis** | `/risk` | Concentration metrics (Largest Holding, Top 3, HHI), deterministic stress tests, liquidity tiering, configurable risk limits, and explicit disclosure of unavailable historical ratios |
| **Transactions & Activity** | `/transactions`, `/activity` | Filterable immutable paper transaction ledger (`BUY`/`SELL`/symbol) and chronological audit log |
| **Reports** | `/reports` | Date-filtered reconciliation summary, statement view, and CSV exports (`holdings`, `transactions`, `activity`) |
| **Local AI Wealth Agent** | `/ai-agent` | Grounded chat via local Ollama (`qwen3:1.7b`), conversation persistence, explicit data-source & unavailable-metric citations, and graceful offline fallback |
| **Agent Control** | `/agent-control` | Mandate guardrails (`isPaused`, `maxSingleTradeInr`, `minCashReserveInr`), deterministic `Observe → Analyze → Plan → Validate` cycle, and mandatory human approval (`requireApproval: true`) |
| **Onboarding** | `/onboarding` | 5-step investor profile & risk-tolerance/capacity separation with audit trail |

---

## Technology Architecture

FINORA NEXUS uses a **deterministic quant engine + grounded local LLM hybrid architecture**:

- **Frontend (`apps/web`):** React 19, TypeScript, Vite 6, Tailwind CSS, Recharts, Firebase Web SDK, and Three.js/sprite-based AI Companion Stage. Static bundle deployed on Firebase Hosting (`https://finoranexus.web.app`).
- **Backend API (`apps/api`):** Fastify 5, TypeScript, Zod validation, `@fastify/cors`, `@fastify/websocket`, `firebase-admin` Bearer token verification, and Drizzle ORM.
- **Database:** PostgreSQL 16 (Drizzle schema with 14 additive migrations `0000`–`0013` in `apps/api/drizzle/`).
- **Quant & Shared Packages:** `packages/quant` (pure TypeScript CAGR, XIRR, TWR, SIP FV, allocation drift, annualized volatility, max drawdown) and `packages/shared` (shared DTOs and market-feed contracts).
- **Google Sheets Staging (`integrations/google-sheets/`):** Optional `FINORA_MARKET_FEED` Apps Script client (`Watchlist`, `MarketData`, `FeedStatus`, `Sync_Logs`) pushing validated rows to `POST /api/market-data/ingest/sheets` under rate-limit and quota guards.
- **Local AI (`apps/api/src/ai/`):** Backend-only `OllamaProvider` calling local `qwen3:1.7b` (`http://localhost:11434/api/chat`) with `buildGroundedPortfolioContext()`. Agent execution in `wealthAgentWorkflow.ts` is **deterministic and rule-based with mandatory human approval** — never autonomous real-money trading.

```mermaid
flowchart LR
  UI["apps/web\nReact 19 + Vite 6 + Firebase Auth"] -->|HTTPS + Bearer/Cookie + CSRF| API["apps/api\nFastify 5 + Zod"]
  API --> QUANT["packages/quant\nDeterministic Math"]
  API --> SHARED["packages/shared\nShared Types"]
  API -->|Drizzle ORM| PG[("PostgreSQL 16\nAuthoritative DB")]
  API -->|Local /api/chat| OLLAMA["Ollama\nqwen3:1.7b"]
  SHEETS["Google Sheets\nFINORA_MARKET_FEED"] -.->|X-Finora-Sheets-Secret| API
```

---

## Prerequisites & Local Setup

- **Node.js:** `>= 20` (Node 22.6+ / 24 recommended for `--experimental-strip-types` and `process.loadEnvFile`)
- **Docker Desktop:** For local PostgreSQL 16 (`docker compose up -d postgres`)
- **Ollama (optional):** For local AI chat (`ollama pull qwen3:1.7b`)

```bash
# 1. Install workspace dependencies
npm install

# 2. Configure environment variables (never commit .env)
cp .env.example .env

# 3. Start local PostgreSQL & apply migrations
docker compose up -d postgres
npm run db:migrate -w apps/api

# 4. Start Backend API (http://localhost:3001) & Frontend (http://localhost:5173)
npm run dev:api
npm run dev:web
```

---

## Testing & Verification

| Check | Command | Verified Result |
|---|---|---|
| **Typecheck (all workspaces)** | `npm run typecheck` | Passes across `shared`, `quant`, `api`, and `web` |
| **Quant unit tests** | `npm run test -w packages/quant` | **20/20 tests passed** across 9 suites |
| **API integration tests** | `npm run test -w apps/api` | **61/61 tests passed** across 14 suites (against local `finora_dev` PostgreSQL) |
| **Production build** | `npm run build` | Compiles all 4 workspaces and bundles `apps/web/dist` via Vite |

---

## Responsible AI, Data Integrity & Limitations

- **Paper-Only Execution:** All orders on `/paper-trading` and `/agent-control` execute solely against local PostgreSQL paper cash and reference prices. **No real brokerage execution is implemented.**
- **Human-in-the-Loop Safeguard:** Autonomous agent proposals enforce `requireApproval: true`; no paper trade executes without explicit investor approval.
- **Honest Market-Data Provenance:** Live exchange ticks are marked `UNAVAILABLE` unless an entitled feed is attached. Static Firebase Hosting (`https://finoranexus.web.app`) displays an honest offline/unconfigured API state when no `VITE_API_URL` backend is reachable rather than fabricating prices or returns.
- **Educational Scope:** Quantitative projections, risk capacity scores, and local AI explanations are for educational/personal planning only and do not constitute SEBI-registered investment advice.
- **Known Limitations:** Root `"lint"` in `package.json` is currently a placeholder; `https://finoranexus.web.app` hosts the static frontend only and requires a separate `VITE_API_URL` backend for live online portfolio data.

---

## Documentation & Licensing

- [Database Backup & Recovery Guide](docs/DATABASE_BACKUP_AND_RECOVERY.md)
- [Data-Source Licensing Register](docs/DATA_SOURCE_LICENSING_REGISTER.md)
- [Deployment, Environment & Migration Guide](docs/DEPLOYMENT_AND_ENV_GUIDE.md)
- [Firebase & Google Sheets Integration Guide](docs/FIREBASE_AND_SHEETS_SETUP.md)
- [Market-Feed Architecture](docs/MARKET_FEED_ARCHITECTURE.md)
- [Operational Runbook, Security Checklist & Known Limitations](docs/OPERATIONAL_RUNBOOK_AND_LIMITATIONS.md)

### Proprietary License (FINORA / NIVORA)

Copyright © 2026 NIVORA. All rights reserved.

- **FINORA NEXUS** is proprietary software owned by **NIVORA**. See [LICENSE](LICENSE).
- Any limited rights to view or interact with a public GitHub repository (including for **HOMINGO Hackathon Edition 01** evaluation and project showcasing) arise solely under **GitHub's applicable Terms of Service**. Public visibility does **not** grant any additional license or permission from **NIVORA** to independently reuse, reproduce, modify, redistribute, sublicense, or commercially exploit FINORA-owned software or assets.
- Third-party npm dependencies (`React`, `Vite`, `Tailwind CSS`, `Fastify`, `Drizzle ORM`, `Recharts`, `Three.js`, `Zod`, `Firebase JS/Admin SDK`, `pg`, `TypeScript`), `Ollama`/`qwen3:1.7b`, and external market-data feeds remain governed by their respective third-party licenses and terms.

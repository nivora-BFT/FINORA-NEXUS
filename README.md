# FINORA NEXUS

**FINORA — A NIVORA Product**  
AI-powered, local-first multi-asset wealth management terminal for Indian investors.

FINORA NEXUS brings institutional-grade portfolio analytics, deterministic quantitative risk/goal modeling, simulated INR paper trading, and a grounded local AI companion together in a privacy-first workspace designed around a **₹0-cost local stack** (local Docker PostgreSQL + local Ollama `qwen3:1.7b`, without requiring paid market-data or cloud LLM subscriptions).

> **Design Objective Note:** FINORA NEXUS is architected to run locally at ₹0 software/API cost using local Docker PostgreSQL, local Ollama, and free public/local data sources. Optional future cloud hosting or commercial exchange feeds would incur third-party costs outside this local setup.

---

## Key Features

### Implemented Capabilities

| Area | Route | Implemented Functionality |
|---|---|---|
| **Wealth Dashboard** | `/` | Portfolio Hero (`tabular-nums`), sparkline, Performance chart (`1M`–`ALL`), Asset Allocation donut, 8-stage Agent Workflow Pipeline, 6-card Finora Intelligence panel, and interactive AI Companion Stage |
| **Portfolio & AMFI** | `/portfolio` | Holdings valuation, unrealized P&L, freshness indicators, AMFI `NAVAll.txt` ingestion, and AMFI mutual fund scheme search |
| **Market Watch** | `/market-watch` | Indian instrument coverage, category/symbol filtering, WebSocket 1-second tick batching, provider eligibility matrix, and explicit `UNAVAILABLE` disclosure when no personal broker feed is attached |
| **Paper Trading** | `/paper-trading` | Simulated INR `BUY`/`SELL` order ticket (`MARKET`/`LIMIT`), idempotency keys, confirmation review modal, and PostgreSQL paper ledger |
| **Financial Goals** | `/goals` | Persisted INR goal creation, progress tracking, and inline editing |
| **Strategy & Sim** | `/strategy` | Inflation-adjusted multi-scenario goal projection (`Conservative 6%`, `Base 10%`, `Optimistic 13%`) and Portfolio Architect models (`Strategic`, `Minimum Variance`, `Risk Parity`) |
| **Risk Analysis** | `/risk` | Concentration metrics (Largest Holding, Top 3, HHI), deterministic stress tests, liquidity tiering, configurable risk limits, snapshots, and explicit disclosure of unavailable historical ratios |
| **Transactions & Activity** | `/transactions`, `/activity` | Filterable immutable paper transaction ledger (`BUY`/`SELL`/symbol) and chronological audit log |
| **Reports** | `/reports` | Date-filtered reconciliation summary, statement view, and CSV exports (`holdings`, `transactions`, `activity`) |
| **Local AI Wealth Agent** | `/ai-agent` | Grounded chat via local Ollama (`qwen3:1.7b`), conversation persistence, explicit data-source & unavailable-metric citations, and graceful offline fallback |
| **Agent Control** | `/agent-control` | Mandate guardrails (`isPaused`, `maxSingleTradeInr`, `minCashReserveInr`), deterministic `Observe → Analyze → Plan → Validate` cycle, and enforced human approval (`requireApproval: true`) |
| **Onboarding & Auth** | `/onboarding`, `/auth` | 5-step investor profile & risk-tolerance/capacity separation with audit trail; `scrypt` password hashing, `HttpOnly` session cookies, and `X-CSRF-Token` protection |

---

## Technology Architecture

FINORA NEXUS uses a **deterministic quant engine + grounded local LLM hybrid architecture**:

- **Frontend (`apps/web`):** React 19, TypeScript, Vite 6, Tailwind CSS, Recharts, and Three.js/sprite-based AI Companion Stage.
- **Backend API (`apps/api`):** Fastify 5, TypeScript, Zod validation, `@fastify/cors`, `@fastify/websocket`, and Drizzle ORM.
- **Database:** PostgreSQL 16 (26 tables across 9 additive migrations in `apps/api/drizzle/`).
- **Quant & Shared Packages:** `packages/quant` (pure TypeScript CAGR, XIRR, TWR, SIP FV, allocation drift, annualized volatility, max drawdown) and `packages/shared` (shared DTOs and types).
- **Local AI (`apps/api/src/ai/`):** Backend-only `OllamaProvider` calling local `qwen3:1.7b` (`http://localhost:11434/api/chat`). `buildGroundedPortfolioContext()` injects persisted PostgreSQL holdings, transactions, market freshness counts, and explicitly unavailable metrics. Agent workflow execution in `wealthAgentWorkflow.ts` is **deterministic and rule-based with mandatory human approval** — it does **not** use LLM tool-calling or autonomous real-money trading.

```mermaid
flowchart LR
  UI["apps/web\nReact 19 + Vite 6 + Tailwind"] -->|HTTP + CSRF + WS| API["apps/api\nFastify 5 + Zod"]
  API --> QUANT["packages/quant\nDeterministic Math"]
  API --> SHARED["packages/shared\nShared Types"]
  API -->|Drizzle ORM| PG[("PostgreSQL 16\nLocal Docker")]
  API -->|Local /api/chat| OLLAMA["Ollama\nqwen3:1.7b"]
  API -.->|Optional Local Sync| AMFI["AMFI NAVAll.txt\nPersonal Use"]
```

---

## Prerequisites

Verified from `package.json`, `docker-compose.yml`, and `docs/DEPLOYMENT_AND_ENV_GUIDE.md`:

- **Node.js:** `>= 20` (repo scripts also use `--experimental-strip-types` for `packages/quant` tests and `process.loadEnvFile` in `apps/api/src/env.ts`; Node 22.6+ / 24 recommended)
- **npm:** Included with Node.js (npm workspaces)
- **Docker Desktop:** Required for local PostgreSQL 16 (`docker compose`)
- **Ollama:** Required for local AI responses (`qwen3:1.7b` model)

---

## Local Setup

1. **Clone the repository and install dependencies:**
   ```bash
   git clone <your-repository-url>
   cd FINORA
   npm install
   ```

2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Update `.env` with your local PostgreSQL connection string (`DATABASE_URL`, matching `docker-compose.yml` defaults if using the local container), `API_PORT=3001`, `API_HOST=0.0.0.0`, and `VITE_API_URL=http://localhost:3001`. Optional AI variables (`OLLAMA_BASE_URL=http://localhost:11434`, `OLLAMA_MODEL=qwen3:1.7b`) default automatically if omitted.

3. **Start local PostgreSQL via Docker:**
   ```bash
   docker compose up -d
   ```

4. **Apply database migrations (fresh local environment only):**
   ```bash
   npm run db:migrate -w apps/api
   ```
   *(Optional illustrative demo seed for a fresh local database: `npm run db:seed -w apps/api`.)*

5. **Start Ollama and pull the local model:**
   ```bash
   ollama pull qwen3:1.7b
   ```

6. **Run the API and frontend in separate terminals:**
   ```bash
   # Terminal 1 — Backend API (http://localhost:3001)
   npm run dev:api

   # Terminal 2 — Web Frontend (http://localhost:5173)
   npm run dev:web
   ```

7. **Open the application:** Visit `http://localhost:5173`.

---

## Testing & Verification

| Check | Command | Requirements & Notes |
|---|---|---|
| **Typecheck (all workspaces)** | `npm run typecheck` | Runs `tsc --noEmit` / `tsc -b` across `shared`, `quant`, `api`, and `web`. |
| **Quant unit tests** | `npm run test -w packages/quant` | Runs 19 deterministic math tests (no database required). |
| **API integration tests** | `npm run test -w apps/api` | Requires local Docker PostgreSQL running on `:5432` (11 suites / 38 tests). |
| **Full test suite** | `npm run test` | Runs `packages/quant` + `apps/api` tests (requires Docker PostgreSQL). |
| **Production build** | `npm run build` | Compiles all 4 workspaces and bundles `apps/web` via Vite. |

> **Current Verification Note:** `npm run typecheck`, `npm run test -w packages/quant` (`19/19`), and `npm run build` pass without Docker. The `@finora/api` integration suite (`38/38`) requires Docker PostgreSQL to be running and was last verified at commit `752a391`.

---

## Data Integrity & Safety Disclosures

- **Simulated Paper Trading:** All orders on `/paper-trading` and `/agent-control` execute solely against local PostgreSQL paper cash and reference prices. **No real brokerage execution is implemented.**
- **Market Data & Freshness:** Without a personal broker feed token, live exchange ticks are explicitly marked `UNAVAILABLE`. Reference prices and delayed/illustrative values are never presented as live market prices.
- **AMFI Daily NAVs (Personal/Non-Commercial Restriction):** Official AMFI `NAVAll.txt` data has usage restrictions and is currently limited to personal, non-commercial use only; it is not equivalent to real-time exchange ticks. No commercial redistribution rights are claimed, and **commercial data-use permission remains unresolved and requires explicit confirmation/approval before any commercial distribution**. See [DATA_SOURCE_LICENSING_REGISTER.md](docs/DATA_SOURCE_LICENSING_REGISTER.md).
- **Human-in-the-Loop Safeguard:** Autonomous agent proposals enforce `requireApproval: true`; no paper trade executes without explicit user approval.
- **Educational Scope:** Quantitative projections, risk capacity scores, and local AI explanations are for educational/personal planning only and do not constitute SEBI-registered investment advice or guaranteed returns.

---

## Limitations & Roadmap

### Current Known Limitations
- **Stage 5 Browser Verification with Live DB:** UI dark-theme updates for Stage 5 and `/portfolio` `1024×768` layout changes were verified via `typecheck`, `quant` tests, `build`, and offline-DB browser inspection; live `1024×768` rendering with persisted PostgreSQL data requires starting local Docker PostgreSQL.
- **Lint Script:** Root `"lint"` in `package.json` is currently a placeholder (`echo lint-placeholder`).
- **AI Formatting & Fonts:** AI chat replies render plain text (`whitespace-pre-wrap`), and external Google Fonts requests fall back to system sans-serif in offline environments.

### Future Roadmap (Not Yet Implemented)
- Optional read-only / opt-in personal broker market-data adapters with explicit user credentials.
- Automated ESLint / Playwright CI pipeline (`.github/workflows`).
- Markdown rendering in AI chat bubbles and self-hosted font assets.

---

## Documentation & Licensing

- [Database Backup & Recovery Guide](docs/DATABASE_BACKUP_AND_RECOVERY.md)
- [Data-Source Licensing Register](docs/DATA_SOURCE_LICENSING_REGISTER.md)
- [Deployment, Environment & Migration Guide](docs/DEPLOYMENT_AND_ENV_GUIDE.md)
- [Operational Runbook, Security Checklist & Known Limitations](docs/OPERATIONAL_RUNBOOK_AND_LIMITATIONS.md)

### Proprietary License (FINORA / NIVORA)

Copyright © 2026 NIVORA. All rights reserved.

- **FINORA NEXUS** is proprietary software owned by **NIVORA**. See [LICENSE](LICENSE).
- Any limited rights to view or interact with a public GitHub repository (including for **HOMINGO Hackathon Edition 01** evaluation and project showcasing) arise solely under **GitHub's applicable Terms of Service**. Public visibility does **not** grant any additional license or permission from **NIVORA** to independently reuse, reproduce, modify, redistribute, sublicense, or commercially exploit FINORA-owned software or assets.
- Written permission from **NIVORA** is required for any uses not expressly permitted.

### Ownership & Governance Note

- **NIVORA** is the designated project rights owner of FINORA intellectual property.
- Formal legal ownership/assignment documentation must be confirmed before any public commercial distribution.
- Hackathon participant ownership and submission terms (HOMINGO Hackathon Edition 01) must be respected.
- Third-party assets and dependencies are not claimed as NIVORA-owned and remain governed by their respective licenses.

### Third-Party Licenses & Attributions

NIVORA does not claim ownership of third-party materials, and FINORA's proprietary license does not override third-party license obligations:

- **Third-Party npm Dependencies:** Bundled/installed dependencies (including React, Vite, Tailwind CSS, Fastify, Drizzle ORM, Recharts, Three.js, Zod, `pg`, and TypeScript) remain subject to their respective open-source licenses (`MIT`, `ISC`, `Apache-2.0`, `BSD-3-Clause`, `CC-BY-4.0`).
- **Fonts:** Google Fonts (`Inter`) is loaded externally subject to its respective font license.
- **Local AI Runtime & Model:** Ollama and `qwen3:1.7b` remain subject to their respective upstream runtime and model license terms.
- **External Market Data:** AMFI `NAVAll.txt` is subject to usage restrictions and limited to personal, non-commercial use per [DATA_SOURCE_LICENSING_REGISTER.md](docs/DATA_SOURCE_LICENSING_REGISTER.md); commercial data-use permission is unresolved and requires confirmation prior to commercial distribution.

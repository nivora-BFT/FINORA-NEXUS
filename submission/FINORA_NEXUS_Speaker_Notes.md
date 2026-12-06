# FINORA NEXUS — Speaker Notes (3–5 Minute Pitch)

**Target Duration:** Approximately 4 minutes 30 seconds (fits comfortably inside a 3–5 minute slot)  
**Product:** FINORA NEXUS — *Your Autonomous Wealth Intelligence Agent* (`FINORA — A NIVORA Product`)

---

## Slide 1 — Title (0:00–0:30)
- Good evening. I'm presenting **FINORA NEXUS** — *Your Autonomous Wealth Intelligence Agent*, a **NIVORA** product.
- Everyday investors today don't lack financial products; they lack unified, disciplined intelligence.
- Our vision with FINORA NEXUS is to bring clear, disciplined wealth intelligence to everyday retail investors — combining deterministic portfolio analytics, local Ollama AI assistance, and human-controlled paper execution.

## Slide 2 — The Problem (0:30–1:05)
- Mass-market investors face five recurring challenges:
  1. **Fragmented information** across mutual funds, stocks, bonds, gold, and bank accounts.
  2. **Hidden portfolio risk**, where concentration and liquidity lock-in are hard to see.
  3. **Complex investment decisions** when turning raw numbers into allocation actions.
  4. **Limited access** to personalized wealth intelligence without expensive advisory tiers.
  5. **Strategy drift**, where reactive decisions undermine long-term financial discipline.

## Slide 3 — The Solution (1:05–1:40)
- **FINORA NEXUS** brings six integrated capabilities into one unified command center:
  - **Portfolio Intelligence** for consolidated multi-asset tracking.
  - **Deterministic Risk Analysis** for concentration, liquidity tiering, and stress shocks.
  - **Goal Tracking** linked directly to holdings and cash reserves.
  - **Strategy Simulation** to test allocation changes before acting.
  - **Local AI Assistance** via our interactive FINORA AI Companion.
  - **Human-Controlled Paper Execution** so users practice and verify every trade safely.

## Slide 4 — Product Experience (1:40–2:15)
- Every screen shown here is a real capture from the running FINORA NEXUS application in Paper Mode:
  - **Dashboard (`/`)**: Net worth summary, asset allocation, performance curve, and the live AI Companion robot.
  - **Portfolio (`/portfolio`)**: Multi-asset holdings with explicit reference-price and feed-status badges.
  - **AI Companion (`/ai-agent`)**: Local `qwen3:1.7b` assistant grounded in PostgreSQL portfolio records.
  - **Risk Analysis (`/risk`)**: Deterministic stress tests and honest `Unavailable` markers when verified history is absent.
  - **Paper Trading (`/paper-trading`)**: Simulated INR order ticket with atomic PostgreSQL settlement.

## Slide 5 — Technical Architecture (2:15–2:50)
- Under the hood, FINORA NEXUS uses a **React 19 + Vite** frontend, a **Fastify** API with Zod validation, and **PostgreSQL with Drizzle ORM**.
- Crucially, we enforce a strict boundary between **deterministic math** and **AI explanations**:
  - All valuations, HHI concentration, and stress shocks are computed mathematically in `@finora/quant`.
  - Our local **Ollama (`qwen3:1.7b`)** engine only translates grounded PostgreSQL records into plain-language insights — it never fabricates prices or financial math.

## Slide 6 — Financial Integrity & Safety (2:50–3:25)
- Financial software must be honest and safe by design:
  - **Local Ollama deployment**: AI chat calls a local `qwen3:1.7b` endpoint (`localhost:11434`) rather than external LLM APIs, keeping inference on the host environment.
  - **Human approval** is required in the Order Review Modal before any paper order executes.
  - **Zero real-money brokerage execution** — all trading is strictly simulated.
  - **Epistemic transparency** separates verified, calculated, simulated, and unavailable data, and explicitly discloses AMFI `NAVAll.txt` personal/non-commercial restrictions (with commercial redistribution permission unresolved).

## Slide 7 — Engineering & Reliability (3:25–3:55)
- From our **Stage 11 audit at commit `2a9a2f0`**:
  - **57 out of 57 automated tests passed** (19 quant unit tests + 38 API integration tests against isolated local PostgreSQL, 0 failed, 0 skipped).
  - **Full workspace typecheck passed** across all four packages.
  - **Production Vite build passed** in `3.08s` across 496 modules, covering **14 documented application routes**.

## Slide 8 — Vision & Closing (3:55–4:30)
- FINORA NEXUS demonstrates how everyday investors can access clear, disciplined wealth intelligence without black-box hype, fabricated metrics, or unattended capital risk.
- **FINORA NEXUS — Wealth intelligence, with you in control.** Thank you.

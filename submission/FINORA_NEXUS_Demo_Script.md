# FINORA NEXUS — Hackathon Demo Narration & Caption Script

**Target Duration:** 2 minutes 30 seconds (`0:00–2:30`)  
**Product:** FINORA NEXUS — *Your Autonomous Wealth Intelligence Agent* (`FINORA — A NIVORA Product`)  
**Mode:** Paper Mode with illustrative/synthetic portfolio data; local Ollama (`qwen3:1.7b`)

---

## 0:00–0:20 — Introduction and Dashboard (`/`)
- **0:00–0:10:** Welcome to **FINORA NEXUS** (`FINORA — A NIVORA Product`), an autonomous wealth intelligence agent combining deterministic portfolio analytics with human-controlled paper execution.
- **0:10–0:20:** The Wealth Dashboard unifies illustrative portfolio value, invested capital, paper cash, asset allocation, and our interactive FINORA AI Companion.

## 0:20–0:45 — Portfolio Intelligence (`/portfolio`)
- **0:20–0:33:** In **Portfolio & Holdings**, multi-asset positions across mutual funds, equities, Sovereign Gold Bonds, PPF, and bonds are consolidated in one view.
- **0:33–0:45:** Every holding clearly discloses valuation provenance (`illustrative_seed`) and market feed status (`Unavailable` when live feeds are absent). AMFI `NAVAll.txt` support is restricted to personal, non-commercial use (commercial redistribution permission unresolved).

## 0:45–1:10 — AI Companion (`/ai-agent`)
- **0:45–0:57:** On the **AI Wealth Agent** screen, we ask a live question about our illustrative portfolio allocation and cash position.
- **0:57–1:10:** Inference runs locally via **Ollama (`qwen3:1.7b`)** grounded in PostgreSQL records — while all financial calculations are computed deterministically by `@finora/quant`, never guessed by the model.

## 1:10–1:35 — Risk Analysis (`/risk`)
- **1:10–1:23:** **Risk & Guardrails** computes holding concentration (HHI), liquidity tiers (Immediate Cash, Marketable, Locked/PPF), and deterministic stress-test shocks.
- **1:23–1:35:** When verified historical price series are absent, Volatility, Max Drawdown, Sharpe, and Sortino are explicitly marked **Unavailable (no verified history)** rather than fabricated.

## 1:35–2:05 — Paper Trading and Human Approval (`/paper-trading`)
- **1:35–1:50:** **Paper Trading** operates strictly in simulated execution mode — no real money, no live brokerage connection, and no exchange orders.
- **1:50–2:05:** Entering an illustrative order opens the **Order Review** step for explicit human approval before any atomic PostgreSQL paper settlement occurs.

## 2:05–2:20 — Goals and Strategy (`/goals` & `/strategy`)
- **2:05–2:12:** **Financial Goals** tracks target-corpus progress against current portfolio reserves.
- **2:12–2:20:** **Strategy & Simulation** previews deterministic multi-scenario projections (Conservative, Base, Optimistic — illustrative, not guaranteed) without committing portfolio changes.

## 2:20–2:30 — Closing
- **2:20–2:24:** Returning to the command center, every analytic, simulation, and guardrail keeps the investor informed.
- **2:24–2:30:** **FINORA NEXUS — Wealth intelligence, with you in control.** (`FINORA — A NIVORA Product`)

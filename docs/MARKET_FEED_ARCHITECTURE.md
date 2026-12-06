# FINORA NEXUS — Market Feed Architecture & Acceptance Reference (MF-1 through MF-8)

> **Proprietary Notice:** FINORA NEXUS is proprietary software. Nothing in this document grants public or open-source reuse rights to FINORA source code or third-party market data.

---

## 1. Normalized Data Contracts & Provenance

- **Shared TypeScript Contracts:** `packages/shared/src/marketFeed.ts` (re-exported from `packages/shared/src/index.ts`)
- **Runtime Zod Validation:** `apps/api/src/market-data/contracts.ts`

Core contracts:
- `MarketFeedInstrument`, `NormalizedMarketQuote`, `NormalizedOhlcvCandle`
- `MarketSessionStatus`, `DataSourceMetadata`
- `MarketFeedFreshness`: `FRESH`, `DELAYED`, `STALE`, `MARKET_CLOSED`, `NAV_PENDING`, `UNAVAILABLE`
- `ProviderCapabilities`, `ProviderAvailabilityStatus`
- `EntitlementRecord`, `EntitlementEvaluation`

Validation & Provenance Rules:
- Every quote and candle requires `instrumentId`, `currency` (`INR`), `sourceId`, `sourceTimestamp`, `retrievalTimestamp`, `dataClassification`, `delayMinutes`, `validationStatus`, and `freshnessStatus`.
- Missing/invalid `sourceTimestamp`, unknown `sourceId`, or future timestamps beyond `MAX_FUTURE_CLOCK_SKEW_MS` (`60_000` ms) fail closed (`REJECTED_MISSING_TIMESTAMP`, `REJECTED_UNKNOWN_SOURCE`, or `REJECTED_INVALID`) with `UNAVAILABLE` freshness.
- `evaluateFreshness()` (`apps/api/src/market-data/freshness.ts`) also fails closed (`"unavailable"`) for future-dated `priceDate` values.
- UI provenance badges (`apps/web/src/components/DataProvenanceBadge.tsx`) strictly distinguish `VERIFIED`, `CALCULATED`, `AI-GENERATED`, `DELAYED`, `STALE`, `SYNTHETIC`, `SIMULATED`, `UNAVAILABLE`, `RESTRICTED`, `FRESH`, `MARKET_CLOSED`, `NAV_PENDING`, and `LIVE`. Delayed or illustrative prices are never labelled live.

---

## 2. Six-Part Data Entitlement Registry & Runtime Modes

Implemented in `apps/api/src/market-data/entitlementRegistry.ts` (`EntitlementRegistry`, `defaultEntitlementRegistry`) and enforced via `apps/api/src/market-data/policyGuard.ts` (`MarketDataPolicyGuard`, `defaultPolicyGuard`).

Runtime modes (`FINORA_MODE` validated by `parseFinoraMode()` in `apps/api/src/env.ts`):
- `local` (default for local personal development)
- `public` (multi-user/public deployment mode)
- Invalid `FINORA_MODE` values throw at startup/resolution; client headers or query parameters never override `FINORA_MODE`.

Six independent usage categories:
1. `personal_local_display`
2. `public_display`
3. `storage_historical_retention`
4. `derived_calculations_analytics`
5. `paper_trading_usage`
6. `redistribution_export`

Fail-closed rules:
- Missing, empty, or whitespace-only `termsReference` or invalid `reviewedAt`/`expiresAt` timestamps force `permitted: false`.
- Any status other than `ALLOWED` (`DENIED` or `UNKNOWN`) is denied.
- In `public` mode, `personal_local_display` is always denied and every other category requires `public_display` to be `ALLOWED`.

---

## 3. Provider Registry & Licensing Status (₹0 Audit)

Defined in `apps/api/src/market-data/providerRegistry.ts` and `apps/api/src/market-data/feedProvider.ts`:

| Provider Code | Classification | Local Mode | Public Mode | Licensing & Operational Notes |
| --- | --- | --- | --- | --- |
| `AMFI` | `FREE_EOD` | Personal/local `DAILY_NAV` allowed (`MUTUAL_FUND`) | Restricted (`public_display: UNKNOWN`, `redistribution_export: DENIED`) | Personal, non-commercial use only via `NAVAll.txt`; commercial/public redistribution unresolved |
| `UPSTOX` | `FREE_PERSONAL_ONLY` | Personal display/storage/analytics allowed only with private session + `UPSTOX_ACCESS_TOKEN`; paper trading `DENIED` | Denied | Upstox API Usage Policy prohibits public/multi-user display and virtual paper-trading platforms |
| `ANGEL_ONE` | `FREE_PERSONAL_ONLY` | Unavailable (`UNKNOWN`) | Unavailable (`UNKNOWN`) | Requires personal Angel One client code, PIN, TOTP, and static IP; no multi-user redistribution |
| `ICICI_BREEZE` | `FREE_PERSONAL_ONLY` | Unavailable (`UNKNOWN`) | Unavailable (`UNKNOWN`) | Requires personal ICICI Direct account, App Key/Secret, and static IP; no multi-user redistribution |
| `TRUEDATA` | `PAID_ONLY` | `DENIED` | `DENIED` | Free Workspace is web/Sheets UI only; programmatic API is paid (`~₹1,699/mo + exchange tariffs`) |
| `NSE_OFFICIAL` | `PERMISSION_REQUIRED` | `DENIED` | `DENIED` | Commercial/public redistribution requires paid NSE Data & Analytics license |
| `BSE_OFFICIAL` | `PERMISSION_REQUIRED` | `DENIED` | `DENIED` | Commercial/public redistribution requires paid BSE Information Products license |

Currently active external feeds at ₹0:
- **Active in `local` mode:** `AMFI` (personal/non-commercial daily mutual-fund NAVs).
- **Active in `public` mode:** None (all external feeds restricted/unavailable; illustrative reference/paper portfolio data remains functional).
- **Unavailable / Unactivated:** `UPSTOX` (no token configured / private-only), `ANGEL_ONE`, `ICICI_BREEZE`, `TRUEDATA`, `NSE_OFFICIAL`, `BSE_OFFICIAL`.

---

## 4. Persistence, Cache, Streaming, Portfolio, AI & Export Architecture

- **Database Schema Additions:** `apps/api/drizzle/0010_minor_rafael_vega.sql` adds `delay_classification`, `attribution_text`, `last_health_status`, and `last_health_checked_at` to `market_data_providers` and creates `data_entitlement_records`.
- **Historical Price Persistence (`ingestionService.ts`):** `ingestParsedFeed()` and `runAmfiIngestion()` enforce `storage_historical_retention` and active display category before persistence or external fetch. `getMarketDataOverview()` and `getInstrumentPriceHistory()` enforce `authorizeDisplay()` per observation.
- **Delayed-Candle Cache (`candleCacheService.ts`):** `CandleCacheService` resolves instrument scope from server-side `instruments.assetClass` (never client-supplied scope) and enforces `storage_historical_retention` + display category on both writes and reads; aged candles are labelled `STALE`.
- **WebSocket Streaming (`streamingEngine.ts`, `routes/marketWatch.ts`):** `MarketDataStreamEngine` rejects unentitled providers, rejects `AMFI` as `LIVE_TICK`, and blocks private broker ticks (`UPSTOX`) from reaching non-private subscribers. `MarketWatchPage.tsx` uses bounded exponential-backoff WebSocket reconnection (max 5 attempts, capped at 30s).
- **Provider Health Diagnostics (`providerHealth.ts`):** Tracks `configured`, `availabilityStatus`, `licensedForCurrentMode`, `lastSuccessAt`, `lastFailureAt`, and `lastFailureReason` without exposing secrets or implying licensing clearance.
- **Portfolio, Performance, Risk, Reports & Exports (`portfolioService.ts`, `performanceService.ts`, `routes/risk.ts`, `routes/reports.ts`):**
  - `getPortfolioPerformanceHistory()` joins `instrument_price_history` with `market_data_providers` and `instruments` and filters observations through `derived_calculations_analytics` + display entitlements.
  - In `public` mode, `getPortfolioHoldings()` redacts any holding backed by a restricted provider (`priceSource: "restricted_public_mode"`, `currentPrice: 0`) while preserving user-owned quantity, average cost, and illustrative seed records.
  - `/api/reports/export/csv?type=holdings` and `/api/reports/statement` redact restricted provider valuations (`UNAVAILABLE (RESTRICTED)` / `RESTRICTED_IN_PUBLIC_MODE`) in `public` mode.
- **AI Wealth Agent (`ai/wealthAgent.ts`):** `buildGroundedPortfolioContext()` separates deterministic quant outputs (`@finora/quant`) from Ollama `qwen3:1.7b` commentary, passes `deploymentMode`, replaces `restricted_public_mode` valuations with `null`, and enumerates unavailable metrics in `unavailableMetrics`.

---

## 5. API Endpoints

- `GET /api/market-watch` — Mode-aware watchlist (`deploymentMode`, `marketOpen`, `activeLiveProviders`, `providers`, `items`).
- `WS /ws/market-data` — Authenticated/session-scoped tick stream with `allowPrivateBrokerFeed` gating.
- `GET /api/market-data/policy/status` — Current `deploymentMode`, provider health, and 6-part entitlement matrix.
- `GET /api/market-data/status` — Local/authorized market-data overview (`403 ENTITLEMENT_DENIED` in `public` mode).
- `GET /api/market-data/history/:instrumentId` — Authorized historical observations (`403 ENTITLEMENT_DENIED` in `public` mode).
- `GET /api/market-data/candles/:instrumentId` — Policy-enforced delayed-candle cache read (`403 ENTITLEMENT_DENIED` when restricted).
- `POST /api/market-data/ingest/amfi`, `GET /api/market-data/amfi/search`, `POST /api/market-data/instruments/:instrumentId/map-amfi`, `POST /api/market-data/instruments/amfi` — Enforced for `local` personal AMFI workflows (`403` in `public` mode).
- `GET /api/portfolio/performance` — Policy-filtered TWR, XIRR, volatility, and drawdown series.
- `GET /api/reports/statement` & `GET /api/reports/export/csv` — Reconciled paper statements and CSV exports with public-mode restricted-feed redaction.

---

## 6. Verification & Future Activation Requirements

Run against isolated local Docker PostgreSQL (`finora-postgres` / `finora_dev`):
```bash
npm run typecheck
npm run test -w packages/quant
npm run test -w apps/api
npm run build
```

Future external provider activation requires:
1. Written commercial/public redistribution licensing from the relevant exchange or licensed vendor (NSE/BSE/vendor).
2. Explicit `ALLOWED` entitlement records with valid `termsReference`, `reviewedAt`, and `expiresAt` in `EntitlementRegistry` / `data_entitlement_records` for all applicable usage categories.
3. Server-side `DelayedMarketFeedProvider` adapter implementation passing strict Zod timestamp and provenance validation.

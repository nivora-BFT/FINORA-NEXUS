# FINORA NEXUS — `FINORA_MARKET_FEED` Google Sheets Schema

> **Role:** `FINORA_MARKET_FEED` is a **staging / reference-data collector** only. PostgreSQL remains the single authoritative financial database. Every staged row pushed to `POST /api/market-data/ingest/sheets` is validated server-side for timestamp skew, provenance, duplicate protection, and six-part provider entitlements before persistence.

## 1. `Watchlist` Tab

| Col | Header | Type | Example | Notes |
| --- | --- | --- | --- | --- |
| A | `Symbol` | string | `TCS` | NSE/BSE ticker symbol |
| B | `Name` | string | `Tata Consultancy Services Ltd` | Display name |
| C | `AssetClass` | enum | `equity`, `etf`, `mutual_fund`, `index` | Mapped server-side |
| D | `Exchange` | string | `NSE`, `BSE` | Preferred exchange |
| E | `Enabled` | boolean | `TRUE` | Set `FALSE` to skip refresh |

## 2. `MarketData` Tab

| Col | Header | Type | Example | Notes |
| --- | --- | --- | --- | --- |
| A | `Symbol` | string | `TCS` | Must match `instruments.symbol` on ingest |
| B | `Name` | string | `Tata Consultancy Services Ltd` | Human-readable label |
| C | `AssetClass` | enum | `equity`, `mutual_fund`, `etf`, `index` | Mapped to `instrumentScope` |
| D | `Exchange` | string | `NSE`, `BSE`, `AMFI` | Source exchange/agency |
| E | `ProviderCode` | string | `INDIANAPI_FREE`, `SYNTHETIC_TEST`, `AMFI` | Evaluated by `defaultPolicyGuard` |
| F | `PriceOrNav` | number | `2546` | Verified finite `> 0`; blank when `UNAVAILABLE` |
| G | `Currency` | enum | `INR` | Currency code |
| H | `ChangePct` | number | `1.84` | Provider-reported percent change (optional) |
| I | `FetchTimestamp` | ISO 8601 | `2026-12-06T10:00:00Z` | When Apps Script fetched the row (**not** exchange time) |
| J | `ExchangeTimestamp` | ISO 8601 | *(if provided)* | Exchange/provider timestamp if returned; blank if absent |
| K | `PriceType` | enum | `EOD_OR_DELAYED`, `DAILY_NAV`, `UNAVAILABLE` | Observation type |
| L | `FreshnessStatus` | enum | `LIVE`, `DELAYED`, `STALE`, `DEMO`, `UNAVAILABLE` | Explicit provenance status |
| M | `Sync_Status` | string | `PENDING`, `SYNCED`, `REJECTED`, `SKIPPED` | Managed by Apps Script |
| N | `SourceAttribution` | string | `IndianAPI Free Plan (NSE)` | Required attribution |
| O | `Last_Error` | string | *(blank)* | Populated on fetch failure or backend rejection |

## 3. `FeedStatus` & `Sync_Logs` Tabs

- **`FeedStatus`**: `UpdatedAt | QuotaMonth | MonthlyRequestsUsed | MonthlyCap | Status | Notes` (enforces safety stop at `480/500` requests/month and `>= 1100ms` between requests).
- **`Sync_Logs`**: `Timestamp | BatchId | SentRows | Inserted | Duplicates | Rejected`.

## 4. Script Properties (Secrets)

Configure in Apps Script **Project Settings → Script Properties** (never hardcode in `Code.gs`, frontend code, or sheet cells):
- `INDIANAPI_KEY`: IndianAPI free-plan key (₹0/month, 500 requests/month, 1 request/second).
- `FINORA_INGEST_URL`: `https://<your-api-host>/api/market-data/ingest/sheets` (optional; only when FINORA backend is reachable).
- `FINORA_SHEETS_SECRET`: Matches server-side `SHEETS_INGESTION_SECRET`.

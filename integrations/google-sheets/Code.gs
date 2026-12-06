/**
 * FINORA NEXUS — Google Sheets (`FINORA_MARKET_FEED`) & Apps Script Staging Client
 *
 * SPREADSHEET TABS:
 * - `Watchlist`  : Symbols to track (Symbol, Name, AssetClass, Exchange, Enabled)
 * - `MarketData` : Staged observations with explicit FetchTimestamp vs ExchangeTimestamp,
 *                  FreshnessStatus (`LIVE` | `DELAYED` | `STALE` | `DEMO` | `UNAVAILABLE`),
 *                  and SourceAttribution.
 * - `FeedStatus` : Monthly IndianAPI quota counter (500/month cap), last run status,
 *                  and error diagnostics.
 * - `Sync_Logs`  : FINORA backend ingestion batch audit trail.
 *
 * SCRIPT PROPERTIES (Project Settings -> Script Properties, NEVER in cells or code):
 * - `INDIANAPI_KEY`       : IndianAPI free-tier API key (500 req/month, 1 req/sec)
 * - `FINORA_INGEST_URL`   : Optional protected FINORA backend URL (`POST /api/market-data/ingest/sheets`)
 * - `FINORA_SHEETS_SECRET`: Matching `SHEETS_INGESTION_SECRET` on FINORA backend
 *
 * SAFETY & COMPLIANCE RULES:
 * - Never scrape NSE/BSE websites.
 * - Never label fetch timestamps as exchange timestamps.
 * - Never invent prices when a provider request fails -> record `UNAVAILABLE`.
 * - Respect 1 req/sec rate limit and 500 req/month quota.
 */

var SHEET_WATCHLIST = "Watchlist";
var SHEET_MARKET_DATA = "MarketData";
var SHEET_FEED_STATUS = "FeedStatus";
var SHEET_STAGING_LEGACY = "Staging_Feed";
var SHEET_LOGS = "Sync_Logs";

var INDIANAPI_BASE_URL = "https://stock.indianapi.in/stock";
var INDIANAPI_MONTHLY_CAP = 500;
var INDIANAPI_SAFE_MONTHLY_LIMIT = 480; // Safety buffer below 500/month
var INDIANAPI_MIN_INTERVAL_MS = 1100;   // > 1 req/sec rate limit
var MAX_BATCH_SIZE = 100;
var MAX_RETRIES = 3;

function getIndianApiKey_() {
  var key = PropertiesService.getScriptProperties().getProperty("INDIANAPI_KEY");
  if (!key) {
    throw new Error("Missing Script Property: set INDIANAPI_KEY in Project Settings.");
  }
  return key;
}

function getFinoraConfig_() {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty("FINORA_INGEST_URL");
  var secret = props.getProperty("FINORA_SHEETS_SECRET");
  if (!url || !secret) {
    throw new Error(
      "Missing Script Properties: set FINORA_INGEST_URL and FINORA_SHEETS_SECRET."
    );
  }
  return { url: url, secret: secret };
}

function getMonthlyQuotaState_() {
  var props = PropertiesService.getScriptProperties();
  var monthKey = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM");
  var storedMonth = props.getProperty("INDIANAPI_MONTH_KEY");
  var count = storedMonth === monthKey ? Number(props.getProperty("INDIANAPI_MONTH_COUNT") || 0) : 0;
  return { monthKey: monthKey, count: count };
}

function incrementMonthlyQuota_() {
  var props = PropertiesService.getScriptProperties();
  var state = getMonthlyQuotaState_();
  var nextCount = state.count + 1;
  props.setProperty("INDIANAPI_MONTH_KEY", state.monthKey);
  props.setProperty("INDIANAPI_MONTH_COUNT", String(nextCount));
  return nextCount;
}

/**
 * Refresh enabled symbols from `Watchlist` into `MarketData` and `FeedStatus`
 * using IndianAPI free tier (1 req/sec, 500 req/month cap).
 */
function refreshWatchlistFromIndianApi() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var watchlistSheet = ss.getSheetByName(SHEET_WATCHLIST);
  if (!watchlistSheet) throw new Error("Sheet not found: " + SHEET_WATCHLIST);

  var marketSheet = ss.getSheetByName(SHEET_MARKET_DATA) || ss.insertSheet(SHEET_MARKET_DATA);
  ensureMarketDataHeader_(marketSheet);

  var statusSheet = ss.getSheetByName(SHEET_FEED_STATUS) || ss.insertSheet(SHEET_FEED_STATUS);
  ensureFeedStatusHeader_(statusSheet);

  var apiKey = getIndianApiKey_();
  var rows = watchlistSheet.getDataRange().getValues();
  var fetchedAtIso = new Date().toISOString();
  var updatedCount = 0;
  var unavailableCount = 0;

  for (var r = 1; r < rows.length; r++) {
    var symbol = String(rows[r][0] || "").trim().toUpperCase();
    var name = String(rows[r][1] || symbol).trim();
    var assetClass = String(rows[r][2] || "equity").trim();
    var exchange = String(rows[r][3] || "NSE").trim().toUpperCase();
    var enabled = String(rows[r][4] || "TRUE").trim().toUpperCase() !== "FALSE";

    if (!symbol || !enabled) continue;

    var quota = getMonthlyQuotaState_();
    if (quota.count >= INDIANAPI_SAFE_MONTHLY_LIMIT) {
      updateFeedStatus_(statusSheet, quota.monthKey, quota.count, "QUOTA_GUARD_STOPPED", "Monthly safety cap reached (" + quota.count + "/" + INDIANAPI_MONTHLY_CAP + ").");
      break;
    }

    if (r > 1) {
      Utilities.sleep(INDIANAPI_MIN_INTERVAL_MS);
    }

    var obs = fetchIndianApiStock_(symbol, exchange, apiKey);
    var usedCount = incrementMonthlyQuota_();

    if (obs.ok) {
      marketSheet.appendRow([
        symbol,
        name,
        assetClass,
        obs.exchange,
        "INDIANAPI_FREE",
        obs.price,
        "INR",
        obs.changePct !== null ? obs.changePct : "",
        obs.fetchTimestamp,
        obs.exchangeTimestamp || "",
        "EOD_OR_DELAYED",
        obs.freshnessStatus,
        "PENDING",
        "IndianAPI Free Plan (" + obs.exchange + ")",
        "",
      ]);
      updatedCount++;
    } else {
      marketSheet.appendRow([
        symbol,
        name,
        assetClass,
        exchange,
        "INDIANAPI_FREE",
        "",
        "INR",
        "",
        fetchedAtIso,
        "",
        "UNAVAILABLE",
        "UNAVAILABLE",
        "SKIPPED",
        "IndianAPI Free Plan",
        obs.error,
      ]);
      unavailableCount++;
    }

    updateFeedStatus_(
      statusSheet,
      quota.monthKey,
      usedCount,
      "OK",
      "Updated: " + updatedCount + ", Unavailable: " + unavailableCount
    );
  }
}

function fetchIndianApiStock_(symbol, preferredExchange, apiKey) {
  var fetchTimestamp = new Date().toISOString();
  var url = INDIANAPI_BASE_URL + "?name=" + encodeURIComponent(symbol);
  try {
    var resp = UrlFetchApp.fetch(url, {
      method: "get",
      headers: { "X-Api-Key": apiKey },
      muteHttpExceptions: true,
    });
    var code = resp.getResponseCode();
    if (code !== 200) {
      return { ok: false, fetchTimestamp: fetchTimestamp, error: "HTTP " + code };
    }
    var json = JSON.parse(resp.getContentText());
    if (!json || typeof json !== "object") {
      return { ok: false, fetchTimestamp: fetchTimestamp, error: "Invalid JSON payload" };
    }

    var currentPriceObj = json.currentPrice && typeof json.currentPrice === "object" ? json.currentPrice : null;
    var nsePrice = currentPriceObj && isFinite(Number(currentPriceObj.NSE)) ? Number(currentPriceObj.NSE) : null;
    var bsePrice = currentPriceObj && isFinite(Number(currentPriceObj.BSE)) ? Number(currentPriceObj.BSE) : null;

    var chosenExchange = preferredExchange === "BSE" && bsePrice ? "BSE" : nsePrice ? "NSE" : bsePrice ? "BSE" : preferredExchange;
    var chosenPrice = chosenExchange === "BSE" ? bsePrice : nsePrice;

    if (!chosenPrice || chosenPrice <= 0) {
      return { ok: false, fetchTimestamp: fetchTimestamp, error: "Verified numeric price missing in provider response" };
    }

    var pctRaw = json.percentChange !== undefined ? Number(json.percentChange) : null;
    var changePct = pctRaw !== null && isFinite(pctRaw) ? pctRaw : null;
    var exchangeTimestamp = json.lastUpdated || json.timestamp || "";

    return {
      ok: true,
      exchange: chosenExchange,
      price: chosenPrice,
      changePct: changePct,
      fetchTimestamp: fetchTimestamp,
      exchangeTimestamp: exchangeTimestamp ? String(exchangeTimestamp) : "",
      freshnessStatus: "DELAYED",
    };
  } catch (err) {
    return {
      ok: false,
      fetchTimestamp: fetchTimestamp,
      error: err && err.message ? err.message : "Fetch error",
    };
  }
}

/**
 * Push pending validated rows from `MarketData` (or legacy `Staging_Feed`)
 * to FINORA backend (`POST /api/market-data/ingest/sheets`).
 */
function syncStagedMarketDataToFinora() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_MARKET_DATA) || ss.getSheetByName(SHEET_STAGING_LEGACY);
  if (!sheet) throw new Error("Sheet not found: " + SHEET_MARKET_DATA);

  var isMarketDataTab = sheet.getName() === SHEET_MARKET_DATA;
  var cfg = getFinoraConfig_();
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return;

  var pending = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var symbol = String(row[0] || "").trim();
    var statusCol = isMarketDataTab ? 12 : 10;
    var errorCol = isMarketDataTab ? 14 : 12;
    var syncStatus = String(row[statusCol] || "").trim().toUpperCase();
    var price = Number(row[5]);
    if (!symbol || syncStatus === "SYNCED" || syncStatus === "SKIPPED" || !isFinite(price) || price <= 0) {
      continue;
    }

    var tsRaw = isMarketDataTab ? (row[9] || row[8]) : row[7];
    var sourceTs = tsRaw ? new Date(tsRaw).toISOString() : new Date().toISOString();

    pending.push({
      rowIndex: r + 1,
      statusColNum: statusCol + 1,
      errorColNum: errorCol + 1,
      payload: {
        symbol: symbol,
        name: String(row[1] || symbol).trim(),
        assetClass: String(row[2] || "").trim(),
        exchange: String(row[3] || "").trim(),
        providerCode: String(row[4] || "").trim(),
        priceOrNav: price,
        currency: String(row[6] || "INR").trim(),
        sourceTimestamp: sourceTs,
        priceType: String(row[isMarketDataTab ? 10 : 8] || "EOD_CLOSE").trim(),
        provenance: String(row[isMarketDataTab ? 11 : 9] || "DELAYED").trim(),
        sourceReference: String(row[isMarketDataTab ? 13 : 11] || "finora_market_feed").trim(),
      },
    });
  }

  for (var i = 0; i < pending.length; i += MAX_BATCH_SIZE) {
    var chunk = pending.slice(i, i + MAX_BATCH_SIZE);
    var batchId = "gs-" + Utilities.getUuid();
    var res = postWithRetry_(cfg.url, cfg.secret, {
      sourceSystem: "GOOGLE_SHEETS",
      batchId: batchId,
      rows: chunk.map(function (c) {
        return c.payload;
      }),
    });

    var rejectedMap = {};
    if (res && res.data && res.data.rejectedReasons) {
      res.data.rejectedReasons.forEach(function (rej) {
        rejectedMap[rej.symbol] = rej.reason;
      });
    }

    chunk.forEach(function (item) {
      var sym = item.payload.symbol;
      if (rejectedMap[sym]) {
        sheet.getRange(item.rowIndex, item.statusColNum).setValue("REJECTED");
        sheet.getRange(item.rowIndex, item.errorColNum).setValue(rejectedMap[sym]);
      } else {
        sheet.getRange(item.rowIndex, item.statusColNum).setValue("SYNCED");
        sheet.getRange(item.rowIndex, item.errorColNum).setValue("");
      }
    });

    appendSyncLog_(ss, batchId, chunk.length, res);
  }
}

function ensureMarketDataHeader_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow([
      "Symbol",
      "Name",
      "AssetClass",
      "Exchange",
      "ProviderCode",
      "PriceOrNav",
      "Currency",
      "ChangePct",
      "FetchTimestamp",
      "ExchangeTimestamp",
      "PriceType",
      "FreshnessStatus",
      "Sync_Status",
      "SourceAttribution",
      "Last_Error",
    ]);
  }
}

function ensureFeedStatusHeader_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(["UpdatedAt", "QuotaMonth", "MonthlyRequestsUsed", "MonthlyCap", "Status", "Notes"]);
  }
}

function updateFeedStatus_(sheet, monthKey, count, status, notes) {
  sheet.appendRow([new Date().toISOString(), monthKey, count, INDIANAPI_MONTHLY_CAP, status, notes]);
}

function postWithRetry_(url, secret, bodyObj) {
  var delayMs = 1000;
  for (var attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    var resp = UrlFetchApp.fetch(url, {
      method: "post",
      contentType: "application/json",
      headers: { "X-Finora-Sheets-Secret": secret },
      payload: JSON.stringify(bodyObj),
      muteHttpExceptions: true,
    });
    var code = resp.getResponseCode();
    if (code >= 200 && code < 300) {
      return JSON.parse(resp.getContentText());
    }
    if (code === 400 || code === 401 || code === 403) {
      throw new Error("FINORA rejected batch (" + code + "): " + resp.getContentText());
    }
    Utilities.sleep(delayMs);
    delayMs *= 2;
  }
  throw new Error("FINORA ingestion failed after " + MAX_RETRIES + " attempts.");
}

function appendSyncLog_(ss, batchId, rowCount, res) {
  var logSheet = ss.getSheetByName(SHEET_LOGS) || ss.insertSheet(SHEET_LOGS);
  if (logSheet.getLastRow() === 0) {
    logSheet.appendRow(["Timestamp", "BatchId", "SentRows", "Inserted", "Duplicates", "Rejected"]);
  }
  var d = (res && res.data) || {};
  logSheet.appendRow([
    new Date().toISOString(),
    batchId,
    rowCount,
    d.insertedCount || 0,
    d.duplicateCount || 0,
    d.rejectedCount || 0,
  ]);
}

import type { FinoraDeploymentMode, ProviderEligibility } from "@finora/shared";
import { defaultPolicyGuard } from "./policyGuard.js";

export interface ProviderMetadata {
  code: string;
  name: string;
  eligibility: ProviderEligibility;
  registrationRequired: boolean;
  accountRequired: boolean;
  apiKeyRequired: boolean;
  hasWebSocket: boolean;
  latencyType: "REAL_TIME" | "DAILY_NAV" | "EOD" | "PAID_FEED";
  rateLimits: string;
  storageAllowed: string;
  personalUseAllowed: boolean;
  multiUserDisplayAllowed: boolean;
  commercialRedistributionAllowed: boolean;
  writtenPermissionRequired: boolean;
  activeInFinora: boolean;
  notes: string;
}

export const INVESTIGATED_PROVIDERS: ProviderMetadata[] = [
  {
    code: "AMFI",
    name: "Association of Mutual Funds in India (NAVAll.txt)",
    eligibility: "FREE_EOD",
    registrationRequired: false,
    accountRequired: false,
    apiKeyRequired: false,
    hasWebSocket: false,
    latencyType: "DAILY_NAV",
    rateLimits: "Respectful daily polling (~21:00 IST)",
    storageAllowed: "Personal/local storage only",
    personalUseAllowed: true,
    multiUserDisplayAllowed: false,
    commercialRedistributionAllowed: false,
    writtenPermissionRequired: true,
    activeInFinora: true,
    notes: "Active for personal/local daily mutual fund NAV synchronization.",
  },
  {
    code: "UPSTOX",
    name: "Upstox API v2/v3",
    eligibility: "FREE_PERSONAL_ONLY",
    registrationRequired: true,
    accountRequired: true,
    apiKeyRequired: true,
    hasWebSocket: true,
    latencyType: "REAL_TIME",
    rateLimits: "Standard Upstox v2/v3 rate limits",
    storageAllowed: "Allowed for account holder's private research",
    personalUseAllowed: true,
    multiUserDisplayAllowed: false,
    commercialRedistributionAllowed: false,
    writtenPermissionRequired: true,
    activeInFinora: false,
    notes:
      "Upstox API Usage Policy prohibits public/multi-user display and virtual paper-trading platforms; restricted to private local owner mode only.",
  },
  {
    code: "ANGEL_ONE",
    name: "Angel One SmartAPI",
    eligibility: "FREE_PERSONAL_ONLY",
    registrationRequired: true,
    accountRequired: true,
    apiKeyRequired: true,
    hasWebSocket: true,
    latencyType: "REAL_TIME",
    rateLimits: "3–10 req/s REST; max 3 WebSocket connections",
    storageAllowed: "Personal algo/research only",
    personalUseAllowed: true,
    multiUserDisplayAllowed: false,
    commercialRedistributionAllowed: false,
    writtenPermissionRequired: true,
    activeInFinora: false,
    notes: "Requires Angel One client code, PIN, TOTP, and static IP for orders; no multi-user redistribution.",
  },
  {
    code: "ICICI_BREEZE",
    name: "ICICI Direct Breeze API",
    eligibility: "FREE_PERSONAL_ONLY",
    registrationRequired: true,
    accountRequired: true,
    apiKeyRequired: true,
    hasWebSocket: true,
    latencyType: "REAL_TIME",
    rateLimits: "100 req/min, 5,000 req/day",
    storageAllowed: "Personal account research only",
    personalUseAllowed: true,
    multiUserDisplayAllowed: false,
    commercialRedistributionAllowed: false,
    writtenPermissionRequired: true,
    activeInFinora: false,
    notes: "Requires ICICI Direct account, App Key/Secret, and static IP; no multi-user redistribution.",
  },
  {
    code: "TRUEDATA",
    name: "TrueData Market Data API",
    eligibility: "PAID_ONLY",
    registrationRequired: true,
    accountRequired: true,
    apiKeyRequired: true,
    hasWebSocket: true,
    latencyType: "PAID_FEED",
    rateLimits: "Tier-dependent",
    storageAllowed: "Per commercial subscription",
    personalUseAllowed: false,
    multiUserDisplayAllowed: false,
    commercialRedistributionAllowed: false,
    writtenPermissionRequired: true,
    activeInFinora: false,
    notes: "Rejected: 7-day trial only; paid plans start ~₹1,699/mo + exchange tariffs.",
  },
  {
    code: "NSE_OFFICIAL",
    name: "NSE Data & Analytics Ltd",
    eligibility: "PERMISSION_REQUIRED",
    registrationRequired: true,
    accountRequired: true,
    apiKeyRequired: true,
    hasWebSocket: true,
    latencyType: "PAID_FEED",
    rateLimits: "Licensed vendor feed",
    storageAllowed: "Per NSE Data agreement",
    personalUseAllowed: true,
    multiUserDisplayAllowed: false,
    commercialRedistributionAllowed: false,
    writtenPermissionRequired: true,
    activeInFinora: false,
    notes: "Rejected: Commercial/multi-user redistribution strictly requires paid NSE Data & Analytics license.",
  },
  {
    code: "BSE_OFFICIAL",
    name: "BSE Self Data Feed / Market Data",
    eligibility: "PERMISSION_REQUIRED",
    registrationRequired: true,
    accountRequired: true,
    apiKeyRequired: true,
    hasWebSocket: true,
    latencyType: "PAID_FEED",
    rateLimits: "Licensed vendor feed",
    storageAllowed: "Per BSE tariff agreement",
    personalUseAllowed: true,
    multiUserDisplayAllowed: false,
    commercialRedistributionAllowed: false,
    writtenPermissionRequired: true,
    activeInFinora: false,
    notes: "Rejected: Commercial/multi-user redistribution strictly requires paid BSE Information Products license.",
  },
];

export interface MarketCoverageDefinition {
  symbol: string;
  name: string;
  exchange: string;
  assetClass: string;
  category:
    | "NSE Equity"
    | "BSE Equity"
    | "Index"
    | "ETF"
    | "REIT"
    | "InvIT"
    | "Mutual Fund"
    | "G-Sec"
    | "Gold"
    | "Debt";
  eligibility: ProviderEligibility;
  delayNote: string;
}

export const INDIAN_MARKET_COVERAGE_CATALOG: MarketCoverageDefinition[] = [
  {
    symbol: "NIFTY 50",
    name: "Nifty 50 Index",
    exchange: "NSE",
    assetClass: "index",
    category: "Index",
    eligibility: "PERMISSION_REQUIRED",
    delayNote: "Live feed unavailable at ₹0 multi-user; requires NSE license or private broker token.",
  },
  {
    symbol: "NIFTY NEXT 50",
    name: "Nifty Next 50 Index",
    exchange: "NSE",
    assetClass: "index",
    category: "Index",
    eligibility: "PERMISSION_REQUIRED",
    delayNote: "Live feed unavailable at ₹0 multi-user; requires NSE license or private broker token.",
  },
  {
    symbol: "NIFTY 500",
    name: "Nifty 500 Index",
    exchange: "NSE",
    assetClass: "index",
    category: "Index",
    eligibility: "PERMISSION_REQUIRED",
    delayNote: "Live feed unavailable at ₹0 multi-user; requires NSE license or private broker token.",
  },
  {
    symbol: "SENSEX",
    name: "BSE Sensex",
    exchange: "BSE",
    assetClass: "index",
    category: "Index",
    eligibility: "PERMISSION_REQUIRED",
    delayNote: "Live feed unavailable at ₹0 multi-user; requires BSE license or private broker token.",
  },
  {
    symbol: "INDIA VIX",
    name: "India VIX Volatility Index",
    exchange: "NSE",
    assetClass: "index",
    category: "Index",
    eligibility: "PERMISSION_REQUIRED",
    delayNote: "Live feed unavailable at ₹0 multi-user; requires NSE license or private broker token.",
  },
  {
    symbol: "RELIANCE",
    name: "Reliance Industries Ltd",
    exchange: "NSE",
    assetClass: "equity",
    category: "NSE Equity",
    eligibility: "FREE_PERSONAL_ONLY",
    delayNote: "Private personal broker feed only (no multi-user redistribution).",
  },
  {
    symbol: "TCS",
    name: "Tata Consultancy Services Ltd",
    exchange: "BSE",
    assetClass: "equity",
    category: "BSE Equity",
    eligibility: "FREE_PERSONAL_ONLY",
    delayNote: "Private personal broker feed only (no multi-user redistribution).",
  },
  {
    symbol: "NIFTYBEES",
    name: "Nippon India ETF Nifty 50 BeES",
    exchange: "NSE",
    assetClass: "etf",
    category: "ETF",
    eligibility: "FREE_PERSONAL_ONLY",
    delayNote: "Private personal broker feed only (no multi-user redistribution).",
  },
  {
    symbol: "EMBASSY",
    name: "Embassy Office Parks REIT",
    exchange: "NSE",
    assetClass: "reit",
    category: "REIT",
    eligibility: "FREE_PERSONAL_ONLY",
    delayNote: "Private personal broker feed only (no multi-user redistribution).",
  },
  {
    symbol: "INDIGRID",
    name: "IndiGrid Infrastructure Trust (InvIT)",
    exchange: "NSE",
    assetClass: "invit",
    category: "InvIT",
    eligibility: "FREE_PERSONAL_ONLY",
    delayNote: "Private personal broker feed only (no multi-user redistribution).",
  },
  {
    symbol: "GSEC10Y",
    name: "10Y Government Security (G-Sec)",
    exchange: "RBI/CCIL",
    assetClass: "gsec",
    category: "G-Sec",
    eligibility: "PERMISSION_REQUIRED",
    delayNote: "Live exchange feed unavailable at ₹0.",
  },
];

/**
 * Return provider metadata scoped to the server-controlled deployment mode.
 * Credentials alone never mark a provider active or licensed in public mode.
 */
export function getInvestigatedProvidersForMode(
  mode: FinoraDeploymentMode = defaultPolicyGuard.getDeploymentMode(),
): ProviderMetadata[] {
  return INVESTIGATED_PROVIDERS.map((p) => {
    const scope = p.code === "AMFI" ? "MUTUAL_FUND" : "*";
    const displayPermitted = defaultPolicyGuard.authorize({
      providerCode: p.code,
      usageCategory: mode === "public" ? "public_display" : "personal_local_display",
      instrumentScope: scope,
    }).permitted;

    let activeInFinora = false;
    if (mode === "local" && displayPermitted) {
      if (p.code === "AMFI") activeInFinora = true;
      if (p.code === "UPSTOX") activeInFinora = Boolean(process.env.UPSTOX_ACCESS_TOKEN);
    }

    return {
      ...p,
      activeInFinora,
    };
  });
}

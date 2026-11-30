// ── Finora Shared Domain Types ──
// All financial figures in the UI are ILLUSTRATIVE / PAPER unless explicitly
// connected to a verified data source.

/** Supported Indian asset classes */
export type AssetClass =
  | "equity"
  | "mutual_fund"
  | "fixed_deposit"
  | "gold"
  | "real_estate"
  | "crypto"
  | "ppf"
  | "nps"
  | "bonds"
  | "cash";

export type PortfolioStatus = "active" | "archived" | "paper_only";
export type GoalStatus = "active" | "completed" | "paused";
export type OrderSide = "BUY" | "SELL";
export type OrderType = "MARKET" | "LIMIT";
export type OrderStatus = "PENDING" | "FILLED" | "CANCELLED" | "REJECTED";

/** Portfolio holding (paper / illustrative) */
export interface Holding {
  id: string;
  instrumentId: string;
  name: string;
  ticker: string;
  assetClass: AssetClass;
  quantity: number;
  avgCostPrice: number;       // INR
  currentPrice: number;       // INR
  currentValue: number;       // INR
  unrealizedPnl: number;      // INR
  unrealizedPnlPct: number;   // percentage
  priceSource: string;
  isIllustrative: boolean;
  lastUpdated: string;        // ISO 8601
}

/** Asset allocation slice */
export interface AllocationSlice {
  assetClass: AssetClass;
  label: string;
  value: number;              // INR
  percentage: number;         // 0-100
  color: string;              // hex
}

/** Cash balance */
export interface CashBalance {
  id: string;
  portfolioId: string;
  currency: string;
  availableAmount: number;
  reservedAmount: number;
  updatedAt: string;
}

/** Financial goal */
export interface FinancialGoal {
  id: string;
  portfolioId: string;
  name: string;
  targetAmount: number;       // INR
  currentAmount: number;      // INR
  targetDate: string;         // ISO 8601
  progressPct: number;        // 0-100
  status: GoalStatus;
  icon: string;               // emoji
  isIllustrative: boolean;
}

/** Paper order */
export interface PaperOrder {
  id: string;
  portfolioId: string;
  instrumentId: string;
  symbol: string;
  instrumentName: string;
  side: OrderSide;
  orderType: OrderType;
  quantity: number;
  limitPrice: number | null;
  status: OrderStatus;
  isIllustrative: boolean;
  placedAt: string;
}

/** Paper transaction / fill */
export interface PaperTransaction {
  id: string;
  orderId: string | null;
  portfolioId: string;
  instrumentId: string;
  symbol: string;
  instrumentName: string;
  side: OrderSide;
  quantity: number;
  fillPrice: number;
  grossAmount: number;
  fees: number;
  netAmount: number;
  currency: string;
  executedAt: string;
}

/** Portfolio activity / audit record */
export interface PortfolioActivity {
  id: string;
  portfolioId: string;
  activityType: string;
  title: string;
  description: string;
  isIllustrative: boolean;
  createdAt: string;
}

export type DataFreshnessStatus =
  | "LIVE"
  | "FRESH"
  | "DELAYED"
  | "STALE"
  | "UNAVAILABLE"
  | "MARKET_CLOSED"
  | "NAV_PENDING"
  | "fresh"
  | "delayed"
  | "stale"
  | "unavailable"
  | "market_closed"
  | "nav_pending";

export type ProviderEligibility =
  | "FREE_PERSONAL_ONLY"
  | "FREE_MULTI_USER_PERMITTED"
  | "FREE_DELAYED"
  | "FREE_EOD"
  | "PAID_ONLY"
  | "PERMISSION_REQUIRED"
  | "UNSUPPORTED";

export interface NormalizedMarketTick {
  instrumentId: string;
  exchange: string;
  symbol: string;
  ltp: number;
  open: number | null;
  high: number | null;
  low: number | null;
  previousClose: number | null;
  volume: number | null;
  lastTradedTimestamp: string | null;
  sourceTimestamp: string;
  receiveTimestamp: string;
  providerId: string;
  dataType: "LIVE_TICK" | "REST_SNAPSHOT" | "DAILY_NAV" | "EOD_CLOSE";
  dataFreshness: DataFreshnessStatus;
  validationStatus: "VALID" | "REJECTED_INVALID" | "DUPLICATE" | "OUT_OF_ORDER";
}

export interface MarketWatchItem {
  instrumentId: string;
  symbol: string;
  name: string;
  exchange: string;
  assetClass: string;
  category: string;
  ltp: number | null;
  previousClose: number | null;
  changePct: number | null;
  volume: number | null;
  providerCode: string | null;
  eligibility: ProviderEligibility;
  dataType: string | null;
  freshness: DataFreshnessStatus;
  sourceTimestamp: string | null;
  receiveTimestamp: string | null;
  delayNote: string;
}

/** Paper / reference instrument */
export interface Instrument {
  id: string;
  symbol: string;
  name: string;
  assetClass: AssetClass;
  exchange: string;
  currency: string;
  referencePrice: number;
  priceSource: string;
  amfiSchemeCode?: string | null;
}

export interface InstrumentMarketStatus {
  instrumentId: string;
  symbol: string;
  name: string;
  assetClass: AssetClass;
  referencePrice: number;
  referencePriceSource: string;
  verifiedPrice: number | null;
  priceDate: string | null;
  receivedAt: string | null;
  providerCode: string | null;
  priceType: string | null;
  freshness: DataFreshnessStatus;
}

export interface MarketDataOverview {
  providers: {
    code: string;
    name: string;
    dataType: string;
    updateFrequency: string;
    commercialPermitted: boolean;
    isEnabled: boolean;
    licenseNotes: string;
  }[];
  latestJob: {
    id: string;
    providerCode: string;
    status: string;
    totalRows: number;
    matchedCount: number;
    insertedCount: number;
    duplicateCount: number;
    invalidCount: number;
    unmatchedCount: number;
    errorMessage: string | null;
    startedAt: string;
    completedAt: string | null;
  } | null;
  instruments: InstrumentMarketStatus[];
}

export interface PortfolioPerformanceResponse {
  hasVerifiedHistory: boolean;
  reasonIfUnavailable: string | null;
  series: {
    date: string;
    totalValue: number;
    holdingsValue: number;
    cashValue: number;
    valuationBasis: string;
  }[];
  metrics: {
    absoluteReturnPct: number | null;
    timeWeightedReturnPct: number | null;
    moneyWeightedXirrPct: number | null;
    annualizedVolatilityPct: number | null;
    maxDrawdownPct: number | null;
  };
}

export interface AmfiSchemeItem {
  schemeCode: string;
  schemeName: string;
  isinGrowth: string | null;
  lastNav: number;
  lastNavDate: string;
}

export interface AiStatusResponse {
  connected: boolean;
  provider: string;
  model: string;
  availableModels: string[];
  reason: string | null;
}

export interface AiDataSources {
  portfolioBasis: string;
  freshnessSummary: string;
  unavailableMetrics: string[];
  generatedAt: string;
}

export interface AiChatResponse {
  connected: boolean;
  conversationId: string | null;
  reply: string;
  provider: string;
  model: string;
  sources: AiDataSources;
}

export interface AiConversationItem {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: {
    id: string;
    role: "user" | "assistant";
    content: string;
    provider: string | null;
    model: string | null;
    dataSources: AiDataSources | null;
    createdAt: string;
  }[];
}

export interface InvestorProfileDto {
  investorId: string;
  email: string;
  fullName: string;
  residencyCountry: string;
  currency: string;
  monthlyIncomeInr: number | null;
  monthlyExpensesInr: number | null;
  monthlySavingsInr: number | null;
  totalAssetsInr: number | null;
  totalLiabilitiesInr: number | null;
  dependantsCount: number | null;
  experienceLevel: "beginner" | "intermediate" | "experienced" | null;
  horizonYears: number | null;
  emergencyMonthsRequired: number | null;
  riskToleranceScore: number | null;
  riskToleranceBand: "conservative" | "moderate" | "aggressive" | null;
  riskCapacityScore: number | null;
  riskCapacityBand: "low" | "moderate" | "high" | "insufficient_data";
  riskCapacityFactors: string[];
  excludedAssetClasses: string[];
  preferredAssetClasses: string[];
  notes: string | null;
  consentDataProcessing: boolean;
  consentDisclaimerAck: boolean;
  consentTimestamp: string | null;
  onboardingStep: number;
  onboardingCompleted: boolean;
  updatedAt: string;
}

export interface InvestorProfileAuditItem {
  id: string;
  changeSummary: string;
  changedFields: string[];
  createdAt: string;
}

export interface StrategyProposalDto {
  id: string;
  portfolioId: string;
  modelType: string;
  title: string;
  weights: { assetClass: string; weightPct: number }[];
  assumptions: string[];
  status: "PROPOSED" | "APPROVED";
  createdAt: string;
}

/** Portfolio summary */
export interface PortfolioSummary {
  portfolioId: string;
  portfolioName: string;
  currency: string;
  status: PortfolioStatus;
  isIllustrative: boolean;
  totalValue: number;         // INR (holdings + available cash)
  holdingsValue: number;      // INR
  cashAvailable: number;      // INR
  totalInvested: number;      // INR
  totalPnl: number;           // INR
  totalPnlPct: number;        // percentage
  holdings: Holding[];
  allocation: AllocationSlice[];
  goals: FinancialGoal[];
}

/** API response wrapper */
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: string;
}

/** Health check response */
export interface HealthCheck {
  status: "ok" | "degraded" | "down";
  version: string;
  uptime: number;
  services: {
    api: boolean;
    database: boolean;
    ai: boolean;
  };
}

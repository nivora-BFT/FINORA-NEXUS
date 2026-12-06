import type {
  AgentProposalDto,
  AiChatResponse,
  AiConversationItem,
  AiStatusResponse,
  AmfiSchemeItem,
  ApiResponse,
  EntitlementEvaluation,
  EntitlementUsageCategory,
  FinancialGoal,
  FinoraDeploymentMode,
  GoalPriority,
  Instrument,
  InvestorProfileAuditItem,
  InvestorProfileDto,
  LedgerReconciliationReport,
  MarketDataOverview,
  MarketFeedFreshness,
  MarketWatchItem,
  NormalizedMarketTick,
  NormalizedOhlcvCandle,
  OrderSide,
  OrderType,
  PaperOrder,
  PaperTransaction,
  PortfolioActivity,
  PortfolioPerformanceResponse,
  PortfolioSummary,
  ProviderAvailabilityStatus,
  StrategyProposalDto,
} from "@finora/shared";

export type ApiErrorKind =
  | "network"
  | "backend_unconfigured"
  | "auth"
  | "forbidden"
  | "http"
  | "invalid_response";

export class ApiRequestError extends Error {
  status: number;
  kind: ApiErrorKind;
  constructor(message: string, status: number, kind: ApiErrorKind = "http") {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.kind = kind;
  }
}

const RAW_API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

function isLocalhostHost(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname.endsWith(".local")
  );
}

function resolveApiBase(): string {
  if (!RAW_API_BASE) return "";
  if (typeof window !== "undefined" && !isLocalhostHost(window.location.hostname)) {
    try {
      const parsed = new URL(RAW_API_BASE);
      if (isLocalhostHost(parsed.hostname)) {
        return "";
      }
    } catch {
      return RAW_API_BASE;
    }
  }
  return RAW_API_BASE;
}

const API_BASE = resolveApiBase();

export function getApiBaseUrl(): string {
  return API_BASE;
}

export function isStaticHostingWithoutApi(): boolean {
  if (API_BASE) return false;
  if (typeof window === "undefined") return false;
  return !isLocalhostHost(window.location.hostname);
}

let csrfTokenInMemory: string | null = null;
export function setCsrfToken(token: string | null) {
  csrfTokenInMemory = token;
}

let firebaseTokenProvider: (() => Promise<string | null>) | null = null;
export function setFirebaseTokenProvider(provider: (() => Promise<string | null>) | null) {
  firebaseTokenProvider = provider;
}

async function requestApi<T>(path: string, init?: RequestInit): Promise<T> {
  if (isStaticHostingWithoutApi()) {
    throw new ApiRequestError(
      "No backend API URL is configured for this static deployment (VITE_API_URL is unset).",
      503,
      "backend_unconfigured",
    );
  }

  const bearerToken = firebaseTokenProvider ? await firebaseTokenProvider().catch(() => null) : null;
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: "include",
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(csrfTokenInMemory ? { "X-CSRF-Token": csrfTokenInMemory } : {}),
        ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
        ...(init?.headers || {}),
      },
    });
  } catch {
    throw new ApiRequestError(
      API_BASE
        ? `Unable to reach the FINORA API at ${API_BASE}. Ensure the backend server is running and CORS allows this origin.`
        : "Unable to reach the local FINORA API server. Start the backend (`npm run dev:api`) or configure VITE_API_URL.",
      0,
      "network",
    );
  }

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    if (contentType.includes("text/html")) {
      throw new ApiRequestError(
        "Backend API unreachable at this origin (received HTML from SPA hosting rewrite). Configure VITE_API_URL to point to a running FINORA Fastify API.",
        res.status || 503,
        "backend_unconfigured",
      );
    }
    throw new ApiRequestError(
      `Unexpected non-JSON response from API (${res.status}).`,
      res.status,
      "invalid_response",
    );
  }

  let json: ApiResponse<T>;
  try {
    json = (await res.json()) as ApiResponse<T>;
  } catch {
    throw new ApiRequestError("Invalid JSON response from FINORA API.", res.status, "invalid_response");
  }

  if (!res.ok || !json.success || json.data === undefined) {
    const kind: ApiErrorKind =
      res.status === 401 ? "auth" : res.status === 403 ? "forbidden" : "http";
    throw new ApiRequestError(json.error || `Request failed (${res.status})`, res.status, kind);
  }
  return json.data;
}

export function fetchPortfolioSummary(): Promise<PortfolioSummary> {
  return requestApi<PortfolioSummary>("/api/portfolio");
}

export function fetchPortfolioActivity(): Promise<PortfolioActivity[]> {
  return requestApi<PortfolioActivity[]>("/api/activity");
}

export function fetchInstruments(): Promise<Instrument[]> {
  return requestApi<Instrument[]>("/api/instruments");
}

export function fetchOrders(): Promise<PaperOrder[]> {
  return requestApi<PaperOrder[]>("/api/orders");
}

export function fetchTransactions(): Promise<PaperTransaction[]> {
  return requestApi<PaperTransaction[]>("/api/transactions");
}

export function fetchGoals(): Promise<FinancialGoal[]> {
  return requestApi<FinancialGoal[]>("/api/goals");
}

export function fetchMarketDataStatus(): Promise<MarketDataOverview> {
  return requestApi<MarketDataOverview>("/api/market-data/status");
}

export function triggerAmfiIngestion(): Promise<{
  jobId: string;
  providerCode: string;
  status: string;
  totalRows: number;
  matchedCount: number;
  insertedCount: number;
  duplicateCount: number;
  invalidCount: number;
  unmatchedCount: number;
}> {
  return requestApi("/api/market-data/ingest/amfi", { method: "POST" });
}

export function fetchPortfolioPerformance(): Promise<PortfolioPerformanceResponse> {
  return requestApi<PortfolioPerformanceResponse>("/api/portfolio/performance");
}

export function searchAmfiSchemes(q: string): Promise<AmfiSchemeItem[]> {
  return requestApi<AmfiSchemeItem[]>(
    `/api/market-data/amfi/search?q=${encodeURIComponent(q)}`,
  );
}

export function addPersonalAmfiInstrument(amfiSchemeCode: string): Promise<{
  id: string;
  symbol: string;
  name: string;
  amfiSchemeCode: string;
  lastNav: number;
  lastNavDate: string;
}> {
  return requestApi("/api/market-data/instruments/amfi", {
    method: "POST",
    body: JSON.stringify({ amfiSchemeCode }),
  });
}

export function fetchInstrumentHistory(instrumentId: string): Promise<
  {
    id: string;
    priceDate: string;
    price: number;
    priceType: string;
    providerCode: string;
  }[]
> {
  return requestApi(`/api/market-data/history/${instrumentId}`);
}

export function fetchAiStatus(): Promise<AiStatusResponse> {
  return requestApi<AiStatusResponse>("/api/ai/status");
}

export function fetchAiConversations(): Promise<AiConversationItem[]> {
  return requestApi<AiConversationItem[]>("/api/ai/conversations");
}

export interface AiPageContextPayload {
  route?: string;
  pageTitle?: string;
  summary?: string;
  highlights?: string[];
}

export function sendAiChat(payload: {
  portfolioId?: string;
  conversationId?: string;
  message: string;
  persistHistory?: boolean;
  pageContext?: AiPageContextPayload;
}): Promise<AiChatResponse> {
  return requestApi<AiChatResponse>("/api/ai/chat", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteAiConversation(conversationId: string): Promise<{ deleted: boolean }> {
  return requestApi(`/api/ai/conversations/${conversationId}`, {
    method: "DELETE",
  });
}

export function fetchInvestorProfile(): Promise<InvestorProfileDto> {
  return requestApi<InvestorProfileDto>("/api/investor/profile");
}

export function updateInvestorProfile(
  payload: Record<string, unknown>,
): Promise<InvestorProfileDto> {
  return requestApi<InvestorProfileDto>("/api/investor/profile", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function fetchInvestorProfileAudits(): Promise<InvestorProfileAuditItem[]> {
  return requestApi<InvestorProfileAuditItem[]>("/api/investor/profile/audits");
}

export function runGoalPlan(payload: {
  currentAmountInr: number;
  targetAmountInr: number;
  monthlyContributionInr: number;
  years: number;
  annualInflationRate: number;
}): Promise<{
  inflationAdjustedTargetInr: number;
  yearsRemaining: number;
  requiredMonthlySipBaseInr: number;
  scenarios: {
    label: string;
    annualReturnPct: number;
    projectedValueInr: number;
    shortfallInr: number;
    surplusInr: number;
    onTrack: boolean;
  }[];
  assumptions: string[];
}> {
  return requestApi("/api/strategy/goal-plan", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchStrategyArchitect(): Promise<{
  excludedAssetClasses: string[];
  models: {
    modelType: "strategic" | "min_variance" | "risk_parity";
    title: string;
    description: string;
    weights: { assetClass: string; weightPct: number }[];
    assumptions: string[];
  }[];
  proposals: StrategyProposalDto[];
}> {
  return requestApi("/api/strategy/architect");
}

export function saveStrategyProposal(payload: {
  modelType: "strategic" | "min_variance" | "risk_parity";
  approve: boolean;
}): Promise<StrategyProposalDto> {
  return requestApi<StrategyProposalDto>("/api/strategy/proposals", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchRiskReport(): Promise<{
  methodology: string;
  dataSufficiency: {
    hasVerifiedHistory: boolean;
    observationCount: number;
    staleOrUnavailableHoldingFeeds: number;
  };
  metrics: {
    largestHoldingTicker: string | null;
    largestHoldingPct: number;
    top3Pct: number;
    cashPct: number;
    equityExposurePct: number;
    hhiScore: number;
    currencyExposure: { currency: string; pct: number }[];
    liquidity: {
      immediateCashPct: number;
      nearTermMarketablePct: number;
      lockedOrIlliquidPct: number;
    };
    annualizedVolatilityPct: number | null;
    maxDrawdownPct: number | null;
    sharpeRatio: number | null;
    sortinoRatio: number | null;
  };
  limits: {
    maxSingleHoldingPct: number;
    minCashPct: number;
    maxEquityPct: number;
  };
  breaches: string[];
  stressTests: {
    name: string;
    assumptions: string;
    impactInr: number;
    impactPct: number;
    postShockValueInr: number;
  }[];
  snapshots: {
    id: string;
    largestHoldingPct: number;
    top3Pct: number;
    cashPct: number;
    hhiScore: number;
    breaches: string[];
    staleInstrumentCount: number;
    createdAt: string;
  }[];
}> {
  return requestApi("/api/risk/report");
}

export function updateRiskLimits(payload: {
  maxSingleHoldingPct: number;
  minCashPct: number;
  maxEquityPct: number;
}) {
  return requestApi("/api/risk/limits", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function recordRiskSnapshot() {
  return requestApi("/api/risk/snapshots", { method: "POST" });
}

export function fetchAgentMandate(): Promise<{
  id: string;
  portfolioId: string;
  isPaused: boolean;
  requireApproval: boolean;
  maxSingleTradeInr: number;
  minCashReserveInr: number;
  driftThresholdPct: number;
  updatedAt: string;
}> {
  return requestApi("/api/agent/mandate");
}

export function updateAgentMandate(payload: {
  isPaused?: boolean;
  maxSingleTradeInr?: number;
  minCashReserveInr?: number;
  driftThresholdPct?: number;
}) {
  return requestApi("/api/agent/mandate", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function fetchAgentProposals(): Promise<AgentProposalDto[]> {
  return requestApi("/api/agent/proposals");
}

export function runAgentProposalCycle(): Promise<AgentProposalDto> {
  return requestApi("/api/agent/run", { method: "POST" });
}

export function editAgentProposal(
  proposalId: string,
  orders: { instrumentId: string; quantity: number }[],
): Promise<AgentProposalDto> {
  return requestApi(`/api/agent/proposals/${proposalId}`, {
    method: "PATCH",
    body: JSON.stringify({ orders }),
  });
}

export function approveAgentProposalOnly(proposalId: string): Promise<AgentProposalDto> {
  return requestApi(`/api/agent/proposals/${proposalId}/approve`, {
    method: "POST",
  });
}

export function executeAgentProposalOnly(proposalId: string): Promise<AgentProposalDto> {
  return requestApi(`/api/agent/proposals/${proposalId}/execute`, {
    method: "POST",
  });
}

export function approveAgentProposal(proposalId: string): Promise<AgentProposalDto> {
  return requestApi(`/api/agent/proposals/${proposalId}/approve-execute`, {
    method: "POST",
  });
}

export function rejectAgentProposal(proposalId: string, reason?: string) {
  return requestApi(`/api/agent/proposals/${proposalId}/reject`, {
    method: "POST",
    body: reason ? JSON.stringify({ reason }) : undefined,
  });
}

export function cancelAgentProposal(proposalId: string, reason?: string) {
  return requestApi(`/api/agent/proposals/${proposalId}/cancel`, {
    method: "POST",
    body: reason ? JSON.stringify({ reason }) : undefined,
  });
}

export interface AuthMeResponse {
  authenticated: boolean;
  authMode?: "local" | "firebase" | null;
  investor: { id: string; email: string; fullName: string; role: string } | null;
  csrfToken: string | null;
}

export function fetchAuthProviders(): Promise<{
  localCookieAuth: boolean;
  firebaseAuthConfigured: boolean;
}> {
  return requestApi("/api/auth/providers");
}

export function exchangeFirebaseToken(idToken: string): Promise<{
  investor: { id: string; email: string; fullName: string; role: string };
  authMode: "firebase_bearer";
}> {
  return requestApi("/api/auth/firebase/exchange", {
    method: "POST",
    headers: { Authorization: `Bearer ${idToken}` },
  });
}

export async function fetchAuthMe(): Promise<AuthMeResponse> {
  const res = await requestApi<AuthMeResponse>("/api/auth/me");
  setCsrfToken(res.csrfToken);
  return res;
}

export async function registerAccount(payload: {
  email: string;
  fullName: string;
  password: string;
}) {
  const res = await requestApi<{
    investor: { id: string; email: string; fullName: string; role: string };
    csrfToken: string;
  }>("/api/auth/register", { method: "POST", body: JSON.stringify(payload) });
  setCsrfToken(res.csrfToken);
  return res;
}

export async function loginAccount(payload: { email: string; password: string }) {
  const res = await requestApi<{
    investor: { id: string; email: string; fullName: string; role: string };
    csrfToken: string;
  }>("/api/auth/login", { method: "POST", body: JSON.stringify(payload) });
  setCsrfToken(res.csrfToken);
  return res;
}

export async function loginDemoSession() {
  const res = await requestApi<{
    investor: { id: string; email: string; fullName: string; role: string };
    csrfToken: string;
  }>("/api/auth/demo-login", { method: "POST" });
  setCsrfToken(res.csrfToken);
  return res;
}

export async function logoutAccount() {
  const res = await requestApi<{ loggedOut: boolean }>("/api/auth/logout", {
    method: "POST",
  });
  setCsrfToken(null);
  return res;
}

export function changePasswordLocal(payload: {
  currentPassword: string;
  newPassword: string;
}) {
  return requestApi<{ updated: boolean }>("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchReportStatement(params?: { from?: string; to?: string }): Promise<{
  disclaimer: string;
  generatedAt: string;
  reconciliation: {
    balanced: boolean;
    holdingsValue: number;
    cashAvailable: number;
    totalValue: number;
  };
  portfolio: PortfolioSummary;
  transactions: PaperTransaction[];
  ordersCount: number;
  activity: PortfolioActivity[];
}> {
  const qs = new URLSearchParams();
  if (params?.from) qs.set("from", params.from);
  if (params?.to) qs.set("to", params.to);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return requestApi(`/api/reports/statement${suffix}`);
}

export function getCsvExportUrl(type: "holdings" | "transactions" | "activity", from?: string, to?: string) {
  const qs = new URLSearchParams({ type });
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  return `${API_BASE}/api/reports/export/csv?${qs.toString()}`;
}

export interface MarketDataPolicyStatusResponse {
  deploymentMode: FinoraDeploymentMode;
  providers: {
    code: string;
    name: string;
    activeInFinora: boolean;
    health: {
      providerCode: string;
      providerName: string;
      configured: boolean;
      availabilityStatus: ProviderAvailabilityStatus;
      licensedForCurrentMode: boolean;
      lastSuccessAt: string | null;
      lastFailureAt: string | null;
      lastFailureReason: string | null;
      dataFreshness: MarketFeedFreshness | null;
    } | null;
    entitlements: Record<EntitlementUsageCategory, EntitlementEvaluation>;
  }[];
}

export interface CachedCandleReadResponse {
  providerCode: string;
  instrumentId: string;
  interval: "1d" | "15m" | "5m" | "1m";
  candles: NormalizedOhlcvCandle[];
  freshness: MarketFeedFreshness;
  attribution: string;
}

export function fetchMarketDataPolicyStatus(): Promise<MarketDataPolicyStatusResponse> {
  return requestApi<MarketDataPolicyStatusResponse>("/api/market-data/policy/status");
}

export function fetchInstrumentCandles(
  instrumentId: string,
  params?: { providerCode?: string; interval?: "1d" | "15m" | "5m" | "1m" },
): Promise<CachedCandleReadResponse> {
  const qs = new URLSearchParams();
  if (params?.providerCode) qs.set("providerCode", params.providerCode);
  if (params?.interval) qs.set("interval", params.interval);
  const query = qs.toString();
  return requestApi<CachedCandleReadResponse>(
    `/api/market-data/candles/${instrumentId}${query ? `?${query}` : ""}`,
  );
}

export function fetchMarketWatch(): Promise<{
  deploymentMode?: FinoraDeploymentMode;
  marketOpen: boolean;
  activeLiveProviders: string[];
  wsSubscribers: number;
  providers: {
    code: string;
    name: string;
    eligibility: string;
    hasWebSocket: boolean;
    latencyType: string;
    personalUseAllowed: boolean;
    multiUserDisplayAllowed: boolean;
    activeInFinora: boolean;
    notes: string;
  }[];
  items: MarketWatchItem[];
}> {
  return requestApi("/api/market-watch");
}

export type { NormalizedMarketTick };

export function placePaperOrder(payload: {
  portfolioId?: string;
  instrumentId: string;
  side: OrderSide;
  orderType: OrderType;
  quantity: number;
  limitPrice?: number;
  idempotencyKey: string;
}): Promise<{ order: PaperOrder; transaction: PaperTransaction; deduplicated: boolean }> {
  return requestApi("/api/orders", {
    method: "POST",
    body: JSON.stringify(payload),
    headers: {
      "Idempotency-Key": payload.idempotencyKey,
    },
  });
}

export function simulatePaperCash(payload: {
  portfolioId?: string;
  type: "DEPOSIT" | "WITHDRAWAL";
  amount: number;
  note?: string;
}) {
  return requestApi("/api/portfolio/cash/simulate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchLedgerReconciliation(): Promise<LedgerReconciliationReport> {
  return requestApi<LedgerReconciliationReport>("/api/portfolio/reconcile");
}

export function createGoal(payload: {
  portfolioId?: string;
  name: string;
  icon?: string;
  targetAmount: number;
  currentAmount?: number;
  targetDate: string;
  priority?: GoalPriority;
  monthlyContribution?: number;
  notes?: string;
}): Promise<FinancialGoal> {
  return requestApi<FinancialGoal>("/api/goals", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateGoal(
  goalId: string,
  payload: {
    name?: string;
    icon?: string;
    targetAmount?: number;
    currentAmount?: number;
    targetDate?: string;
    priority?: GoalPriority;
    monthlyContribution?: number;
    notes?: string | null;
    status?: FinancialGoal["status"];
  },
): Promise<FinancialGoal> {
  return requestApi<FinancialGoal>(`/api/goals/${goalId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function formatInrCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 10_000_000) {
    return `${sign}₹${(abs / 10_000_000).toFixed(2)}Cr`;
  }
  if (abs >= 100_000) {
    return `${sign}₹${(abs / 100_000).toFixed(2)}L`;
  }
  return `${sign}₹${abs.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function formatInrExact(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  return `${sign}₹${Math.abs(amount).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

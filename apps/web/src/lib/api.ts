import type {
  AiChatResponse,
  AiConversationItem,
  AiStatusResponse,
  AmfiSchemeItem,
  ApiResponse,
  FinancialGoal,
  Instrument,
  InvestorProfileAuditItem,
  InvestorProfileDto,
  MarketDataOverview,
  MarketWatchItem,
  NormalizedMarketTick,
  OrderSide,
  OrderType,
  PaperOrder,
  PaperTransaction,
  PortfolioActivity,
  PortfolioPerformanceResponse,
  PortfolioSummary,
  StrategyProposalDto,
} from "@finora/shared";

const API_BASE = import.meta.env.VITE_API_URL || "";

let csrfTokenInMemory: string | null = null;
export function setCsrfToken(token: string | null) {
  csrfTokenInMemory = token;
}

async function requestApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(csrfTokenInMemory ? { "X-CSRF-Token": csrfTokenInMemory } : {}),
      ...(init?.headers || {}),
    },
  });
  const json = (await res.json()) as ApiResponse<T>;
  if (!res.ok || !json.success || json.data === undefined) {
    throw new Error(json.error || `Request failed (${res.status})`);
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

export function fetchAgentProposals(): Promise<
  {
    id: string;
    status: string;
    proposedOrders: {
      instrumentId: string;
      symbol: string;
      side: "BUY" | "SELL";
      quantity: number;
      estimatedValueInr: number;
      reason: string;
    }[];
    policyChecks: { rule: string; passed: boolean; detail: string }[];
    explanation: string;
    reconciliationSummary: string | null;
    createdAt: string;
  }[]
> {
  return requestApi("/api/agent/proposals");
}

export function runAgentProposalCycle() {
  return requestApi("/api/agent/run", { method: "POST" });
}

export function approveAgentProposal(proposalId: string) {
  return requestApi(`/api/agent/proposals/${proposalId}/approve-execute`, {
    method: "POST",
  });
}

export function rejectAgentProposal(proposalId: string) {
  return requestApi(`/api/agent/proposals/${proposalId}/reject`, {
    method: "POST",
  });
}

export interface AuthMeResponse {
  authenticated: boolean;
  investor: { id: string; email: string; fullName: string; role: string } | null;
  csrfToken: string | null;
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

export function fetchMarketWatch(): Promise<{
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

export function createGoal(payload: {
  portfolioId?: string;
  name: string;
  icon?: string;
  targetAmount: number;
  currentAmount?: number;
  targetDate: string;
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

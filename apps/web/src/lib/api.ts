import type {
  ApiResponse,
  FinancialGoal,
  Instrument,
  MarketDataOverview,
  OrderSide,
  OrderType,
  PaperOrder,
  PaperTransaction,
  PortfolioActivity,
  PortfolioPerformanceResponse,
  PortfolioSummary,
} from "@finora/shared";

const API_BASE = import.meta.env.VITE_API_URL || "";

async function requestApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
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

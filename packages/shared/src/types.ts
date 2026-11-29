// ── Finora Shared Domain Types ──
// All financial figures in the UI are ILLUSTRATIVE unless explicitly connected
// to a verified data source.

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

/** Portfolio holding (paper / illustrative) */
export interface Holding {
  id: string;
  name: string;
  ticker?: string;
  assetClass: AssetClass;
  quantity: number;
  avgCostPrice: number;       // INR
  currentPrice: number;       // INR
  currentValue: number;       // INR
  unrealizedPnl: number;      // INR
  unrealizedPnlPct: number;   // percentage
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

/** Financial goal */
export interface FinancialGoal {
  id: string;
  name: string;
  targetAmount: number;       // INR
  currentAmount: number;      // INR
  targetDate: string;         // ISO 8601
  progressPct: number;        // 0-100
  icon: string;               // emoji
}

/** Portfolio summary */
export interface PortfolioSummary {
  totalValue: number;         // INR
  totalInvested: number;      // INR
  totalPnl: number;           // INR
  totalPnlPct: number;        // percentage
  dayChange: number;          // INR
  dayChangePct: number;       // percentage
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

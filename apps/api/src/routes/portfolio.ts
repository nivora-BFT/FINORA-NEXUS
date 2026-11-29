import type { FastifyInstance } from "fastify";
import type { PortfolioSummary, ApiResponse } from "@finora/shared";

/**
 * Illustrative portfolio data for the dashboard.
 * ⚠️ NOT connected to real market data or brokerage accounts.
 * All figures are sample/demo values for UI development.
 */
const ILLUSTRATIVE_PORTFOLIO: PortfolioSummary = {
  totalValue: 2_847_500,
  totalInvested: 2_500_000,
  totalPnl: 347_500,
  totalPnlPct: 13.9,
  dayChange: 12_350,
  dayChangePct: 0.44,
  holdings: [
    {
      id: "1",
      name: "Nifty 50 Index Fund",
      ticker: "NIFTY50",
      assetClass: "mutual_fund",
      quantity: 1500,
      avgCostPrice: 450,
      currentPrice: 512,
      currentValue: 768_000,
      unrealizedPnl: 93_000,
      unrealizedPnlPct: 13.78,
      lastUpdated: new Date().toISOString(),
    },
    {
      id: "2",
      name: "HDFC Bank",
      ticker: "HDFCBANK",
      assetClass: "equity",
      quantity: 200,
      avgCostPrice: 1_480,
      currentPrice: 1_650,
      currentValue: 330_000,
      unrealizedPnl: 34_000,
      unrealizedPnlPct: 11.49,
      lastUpdated: new Date().toISOString(),
    },
    {
      id: "3",
      name: "Sovereign Gold Bond 2029",
      ticker: "SGB2029",
      assetClass: "gold",
      quantity: 50,
      avgCostPrice: 5_200,
      currentPrice: 6_150,
      currentValue: 307_500,
      unrealizedPnl: 47_500,
      unrealizedPnlPct: 18.27,
      lastUpdated: new Date().toISOString(),
    },
    {
      id: "4",
      name: "PPF Account",
      ticker: "PPF",
      assetClass: "ppf",
      quantity: 1,
      avgCostPrice: 850_000,
      currentPrice: 942_000,
      currentValue: 942_000,
      unrealizedPnl: 92_000,
      unrealizedPnlPct: 10.82,
      lastUpdated: new Date().toISOString(),
    },
    {
      id: "5",
      name: "Corporate Bond Fund",
      ticker: "CORPBOND",
      assetClass: "bonds",
      quantity: 5000,
      avgCostPrice: 100,
      currentPrice: 100,
      currentValue: 500_000,
      unrealizedPnl: 0,
      unrealizedPnlPct: 0,
      lastUpdated: new Date().toISOString(),
    },
  ],
  allocation: [
    { assetClass: "mutual_fund", label: "Mutual Funds", value: 768_000, percentage: 26.97, color: "#10b981" },
    { assetClass: "equity", label: "Equities", value: 330_000, percentage: 11.59, color: "#06b6d4" },
    { assetClass: "gold", label: "Gold", value: 307_500, percentage: 10.80, color: "#f59e0b" },
    { assetClass: "ppf", label: "PPF", value: 942_000, percentage: 33.08, color: "#8b5cf6" },
    { assetClass: "bonds", label: "Bonds", value: 500_000, percentage: 17.56, color: "#3b82f6" },
  ],
  goals: [
    {
      id: "g1",
      name: "Emergency Fund",
      targetAmount: 600_000,
      currentAmount: 480_000,
      targetDate: "2027-06-01",
      progressPct: 80,
      icon: "🛡️",
    },
    {
      id: "g2",
      name: "Home Down Payment",
      targetAmount: 3_000_000,
      currentAmount: 1_200_000,
      targetDate: "2030-01-01",
      progressPct: 40,
      icon: "🏠",
    },
    {
      id: "g3",
      name: "Retirement Corpus",
      targetAmount: 50_000_000,
      currentAmount: 2_847_500,
      targetDate: "2055-01-01",
      progressPct: 5.7,
      icon: "🌅",
    },
  ],
};

export async function portfolioRoutes(app: FastifyInstance) {
  app.get("/api/portfolio", async (_req, reply) => {
    const response: ApiResponse<PortfolioSummary> = {
      success: true,
      data: ILLUSTRATIVE_PORTFOLIO,
      timestamp: new Date().toISOString(),
    };
    return reply.send(response);
  });
}

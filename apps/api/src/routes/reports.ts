import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getMarketDataOverview } from "../market-data/ingestionService.js";
import {
  getActivity,
  getOrders,
  getPortfolioSummary,
  getTransactions,
} from "../services/portfolioService.js";
import {
  getOrCreateMandate,
  listAgentProposals,
} from "../services/wealthAgentWorkflow.js";

const reportQuerySchema = z.object({
  portfolioId: z.string().uuid().optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const csvQuerySchema = reportQuerySchema.extend({
  type: z.enum(["holdings", "transactions", "activity"]).default("holdings"),
});

const headerSchema = z.object({
  "x-investor-id": z.string().uuid().optional(),
});

function csvEscape(val: unknown): string {
  const str = String(val ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function inDateRange(isoDate: string, from?: string, to?: string): boolean {
  const day = isoDate.slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

export async function reportRoutes(app: FastifyInstance) {
  app.get("/api/reports/statement", async (req, reply) => {
    const query = reportQuerySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const investorId = headers["x-investor-id"];

    const [summary, transactions, orders, activity, marketData, mandate, proposals] =
      await Promise.all([
        getPortfolioSummary(query.portfolioId, investorId),
        getTransactions(query.portfolioId, investorId),
        getOrders(query.portfolioId, investorId),
        getActivity(query.portfolioId, investorId),
        getMarketDataOverview(),
        getOrCreateMandate(query.portfolioId, investorId),
        listAgentProposals(query.portfolioId, investorId),
      ]);

    const filteredTx = transactions.filter((t) =>
      inDateRange(t.executedAt, query.from, query.to),
    );
    const filteredActivity = activity.filter((a) =>
      inDateRange(a.createdAt, query.from, query.to),
    );

    const reconciled =
      Math.abs(summary.holdingsValue + summary.cashAvailable - summary.totalValue) < 0.01;

    return reply.send({
      success: true,
      data: {
        disclaimer:
          "SIMULATED PAPER STATEMENT — NOT A BROKER OR BANK STATEMENT. Valuations use reference or personal/local feed prices.",
        generatedAt: new Date().toISOString(),
        dateRange: { from: query.from ?? null, to: query.to ?? null },
        reconciliation: {
          balanced: reconciled,
          holdingsValue: summary.holdingsValue,
          cashAvailable: summary.cashAvailable,
          totalValue: summary.totalValue,
        },
        portfolio: summary,
        transactions: filteredTx,
        ordersCount: orders.length,
        activity: filteredActivity,
        mandate,
        proposals,
        marketDataFreshness: marketData.instruments.map((i) => ({
          symbol: i.symbol,
          freshness: i.freshness,
          priceDate: i.priceDate,
          providerCode: i.providerCode,
        })),
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/reports/export/csv", async (req, reply) => {
    const query = csvQuerySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const investorId = headers["x-investor-id"];

    const lines: string[] = [
      `# FINORA SIMULATED PAPER REPORT (${query.type.toUpperCase()}) - NOT A BROKER STATEMENT`,
      `# Generated: ${new Date().toISOString()}`,
    ];

    if (query.type === "holdings") {
      const summary = await getPortfolioSummary(query.portfolioId, investorId);
      lines.push(
        "Symbol,Name,AssetClass,Quantity,AvgCostINR,RefPriceINR,CurrentValueINR,UnrealizedPnlINR,PriceSource",
      );
      for (const h of summary.holdings) {
        lines.push(
          [
            h.ticker,
            h.name,
            h.assetClass,
            h.quantity,
            h.avgCostPrice,
            h.currentPrice,
            h.currentValue,
            h.unrealizedPnl,
            h.priceSource,
          ]
            .map(csvEscape)
            .join(","),
        );
      }
    } else if (query.type === "transactions") {
      const txs = (await getTransactions(query.portfolioId, investorId)).filter((t) =>
        inDateRange(t.executedAt, query.from, query.to),
      );
      lines.push("ExecutedAt,Symbol,Side,Quantity,FillPriceINR,FeesINR,NetAmountINR,Currency");
      for (const t of txs) {
        lines.push(
          [
            t.executedAt,
            t.symbol,
            t.side,
            t.quantity,
            t.fillPrice,
            t.fees,
            t.netAmount,
            t.currency,
          ]
            .map(csvEscape)
            .join(","),
        );
      }
    } else {
      const acts = (await getActivity(query.portfolioId, investorId)).filter((a) =>
        inDateRange(a.createdAt, query.from, query.to),
      );
      lines.push("CreatedAt,Type,Title,Description");
      for (const a of acts) {
        lines.push(
          [a.createdAt, a.activityType, a.title, a.description]
            .map(csvEscape)
            .join(","),
        );
      }
    }

    reply.header("Content-Type", "text/csv; charset=utf-8");
    reply.header(
      "Content-Disposition",
      `attachment; filename="finora-paper-${query.type}.csv"`,
    );
    return reply.send(lines.join("\n"));
  });
}

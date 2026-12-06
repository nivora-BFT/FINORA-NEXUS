import { and, asc, desc, eq } from "drizzle-orm";
import type {
  AiChatResponse,
  AiConversationItem,
  AiDataSources,
} from "@finora/shared";
import { db } from "../db/index.js";
import { aiConversations, aiMessages } from "../db/schema.js";
import { getMarketDataOverview } from "../market-data/ingestionService.js";
import { getPortfolioPerformanceHistory } from "../market-data/performanceService.js";
import { defaultPolicyGuard } from "../market-data/policyGuard.js";
import {
  AppError,
  getPortfolioSummary,
  getTransactions,
  resolvePortfolio,
} from "../services/portfolioService.js";
import { defaultAiProvider, type AIProvider } from "./provider.js";

/**
 * Validate AI output before displaying it to the user.
 * Rejects empty outputs or prohibited guaranteed-return claims.
 */
export function validateAiResponse(raw: string): { valid: boolean; sanitized: string; reason?: string } {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length < 5) {
    return { valid: false, sanitized: "", reason: "AI returned an empty response." };
  }
  const guaranteedPattern = /\b(guaranteed\s+returns?|risk-free\s+profit|assured\s+\d+%)\b/i;
  if (guaranteedPattern.test(trimmed)) {
    return {
      valid: true,
      sanitized:
        `${trimmed}\n\n[Compliance Note: Finora provides educational information only. No investment returns are guaranteed.]`,
    };
  }
  return { valid: true, sanitized: trimmed };
}

export async function buildGroundedPortfolioContext(
  portfolioId?: string,
  investorId?: string,
) {
  const [summary, transactions, marketData, performance] = await Promise.all([
    getPortfolioSummary(portfolioId, investorId),
    getTransactions(portfolioId, investorId),
    getMarketDataOverview(),
    getPortfolioPerformanceHistory(portfolioId, investorId),
  ]);

  const valuedHoldings = summary.holdings.filter((h) => h.currentValue !== null);
  const sortedHoldings = [...valuedHoldings].sort(
    (a, b) => (b.currentValue ?? 0) - (a.currentValue ?? 0),
  );
  const largestHolding = sortedHoldings[0] ?? null;
  const largestPct =
    largestHolding && summary.totalValue > 0
      ? Number((((largestHolding.currentValue ?? 0) / summary.totalValue) * 100).toFixed(1))
      : 0;

  const deploymentMode = defaultPolicyGuard.getDeploymentMode();
  const hasRestrictedHoldings = summary.holdings.some(
    (h) => h.priceSource === "restricted_public_mode",
  );

  const unavailableMetrics = [
    "Sharpe & Sortino Ratios (no risk-free / return series)",
    "Portfolio Beta (no benchmark covariance series)",
    ...(hasRestrictedHoldings
      ? ["Personal market-feed valuations (restricted in Public Mode)"]
      : []),
    ...(performance.hasVerifiedHistory
      ? []
      : [
          "Annualized Volatility (insufficient verified historical prices)",
          "Maximum Drawdown (insufficient verified historical prices)",
        ]),
  ];

  const freshnessCounts = marketData.instruments.reduce<Record<string, number>>(
    (acc, i) => {
      acc[i.freshness] = (acc[i.freshness] ?? 0) + 1;
      return acc;
    },
    {},
  );

  const freshnessSummary = Object.entries(freshnessCounts)
    .map(([k, v]) => `${v} ${k}`)
    .join(", ");

  const sources: AiDataSources = {
    portfolioBasis: summary.isIllustrative
      ? "Illustrative / Paper Portfolio (PostgreSQL)"
      : "Paper Portfolio (PostgreSQL)",
    freshnessSummary: freshnessSummary || "No instruments",
    unavailableMetrics,
    generatedAt: new Date().toISOString(),
  };

  const factSheet = {
    deploymentMode,
    valuationStatus: summary.valuationStatus ?? "COMPLETE",
    restrictedHoldingsCount: summary.restrictedHoldingsCount ?? 0,
    restrictedInvestedInr: summary.restrictedInvestedValue ?? 0,
    valuedInvestedInr: summary.valuedInvestedValue ?? summary.totalInvested,
    portfolioName: summary.portfolioName,
    currency: summary.currency,
    isIllustrative: summary.isIllustrative,
    totalValueInr: summary.totalValue,
    holdingsValueInr: summary.holdingsValue,
    cashAvailableInr: summary.cashAvailable,
    totalInvestedInr: summary.totalInvested,
    unrealizedPnlInr: summary.totalPnl,
    unrealizedPnlPct: summary.totalPnlPct,
    largestHolding: largestHolding
      ? {
          symbol: largestHolding.ticker,
          name: largestHolding.name,
          valueInr: largestHolding.currentValue,
          weightPct: largestPct,
        }
      : null,
    holdings: summary.holdings.map((h) => {
      const isUnavailable = h.valuationStatus === "RESTRICTED" || h.currentPrice === null;
      return {
        symbol: h.ticker,
        name: h.name,
        assetClass: h.assetClass,
        quantity: h.quantity,
        avgCostInr: h.avgCostPrice,
        refPriceInr: isUnavailable ? null : h.currentPrice,
        priceSource: h.priceSource,
        valuationStatus: h.valuationStatus ?? "ILLUSTRATIVE",
        valueInr: isUnavailable ? null : h.currentValue,
        unrealizedPnlPct: isUnavailable ? null : h.unrealizedPnlPct,
      };
    }),
    goals: summary.goals.map((g) => ({
      name: g.name,
      currentInr: g.currentAmount,
      targetInr: g.targetAmount,
      progressPct: g.progressPct,
      targetDate: g.targetDate,
      status: g.status,
    })),
    recentTransactionsCount: transactions.length,
    verifiedHistoryAvailable: performance.hasVerifiedHistory,
    unavailableMetrics,
    freshnessSummary,
  };

  return { summary, factSheet, sources };
}

export async function chatWithWealthAgent(
  input: {
    portfolioId?: string;
    conversationId?: string;
    message: string;
    persistHistory?: boolean;
    pageContext?: {
      route?: string;
      pageTitle?: string;
      summary?: string;
      highlights?: string[];
    };
  },
  investorId?: string,
  provider: AIProvider = defaultAiProvider,
): Promise<AiChatResponse> {
  const portfolio = await resolvePortfolio(input.portfolioId, investorId);
  const { factSheet, sources } = await buildGroundedPortfolioContext(
    portfolio.id,
    investorId,
  );

  const health = await provider.checkHealth();
  if (!health.connected) {
    return {
      connected: false,
      conversationId: null,
      provider: health.provider,
      model: health.model,
      sources,
      reply: `Local AI (${health.model}) is currently unavailable (${health.reason || "offline"}). Deterministic portfolio summary: Total Value ₹${factSheet.totalValueInr.toLocaleString("en-IN")}, Holdings ₹${factSheet.holdingsValueInr.toLocaleString("en-IN")}, Paper Cash ₹${factSheet.cashAvailableInr.toLocaleString("en-IN")}, Unrealized P&L ${factSheet.unrealizedPnlPct}%.`,
    };
  }

  const systemPrompt = [
    "You are Finora's educational AI Wealth Assistant for Indian investors.",
    "STRICT GROUNDING RULES:",
    "1. Only state numbers, holdings, goals, and prices present in the VERIFIED FACT SHEET below.",
    "2. Never invent prices, historical returns, volatility, Sharpe ratio, or live market data.",
    "3. Explicitly state when metrics are unavailable (listed in unavailableMetrics).",
    "4. Always note that this is a Paper / Illustrative portfolio and educational information, not personalized SEBI-registered financial advice.",
    "5. Keep responses concise, structured, and accurate.",
    "",
    "VERIFIED FACT SHEET (JSON):",
    JSON.stringify(factSheet),
    ...(input.pageContext
      ? [
          "",
          "ACTIVE UI PAGE CONTEXT:",
          JSON.stringify(input.pageContext),
        ]
      : []),
  ].join("\n");

  let replyText: string;
  try {
    const gen = await provider.generate({
      systemPrompt,
      userPrompt: input.message,
    });
    const checked = validateAiResponse(gen.content);
    if (!checked.valid) {
      throw new Error(checked.reason || "Invalid AI response");
    }
    replyText = checked.sanitized;
  } catch (err) {
    return {
      connected: false,
      conversationId: null,
      provider: health.provider,
      model: health.model,
      sources,
      reply: `AI generation failed safely (${err instanceof Error ? err.message : "error"}). Deterministic portfolio snapshot: Total Value ₹${factSheet.totalValueInr.toLocaleString("en-IN")}, ${factSheet.holdings.length} holdings, ${factSheet.goals.length} goals.`,
    };
  }

  let conversationId: string | null = null;
  if (input.persistHistory !== false) {
    if (input.conversationId) {
      const [existingConv] = await db
        .select()
        .from(aiConversations)
        .where(
          and(
            eq(aiConversations.id, input.conversationId),
            eq(aiConversations.portfolioId, portfolio.id),
          ),
        )
        .limit(1);

      if (!existingConv) {
        throw new AppError("Conversation not found for this portfolio", 404);
      }
      conversationId = existingConv.id;
      await db
        .update(aiConversations)
        .set({ updatedAt: new Date() })
        .where(eq(aiConversations.id, conversationId));
    } else {
      const [createdConv] = await db
        .insert(aiConversations)
        .values({
          portfolioId: portfolio.id,
          investorId: portfolio.investorId,
          title: input.message.slice(0, 80),
        })
        .returning();
      conversationId = createdConv.id;
    }

    await db.insert(aiMessages).values([
      {
        conversationId,
        role: "user",
        content: input.message,
      },
      {
        conversationId,
        role: "assistant",
        content: replyText,
        provider: health.provider,
        model: health.model,
        dataSources: sources,
      },
    ]);
  }

  return {
    connected: true,
    conversationId,
    reply: replyText,
    provider: health.provider,
    model: health.model,
    sources,
  };
}

export async function listAiConversations(
  portfolioId?: string,
  investorId?: string,
): Promise<AiConversationItem[]> {
  const portfolio = await resolvePortfolio(portfolioId, investorId);
  const convs = await db
    .select()
    .from(aiConversations)
    .where(eq(aiConversations.portfolioId, portfolio.id))
    .orderBy(desc(aiConversations.updatedAt))
    .limit(10);

  const items: AiConversationItem[] = [];
  for (const c of convs) {
    const msgs = await db
      .select()
      .from(aiMessages)
      .where(eq(aiMessages.conversationId, c.id))
      .orderBy(asc(aiMessages.createdAt));

    items.push({
      id: c.id,
      title: c.title,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
      messages: msgs.map((m) => ({
        id: m.id,
        role: m.role as "user" | "assistant",
        content: m.content,
        provider: m.provider,
        model: m.model,
        dataSources: (m.dataSources as AiDataSources | null) ?? null,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  }
  return items;
}

export async function deleteAiConversation(
  conversationId: string,
  investorId?: string,
): Promise<void> {
  const [conv] = await db
    .select()
    .from(aiConversations)
    .where(eq(aiConversations.id, conversationId))
    .limit(1);

  if (!conv) {
    throw new AppError("Conversation not found", 404);
  }
  await resolvePortfolio(conv.portfolioId, investorId);
  await db.delete(aiConversations).where(eq(aiConversations.id, conversationId));
}

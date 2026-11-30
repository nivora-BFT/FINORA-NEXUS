import { and, desc, eq, gt } from "drizzle-orm";
import type {
  AllocationSlice,
  AssetClass,
  CashBalance,
  FinancialGoal,
  Holding,
  OrderSide,
  OrderStatus,
  OrderType,
  PaperOrder,
  PaperTransaction,
  PortfolioActivity,
  PortfolioStatus,
  PortfolioSummary,
} from "@finora/shared";
import { db } from "../db/index.js";
import {
  cashBalances,
  financialGoals,
  instruments,
  investors,
  paperOrders,
  paperTransactions,
  portfolioActivity,
  portfolioHoldings,
  portfolios,
} from "../db/schema.js";
import { DEMO_INVESTOR_EMAIL } from "../db/seed.js";

export class AppError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

const ASSET_CLASS_META: Record<string, { label: string; color: string }> = {
  ppf: { label: "PPF", color: "#8b5cf6" },
  mutual_fund: { label: "Mutual Funds", color: "#10b981" },
  bonds: { label: "Bonds", color: "#3b82f6" },
  equity: { label: "Equities", color: "#06b6d4" },
  gold: { label: "Gold", color: "#f59e0b" },
  fixed_deposit: { label: "Fixed Deposits", color: "#14b8a6" },
  nps: { label: "NPS", color: "#6366f1" },
  real_estate: { label: "Real Estate", color: "#ec4899" },
  crypto: { label: "Crypto", color: "#f97316" },
  cash: { label: "Cash", color: "#64748b" },
};

/**
 * Resolve a portfolio by ID or default to the caller's/demo portfolio.
 * Enforces investor ownership isolation when investorId is provided.
 */
export async function resolvePortfolio(portfolioId?: string, investorId?: string) {
  if (portfolioId) {
    const [found] = await db
      .select()
      .from(portfolios)
      .where(eq(portfolios.id, portfolioId))
      .limit(1);

    if (!found) {
      throw new AppError("Portfolio not found", 404);
    }
    if (investorId && found.investorId !== investorId) {
      throw new AppError("Forbidden: portfolio belongs to another investor", 403);
    }
    return found;
  }

  if (investorId) {
    const [found] = await db
      .select()
      .from(portfolios)
      .where(eq(portfolios.investorId, investorId))
      .limit(1);
    if (!found) {
      throw new AppError("No portfolio found for investor", 404);
    }
    return found;
  }

  // Default to the illustrative demo investor's portfolio
  const [demoInvestor] = await db
    .select()
    .from(investors)
    .where(eq(investors.email, DEMO_INVESTOR_EMAIL))
    .limit(1);

  if (!demoInvestor) {
    throw new AppError("No illustrative portfolio seeded in database", 404);
  }

  const [demoPortfolio] = await db
    .select()
    .from(portfolios)
    .where(eq(portfolios.investorId, demoInvestor.id))
    .limit(1);

  if (!demoPortfolio) {
    throw new AppError("Illustrative portfolio not found", 404);
  }

  return demoPortfolio;
}

export async function getPortfolioHoldings(
  portfolioId?: string,
  investorId?: string,
): Promise<{ portfolio: typeof portfolios.$inferSelect; holdings: Holding[] }> {
  const portfolio = await resolvePortfolio(portfolioId, investorId);

  const rows = await db
    .select({
      holding: portfolioHoldings,
      instrument: instruments,
    })
    .from(portfolioHoldings)
    .innerJoin(instruments, eq(portfolioHoldings.instrumentId, instruments.id))
    .where(
      and(
        eq(portfolioHoldings.portfolioId, portfolio.id),
        gt(portfolioHoldings.quantity, "0"),
      ),
    );

  const holdings: Holding[] = rows.map(({ holding, instrument }) => {
    const qty = Number(holding.quantity);
    const avgCost = Number(holding.avgCostPrice);
    const currentPrice = Number(instrument.referencePrice);
    const invested = qty * avgCost;
    const currentValue = qty * currentPrice;
    const pnl = currentValue - invested;
    const pnlPct = invested === 0 ? 0 : (pnl / invested) * 100;

    return {
      id: holding.id,
      instrumentId: instrument.id,
      name: instrument.name,
      ticker: instrument.symbol,
      assetClass: instrument.assetClass as AssetClass,
      quantity: qty,
      avgCostPrice: avgCost,
      currentPrice,
      currentValue,
      unrealizedPnl: pnl,
      unrealizedPnlPct: Number(pnlPct.toFixed(2)),
      priceSource: instrument.priceSource,
      isIllustrative: holding.isIllustrative,
      lastUpdated: holding.updatedAt.toISOString(),
    };
  });

  return { portfolio, holdings };
}

export async function getCashBalance(
  portfolioId?: string,
  investorId?: string,
): Promise<CashBalance> {
  const portfolio = await resolvePortfolio(portfolioId, investorId);

  const [row] = await db
    .select()
    .from(cashBalances)
    .where(eq(cashBalances.portfolioId, portfolio.id))
    .limit(1);

  if (!row) {
    throw new AppError("Cash balance record not found", 404);
  }

  return {
    id: row.id,
    portfolioId: row.portfolioId,
    currency: row.currency,
    availableAmount: Number(row.availableAmount),
    reservedAmount: Number(row.reservedAmount),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getGoals(
  portfolioId?: string,
  investorId?: string,
): Promise<FinancialGoal[]> {
  const portfolio = await resolvePortfolio(portfolioId, investorId);

  const rows = await db
    .select()
    .from(financialGoals)
    .where(eq(financialGoals.portfolioId, portfolio.id));

  return rows.map((g) => {
    const target = Number(g.targetAmount);
    const current = Number(g.currentAmount);
    const progressPct = target <= 0 ? 0 : Number(((current / target) * 100).toFixed(1));
    return {
      id: g.id,
      portfolioId: g.portfolioId,
      name: g.name,
      targetAmount: target,
      currentAmount: current,
      targetDate: g.targetDate,
      progressPct,
      status: g.status as FinancialGoal["status"],
      icon: g.icon,
      isIllustrative: g.isIllustrative,
    };
  });
}

export async function createGoal(
  input: {
    portfolioId?: string;
    name: string;
    icon?: string;
    targetAmount: number;
    currentAmount?: number;
    targetDate: string;
  },
  investorId?: string,
): Promise<FinancialGoal> {
  const portfolio = await resolvePortfolio(input.portfolioId, investorId);

  return await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(financialGoals)
      .values({
        portfolioId: portfolio.id,
        name: input.name,
        icon: input.icon || "🎯",
        targetAmount: input.targetAmount.toFixed(2),
        currentAmount: (input.currentAmount ?? 0).toFixed(2),
        targetDate: input.targetDate,
        status: "active",
        isIllustrative: portfolio.isIllustrative,
      })
      .returning();

    await tx.insert(portfolioActivity).values({
      portfolioId: portfolio.id,
      investorId: portfolio.investorId,
      activityType: "GOAL_CREATED",
      title: "Financial Goal Created",
      description: `${created.name} — Target ₹${Number(created.targetAmount).toLocaleString("en-IN")}`,
      isIllustrative: portfolio.isIllustrative,
    });

    const target = Number(created.targetAmount);
    const current = Number(created.currentAmount);
    return {
      id: created.id,
      portfolioId: created.portfolioId,
      name: created.name,
      targetAmount: target,
      currentAmount: current,
      targetDate: created.targetDate,
      progressPct: target <= 0 ? 0 : Number(((current / target) * 100).toFixed(1)),
      status: created.status as FinancialGoal["status"],
      icon: created.icon,
      isIllustrative: created.isIllustrative,
    };
  });
}

export async function updateGoal(
  goalId: string,
  input: {
    name?: string;
    icon?: string;
    targetAmount?: number;
    currentAmount?: number;
    targetDate?: string;
    status?: FinancialGoal["status"];
  },
  investorId?: string,
): Promise<FinancialGoal> {
  return await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(financialGoals)
      .where(eq(financialGoals.id, goalId))
      .limit(1);

    if (!existing) {
      throw new AppError("Financial goal not found", 404);
    }

    const portfolio = await resolvePortfolio(existing.portfolioId, investorId);

    const [updated] = await tx
      .update(financialGoals)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.icon !== undefined ? { icon: input.icon } : {}),
        ...(input.targetAmount !== undefined
          ? { targetAmount: input.targetAmount.toFixed(2) }
          : {}),
        ...(input.currentAmount !== undefined
          ? { currentAmount: input.currentAmount.toFixed(2) }
          : {}),
        ...(input.targetDate !== undefined ? { targetDate: input.targetDate } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        updatedAt: new Date(),
      })
      .where(eq(financialGoals.id, goalId))
      .returning();

    await tx.insert(portfolioActivity).values({
      portfolioId: portfolio.id,
      investorId: portfolio.investorId,
      activityType: "GOAL_UPDATED",
      title: "Financial Goal Updated",
      description: `${updated.name} — ₹${Number(updated.currentAmount).toLocaleString("en-IN")} / ₹${Number(updated.targetAmount).toLocaleString("en-IN")}`,
      isIllustrative: portfolio.isIllustrative,
    });

    const target = Number(updated.targetAmount);
    const current = Number(updated.currentAmount);
    return {
      id: updated.id,
      portfolioId: updated.portfolioId,
      name: updated.name,
      targetAmount: target,
      currentAmount: current,
      targetDate: updated.targetDate,
      progressPct: target <= 0 ? 0 : Number(((current / target) * 100).toFixed(1)),
      status: updated.status as FinancialGoal["status"],
      icon: updated.icon,
      isIllustrative: updated.isIllustrative,
    };
  });
}

export async function getPortfolioSummary(
  portfolioId?: string,
  investorId?: string,
): Promise<PortfolioSummary> {
  const { portfolio, holdings } = await getPortfolioHoldings(portfolioId, investorId);
  const cash = await getCashBalance(portfolio.id, investorId);
  const goals = await getGoals(portfolio.id, investorId);

  const holdingsValue = holdings.reduce((sum, h) => sum + h.currentValue, 0);
  const totalInvested = holdings.reduce((sum, h) => sum + h.quantity * h.avgCostPrice, 0);
  const totalPnl = holdingsValue - totalInvested;
  const totalPnlPct = totalInvested === 0 ? 0 : Number(((totalPnl / totalInvested) * 100).toFixed(2));
  const totalValue = holdingsValue + cash.availableAmount;

  // Group allocation by assetClass (holdings only, or include cash if > 0)
  const grouped = new Map<AssetClass, number>();
  for (const h of holdings) {
    grouped.set(h.assetClass, (grouped.get(h.assetClass) ?? 0) + h.currentValue);
  }
  if (cash.availableAmount > 0) {
    grouped.set("cash", (grouped.get("cash") ?? 0) + cash.availableAmount);
  }

  const allocation: AllocationSlice[] = Array.from(grouped.entries()).map(
    ([assetClass, value]) => {
      const meta = ASSET_CLASS_META[assetClass] || { label: assetClass, color: "#94a3b8" };
      return {
        assetClass,
        label: meta.label,
        value,
        percentage: totalValue === 0 ? 0 : Number(((value / totalValue) * 100).toFixed(2)),
        color: meta.color,
      };
    },
  );

  return {
    portfolioId: portfolio.id,
    portfolioName: portfolio.name,
    currency: portfolio.currency,
    status: portfolio.status as PortfolioStatus,
    isIllustrative: portfolio.isIllustrative,
    totalValue,
    holdingsValue,
    cashAvailable: cash.availableAmount,
    totalInvested,
    totalPnl,
    totalPnlPct,
    holdings,
    allocation,
    goals,
  };
}

export async function getOrders(
  portfolioId?: string,
  investorId?: string,
): Promise<PaperOrder[]> {
  const portfolio = await resolvePortfolio(portfolioId, investorId);

  const rows = await db
    .select({
      order: paperOrders,
      instrument: instruments,
    })
    .from(paperOrders)
    .innerJoin(instruments, eq(paperOrders.instrumentId, instruments.id))
    .where(eq(paperOrders.portfolioId, portfolio.id))
    .orderBy(desc(paperOrders.placedAt));

  return rows.map(({ order, instrument }) => ({
    id: order.id,
    portfolioId: order.portfolioId,
    instrumentId: order.instrumentId,
    symbol: instrument.symbol,
    instrumentName: instrument.name,
    side: order.side as OrderSide,
    orderType: order.orderType as OrderType,
    quantity: Number(order.quantity),
    limitPrice: order.limitPrice ? Number(order.limitPrice) : null,
    status: order.status as OrderStatus,
    isIllustrative: order.isIllustrative,
    placedAt: order.placedAt.toISOString(),
  }));
}

export async function getTransactions(
  portfolioId?: string,
  investorId?: string,
): Promise<PaperTransaction[]> {
  const portfolio = await resolvePortfolio(portfolioId, investorId);

  const rows = await db
    .select({
      tx: paperTransactions,
      instrument: instruments,
    })
    .from(paperTransactions)
    .innerJoin(instruments, eq(paperTransactions.instrumentId, instruments.id))
    .where(eq(paperTransactions.portfolioId, portfolio.id))
    .orderBy(desc(paperTransactions.executedAt));

  return rows.map(({ tx, instrument }) => ({
    id: tx.id,
    orderId: tx.orderId,
    portfolioId: tx.portfolioId,
    instrumentId: tx.instrumentId,
    symbol: instrument.symbol,
    instrumentName: instrument.name,
    side: tx.side as OrderSide,
    quantity: Number(tx.quantity),
    fillPrice: Number(tx.fillPrice),
    grossAmount: Number(tx.grossAmount),
    fees: Number(tx.fees),
    netAmount: Number(tx.netAmount),
    currency: tx.currency,
    executedAt: tx.executedAt.toISOString(),
  }));
}

export async function getActivity(
  portfolioId?: string,
  investorId?: string,
): Promise<PortfolioActivity[]> {
  const portfolio = await resolvePortfolio(portfolioId, investorId);

  const rows = await db
    .select()
    .from(portfolioActivity)
    .where(eq(portfolioActivity.portfolioId, portfolio.id))
    .orderBy(desc(portfolioActivity.createdAt))
    .limit(50);

  return rows.map((a) => ({
    id: a.id,
    portfolioId: a.portfolioId,
    activityType: a.activityType,
    title: a.title,
    description: a.description,
    isIllustrative: a.isIllustrative,
    createdAt: a.createdAt.toISOString(),
  }));
}

export async function listInstruments() {
  const rows = await db.select().from(instruments).where(eq(instruments.isActive, true));
  return rows.map((i) => ({
    id: i.id,
    symbol: i.symbol,
    name: i.name,
    assetClass: i.assetClass,
    exchange: i.exchange,
    currency: i.currency,
    referencePrice: Number(i.referencePrice),
    priceSource: i.priceSource,
  }));
}

/**
 * Execute a paper order inside an atomic PostgreSQL transaction.
 * Updates cash balance, paper order, immutable transaction fill, holding, and activity log.
 * Rolls back completely on insufficient funds, insufficient holdings, or any DB error.
 */
export async function placePaperOrder(
  input: {
    portfolioId?: string;
    instrumentId: string;
    side: OrderSide;
    orderType?: OrderType;
    quantity: number;
    limitPrice?: number;
    idempotencyKey?: string;
  },
  investorId?: string,
): Promise<{ order: PaperOrder; transaction: PaperTransaction; deduplicated: boolean }> {
  const portfolio = await resolvePortfolio(input.portfolioId, investorId);

  return await db.transaction(async (tx) => {
    // Idempotency check: prevent duplicate execution on retries / double-clicks
    if (input.idempotencyKey) {
      const [existingOrder] = await tx
        .select()
        .from(paperOrders)
        .where(
          and(
            eq(paperOrders.portfolioId, portfolio.id),
            eq(paperOrders.idempotencyKey, input.idempotencyKey),
          ),
        )
        .limit(1);

      if (existingOrder) {
        const [existingInstrument] = await tx
          .select()
          .from(instruments)
          .where(eq(instruments.id, existingOrder.instrumentId))
          .limit(1);
        const [existingTx] = await tx
          .select()
          .from(paperTransactions)
          .where(eq(paperTransactions.orderId, existingOrder.id))
          .limit(1);

        if (existingInstrument && existingTx) {
          return {
            deduplicated: true,
            order: {
              id: existingOrder.id,
              portfolioId: existingOrder.portfolioId,
              instrumentId: existingOrder.instrumentId,
              symbol: existingInstrument.symbol,
              instrumentName: existingInstrument.name,
              side: existingOrder.side as OrderSide,
              orderType: existingOrder.orderType as OrderType,
              quantity: Number(existingOrder.quantity),
              limitPrice: existingOrder.limitPrice ? Number(existingOrder.limitPrice) : null,
              status: existingOrder.status as OrderStatus,
              isIllustrative: existingOrder.isIllustrative,
              placedAt: existingOrder.placedAt.toISOString(),
            },
            transaction: {
              id: existingTx.id,
              orderId: existingTx.orderId,
              portfolioId: existingTx.portfolioId,
              instrumentId: existingTx.instrumentId,
              symbol: existingInstrument.symbol,
              instrumentName: existingInstrument.name,
              side: existingTx.side as OrderSide,
              quantity: Number(existingTx.quantity),
              fillPrice: Number(existingTx.fillPrice),
              grossAmount: Number(existingTx.grossAmount),
              fees: Number(existingTx.fees),
              netAmount: Number(existingTx.netAmount),
              currency: existingTx.currency,
              executedAt: existingTx.executedAt.toISOString(),
            },
          };
        }
      }
    }

    const [instrument] = await tx
      .select()
      .from(instruments)
      .where(and(eq(instruments.id, input.instrumentId), eq(instruments.isActive, true)))
      .limit(1);

    if (!instrument) {
      throw new AppError("Instrument not found or inactive", 404);
    }

    const orderType: OrderType = input.orderType ?? "MARKET";
    const fillPrice =
      orderType === "LIMIT" && input.limitPrice !== undefined
        ? input.limitPrice
        : Number(instrument.referencePrice);

    const grossAmount = input.quantity * fillPrice;

    const [cashRow] = await tx
      .select()
      .from(cashBalances)
      .where(eq(cashBalances.portfolioId, portfolio.id))
      .limit(1);

    if (!cashRow) {
      throw new AppError("Cash balance record not found", 404);
    }

    const currentCash = Number(cashRow.availableAmount);

    const [existingHolding] = await tx
      .select()
      .from(portfolioHoldings)
      .where(
        and(
          eq(portfolioHoldings.portfolioId, portfolio.id),
          eq(portfolioHoldings.instrumentId, instrument.id),
        ),
      )
      .limit(1);

    const currentQty = existingHolding ? Number(existingHolding.quantity) : 0;
    const currentAvgCost = existingHolding ? Number(existingHolding.avgCostPrice) : 0;

    if (input.side === "BUY") {
      if (currentCash < grossAmount) {
        throw new AppError(
          `Insufficient paper cash balance (available: ₹${currentCash.toFixed(2)}, required: ₹${grossAmount.toFixed(2)})`,
          400,
        );
      }

      const newCash = (currentCash - grossAmount).toFixed(4);
      await tx
        .update(cashBalances)
        .set({ availableAmount: newCash, updatedAt: new Date() })
        .where(eq(cashBalances.id, cashRow.id));

      const newQty = currentQty + input.quantity;
      const newAvgCost =
        newQty === 0 ? 0 : (currentQty * currentAvgCost + grossAmount) / newQty;

      if (existingHolding) {
        await tx
          .update(portfolioHoldings)
          .set({
            quantity: newQty.toFixed(6),
            avgCostPrice: newAvgCost.toFixed(4),
            updatedAt: new Date(),
          })
          .where(eq(portfolioHoldings.id, existingHolding.id));
      } else {
        await tx.insert(portfolioHoldings).values({
          portfolioId: portfolio.id,
          instrumentId: instrument.id,
          quantity: newQty.toFixed(6),
          avgCostPrice: newAvgCost.toFixed(4),
          isIllustrative: portfolio.isIllustrative,
        });
      }
    } else {
      // SELL
      if (currentQty < input.quantity) {
        throw new AppError(
          `Insufficient holding quantity for ${instrument.symbol} (available: ${currentQty}, requested: ${input.quantity})`,
          400,
        );
      }

      const newCash = (currentCash + grossAmount).toFixed(4);
      await tx
        .update(cashBalances)
        .set({ availableAmount: newCash, updatedAt: new Date() })
        .where(eq(cashBalances.id, cashRow.id));

      const newQty = currentQty - input.quantity;
      if (existingHolding) {
        await tx
          .update(portfolioHoldings)
          .set({
            quantity: newQty.toFixed(6),
            updatedAt: new Date(),
          })
          .where(eq(portfolioHoldings.id, existingHolding.id));
      }
    }

    const [order] = await tx
      .insert(paperOrders)
      .values({
        portfolioId: portfolio.id,
        instrumentId: instrument.id,
        side: input.side,
        orderType,
        quantity: input.quantity.toFixed(6),
        limitPrice: input.limitPrice !== undefined ? input.limitPrice.toFixed(4) : null,
        idempotencyKey: input.idempotencyKey ?? null,
        status: "FILLED",
        isIllustrative: portfolio.isIllustrative,
      })
      .returning();

    const [fill] = await tx
      .insert(paperTransactions)
      .values({
        orderId: order.id,
        portfolioId: portfolio.id,
        instrumentId: instrument.id,
        side: input.side,
        quantity: input.quantity.toFixed(6),
        fillPrice: fillPrice.toFixed(4),
        grossAmount: grossAmount.toFixed(4),
        fees: "0.0000",
        netAmount: grossAmount.toFixed(4),
        currency: portfolio.currency,
      })
      .returning();

    await tx.insert(portfolioActivity).values({
      portfolioId: portfolio.id,
      investorId: portfolio.investorId,
      activityType: "PAPER_ORDER_FILLED",
      title: `Paper ${input.side}: ${instrument.symbol}`,
      description: `${input.quantity} units @ ₹${fillPrice.toFixed(2)} (Total ₹${grossAmount.toFixed(2)})`,
      isIllustrative: portfolio.isIllustrative,
    });

    return {
      deduplicated: false,
      order: {
        id: order.id,
        portfolioId: order.portfolioId,
        instrumentId: order.instrumentId,
        symbol: instrument.symbol,
        instrumentName: instrument.name,
        side: order.side as OrderSide,
        orderType: order.orderType as OrderType,
        quantity: Number(order.quantity),
        limitPrice: order.limitPrice ? Number(order.limitPrice) : null,
        status: order.status as OrderStatus,
        isIllustrative: order.isIllustrative,
        placedAt: order.placedAt.toISOString(),
      },
      transaction: {
        id: fill.id,
        orderId: fill.orderId,
        portfolioId: fill.portfolioId,
        instrumentId: fill.instrumentId,
        symbol: instrument.symbol,
        instrumentName: instrument.name,
        side: fill.side as OrderSide,
        quantity: Number(fill.quantity),
        fillPrice: Number(fill.fillPrice),
        grossAmount: Number(fill.grossAmount),
        fees: Number(fill.fees),
        netAmount: Number(fill.netAmount),
        currency: fill.currency,
        executedAt: fill.executedAt.toISOString(),
      },
    };
  });
}

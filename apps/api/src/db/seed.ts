import { eq } from "drizzle-orm";
import { db, pool } from "./index.js";
import {
  investors,
  portfolios,
  cashBalances,
  instruments,
  portfolioHoldings,
  financialGoals,
  paperOrders,
  paperTransactions,
  portfolioActivity,
} from "./schema.js";

export const DEMO_INVESTOR_EMAIL = "nivas@finora.local";
export const DEMO_PORTFOLIO_NAME = "Illustrative Wealth Portfolio";

/**
 * Idempotent seed for local development.
 * Inserts illustrative demo data ONLY if the demo investor does not already exist.
 * Never deletes, truncates, or overwrites existing records.
 */
export async function seedIllustrativeData() {
  const existing = await db
    .select()
    .from(investors)
    .where(eq(investors.email, DEMO_INVESTOR_EMAIL))
    .limit(1);

  if (existing.length > 0) {
    return { seeded: false, investorId: existing[0].id };
  }

  return await db.transaction(async (tx) => {
    const [investor] = await tx
      .insert(investors)
      .values({
        email: DEMO_INVESTOR_EMAIL,
        fullName: "Nivas B",
        riskProfile: "moderate",
        isDemo: true,
      })
      .returning();

    const [portfolio] = await tx
      .insert(portfolios)
      .values({
        investorId: investor.id,
        name: DEMO_PORTFOLIO_NAME,
        currency: "INR",
        status: "paper_only",
        isIllustrative: true,
      })
      .returning();

    await tx.insert(cashBalances).values({
      portfolioId: portfolio.id,
      currency: "INR",
      availableAmount: "250000.0000",
      reservedAmount: "0.0000",
    });

    const seedInstruments = [
      {
        symbol: "NIFTY50",
        name: "Nifty 50 Index Fund",
        assetClass: "mutual_fund",
        exchange: "PAPER",
        currency: "INR",
        referencePrice: "512.0000",
        priceSource: "illustrative_seed",
      },
      {
        symbol: "HDFCBANK",
        name: "HDFC Bank",
        assetClass: "equity",
        exchange: "PAPER",
        currency: "INR",
        referencePrice: "1650.0000",
        priceSource: "illustrative_seed",
      },
      {
        symbol: "SGB2029",
        name: "Sovereign Gold Bond 2029",
        assetClass: "gold",
        exchange: "PAPER",
        currency: "INR",
        referencePrice: "6150.0000",
        priceSource: "illustrative_seed",
      },
      {
        symbol: "PPF",
        name: "PPF Account",
        assetClass: "ppf",
        exchange: "PAPER",
        currency: "INR",
        referencePrice: "942000.0000",
        priceSource: "illustrative_seed",
      },
      {
        symbol: "CORPBOND",
        name: "Corporate Bond Fund",
        assetClass: "bonds",
        exchange: "PAPER",
        currency: "INR",
        referencePrice: "100.0000",
        priceSource: "illustrative_seed",
      },
    ];

    const insertedInstruments = await tx
      .insert(instruments)
      .values(seedInstruments)
      .onConflictDoNothing({ target: instruments.symbol })
      .returning();

    const allInstruments =
      insertedInstruments.length === seedInstruments.length
        ? insertedInstruments
        : await tx.select().from(instruments);

    const bySymbol = new Map(allInstruments.map((i) => [i.symbol, i]));

    const initialPositions = [
      { symbol: "NIFTY50", qty: "1500.000000", avgCost: "450.0000" },
      { symbol: "HDFCBANK", qty: "200.000000", avgCost: "1480.0000" },
      { symbol: "SGB2029", qty: "50.000000", avgCost: "5200.0000" },
      { symbol: "PPF", qty: "1.000000", avgCost: "850000.0000" },
      { symbol: "CORPBOND", qty: "5000.000000", avgCost: "100.0000" },
    ];

    for (const pos of initialPositions) {
      const inst = bySymbol.get(pos.symbol);
      if (!inst) continue;

      await tx.insert(portfolioHoldings).values({
        portfolioId: portfolio.id,
        instrumentId: inst.id,
        quantity: pos.qty,
        avgCostPrice: pos.avgCost,
        isIllustrative: true,
      });

      const [order] = await tx
        .insert(paperOrders)
        .values({
          portfolioId: portfolio.id,
          instrumentId: inst.id,
          side: "BUY",
          orderType: "MARKET",
          quantity: pos.qty,
          status: "FILLED",
          isIllustrative: true,
        })
        .returning();

      const gross = (parseFloat(pos.qty) * parseFloat(pos.avgCost)).toFixed(4);
      await tx.insert(paperTransactions).values({
        orderId: order.id,
        portfolioId: portfolio.id,
        instrumentId: inst.id,
        side: "BUY",
        quantity: pos.qty,
        fillPrice: pos.avgCost,
        grossAmount: gross,
        fees: "0.0000",
        netAmount: gross,
        currency: "INR",
      });
    }

    await tx.insert(financialGoals).values([
      {
        portfolioId: portfolio.id,
        name: "Emergency Fund",
        icon: "🛡️",
        targetAmount: "600000.00",
        currentAmount: "480000.00",
        targetDate: "2027-06-01",
        status: "active",
        isIllustrative: true,
      },
      {
        portfolioId: portfolio.id,
        name: "Home Down Payment",
        icon: "🏠",
        targetAmount: "3000000.00",
        currentAmount: "1200000.00",
        targetDate: "2030-01-01",
        status: "active",
        isIllustrative: true,
      },
      {
        portfolioId: portfolio.id,
        name: "Retirement Corpus",
        icon: "🌅",
        targetAmount: "50000000.00",
        currentAmount: "2847500.00",
        targetDate: "2055-01-01",
        status: "active",
        isIllustrative: true,
      },
    ]);

    await tx.insert(portfolioActivity).values([
      {
        portfolioId: portfolio.id,
        investorId: investor.id,
        activityType: "PAPER_ORDER_FILLED",
        title: "Illustrative SIP Position",
        description: "Nifty 50 Index Fund — 1,500 units @ ₹450.00 (Illustrative)",
        isIllustrative: true,
      },
      {
        portfolioId: portfolio.id,
        investorId: investor.id,
        activityType: "GOAL_PROGRESS",
        title: "Goal Milestone",
        description: "Emergency Fund at 80% of ₹6,00,000 target (Illustrative)",
        isIllustrative: true,
      },
      {
        portfolioId: portfolio.id,
        investorId: investor.id,
        activityType: "CASH_DEPOSIT",
        title: "Paper Cash Allocation",
        description: "₹2,50,000.00 paper cash available for simulated orders",
        isIllustrative: true,
      },
    ]);

    return { seeded: true, investorId: investor.id, portfolioId: portfolio.id };
  });
}

// Allow running directly via `npm run db:seed`
const isMain = process.argv[1]?.endsWith("seed.ts") || process.argv[1]?.endsWith("seed.js");
if (isMain) {
  seedIllustrativeData()
    .then((res) => {
      console.log("Seed result:", res);
      return pool.end();
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    });
}

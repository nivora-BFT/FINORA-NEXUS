import { desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { agentMandates, agentProposals, portfolioActivity } from "../db/schema.js";
import { getInvestorProfile } from "./investorProfileService.js";
import {
  AppError,
  getPortfolioSummary,
  listInstruments,
  placePaperOrder,
  resolvePortfolio,
} from "./portfolioService.js";

export async function getOrCreateMandate(portfolioId?: string, investorId?: string) {
  const portfolio = await resolvePortfolio(portfolioId, investorId);

  let [mandate] = await db
    .select()
    .from(agentMandates)
    .where(eq(agentMandates.portfolioId, portfolio.id))
    .limit(1);

  if (!mandate) {
    [mandate] = await db
      .insert(agentMandates)
      .values({
        portfolioId: portfolio.id,
        isPaused: false,
        requireApproval: true,
        maxSingleTradeInr: "50000.00",
        minCashReserveInr: "50000.00",
        driftThresholdPct: "5.00",
      })
      .onConflictDoNothing({ target: agentMandates.portfolioId })
      .returning();

    if (!mandate) {
      [mandate] = await db
        .select()
        .from(agentMandates)
        .where(eq(agentMandates.portfolioId, portfolio.id))
        .limit(1);
    }
  }

  return {
    id: mandate.id,
    portfolioId: mandate.portfolioId,
    isPaused: mandate.isPaused,
    requireApproval: true as const, // Enforced: no autonomous execution without approval
    maxSingleTradeInr: Number(mandate.maxSingleTradeInr),
    minCashReserveInr: Number(mandate.minCashReserveInr),
    driftThresholdPct: Number(mandate.driftThresholdPct),
    updatedAt: mandate.updatedAt.toISOString(),
  };
}

export async function updateMandate(
  input: {
    portfolioId?: string;
    isPaused?: boolean;
    maxSingleTradeInr?: number;
    minCashReserveInr?: number;
    driftThresholdPct?: number;
  },
  investorId?: string,
) {
  const portfolio = await resolvePortfolio(input.portfolioId, investorId);
  await getOrCreateMandate(portfolio.id, investorId);

  const [updated] = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(agentMandates)
      .set({
        ...(input.isPaused !== undefined ? { isPaused: input.isPaused } : {}),
        ...(input.maxSingleTradeInr !== undefined
          ? { maxSingleTradeInr: input.maxSingleTradeInr.toFixed(2) }
          : {}),
        ...(input.minCashReserveInr !== undefined
          ? { minCashReserveInr: input.minCashReserveInr.toFixed(2) }
          : {}),
        ...(input.driftThresholdPct !== undefined
          ? { driftThresholdPct: input.driftThresholdPct.toFixed(2) }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(agentMandates.portfolioId, portfolio.id))
      .returning();

    await tx.insert(portfolioActivity).values({
      portfolioId: portfolio.id,
      investorId: portfolio.investorId,
      activityType: "AGENT_MANDATE_UPDATED",
      title: input.isPaused ? "Wealth Agent Paused" : "Wealth Agent Mandate Updated",
      description: `Paused=${row.isPaused}, MaxTrade=₹${row.maxSingleTradeInr}, MinCash=₹${row.minCashReserveInr}`,
      isIllustrative: portfolio.isIllustrative,
    });

    return [row];
  });

  return {
    id: updated.id,
    portfolioId: updated.portfolioId,
    isPaused: updated.isPaused,
    requireApproval: true as const,
    maxSingleTradeInr: Number(updated.maxSingleTradeInr),
    minCashReserveInr: Number(updated.minCashReserveInr),
    driftThresholdPct: Number(updated.driftThresholdPct),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

/**
 * OBSERVE -> ANALYZE -> PLAN -> VALIDATE -> PROPOSE
 * Deterministic policy-validated paper rebalance proposal. Never executes autonomously.
 */
export async function runWealthAgentProposal(portfolioId?: string, investorId?: string) {
  const portfolio = await resolvePortfolio(portfolioId, investorId);
  const mandate = await getOrCreateMandate(portfolio.id, investorId);
  const [summary, profile, allInstruments] = await Promise.all([
    getPortfolioSummary(portfolio.id, investorId),
    getInvestorProfile(portfolio.investorId),
    listInstruments(),
  ]);

  const excluded = new Set(profile.excludedAssetClasses);
  const deployableCash = Math.max(0, summary.cashAvailable - mandate.minCashReserveInr);

  const policyChecks: { rule: string; passed: boolean; detail: string }[] = [
    {
      rule: "Agent Active (Not Paused)",
      passed: !mandate.isPaused,
      detail: mandate.isPaused ? "Agent is currently paused by investor." : "Agent is active.",
    },
    {
      rule: "Human Approval Required",
      passed: true,
      detail: "Autonomous execution disabled; explicit investor approval required.",
    },
    {
      rule: "Minimum Cash Reserve",
      passed: summary.cashAvailable >= mandate.minCashReserveInr,
      detail: `Cash ₹${summary.cashAvailable.toFixed(0)} vs min reserve ₹${mandate.minCashReserveInr.toFixed(0)}.`,
    },
  ];

  const proposedOrders: {
    instrumentId: string;
    symbol: string;
    side: "BUY" | "SELL";
    quantity: number;
    estimatedValueInr: number;
    reason: string;
  }[] = [];

  if (!mandate.isPaused && deployableCash > 1000) {
    // Pick an eligible non-excluded instrument (prefer mutual_fund or bonds)
    const candidate =
      allInstruments.find(
        (i) => i.assetClass === "mutual_fund" && !excluded.has(i.assetClass),
      ) ?? allInstruments.find((i) => !excluded.has(i.assetClass));

    if (candidate && candidate.referencePrice > 0) {
      const budget = Math.min(deployableCash, mandate.maxSingleTradeInr);
      const qty = Math.floor(budget / candidate.referencePrice);
      if (qty >= 1) {
        const est = Number((qty * candidate.referencePrice).toFixed(2));
        proposedOrders.push({
          instrumentId: candidate.id,
          symbol: candidate.symbol,
          side: "BUY",
          quantity: qty,
          estimatedValueInr: est,
          reason: `Deploy excess paper cash above ₹${mandate.minCashReserveInr.toLocaleString("en-IN")} reserve into ${candidate.name} (Ref price ₹${candidate.referencePrice}).`,
        });
      }
    }
  }

  const allPassed = policyChecks.every((c) => c.passed);
  const status = !allPassed ? "BLOCKED" : "PROPOSED";
  const explanation =
    status === "BLOCKED"
      ? "Proposal blocked by deterministic mandate policy checks."
      : proposedOrders.length > 0
        ? `Observed ₹${summary.cashAvailable.toLocaleString("en-IN")} paper cash. Proposed ${proposedOrders.length} policy-compliant paper order(s) awaiting investor approval.`
        : "Portfolio cash is within reserve limits; no paper rebalance orders needed.";

  const [created] = await db.transaction(async (tx) => {
    const [prop] = await tx
      .insert(agentProposals)
      .values({
        portfolioId: portfolio.id,
        status,
        proposedOrders,
        policyChecks,
        explanation,
      })
      .returning();

    await tx.insert(portfolioActivity).values({
      portfolioId: portfolio.id,
      investorId: portfolio.investorId,
      activityType: "AGENT_PROPOSAL_CREATED",
      title: `Wealth Agent Proposal (${status})`,
      description: explanation,
      isIllustrative: portfolio.isIllustrative,
    });

    return [prop];
  });

  return {
    id: created.id,
    portfolioId: created.portfolioId,
    status: created.status,
    proposedOrders: created.proposedOrders,
    policyChecks: created.policyChecks,
    explanation: created.explanation,
    reconciliationSummary: created.reconciliationSummary,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function listAgentProposals(portfolioId?: string, investorId?: string) {
  const portfolio = await resolvePortfolio(portfolioId, investorId);
  const rows = await db
    .select()
    .from(agentProposals)
    .where(eq(agentProposals.portfolioId, portfolio.id))
    .orderBy(desc(agentProposals.createdAt))
    .limit(20);

  return rows.map((r) => ({
    id: r.id,
    portfolioId: r.portfolioId,
    status: r.status,
    proposedOrders: r.proposedOrders,
    policyChecks: r.policyChecks,
    explanation: r.explanation,
    reconciliationSummary: r.reconciliationSummary,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function approveAndExecuteProposal(proposalId: string, investorId?: string) {
  const [prop] = await db
    .select()
    .from(agentProposals)
    .where(eq(agentProposals.id, proposalId))
    .limit(1);

  if (!prop) throw new AppError("Agent proposal not found", 404);
  const portfolio = await resolvePortfolio(prop.portfolioId, investorId);
  const mandate = await getOrCreateMandate(portfolio.id, investorId);

  if (mandate.isPaused) {
    throw new AppError("Cannot execute proposal while Wealth Agent is paused", 400);
  }
  if (prop.status !== "PROPOSED") {
    throw new AppError(`Proposal cannot be executed from status "${prop.status}"`, 400);
  }

  const executedSymbols: string[] = [];
  for (let i = 0; i < prop.proposedOrders.length; i++) {
    const ord = prop.proposedOrders[i];
    await placePaperOrder(
      {
        portfolioId: portfolio.id,
        instrumentId: ord.instrumentId,
        side: ord.side,
        orderType: "MARKET",
        quantity: ord.quantity,
        idempotencyKey: `agent-prop-${prop.id}-${i}`,
      },
      investorId,
    );
    executedSymbols.push(`${ord.side} ${ord.quantity} ${ord.symbol}`);
  }

  const postSummary = await getPortfolioSummary(portfolio.id, investorId);
  const reconciliationSummary = `Reconciled: Executed ${executedSymbols.length} paper order(s) (${executedSymbols.join(", ") || "none"}). Post-trade Cash: ₹${postSummary.cashAvailable.toLocaleString("en-IN")}, Total Portfolio: ₹${postSummary.totalValue.toLocaleString("en-IN")}.`;

  const [updated] = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(agentProposals)
      .set({
        status: "EXECUTED",
        reconciliationSummary,
        updatedAt: new Date(),
      })
      .where(eq(agentProposals.id, prop.id))
      .returning();

    await tx.insert(portfolioActivity).values({
      portfolioId: portfolio.id,
      investorId: portfolio.investorId,
      activityType: "AGENT_PROPOSAL_EXECUTED",
      title: "Approved Paper Proposal Executed",
      description: reconciliationSummary,
      isIllustrative: portfolio.isIllustrative,
    });

    return [row];
  });

  return {
    id: updated.id,
    portfolioId: updated.portfolioId,
    status: updated.status,
    proposedOrders: updated.proposedOrders,
    policyChecks: updated.policyChecks,
    explanation: updated.explanation,
    reconciliationSummary: updated.reconciliationSummary,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function rejectProposal(proposalId: string, investorId?: string) {
  const [prop] = await db
    .select()
    .from(agentProposals)
    .where(eq(agentProposals.id, proposalId))
    .limit(1);

  if (!prop) throw new AppError("Agent proposal not found", 404);
  const portfolio = await resolvePortfolio(prop.portfolioId, investorId);

  const [updated] = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(agentProposals)
      .set({ status: "REJECTED", updatedAt: new Date() })
      .where(eq(agentProposals.id, prop.id))
      .returning();

    await tx.insert(portfolioActivity).values({
      portfolioId: portfolio.id,
      investorId: portfolio.investorId,
      activityType: "AGENT_PROPOSAL_REJECTED",
      title: "Agent Proposal Rejected",
      description: `Investor rejected proposal ${prop.id}.`,
      isIllustrative: portfolio.isIllustrative,
    });

    return [row];
  });

  return {
    id: updated.id,
    status: updated.status,
  };
}

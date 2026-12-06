import { and, desc, eq, inArray } from "drizzle-orm";
import type { AgentProposalMetadata, AgentProposalOrder } from "@finora/shared";
import { db } from "../db/index.js";
import {
  agentMandates,
  agentProposals,
  instruments,
  paperOrders,
  portfolioActivity,
} from "../db/schema.js";
import { getInvestorProfile } from "./investorProfileService.js";
import { evaluateInstrumentProvenance } from "../market-data/policyGuard.js";
import {
  AppError,
  getPortfolioSummary,
  listInstruments,
  placePaperOrder,
  resolvePortfolio,
} from "./portfolioService.js";

const PROPOSAL_TTL_MS = 24 * 60 * 60 * 1000;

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

function serializeProposal(r: typeof agentProposals.$inferSelect) {
  return {
    id: r.id,
    portfolioId: r.portfolioId,
    status: r.status,
    proposedOrders: r.proposedOrders,
    policyChecks: r.policyChecks,
    explanation: r.explanation,
    reconciliationSummary: r.reconciliationSummary,
    metadata: r.metadata ?? {},
    createdAt: r.createdAt.toISOString(),
  };
}

async function validateProposalOrders(params: {
  portfolioId: string;
  investorId: string;
  orders: AgentProposalOrder[];
  expiresAt?: string;
}) {
  const [mandate, summary, profile, openOrders] = await Promise.all([
    getOrCreateMandate(params.portfolioId),
    getPortfolioSummary(params.portfolioId),
    getInvestorProfile(params.investorId),
    db
      .select()
      .from(paperOrders)
      .where(
        and(eq(paperOrders.portfolioId, params.portfolioId), eq(paperOrders.status, "PENDING")),
      ),
  ]);

  const excluded = new Set(profile.excludedAssetClasses);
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

  const isExpired = Boolean(
    params.expiresAt && !Number.isNaN(Date.parse(params.expiresAt)) && Date.parse(params.expiresAt) < Date.now(),
  );
  if (isExpired) {
    policyChecks.push({
      rule: "Proposal Validity Window",
      passed: false,
      detail: `Proposal expired at ${params.expiresAt}.`,
    });
  }

  let totalBuyRequiredInr = 0;
  const provenances: string[] = [];

  if (params.orders.length > 0) {
    const instIds = Array.from(new Set(params.orders.map((o) => o.instrumentId)));
    const instRows = await db
      .select()
      .from(instruments)
      .where(inArray(instruments.id, instIds));
    const instMap = new Map(instRows.map((i) => [i.id, i]));

    for (const ord of params.orders) {
      const inst = instMap.get(ord.instrumentId);
      if (!inst || !inst.isActive) {
        policyChecks.push({
          rule: `Instrument Eligibility (${ord.symbol})`,
          passed: false,
          detail: "Instrument not found or inactive.",
        });
        continue;
      }

      if (excluded.has(inst.assetClass)) {
        policyChecks.push({
          rule: `Suitability / Excluded Asset (${ord.symbol})`,
          passed: false,
          detail: `Asset class "${inst.assetClass}" is excluded in investor profile.`,
        });
      }

      const prov = evaluateInstrumentProvenance(inst, [
        "display",
        "paper_trading_usage",
        "derived_calculations_analytics",
      ]);
      policyChecks.push({
        rule: `Provenance & Entitlement (${inst.symbol})`,
        passed: prov.permitted,
        detail: prov.reason,
      });
      provenances.push(`${inst.symbol}: ${prov.valuationStatus} (${inst.priceSource})`);

      const refPrice = Number(inst.referencePrice);
      if (!Number.isFinite(refPrice) || refPrice <= 0 || ord.quantity <= 0) {
        policyChecks.push({
          rule: `Valid Price & Quantity (${inst.symbol})`,
          passed: false,
          detail: "Reference price or order quantity is invalid or unavailable.",
        });
        continue;
      }

      const estValue = Number((ord.quantity * refPrice).toFixed(2));
      if (estValue > mandate.maxSingleTradeInr) {
        policyChecks.push({
          rule: `Max Single Trade Limit (${inst.symbol})`,
          passed: false,
          detail: `Order value ₹${estValue.toLocaleString("en-IN")} exceeds max trade ₹${mandate.maxSingleTradeInr.toLocaleString("en-IN")}.`,
        });
      } else {
        policyChecks.push({
          rule: `Max Single Trade Limit (${inst.symbol})`,
          passed: true,
          detail: `Order value ₹${estValue.toLocaleString("en-IN")} within ₹${mandate.maxSingleTradeInr.toLocaleString("en-IN")} limit.`,
        });
      }

      if (ord.side === "BUY") {
        totalBuyRequiredInr += estValue;
      } else {
        const held = summary.holdings.find((h) => h.instrumentId === inst.id)?.quantity ?? 0;
        if (ord.quantity > held) {
          policyChecks.push({
            rule: `Holdings Sufficiency (${inst.symbol})`,
            passed: false,
            detail: `Requested SELL ${ord.quantity} exceeds held ${held}.`,
          });
        }
      }
    }

    if (totalBuyRequiredInr > 0) {
      const postCash = summary.cashAvailable - totalBuyRequiredInr;
      const cashSufficient = postCash >= 0;
      const reservePreserved = postCash >= mandate.minCashReserveInr;
      policyChecks.push({
        rule: "Post-Trade Cash & Reserve",
        passed: cashSufficient && reservePreserved,
        detail: cashSufficient
          ? `Post-trade cash ₹${postCash.toLocaleString("en-IN")} vs reserve ₹${mandate.minCashReserveInr.toLocaleString("en-IN")}.`
          : `Insufficient paper cash (needs ₹${totalBuyRequiredInr.toLocaleString("en-IN")}, available ₹${summary.cashAvailable.toLocaleString("en-IN")}).`,
      });
    }
  }

  if (openOrders.length > 0) {
    policyChecks.push({
      rule: "Open Pending Orders",
      passed: true,
      detail: `${openOrders.length} open paper order(s) currently pending.`,
    });
  }

  const activeGoals = summary.goals.filter((g) => g.status === "active");
  const goalImpact =
    activeGoals.length > 0
      ? `Supports ${activeGoals.length} active goal(s) (primary: ${activeGoals[0].name}).`
      : "No active financial goals linked yet.";

  const postCashEst = Math.max(0, summary.cashAvailable - totalBuyRequiredInr);
  const postCashPct =
    summary.totalValue > 0 ? Number(((postCashEst / summary.totalValue) * 100).toFixed(1)) : 0;
  const riskImpact =
    totalBuyRequiredInr > 0
      ? `Deploys ₹${totalBuyRequiredInr.toLocaleString("en-IN")} from paper cash; post-trade cash weight ~${postCashPct}% (${profile.riskToleranceBand ?? "unassessed"} tolerance).`
      : "No portfolio exposure change.";

  return {
    allPassed: policyChecks.every((c) => c.passed),
    isExpired,
    policyChecks,
    cashRequiredInr: Number(totalBuyRequiredInr.toFixed(2)),
    riskImpact,
    goalImpact,
    provenanceSummary:
      provenances.length > 0 ? provenances.join("; ") : "No external market feed consumed.",
    assumptions: [
      "Simulated paper execution only; no real-money brokerage or exchange routing.",
      "Prices reflect authorized reference or local personal feeds only.",
      `Mandate limits enforced: Max Trade ₹${mandate.maxSingleTradeInr.toLocaleString("en-IN")}, Min Reserve ₹${mandate.minCashReserveInr.toLocaleString("en-IN")}.`,
    ],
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

  const proposedOrders: AgentProposalOrder[] = [];

  if (!mandate.isPaused && deployableCash > 1000) {
    const authorizedInstruments = allInstruments.filter((i) => {
      if (excluded.has(i.assetClass)) return false;
      if (i.referencePrice === null || i.referencePrice <= 0) return false;
      const prov = evaluateInstrumentProvenance(i, [
        "display",
        "paper_trading_usage",
        "derived_calculations_analytics",
      ]);
      return prov.permitted;
    });
    const candidate =
      authorizedInstruments.find((i) => i.assetClass === "mutual_fund") ??
      authorizedInstruments[0];

    if (candidate && candidate.referencePrice !== null && candidate.referencePrice > 0) {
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

  const expiresAt = new Date(Date.now() + PROPOSAL_TTL_MS).toISOString();
  const validation = await validateProposalOrders({
    portfolioId: portfolio.id,
    investorId: portfolio.investorId,
    orders: proposedOrders,
    expiresAt,
  });

  const status = !validation.allPassed ? "BLOCKED" : "PENDING_APPROVAL";
  const nowIso = new Date().toISOString();
  const explanation =
    status === "BLOCKED"
      ? "Proposal blocked by deterministic mandate or entitlement policy checks."
      : proposedOrders.length > 0
        ? `Observed ₹${summary.cashAvailable.toLocaleString("en-IN")} paper cash. Proposed ${proposedOrders.length} policy-compliant paper order(s) awaiting investor approval.`
        : "Portfolio cash is within reserve limits; no paper rebalance orders needed.";

  const metadata: AgentProposalMetadata = {
    expiresAt,
    approvedAt: null,
    executedAt: null,
    rejectionReason: null,
    cancellationReason: null,
    cashRequiredInr: validation.cashRequiredInr,
    riskImpact: validation.riskImpact,
    goalImpact: validation.goalImpact,
    provenanceSummary: validation.provenanceSummary,
    assumptions: validation.assumptions,
    lifecycleHistory: [
      { status: "DRAFT", at: nowIso, note: "Observed portfolio & cash state" },
      { status: "VALIDATING", at: nowIso, note: "Evaluated mandate, suitability & provenance" },
      { status, at: nowIso, note: explanation },
    ],
  };

  const [created] = await db.transaction(async (tx) => {
    const [prop] = await tx
      .insert(agentProposals)
      .values({
        portfolioId: portfolio.id,
        status,
        proposedOrders,
        policyChecks: validation.policyChecks,
        explanation,
        metadata,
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

  return serializeProposal(created);
}

export async function listAgentProposals(portfolioId?: string, investorId?: string) {
  const portfolio = await resolvePortfolio(portfolioId, investorId);
  const rows = await db
    .select()
    .from(agentProposals)
    .where(eq(agentProposals.portfolioId, portfolio.id))
    .orderBy(desc(agentProposals.createdAt))
    .limit(25);

  return rows.map(serializeProposal);
}

/**
 * Edit permitted proposal quantities before execution.
 * Resets any prior APPROVED state back to PENDING_APPROVAL and re-validates.
 */
export async function editProposal(
  proposalId: string,
  edits: { orders: { instrumentId: string; quantity: number }[] },
  investorId?: string,
) {
  const [prop] = await db
    .select()
    .from(agentProposals)
    .where(eq(agentProposals.id, proposalId))
    .limit(1);

  if (!prop) throw new AppError("Agent proposal not found", 404);
  const portfolio = await resolvePortfolio(prop.portfolioId, investorId);

  if (!["PENDING_APPROVAL", "APPROVED"].includes(prop.status)) {
    throw new AppError(`Proposal cannot be edited from status "${prop.status}"`, 400);
  }

  const qtyMap = new Map(edits.orders.map((o) => [o.instrumentId, o.quantity]));
  const updatedOrders: AgentProposalOrder[] = prop.proposedOrders.map((ord) => {
    const nextQty = qtyMap.get(ord.instrumentId) ?? ord.quantity;
    const unitPrice = ord.quantity > 0 ? ord.estimatedValueInr / ord.quantity : ord.estimatedValueInr;
    return {
      ...ord,
      quantity: nextQty,
      estimatedValueInr: Number((nextQty * unitPrice).toFixed(2)),
    };
  });

  const validation = await validateProposalOrders({
    portfolioId: portfolio.id,
    investorId: portfolio.investorId,
    orders: updatedOrders,
    expiresAt: prop.metadata?.expiresAt,
  });

  const nextStatus = validation.allPassed ? "PENDING_APPROVAL" : "BLOCKED";
  const nowIso = new Date().toISOString();
  const nextMeta: AgentProposalMetadata = {
    ...(prop.metadata ?? {}),
    approvedAt: null,
    cashRequiredInr: validation.cashRequiredInr,
    riskImpact: validation.riskImpact,
    goalImpact: validation.goalImpact,
    provenanceSummary: validation.provenanceSummary,
    assumptions: validation.assumptions,
    lifecycleHistory: [
      ...(prop.metadata?.lifecycleHistory ?? []),
      {
        status: nextStatus,
        at: nowIso,
        note: "Proposal edited by investor; prior approval cleared and validations re-run.",
      },
    ],
  };

  const [updated] = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(agentProposals)
      .set({
        status: nextStatus,
        proposedOrders: updatedOrders,
        policyChecks: validation.policyChecks,
        metadata: nextMeta,
        updatedAt: new Date(),
      })
      .where(eq(agentProposals.id, prop.id))
      .returning();

    await tx.insert(portfolioActivity).values({
      portfolioId: portfolio.id,
      investorId: portfolio.investorId,
      activityType: "AGENT_PROPOSAL_EDITED",
      title: "Agent Proposal Edited",
      description: `Investor updated proposal ${prop.id}; status reset to ${nextStatus}.`,
      isIllustrative: portfolio.isIllustrative,
    });

    return [row];
  });

  return serializeProposal(updated);
}

/**
 * Human approval step (separate from execution).
 */
export async function approveProposal(proposalId: string, investorId?: string) {
  const [prop] = await db
    .select()
    .from(agentProposals)
    .where(eq(agentProposals.id, proposalId))
    .limit(1);

  if (!prop) throw new AppError("Agent proposal not found", 404);
  const portfolio = await resolvePortfolio(prop.portfolioId, investorId);

  if (prop.status === "APPROVED") {
    return serializeProposal(prop);
  }
  if (!["PENDING_APPROVAL"].includes(prop.status)) {
    throw new AppError(`Proposal cannot be approved from status "${prop.status}"`, 400);
  }

  const validation = await validateProposalOrders({
    portfolioId: portfolio.id,
    investorId: portfolio.investorId,
    orders: prop.proposedOrders,
    expiresAt: prop.metadata?.expiresAt,
  });

  if (validation.isExpired) {
    await db
      .update(agentProposals)
      .set({ status: "EXPIRED", policyChecks: validation.policyChecks, updatedAt: new Date() })
      .where(eq(agentProposals.id, prop.id));
    throw new AppError("Proposal has expired and cannot be approved", 400);
  }

  if (!validation.allPassed) {
    const failed = validation.policyChecks
      .filter((c) => !c.passed)
      .map((c) => `${c.rule}: ${c.detail}`)
      .join(" | ");
    throw new AppError(`Proposal failed validation checks: ${failed}`, 400);
  }

  const nowIso = new Date().toISOString();
  const nextMeta: AgentProposalMetadata = {
    ...(prop.metadata ?? {}),
    approvedAt: nowIso,
    cashRequiredInr: validation.cashRequiredInr,
    riskImpact: validation.riskImpact,
    goalImpact: validation.goalImpact,
    provenanceSummary: validation.provenanceSummary,
    lifecycleHistory: [
      ...(prop.metadata?.lifecycleHistory ?? []),
      { status: "APPROVED", at: nowIso, note: "Approved by investor; awaiting paper execution." },
    ],
  };

  const [updated] = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(agentProposals)
      .set({
        status: "APPROVED",
        policyChecks: validation.policyChecks,
        metadata: nextMeta,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(agentProposals.id, prop.id),
          eq(agentProposals.status, "PENDING_APPROVAL"),
        ),
      )
      .returning();

    if (!row) {
      throw new AppError("Proposal status changed concurrently before approval", 409);
    }

    await tx.insert(portfolioActivity).values({
      portfolioId: portfolio.id,
      investorId: portfolio.investorId,
      activityType: "AGENT_PROPOSAL_APPROVED",
      title: "Agent Proposal Approved",
      description: `Investor approved proposal ${prop.id} for paper execution.`,
      isIllustrative: portfolio.isIllustrative,
    });

    return [row];
  });

  return serializeProposal(updated);
}

/**
 * Atomic paper execution of an already-APPROVED proposal.
 */
export async function executeApprovedProposal(proposalId: string, investorId?: string) {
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
  if (prop.status !== "APPROVED") {
    throw new AppError(`Proposal cannot be executed from status "${prop.status}"`, 400);
  }

  const validation = await validateProposalOrders({
    portfolioId: portfolio.id,
    investorId: portfolio.investorId,
    orders: prop.proposedOrders,
    expiresAt: prop.metadata?.expiresAt,
  });

  if (validation.isExpired) {
    await db
      .update(agentProposals)
      .set({ status: "EXPIRED", policyChecks: validation.policyChecks, updatedAt: new Date() })
      .where(eq(agentProposals.id, prop.id));
    throw new AppError("Proposal has expired and cannot be executed", 400);
  }

  if (!validation.allPassed) {
    const failed = validation.policyChecks
      .filter((c) => !c.passed)
      .map((c) => `${c.rule}: ${c.detail}`)
      .join(" | ");
    throw new AppError(`Execution blocked by policy validation: ${failed}`, 400);
  }

  // Acquire atomic execution lock so concurrent execution calls cannot double-fill
  const [locked] = await db
    .update(agentProposals)
    .set({ status: "EXECUTING", updatedAt: new Date() })
    .where(and(eq(agentProposals.id, prop.id), eq(agentProposals.status, "APPROVED")))
    .returning();

  if (!locked) {
    throw new AppError("Concurrent execution in progress or proposal already executed", 409);
  }

  try {
    const executedSymbols: string[] = [];
    await db.transaction(async (tx) => {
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
          tx,
        );
        executedSymbols.push(`${ord.side} ${ord.quantity} ${ord.symbol}`);
      }
    });

    const postSummary = await getPortfolioSummary(portfolio.id, investorId);
    const reconciliationSummary = `Reconciled: Executed ${executedSymbols.length} paper order(s) (${executedSymbols.join(", ") || "none"}). Post-trade Cash: ₹${postSummary.cashAvailable.toLocaleString("en-IN")}, Total Portfolio: ₹${postSummary.totalValue.toLocaleString("en-IN")}.`;
    const nowIso = new Date().toISOString();

    const nextMeta: AgentProposalMetadata = {
      ...(locked.metadata ?? {}),
      executedAt: nowIso,
      lifecycleHistory: [
        ...(locked.metadata?.lifecycleHistory ?? []),
        { status: "EXECUTING", at: nowIso },
        { status: "EXECUTED", at: nowIso, note: reconciliationSummary },
      ],
    };

    const [updated] = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(agentProposals)
        .set({
          status: "EXECUTED",
          reconciliationSummary,
          metadata: nextMeta,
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

    return serializeProposal(updated);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Paper execution failed";
    const nowIso = new Date().toISOString();
    await db
      .update(agentProposals)
      .set({
        status: "FAILED",
        reconciliationSummary: `Execution failed: ${errMsg}`,
        metadata: {
          ...(locked.metadata ?? {}),
          lifecycleHistory: [
            ...(locked.metadata?.lifecycleHistory ?? []),
            { status: "FAILED", at: nowIso, note: errMsg },
          ],
        },
        updatedAt: new Date(),
      })
      .where(eq(agentProposals.id, prop.id));
    throw err;
  }
}

export async function approveAndExecuteProposal(proposalId: string, investorId?: string) {
  const [prop] = await db
    .select()
    .from(agentProposals)
    .where(eq(agentProposals.id, proposalId))
    .limit(1);

  if (!prop) throw new AppError("Agent proposal not found", 404);
  if (prop.status === "PENDING_APPROVAL") {
    await approveProposal(proposalId, investorId);
  }
  return executeApprovedProposal(proposalId, investorId);
}

export async function rejectProposal(
  proposalId: string,
  investorId?: string,
  reason?: string,
) {
  const [prop] = await db
    .select()
    .from(agentProposals)
    .where(eq(agentProposals.id, proposalId))
    .limit(1);

  if (!prop) throw new AppError("Agent proposal not found", 404);
  const portfolio = await resolvePortfolio(prop.portfolioId, investorId);

  if (!["PENDING_APPROVAL", "APPROVED"].includes(prop.status)) {
    throw new AppError(`Proposal cannot be rejected from status "${prop.status}"`, 400);
  }

  const nowIso = new Date().toISOString();
  const nextMeta: AgentProposalMetadata = {
    ...(prop.metadata ?? {}),
    rejectionReason: reason?.trim() || "Rejected by investor",
    lifecycleHistory: [
      ...(prop.metadata?.lifecycleHistory ?? []),
      { status: "REJECTED", at: nowIso, note: reason?.trim() || "Rejected by investor" },
    ],
  };

  const [updated] = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(agentProposals)
      .set({ status: "REJECTED", metadata: nextMeta, updatedAt: new Date() })
      .where(eq(agentProposals.id, prop.id))
      .returning();

    await tx.insert(portfolioActivity).values({
      portfolioId: portfolio.id,
      investorId: portfolio.investorId,
      activityType: "AGENT_PROPOSAL_REJECTED",
      title: "Agent Proposal Rejected",
      description: `Investor rejected proposal ${prop.id}${reason ? `: ${reason}` : "."}`,
      isIllustrative: portfolio.isIllustrative,
    });

    return [row];
  });

  return serializeProposal(updated);
}

export async function cancelProposal(
  proposalId: string,
  investorId?: string,
  reason?: string,
) {
  const [prop] = await db
    .select()
    .from(agentProposals)
    .where(eq(agentProposals.id, proposalId))
    .limit(1);

  if (!prop) throw new AppError("Agent proposal not found", 404);
  const portfolio = await resolvePortfolio(prop.portfolioId, investorId);

  if (!["PENDING_APPROVAL", "APPROVED", "BLOCKED", "FAILED"].includes(prop.status)) {
    throw new AppError(`Proposal cannot be cancelled from status "${prop.status}"`, 400);
  }

  const nowIso = new Date().toISOString();
  const nextMeta: AgentProposalMetadata = {
    ...(prop.metadata ?? {}),
    cancellationReason: reason?.trim() || "Cancelled by investor",
    lifecycleHistory: [
      ...(prop.metadata?.lifecycleHistory ?? []),
      { status: "CANCELLED", at: nowIso, note: reason?.trim() || "Cancelled by investor" },
    ],
  };

  const [updated] = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(agentProposals)
      .set({ status: "CANCELLED", metadata: nextMeta, updatedAt: new Date() })
      .where(eq(agentProposals.id, prop.id))
      .returning();

    await tx.insert(portfolioActivity).values({
      portfolioId: portfolio.id,
      investorId: portfolio.investorId,
      activityType: "AGENT_PROPOSAL_CANCELLED",
      title: "Agent Proposal Cancelled",
      description: `Investor cancelled proposal ${prop.id}${reason ? `: ${reason}` : "."}`,
      isIllustrative: portfolio.isIllustrative,
    });

    return [row];
  });

  return serializeProposal(updated);
}

import { desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  allocationDrift,
  buildPortfolioArchitectModels,
  computeGoalPlan,
} from "@finora/quant";
import { db } from "../db/index.js";
import { portfolioActivity, strategyProposals } from "../db/schema.js";
import { getInvestorProfile } from "../services/investorProfileService.js";
import { getPortfolioSummary, resolvePortfolio } from "../services/portfolioService.js";

const headerSchema = z.object({
  "x-investor-id": z.string().uuid().optional(),
});

const querySchema = z.object({
  portfolioId: z.string().uuid().optional(),
});

const goalPlanSchema = z.object({
  currentAmountInr: z.number().min(0),
  targetAmountInr: z.number().positive(),
  monthlyContributionInr: z.number().min(0),
  years: z.number().int().min(1).max(60),
  annualInflationRate: z.number().min(0).max(0.25).default(0.06),
});

const createProposalSchema = z.object({
  portfolioId: z.string().uuid().optional(),
  modelType: z.enum(["strategic", "min_variance", "risk_parity"]),
  approve: z.boolean().default(false),
});

export async function strategyRoutes(app: FastifyInstance) {
  app.post("/api/strategy/goal-plan", async (req, reply) => {
    const body = goalPlanSchema.parse(req.body);
    const plan = computeGoalPlan(body);
    return reply.send({
      success: true,
      data: plan,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/strategy/architect", async (req, reply) => {
    const query = querySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const portfolio = await resolvePortfolio(query.portfolioId, headers["x-investor-id"]);
    const [profile, summary] = await Promise.all([
      getInvestorProfile(portfolio.investorId),
      getPortfolioSummary(portfolio.id, headers["x-investor-id"]).catch(() => null),
    ]);

    const models = buildPortfolioArchitectModels({
      excludedAssetClasses: profile.excludedAssetClasses,
    });

    const actualPctByClass = new Map(
      (summary?.allocation ?? []).map((a) => [a.assetClass, a.percentage]),
    );
    const primaryModel = models[0];
    const driftMap = primaryModel
      ? allocationDrift(
          primaryModel.weights.map((w) => ({
            assetClass: w.assetClass,
            targetPct: w.weightPct,
            actualPct: actualPctByClass.get(w.assetClass as never) ?? 0,
          })),
        )
      : new Map<string, number>();

    const saved = await db
      .select()
      .from(strategyProposals)
      .where(eq(strategyProposals.portfolioId, portfolio.id))
      .orderBy(desc(strategyProposals.createdAt))
      .limit(10);

    return reply.send({
      success: true,
      data: {
        excludedAssetClasses: profile.excludedAssetClasses,
        riskToleranceBand: profile.riskToleranceBand,
        availableCashInr: summary?.cashAvailable ?? 0,
        valuationStatus: summary?.valuationStatus ?? "COMPLETE",
        activeGoalsCount: (summary?.goals ?? []).filter((g) => g.status === "active").length,
        currentAllocation: summary?.allocation ?? [],
        driftFromPrimaryModel: Array.from(driftMap.entries()).map(([assetClass, driftPct]) => ({
          assetClass,
          driftPct,
        })),
        models,
        proposals: saved.map((p) => ({
          id: p.id,
          portfolioId: p.portfolioId,
          modelType: p.modelType,
          title: p.title,
          weights: p.weights,
          assumptions: p.assumptions,
          status: p.status,
          createdAt: p.createdAt.toISOString(),
        })),
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/strategy/proposals", async (req, reply) => {
    const body = createProposalSchema.parse(req.body);
    const headers = headerSchema.parse(req.headers);
    const portfolio = await resolvePortfolio(body.portfolioId, headers["x-investor-id"]);
    const profile = await getInvestorProfile(portfolio.investorId);

    const models = buildPortfolioArchitectModels({
      excludedAssetClasses: profile.excludedAssetClasses,
    });
    const chosen = models.find((m) => m.modelType === body.modelType);
    if (!chosen) {
      return reply.code(400).send({
        success: false,
        error: "Unknown strategy model type",
        timestamp: new Date().toISOString(),
      });
    }

    const created = await db.transaction(async (tx) => {
      const status = body.approve ? "APPROVED" : "PROPOSED";
      const [row] = await tx
        .insert(strategyProposals)
        .values({
          portfolioId: portfolio.id,
          modelType: chosen.modelType,
          title: chosen.title,
          weights: chosen.weights,
          assumptions: chosen.assumptions,
          status,
        })
        .returning();

      await tx.insert(portfolioActivity).values({
        portfolioId: portfolio.id,
        investorId: portfolio.investorId,
        activityType: body.approve ? "STRATEGY_APPROVED" : "STRATEGY_PROPOSED",
        title: `Strategy ${status}: ${chosen.title}`,
        description: chosen.weights.map((w) => `${w.assetClass} ${w.weightPct}%`).join(", "),
        isIllustrative: portfolio.isIllustrative,
      });

      return row;
    });

    return reply.code(201).send({
      success: true,
      data: {
        id: created.id,
        portfolioId: created.portfolioId,
        modelType: created.modelType,
        title: created.title,
        weights: created.weights,
        assumptions: created.assumptions,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
      },
      timestamp: new Date().toISOString(),
    });
  });
}

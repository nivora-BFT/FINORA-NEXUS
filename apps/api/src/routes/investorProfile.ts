import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  getInvestorProfile,
  getInvestorProfileAudits,
  upsertInvestorProfile,
} from "../services/investorProfileService.js";

const headerSchema = z.object({
  "x-investor-id": z.string().uuid().optional(),
});

const profilePatchSchema = z
  .object({
    fullName: z.string().trim().min(1).max(160).optional(),
    residencyCountry: z.string().trim().min(2).max(64).optional(),
    currency: z.string().trim().length(3).optional(),
    monthlyIncomeInr: z.number().min(0).nullable().optional(),
    monthlyExpensesInr: z.number().min(0).nullable().optional(),
    monthlySavingsInr: z.number().min(0).nullable().optional(),
    totalAssetsInr: z.number().min(0).nullable().optional(),
    totalLiabilitiesInr: z.number().min(0).nullable().optional(),
    dependantsCount: z.number().int().min(0).max(20).nullable().optional(),
    experienceLevel: z.enum(["beginner", "intermediate", "experienced"]).nullable().optional(),
    horizonYears: z.number().int().min(1).max(60).nullable().optional(),
    emergencyMonthsRequired: z.number().int().min(0).max(36).nullable().optional(),
    riskToleranceScore: z.number().int().min(0).max(100).nullable().optional(),
    excludedAssetClasses: z.array(z.string().trim().max(32)).optional(),
    preferredAssetClasses: z.array(z.string().trim().max(32)).optional(),
    notes: z.string().max(1000).nullable().optional(),
    consentDataProcessing: z.boolean().optional(),
    consentDisclaimerAck: z.boolean().optional(),
    onboardingStep: z.number().int().min(1).max(5).optional(),
    onboardingCompleted: z.boolean().optional(),
  })
  .refine((o) => Object.keys(o).length > 0, {
    message: "At least one profile field is required",
  });

export async function investorProfileRoutes(app: FastifyInstance) {
  app.get("/api/investor/profile", async (req, reply) => {
    const headers = headerSchema.parse(req.headers);
    const data = await getInvestorProfile(headers["x-investor-id"]);
    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.patch("/api/investor/profile", async (req, reply) => {
    const headers = headerSchema.parse(req.headers);
    const body = profilePatchSchema.parse(req.body);
    const data = await upsertInvestorProfile(body, headers["x-investor-id"]);
    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/investor/profile/audits", async (req, reply) => {
    const headers = headerSchema.parse(req.headers);
    const data = await getInvestorProfileAudits(headers["x-investor-id"]);
    return reply.send({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  });
}

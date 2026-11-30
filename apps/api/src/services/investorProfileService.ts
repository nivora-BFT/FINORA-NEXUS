import { desc, eq } from "drizzle-orm";
import type {
  InvestorProfileAuditItem,
  InvestorProfileDto,
} from "@finora/shared";
import { computeRiskCapacity } from "@finora/quant";
import { db } from "../db/index.js";
import {
  investorProfileAudits,
  investorProfiles,
  investors,
} from "../db/schema.js";
import { DEMO_INVESTOR_EMAIL } from "../db/seed.js";
import { AppError } from "./portfolioService.js";

async function resolveInvestor(investorId?: string) {
  if (investorId) {
    const [found] = await db
      .select()
      .from(investors)
      .where(eq(investors.id, investorId))
      .limit(1);
    if (!found) throw new AppError("Investor not found", 404);
    return found;
  }

  const [demo] = await db
    .select()
    .from(investors)
    .where(eq(investors.email, DEMO_INVESTOR_EMAIL))
    .limit(1);
  if (!demo) throw new AppError("Demo investor not found", 404);
  return demo;
}

function toDto(
  investor: typeof investors.$inferSelect,
  profile: typeof investorProfiles.$inferSelect | null,
): InvestorProfileDto {
  const monthlyIncomeInr = profile?.monthlyIncomeInr ? Number(profile.monthlyIncomeInr) : null;
  const monthlyExpensesInr = profile?.monthlyExpensesInr
    ? Number(profile.monthlyExpensesInr)
    : null;
  const monthlySavingsInr = profile?.monthlySavingsInr ? Number(profile.monthlySavingsInr) : null;
  const totalAssetsInr = profile?.totalAssetsInr ? Number(profile.totalAssetsInr) : null;
  const totalLiabilitiesInr = profile?.totalLiabilitiesInr
    ? Number(profile.totalLiabilitiesInr)
    : null;
  const dependantsCount = profile?.dependantsCount ? Number(profile.dependantsCount) : null;
  const horizonYears = profile?.horizonYears ? Number(profile.horizonYears) : null;
  const emergencyMonthsRequired = profile?.emergencyMonthsRequired
    ? Number(profile.emergencyMonthsRequired)
    : null;
  const riskToleranceScore = profile?.riskToleranceScore
    ? Number(profile.riskToleranceScore)
    : null;

  const riskToleranceBand =
    riskToleranceScore === null
      ? null
      : riskToleranceScore >= 70
        ? "aggressive"
        : riskToleranceScore >= 40
          ? "moderate"
          : "conservative";

  const capacity = computeRiskCapacity({
    monthlyIncomeInr,
    monthlyExpensesInr,
    totalAssetsInr,
    totalLiabilitiesInr,
    dependantsCount,
    horizonYears,
  });

  return {
    investorId: investor.id,
    email: investor.email,
    fullName: investor.fullName,
    residencyCountry: profile?.residencyCountry ?? "India",
    currency: profile?.currency ?? "INR",
    monthlyIncomeInr,
    monthlyExpensesInr,
    monthlySavingsInr,
    totalAssetsInr,
    totalLiabilitiesInr,
    dependantsCount,
    experienceLevel: (profile?.experienceLevel as InvestorProfileDto["experienceLevel"]) ?? null,
    horizonYears,
    emergencyMonthsRequired,
    riskToleranceScore,
    riskToleranceBand,
    riskCapacityScore: capacity.score,
    riskCapacityBand: capacity.band,
    riskCapacityFactors: capacity.factors,
    excludedAssetClasses: profile?.excludedAssetClasses ?? [],
    preferredAssetClasses: profile?.preferredAssetClasses ?? [],
    notes: profile?.notes ?? null,
    consentDataProcessing: profile?.consentDataProcessing ?? false,
    consentDisclaimerAck: profile?.consentDisclaimerAck ?? false,
    consentTimestamp: profile?.consentTimestamp
      ? profile.consentTimestamp.toISOString()
      : null,
    onboardingStep: profile ? Number(profile.onboardingStep) : 1,
    onboardingCompleted: profile?.onboardingCompleted ?? false,
    updatedAt: (profile?.updatedAt ?? investor.updatedAt).toISOString(),
  };
}

export async function getInvestorProfile(investorId?: string): Promise<InvestorProfileDto> {
  const investor = await resolveInvestor(investorId);
  const [profile] = await db
    .select()
    .from(investorProfiles)
    .where(eq(investorProfiles.investorId, investor.id))
    .limit(1);

  return toDto(investor, profile ?? null);
}

export async function upsertInvestorProfile(
  input: {
    fullName?: string;
    residencyCountry?: string;
    currency?: string;
    monthlyIncomeInr?: number | null;
    monthlyExpensesInr?: number | null;
    monthlySavingsInr?: number | null;
    totalAssetsInr?: number | null;
    totalLiabilitiesInr?: number | null;
    dependantsCount?: number | null;
    experienceLevel?: "beginner" | "intermediate" | "experienced" | null;
    horizonYears?: number | null;
    emergencyMonthsRequired?: number | null;
    riskToleranceScore?: number | null;
    excludedAssetClasses?: string[];
    preferredAssetClasses?: string[];
    notes?: string | null;
    consentDataProcessing?: boolean;
    consentDisclaimerAck?: boolean;
    onboardingStep?: number;
    onboardingCompleted?: boolean;
  },
  investorId?: string,
): Promise<InvestorProfileDto> {
  const investor = await resolveInvestor(investorId);

  return await db.transaction(async (tx) => {
    let updatedInvestor = investor;
    if (input.fullName !== undefined && input.fullName !== investor.fullName) {
      const [inv] = await tx
        .update(investors)
        .set({ fullName: input.fullName, updatedAt: new Date() })
        .where(eq(investors.id, investor.id))
        .returning();
      updatedInvestor = inv;
    }

    const [existing] = await tx
      .select()
      .from(investorProfiles)
      .where(eq(investorProfiles.investorId, investor.id))
      .limit(1);

    const consentNow =
      input.consentDataProcessing && input.consentDisclaimerAck
        ? existing?.consentTimestamp ?? new Date()
        : existing?.consentTimestamp ?? null;

    const values = {
      residencyCountry: input.residencyCountry ?? existing?.residencyCountry ?? "India",
      currency: input.currency ?? existing?.currency ?? "INR",
      monthlyIncomeInr:
        input.monthlyIncomeInr !== undefined
          ? input.monthlyIncomeInr === null
            ? null
            : input.monthlyIncomeInr.toFixed(2)
          : (existing?.monthlyIncomeInr ?? null),
      monthlyExpensesInr:
        input.monthlyExpensesInr !== undefined
          ? input.monthlyExpensesInr === null
            ? null
            : input.monthlyExpensesInr.toFixed(2)
          : (existing?.monthlyExpensesInr ?? null),
      monthlySavingsInr:
        input.monthlySavingsInr !== undefined
          ? input.monthlySavingsInr === null
            ? null
            : input.monthlySavingsInr.toFixed(2)
          : (existing?.monthlySavingsInr ?? null),
      totalAssetsInr:
        input.totalAssetsInr !== undefined
          ? input.totalAssetsInr === null
            ? null
            : input.totalAssetsInr.toFixed(2)
          : (existing?.totalAssetsInr ?? null),
      totalLiabilitiesInr:
        input.totalLiabilitiesInr !== undefined
          ? input.totalLiabilitiesInr === null
            ? null
            : input.totalLiabilitiesInr.toFixed(2)
          : (existing?.totalLiabilitiesInr ?? null),
      dependantsCount:
        input.dependantsCount !== undefined
          ? input.dependantsCount === null
            ? null
            : String(input.dependantsCount)
          : (existing?.dependantsCount ?? null),
      experienceLevel:
        input.experienceLevel !== undefined
          ? input.experienceLevel
          : (existing?.experienceLevel ?? null),
      horizonYears:
        input.horizonYears !== undefined
          ? input.horizonYears === null
            ? null
            : String(input.horizonYears)
          : (existing?.horizonYears ?? null),
      emergencyMonthsRequired:
        input.emergencyMonthsRequired !== undefined
          ? input.emergencyMonthsRequired === null
            ? null
            : String(input.emergencyMonthsRequired)
          : (existing?.emergencyMonthsRequired ?? null),
      riskToleranceScore:
        input.riskToleranceScore !== undefined
          ? input.riskToleranceScore === null
            ? null
            : String(input.riskToleranceScore)
          : (existing?.riskToleranceScore ?? null),
      excludedAssetClasses:
        input.excludedAssetClasses ?? existing?.excludedAssetClasses ?? [],
      preferredAssetClasses:
        input.preferredAssetClasses ?? existing?.preferredAssetClasses ?? [],
      notes: input.notes !== undefined ? input.notes : (existing?.notes ?? null),
      consentDataProcessing:
        input.consentDataProcessing ?? existing?.consentDataProcessing ?? false,
      consentDisclaimerAck:
        input.consentDisclaimerAck ?? existing?.consentDisclaimerAck ?? false,
      consentTimestamp: consentNow,
      onboardingStep:
        input.onboardingStep !== undefined
          ? String(input.onboardingStep)
          : (existing?.onboardingStep ?? "1"),
      onboardingCompleted:
        input.onboardingCompleted ?? existing?.onboardingCompleted ?? false,
      updatedAt: new Date(),
    };

    const [saved] = existing
      ? await tx
          .update(investorProfiles)
          .set(values)
          .where(eq(investorProfiles.id, existing.id))
          .returning()
      : await tx
          .insert(investorProfiles)
          .values({ investorId: investor.id, ...values })
          .returning();

    const changedFields = Object.keys(input);
    await tx.insert(investorProfileAudits).values({
      investorId: investor.id,
      changeSummary: existing
        ? `Updated profile (${changedFields.join(", ")})`
        : "Created investor profile",
      changedFields,
    });

    return toDto(updatedInvestor, saved);
  });
}

export async function getInvestorProfileAudits(
  investorId?: string,
): Promise<InvestorProfileAuditItem[]> {
  const investor = await resolveInvestor(investorId);
  const rows = await db
    .select()
    .from(investorProfileAudits)
    .where(eq(investorProfileAudits.investorId, investor.id))
    .orderBy(desc(investorProfileAudits.createdAt))
    .limit(30);

  return rows.map((r) => ({
    id: r.id,
    changeSummary: r.changeSummary,
    changedFields: r.changedFields,
    createdAt: r.createdAt.toISOString(),
  }));
}

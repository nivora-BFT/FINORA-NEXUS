CREATE TABLE "investor_profile_audits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"investor_id" uuid NOT NULL,
	"change_summary" text NOT NULL,
	"changed_fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "investor_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"investor_id" uuid NOT NULL,
	"residency_country" varchar(64) DEFAULT 'India' NOT NULL,
	"currency" varchar(3) DEFAULT 'INR' NOT NULL,
	"monthly_income_inr" numeric(18, 2),
	"monthly_expenses_inr" numeric(18, 2),
	"monthly_savings_inr" numeric(18, 2),
	"total_assets_inr" numeric(18, 2),
	"total_liabilities_inr" numeric(18, 2),
	"dependants_count" numeric(4, 0),
	"experience_level" varchar(24),
	"horizon_years" numeric(4, 0),
	"emergency_months_required" numeric(4, 0),
	"risk_tolerance_score" numeric(5, 0),
	"excluded_asset_classes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"preferred_asset_classes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" text,
	"consent_data_processing" boolean DEFAULT false NOT NULL,
	"consent_disclaimer_ack" boolean DEFAULT false NOT NULL,
	"consent_timestamp" timestamp with time zone,
	"onboarding_step" numeric(2, 0) DEFAULT '1' NOT NULL,
	"onboarding_completed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "investor_profile_audits" ADD CONSTRAINT "investor_profile_audits_investor_id_investors_id_fk" FOREIGN KEY ("investor_id") REFERENCES "public"."investors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "investor_profiles" ADD CONSTRAINT "investor_profiles_investor_id_investors_id_fk" FOREIGN KEY ("investor_id") REFERENCES "public"."investors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "profile_audits_investor_created_idx" ON "investor_profile_audits" USING btree ("investor_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "investor_profiles_investor_uidx" ON "investor_profiles" USING btree ("investor_id");
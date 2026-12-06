ALTER TABLE "agent_proposals" ADD COLUMN "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "financial_goals" ADD COLUMN "priority" varchar(16) DEFAULT 'medium' NOT NULL;--> statement-breakpoint
ALTER TABLE "financial_goals" ADD COLUMN "monthly_contribution" numeric(14, 2) DEFAULT '0.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "financial_goals" ADD COLUMN "notes" text;
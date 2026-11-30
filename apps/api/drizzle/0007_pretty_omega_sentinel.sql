CREATE TABLE "agent_mandates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portfolio_id" uuid NOT NULL,
	"is_paused" boolean DEFAULT false NOT NULL,
	"require_approval" boolean DEFAULT true NOT NULL,
	"max_single_trade_inr" numeric(18, 2) DEFAULT '50000.00' NOT NULL,
	"min_cash_reserve_inr" numeric(18, 2) DEFAULT '50000.00' NOT NULL,
	"drift_threshold_pct" numeric(5, 2) DEFAULT '5.00' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_proposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portfolio_id" uuid NOT NULL,
	"status" varchar(24) DEFAULT 'PROPOSED' NOT NULL,
	"proposed_orders" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"policy_checks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"explanation" text NOT NULL,
	"reconciliation_summary" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agent_mandates" ADD CONSTRAINT "agent_mandates_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_proposals" ADD CONSTRAINT "agent_proposals_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_mandates_portfolio_uidx" ON "agent_mandates" USING btree ("portfolio_id");--> statement-breakpoint
CREATE INDEX "agent_proposals_portfolio_created_idx" ON "agent_proposals" USING btree ("portfolio_id","created_at");
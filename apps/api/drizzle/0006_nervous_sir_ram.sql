CREATE TABLE "risk_limits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portfolio_id" uuid NOT NULL,
	"max_single_holding_pct" numeric(5, 2) DEFAULT '35.00' NOT NULL,
	"min_cash_pct" numeric(5, 2) DEFAULT '5.00' NOT NULL,
	"max_equity_pct" numeric(5, 2) DEFAULT '75.00' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "risk_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portfolio_id" uuid NOT NULL,
	"largest_holding_pct" numeric(6, 2) NOT NULL,
	"top3_pct" numeric(6, 2) NOT NULL,
	"cash_pct" numeric(6, 2) NOT NULL,
	"hhi_score" numeric(8, 2) NOT NULL,
	"breaches" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"stale_instrument_count" numeric(6, 0) DEFAULT '0' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "risk_limits" ADD CONSTRAINT "risk_limits_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_snapshots" ADD CONSTRAINT "risk_snapshots_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "risk_limits_portfolio_uidx" ON "risk_limits" USING btree ("portfolio_id");--> statement-breakpoint
CREATE INDEX "risk_snapshots_portfolio_created_idx" ON "risk_snapshots" USING btree ("portfolio_id","created_at");
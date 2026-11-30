CREATE TABLE "cash_balances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portfolio_id" uuid NOT NULL,
	"currency" varchar(3) DEFAULT 'INR' NOT NULL,
	"available_amount" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"reserved_amount" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "financial_goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portfolio_id" uuid NOT NULL,
	"name" varchar(140) NOT NULL,
	"icon" varchar(16) DEFAULT '🎯' NOT NULL,
	"target_amount" numeric(18, 2) NOT NULL,
	"current_amount" numeric(18, 2) DEFAULT '0.00' NOT NULL,
	"target_date" date NOT NULL,
	"status" varchar(24) DEFAULT 'active' NOT NULL,
	"is_illustrative" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "instruments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"symbol" varchar(40) NOT NULL,
	"name" varchar(180) NOT NULL,
	"asset_class" varchar(32) NOT NULL,
	"exchange" varchar(24) DEFAULT 'PAPER' NOT NULL,
	"currency" varchar(3) DEFAULT 'INR' NOT NULL,
	"reference_price" numeric(18, 4) NOT NULL,
	"price_source" varchar(40) DEFAULT 'illustrative_seed' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "investors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(255) NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"risk_profile" varchar(32) DEFAULT 'moderate' NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "paper_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portfolio_id" uuid NOT NULL,
	"instrument_id" uuid NOT NULL,
	"side" varchar(8) NOT NULL,
	"order_type" varchar(16) DEFAULT 'MARKET' NOT NULL,
	"quantity" numeric(18, 6) NOT NULL,
	"limit_price" numeric(18, 4),
	"status" varchar(24) DEFAULT 'PENDING' NOT NULL,
	"is_illustrative" boolean DEFAULT true NOT NULL,
	"placed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "paper_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid,
	"portfolio_id" uuid NOT NULL,
	"instrument_id" uuid NOT NULL,
	"side" varchar(8) NOT NULL,
	"quantity" numeric(18, 6) NOT NULL,
	"fill_price" numeric(18, 4) NOT NULL,
	"gross_amount" numeric(18, 4) NOT NULL,
	"fees" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"net_amount" numeric(18, 4) NOT NULL,
	"currency" varchar(3) DEFAULT 'INR' NOT NULL,
	"executed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portfolio_activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portfolio_id" uuid NOT NULL,
	"investor_id" uuid NOT NULL,
	"activity_type" varchar(40) NOT NULL,
	"title" varchar(160) NOT NULL,
	"description" text NOT NULL,
	"metadata" jsonb,
	"is_illustrative" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portfolio_holdings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portfolio_id" uuid NOT NULL,
	"instrument_id" uuid NOT NULL,
	"quantity" numeric(18, 6) DEFAULT '0.000000' NOT NULL,
	"avg_cost_price" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"is_illustrative" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portfolios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"investor_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"currency" varchar(3) DEFAULT 'INR' NOT NULL,
	"status" varchar(24) DEFAULT 'paper_only' NOT NULL,
	"is_illustrative" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cash_balances" ADD CONSTRAINT "cash_balances_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_goals" ADD CONSTRAINT "financial_goals_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "paper_orders" ADD CONSTRAINT "paper_orders_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "paper_orders" ADD CONSTRAINT "paper_orders_instrument_id_instruments_id_fk" FOREIGN KEY ("instrument_id") REFERENCES "public"."instruments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "paper_transactions" ADD CONSTRAINT "paper_transactions_order_id_paper_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."paper_orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "paper_transactions" ADD CONSTRAINT "paper_transactions_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "paper_transactions" ADD CONSTRAINT "paper_transactions_instrument_id_instruments_id_fk" FOREIGN KEY ("instrument_id") REFERENCES "public"."instruments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_activity" ADD CONSTRAINT "portfolio_activity_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_activity" ADD CONSTRAINT "portfolio_activity_investor_id_investors_id_fk" FOREIGN KEY ("investor_id") REFERENCES "public"."investors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_holdings" ADD CONSTRAINT "portfolio_holdings_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_holdings" ADD CONSTRAINT "portfolio_holdings_instrument_id_instruments_id_fk" FOREIGN KEY ("instrument_id") REFERENCES "public"."instruments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolios" ADD CONSTRAINT "portfolios_investor_id_investors_id_fk" FOREIGN KEY ("investor_id") REFERENCES "public"."investors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cash_balances_portfolio_currency_uidx" ON "cash_balances" USING btree ("portfolio_id","currency");--> statement-breakpoint
CREATE INDEX "goals_portfolio_idx" ON "financial_goals" USING btree ("portfolio_id");--> statement-breakpoint
CREATE UNIQUE INDEX "instruments_symbol_uidx" ON "instruments" USING btree ("symbol");--> statement-breakpoint
CREATE INDEX "instruments_asset_class_idx" ON "instruments" USING btree ("asset_class");--> statement-breakpoint
CREATE UNIQUE INDEX "investors_email_uidx" ON "investors" USING btree ("email");--> statement-breakpoint
CREATE INDEX "paper_orders_portfolio_placed_idx" ON "paper_orders" USING btree ("portfolio_id","placed_at");--> statement-breakpoint
CREATE INDEX "paper_tx_portfolio_executed_idx" ON "paper_transactions" USING btree ("portfolio_id","executed_at");--> statement-breakpoint
CREATE INDEX "paper_tx_order_idx" ON "paper_transactions" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "activity_portfolio_created_idx" ON "portfolio_activity" USING btree ("portfolio_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "holdings_portfolio_instrument_uidx" ON "portfolio_holdings" USING btree ("portfolio_id","instrument_id");--> statement-breakpoint
CREATE INDEX "holdings_portfolio_idx" ON "portfolio_holdings" USING btree ("portfolio_id");--> statement-breakpoint
CREATE INDEX "portfolios_investor_idx" ON "portfolios" USING btree ("investor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "portfolios_investor_name_uidx" ON "portfolios" USING btree ("investor_id","name");
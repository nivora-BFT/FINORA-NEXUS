CREATE TABLE "data_quality_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"provider_id" uuid NOT NULL,
	"severity" varchar(16) NOT NULL,
	"event_type" varchar(48) NOT NULL,
	"raw_identifier" varchar(120),
	"message" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ingestion_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_id" uuid NOT NULL,
	"status" varchar(24) NOT NULL,
	"total_rows" numeric(12, 0) DEFAULT '0' NOT NULL,
	"matched_count" numeric(12, 0) DEFAULT '0' NOT NULL,
	"inserted_count" numeric(12, 0) DEFAULT '0' NOT NULL,
	"duplicate_count" numeric(12, 0) DEFAULT '0' NOT NULL,
	"invalid_count" numeric(12, 0) DEFAULT '0' NOT NULL,
	"unmatched_count" numeric(12, 0) DEFAULT '0' NOT NULL,
	"error_message" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "instrument_price_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"instrument_id" uuid NOT NULL,
	"provider_id" uuid NOT NULL,
	"price_date" date NOT NULL,
	"price" numeric(18, 4) NOT NULL,
	"currency" varchar(3) DEFAULT 'INR' NOT NULL,
	"price_type" varchar(24) NOT NULL,
	"data_status" varchar(24) DEFAULT 'verified' NOT NULL,
	"source_reference" text NOT NULL,
	"source_timestamp" timestamp with time zone,
	"received_timestamp" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "market_data_providers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(32) NOT NULL,
	"name" varchar(140) NOT NULL,
	"base_url" text NOT NULL,
	"data_type" varchar(32) NOT NULL,
	"update_frequency" varchar(32) NOT NULL,
	"commercial_permitted" boolean DEFAULT false NOT NULL,
	"license_notes" text NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portfolio_valuation_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portfolio_id" uuid NOT NULL,
	"snapshot_date" date NOT NULL,
	"holdings_value" numeric(18, 4) NOT NULL,
	"cash_value" numeric(18, 4) NOT NULL,
	"total_value" numeric(18, 4) NOT NULL,
	"valuation_basis" varchar(32) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "instruments" ADD COLUMN "amfi_scheme_code" varchar(20);--> statement-breakpoint
ALTER TABLE "data_quality_events" ADD CONSTRAINT "data_quality_events_job_id_ingestion_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."ingestion_jobs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_quality_events" ADD CONSTRAINT "data_quality_events_provider_id_market_data_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."market_data_providers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingestion_jobs" ADD CONSTRAINT "ingestion_jobs_provider_id_market_data_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."market_data_providers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instrument_price_history" ADD CONSTRAINT "instrument_price_history_instrument_id_instruments_id_fk" FOREIGN KEY ("instrument_id") REFERENCES "public"."instruments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instrument_price_history" ADD CONSTRAINT "instrument_price_history_provider_id_market_data_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."market_data_providers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_valuation_snapshots" ADD CONSTRAINT "portfolio_valuation_snapshots_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dq_events_job_idx" ON "data_quality_events" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "ingestion_jobs_provider_started_idx" ON "ingestion_jobs" USING btree ("provider_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "price_history_inst_prov_date_type_uidx" ON "instrument_price_history" USING btree ("instrument_id","provider_id","price_date","price_type");--> statement-breakpoint
CREATE INDEX "price_history_inst_date_idx" ON "instrument_price_history" USING btree ("instrument_id","price_date");--> statement-breakpoint
CREATE UNIQUE INDEX "providers_code_uidx" ON "market_data_providers" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "snapshots_portfolio_date_uidx" ON "portfolio_valuation_snapshots" USING btree ("portfolio_id","snapshot_date");--> statement-breakpoint
CREATE INDEX "instruments_amfi_scheme_idx" ON "instruments" USING btree ("amfi_scheme_code");
CREATE TABLE "data_entitlement_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_id" uuid,
	"provider_code" varchar(32) NOT NULL,
	"instrument_scope" varchar(48) DEFAULT '*' NOT NULL,
	"usage_category" varchar(48) NOT NULL,
	"status" varchar(16) DEFAULT 'UNKNOWN' NOT NULL,
	"terms_reference" text NOT NULL,
	"restriction_reason" text NOT NULL,
	"reviewed_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "market_data_providers" ADD COLUMN "delay_classification" varchar(32) DEFAULT 'UNSPECIFIED' NOT NULL;--> statement-breakpoint
ALTER TABLE "market_data_providers" ADD COLUMN "attribution_text" text;--> statement-breakpoint
ALTER TABLE "market_data_providers" ADD COLUMN "last_health_status" varchar(24) DEFAULT 'UNKNOWN' NOT NULL;--> statement-breakpoint
ALTER TABLE "market_data_providers" ADD COLUMN "last_health_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "data_entitlement_records" ADD CONSTRAINT "data_entitlement_records_provider_id_market_data_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."market_data_providers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "entitlements_prov_scope_cat_uidx" ON "data_entitlement_records" USING btree ("provider_code","instrument_scope","usage_category");--> statement-breakpoint
CREATE INDEX "entitlements_provider_code_idx" ON "data_entitlement_records" USING btree ("provider_code");
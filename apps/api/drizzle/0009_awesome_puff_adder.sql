CREATE TABLE "instrument_candles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"instrument_id" uuid NOT NULL,
	"provider_code" varchar(32) NOT NULL,
	"interval" varchar(16) NOT NULL,
	"candle_time" timestamp with time zone NOT NULL,
	"open" numeric(18, 4) NOT NULL,
	"high" numeric(18, 4) NOT NULL,
	"low" numeric(18, 4) NOT NULL,
	"close" numeric(18, 4) NOT NULL,
	"volume" numeric(18, 0) DEFAULT '0' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "instrument_token_mappings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"instrument_id" uuid NOT NULL,
	"provider_code" varchar(32) NOT NULL,
	"provider_token" varchar(80) NOT NULL,
	"exchange_segment" varchar(24) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "instrument_candles" ADD CONSTRAINT "instrument_candles_instrument_id_instruments_id_fk" FOREIGN KEY ("instrument_id") REFERENCES "public"."instruments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instrument_token_mappings" ADD CONSTRAINT "instrument_token_mappings_instrument_id_instruments_id_fk" FOREIGN KEY ("instrument_id") REFERENCES "public"."instruments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "candles_inst_prov_int_time_uidx" ON "instrument_candles" USING btree ("instrument_id","provider_code","interval","candle_time");--> statement-breakpoint
CREATE UNIQUE INDEX "token_map_inst_prov_uidx" ON "instrument_token_mappings" USING btree ("instrument_id","provider_code");
ALTER TABLE "agent_proposals" ALTER COLUMN "status" SET DEFAULT 'PENDING_APPROVAL';--> statement-breakpoint
ALTER TABLE "portfolio_activity" ADD COLUMN "idempotency_key" varchar(128);--> statement-breakpoint
CREATE UNIQUE INDEX "activity_portfolio_idempotency_uidx" ON "portfolio_activity" USING btree ("portfolio_id","idempotency_key");
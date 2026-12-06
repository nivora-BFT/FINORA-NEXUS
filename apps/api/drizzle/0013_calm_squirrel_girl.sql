ALTER TABLE "investors" ADD COLUMN "firebase_uid" varchar(128);--> statement-breakpoint
CREATE UNIQUE INDEX "investors_firebase_uid_uidx" ON "investors" USING btree ("firebase_uid");
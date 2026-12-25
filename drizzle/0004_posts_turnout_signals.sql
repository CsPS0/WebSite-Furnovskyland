ALTER TABLE "elections" ADD COLUMN IF NOT EXISTS "eligible_count" integer;--> statement-breakpoint
ALTER TABLE "elections" ADD COLUMN IF NOT EXISTS "announced_reminder_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "elections" ADD COLUMN IF NOT EXISTS "announced_cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "elections" ADD COLUMN IF NOT EXISTS "announced_gazette_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ballots" ADD COLUMN IF NOT EXISTS "earlier_device_ids" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "ballots" ADD COLUMN IF NOT EXISTS "earlier_ip_hashes" text[] DEFAULT '{}' NOT NULL;

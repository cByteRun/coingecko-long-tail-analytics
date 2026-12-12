CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY NOT NULL,
	"as_of" timestamp with time zone NOT NULL,
	"payload" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "snapshots" (
	"id" serial PRIMARY KEY NOT NULL,
	"as_of" timestamp with time zone NOT NULL,
	"source" text NOT NULL,
	"payload" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "token_states" (
	"id" serial PRIMARY KEY NOT NULL,
	"snapshot_id" integer NOT NULL,
	"mint" text NOT NULL,
	"as_of" timestamp with time zone NOT NULL,
	"state" text NOT NULL,
	"score" integer NOT NULL,
	"trending_rank" integer,
	"signals" jsonb NOT NULL,
	"metrics" jsonb NOT NULL,
	"why" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tokens" (
	"mint" text PRIMARY KEY NOT NULL,
	"pool" text NOT NULL,
	"symbol" text NOT NULL,
	"name" text NOT NULL,
	"image" text,
	"dex" text NOT NULL,
	"launchpad" text NOT NULL,
	"sector" text DEFAULT 'Unclassified' NOT NULL,
	"info_at" timestamp with time zone,
	"info" jsonb,
	"pool_created_at" timestamp with time zone,
	"first_seen_at" timestamp with time zone NOT NULL,
	"sources" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transitions" (
	"id" serial PRIMARY KEY NOT NULL,
	"mint" text NOT NULL,
	"as_of" timestamp with time zone NOT NULL,
	"from_state" text NOT NULL,
	"to_state" text NOT NULL,
	"reason" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX "snapshots_as_of" ON "snapshots" USING btree ("as_of");--> statement-breakpoint
CREATE INDEX "token_states_snapshot" ON "token_states" USING btree ("snapshot_id");--> statement-breakpoint
CREATE INDEX "token_states_mint" ON "token_states" USING btree ("mint","as_of");--> statement-breakpoint
CREATE INDEX "transitions_as_of" ON "transitions" USING btree ("as_of");--> statement-breakpoint
CREATE INDEX "transitions_mint" ON "transitions" USING btree ("mint");
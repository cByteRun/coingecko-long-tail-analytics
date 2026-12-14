CREATE TABLE "event_evidence" (
	"id" serial PRIMARY KEY NOT NULL,
	"mint" text NOT NULL,
	"move_at" timestamp with time zone NOT NULL,
	"read_at" timestamp with time zone NOT NULL,
	"trades" jsonb NOT NULL,
	"pools" jsonb NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "event_evidence_move" ON "event_evidence" USING btree ("mint","move_at");
CREATE SEQUENCE "public"."data_version" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE INDEX "token_states_as_of" ON "token_states" USING btree ("as_of");--> statement-breakpoint
ANALYZE "token_states";

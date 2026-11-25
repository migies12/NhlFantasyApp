CREATE TABLE "player_waivers" (
	"id" serial PRIMARY KEY NOT NULL,
	"league_id" text NOT NULL,
	"player_id" integer NOT NULL,
	"dropped_by_team_id" text,
	"placed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"clears_at" timestamp with time zone NOT NULL,
	"processed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "waiver_claims" (
	"id" text PRIMARY KEY NOT NULL,
	"league_id" text NOT NULL,
	"team_id" text NOT NULL,
	"player_id" integer NOT NULL,
	"drop_player_id" integer,
	"status" text DEFAULT 'pending' NOT NULL,
	"note" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "fantasy_teams" ADD COLUMN "waiver_priority" integer;--> statement-breakpoint
ALTER TABLE "player_waivers" ADD CONSTRAINT "player_waivers_league_id_leagues_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."leagues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_waivers" ADD CONSTRAINT "player_waivers_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_waivers" ADD CONSTRAINT "player_waivers_dropped_by_team_id_fantasy_teams_id_fk" FOREIGN KEY ("dropped_by_team_id") REFERENCES "public"."fantasy_teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waiver_claims" ADD CONSTRAINT "waiver_claims_league_id_leagues_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."leagues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waiver_claims" ADD CONSTRAINT "waiver_claims_team_id_fantasy_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."fantasy_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waiver_claims" ADD CONSTRAINT "waiver_claims_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waiver_claims" ADD CONSTRAINT "waiver_claims_drop_player_id_players_id_fk" FOREIGN KEY ("drop_player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waiver_claims" ADD CONSTRAINT "waiver_claims_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "player_waivers_due_idx" ON "player_waivers" USING btree ("league_id","clears_at");--> statement-breakpoint
CREATE UNIQUE INDEX "player_waivers_open_uq" ON "player_waivers" USING btree ("league_id","player_id") WHERE "player_waivers"."processed_at" is null;--> statement-breakpoint
CREATE INDEX "waiver_claims_team_idx" ON "waiver_claims" USING btree ("team_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "waiver_claims_pending_uq" ON "waiver_claims" USING btree ("team_id","player_id") WHERE "waiver_claims"."status" = 'pending';
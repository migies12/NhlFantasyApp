CREATE TABLE "league_weeks" (
	"league_id" text NOT NULL,
	"week" integer NOT NULL,
	"start" date NOT NULL,
	"end" date NOT NULL,
	"kind" text NOT NULL,
	"finalized_at" timestamp with time zone,
	CONSTRAINT "league_weeks_league_id_week_pk" PRIMARY KEY("league_id","week")
);
--> statement-breakpoint
CREATE TABLE "matchups" (
	"id" text PRIMARY KEY NOT NULL,
	"league_id" text NOT NULL,
	"week" integer NOT NULL,
	"home_team_id" text NOT NULL,
	"away_team_id" text,
	"kind" text DEFAULT 'regular' NOT NULL,
	"bracket_slot" text,
	"home_points" real,
	"away_points" real,
	"winner_team_id" text,
	"is_tie" boolean DEFAULT false NOT NULL,
	"finalized_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "league_weeks" ADD CONSTRAINT "league_weeks_league_id_leagues_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."leagues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matchups" ADD CONSTRAINT "matchups_league_id_leagues_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."leagues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matchups" ADD CONSTRAINT "matchups_home_team_id_fantasy_teams_id_fk" FOREIGN KEY ("home_team_id") REFERENCES "public"."fantasy_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matchups" ADD CONSTRAINT "matchups_away_team_id_fantasy_teams_id_fk" FOREIGN KEY ("away_team_id") REFERENCES "public"."fantasy_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "matchups_league_week_idx" ON "matchups" USING btree ("league_id","week");
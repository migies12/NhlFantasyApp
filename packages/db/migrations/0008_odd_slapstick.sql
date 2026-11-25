CREATE TABLE "lineup_entries" (
	"league_id" text NOT NULL,
	"team_id" text NOT NULL,
	"day" date NOT NULL,
	"player_id" integer NOT NULL,
	"slot" text NOT NULL,
	CONSTRAINT "lineup_entries_team_id_day_player_id_pk" PRIMARY KEY("team_id","day","player_id")
);
--> statement-breakpoint
ALTER TABLE "lineup_entries" ADD CONSTRAINT "lineup_entries_league_id_leagues_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."leagues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineup_entries" ADD CONSTRAINT "lineup_entries_team_id_fantasy_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."fantasy_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineup_entries" ADD CONSTRAINT "lineup_entries_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lineup_entries_team_day_idx" ON "lineup_entries" USING btree ("team_id","day");
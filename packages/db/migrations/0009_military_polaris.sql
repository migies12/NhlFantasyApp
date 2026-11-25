CREATE TABLE "team_day_points" (
	"league_id" text NOT NULL,
	"team_id" text NOT NULL,
	"day" date NOT NULL,
	"points" real NOT NULL,
	"breakdown" jsonb NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_day_points_team_id_day_pk" PRIMARY KEY("team_id","day")
);
--> statement-breakpoint
ALTER TABLE "team_day_points" ADD CONSTRAINT "team_day_points_league_id_leagues_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."leagues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_day_points" ADD CONSTRAINT "team_day_points_team_id_fantasy_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."fantasy_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "team_day_points_league_day_idx" ON "team_day_points" USING btree ("league_id","day");
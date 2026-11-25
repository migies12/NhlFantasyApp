CREATE TABLE "events" (
	"game_id" bigint NOT NULL,
	"event_id" integer NOT NULL,
	"period" smallint NOT NULL,
	"t" integer NOT NULL,
	"type" text NOT NULL,
	"raw_type" text NOT NULL,
	"team_id" integer,
	"home_skaters" smallint,
	"away_skaters" smallint,
	"home_goalie" boolean,
	"away_goalie" boolean,
	"x" real,
	"y" real,
	"shot_distance" real,
	"shot_angle" real,
	"shot_type" text,
	"player_id" integer,
	"secondary_player_ids" integer[] DEFAULT '{}' NOT NULL,
	"goalie_id" integer,
	CONSTRAINT "events_game_id_event_id_pk" PRIMARY KEY("game_id","event_id")
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" bigint PRIMARY KEY NOT NULL,
	"season" integer NOT NULL,
	"game_type" smallint NOT NULL,
	"game_date" date NOT NULL,
	"start_time_utc" timestamp with time zone,
	"state" text NOT NULL,
	"home_team_id" integer NOT NULL,
	"away_team_id" integer NOT NULL,
	"home_score" smallint,
	"away_score" smallint,
	"processed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "ingest_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"job" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"ok" boolean,
	"detail" jsonb
);
--> statement-breakpoint
CREATE TABLE "player_game_onice" (
	"game_id" bigint NOT NULL,
	"player_id" integer NOT NULL,
	"team_id" integer NOT NULL,
	"strength" text NOT NULL,
	"toi_seconds" integer DEFAULT 0 NOT NULL,
	"cf" smallint DEFAULT 0 NOT NULL,
	"ca" smallint DEFAULT 0 NOT NULL,
	"ff" smallint DEFAULT 0 NOT NULL,
	"fa" smallint DEFAULT 0 NOT NULL,
	"sf" smallint DEFAULT 0 NOT NULL,
	"sa" smallint DEFAULT 0 NOT NULL,
	"gf" smallint DEFAULT 0 NOT NULL,
	"ga" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "player_game_onice_game_id_player_id_strength_pk" PRIMARY KEY("game_id","player_id","strength")
);
--> statement-breakpoint
CREATE TABLE "player_game_stats" (
	"game_id" bigint NOT NULL,
	"player_id" integer NOT NULL,
	"team_id" integer NOT NULL,
	"position" text NOT NULL,
	"goals" smallint DEFAULT 0 NOT NULL,
	"assists" smallint DEFAULT 0 NOT NULL,
	"points" smallint DEFAULT 0 NOT NULL,
	"plus_minus" smallint DEFAULT 0 NOT NULL,
	"pim" smallint DEFAULT 0 NOT NULL,
	"hits" smallint DEFAULT 0 NOT NULL,
	"ppg" smallint DEFAULT 0 NOT NULL,
	"sog" smallint DEFAULT 0 NOT NULL,
	"blocks" smallint DEFAULT 0 NOT NULL,
	"shifts" smallint DEFAULT 0 NOT NULL,
	"giveaways" smallint DEFAULT 0 NOT NULL,
	"takeaways" smallint DEFAULT 0 NOT NULL,
	"toi_seconds" integer DEFAULT 0 NOT NULL,
	"faceoff_pct" real,
	"shots_against" smallint,
	"saves" smallint,
	"goals_against" smallint,
	"decision" text,
	"started" boolean,
	CONSTRAINT "player_game_stats_game_id_player_id_pk" PRIMARY KEY("game_id","player_id")
);
--> statement-breakpoint
CREATE TABLE "players" (
	"id" integer PRIMARY KEY NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"position" text NOT NULL,
	"shoots_catches" text,
	"birth_date" date,
	"birth_country" text,
	"height_in" smallint,
	"weight_lb" smallint,
	"sweater_number" smallint,
	"current_team_id" integer,
	"headshot_url" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "raw_api_responses" (
	"id" serial PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"url" text NOT NULL,
	"game_id" bigint,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"body" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shifts" (
	"game_id" bigint NOT NULL,
	"player_id" integer NOT NULL,
	"team_id" integer NOT NULL,
	"start" integer NOT NULL,
	"end" integer NOT NULL,
	CONSTRAINT "shifts_game_id_player_id_start_pk" PRIMARY KEY("game_id","player_id","start")
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" integer PRIMARY KEY NOT NULL,
	"abbrev" text NOT NULL,
	"name" text NOT NULL,
	"conference" text,
	"division" text,
	"logo_url" text,
	CONSTRAINT "teams_abbrev_unique" UNIQUE("abbrev")
);
--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_home_team_id_teams_id_fk" FOREIGN KEY ("home_team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_away_team_id_teams_id_fk" FOREIGN KEY ("away_team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_game_onice" ADD CONSTRAINT "player_game_onice_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_game_stats" ADD CONSTRAINT "player_game_stats_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_game_stats" ADD CONSTRAINT "player_game_stats_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_game_stats" ADD CONSTRAINT "player_game_stats_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_current_team_id_teams_id_fk" FOREIGN KEY ("current_team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shifts" ADD CONSTRAINT "shifts_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_player_idx" ON "events" USING btree ("player_id","type");--> statement-breakpoint
CREATE INDEX "events_type_idx" ON "events" USING btree ("type");--> statement-breakpoint
CREATE INDEX "games_season_idx" ON "games" USING btree ("season","game_type");--> statement-breakpoint
CREATE INDEX "games_date_idx" ON "games" USING btree ("game_date");--> statement-breakpoint
CREATE INDEX "onice_player_idx" ON "player_game_onice" USING btree ("player_id");--> statement-breakpoint
CREATE INDEX "pgs_player_idx" ON "player_game_stats" USING btree ("player_id");--> statement-breakpoint
CREATE INDEX "players_team_idx" ON "players" USING btree ("current_team_id");--> statement-breakpoint
CREATE INDEX "raw_url_idx" ON "raw_api_responses" USING btree ("url");--> statement-breakpoint
CREATE INDEX "raw_game_idx" ON "raw_api_responses" USING btree ("game_id");
CREATE TABLE "game_clock" (
	"game_id" bigint PRIMARY KEY NOT NULL,
	"period" smallint,
	"period_type" text,
	"clock" text,
	"seconds_remaining" integer,
	"in_intermission" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "game_clock" ADD CONSTRAINT "game_clock_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;
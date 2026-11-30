CREATE TABLE "player_injuries" (
	"player_id" integer PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	"injury" text,
	"return_date" date,
	"note" text,
	"detail" text,
	"reported_at" timestamp with time zone,
	"source" text NOT NULL,
	"source_player_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "player_injuries" ADD CONSTRAINT "player_injuries_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;
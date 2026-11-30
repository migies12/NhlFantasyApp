CREATE TABLE "player_news" (
	"id" text PRIMARY KEY NOT NULL,
	"player_id" integer NOT NULL,
	"headline" text NOT NULL,
	"story" text,
	"published_at" timestamp with time zone NOT NULL,
	"source" text NOT NULL,
	"source_player_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "player_news_seen" (
	"user_id" text NOT NULL,
	"player_id" integer NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "player_news_seen_user_id_player_id_pk" PRIMARY KEY("user_id","player_id")
);
--> statement-breakpoint
ALTER TABLE "player_news" ADD CONSTRAINT "player_news_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_news_seen" ADD CONSTRAINT "player_news_seen_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_news_seen" ADD CONSTRAINT "player_news_seen_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "player_news_player_idx" ON "player_news" USING btree ("player_id","published_at");--> statement-breakpoint
CREATE INDEX "player_news_published_idx" ON "player_news" USING btree ("published_at");
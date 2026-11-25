import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  serial,
  smallint,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/**
 * Layered schema:
 *  1. raw_api_responses: every API payload we fetched, so stats can be recomputed without refetching
 *  2. reference + fact tables: teams, players, games, events, shifts, player_game_stats
 *  3. derived tables: player_game_onice (Corsi, TOI by strength). Recomputable from layer 2.
 * New features (leagues, drafts, trades) get their own tables and never change these.
 */

export const rawApiResponses = pgTable(
  "raw_api_responses",
  {
    id: serial("id").primaryKey(),
    source: text("source").notNull(), // "nhl-web", "nhl-stats", "moneypuck"
    url: text("url").notNull(),
    gameId: bigint("game_id", { mode: "number" }),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
    body: jsonb("body").notNull(),
  },
  (t) => [index("raw_url_idx").on(t.url), index("raw_game_idx").on(t.gameId)],
);

export const teams = pgTable("teams", {
  id: integer("id").primaryKey(),
  abbrev: text("abbrev").notNull().unique(),
  name: text("name").notNull(),
  conference: text("conference"),
  division: text("division"),
  logoUrl: text("logo_url"),
});

export const players = pgTable(
  "players",
  {
    id: integer("id").primaryKey(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    position: text("position").notNull(), // C, L, R, D, G
    shootsCatches: text("shoots_catches"),
    birthDate: date("birth_date"),
    birthCountry: text("birth_country"),
    heightIn: smallint("height_in"),
    weightLb: smallint("weight_lb"),
    sweaterNumber: smallint("sweater_number"),
    currentTeamId: integer("current_team_id").references(() => teams.id),
    headshotUrl: text("headshot_url"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("players_team_idx").on(t.currentTeamId)],
);

export const games = pgTable(
  "games",
  {
    id: bigint("id", { mode: "number" }).primaryKey(),
    season: integer("season").notNull(),
    gameType: smallint("game_type").notNull(),
    gameDate: date("game_date").notNull(),
    startTimeUtc: timestamp("start_time_utc", { withTimezone: true }),
    state: text("state").notNull(),
    homeTeamId: integer("home_team_id").notNull().references(() => teams.id),
    awayTeamId: integer("away_team_id").notNull().references(() => teams.id),
    homeScore: smallint("home_score"),
    awayScore: smallint("away_score"),
    /** set once boxscore + pbp + shifts are stored and derived stats computed */
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [index("games_season_idx").on(t.season, t.gameType), index("games_date_idx").on(t.gameDate)],
);

export const events = pgTable(
  "events",
  {
    gameId: bigint("game_id", { mode: "number" }).notNull().references(() => games.id, { onDelete: "cascade" }),
    eventId: integer("event_id").notNull(),
    period: smallint("period").notNull(),
    t: integer("t").notNull(),
    type: text("type").notNull(),
    rawType: text("raw_type").notNull(),
    teamId: integer("team_id"),
    homeSkaters: smallint("home_skaters"),
    awaySkaters: smallint("away_skaters"),
    homeGoalie: boolean("home_goalie"),
    awayGoalie: boolean("away_goalie"),
    x: real("x"),
    y: real("y"),
    shotDistance: real("shot_distance"),
    shotAngle: real("shot_angle"),
    shotType: text("shot_type"),
    playerId: integer("player_id"),
    secondaryPlayerIds: integer("secondary_player_ids").array().notNull().default([]),
    goalieId: integer("goalie_id"),
  },
  (t) => [
    primaryKey({ columns: [t.gameId, t.eventId] }),
    index("events_player_idx").on(t.playerId, t.type),
    index("events_type_idx").on(t.type),
  ],
);

export const shifts = pgTable(
  "shifts",
  {
    gameId: bigint("game_id", { mode: "number" }).notNull().references(() => games.id, { onDelete: "cascade" }),
    playerId: integer("player_id").notNull(),
    teamId: integer("team_id").notNull(),
    start: integer("start").notNull(),
    end: integer("end").notNull(),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.playerId, t.start] })],
);

/** One row per player per game, from the boxscore. */
export const playerGameStats = pgTable(
  "player_game_stats",
  {
    gameId: bigint("game_id", { mode: "number" }).notNull().references(() => games.id, { onDelete: "cascade" }),
    playerId: integer("player_id").notNull().references(() => players.id),
    teamId: integer("team_id").notNull().references(() => teams.id),
    position: text("position").notNull(),
    goals: smallint("goals").notNull().default(0),
    assists: smallint("assists").notNull().default(0),
    points: smallint("points").notNull().default(0),
    plusMinus: smallint("plus_minus").notNull().default(0),
    pim: smallint("pim").notNull().default(0),
    hits: smallint("hits").notNull().default(0),
    ppg: smallint("ppg").notNull().default(0),
    sog: smallint("sog").notNull().default(0),
    blocks: smallint("blocks").notNull().default(0),
    shifts: smallint("shifts").notNull().default(0),
    giveaways: smallint("giveaways").notNull().default(0),
    takeaways: smallint("takeaways").notNull().default(0),
    toiSeconds: integer("toi_seconds").notNull().default(0),
    faceoffPct: real("faceoff_pct"),
    // goalies
    shotsAgainst: smallint("shots_against"),
    saves: smallint("saves"),
    goalsAgainst: smallint("goals_against"),
    decision: text("decision"),
    started: boolean("started"),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.playerId] }), index("pgs_player_idx").on(t.playerId)],
);

/** Derived: on-ice shot attempts and TOI per player, game and strength state. */
export const playerGameOnIce = pgTable(
  "player_game_onice",
  {
    gameId: bigint("game_id", { mode: "number" }).notNull().references(() => games.id, { onDelete: "cascade" }),
    playerId: integer("player_id").notNull(),
    teamId: integer("team_id").notNull(),
    strength: text("strength").notNull(),
    toiSeconds: integer("toi_seconds").notNull().default(0),
    cf: smallint("cf").notNull().default(0),
    ca: smallint("ca").notNull().default(0),
    ff: smallint("ff").notNull().default(0),
    fa: smallint("fa").notNull().default(0),
    sf: smallint("sf").notNull().default(0),
    sa: smallint("sa").notNull().default(0),
    gf: smallint("gf").notNull().default(0),
    ga: smallint("ga").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.playerId, t.strength] }), index("onice_player_idx").on(t.playerId)],
);

export const ingestRuns = pgTable("ingest_runs", {
  id: serial("id").primaryKey(),
  job: text("job").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  ok: boolean("ok"),
  detail: jsonb("detail"),
});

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
  uniqueIndex,
  customType,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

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

/**
 * Current injury report: one row per player who is injured, day to day or suspended right now.
 * A snapshot, replaced whole on every sync (players who recovered drop out). Source: ESPN's public
 * NHL injuries feed (the NHL API has none), matched to NHL player ids by name and team.
 */
export const playerInjuries = pgTable("player_injuries", {
  playerId: integer("player_id").primaryKey().references(() => players.id),
  /** IR, IR-LT, IR-NR, OUT, DTD or SUSP */
  status: text("status").notNull(),
  /** "Upper body", "Lower body", "Illness"… */
  injury: text("injury"),
  /** Expected return date when the source gives one (often a guess). */
  returnDate: date("return_date"),
  /** One-line update ("placed on IR Saturday…"). */
  note: text("note"),
  /** Longer update. */
  detail: text("detail"),
  /** When the source last changed this player's report. */
  reportedAt: timestamp("reported_at", { withTimezone: true }),
  source: text("source").notNull(),
  sourcePlayerId: text("source_player_id"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Player news: RotoWire's short player notes from ESPN's public news feed (the NHL API has none), matched to
 * NHL player ids by name and team. New items are added as they appear; items older than 30 days are pruned.
 */
export const playerNews = pgTable(
  "player_news",
  {
    /** Source id, "espn:60173590". */
    id: text("id").primaryKey(),
    playerId: integer("player_id").notNull().references(() => players.id),
    headline: text("headline").notNull(),
    story: text("story"),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
    /** "rotowire" */
    source: text("source").notNull(),
    sourcePlayerId: text("source_player_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("player_news_player_idx").on(t.playerId, t.publishedAt), index("player_news_published_idx").on(t.publishedAt)],
);

/** When each user last opened a player's news, so the news icon can show a dot for anything newer. */
export const playerNewsSeen = pgTable(
  "player_news_seen",
  {
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    playerId: integer("player_id").notNull().references(() => players.id),
    seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.playerId] })],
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
    /** From play-by-play (scoringPlayStats), not the boxscore. */
    ppa: smallint("ppa").notNull().default(0),
    shg: smallint("shg").notNull().default(0),
    sha: smallint("sha").notNull().default(0),
    gwg: smallint("gwg").notNull().default(0),
    fow: smallint("fow").notNull().default(0),
    fol: smallint("fol").notNull().default(0),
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

/**
 * Season totals per player from the NHL stats API (all teams combined), one row per season and game type.
 * Covers past seasons we never processed game by game. Rows may name players we have no `players` row for
 * (retired players), so there is no foreign key; name and position come with the row.
 */
export const playerSeasonTotals = pgTable(
  "player_season_totals",
  {
    season: integer("season").notNull(),
    gameType: smallint("game_type").notNull(),
    playerId: integer("player_id").notNull(),
    name: text("name").notNull(),
    position: text("position").notNull(),
    teams: text("teams"),
    gp: smallint("gp").notNull().default(0),
    goals: smallint("goals").notNull().default(0),
    assists: smallint("assists").notNull().default(0),
    points: smallint("points").notNull().default(0),
    plusMinus: smallint("plus_minus").notNull().default(0),
    pim: smallint("pim").notNull().default(0),
    ppg: smallint("ppg").notNull().default(0),
    ppa: smallint("ppa").notNull().default(0),
    shg: smallint("shg").notNull().default(0),
    sha: smallint("sha").notNull().default(0),
    gwg: smallint("gwg").notNull().default(0),
    sog: smallint("sog").notNull().default(0),
    hits: smallint("hits").notNull().default(0),
    blocks: smallint("blocks").notNull().default(0),
    takeaways: smallint("takeaways").notNull().default(0),
    giveaways: smallint("giveaways").notNull().default(0),
    fow: smallint("fow").notNull().default(0),
    fol: smallint("fol").notNull().default(0),
    toiSeconds: integer("toi_seconds").notNull().default(0),
    gamesStarted: smallint("games_started"),
    wins: smallint("wins"),
    losses: smallint("losses"),
    otl: smallint("otl"),
    shotsAgainst: smallint("shots_against"),
    saves: smallint("saves"),
    goalsAgainst: smallint("goals_against"),
    shutouts: smallint("shutouts"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.season, t.gameType, t.playerId] }), index("pst_player_idx").on(t.playerId)],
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

/* ------------------------------------------------------------------ *
 * Accounts (Better Auth). Column names follow Better Auth's model;    *
 * the web app passes these tables to its Drizzle adapter.             *
 * ------------------------------------------------------------------ */

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/** Sign-in methods per user: "credential" (email + password) now, OAuth providers later. */
export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("accounts_user_idx").on(t.userId)],
);

export const verifications = pgTable("verifications", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ------------------------------------------------------------------ *
 * Fantasy leagues. Business rules live in @nhl/league; these tables   *
 * only store state. Drafts, waivers and trades will add tables that   *
 * reference fantasy_teams and write to league_activity.               *
 * ------------------------------------------------------------------ */

export const leagues = pgTable("leagues", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  season: integer("season").notNull(),
  /** setup → drafting → active → complete */
  status: text("status").notNull().default("setup"),
  /** LeagueSettings from @nhl/league: team count, roster slots, and later draft/waiver/trade rules. */
  settings: jsonb("settings").notNull(),
  createdBy: text("created_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const leagueMembers = pgTable(
  "league_members",
  {
    leagueId: text("league_id").notNull().references(() => leagues.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    /** "commissioner" | "member" */
    role: text("role").notNull().default("member"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.leagueId, t.userId] }), index("league_members_user_idx").on(t.userId)],
);

/** A fantasy team is its own record so it can change hands; rosters, picks and claims attach here. */
export const fantasyTeams = pgTable(
  "fantasy_teams",
  {
    id: text("id").primaryKey(),
    leagueId: text("league_id").notNull().references(() => leagues.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    managerUserId: text("manager_user_id").references(() => users.id, { onDelete: "set null" }),
    /** 1 = first in line for waiver claims. Set when the draft completes. */
    waiverPriority: integer("waiver_priority"),
    /** 2-4 letters shown where space is tight. */
    abbrev: text("abbrev"),
    motto: text("motto"),
    logoImageId: text("logo_image_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("fantasy_teams_league_idx").on(t.leagueId)],
);

/** Scoring is versioned: a change applies from its effective date, so past weeks keep their scores. */
export const leagueScoringVersions = pgTable(
  "league_scoring_versions",
  {
    id: serial("id").primaryKey(),
    leagueId: text("league_id").notNull().references(() => leagues.id, { onDelete: "cascade" }),
    rules: jsonb("rules").notNull(),
    effectiveFrom: date("effective_from").notNull(),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("scoring_versions_league_idx").on(t.leagueId, t.effectiveFrom)],
);

/** Shareable invite links. Only a hash of the token is stored. */
export const leagueInvites = pgTable(
  "league_invites",
  {
    id: text("id").primaryKey(),
    leagueId: text("league_id").notNull().references(() => leagues.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    createdBy: text("created_by").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    maxUses: integer("max_uses"),
    uses: integer("uses").notNull().default(0),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("league_invites_league_idx").on(t.leagueId)],
);

/** Append-only league log: joins, settings changes, and later draft picks, claims and trades. */
export const leagueActivity = pgTable(
  "league_activity",
  {
    id: serial("id").primaryKey(),
    leagueId: text("league_id").notNull().references(() => leagues.id, { onDelete: "cascade" }),
    actorUserId: text("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    type: text("type").notNull(),
    payload: jsonb("payload"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("league_activity_league_idx").on(t.leagueId, t.createdAt)],
);

/**
 * Derived: each team's current special-teams units, from shifts in its last few games.
 * Replaced wholesale per team on every ingest run.
 */
export const teamUnits = pgTable(
  "team_units",
  {
    teamId: integer("team_id").notNull().references(() => teams.id),
    playerId: integer("player_id").notNull().references(() => players.id),
    kind: text("kind").notNull(), // PP | PK
    unit: smallint("unit").notNull(), // 1 | 2
    secondsPerGame: real("seconds_per_game").notNull(),
    games: smallint("games").notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.teamId, t.playerId, t.kind] }), index("team_units_player_idx").on(t.playerId)],
);

/** Starting goalies the NHL has confirmed for games not yet processed (live boxscore `starter` flag). */
export const gameStarters = pgTable(
  "game_starters",
  {
    gameId: bigint("game_id", { mode: "number" }).notNull().references(() => games.id, { onDelete: "cascade" }),
    teamId: integer("team_id").notNull().references(() => teams.id),
    playerId: integer("player_id").notNull().references(() => players.id),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.teamId] })],
);

/**
 * Where a game in progress stands (period and clock), from the NHL score feed. Written by the live
 * watcher (`pnpm ingest live`) every minute or so while games are on; one row per game, overwritten.
 */
export const gameClock = pgTable("game_clock", {
  gameId: bigint("game_id", { mode: "number" }).primaryKey().references(() => games.id, { onDelete: "cascade" }),
  period: smallint("period"),
  /** REG, OT or SO */
  periodType: text("period_type"),
  /** Time left in the period, "MM:SS" */
  clock: text("clock"),
  secondsRemaining: integer("seconds_remaining"),
  inIntermission: boolean("in_intermission").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ------------------------------------------------------------------ *
 * Drafts and rosters. Rules live in @nhl/league (draft.ts).           *
 * ------------------------------------------------------------------ */

/** One draft per league. Picks are generated when it starts. */
export const drafts = pgTable("drafts", {
  id: text("id").primaryKey(),
  leagueId: text("league_id").notNull().unique().references(() => leagues.id, { onDelete: "cascade" }),
  /** "snake" (auction later) */
  type: text("type").notNull().default("snake"),
  /** scheduled → in_progress ⇄ paused → complete */
  status: text("status").notNull().default("scheduled"),
  rounds: integer("rounds").notNull(),
  /** Pick clock in seconds; null = no clock (slow draft). */
  pickSeconds: integer("pick_seconds"),
  /** Fantasy team ids in first-round order. */
  draftOrder: jsonb("draft_order").notNull(),
  currentDeadline: timestamp("current_deadline", { withTimezone: true }),
  pausedRemainingMs: integer("paused_remaining_ms"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Every pick slot exists from the start; teamId is the current owner so picks can be traded. */
export const draftPicks = pgTable(
  "draft_picks",
  {
    draftId: text("draft_id").notNull().references(() => drafts.id, { onDelete: "cascade" }),
    overall: integer("overall").notNull(),
    round: integer("round").notNull(),
    pickInRound: integer("pick_in_round").notNull(),
    teamId: text("team_id").notNull().references(() => fantasyTeams.id, { onDelete: "cascade" }),
    originalTeamId: text("original_team_id").notNull().references(() => fantasyTeams.id, { onDelete: "cascade" }),
    playerId: integer("player_id").references(() => players.id),
    madeBy: text("made_by").references(() => users.id, { onDelete: "set null" }),
    auto: boolean("auto").notNull().default(false),
    madeAt: timestamp("made_at", { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.draftId, t.overall] }),
    uniqueIndex("draft_picks_player_uq").on(t.draftId, t.playerId),
  ],
);

/**
 * Which NHL player is on which fantasy team. Rows are never deleted: releasing a player sets releasedAt,
 * so roster history (and trades/waivers later) stay auditable. A player is on at most one team per league.
 */
export const rosterEntries = pgTable(
  "roster_entries",
  {
    id: serial("id").primaryKey(),
    leagueId: text("league_id").notNull().references(() => leagues.id, { onDelete: "cascade" }),
    teamId: text("team_id").notNull().references(() => fantasyTeams.id, { onDelete: "cascade" }),
    playerId: integer("player_id").notNull().references(() => players.id),
    /** "draft" | "waiver" | "free_agent" | "trade" */
    acquiredVia: text("acquired_via").notNull(),
    acquiredAt: timestamp("acquired_at", { withTimezone: true }).notNull().defaultNow(),
    releasedAt: timestamp("released_at", { withTimezone: true }),
  },
  (t) => [
    index("roster_entries_team_idx").on(t.teamId),
    uniqueIndex("roster_entries_active_player_uq").on(t.leagueId, t.playerId).where(sql`${t.releasedAt} is null`),
  ],
);

/* ------------------------------------------------------------------ *
 * Waivers. Free agents are simply players with no active roster entry *
 * and no open waiver row.                                             *
 * ------------------------------------------------------------------ */

/** A dropped player waiting to clear. Claims are settled when clearsAt passes. */
export const playerWaivers = pgTable(
  "player_waivers",
  {
    id: serial("id").primaryKey(),
    leagueId: text("league_id").notNull().references(() => leagues.id, { onDelete: "cascade" }),
    playerId: integer("player_id").notNull().references(() => players.id),
    droppedByTeamId: text("dropped_by_team_id").references(() => fantasyTeams.id, { onDelete: "set null" }),
    placedAt: timestamp("placed_at", { withTimezone: true }).notNull().defaultNow(),
    clearsAt: timestamp("clears_at", { withTimezone: true }).notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [
    index("player_waivers_due_idx").on(t.leagueId, t.clearsAt),
    uniqueIndex("player_waivers_open_uq").on(t.leagueId, t.playerId).where(sql`${t.processedAt} is null`),
  ],
);

export const waiverClaims = pgTable(
  "waiver_claims",
  {
    id: text("id").primaryKey(),
    leagueId: text("league_id").notNull().references(() => leagues.id, { onDelete: "cascade" }),
    teamId: text("team_id").notNull().references(() => fantasyTeams.id, { onDelete: "cascade" }),
    playerId: integer("player_id").notNull().references(() => players.id),
    dropPlayerId: integer("drop_player_id").references(() => players.id),
    /** pending | won | lost | failed | cancelled */
    status: text("status").notNull().default("pending"),
    /** Why a claim failed, shown to the manager. */
    note: text("note"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [
    index("waiver_claims_team_idx").on(t.teamId, t.status),
    uniqueIndex("waiver_claims_pending_uq").on(t.teamId, t.playerId).where(sql`${t.status} = 'pending'`),
  ],
);

/* ------------------------------------------------------------------ *
 * Profiles and images                                                 *
 * ------------------------------------------------------------------ */

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/**
 * Small uploaded images (avatars, team logos), already resized by the client to ~256px.
 * Kept in Postgres so local and hosted setups need no extra service; can move to blob storage later
 * by changing only how /api/images/:id serves them.
 */
/**
 * Trades between two fantasy teams. Status: pending → accepted (then completed, or awaiting review when the
 * commissioner approves trades) | rejected | cancelled | vetoed | failed (a player moved or a roster no longer fits).
 */
export const trades = pgTable(
  "trades",
  {
    id: text("id").primaryKey(),
    leagueId: text("league_id").notNull().references(() => leagues.id, { onDelete: "cascade" }),
    proposerTeamId: text("proposer_team_id").notNull().references(() => fantasyTeams.id, { onDelete: "cascade" }),
    receiverTeamId: text("receiver_team_id").notNull().references(() => fantasyTeams.id, { onDelete: "cascade" }),
    /** "pending" | "review" | "completed" | "rejected" | "cancelled" | "vetoed" | "failed" */
    status: text("status").notNull().default("pending"),
    message: text("message"),
    /** Why it was vetoed or failed. */
    note: text("note"),
    createdBy: text("created_by").notNull().references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [index("trades_league_idx").on(t.leagueId, t.status)],
);

/** Players in a trade. kind "move": goes from fromTeamId to the other team. kind "drop": released by fromTeamId to make room. */
export const tradeItems = pgTable(
  "trade_items",
  {
    id: serial("id").primaryKey(),
    tradeId: text("trade_id").notNull().references(() => trades.id, { onDelete: "cascade" }),
    fromTeamId: text("from_team_id").notNull().references(() => fantasyTeams.id, { onDelete: "cascade" }),
    playerId: integer("player_id").notNull().references(() => players.id),
    kind: text("kind").notNull().default("move"),
  },
  (t) => [index("trade_items_trade_idx").on(t.tradeId)],
);

export const images = pgTable(
  "images",
  {
    id: text("id").primaryKey(),
    ownerUserId: text("owner_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    /** "avatar" | "team_logo" */
    purpose: text("purpose").notNull(),
    contentType: text("content_type").notNull(),
    bytes: bytea("bytes").notNull(),
    byteSize: integer("byte_size").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("images_owner_idx").on(t.ownerUserId)],
);

/** Fun, optional profile extras. The display name and avatar URL live on users (Better Auth). */
export const userProfiles = pgTable("user_profiles", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  tagline: text("tagline"),
  favoriteTeamId: integer("favorite_team_id").references(() => teams.id, { onDelete: "set null" }),
  /** Hex color like #1f7a4d */
  accentColor: text("accent_color"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ------------------------------------------------------------------ *
 * Head-to-head season: scoring weeks and matchups.                    *
 * ------------------------------------------------------------------ */

/** The league's scoring weeks (Monday to Sunday, thin NHL weeks folded in). */
export const leagueWeeks = pgTable(
  "league_weeks",
  {
    leagueId: text("league_id").notNull().references(() => leagues.id, { onDelete: "cascade" }),
    week: integer("week").notNull(),
    start: date("start").notNull(),
    end: date("end").notNull(),
    /** "regular" | "playoff" */
    kind: text("kind").notNull(),
    finalizedAt: timestamp("finalized_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.leagueId, t.week] })],
);

/** One game between two fantasy teams in one scoring week. awayTeamId null = bye or vs the league median. */
export const matchups = pgTable(
  "matchups",
  {
    id: text("id").primaryKey(),
    leagueId: text("league_id").notNull().references(() => leagues.id, { onDelete: "cascade" }),
    week: integer("week").notNull(),
    homeTeamId: text("home_team_id").notNull().references(() => fantasyTeams.id, { onDelete: "cascade" }),
    awayTeamId: text("away_team_id").references(() => fantasyTeams.id, { onDelete: "cascade" }),
    /** "regular" | "playoff" | "consolation" */
    kind: text("kind").notNull().default("regular"),
    /** Playoff bracket position, e.g. "R1-1" (step 6). */
    bracketSlot: text("bracket_slot"),
    homePoints: real("home_points"),
    awayPoints: real("away_points"),
    /** null until final; a tie leaves it null with isTie = true */
    winnerTeamId: text("winner_team_id"),
    isTie: boolean("is_tie").notNull().default(false),
    finalizedAt: timestamp("finalized_at", { withTimezone: true }),
  },
  (t) => [index("matchups_league_week_idx").on(t.leagueId, t.week)],
);

/**
 * Daily lineups. Rows exist only for days a manager saved; other days carry over from the
 * latest saved day before them (see resolveLineup in @nhl/league).
 */
export const lineupEntries = pgTable(
  "lineup_entries",
  {
    leagueId: text("league_id").notNull().references(() => leagues.id, { onDelete: "cascade" }),
    teamId: text("team_id").notNull().references(() => fantasyTeams.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    playerId: integer("player_id").notNull().references(() => players.id),
    /** RosterSlot: C, LW, RW, D, UTIL, G, BN or IR */
    slot: text("slot").notNull(),
  },
  (t) => [primaryKey({ columns: [t.teamId, t.day, t.playerId] }), index("lineup_entries_team_day_idx").on(t.teamId, t.day)],
);

/**
 * Read model: a fantasy team's points on one day (active slots only), with the per-player breakdown.
 * Recomputed when that day's games are reprocessed; today and yesterday are always recomputed on read.
 */
export const teamDayPoints = pgTable(
  "team_day_points",
  {
    leagueId: text("league_id").notNull().references(() => leagues.id, { onDelete: "cascade" }),
    teamId: text("team_id").notNull().references(() => fantasyTeams.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    points: real("points").notNull(),
    /** [{ playerId, slot, points }] for every rostered player that day (bench included, not counted) */
    breakdown: jsonb("breakdown").notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.teamId, t.day] }), index("team_day_points_league_day_idx").on(t.leagueId, t.day)],
);

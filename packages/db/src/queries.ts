import { and, desc, eq, gte, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { games, playerGameOnIce, playerGameStats, players, teams } from "./schema";

// Accept any Postgres driver (postgres-js in prod, PGlite in tests).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDb = PgDatabase<PgQueryResultHKT, any>;

const n = (col: unknown) => sql<number>`coalesce(sum(${col}), 0)::int`;

/** Optional lower bound on game date, for recent-form windows. */
export const sinceDate = (since?: string) => (since ? gte(games.gameDate, since) : undefined);

/** Season totals for every skater: boxscore counting stats + 5v5 on-ice shot share. `since` (YYYY-MM-DD) limits it to games on or after that date (last 30 days, …). */
export async function skaterSeasonTable(db: AnyDb, season: number, gameType = 2, since?: string) {
  const box = db
    .select({
      playerId: playerGameStats.playerId,
      gp: sql<number>`count(*)::int`.as("gp"),
      goals: n(playerGameStats.goals).as("goals"),
      assists: n(playerGameStats.assists).as("assists"),
      points: n(playerGameStats.points).as("points"),
      plusMinus: n(playerGameStats.plusMinus).as("plus_minus"),
      pim: n(playerGameStats.pim).as("pim"),
      ppg: n(playerGameStats.ppg).as("ppg"),
      ppa: n(playerGameStats.ppa).as("ppa"),
      shg: n(playerGameStats.shg).as("shg"),
      sha: n(playerGameStats.sha).as("sha"),
      gwg: n(playerGameStats.gwg).as("gwg"),
      fow: n(playerGameStats.fow).as("fow"),
      fol: n(playerGameStats.fol).as("fol"),
      sog: n(playerGameStats.sog).as("sog"),
      hits: n(playerGameStats.hits).as("hits"),
      blocks: n(playerGameStats.blocks).as("blocks"),
      takeaways: n(playerGameStats.takeaways).as("takeaways"),
      giveaways: n(playerGameStats.giveaways).as("giveaways"),
      toiSeconds: n(playerGameStats.toiSeconds).as("toi_seconds"),
    })
    .from(playerGameStats)
    .innerJoin(games, eq(games.id, playerGameStats.gameId))
    .where(and(eq(games.season, season), eq(games.gameType, gameType), sql`${playerGameStats.position} <> 'G'`, sinceDate(since)))
    .groupBy(playerGameStats.playerId)
    .as("box");

  const ev = db
    .select({
      playerId: playerGameOnIce.playerId,
      cf: n(playerGameOnIce.cf).as("cf"),
      ca: n(playerGameOnIce.ca).as("ca"),
      gf: n(playerGameOnIce.gf).as("gf"),
      ga: n(playerGameOnIce.ga).as("ga"),
      sf: n(playerGameOnIce.sf).as("sf"),
      sa: n(playerGameOnIce.sa).as("sa"),
      toi5v5: n(playerGameOnIce.toiSeconds).as("toi_5v5"),
    })
    .from(playerGameOnIce)
    .innerJoin(games, eq(games.id, playerGameOnIce.gameId))
    .where(and(eq(games.season, season), eq(games.gameType, gameType), eq(playerGameOnIce.strength, "5v5"), sinceDate(since)))
    .groupBy(playerGameOnIce.playerId)
    .as("ev");

  return db
    .select({
      playerId: players.id,
      name: sql<string>`${players.firstName} || ' ' || ${players.lastName}`,
      position: players.position,
      team: teams.abbrev,
      headshotUrl: players.headshotUrl,
      gp: box.gp,
      goals: box.goals,
      assists: box.assists,
      points: box.points,
      plusMinus: box.plusMinus,
      pim: box.pim,
      ppg: box.ppg,
      ppa: box.ppa,
      shg: box.shg,
      sha: box.sha,
      gwg: box.gwg,
      fow: box.fow,
      fol: box.fol,
      sog: box.sog,
      hits: box.hits,
      blocks: box.blocks,
      takeaways: box.takeaways,
      giveaways: box.giveaways,
      toiSeconds: box.toiSeconds,
      cf5v5: sql<number>`coalesce(${ev.cf}, 0)`,
      ca5v5: sql<number>`coalesce(${ev.ca}, 0)`,
      gf5v5: sql<number>`coalesce(${ev.gf}, 0)`,
      ga5v5: sql<number>`coalesce(${ev.ga}, 0)`,
      sf5v5: sql<number>`coalesce(${ev.sf}, 0)`,
      sa5v5: sql<number>`coalesce(${ev.sa}, 0)`,
      toi5v5: sql<number>`coalesce(${ev.toi5v5}, 0)`,
    })
    .from(box)
    .innerJoin(players, eq(players.id, box.playerId))
    .leftJoin(teams, eq(teams.id, players.currentTeamId))
    .leftJoin(ev, eq(ev.playerId, box.playerId))
    .orderBy(desc(box.points));
}

export async function playerGameLog(db: AnyDb, playerId: number, season: number, gameType = 2) {
  return db
    .select({
      gameId: games.id,
      date: games.gameDate,
      homeTeamId: games.homeTeamId,
      awayTeamId: games.awayTeamId,
      teamId: playerGameStats.teamId,
      goals: playerGameStats.goals,
      assists: playerGameStats.assists,
      points: playerGameStats.points,
      sog: playerGameStats.sog,
      hits: playerGameStats.hits,
      blocks: playerGameStats.blocks,
      pim: playerGameStats.pim,
      plusMinus: playerGameStats.plusMinus,
      toiSeconds: playerGameStats.toiSeconds,
      ppg: playerGameStats.ppg,
      ppa: playerGameStats.ppa,
      shg: playerGameStats.shg,
      sha: playerGameStats.sha,
      gwg: playerGameStats.gwg,
      fow: playerGameStats.fow,
      fol: playerGameStats.fol,
      takeaways: playerGameStats.takeaways,
      giveaways: playerGameStats.giveaways,
      shotsAgainst: playerGameStats.shotsAgainst,
      saves: playerGameStats.saves,
      goalsAgainst: playerGameStats.goalsAgainst,
      decision: playerGameStats.decision,
      started: playerGameStats.started,
      homeScore: games.homeScore,
      awayScore: games.awayScore,
    })
    .from(playerGameStats)
    .innerJoin(games, eq(games.id, playerGameStats.gameId))
    .where(and(eq(playerGameStats.playerId, playerId), eq(games.season, season), eq(games.gameType, gameType)))
    .orderBy(desc(games.gameDate));
}

/** TOI and on-ice shot counts for one player split by strength state. */
export async function playerStrengthSplits(db: AnyDb, playerId: number, season: number, gameType = 2) {
  return db
    .select({
      strength: playerGameOnIce.strength,
      toiSeconds: n(playerGameOnIce.toiSeconds),
      cf: n(playerGameOnIce.cf),
      ca: n(playerGameOnIce.ca),
      gf: n(playerGameOnIce.gf),
      ga: n(playerGameOnIce.ga),
    })
    .from(playerGameOnIce)
    .innerJoin(games, eq(games.id, playerGameOnIce.gameId))
    .where(and(eq(playerGameOnIce.playerId, playerId), eq(games.season, season), eq(games.gameType, gameType)))
    .groupBy(playerGameOnIce.strength);
}

/** Team-level 5v5 shot share: sums over the team's players / 5 skaters is noisy, so use events directly. */
export async function teamSeasonTable(db: AnyDb, season: number, gameType = 2) {
  const res = await db.execute(sql`
    with g as (select id, home_team_id, away_team_id from games where season = ${season} and game_type = ${gameType} and processed_at is not null),
    e as (
      select e.*, (e.team_id = g.home_team_id) as shooter_home, g.home_team_id, g.away_team_id
      from events e join g on g.id = e.game_id
      where e.type in ('goal','shot-on-goal','missed-shot','blocked-shot')
        and e.home_skaters = 5 and e.away_skaters = 5 and e.home_goalie and e.away_goalie
    ),
    per_team as (
      select team_id as tid, 1 as cf, 0 as ca, (type='goal')::int as gf, 0 as ga,
             (type in ('goal','shot-on-goal'))::int as sf, 0 as sa from e
      union all
      select case when shooter_home then away_team_id else home_team_id end, 0, 1, 0, (type='goal')::int,
             0, (type in ('goal','shot-on-goal'))::int from e
    )
    select t.id, t.abbrev, t.name,
      (select count(*) from g where g.home_team_id = t.id or g.away_team_id = t.id)::int as gp,
      coalesce(sum(cf),0)::int as cf, coalesce(sum(ca),0)::int as ca,
      coalesce(sum(gf),0)::int as gf, coalesce(sum(ga),0)::int as ga,
      coalesce(sum(sf),0)::int as sf, coalesce(sum(sa),0)::int as sa
    from teams t left join per_team p on p.tid = t.id
    group by t.id, t.abbrev, t.name
    order by t.abbrev`);
  return (Array.isArray(res) ? res : (res as { rows: unknown[] }).rows) as {
    id: number; abbrev: string; name: string; gp: number;
    cf: number; ca: number; gf: number; ga: number; sf: number; sa: number;
  }[];
}

/** Shot locations for a player's shot map. */
export async function playerShots(db: AnyDb, playerId: number, season: number, gameType = 2) {
  return db.execute(sql`
    select e.x, e.y, e.type, e.shot_distance as "shotDistance", e.shot_type as "shotType"
    from events e join games g on g.id = e.game_id
    where e.player_id = ${playerId} and g.season = ${season} and g.game_type = ${gameType}
      and e.type in ('goal','shot-on-goal','missed-shot') and e.x is not null`);
}

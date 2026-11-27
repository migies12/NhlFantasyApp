import { STATS_API, type NhlClient } from "./client";

/**
 * Season totals for every player from the NHL stats REST API (api.nhle.com/stats/rest).
 * One season costs about 30 requests (the API returns at most 100 rows a page), so whole
 * past seasons load in seconds without processing a single game.
 */

type Row = Record<string, unknown> & { playerId: number };
interface ReportPage { data: Row[]; total: number }

const PAGE = 100;

/** Every row of one report for a season, page by page, sorted by player id so pages never overlap. */
export async function statsReport(api: NhlClient, report: string, season: number, gameType: number): Promise<Row[]> {
  const sort = encodeURIComponent(JSON.stringify([{ property: "playerId", direction: "ASC" }]));
  const exp = encodeURIComponent(`seasonId=${season} and gameTypeId=${gameType}`);
  const rows: Row[] = [];
  for (let start = 0; ; start += PAGE) {
    const page = await api.get<ReportPage>(
      `${STATS_API}/${report}?isAggregate=false&isGame=false&sort=${sort}&start=${start}&limit=${PAGE}&cayenneExp=${exp}`,
    );
    rows.push(...(page.data ?? []));
    if (!page.data?.length || rows.length >= page.total) break;
  }
  return rows;
}

/** One player's line for one season (all teams combined). Missing numbers are 0. */
export interface PlayerSeasonTotals {
  season: number;
  gameType: number;
  playerId: number;
  name: string;
  position: string;
  /** "TOR" or "TOR, BOS" when traded mid-season. */
  teams: string | null;
  gp: number;
  goals: number;
  assists: number;
  points: number;
  plusMinus: number;
  pim: number;
  ppg: number;
  ppa: number;
  shg: number;
  sha: number;
  gwg: number;
  sog: number;
  hits: number;
  blocks: number;
  takeaways: number;
  giveaways: number;
  fow: number;
  fol: number;
  toiSeconds: number;
  // goalies
  gamesStarted: number | null;
  wins: number | null;
  losses: number | null;
  otl: number | null;
  shotsAgainst: number | null;
  saves: number | null;
  goalsAgainst: number | null;
  shutouts: number | null;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const str = (v: unknown) => (typeof v === "string" && v ? v : null);
const teamList = (v: unknown) => str(v)?.split(",").map((t) => t.trim()).join(", ") ?? null;

/** Merges the skater summary, realtime (hits, blocks…) and faceoff reports into one row per player. */
export function mergeSkaterReports(season: number, gameType: number, summary: Row[], realtime: Row[], faceoffs: Row[]): PlayerSeasonTotals[] {
  const rt = new Map(realtime.map((r) => [r.playerId, r]));
  const fo = new Map(faceoffs.map((r) => [r.playerId, r]));
  return summary.map((s) => {
    const r = rt.get(s.playerId) ?? ({} as Row);
    const f = fo.get(s.playerId) ?? ({} as Row);
    const gp = num(s.gamesPlayed);
    return {
      season,
      gameType,
      playerId: s.playerId,
      name: str(s.skaterFullName) ?? `Player ${s.playerId}`,
      position: str(s.positionCode) ?? "F",
      teams: teamList(s.teamAbbrevs),
      gp,
      goals: num(s.goals),
      assists: num(s.assists),
      points: num(s.points),
      plusMinus: num(s.plusMinus),
      pim: num(s.penaltyMinutes),
      ppg: num(s.ppGoals),
      ppa: num(s.ppPoints) - num(s.ppGoals),
      shg: num(s.shGoals),
      sha: num(s.shPoints) - num(s.shGoals),
      gwg: num(s.gameWinningGoals),
      sog: num(s.shots),
      hits: num(r.hits),
      blocks: num(r.blockedShots),
      takeaways: num(r.takeaways),
      giveaways: num(r.giveaways),
      fow: num(f.totalFaceoffWins),
      fol: num(f.totalFaceoffLosses),
      toiSeconds: Math.round(num(s.timeOnIcePerGame) * gp),
      gamesStarted: null,
      wins: null,
      losses: null,
      otl: null,
      shotsAgainst: null,
      saves: null,
      goalsAgainst: null,
      shutouts: null,
    };
  });
}

export function goalieTotals(season: number, gameType: number, summary: Row[]): PlayerSeasonTotals[] {
  return summary.map((s) => ({
    season,
    gameType,
    playerId: s.playerId,
    name: str(s.goalieFullName) ?? `Player ${s.playerId}`,
    position: "G",
    teams: teamList(s.teamAbbrevs),
    gp: num(s.gamesPlayed),
    goals: num(s.goals),
    assists: num(s.assists),
    points: num(s.points),
    plusMinus: 0,
    pim: num(s.penaltyMinutes),
    ppg: 0, ppa: 0, shg: 0, sha: 0, gwg: 0, sog: 0, hits: 0, blocks: 0, takeaways: 0, giveaways: 0, fow: 0, fol: 0,
    toiSeconds: num(s.timeOnIce),
    gamesStarted: num(s.gamesStarted),
    wins: num(s.wins),
    losses: num(s.losses),
    otl: num(s.otLosses),
    shotsAgainst: num(s.shotsAgainst),
    saves: num(s.saves),
    goalsAgainst: num(s.goalsAgainst),
    shutouts: num(s.shutouts),
  }));
}

/** Everything for one season and game type (2 = regular season, 3 = playoffs). */
export async function fetchSeasonTotals(api: NhlClient, season: number, gameType = 2): Promise<PlayerSeasonTotals[]> {
  const summary = await statsReport(api, "skater/summary", season, gameType);
  const realtime = await statsReport(api, "skater/realtime", season, gameType);
  const faceoffs = await statsReport(api, "skater/faceoffwins", season, gameType);
  const goalies = await statsReport(api, "goalie/summary", season, gameType);
  return [...mergeSkaterReports(season, gameType, summary, realtime, faceoffs), ...goalieTotals(season, gameType, goalies)];
}

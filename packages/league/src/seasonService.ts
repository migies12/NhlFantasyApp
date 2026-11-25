/** Head-to-head season use cases: building the schedule and reading it. */
import { fantasyTeams, games, leagueActivity, leagueMembers, leagues, leagueWeeks, matchups } from "@nhl/db";
import { and, asc, eq, sql } from "drizzle-orm";
import { LeagueError } from "./errors";
import { can, type LeagueRole } from "./permissions";
import { imageUrl } from "./profiles";
import { addDaysIso, buildScoringWeeks, effectivePlayoffTeams, roundRobin, splitSeason } from "./schedule";
import { isoDay } from "./scoring";
import { readSettings } from "./settings";
import { shuffle } from "./draft";
import type { AnyDb } from "./service";

type Tx = Parameters<Parameters<AnyDb["transaction"]>[0]>[0];
type Q = AnyDb | Tx;

async function nhlGameDays(db: Q, season: number): Promise<string[]> {
  const rows = await db
    .selectDistinct({ d: games.gameDate })
    .from(games)
    .where(and(eq(games.season, season), eq(games.gameType, 2)))
    .orderBy(asc(games.gameDate));
  return rows.map((r) => r.d);
}

export async function seasonStarted(db: Q, leagueId: string, today: string): Promise<boolean> {
  const [w1] = await db.select({ start: leagueWeeks.start }).from(leagueWeeks).where(and(eq(leagueWeeks.leagueId, leagueId), eq(leagueWeeks.week, 1)));
  return !!w1 && w1.start <= today;
}

/**
 * Writes the weeks and regular-season matchups (replacing any earlier, unstarted schedule).
 * Used by the commissioner and automatically when the draft completes.
 */
export async function writeSchedule(tx: Tx, leagueId: string, start: string, random: () => number = Math.random) {
  const [l] = await tx.select().from(leagues).where(eq(leagues.id, leagueId));
  if (!l) throw new LeagueError("not_found", "League not found.");
  const settings = readSettings(l.settings);
  const teamIds = (await tx.select({ id: fantasyTeams.id }).from(fantasyTeams).where(eq(fantasyTeams.leagueId, leagueId))).map((t) => t.id);
  const days = await nhlGameDays(tx, l.season);
  if (days.length === 0) throw new LeagueError("invalid_input", "The NHL schedule for this season isn't loaded yet. Run the schedule refresh first.");
  const h2h = { ...settings.h2h, playoffTeams: effectivePlayoffTeams(settings.h2h, teamIds.length) };
  const weeks = splitSeason(buildScoringWeeks(days, start), h2h);
  const regular = weeks.filter((w) => w.kind === "regular");
  const pairings = roundRobin(shuffle(teamIds, random), regular.length);

  await tx.delete(matchups).where(eq(matchups.leagueId, leagueId));
  await tx.delete(leagueWeeks).where(eq(leagueWeeks.leagueId, leagueId));
  await tx.insert(leagueWeeks).values(weeks.map((w) => ({ leagueId, week: w.week, start: w.start, end: w.end, kind: w.kind })));
  const rows = regular.flatMap((w, i) =>
    pairings[i]!.map((p) => ({ id: crypto.randomUUID(), leagueId, week: w.week, homeTeamId: p.home, awayTeamId: p.away, kind: "regular" })),
  );
  for (let i = 0; i < rows.length; i += 500) await tx.insert(matchups).values(rows.slice(i, i + 500));
  return { weeks: weeks.length, regularWeeks: regular.length, matchups: rows.length };
}

/** Commissioner: (re)build the schedule before week 1 starts. Default start = tomorrow. */
export async function generateSchedule(db: AnyDb, leagueId: string, userId: string, input: { start?: string | null } = {}, now = new Date()) {
  const [m] = await db.select({ role: leagueMembers.role }).from(leagueMembers).where(and(eq(leagueMembers.leagueId, leagueId), eq(leagueMembers.userId, userId)));
  if (!m) throw new LeagueError("not_found", "League not found.");
  if (!can(m.role as LeagueRole, "league.edit_settings")) throw new LeagueError("forbidden", "Only the commissioner can do that.");
  const today = isoDay(now);
  const start = input.start || addDaysIso(today, 1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) throw new LeagueError("invalid_input", "Pick a start date.");
  if (start <= today) throw new LeagueError("invalid_input", "The first week has to start tomorrow or later, so nobody's lineup is already locked.");
  return db.transaction(async (tx) => {
    const [l] = await tx.select().from(leagues).where(eq(leagues.id, leagueId)).for("update");
    if (l?.status !== "active") throw new LeagueError("invalid_input", "The schedule is made after the draft is complete.");
    if (await seasonStarted(tx, leagueId, today)) throw new LeagueError("invalid_input", "The season has already started, so the schedule can't be rebuilt.");
    const res = await writeSchedule(tx, leagueId, start);
    await tx.insert(leagueActivity).values({ leagueId, actorUserId: userId, type: "season.schedule_generated", payload: { start, ...res } });
    return res;
  });
}

/** Weeks and matchups with team names and logos, for the schedule page and the API. */
export async function getSeason(db: AnyDb, leagueId: string, userId: string, now = new Date()) {
  const [m] = await db.select({ role: leagueMembers.role }).from(leagueMembers).where(and(eq(leagueMembers.leagueId, leagueId), eq(leagueMembers.userId, userId)));
  if (!m) throw new LeagueError("not_found", "League not found.");
  const today = isoDay(now);
  const [l] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
  const teams = await db.select().from(fantasyTeams).where(eq(fantasyTeams.leagueId, leagueId));
  const team = new Map(teams.map((t) => [t.id, { id: t.id, name: t.name, abbrev: t.abbrev, logoUrl: imageUrl(t.logoImageId), mine: t.managerUserId === userId }]));
  const weeks = await db.select().from(leagueWeeks).where(eq(leagueWeeks.leagueId, leagueId)).orderBy(asc(leagueWeeks.week));
  const games_ = await db.select().from(matchups).where(eq(matchups.leagueId, leagueId)).orderBy(asc(matchups.week), sql`${matchups.id}`);
  const current = weeks.find((w) => w.start <= today && today <= w.end) ?? weeks.find((w) => w.start > today) ?? weeks.at(-1) ?? null;
  return {
    leagueName: l?.name ?? "",
    status: l?.status ?? "setup",
    settings: { ...readSettings(l?.settings).h2h, playoffTeams: effectivePlayoffTeams(readSettings(l?.settings).h2h, teams.length) },
    canManage: can(m.role as LeagueRole, "league.edit_settings"),
    started: !!weeks[0] && weeks[0].start <= today,
    currentWeek: current?.week ?? null,
    myTeamId: teams.find((t) => t.managerUserId === userId)?.id ?? null,
    weeks: weeks.map((w) => ({
      week: w.week,
      start: w.start,
      end: w.end,
      kind: w.kind as "regular" | "playoff",
      final: !!w.finalizedAt,
      matchups: games_
        .filter((g) => g.week === w.week)
        .map((g) => ({
          id: g.id,
          home: team.get(g.homeTeamId) ?? null,
          away: g.awayTeamId ? team.get(g.awayTeamId) ?? null : null,
          homePoints: g.homePoints,
          awayPoints: g.awayPoints,
          winnerTeamId: g.winnerTeamId,
          isTie: g.isTie,
          final: !!g.finalizedAt,
        })),
    })),
  };
}
export type SeasonView = Awaited<ReturnType<typeof getSeason>>;

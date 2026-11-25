/**
 * Playoffs: seeding from the final regular-season standings, creating each round's matchups once the
 * previous round is decided, a third-place game, and crowning the champion.
 */
import { fantasyTeams, leagueActivity, leagues, leagueWeeks, matchups } from "@nhl/db";
import { and, asc, eq, sql } from "drizzle-orm";
import { firstRoundSlots, nextRoundPairs, roundCount, slotName, slotWinner, thirdPlaceSlot } from "./bracket";
import { imageUrl } from "./profiles";
import { effectivePlayoffTeams } from "./schedule";
import { readSettings } from "./settings";
import type { AnyDb } from "./service";
import type { StandingRow } from "./standings";

interface Ctx {
  db: AnyDb;
  leagueId: string;
  seeds: string[]; // seed i+1 = seeds[i]
  roundWeeks: number[][];
}

async function slotTotals(c: Ctx, slot: string) {
  const ms = await c.db.select().from(matchups).where(and(eq(matchups.leagueId, c.leagueId), eq(matchups.bracketSlot, slot)));
  if (ms.length === 0) return null;
  const done = ms.every((m) => m.finalizedAt);
  const home = ms[0]!.homeTeamId, away = ms[0]!.awayTeamId!;
  const sum = (team: string) => ms.reduce((a, m) => a + (m.homeTeamId === team ? m.homePoints ?? 0 : m.awayPoints ?? 0), 0);
  return { done, home, away, homePoints: sum(home), awayPoints: sum(away) };
}

async function createSlot(c: Ctx, round: number, slot: string, high: number, low: number, kind = "playoff") {
  const exists = await c.db.select({ id: matchups.id }).from(matchups).where(and(eq(matchups.leagueId, c.leagueId), eq(matchups.bracketSlot, slot))).limit(1);
  if (exists.length) return;
  const weeks = c.roundWeeks[round - 1] ?? [];
  if (weeks.length === 0) return;
  await c.db.insert(matchups).values(
    weeks.map((week) => ({ id: crypto.randomUUID(), leagueId: c.leagueId, week, homeTeamId: c.seeds[high - 1]!, awayTeamId: c.seeds[low - 1]!, kind, bracketSlot: slot })),
  );
}

/** Advances the bracket as far as results allow. Safe to call often. */
export async function advancePlayoffs(db: AnyDb, leagueId: string, standings: StandingRow[], now = new Date()) {
  const [l] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
  if (!l) return;
  const teamCount = (await db.select({ id: fantasyTeams.id }).from(fantasyTeams).where(eq(fantasyTeams.leagueId, leagueId))).length;
  const h2h = readSettings(l.settings).h2h;
  const n = effectivePlayoffTeams(h2h, teamCount);
  if (n === 0) return;
  const weeks = await db.select().from(leagueWeeks).where(eq(leagueWeeks.leagueId, leagueId)).orderBy(asc(leagueWeeks.week));
  const regular = weeks.filter((w) => w.kind === "regular");
  if (regular.length === 0 || regular.some((w) => !w.finalizedAt)) return;
  const playoffWeeks = weeks.filter((w) => w.kind === "playoff").map((w) => w.week);
  const rounds = roundCount(n);
  const per = Math.max(1, Math.floor(playoffWeeks.length / rounds));
  const c: Ctx = {
    db,
    leagueId,
    seeds: standings.slice(0, n).map((r) => r.teamId),
    roundWeeks: Array.from({ length: rounds }, (_, r) => playoffWeeks.slice(r * per, (r + 1) * per)),
  };

  // Round 1 from the seeds; byes advance straight away.
  let winners: number[] = [];
  let losers: number[] = [];
  const first = firstRoundSlots(n);
  for (const [i, [high, low]] of first.entries()) if (low !== null) await createSlot(c, 1, slotName(1, i), high, low);
  for (const [i, [high, low]] of first.entries()) {
    if (low === null) {
      winners.push(high);
      continue;
    }
    const slot = slotName(1, i);
    const t = await slotTotals(c, slot);
    if (!t?.done) return;
    const w = slotWinner(high, low, t.homePoints, t.awayPoints);
    winners.push(w);
    losers.push(w === high ? low : high);
  }

  for (let r = 2; r <= rounds; r++) {
    const pairs = nextRoundPairs(winners);
    const next: number[] = [];
    const roundLosers: number[] = [];
    if (r === rounds && rounds >= 2) {
      // Third-place game between the semifinal losers, played alongside the final.
      const [a, b] = losers.length === 2 ? losers.sort((x, y) => x - y) : [];
      if (a && b) await createSlot(c, r, thirdPlaceSlot(r), a, b, "consolation");
    }
    for (const [i, [high, low]] of pairs.entries()) await createSlot(c, r, slotName(r, i), high, low);
    for (const [i, [high, low]] of pairs.entries()) {
      const slot = slotName(r, i);
      const t = await slotTotals(c, slot);
      if (!t?.done) return;
      const w = slotWinner(high, low, t.homePoints, t.awayPoints);
      next.push(w);
      roundLosers.push(w === high ? low : high);
    }
    winners = next;
    losers = roundLosers;
  }

  // Final decided: crown the champion once.
  const champion = c.seeds[winners[0]! - 1]!;
  if (l.status !== "complete") {
    await db.update(leagues).set({ status: "complete", updatedAt: now }).where(eq(leagues.id, leagueId));
    await db.insert(leagueActivity).values({ leagueId, actorUserId: null, type: "season.champion", payload: { teamId: champion } });
  }
}

/** The champion's team id, if the season is over. */
export async function championOf(db: AnyDb, leagueId: string): Promise<string | null> {
  const [a] = await db
    .select({ payload: leagueActivity.payload })
    .from(leagueActivity)
    .where(and(eq(leagueActivity.leagueId, leagueId), eq(leagueActivity.type, "season.champion")))
    .orderBy(sql`${leagueActivity.id} desc`)
    .limit(1);
  return (a?.payload as { teamId?: string } | undefined)?.teamId ?? null;
}

/** Bracket for display: rounds of slots with teams, seeds, totals and winners. */
export async function bracketView(db: AnyDb, leagueId: string, standings: StandingRow[], userId: string) {
  const [l] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
  const teams = new Map((await db.select().from(fantasyTeams).where(eq(fantasyTeams.leagueId, leagueId))).map((t) => [t.id, t]));
  const n = effectivePlayoffTeams(readSettings(l?.settings).h2h, teams.size);
  const rounds = roundCount(n);
  const seedOf = new Map(standings.slice(0, n).map((r, i) => [r.teamId, i + 1]));
  const ms = await db.select().from(matchups).where(and(eq(matchups.leagueId, leagueId), sql`${matchups.bracketSlot} is not null`));
  const team = (id: string | null) => {
    const t = id ? teams.get(id) : null;
    return t ? { id: t.id, name: t.name, abbrev: t.abbrev, logoUrl: imageUrl(t.logoImageId), seed: seedOf.get(t.id) ?? null, mine: t.managerUserId === userId } : null;
  };
  const slot = (name: string) => {
    const rows = ms.filter((m) => m.bracketSlot === name).sort((a, b) => a.week - b.week);
    if (!rows.length) return null;
    const home = rows[0]!.homeTeamId, away = rows[0]!.awayTeamId;
    const pts = (t: string | null) => rows.reduce((a, m) => a + (m.homeTeamId === t ? m.homePoints ?? 0 : m.awayPoints ?? 0), 0);
    const done = rows.every((m) => m.finalizedAt);
    const hs = seedOf.get(home) ?? 99, as = away ? seedOf.get(away) ?? 99 : 99;
    const winner = done && away ? (pts(away) > pts(home) ? away : pts(home) > pts(away) ? home : hs < as ? home : away) : null;
    return { slot: name, matchupId: rows[0]!.id, weeks: rows.map((r) => r.week), home: team(home), away: team(away), homePoints: Math.round(pts(home) * 100) / 100, awayPoints: Math.round(pts(away) * 100) / 100, final: done, winnerTeamId: winner };
  };
  const first = firstRoundSlots(n);
  return {
    playoffTeams: n,
    seeds: standings.slice(0, n).map((r, i) => ({ seed: i + 1, team: team(r.teamId) })),
    rounds: Array.from({ length: rounds }, (_, r) => {
      const count = r === 0 ? first.length : first.length / 2 ** r;
      return {
        round: r + 1,
        name: r === rounds - 1 ? "Final" : r === rounds - 2 ? "Semifinals" : "Quarterfinals",
        slots: Array.from({ length: count }, (_, i) => {
          if (r === 0 && first[i]![1] === null) return { slot: slotName(1, i), bye: team(standings[first[i]![0] - 1]?.teamId ?? null) };
          return slot(slotName(r + 1, i)) ?? { slot: slotName(r + 1, i), pending: true as const };
        }),
      };
    }),
    thirdPlace: rounds >= 2 ? slot(thirdPlaceSlot(rounds)) : null,
    champion: team(await championOf(db, leagueId)),
  };
}

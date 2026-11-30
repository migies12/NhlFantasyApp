/**
 * Fills the sandbox with fake managers and leagues at every stage of a season, using the real league
 * use cases (create, invite, draft, add/drop, waivers, lineups, scoring) with past clocks where needed.
 *
 *   Open spots     setup, 6 of 10 teams joined
 *   Draft day      setup, 10 teams, draft scheduled (start it yourself)
 *   Mid-draft      drafting, slow draft (no clock), you are on the clock in round 5
 *   Mid-season     12 teams, drafted before opening night, real schedule, waiver activity, live week
 *   Playoffs       8 teams, a short season ending this Sunday: the final is this week
 *   Season over    6 teams, finished last Sunday with a champion (a fake commissioner; you are a member)
 */
import { seasonForDate } from "@nhl/api";
import { accounts, fantasyTeams, games, leagues, leagueWeeks, lineupEntries, matchups, playerWaivers, rosterEntries, teams as nhlTeams, users } from "@nhl/db";
import {
  positionMap,
  acceptInvite, addDaysIso, addFreeAgent, autoSetWeek, buildScoringWeeks, createInvite, createLeague, dropPlayer, effectivePlayoffTeams,
  finalizeDueWeeks, lineupFor, nhlToday, optimizeDay, processWaivers, rankedPlayerPool, readSettings, revokeInvite, roundRobin,
  saveDraftSetup, shuffle, splitSeason, startDraft, submitClaim, sundayOf, updateLeagueSettings, updateProfile, updateTeamBranding,
  weekScores, type AnyDb, type LineupPlayer,
} from "@nhl/league";
import { hashPassword } from "better-auth/crypto";
import { and, asc, eq, isNull } from "drizzle-orm";
import { SANDBOX_EMAIL_DOMAIN, SANDBOX_HOME_EMAIL, SANDBOX_PASSWORD } from "./config";
import { ACCENTS, FAKE_MANAGERS, FAKE_TEAMS, MIG_TEAMS } from "./fixtures";
import { autopickUntil, seededRandom, teamOf, type Random } from "./tools";

type Log = (s: string) => void;
interface User { id: string; name: string; email: string }

const DAY_MS = 86_400_000;
const at = (day: string, hourUtc = 18) => new Date(`${day}T${String(hourUtc).padStart(2, "0")}:00:00Z`);
const slug = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "");

async function createUsers(db: AnyDb, random: Random): Promise<{ mig: User; fakes: User[] }> {
  const hash = await hashPassword(SANDBOX_PASSWORD);
  const nhl = await db.select({ id: nhlTeams.id }).from(nhlTeams);
  const people = [{ name: "Mig", email: SANDBOX_HOME_EMAIL, tagline: "Sandbox commissioner." }, ...FAKE_MANAGERS.map((m) => ({ ...m, email: `${slug(m.name)}${SANDBOX_EMAIL_DOMAIN}` }))];
  const out: User[] = [];
  for (const [i, p] of people.entries()) {
    const id = crypto.randomUUID();
    await db.insert(users).values({ id, name: p.name, email: p.email, emailVerified: true });
    await db.insert(accounts).values({ id: crypto.randomUUID(), userId: id, accountId: id, providerId: "credential", password: hash });
    await updateProfile(db, id, {
      name: p.name,
      tagline: p.tagline,
      favoriteTeamId: nhl.length ? nhl[Math.floor(random() * nhl.length)]!.id : null,
      accentColor: ACCENTS[i % ACCENTS.length],
    });
    out.push({ id, name: p.name, email: p.email });
  }
  return { mig: out[0]!, fakes: out.slice(1) };
}

interface LeagueSpec {
  name: string;
  teams: number;
  commissioner: User;
  members: User[]; // other managers, in join order
  createdAt: Date;
  h2h?: { playoffTeams?: number };
}

/** Creates the league through the real create + invite + join flow. Returns the league id. */
async function buildLeague(db: AnyDb, spec: LeagueSpec, season: number, teamNames: () => [string, string, string], migTeam: () => string, mig: User) {
  const name = (u: User) => (u.id === mig.id ? [migTeam(), "MIG", "Testing everything."] as const : teamNames());
  const [cName, cAbbrev, cMotto] = name(spec.commissioner);
  const leagueId = await createLeague(db, spec.commissioner.id, { name: spec.name, teamName: cName, maxTeams: spec.teams, season }, spec.createdAt);
  if (spec.h2h) await updateLeagueSettings(db, leagueId, spec.commissioner.id, { settings: { h2h: spec.h2h } }, spec.createdAt);
  const invite = await createInvite(db, leagueId, spec.commissioner.id, { expiresInDays: null, maxUses: null }, spec.createdAt);
  const brand: [User, string, string][] = [[spec.commissioner, cAbbrev, cMotto]];
  for (const [i, m] of spec.members.entries()) {
    const [tName, abbrev, motto] = name(m);
    await acceptInvite(db, invite.token, m.id, tName, new Date(spec.createdAt.getTime() + (i + 1) * 3_600_000));
    brand.push([m, abbrev, motto]);
  }
  await revokeInvite(db, invite.id, spec.commissioner.id);
  for (const [u, abbrev, motto] of brand) {
    const team = await teamOf(db, leagueId, u.id);
    if (team) await updateTeamBranding(db, team.id, u.id, { name: team.name, abbrev, motto });
  }
  return leagueId;
}

/** Drafts the whole league at `start` (one pick every 40 seconds), which also builds the schedule. */
async function draftAll(db: AnyDb, leagueId: string, commish: User, start: Date, random: Random, pickSeconds: number | null = null) {
  await saveDraftSetup(db, leagueId, commish.id, { rounds: 17, pickSeconds, order: "random" }, random);
  await startDraft(db, leagueId, commish.id, start);
  let t = start.getTime();
  return autopickUntil(db, leagueId, null, { now: () => new Date((t += 40_000)), random });
}

/** Regular-season NHL game days for the season. */
async function gameDays(db: AnyDb, season: number) {
  const rows = await db.selectDistinct({ d: games.gameDate }).from(games).where(and(eq(games.season, season), eq(games.gameType, 2))).orderBy(asc(games.gameDate));
  return rows.map((r) => r.d);
}

/**
 * Replaces the schedule with a shortened season whose last week ends on `lastDay`, so playoffs
 * (or a finished season) can be tested in November.
 */
async function shortenSeason(db: AnyDb, leagueId: string, days: string[], lastDay: string, random: Random) {
  const [l] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
  const [w1] = await db.select().from(leagueWeeks).where(and(eq(leagueWeeks.leagueId, leagueId), eq(leagueWeeks.week, 1)));
  const teamIds = (await db.select({ id: fantasyTeams.id }).from(fantasyTeams).where(eq(fantasyTeams.leagueId, leagueId))).map((t) => t.id);
  const settings = readSettings(l!.settings);
  const h2h = { ...settings.h2h, playoffTeams: effectivePlayoffTeams(settings.h2h, teamIds.length) };
  const weeks = splitSeason(buildScoringWeeks(days.filter((d) => d <= lastDay), w1!.start), h2h);
  const regular = weeks.filter((w) => w.kind === "regular");
  const pairings = roundRobin(shuffle(teamIds, random), regular.length);
  await db.delete(matchups).where(eq(matchups.leagueId, leagueId));
  await db.delete(leagueWeeks).where(eq(leagueWeeks.leagueId, leagueId));
  await db.insert(leagueWeeks).values(weeks.map((w) => ({ leagueId, week: w.week, start: w.start, end: w.end, kind: w.kind })));
  await db.insert(matchups).values(
    regular.flatMap((w, i) => pairings[i]!.map((p) => ({ id: crypto.randomUUID(), leagueId, week: w.week, homeTeamId: p.home, awayTeamId: p.away, kind: "regular" }))),
  );
  return weeks;
}

async function activeRoster(db: AnyDb, leagueId: string, teamId: string) {
  const rows = await db.select({ playerId: rosterEntries.playerId }).from(rosterEntries).where(and(eq(rosterEntries.teamId, teamId), isNull(rosterEntries.releasedAt)));
  return rows.map((r) => r.playerId);
}

async function unavailable(db: AnyDb, leagueId: string) {
  const rostered = await db.select({ id: rosterEntries.playerId }).from(rosterEntries).where(and(eq(rosterEntries.leagueId, leagueId), isNull(rosterEntries.releasedAt)));
  const waived = await db.select({ id: playerWaivers.playerId }).from(playerWaivers).where(and(eq(playerWaivers.leagueId, leagueId), isNull(playerWaivers.processedAt)));
  return new Set([...rostered, ...waived].map((r) => r.id));
}

/**
 * In-season roster churn: every few days a fake manager swaps their weakest player for the best free agent
 * at that position, or claims someone off waivers. Ends with two players on waivers right now and
 * claims pending on them, so the waiver screens have something to show.
 */
async function simulateMoves(db: AnyDb, leagueId: string, managers: User[], from: string, now: Date, random: Random, log: Log) {
  let moves = 0, claims = 0;
  const today = nhlToday(now);
  const pick = <T>(xs: T[]) => xs[Math.floor(random() * xs.length)]!;
  const weakest = async (teamId: string, when: Date) => {
    const pool = await rankedPlayerPool(db, leagueId, when);
    const mine = new Set(await activeRoster(db, leagueId, teamId));
    return pool.filter((p) => mine.has(p.playerId) && p.position !== "G").sort((a, b) => a.fptsPerGame - b.fptsPerGame)[0] ?? null;
  };
  for (let d = addDaysIso(from, 4); d < addDaysIso(today, -2); d = addDaysIso(d, 2 + Math.floor(random() * 3))) {
    const when = at(d, 15 + Math.floor(random() * 6));
    const who = pick(managers);
    const team = await teamOf(db, leagueId, who.id);
    if (!team) continue;
    await processWaivers(db, leagueId, when);
    const drop = await weakest(team.id, when);
    if (!drop) continue;
    const onWaivers = await db
      .select({ playerId: playerWaivers.playerId, by: playerWaivers.droppedByTeamId })
      .from(playerWaivers)
      .where(and(eq(playerWaivers.leagueId, leagueId), isNull(playerWaivers.processedAt)));
    const claimable = onWaivers.filter((w) => w.by !== team.id);
    try {
      if (claimable.length && random() < 0.5) {
        await submitClaim(db, leagueId, who.id, pick(claimable).playerId, drop.playerId, when);
        claims++;
      } else {
        const taken = await unavailable(db, leagueId);
        const pool = await rankedPlayerPool(db, leagueId, when);
        const fa = pool.find((p) => !taken.has(p.playerId) && p.position === drop.position);
        if (!fa) continue;
        await addFreeAgent(db, leagueId, who.id, fa.playerId, drop.playerId, when);
        moves++;
      }
    } catch {
      // A move the rules refuse (roster full, player gone) is just skipped, as a real manager would.
    }
  }
  await processWaivers(db, leagueId, new Date(now.getTime() - DAY_MS));

  // Right now: two drops from yesterday still on waivers, with claims pending from other teams.
  const shuffled = shuffle(managers, random);
  for (const [dropper, claimer] of [[shuffled[0]!, shuffled[1]!], [shuffled[2]!, shuffled[3]!]] as const) {
    const team = await teamOf(db, leagueId, dropper.id);
    const claimTeam = await teamOf(db, leagueId, claimer.id);
    if (!team || !claimTeam) continue;
    const drop = await weakest(team.id, now);
    if (!drop) continue;
    const yesterday = new Date(now.getTime() - 20 * 3_600_000);
    await dropPlayer(db, leagueId, dropper.id, drop.playerId, yesterday);
    const taken = await unavailable(db, leagueId);
    const fa = (await rankedPlayerPool(db, leagueId, now)).find((p) => !taken.has(p.playerId) && p.position === drop.position);
    if (fa) await addFreeAgent(db, leagueId, dropper.id, fa.playerId, null, new Date(yesterday.getTime() + 60_000));
    const theirWorst = await weakest(claimTeam.id, now);
    await submitClaim(db, leagueId, claimer.id, drop.playerId, theirWorst?.playerId ?? null, new Date(now.getTime() - 2 * 3_600_000));
    claims++;
  }
  log(`    ${moves} free-agent moves, ${claims} waiver claims (2 still pending)`);
}

/**
 * Lineups for every past day of the season (each fake manager starts their best players who had a game),
 * then auto-set for the rest of this week. `skipTeamIds` keep whatever carries over, for you to set.
 */
async function fillLineups(db: AnyDb, leagueId: string, from: string, now: Date, skipUserIds: Set<string>) {
  const [l] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
  const slots = readSettings(l!.settings).roster;
  const teams = await db.select().from(fantasyTeams).where(eq(fantasyTeams.leagueId, leagueId));
  const ppg = new Map((await rankedPlayerPool(db, leagueId, now)).map((p) => [p.playerId, p.fptsPerGame]));
  const today = nhlToday(now);
  const elig = await positionMap(db);
  for (const team of teams) {
    for (let d = from; d < today; d = addDaysIso(d, 1)) {
      const { roster, assignments, rows, irOk } = await lineupFor(db, team.id, d, slots, now, elig);
      if (roster.length === 0) continue;
      const plays = new Set(rows.filter((r) => r.game).map((r) => r.playerId));
      const next = optimizeDay(roster as LineupPlayer[], assignments, slots, plays, new Set(), (id) => ppg.get(id) ?? 0, irOk);
      await db.delete(lineupEntries).where(and(eq(lineupEntries.teamId, team.id), eq(lineupEntries.day, d)));
      await db.insert(lineupEntries).values(next.map((a) => ({ leagueId, teamId: team.id, day: d, playerId: a.playerId, slot: a.slot })));
    }
    if (team.managerUserId && !skipUserIds.has(team.managerUserId)) await autoSetWeek(db, team.id, team.managerUserId, today, now);
  }
}

/** Scores and finalizes every finished week (advancing playoffs), and warms the current week. */
async function settleWeeks(db: AnyDb, leagueId: string, now: Date) {
  await finalizeDueWeeks(db, leagueId, now);
  const today = nhlToday(now);
  const [cur] = await db.select().from(leagueWeeks).where(and(eq(leagueWeeks.leagueId, leagueId), isNull(leagueWeeks.finalizedAt))).orderBy(asc(leagueWeeks.week)).limit(1);
  if (cur && cur.start <= today) await weekScores(db, leagueId, cur.week, now);
}

export interface SeedResult {
  users: number;
  leagues: { name: string; id: string; stage: string }[];
}

export async function seed(db: AnyDb, opts: { now?: Date; seed?: number; log?: Log } = {}): Promise<SeedResult> {
  const now = opts.now ?? new Date();
  const log = opts.log ?? (() => {});
  const random = seededRandom(opts.seed ?? 2026);
  const today = nhlToday(now);
  const season = seasonForDate(now);
  const days = await gameDays(db, season);
  if (days.length === 0) throw new Error(`No NHL schedule for ${season} in the sandbox. Run the reset (which copies it from the live data) or load the schedule first.`);
  const opening = days[0]!;
  if (opening >= today) throw new Error("The NHL season hasn't started yet, so there's nothing to play in the sandbox.");
  const preseason = at(addDaysIso(opening, -2), 20); // draft night before opening night

  log("  Creating fake managers…");
  const { mig, fakes } = await createUsers(db, random);
  let teamIdx = 0;
  const teamPool = shuffle(FAKE_TEAMS, random);
  const teamNames = () => teamPool[teamIdx++ % teamPool.length]!;
  let migIdx = 0;
  const migTeam = () => MIG_TEAMS[migIdx++ % MIG_TEAMS.length]!;
  const others = (n: number) => shuffle(fakes, random).slice(0, n);
  const result: SeedResult["leagues"] = [];
  const created = (days: number) => new Date(now.getTime() - days * DAY_MS);

  // 1. Open spots: still recruiting.
  log("  Open spots…");
  {
    const id = await buildLeague(db, { name: "Sandbox · Open spots", teams: 10, commissioner: mig, members: others(5), createdAt: created(3) }, season, teamNames, migTeam, mig);
    result.push({ name: "Sandbox · Open spots", id, stage: "setup, 6 of 10 teams" });
  }

  // 2. Draft day: full, draft set up, not started.
  log("  Draft day…");
  {
    const id = await buildLeague(db, { name: "Sandbox · Draft day", teams: 10, commissioner: mig, members: others(9), createdAt: created(6) }, season, teamNames, migTeam, mig);
    await saveDraftSetup(db, id, mig.id, { rounds: 17, pickSeconds: 60, order: "random" }, random);
    result.push({ name: "Sandbox · Draft day", id, stage: "setup, draft scheduled" });
  }

  // 3. Mid-draft: slow draft, you're on the clock in round 5.
  log("  Mid-draft…");
  {
    const id = await buildLeague(db, { name: "Sandbox · Mid-draft", teams: 10, commissioner: mig, members: others(9), createdAt: created(5) }, season, teamNames, migTeam, mig);
    const teams = await db.select({ id: fantasyTeams.id, manager: fantasyTeams.managerUserId }).from(fantasyTeams).where(eq(fantasyTeams.leagueId, id)).orderBy(asc(fantasyTeams.createdAt));
    const mine = teams.find((t) => t.manager === mig.id)!.id;
    const order = shuffle(teams.map((t) => t.id).filter((t) => t !== mine), random);
    order.splice(3, 0, mine);
    await saveDraftSetup(db, id, mig.id, { rounds: 17, pickSeconds: null, order });
    let t = now.getTime() - 2 * 3_600_000;
    await startDraft(db, id, mig.id, new Date(t));
    // Rounds 1-4 (Mig's picks too), then everyone up to Mig's round-5 pick.
    await autopickUntil(db, id, null, { now: () => new Date((t += 45_000)), random, max: 40 });
    await autopickUntil(db, id, mine, { now: () => new Date((t += 45_000)), random });
    result.push({ name: "Sandbox · Mid-draft", id, stage: "drafting, you're on the clock" });
  }

  // 4. Mid-season: the real schedule from opening night.
  log("  Mid-season (draft, moves, lineups, scores)…");
  {
    const members = others(11);
    const id = await buildLeague(db, { name: "Sandbox · Mid-season", teams: 12, commissioner: mig, members, createdAt: at(addDaysIso(opening, -20)) }, season, teamNames, migTeam, mig);
    await draftAll(db, id, mig, preseason, random);
    await simulateMoves(db, id, members, opening, now, random, log);
    await fillLineups(db, id, opening, now, new Set([mig.id]));
    await settleWeeks(db, id, now);
    result.push({ name: "Sandbox · Mid-season", id, stage: "active, regular season" });
  }

  // 5. Playoffs: a short season whose last week (the final) is this week.
  log("  Playoffs…");
  {
    const id = await buildLeague(db, { name: "Sandbox · Playoffs", teams: 8, commissioner: mig, members: others(7), createdAt: at(addDaysIso(opening, -15)), h2h: { playoffTeams: 4 } }, season, teamNames, migTeam, mig);
    await draftAll(db, id, mig, preseason, random);
    await shortenSeason(db, id, days, sundayOf(today), random);
    await fillLineups(db, id, opening, now, new Set([mig.id]));
    await settleWeeks(db, id, now);
    result.push({ name: "Sandbox · Playoffs", id, stage: "active, playoff final this week" });
  }

  // 6. Season over: finished last Sunday. A fake commissioner, so you see a plain member's view.
  log("  Season over…");
  {
    const [commish, ...rest] = others(5);
    const id = await buildLeague(db, { name: "Sandbox · Season over", teams: 6, commissioner: commish!, members: [...rest, mig], createdAt: at(addDaysIso(opening, -25)), h2h: { playoffTeams: 4 } }, season, teamNames, migTeam, mig);
    await draftAll(db, id, commish!, preseason, random);
    await shortenSeason(db, id, days, addDaysIso(sundayOf(today), -7), random);
    await fillLineups(db, id, opening, now, new Set());
    await settleWeeks(db, id, now);
    result.push({ name: "Sandbox · Season over", id, stage: "complete, champion crowned" });
  }

  return { users: fakes.length + 1, leagues: result };
}

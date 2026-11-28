/**
 * Draft use cases. All state changes lock the draft row, so simultaneous picks, clock expiries
 * and commissioner actions from several browsers (or phones) apply one at a time.
 */
import { draftPicks, drafts, fantasyTeams, goalieSeasonTable, leagueActivity, leagueMembers, leagues, players, rosterEntries, skaterSeasonTable, teams as nhlTeams } from "@nhl/db";
import { fantasyPoints, type ScoringRules } from "@nhl/stats";
import { goalieStatLine, skaterStatLine } from "./statLines";
import { and, asc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  chooseAutopick, draftableSpots, placePlayers, parseDraftOrder, parseDraftSetup, shuffle, slotFor, snakeSlots,
  type DraftStatus,
} from "./draft";
import { positionMap, withEligibility } from "./eligibilityService";
import { LeagueError } from "./errors";
import { addDaysIso } from "./schedule";
import { writeSchedule } from "./seasonService";
import { imageUrl } from "./profiles";
import { can, type LeagueRole } from "./permissions";
import { isoDay, scoringForDate } from "./scoring";
import { scoringHistory, type AnyDb } from "./service";
import { readSettings } from "./settings";

type Tx = Parameters<Parameters<AnyDb["transaction"]>[0]>[0];

async function memberRole(db: AnyDb | Tx, leagueId: string, userId: string): Promise<LeagueRole> {
  const [m] = await db.select({ role: leagueMembers.role }).from(leagueMembers).where(and(eq(leagueMembers.leagueId, leagueId), eq(leagueMembers.userId, userId)));
  if (!m) throw new LeagueError("not_found", "League not found.");
  return m.role as LeagueRole;
}

async function requireCommissioner(db: AnyDb | Tx, leagueId: string, userId: string) {
  const role = await memberRole(db, leagueId, userId);
  if (!can(role, "draft.manage")) throw new LeagueError("forbidden", "Only the commissioner can do that.");
}

async function leagueRow(db: AnyDb | Tx, leagueId: string) {
  const [l] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
  if (!l) throw new LeagueError("not_found", "League not found.");
  return { ...l, settings: readSettings(l.settings) };
}

async function leagueTeams(db: AnyDb | Tx, leagueId: string) {
  return db
    .select({ id: fantasyTeams.id, name: fantasyTeams.name, managerUserId: fantasyTeams.managerUserId, abbrev: fantasyTeams.abbrev, logoImageId: fantasyTeams.logoImageId })
    .from(fantasyTeams)
    .where(eq(fantasyTeams.leagueId, leagueId))
    .orderBy(asc(fantasyTeams.createdAt));
}

const deadlineFrom = (now: Date, seconds: number | null) => (seconds === null ? null : new Date(now.getTime() + seconds * 1000));

/* ----------------------------- player pool ----------------------------- */

export interface PoolPlayer {
  playerId: number;
  name: string;
  /** fantasy eligibility, e.g. "C" or "L/C" */
  position: string;
  team: string | null;
  gp: number;
  fpts: number;
  fptsPerGame: number;
  rank: number;
}

const poolCache = new Map<string, { at: number; rows: PoolPlayer[] }>();
const POOL_TTL_MS = 5 * 60_000;

/** Every NHL player who has played, ranked by this league's scoring (falls back to last season early on). */
export async function rankedPlayerPool(db: AnyDb, leagueId: string, now = new Date()): Promise<PoolPlayer[]> {
  const league = await leagueRow(db, leagueId);
  const scoring = scoringForDate(await scoringHistory(db, leagueId), isoDay(now));
  const key = `${leagueId}:${JSON.stringify(scoring?.rules ?? {})}`;
  const hit = poolCache.get(key);
  if (hit && now.getTime() - hit.at < POOL_TTL_MS) return hit.rows;

  const rules: ScoringRules = scoring?.rules ?? {};
  let season = league.season;
  let skaters = await skaterSeasonTable(db, season);
  if (skaters.length < 100) {
    season = league.season - 10001;
    skaters = await skaterSeasonTable(db, season);
  }
  const goalies = await goalieSeasonTable(db, season);
  const elig = await positionMap(db);
  const rows = [
    ...skaters.map((r) => ({ playerId: r.playerId, name: r.name, position: elig.get(r.playerId) ?? r.position, team: r.team ?? null, gp: r.gp, fpts: fantasyPoints(skaterStatLine(r), rules) })),
    ...goalies.map((r) => ({ playerId: r.playerId, name: r.name, position: "G" as const, team: r.team ?? null, gp: r.gp, fpts: fantasyPoints(goalieStatLine(r), rules) })),
  ]
    .sort((a, b) => b.fpts - a.fpts || b.gp - a.gp)
    .map((r, i) => ({ ...r, fptsPerGame: r.gp ? Math.round((r.fpts / r.gp) * 100) / 100 : 0, rank: i + 1 }));
  poolCache.set(key, { at: now.getTime(), rows });
  return rows;
}

/* ----------------------------- setup ----------------------------- */

export interface DraftSetupInput {
  rounds: number | string;
  pickSeconds: number | string | null;
  /** Team ids in first-round order, or "random". */
  order: string[] | "random";
}

export async function saveDraftSetup(db: AnyDb, leagueId: string, userId: string, input: DraftSetupInput, random = Math.random) {
  await requireCommissioner(db, leagueId, userId);
  const league = await leagueRow(db, leagueId);
  const { rounds, pickSeconds } = parseDraftSetup(input, league.settings.roster);
  const teamIds = (await leagueTeams(db, leagueId)).map((t) => t.id);
  const order = input.order === "random" ? shuffle(teamIds, random) : parseDraftOrder(input.order, teamIds);

  await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(drafts).where(eq(drafts.leagueId, leagueId)).for("update");
    if (existing && existing.status !== "scheduled") throw new LeagueError("invalid_input", "The draft has already started.");
    if (existing) {
      await tx.update(drafts).set({ rounds, pickSeconds, draftOrder: order, updatedAt: new Date() }).where(eq(drafts.id, existing.id));
    } else {
      await tx.insert(drafts).values({ id: crypto.randomUUID(), leagueId, rounds, pickSeconds, draftOrder: order });
    }
  });
}

/* ----------------------------- state ----------------------------- */

/** The live draft as one snapshot (cheap enough to poll every few seconds). Applies any expired pick clocks first. */
export async function getDraftState(db: AnyDb, leagueId: string, userId: string, now = new Date()) {
  const role = await memberRole(db, leagueId, userId);
  await processExpiredPicks(db, leagueId, now);
  const league = await leagueRow(db, leagueId);
  const teams = await leagueTeams(db, leagueId);
  const [draft] = await db.select().from(drafts).where(eq(drafts.leagueId, leagueId));

  const teamName = new Map(teams.map((t) => [t.id, t.name]));
  const myTeam = teams.find((t) => t.managerUserId === userId) ?? null;
  const base = {
    league: { id: league.id, name: league.name, status: league.status, roster: league.settings.roster },
    teams: teams.map((t) => ({ id: t.id, name: t.name, abbrev: t.abbrev, logoUrl: imageUrl(t.logoImageId), mine: t.id === myTeam?.id })),
    myTeamId: myTeam?.id ?? null,
    isCommissioner: can(role, "draft.manage"),
    serverNow: now.toISOString(),
    maxRounds: draftableSpots(league.settings.roster),
  };
  if (!draft) return { ...base, draft: null, picks: [], currentPick: null, isMyTurn: false };

  const original = alias(fantasyTeams, "original_team");
  const picks = await db
    .select({
      overall: draftPicks.overall,
      round: draftPicks.round,
      pickInRound: draftPicks.pickInRound,
      teamId: draftPicks.teamId,
      originalTeamId: draftPicks.originalTeamId,
      originalTeamName: original.name,
      playerId: draftPicks.playerId,
      playerName: sql<string | null>`${players.firstName} || ' ' || ${players.lastName}`,
      playerPosition: players.position,
      playerTeam: nhlTeams.abbrev,
      auto: draftPicks.auto,
      madeAt: draftPicks.madeAt,
    })
    .from(draftPicks)
    .innerJoin(original, eq(original.id, draftPicks.originalTeamId))
    .leftJoin(players, eq(players.id, draftPicks.playerId))
    .leftJoin(nhlTeams, eq(nhlTeams.id, players.currentTeamId))
    .where(eq(draftPicks.draftId, draft.id))
    .orderBy(asc(draftPicks.overall));

  const elig = await positionMap(db);
  for (const p of picks) if (p.playerId !== null && elig.has(p.playerId)) p.playerPosition = elig.get(p.playerId)!;
  const current = picks.find((p) => p.playerId === null) ?? null;
  return {
    ...base,
    draft: {
      id: draft.id,
      status: draft.status as DraftStatus,
      rounds: draft.rounds,
      pickSeconds: draft.pickSeconds,
      order: (draft.draftOrder as string[]).map((id) => ({ id, name: teamName.get(id) ?? "?", logoUrl: imageUrl(teams.find((t) => t.id === id)?.logoImageId) })),
      deadline: draft.currentDeadline?.toISOString() ?? null,
      pausedRemainingMs: draft.pausedRemainingMs,
    },
    picks: picks.map((p) => ({ ...p, teamName: teamName.get(p.teamId) ?? "?", madeAt: p.madeAt?.toISOString() ?? null })),
    currentPick: current ? { overall: current.overall, round: current.round, pickInRound: current.pickInRound, teamId: current.teamId, teamName: teamName.get(current.teamId) ?? "?" } : null,
    isMyTurn: draft.status === "in_progress" && !!current && current.teamId === myTeam?.id,
  };
}
export type DraftState = Awaited<ReturnType<typeof getDraftState>>;

/* ----------------------------- running the draft ----------------------------- */

export async function startDraft(db: AnyDb, leagueId: string, userId: string, now = new Date()) {
  await requireCommissioner(db, leagueId, userId);
  await db.transaction(async (tx) => {
    const [draft] = await tx.select().from(drafts).where(eq(drafts.leagueId, leagueId)).for("update");
    if (!draft) throw new LeagueError("invalid_input", "Set up the draft first.");
    if (draft.status !== "scheduled") throw new LeagueError("invalid_input", "The draft has already started.");
    const teamIds = (await leagueTeams(tx, leagueId)).map((t) => t.id);
    if (teamIds.length < 2) throw new LeagueError("invalid_input", "You need at least two teams to draft.");
    // Teams that joined after the order was saved go to the end.
    const saved = (draft.draftOrder as string[]).filter((id) => teamIds.includes(id));
    const order = [...saved, ...teamIds.filter((id) => !saved.includes(id))];
    const slots = snakeSlots(order, draft.rounds);
    await tx.insert(draftPicks).values(slots.map((s) => ({ draftId: draft.id, ...s, originalTeamId: s.teamId })));
    await tx
      .update(drafts)
      .set({ status: "in_progress", draftOrder: order, startedAt: now, currentDeadline: deadlineFrom(now, draft.pickSeconds), updatedAt: now })
      .where(eq(drafts.id, draft.id));
    await tx.update(leagues).set({ status: "drafting", updatedAt: now }).where(eq(leagues.id, leagueId));
    await tx.insert(leagueActivity).values({ leagueId, actorUserId: userId, type: "draft.started", payload: { order, rounds: draft.rounds } });
  });
}

async function teamPositions(db: AnyDb | Tx, leagueId: string, teamId: string, elig: Map<number, string>): Promise<string[]> {
  const rows = await db
    .select({ playerId: players.id, position: players.position })
    .from(rosterEntries)
    .innerJoin(players, eq(players.id, rosterEntries.playerId))
    .where(and(eq(rosterEntries.leagueId, leagueId), eq(rosterEntries.teamId, teamId), isNull(rosterEntries.releasedAt)))
    .orderBy(asc(rosterEntries.acquiredAt), asc(rosterEntries.id));
  return rows.map((r) => elig.get(r.playerId) ?? r.position);
}

/** Records the pick for the current slot. Caller holds the draft row lock. */
async function applyPick(
  tx: Tx,
  draft: typeof drafts.$inferSelect,
  leagueId: string,
  playerId: number,
  actor: { userId: string | null; auto: boolean },
  now: Date,
  elig: Map<number, string>,
) {
  const [slot] = await tx
    .select()
    .from(draftPicks)
    .where(and(eq(draftPicks.draftId, draft.id), isNull(draftPicks.playerId)))
    .orderBy(asc(draftPicks.overall))
    .limit(1);
  if (!slot) throw new LeagueError("invalid_input", "The draft is over.");

  const [player] = await tx.select({ id: players.id, position: players.position, firstName: players.firstName, lastName: players.lastName }).from(players).where(eq(players.id, playerId));
  if (!player) throw new LeagueError("invalid_input", "Player not found.");
  const [taken] = await tx
    .select({ id: rosterEntries.id })
    .from(rosterEntries)
    .where(and(eq(rosterEntries.leagueId, leagueId), eq(rosterEntries.playerId, playerId), isNull(rosterEntries.releasedAt)));
  if (taken) throw new LeagueError("invalid_input", `${player.firstName} ${player.lastName} has already been drafted.`);

  const league = await leagueRow(tx, leagueId);
  const current = await teamPositions(tx, leagueId, slot.teamId, elig);
  if (!slotFor(league.settings.roster, current, elig.get(player.id) ?? player.position)) {
    throw new LeagueError("invalid_input", "That team has no roster spot left for this position.");
  }

  await tx
    .update(draftPicks)
    .set({ playerId, madeBy: actor.userId, auto: actor.auto, madeAt: now })
    .where(and(eq(draftPicks.draftId, draft.id), eq(draftPicks.overall, slot.overall)));
  await tx.insert(rosterEntries).values({ leagueId, teamId: slot.teamId, playerId, acquiredVia: "draft", acquiredAt: now });
  await tx.insert(leagueActivity).values({
    leagueId, actorUserId: actor.userId, type: "draft.pick",
    payload: { overall: slot.overall, teamId: slot.teamId, playerId, auto: actor.auto },
  });

  const [{ left }] = (await tx
    .select({ left: sql<number>`count(*)::int` })
    .from(draftPicks)
    .where(and(eq(draftPicks.draftId, draft.id), isNull(draftPicks.playerId)))) as [{ left: number }];
  if (left === 0) {
    await tx.update(drafts).set({ status: "complete", completedAt: now, currentDeadline: null, updatedAt: now }).where(eq(drafts.id, draft.id));
    await tx.update(leagues).set({ status: "active", updatedAt: now }).where(eq(leagues.id, leagueId));
    // Initial waiver order: reverse of the first-round order (last pick gets first claim).
    const reversed = [...(draft.draftOrder as string[])].reverse();
    for (const [i, teamId] of reversed.entries()) {
      await tx.update(fantasyTeams).set({ waiverPriority: i + 1 }).where(eq(fantasyTeams.id, teamId));
    }
    await tx.insert(leagueActivity).values({ leagueId, actorUserId: null, type: "draft.completed", payload: null });
    // Build the head-to-head schedule straight away (week 1 starts tomorrow). If the NHL schedule
    // isn't loaded, the commissioner can build it later from the schedule page.
    try {
      const res = await writeSchedule(tx, leagueId, addDaysIso(isoDay(now), 1));
      await tx.insert(leagueActivity).values({ leagueId, actorUserId: null, type: "season.schedule_generated", payload: { automatic: true, ...res } });
    } catch (e) {
      if (!(e instanceof LeagueError)) throw e;
      await tx.insert(leagueActivity).values({ leagueId, actorUserId: null, type: "season.schedule_pending", payload: { reason: e.message } });
    }
  } else {
    await tx.update(drafts).set({ currentDeadline: deadlineFrom(now, draft.pickSeconds), updatedAt: now }).where(eq(drafts.id, draft.id));
  }
  return slot;
}

/** A manager picks for their own team on the clock; the commissioner may pick for any team. */
export async function makePick(db: AnyDb, leagueId: string, userId: string, playerId: number, now = new Date()) {
  const role = await memberRole(db, leagueId, userId);
  await processExpiredPicks(db, leagueId, now);
  const elig = await positionMap(db);
  return db.transaction(async (tx) => {
    const [draft] = await tx.select().from(drafts).where(eq(drafts.leagueId, leagueId)).for("update");
    if (!draft || draft.status !== "in_progress") throw new LeagueError("invalid_input", draft?.status === "paused" ? "The draft is paused." : "The draft isn't running.");
    const [slot] = await tx
      .select({ teamId: draftPicks.teamId })
      .from(draftPicks)
      .where(and(eq(draftPicks.draftId, draft.id), isNull(draftPicks.playerId)))
      .orderBy(asc(draftPicks.overall))
      .limit(1);
    if (!slot) throw new LeagueError("invalid_input", "The draft is over.");
    const [team] = await tx.select({ managerUserId: fantasyTeams.managerUserId }).from(fantasyTeams).where(eq(fantasyTeams.id, slot.teamId));
    if (team?.managerUserId !== userId && !can(role, "draft.manage")) throw new LeagueError("forbidden", "It isn't your turn.");
    return applyPick(tx, draft, leagueId, playerId, { userId, auto: false }, now, elig);
  });
}

/** Autopicks for every slot whose clock ran out. Safe to call often; it does nothing when no clock expired. */
export async function processExpiredPicks(db: AnyDb, leagueId: string, now = new Date()) {
  const [peek] = await db.select({ status: drafts.status, deadline: drafts.currentDeadline }).from(drafts).where(eq(drafts.leagueId, leagueId));
  if (!peek || peek.status !== "in_progress" || !peek.deadline || peek.deadline > now) return 0;

  const pool = await rankedPlayerPool(db, leagueId, now);
  const elig = await positionMap(db);
  return db.transaction(async (tx) => {
    let made = 0;
    for (;;) {
      const [draft] = await tx.select().from(drafts).where(eq(drafts.leagueId, leagueId)).for("update");
      if (!draft || draft.status !== "in_progress" || !draft.currentDeadline || draft.currentDeadline > now) return made;
      // Each missed pick is timed from the previous deadline, so a long absence catches up in order.
      const pickTime = draft.currentDeadline;
      const [slot] = await tx
        .select({ teamId: draftPicks.teamId })
        .from(draftPicks)
        .where(and(eq(draftPicks.draftId, draft.id), isNull(draftPicks.playerId)))
        .orderBy(asc(draftPicks.overall))
        .limit(1);
      if (!slot) return made;
      const taken = new Set(
        (await tx.select({ id: rosterEntries.playerId }).from(rosterEntries).where(and(eq(rosterEntries.leagueId, leagueId), isNull(rosterEntries.releasedAt)))).map((r) => r.id),
      );
      const league = await leagueRow(tx, leagueId);
      const choice = chooseAutopick(pool.filter((p) => !taken.has(p.playerId)), league.settings.roster, await teamPositions(tx, leagueId, slot.teamId, elig));
      if (!choice) throw new LeagueError("invalid_input", "No eligible players left to autopick.");
      await applyPick(tx, draft, leagueId, choice.playerId, { userId: null, auto: true }, pickTime, elig);
      made++;
    }
  });
}

export async function pauseDraft(db: AnyDb, leagueId: string, userId: string, now = new Date()) {
  await requireCommissioner(db, leagueId, userId);
  await processExpiredPicks(db, leagueId, now);
  await db.transaction(async (tx) => {
    const [d] = await tx.select().from(drafts).where(eq(drafts.leagueId, leagueId)).for("update");
    if (!d || d.status !== "in_progress") throw new LeagueError("invalid_input", "The draft isn't running.");
    const remaining = d.currentDeadline ? Math.max(0, d.currentDeadline.getTime() - now.getTime()) : null;
    await tx.update(drafts).set({ status: "paused", pausedRemainingMs: remaining, currentDeadline: null, updatedAt: now }).where(eq(drafts.id, d.id));
    await tx.insert(leagueActivity).values({ leagueId, actorUserId: userId, type: "draft.paused", payload: null });
  });
}

export async function resumeDraft(db: AnyDb, leagueId: string, userId: string, now = new Date()) {
  await requireCommissioner(db, leagueId, userId);
  await db.transaction(async (tx) => {
    const [d] = await tx.select().from(drafts).where(eq(drafts.leagueId, leagueId)).for("update");
    if (!d || d.status !== "paused") throw new LeagueError("invalid_input", "The draft isn't paused.");
    const deadline = d.pickSeconds === null ? null : new Date(now.getTime() + Math.max(d.pausedRemainingMs ?? 0, 10_000));
    await tx.update(drafts).set({ status: "in_progress", pausedRemainingMs: null, currentDeadline: deadline, updatedAt: now }).where(eq(drafts.id, d.id));
    await tx.insert(leagueActivity).values({ leagueId, actorUserId: userId, type: "draft.resumed", payload: null });
  });
}

/** Takes back the most recent pick: the player returns to the pool and that team is on the clock again. */
export async function undoLastPick(db: AnyDb, leagueId: string, userId: string, now = new Date()) {
  await requireCommissioner(db, leagueId, userId);
  await db.transaction(async (tx) => {
    const [d] = await tx.select().from(drafts).where(eq(drafts.leagueId, leagueId)).for("update");
    if (!d || d.status === "scheduled") throw new LeagueError("invalid_input", "No picks to undo.");
    const [last] = await tx
      .select()
      .from(draftPicks)
      .where(and(eq(draftPicks.draftId, d.id), isNotNull(draftPicks.playerId)))
      .orderBy(sql`${draftPicks.overall} desc`)
      .limit(1);
    if (!last) throw new LeagueError("invalid_input", "No picks to undo.");
    await tx
      .delete(rosterEntries)
      .where(and(eq(rosterEntries.leagueId, leagueId), eq(rosterEntries.playerId, last.playerId!), eq(rosterEntries.acquiredVia, "draft"), isNull(rosterEntries.releasedAt)));
    await tx.update(draftPicks).set({ playerId: null, madeBy: null, auto: false, madeAt: null }).where(and(eq(draftPicks.draftId, d.id), eq(draftPicks.overall, last.overall)));
    const status = d.status === "paused" ? "paused" : "in_progress";
    await tx
      .update(drafts)
      .set({
        status,
        completedAt: null,
        currentDeadline: status === "paused" ? null : deadlineFrom(now, d.pickSeconds),
        pausedRemainingMs: status === "paused" && d.pickSeconds !== null ? d.pickSeconds * 1000 : null,
        updatedAt: now,
      })
      .where(eq(drafts.id, d.id));
    if (d.status === "complete") await tx.update(leagues).set({ status: "drafting", updatedAt: now }).where(eq(leagues.id, leagueId));
    await tx.insert(leagueActivity).values({ leagueId, actorUserId: userId, type: "draft.pick_undone", payload: { overall: last.overall, playerId: last.playerId } });
  });
}

/* ----------------------------- rosters ----------------------------- */

/** A team's current players, placed into roster slots in the order they were acquired. */
export async function teamRoster(db: AnyDb, teamId: string, userId: string) {
  const [team] = await db.select().from(fantasyTeams).where(eq(fantasyTeams.id, teamId));
  if (!team) throw new LeagueError("not_found", "Team not found.");
  const role = await memberRole(db, team.leagueId, userId);
  const league = await leagueRow(db, team.leagueId);
  const rows = await db
    .select({
      playerId: players.id,
      name: sql<string>`${players.firstName} || ' ' || ${players.lastName}`,
      position: players.position,
      team: nhlTeams.abbrev,
      acquiredVia: rosterEntries.acquiredVia,
      acquiredAt: rosterEntries.acquiredAt,
    })
    .from(rosterEntries)
    .innerJoin(players, eq(players.id, rosterEntries.playerId))
    .leftJoin(nhlTeams, eq(nhlTeams.id, players.currentTeamId))
    .where(and(eq(rosterEntries.teamId, teamId), isNull(rosterEntries.releasedAt)))
    .orderBy(asc(rosterEntries.acquiredAt), asc(rosterEntries.id))
    .then((r) => withEligibility(db, r));
  const { placed } = placePlayers(league.settings.roster, rows.map((r) => r.position));
  return {
    team: { id: team.id, name: team.name, leagueId: team.leagueId, managerUserId: team.managerUserId, abbrev: team.abbrev, motto: team.motto, logoUrl: imageUrl(team.logoImageId) },
    // Only a team's own manager may change it; nobody edits someone else's team.
    canEdit: team.managerUserId === userId && can(role, "team.rename_own"),
    league: { id: league.id, name: league.name, status: league.status, roster: league.settings.roster, waiverDays: league.settings.waivers.periodDays },
    players: rows.map((r, i) => ({ ...r, slot: placed[i] ?? null })),
  };
}

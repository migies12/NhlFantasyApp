/**
 * In-season roster moves: free-agent adds, drops and waiver claims.
 * Every move locks the league row, so moves within one league apply one at a time.
 * Waivers settle lazily (whenever anyone loads league data) and can also be run from a scheduled job.
 */
import { fantasyTeams, leagueActivity, leagueMembers, leagues, playerWaivers, players, rosterEntries, teams as nhlTeams, waiverClaims } from "@nhl/db";
import { and, asc, desc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { slotFor } from "./draft";
import { positionMap, withEligibility } from "./eligibilityService";
import { rankedPlayerPool } from "./draftService";
import { LeagueError } from "./errors";
import { can, type LeagueRole } from "./permissions";
import type { AnyDb } from "./service";
import { readSettings } from "./settings";

type Tx = Parameters<Parameters<AnyDb["transaction"]>[0]>[0];
type Q = AnyDb | Tx;

const DAY_MS = 86_400_000;

async function myTeam(db: Q, leagueId: string, userId: string) {
  const [m] = await db.select({ role: leagueMembers.role }).from(leagueMembers).where(and(eq(leagueMembers.leagueId, leagueId), eq(leagueMembers.userId, userId)));
  if (!m) throw new LeagueError("not_found", "League not found.");
  const [team] = await db.select().from(fantasyTeams).where(and(eq(fantasyTeams.leagueId, leagueId), eq(fantasyTeams.managerUserId, userId)));
  return { role: m.role as LeagueRole, team: team ?? null };
}

/** Locks the league for a roster move and checks the season is live. */
async function lockActiveLeague(tx: Tx, leagueId: string) {
  const [l] = await tx.select().from(leagues).where(eq(leagues.id, leagueId)).for("update");
  if (!l) throw new LeagueError("not_found", "League not found.");
  if (l.status !== "active") throw new LeagueError("invalid_input", "Adds, drops and claims open once the draft is complete.");
  return { ...l, settings: readSettings(l.settings) };
}

async function activeEntry(db: Q, leagueId: string, playerId: number) {
  const [e] = await db
    .select()
    .from(rosterEntries)
    .where(and(eq(rosterEntries.leagueId, leagueId), eq(rosterEntries.playerId, playerId), isNull(rosterEntries.releasedAt)));
  return e ?? null;
}

async function openWaiver(db: Q, leagueId: string, playerId: number) {
  const [w] = await db
    .select()
    .from(playerWaivers)
    .where(and(eq(playerWaivers.leagueId, leagueId), eq(playerWaivers.playerId, playerId), isNull(playerWaivers.processedAt)));
  return w ?? null;
}

async function playerRow(db: Q, playerId: number) {
  const [p] = await db.select().from(players).where(eq(players.id, playerId));
  if (!p) throw new LeagueError("invalid_input", "Player not found.");
  return p;
}

const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;

/** Checks the player fits on the team once `dropPlayerId` (if any) is gone. Returns null when OK, else a reason. */
async function rosterProblem(db: Q, league: { id: string; settings: ReturnType<typeof readSettings> }, teamId: string, add: { id: number; position: string }, dropPlayerId: number | null, elig: Map<number, string>) {
  const rows = await db
    .select({ playerId: rosterEntries.playerId, position: players.position })
    .from(rosterEntries)
    .innerJoin(players, eq(players.id, rosterEntries.playerId))
    .where(and(eq(rosterEntries.teamId, teamId), isNull(rosterEntries.releasedAt)))
    .orderBy(asc(rosterEntries.acquiredAt), asc(rosterEntries.id));
  if (dropPlayerId !== null && !rows.some((r) => r.playerId === dropPlayerId)) return "The player to drop is no longer on the roster.";
  const kept = rows.filter((r) => r.playerId !== dropPlayerId).map((r) => elig.get(r.playerId) ?? r.position);
  return slotFor(league.settings.roster, kept, elig.get(add.id) ?? add.position) ? null : "No roster spot for this position. Choose a player to drop.";
}

/** Releases a player from a team and, if the league uses waivers, puts the player on them. */
export async function release(tx: Tx, league: { id: string; settings: ReturnType<typeof readSettings> }, teamId: string, playerId: number, actorUserId: string | null, now: Date) {
  const entry = await activeEntry(tx, league.id, playerId);
  if (!entry || entry.teamId !== teamId) throw new LeagueError("invalid_input", "That player isn't on your roster.");
  await tx.update(rosterEntries).set({ releasedAt: now }).where(eq(rosterEntries.id, entry.id));
  const days = league.settings.waivers.periodDays;
  if (days > 0) {
    await tx.insert(playerWaivers).values({ leagueId: league.id, playerId, droppedByTeamId: teamId, placedAt: now, clearsAt: new Date(now.getTime() + days * DAY_MS) });
  }
  await tx.insert(leagueActivity).values({ leagueId: league.id, actorUserId, type: "roster.drop", payload: { teamId, playerId, waiverDays: days } });
}

/* ----------------------------- moves ----------------------------- */

export async function dropPlayer(db: AnyDb, leagueId: string, userId: string, playerId: number, now = new Date()) {
  const { team } = await myTeam(db, leagueId, userId);
  if (!team) throw new LeagueError("forbidden", "You don't manage a team in this league.");
  await db.transaction(async (tx) => {
    const league = await lockActiveLeague(tx, leagueId);
    await release(tx, league, team.id, playerId, userId, now);
  });
}

export async function addFreeAgent(db: AnyDb, leagueId: string, userId: string, playerId: number, dropPlayerId: number | null = null, now = new Date()) {
  await processWaivers(db, leagueId, now);
  const { team } = await myTeam(db, leagueId, userId);
  if (!team) throw new LeagueError("forbidden", "You don't manage a team in this league.");
  const elig = await positionMap(db);
  await db.transaction(async (tx) => {
    const league = await lockActiveLeague(tx, leagueId);
    const p = await playerRow(tx, playerId);
    if (await activeEntry(tx, leagueId, playerId)) throw new LeagueError("invalid_input", `${fullName(p)} is already on a team.`);
    if (await openWaiver(tx, leagueId, playerId)) throw new LeagueError("invalid_input", `${fullName(p)} is on waivers. Put in a claim instead.`);
    const problem = await rosterProblem(tx, league, team.id, p, dropPlayerId, elig);
    if (problem) throw new LeagueError("invalid_input", problem);
    if (dropPlayerId !== null) await release(tx, league, team.id, dropPlayerId, userId, now);
    await tx.insert(rosterEntries).values({ leagueId, teamId: team.id, playerId, acquiredVia: "free_agent", acquiredAt: now });
    await tx.insert(leagueActivity).values({ leagueId, actorUserId: userId, type: "roster.add", payload: { teamId: team.id, playerId, dropPlayerId } });
  });
}

export async function submitClaim(db: AnyDb, leagueId: string, userId: string, playerId: number, dropPlayerId: number | null = null, now = new Date()) {
  await processWaivers(db, leagueId, now);
  const { team } = await myTeam(db, leagueId, userId);
  if (!team) throw new LeagueError("forbidden", "You don't manage a team in this league.");
  return db.transaction(async (tx) => {
    const league = await lockActiveLeague(tx, leagueId);
    const p = await playerRow(tx, playerId);
    if (!(await openWaiver(tx, leagueId, playerId))) throw new LeagueError("invalid_input", `${fullName(p)} isn't on waivers.`);
    if (dropPlayerId !== null && (await activeEntry(tx, leagueId, dropPlayerId))?.teamId !== team.id) {
      throw new LeagueError("invalid_input", "The player to drop isn't on your roster.");
    }
    const [dupe] = await tx.select({ id: waiverClaims.id }).from(waiverClaims).where(and(eq(waiverClaims.teamId, team.id), eq(waiverClaims.playerId, playerId), eq(waiverClaims.status, "pending")));
    if (dupe) throw new LeagueError("invalid_input", `You already have a claim in for ${fullName(p)}.`);
    const id = crypto.randomUUID();
    await tx.insert(waiverClaims).values({ id, leagueId, teamId: team.id, playerId, dropPlayerId, createdBy: userId, createdAt: now });
    return { id };
  });
}

export async function cancelClaim(db: AnyDb, claimId: string, userId: string) {
  const [c] = await db.select().from(waiverClaims).where(eq(waiverClaims.id, claimId));
  if (!c) throw new LeagueError("not_found", "Claim not found.");
  const { team } = await myTeam(db, c.leagueId, userId);
  if (c.teamId !== team?.id) throw new LeagueError("forbidden", "That isn't your claim.");
  if (c.status !== "pending") throw new LeagueError("invalid_input", "That claim was already processed.");
  await db.update(waiverClaims).set({ status: "cancelled", processedAt: new Date() }).where(eq(waiverClaims.id, claimId));
}

/* ----------------------------- settling waivers ----------------------------- */

/**
 * Settles every waiver period that has ended: the highest-priority valid claim wins,
 * that team moves to the back of the waiver order, and the rest lose. Returns how many players were awarded.
 */
export async function processWaivers(db: AnyDb, leagueId: string, now = new Date()) {
  const [due] = await db
    .select({ id: playerWaivers.id })
    .from(playerWaivers)
    .where(and(eq(playerWaivers.leagueId, leagueId), isNull(playerWaivers.processedAt), lte(playerWaivers.clearsAt, now)))
    .limit(1);
  if (!due) return 0;

  const elig = await positionMap(db);
  return db.transaction(async (tx) => {
    const [l] = await tx.select().from(leagues).where(eq(leagues.id, leagueId)).for("update");
    if (!l) return 0;
    const league = { ...l, settings: readSettings(l.settings) };
    const rows = await tx
      .select()
      .from(playerWaivers)
      .where(and(eq(playerWaivers.leagueId, leagueId), isNull(playerWaivers.processedAt), lte(playerWaivers.clearsAt, now)))
      .orderBy(asc(playerWaivers.clearsAt), asc(playerWaivers.id));
    let awarded = 0;
    for (const w of rows) {
      const claims = await tx
        .select({ claim: waiverClaims, priority: fantasyTeams.waiverPriority })
        .from(waiverClaims)
        .innerJoin(fantasyTeams, eq(fantasyTeams.id, waiverClaims.teamId))
        .where(and(eq(waiverClaims.leagueId, leagueId), eq(waiverClaims.playerId, w.playerId), eq(waiverClaims.status, "pending")))
        .orderBy(sql`${fantasyTeams.waiverPriority} asc nulls last`, asc(waiverClaims.createdAt));
      const p = await playerRow(tx, w.playerId);
      let winner: string | null = null;
      for (const { claim } of claims) {
        if (winner) {
          await tx.update(waiverClaims).set({ status: "lost", note: "Another team was ahead in the waiver order.", processedAt: now }).where(eq(waiverClaims.id, claim.id));
          continue;
        }
        const problem = await rosterProblem(tx, league, claim.teamId, p, claim.dropPlayerId, elig);
        if (problem) {
          await tx.update(waiverClaims).set({ status: "failed", note: problem, processedAt: now }).where(eq(waiverClaims.id, claim.id));
          continue;
        }
        if (claim.dropPlayerId !== null) await release(tx, league, claim.teamId, claim.dropPlayerId, claim.createdBy, now);
        await tx.insert(rosterEntries).values({ leagueId, teamId: claim.teamId, playerId: w.playerId, acquiredVia: "waiver", acquiredAt: now });
        await tx.update(waiverClaims).set({ status: "won", processedAt: now }).where(eq(waiverClaims.id, claim.id));
        await moveToBackOfLine(tx, leagueId, claim.teamId);
        await tx.insert(leagueActivity).values({ leagueId, actorUserId: claim.createdBy, type: "waiver.won", payload: { teamId: claim.teamId, playerId: w.playerId, dropPlayerId: claim.dropPlayerId } });
        winner = claim.teamId;
        awarded++;
      }
      await tx.update(playerWaivers).set({ processedAt: now }).where(eq(playerWaivers.id, w.id));
    }
    return awarded;
  });
}

async function moveToBackOfLine(tx: Tx, leagueId: string, teamId: string) {
  const order = await tx
    .select({ id: fantasyTeams.id })
    .from(fantasyTeams)
    .where(eq(fantasyTeams.leagueId, leagueId))
    .orderBy(sql`${fantasyTeams.waiverPriority} asc nulls last`, asc(fantasyTeams.createdAt));
  const next = [...order.map((t) => t.id).filter((id) => id !== teamId), teamId];
  for (const [i, id] of next.entries()) await tx.update(fantasyTeams).set({ waiverPriority: i + 1 }).where(eq(fantasyTeams.id, id));
}

/* ----------------------------- reads ----------------------------- */

export type PlayerAvailability =
  | { kind: "free_agent" }
  | { kind: "waivers"; clearsAt: string }
  | { kind: "rostered"; teamId: string; teamName: string };

/** The league's player list: everyone ranked by league scoring, with who has them. */
export async function leaguePlayers(db: AnyDb, leagueId: string, userId: string, now = new Date()) {
  const { team } = await myTeam(db, leagueId, userId);
  await processWaivers(db, leagueId, now);
  const pool = await rankedPlayerPool(db, leagueId, now);
  const rostered = await db
    .select({ playerId: rosterEntries.playerId, teamId: rosterEntries.teamId, teamName: fantasyTeams.name })
    .from(rosterEntries)
    .innerJoin(fantasyTeams, eq(fantasyTeams.id, rosterEntries.teamId))
    .where(and(eq(rosterEntries.leagueId, leagueId), isNull(rosterEntries.releasedAt)));
  const waivers = await db
    .select({ playerId: playerWaivers.playerId, clearsAt: playerWaivers.clearsAt })
    .from(playerWaivers)
    .where(and(eq(playerWaivers.leagueId, leagueId), isNull(playerWaivers.processedAt)));
  const byPlayer = new Map<number, PlayerAvailability>();
  for (const r of rostered) byPlayer.set(r.playerId, { kind: "rostered", teamId: r.teamId, teamName: r.teamName });
  for (const w of waivers) byPlayer.set(w.playerId, { kind: "waivers", clearsAt: w.clearsAt.toISOString() });
  const [l] = await db.select({ status: leagues.status }).from(leagues).where(eq(leagues.id, leagueId));
  return {
    myTeamId: team?.id ?? null,
    movesOpen: l?.status === "active",
    players: pool.map((p) => ({ ...p, availability: byPlayer.get(p.playerId) ?? ({ kind: "free_agent" } as PlayerAvailability) })),
  };
}

/** Waiver order, open waivers, my claims and recent moves. */
export async function waiverOverview(db: AnyDb, leagueId: string, userId: string, now = new Date()) {
  const { team } = await myTeam(db, leagueId, userId);
  await processWaivers(db, leagueId, now);
  const [l] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
  const order = await db
    .select({ id: fantasyTeams.id, name: fantasyTeams.name, priority: fantasyTeams.waiverPriority })
    .from(fantasyTeams)
    .where(eq(fantasyTeams.leagueId, leagueId))
    .orderBy(sql`${fantasyTeams.waiverPriority} asc nulls last`, asc(fantasyTeams.createdAt));
  const open = await db
    .select({ playerId: playerWaivers.playerId, clearsAt: playerWaivers.clearsAt, name: sql<string>`${players.firstName} || ' ' || ${players.lastName}`, position: players.position, team: nhlTeams.abbrev })
    .from(playerWaivers)
    .innerJoin(players, eq(players.id, playerWaivers.playerId))
    .leftJoin(nhlTeams, eq(nhlTeams.id, players.currentTeamId))
    .where(and(eq(playerWaivers.leagueId, leagueId), isNull(playerWaivers.processedAt)))
    .orderBy(asc(playerWaivers.clearsAt))
    .then((r) => withEligibility(db, r));
  const dropName = sql<string | null>`(select first_name || ' ' || last_name from players d where d.id = ${waiverClaims.dropPlayerId})`;
  const claims = team
    ? await db
        .select({ id: waiverClaims.id, playerId: waiverClaims.playerId, name: sql<string>`${players.firstName} || ' ' || ${players.lastName}`, dropName, status: waiverClaims.status, note: waiverClaims.note, createdAt: waiverClaims.createdAt, processedAt: waiverClaims.processedAt })
        .from(waiverClaims)
        .innerJoin(players, eq(players.id, waiverClaims.playerId))
        .where(eq(waiverClaims.teamId, team.id))
        .orderBy(desc(waiverClaims.createdAt))
        .limit(25)
    : [];
  const moves = await db
    .select({ type: leagueActivity.type, payload: leagueActivity.payload, createdAt: leagueActivity.createdAt })
    .from(leagueActivity)
    .where(and(eq(leagueActivity.leagueId, leagueId), inArray(leagueActivity.type, ["roster.add", "roster.drop", "waiver.won"])))
    .orderBy(desc(leagueActivity.createdAt), desc(leagueActivity.id))
    .limit(30);
  const ids = [...new Set(moves.flatMap((m) => { const p = m.payload as { playerId: number; dropPlayerId?: number | null }; return [p.playerId, p.dropPlayerId].filter((x): x is number => typeof x === "number"); }))];
  const names = new Map(ids.length ? (await db.select({ id: players.id, first: players.firstName, last: players.lastName }).from(players).where(inArray(players.id, ids))).map((p) => [p.id, `${p.first} ${p.last}`]) : []);
  const teamName = new Map(order.map((t) => [t.id, t.name]));
  return {
    myTeamId: team?.id ?? null,
    periodDays: readSettings(l?.settings).waivers.periodDays,
    order,
    open: open.map((o) => ({ ...o, clearsAt: o.clearsAt.toISOString() })),
    claims,
    moves: moves.map((m) => {
      const p = m.payload as { teamId: string; playerId: number; dropPlayerId?: number | null };
      return { type: m.type, at: m.createdAt.toISOString(), team: teamName.get(p.teamId) ?? "?", player: names.get(p.playerId) ?? "?", dropped: p.dropPlayerId ? names.get(p.dropPlayerId) ?? null : null };
    }),
  };
}

/** Runs waivers for every league that has some due. For a scheduled job. */
export async function processAllDueWaivers(db: AnyDb, now = new Date()) {
  const due = await db
    .selectDistinct({ leagueId: playerWaivers.leagueId })
    .from(playerWaivers)
    .where(and(isNull(playerWaivers.processedAt), lte(playerWaivers.clearsAt, now)));
  let total = 0;
  for (const { leagueId } of due) total += await processWaivers(db, leagueId, now);
  return total;
}

/**
 * Sandbox helpers that act for fake managers. They go through the real @nhl/league use cases, acting as the
 * league's commissioner where a manager would normally act. Only the seed script and the sandbox page
 * (which is off unless `sandboxEnabled()`) call these.
 */
import { draftPicks, drafts, fantasyTeams, leagueMembers, leagues, players, rosterEntries, users } from "@nhl/db";
import { makePick, positionMap, rankedPlayerPool, readSettings, slotFor, type AnyDb, type PoolPlayer, type RosterSlots } from "@nhl/league";
import { and, asc, eq, isNull, like } from "drizzle-orm";
import { SANDBOX_EMAIL_DOMAIN, SANDBOX_HOME_EMAIL } from "./config";

export type Random = () => number;

/** Small seeded random generator, so a reset gives the same leagues every time. */
export function seededRandom(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function commissionerOf(db: AnyDb, leagueId: string): Promise<string> {
  const [m] = await db
    .select({ userId: leagueMembers.userId })
    .from(leagueMembers)
    .where(and(eq(leagueMembers.leagueId, leagueId), eq(leagueMembers.role, "commissioner")));
  if (!m) throw new Error("League has no commissioner.");
  return m.userId;
}

async function teamPositions(db: AnyDb, leagueId: string, teamId: string) {
  const elig = await positionMap(db);
  const rows = await db
    .select({ playerId: players.id, position: players.position })
    .from(rosterEntries)
    .innerJoin(players, eq(players.id, rosterEntries.playerId))
    .where(and(eq(rosterEntries.leagueId, leagueId), eq(rosterEntries.teamId, teamId), isNull(rosterEntries.releasedAt)))
    .orderBy(asc(rosterEntries.acquiredAt), asc(rosterEntries.id));
  return rows.map((r) => elig.get(r.playerId) ?? r.position);
}

/**
 * A human-ish pick: usually the best player who fills a starting spot, sometimes the second or third best,
 * and a bench player only when no starting spot is left.
 */
export function humanPick(available: PoolPlayer[], roster: RosterSlots, current: string[], random: Random): PoolPlayer | null {
  const starters: PoolPlayer[] = [];
  let bench: PoolPlayer | null = null;
  for (const p of available) {
    const slot = slotFor(roster, current, p.position);
    if (slot && slot !== "BN") starters.push(p);
    else if (slot === "BN" && !bench) bench = p;
    if (starters.length >= 3) break;
  }
  if (starters.length === 0) return bench;
  const r = random();
  return starters[r < 0.65 ? 0 : r < 0.9 ? 1 : 2] ?? starters[0]!;
}

/**
 * Makes draft picks for every team until `stopTeamId` is on the clock (or the draft ends).
 * Pass null to draft to the end. Picks are made as the commissioner. Returns how many picks were made.
 */
export async function autopickUntil(
  db: AnyDb,
  leagueId: string,
  stopTeamId: string | null,
  opts: { now?: () => Date; random?: Random; max?: number } = {},
): Promise<number> {
  const now = opts.now ?? (() => new Date());
  const random = opts.random ?? Math.random;
  const commish = await commissionerOf(db, leagueId);
  const [l] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
  if (!l) throw new Error("League not found.");
  const roster = readSettings(l.settings).roster;
  let made = 0;
  for (;;) {
    if (opts.max !== undefined && made >= opts.max) return made;
    const [d] = await db.select().from(drafts).where(eq(drafts.leagueId, leagueId));
    if (!d || d.status !== "in_progress") return made;
    const [slot] = await db
      .select({ teamId: draftPicks.teamId })
      .from(draftPicks)
      .where(and(eq(draftPicks.draftId, d.id), isNull(draftPicks.playerId)))
      .orderBy(asc(draftPicks.overall))
      .limit(1);
    if (!slot || slot.teamId === stopTeamId) return made;
    const at = now();
    const pool = await rankedPlayerPool(db, leagueId, at);
    const taken = new Set(
      (await db.select({ id: rosterEntries.playerId }).from(rosterEntries).where(and(eq(rosterEntries.leagueId, leagueId), isNull(rosterEntries.releasedAt)))).map((r) => r.id),
    );
    const choice = humanPick(pool.filter((p) => !taken.has(p.playerId)), roster, await teamPositions(db, leagueId, slot.teamId), random);
    if (!choice) throw new Error("No eligible players left to draft.");
    await makePick(db, leagueId, commish, choice.playerId, at);
    made++;
  }
}

/** The team a user manages in a league, if any. */
export async function teamOf(db: AnyDb, leagueId: string, userId: string) {
  const [t] = await db.select().from(fantasyTeams).where(and(eq(fantasyTeams.leagueId, leagueId), eq(fantasyTeams.managerUserId, userId)));
  return t ?? null;
}

/** Every sandbox account, for the account switcher. */
export async function sandboxAccounts(db: AnyDb) {
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(like(users.email, `%${SANDBOX_EMAIL_DOMAIN}`))
    .orderBy(asc(users.name));
  const home = rows.filter((r) => r.email === SANDBOX_HOME_EMAIL);
  return [...home, ...rows.filter((r) => r.email !== SANDBOX_HOME_EMAIL)];
}

/** Every league with its teams, managers and who is on the draft clock, for the sandbox page. */
export async function sandboxOverview(db: AnyDb) {
  const ls = await db.select().from(leagues).orderBy(asc(leagues.createdAt));
  const teams = await db
    .select({ id: fantasyTeams.id, leagueId: fantasyTeams.leagueId, name: fantasyTeams.name, managerUserId: fantasyTeams.managerUserId, managerName: users.name, managerEmail: users.email })
    .from(fantasyTeams)
    .leftJoin(users, eq(users.id, fantasyTeams.managerUserId))
    .orderBy(asc(fantasyTeams.createdAt));
  const roles = await db.select().from(leagueMembers);
  const ds = await db.select().from(drafts);
  const out = [];
  for (const l of ls) {
    const d = ds.find((x) => x.leagueId === l.id);
    let onClock: string | null = null;
    if (d?.status === "in_progress" || d?.status === "paused") {
      const [slot] = await db
        .select({ teamId: draftPicks.teamId })
        .from(draftPicks)
        .where(and(eq(draftPicks.draftId, d.id), isNull(draftPicks.playerId)))
        .orderBy(asc(draftPicks.overall))
        .limit(1);
      onClock = slot?.teamId ?? null;
    }
    out.push({
      id: l.id,
      name: l.name,
      status: l.status,
      draftStatus: d?.status ?? null,
      onClockTeamId: onClock,
      teams: teams
        .filter((t) => t.leagueId === l.id)
        .map((t) => ({
          ...t,
          commissioner: roles.some((r) => r.leagueId === l.id && r.userId === t.managerUserId && r.role === "commissioner"),
        })),
    });
  }
  return out;
}

/** The email of a sandbox account, or null when the user doesn't exist or isn't a sandbox account. */
export async function sandboxAccountEmail(db: AnyDb, userId: string): Promise<string | null> {
  const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId));
  return u && u.email.toLowerCase().endsWith(SANDBOX_EMAIL_DOMAIN) ? u.email : null;
}

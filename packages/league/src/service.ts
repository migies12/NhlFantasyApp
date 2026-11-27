/**
 * League use cases. Each function checks permissions and rules, then reads/writes through Drizzle.
 * Web server actions and (later) a mobile API call these; neither should touch league tables directly.
 */
import { seasonForDate } from "@nhl/api";
import {
  fantasyTeams,
  leagueActivity,
  leagueInvites,
  leagueMembers,
  leagues,
  leagueScoringVersions,
  users,
} from "@nhl/db";
import { PRESETS, type ScoringRules } from "@nhl/stats";
import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { LeagueError } from "./errors";
import { profilesFor } from "./profileService";
import { seasonStarted } from "./seasonService";
import { imageUrl } from "./profiles";
import { assertInviteUsable, hashInviteToken, inviteStatus, newInviteToken, type InviteStatus } from "./invites";
import { can, type LeagueAction, type LeagueRole } from "./permissions";
import { isoDay, parseScoringRules, scoringForDate, seasonStartDay } from "./scoring";
import { parseName, parseSettings, readSettings, type LeagueSettings } from "./settings";

// Any Postgres driver: postgres-js in the app, PGlite in tests.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyDb = PgDatabase<PgQueryResultHKT, any>;

const newId = () => crypto.randomUUID();

async function roleIn(db: AnyDb, leagueId: string, userId: string): Promise<LeagueRole | null> {
  const [m] = await db
    .select({ role: leagueMembers.role })
    .from(leagueMembers)
    .where(and(eq(leagueMembers.leagueId, leagueId), eq(leagueMembers.userId, userId)));
  return (m?.role as LeagueRole | undefined) ?? null;
}

/** Throws not_found for non-members (so league ids don't leak), forbidden for members lacking the right. */
async function authorize(db: AnyDb, leagueId: string, userId: string, action: LeagueAction): Promise<LeagueRole> {
  const role = await roleIn(db, leagueId, userId);
  if (!role) throw new LeagueError("not_found", "League not found.");
  if (!can(role, action)) throw new LeagueError("forbidden", "Only the commissioner can do that.");
  return role;
}

async function loadLeague(db: AnyDb, leagueId: string) {
  const [l] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
  if (!l) throw new LeagueError("not_found", "League not found.");
  return { ...l, settings: readSettings(l.settings) };
}

/* ----------------------------- leagues ----------------------------- */

export interface CreateLeagueInput {
  name: string;
  teamName: string;
  maxTeams?: number;
  season?: number;
  /** Starting scoring rules; defaults to the "points" preset. */
  scoring?: ScoringRules;
}

export async function createLeague(db: AnyDb, userId: string, input: CreateLeagueInput, now = new Date()) {
  const name = parseName(input.name, "League name");
  const teamName = parseName(input.teamName, "Team name");
  const settings = parseSettings({ maxTeams: input.maxTeams });
  const rules = parseScoringRules(input.scoring ?? PRESETS.points!.rules);
  const season = input.season ?? seasonForDate(now);
  const leagueId = newId();

  await db.transaction(async (tx) => {
    await tx.insert(leagues).values({ id: leagueId, name, season, settings, createdBy: userId });
    await tx.insert(leagueMembers).values({ leagueId, userId, role: "commissioner" });
    await tx.insert(fantasyTeams).values({ id: newId(), leagueId, name: teamName, managerUserId: userId });
    await tx.insert(leagueScoringVersions).values({ leagueId, rules, effectiveFrom: seasonStartDay(season), createdBy: userId });
    await tx.insert(leagueActivity).values({ leagueId, actorUserId: userId, type: "league.created", payload: { name } });
  });
  return leagueId;
}

export async function listLeaguesForUser(db: AnyDb, userId: string) {
  const rows = await db
    .select({ id: leagues.id, name: leagues.name, season: leagues.season, status: leagues.status, role: leagueMembers.role, settings: leagues.settings })
    .from(leagueMembers)
    .innerJoin(leagues, eq(leagues.id, leagueMembers.leagueId))
    .where(eq(leagueMembers.userId, userId))
    .orderBy(desc(leagues.season), asc(leagues.name));
  if (rows.length === 0) return [];
  const counts = await db
    .select({ leagueId: fantasyTeams.leagueId, n: count() })
    .from(fantasyTeams)
    .where(inArray(fantasyTeams.leagueId, rows.map((r) => r.id)))
    .groupBy(fantasyTeams.leagueId);
  const teamCount = new Map(counts.map((c) => [c.leagueId, Number(c.n)]));
  const mine = await db
    .select({ leagueId: fantasyTeams.leagueId, id: fantasyTeams.id, name: fantasyTeams.name })
    .from(fantasyTeams)
    .where(and(inArray(fantasyTeams.leagueId, rows.map((r) => r.id)), eq(fantasyTeams.managerUserId, userId)));
  const myTeam = new Map(mine.map((t) => [t.leagueId, { id: t.id, name: t.name }]));
  return rows.map(({ settings, ...r }) => ({
    ...r,
    role: r.role as LeagueRole,
    teams: teamCount.get(r.id) ?? 0,
    /** The team this user manages here, if any. */
    myTeam: myTeam.get(r.id) ?? null,
    maxTeams: readSettings(settings).maxTeams,
  }));
}

/** Everything a league home screen needs, scoped to what this user may see. */
export async function getLeagueView(db: AnyDb, leagueId: string, userId: string, today = isoDay(new Date())) {
  const role = await authorize(db, leagueId, userId, "league.view");
  const league = await loadLeague(db, leagueId);

  const members = await db
    .select({ userId: leagueMembers.userId, role: leagueMembers.role, joinedAt: leagueMembers.joinedAt, name: users.name })
    .from(leagueMembers)
    .innerJoin(users, eq(users.id, leagueMembers.userId))
    .where(eq(leagueMembers.leagueId, leagueId))
    .orderBy(asc(leagueMembers.joinedAt));
  const teams = await db
    .select({ id: fantasyTeams.id, name: fantasyTeams.name, managerUserId: fantasyTeams.managerUserId, abbrev: fantasyTeams.abbrev, motto: fantasyTeams.motto, logoImageId: fantasyTeams.logoImageId })
    .from(fantasyTeams)
    .where(eq(fantasyTeams.leagueId, leagueId))
    .orderBy(asc(fantasyTeams.createdAt));
  const profiles = await profilesFor(db, members.map((m) => m.userId));
  const versions = await scoringHistory(db, leagueId);
  const managerName = new Map(members.map((m) => [m.userId, m.name]));

  return {
    league,
    role,
    permissions: {
      editSettings: can(role, "league.edit_settings"),
      editScoring: can(role, "league.edit_scoring"),
      manageInvites: can(role, "league.manage_invites"),
    },
    members: members.map((m) => ({ ...m, role: m.role as LeagueRole, profile: profiles.get(m.userId) ?? null })),
    teams: teams.map(({ logoImageId, ...t }) => ({
      ...t,
      logoUrl: imageUrl(logoImageId),
      managerName: t.managerUserId ? managerName.get(t.managerUserId) ?? null : null,
      manager: t.managerUserId ? profiles.get(t.managerUserId) ?? null : null,
      mine: t.managerUserId === userId,
    })),
    scoring: scoringForDate(versions, today) ?? null,
    scoringVersions: versions,
  };
}
export type LeagueView = Awaited<ReturnType<typeof getLeagueView>>;

export async function updateLeagueSettings(
  db: AnyDb,
  leagueId: string,
  userId: string,
  input: { name?: string; settings?: unknown },
  now = new Date(),
) {
  await authorize(db, leagueId, userId, "league.edit_settings");
  const league = await loadLeague(db, leagueId);
  const name = input.name === undefined ? league.name : parseName(input.name, "League name");
  const settings = parseSettings(input.settings ?? {}, league.settings);
  if (JSON.stringify(settings.h2h) !== JSON.stringify(league.settings.h2h) && (await seasonStarted(db, leagueId, isoDay(now)))) {
    throw new LeagueError("invalid_input", "Playoff and matchup rules are locked once the season has started.");
  }
  const [{ n }] = (await db.select({ n: count() }).from(fantasyTeams).where(eq(fantasyTeams.leagueId, leagueId))) as [{ n: number }];
  if (settings.maxTeams < Number(n)) {
    throw new LeagueError("invalid_input", `The league already has ${n} teams, so it can't be smaller than that.`);
  }
  await db.transaction(async (tx) => {
    await tx.update(leagues).set({ name, settings, updatedAt: new Date() }).where(eq(leagues.id, leagueId));
    await tx.insert(leagueActivity).values({ leagueId, actorUserId: userId, type: "league.settings_changed", payload: { name, settings } });
  });
}

/* ----------------------------- scoring ----------------------------- */

export async function scoringHistory(db: AnyDb, leagueId: string) {
  const rows = await db
    .select({ id: leagueScoringVersions.id, rules: leagueScoringVersions.rules, effectiveFrom: leagueScoringVersions.effectiveFrom, createdAt: leagueScoringVersions.createdAt })
    .from(leagueScoringVersions)
    .where(eq(leagueScoringVersions.leagueId, leagueId))
    .orderBy(asc(leagueScoringVersions.effectiveFrom));
  return rows.map((r) => ({ ...r, rules: r.rules as ScoringRules }));
}

/**
 * Before the season starts (status "setup") the one scoring version is edited in place.
 * After that, a change starts a new version effective today, so earlier days keep their scoring.
 */
export async function updateScoring(db: AnyDb, leagueId: string, userId: string, input: unknown, now = new Date()) {
  await authorize(db, leagueId, userId, "league.edit_scoring");
  const league = await loadLeague(db, leagueId);
  const rules = parseScoringRules(input);
  const effectiveFrom = league.status === "setup" ? seasonStartDay(league.season) : isoDay(now);

  await db.transaction(async (tx) => {
    if (league.status === "setup") {
      await tx.delete(leagueScoringVersions).where(eq(leagueScoringVersions.leagueId, leagueId));
    } else {
      await tx
        .delete(leagueScoringVersions)
        .where(and(eq(leagueScoringVersions.leagueId, leagueId), eq(leagueScoringVersions.effectiveFrom, effectiveFrom)));
    }
    await tx.insert(leagueScoringVersions).values({ leagueId, rules, effectiveFrom, createdBy: userId });
    await tx.insert(leagueActivity).values({ leagueId, actorUserId: userId, type: "league.scoring_changed", payload: { rules, effectiveFrom } });
  });
  return { effectiveFrom };
}

/* ----------------------------- teams ------------------------------- */

export async function renameTeam(db: AnyDb, teamId: string, userId: string, newName: string) {
  const [team] = await db.select().from(fantasyTeams).where(eq(fantasyTeams.id, teamId));
  if (!team) throw new LeagueError("not_found", "Team not found.");
  const role = await authorize(db, team.leagueId, userId, "league.view");
  const own = team.managerUserId === userId;
  if (!own || !can(role, "team.rename_own")) {
    throw new LeagueError("forbidden", "You can only rename your own team.");
  }
  const name = parseName(newName, "Team name");
  await db.update(fantasyTeams).set({ name }).where(eq(fantasyTeams.id, teamId));
}

/* ----------------------------- invites ----------------------------- */

export interface CreateInviteInput {
  /** null = never expires */
  expiresInDays?: number | null;
  /** null = unlimited (still capped by the league's team count) */
  maxUses?: number | null;
}

/** Returns the raw token once; only its hash is stored. */
export async function createInvite(db: AnyDb, leagueId: string, userId: string, input: CreateInviteInput = {}, now = new Date()) {
  await authorize(db, leagueId, userId, "league.manage_invites");
  const days = input.expiresInDays === undefined ? 7 : input.expiresInDays;
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > 90)) {
    throw new LeagueError("invalid_input", "Expiry must be 1 to 90 days, or never.");
  }
  const maxUses = input.maxUses ?? null;
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 50)) {
    throw new LeagueError("invalid_input", "Uses must be 1 to 50, or unlimited.");
  }
  const token = newInviteToken();
  const id = newId();
  await db.insert(leagueInvites).values({
    id,
    leagueId,
    tokenHash: await hashInviteToken(token),
    createdBy: userId,
    expiresAt: days === null ? null : new Date(now.getTime() + days * 86_400_000),
    maxUses,
  });
  return { id, token };
}

export async function listInvites(db: AnyDb, leagueId: string, userId: string, now = new Date()) {
  await authorize(db, leagueId, userId, "league.manage_invites");
  const rows = await db
    .select({ id: leagueInvites.id, createdAt: leagueInvites.createdAt, expiresAt: leagueInvites.expiresAt, maxUses: leagueInvites.maxUses, uses: leagueInvites.uses, revokedAt: leagueInvites.revokedAt })
    .from(leagueInvites)
    .where(eq(leagueInvites.leagueId, leagueId))
    .orderBy(desc(leagueInvites.createdAt));
  return rows.map((r) => ({ ...r, status: inviteStatus(r, now) as InviteStatus }));
}

export async function revokeInvite(db: AnyDb, inviteId: string, userId: string) {
  const [inv] = await db.select({ leagueId: leagueInvites.leagueId }).from(leagueInvites).where(eq(leagueInvites.id, inviteId));
  if (!inv) throw new LeagueError("not_found", "Invite not found.");
  await authorize(db, inv.leagueId, userId, "league.manage_invites");
  await db.update(leagueInvites).set({ revokedAt: new Date() }).where(eq(leagueInvites.id, inviteId));
}

async function findInvite(db: AnyDb, token: string) {
  const [inv] = await db.select().from(leagueInvites).where(eq(leagueInvites.tokenHash, await hashInviteToken(token)));
  if (!inv) throw new LeagueError("invite_invalid", "This invite link isn't valid.");
  return inv;
}

/** What someone sees before joining. Safe to show signed-out visitors. */
export async function previewInvite(db: AnyDb, token: string, userId: string | null, now = new Date()) {
  const inv = await findInvite(db, token);
  const league = await loadLeague(db, inv.leagueId);
  const [commish] = await db
    .select({ name: users.name })
    .from(leagueMembers)
    .innerJoin(users, eq(users.id, leagueMembers.userId))
    .where(and(eq(leagueMembers.leagueId, league.id), eq(leagueMembers.role, "commissioner")));
  const [{ n }] = (await db.select({ n: count() }).from(fantasyTeams).where(eq(fantasyTeams.leagueId, league.id))) as [{ n: number }];
  const alreadyMember = userId ? (await roleIn(db, league.id, userId)) !== null : false;
  const teams = Number(n);
  return {
    leagueId: league.id,
    leagueName: league.name,
    season: league.season,
    commissioner: commish?.name ?? null,
    teams,
    maxTeams: league.settings.maxTeams,
    status: inviteStatus(inv, now),
    full: teams >= league.settings.maxTeams,
    alreadyMember,
  };
}

/** Joins the league and creates the user's team. Idempotent for existing members. */
export async function acceptInvite(db: AnyDb, token: string, userId: string, teamName: string, now = new Date()) {
  const hash = await hashInviteToken(token);
  const name = parseName(teamName, "Team name");
  return db.transaction(async (tx) => {
    // Lock the invite row so two friends clicking at once can't overshoot max uses or team count.
    const [inv] = await tx.select().from(leagueInvites).where(eq(leagueInvites.tokenHash, hash)).for("update");
    if (!inv) throw new LeagueError("invite_invalid", "This invite link isn't valid.");
    if ((await roleIn(tx, inv.leagueId, userId)) !== null) return { leagueId: inv.leagueId, joined: false };
    assertInviteUsable(inv, now);

    const [league] = await tx.select().from(leagues).where(eq(leagues.id, inv.leagueId)).for("update");
    if (!league) throw new LeagueError("not_found", "League not found.");
    const [{ n }] = (await tx.select({ n: count() }).from(fantasyTeams).where(eq(fantasyTeams.leagueId, inv.leagueId))) as [{ n: number }];
    if (Number(n) >= readSettings(league.settings).maxTeams) throw new LeagueError("league_full", "This league is full.");

    await tx.insert(leagueMembers).values({ leagueId: inv.leagueId, userId, role: "member" });
    const teamId = newId();
    await tx.insert(fantasyTeams).values({ id: teamId, leagueId: inv.leagueId, name, managerUserId: userId });
    await tx.update(leagueInvites).set({ uses: inv.uses + 1 }).where(eq(leagueInvites.id, inv.id));
    await tx.insert(leagueActivity).values({ leagueId: inv.leagueId, actorUserId: userId, type: "member.joined", payload: { teamId, teamName: name, inviteId: inv.id } });
    return { leagueId: inv.leagueId, joined: true };
  });
}


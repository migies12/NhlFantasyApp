/** Profile, image and team-branding use cases. */
import { fantasyTeams, images, leagueMembers, teams as nhlTeams, userProfiles, users } from "@nhl/db";
import { and, eq, inArray, ne } from "drizzle-orm";
import { LeagueError } from "./errors";
import { can, type LeagueRole } from "./permissions";
import { imageUrl, parseProfile, parseTeamBranding, validateImage, type ImagePurpose, type ProfileInput } from "./profiles";
import type { AnyDb } from "./service";

export interface PublicProfile {
  userId: string;
  name: string;
  imageUrl: string | null;
  tagline: string | null;
  accentColor: string | null;
  favoriteTeam: { id: number; abbrev: string; name: string; logoUrl: string | null } | null;
}

/** Profiles for many users at once (for league pages). */
export async function profilesFor(db: AnyDb, userIds: string[]): Promise<Map<string, PublicProfile>> {
  if (userIds.length === 0) return new Map();
  const rows = await db
    .select({
      userId: users.id,
      name: users.name,
      image: users.image,
      tagline: userProfiles.tagline,
      accentColor: userProfiles.accentColor,
      favId: nhlTeams.id,
      favAbbrev: nhlTeams.abbrev,
      favName: nhlTeams.name,
      favLogo: nhlTeams.logoUrl,
    })
    .from(users)
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .leftJoin(nhlTeams, eq(nhlTeams.id, userProfiles.favoriteTeamId))
    .where(inArray(users.id, userIds));
  return new Map(
    rows.map((r) => [
      r.userId,
      {
        userId: r.userId,
        name: r.name,
        imageUrl: r.image,
        tagline: r.tagline,
        accentColor: r.accentColor,
        favoriteTeam: r.favId ? { id: r.favId, abbrev: r.favAbbrev!, name: r.favName!, logoUrl: r.favLogo } : null,
      },
    ]),
  );
}

export async function getProfile(db: AnyDb, userId: string): Promise<PublicProfile> {
  const p = (await profilesFor(db, [userId])).get(userId);
  if (!p) throw new LeagueError("not_found", "User not found.");
  return p;
}

export async function updateProfile(db: AnyDb, userId: string, input: ProfileInput) {
  const p = parseProfile(input);
  if (p.favoriteTeamId !== null) {
    const [t] = await db.select({ id: nhlTeams.id }).from(nhlTeams).where(eq(nhlTeams.id, p.favoriteTeamId));
    if (!t) throw new LeagueError("invalid_input", "Pick a team from the list.");
  }
  await db.transaction(async (tx) => {
    await tx.update(users).set({ name: p.name, updatedAt: new Date() }).where(eq(users.id, userId));
    await tx
      .insert(userProfiles)
      .values({ userId, tagline: p.tagline, favoriteTeamId: p.favoriteTeamId, accentColor: p.accentColor })
      .onConflictDoUpdate({ target: userProfiles.userId, set: { tagline: p.tagline, favoriteTeamId: p.favoriteTeamId, accentColor: p.accentColor, updatedAt: new Date() } });
  });
}

/* ----------------------------- images ----------------------------- */

async function storeImage(db: AnyDb, userId: string, purpose: ImagePurpose, contentType: string, bytes: Uint8Array) {
  validateImage(contentType, bytes);
  const id = crypto.randomUUID();
  await db.insert(images).values({ id, ownerUserId: userId, purpose, contentType, bytes: Buffer.from(bytes), byteSize: bytes.length });
  return id;
}

export async function getImage(db: AnyDb, id: string) {
  const [img] = await db.select({ contentType: images.contentType, bytes: images.bytes }).from(images).where(eq(images.id, id));
  return img ?? null;
}

/** Replaces the user's avatar (old avatar images are deleted). */
export async function setAvatar(db: AnyDb, userId: string, contentType: string, bytes: Uint8Array) {
  const id = await storeImage(db, userId, "avatar", contentType, bytes);
  await db.update(users).set({ image: imageUrl(id), updatedAt: new Date() }).where(eq(users.id, userId));
  await db.delete(images).where(and(eq(images.ownerUserId, userId), eq(images.purpose, "avatar"), ne(images.id, id)));
  return imageUrl(id)!;
}

export async function removeAvatar(db: AnyDb, userId: string) {
  await db.update(users).set({ image: null, updatedAt: new Date() }).where(eq(users.id, userId));
  await db.delete(images).where(and(eq(images.ownerUserId, userId), eq(images.purpose, "avatar")));
}

/* ----------------------------- team branding ----------------------------- */

async function teamForEdit(db: AnyDb, teamId: string, userId: string) {
  const [team] = await db.select().from(fantasyTeams).where(eq(fantasyTeams.id, teamId));
  if (!team) throw new LeagueError("not_found", "Team not found.");
  const [m] = await db.select({ role: leagueMembers.role }).from(leagueMembers).where(and(eq(leagueMembers.leagueId, team.leagueId), eq(leagueMembers.userId, userId)));
  if (!m) throw new LeagueError("not_found", "Team not found.");
  const own = team.managerUserId === userId;
  if (!(own ? can(m.role as LeagueRole, "team.rename_own") : can(m.role as LeagueRole, "team.rename_any"))) {
    throw new LeagueError("forbidden", "You can only change your own team.");
  }
  return team;
}

export async function updateTeamBranding(db: AnyDb, teamId: string, userId: string, input: { name?: unknown; abbrev?: unknown; motto?: unknown }) {
  await teamForEdit(db, teamId, userId);
  const b = parseTeamBranding(input);
  await db.update(fantasyTeams).set(b).where(eq(fantasyTeams.id, teamId));
}

export async function setTeamLogo(db: AnyDb, teamId: string, userId: string, contentType: string, bytes: Uint8Array) {
  const team = await teamForEdit(db, teamId, userId);
  const id = await storeImage(db, userId, "team_logo", contentType, bytes);
  await db.update(fantasyTeams).set({ logoImageId: id }).where(eq(fantasyTeams.id, teamId));
  if (team.logoImageId) await db.delete(images).where(eq(images.id, team.logoImageId));
  return imageUrl(id)!;
}

export async function removeTeamLogo(db: AnyDb, teamId: string, userId: string) {
  const team = await teamForEdit(db, teamId, userId);
  await db.update(fantasyTeams).set({ logoImageId: null }).where(eq(fantasyTeams.id, teamId));
  if (team.logoImageId) await db.delete(images).where(eq(images.id, team.logoImageId));
}

export async function nhlTeamChoices(db: AnyDb) {
  return db.select({ id: nhlTeams.id, abbrev: nhlTeams.abbrev, name: nhlTeams.name }).from(nhlTeams).orderBy(nhlTeams.name);
}

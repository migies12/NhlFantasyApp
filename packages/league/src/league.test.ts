import { PGlite } from "@electric-sql/pglite";
import { schema, users } from "@nhl/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  acceptInvite, can, createInvite, createLeague, getLeagueView, inviteStatus, listInvites, listLeaguesForUser,
  parseScoringRules, parseSettings, previewInvite, renameTeam, revokeInvite, scoringForDate, updateLeagueSettings, updateScoring,
} from "./index";
import { leagues } from "@nhl/db";
import { eq } from "drizzle-orm";

describe("pure rules", () => {
  it("permissions", () => {
    expect(can("commissioner", "league.edit_scoring")).toBe(true);
    expect(can("member", "league.edit_scoring")).toBe(false);
    expect(can("member", "team.rename_own")).toBe(true);
    expect(can(null, "league.view")).toBe(false);
  });
  it("settings validation", () => {
    expect(parseSettings({ maxTeams: 12 }).maxTeams).toBe(12);
    expect(() => parseSettings({ maxTeams: 1 })).toThrow(/2 to 20/);
    expect(() => parseSettings({ roster: { C: 0, LW: 0, RW: 0, D: 0, UTIL: 0, G: 0, BN: 0, IR: 3 } })).toThrow(/at least one/);
  });
  it("scoring validation drops zeros and rejects unknown stats", () => {
    expect(parseScoringRules({ goals: "3", assists: 0, hits: "" })).toEqual({ goals: 3 });
    expect(() => parseScoringRules({ dangles: 1 })).toThrow(/Unknown stat/);
    expect(() => parseScoringRules({ goals: 500 })).toThrow();
    expect(() => parseScoringRules({ goals: 0 })).toThrow(/at least one/);
  });
  it("scoringForDate picks the version in force", () => {
    const v = [{ effectiveFrom: "2026-09-01", rules: { goals: 2 } }, { effectiveFrom: "2026-12-01", rules: { goals: 3 } }];
    expect(scoringForDate(v, "2026-11-30")?.rules.goals).toBe(2);
    expect(scoringForDate(v, "2026-12-01")?.rules.goals).toBe(3);
    expect(scoringForDate(v, "2026-01-01")?.rules.goals).toBe(2);
  });
  it("invite status", () => {
    const now = new Date("2026-11-25T00:00:00Z");
    const base = { expiresAt: null, maxUses: null, uses: 0, revokedAt: null };
    expect(inviteStatus(base, now)).toBe("active");
    expect(inviteStatus({ ...base, expiresAt: new Date("2026-11-24") }, now)).toBe("expired");
    expect(inviteStatus({ ...base, maxUses: 1, uses: 1 }, now)).toBe("used_up");
    expect(inviteStatus({ ...base, revokedAt: now }, now)).toBe("revoked");
  });
});

describe("league service (PGlite + real migrations)", () => {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  const now = new Date("2026-11-25T12:00:00Z");

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
    await db.insert(users).values([
      { id: "mig", name: "Mig", email: "mig@example.test" },
      { id: "pal", name: "Pal", email: "pal@example.test" },
      { id: "bud", name: "Bud", email: "bud@example.test" },
      { id: "out", name: "Outsider", email: "out@example.test" },
    ]);
  });

  let leagueId = "";
  let token = "";

  it("creates a league with the creator as commissioner and a team", async () => {
    leagueId = await createLeague(db, "mig", { name: " Beer League ", teamName: "Mig's Muckers", maxTeams: 3 }, now);
    const view = await getLeagueView(db, leagueId, "mig", "2026-11-25");
    expect(view.league.name).toBe("Beer League");
    expect(view.league.season).toBe(20262027);
    expect(view.role).toBe("commissioner");
    expect(view.teams).toHaveLength(1);
    expect(view.scoring?.effectiveFrom).toBe("2026-09-01");
    expect(await listLeaguesForUser(db, "mig")).toMatchObject([{ id: leagueId, teams: 1, maxTeams: 3 }]);
  });

  it("hides the league from non-members and blocks members from commissioner actions", async () => {
    await expect(getLeagueView(db, leagueId, "out")).rejects.toMatchObject({ code: "not_found" });
    await expect(createInvite(db, leagueId, "out")).rejects.toMatchObject({ code: "not_found" });
  });

  it("invites a friend by link", async () => {
    ({ token } = await createInvite(db, leagueId, "mig", { expiresInDays: 7, maxUses: 1 }, now));
    const preview = await previewInvite(db, token, "pal", now);
    expect(preview).toMatchObject({ leagueName: "Beer League", commissioner: "Mig", teams: 1, status: "active", alreadyMember: false });
    expect(await acceptInvite(db, token, "pal", "Pal's Pylons", now)).toEqual({ leagueId, joined: true });
    expect(await acceptInvite(db, token, "pal", "again", now)).toEqual({ leagueId, joined: false });
    await expect(acceptInvite(db, token, "bud", "Bud", now)).rejects.toMatchObject({ code: "invite_used_up" });
    await expect(acceptInvite(db, "nope", "bud", "Bud", now)).rejects.toMatchObject({ code: "invite_invalid" });
    const later = new Date(now.getTime() + 8 * 86_400_000);
    const { token: t2 } = await createInvite(db, leagueId, "mig", {}, now);
    await expect(acceptInvite(db, t2, "bud", "Bud", later)).rejects.toMatchObject({ code: "invite_expired" });
  });

  it("members can't edit scoring or invite, but can rename their own team", async () => {
    await expect(updateScoring(db, leagueId, "pal", { goals: 9 })).rejects.toMatchObject({ code: "forbidden" });
    await expect(createInvite(db, leagueId, "pal")).rejects.toMatchObject({ code: "forbidden" });
    const view = await getLeagueView(db, leagueId, "pal");
    const mine = view.teams.find((t) => t.mine)!;
    const theirs = view.teams.find((t) => !t.mine)!;
    await renameTeam(db, mine.id, "pal", "Pal's Posts");
    await expect(renameTeam(db, theirs.id, "pal", "lol")).rejects.toMatchObject({ code: "forbidden" });
    await expect(renameTeam(db, mine.id, "mig", "commish rename")).rejects.toMatchObject({ code: "forbidden" });
  });

  it("enforces the team cap and revocation", async () => {
    const { id, token: open } = await createInvite(db, leagueId, "mig", { maxUses: null, expiresInDays: null }, now);
    await acceptInvite(db, open, "bud", "Bud's Biscuits", now);
    await expect(acceptInvite(db, open, "out", "X", now)).rejects.toMatchObject({ code: "league_full" });
    await expect(updateLeagueSettings(db, leagueId, "mig", { settings: { maxTeams: 2 } })).rejects.toMatchObject({ code: "invalid_input" });
    await revokeInvite(db, id, "mig");
    expect((await listInvites(db, leagueId, "mig", now)).find((i) => i.id === id)?.status).toBe("revoked");
  });

  it("edits scoring in place during setup, versions it once the season is live", async () => {
    await updateScoring(db, leagueId, "mig", { goals: 4, assists: 2 }, now);
    expect(await getLeagueView(db, leagueId, "mig", "2026-11-25").then((v) => v.scoringVersions)).toHaveLength(1);

    await db.update(leagues).set({ status: "active" }).where(eq(leagues.id, leagueId));
    await updateScoring(db, leagueId, "mig", { goals: 5 }, new Date("2026-12-10T12:00:00Z"));
    const v = await getLeagueView(db, leagueId, "mig", "2026-12-15");
    expect(v.scoringVersions.map((s) => s.effectiveFrom)).toEqual(["2026-09-01", "2026-12-10"]);
    expect(v.scoring?.rules).toEqual({ goals: 5 });
    expect(scoringForDate(v.scoringVersions, "2026-11-01")?.rules).toEqual({ goals: 4, assists: 2 });
  });
});

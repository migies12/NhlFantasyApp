import { PGlite } from "@electric-sql/pglite";
import { images, schema, teams, users } from "@nhl/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  acceptInvite, createInvite, createLeague, getImage, getLeagueView, getProfile, initials, parseProfile, parseTeamBranding,
  removeAvatar, setAvatar, setTeamLogo, updateProfile, updateTeamBranding, validateImage,
} from "./index";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

describe("profile rules", () => {
  it("validates profile fields", () => {
    expect(parseProfile({ name: "  Mig  ", tagline: "", accentColor: "#ABCDEF" })).toEqual({ name: "Mig", tagline: null, favoriteTeamId: null, accentColor: "#abcdef" });
    expect(() => parseProfile({ name: "" })).toThrow(/required/);
    expect(() => parseProfile({ name: "x", accentColor: "red" })).toThrow(/#1f7a4d/);
    expect(() => parseProfile({ name: "x", tagline: "y".repeat(81) })).toThrow(/80/);
  });
  it("validates team branding", () => {
    expect(parseTeamBranding({ name: "Muckers", abbrev: "muk" })).toEqual({ name: "Muckers", abbrev: "MUK", motto: null });
    expect(() => parseTeamBranding({ name: "x", abbrev: "TOOLONG" })).toThrow(/2 to 4/);
  });
  it("only accepts real, small images", () => {
    expect(() => validateImage("image/png", PNG)).not.toThrow();
    expect(() => validateImage("image/png", new Uint8Array([1, 2, 3]))).toThrow(/valid image/);
    expect(() => validateImage("image/gif", PNG)).toThrow(/JPEG, PNG or WebP/);
    expect(() => validateImage("image/png", new Uint8Array(300_000))).toThrow(/too large/);
  });
  it("initials", () => {
    expect(initials("Mig Menard")).toBe("MM");
    expect(initials("pal")).toBe("P");
  });
});

describe("profile service (PGlite)", () => {
  const db = drizzle(new PGlite(), { schema });
  let leagueId = "";

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
    await db.insert(users).values([{ id: "mig", name: "Mig", email: "m@example.test" }, { id: "pal", name: "Pal", email: "p@example.test" }]);
    await db.insert(teams).values({ id: 6, abbrev: "BOS", name: "Boston Bruins", logoUrl: "https://example.test/bos.svg" });
    leagueId = await createLeague(db, "mig", { name: "L", teamName: "Mig" });
    const { token } = await createInvite(db, leagueId, "mig");
    await acceptInvite(db, token, "pal", "Pal");
  });

  it("updates profile and avatar, replacing the old image", async () => {
    await updateProfile(db, "mig", { name: "Mig M", tagline: "Bar down", favoriteTeamId: 6, accentColor: "#1f7a4d" });
    const url1 = await setAvatar(db, "mig", "image/png", PNG);
    const url2 = await setAvatar(db, "mig", "image/png", PNG);
    const p = await getProfile(db, "mig");
    expect(p).toMatchObject({ name: "Mig M", tagline: "Bar down", accentColor: "#1f7a4d", imageUrl: url2, favoriteTeam: { abbrev: "BOS" } });
    expect(await getImage(db, url1.split("/").pop()!)).toBeNull();
    expect((await getImage(db, url2.split("/").pop()!))?.contentType).toBe("image/png");
    await removeAvatar(db, "mig");
    expect((await getProfile(db, "mig")).imageUrl).toBeNull();
    expect(await db.select().from(images).where(eq(images.ownerUserId, "mig"))).toHaveLength(0);
    await expect(updateProfile(db, "mig", { name: "x", favoriteTeamId: 999 })).rejects.toThrow(/Pick a team/);
  });

  it("brands your own team only; it shows on the league view", async () => {
    const view = await getLeagueView(db, leagueId, "pal");
    const mine = view.teams.find((t) => t.mine)!;
    const theirs = view.teams.find((t) => !t.mine)!;
    await updateTeamBranding(db, mine.id, "pal", { name: "Pal Pylons", abbrev: "PYL", motto: "Five-hole or bust" });
    await setTeamLogo(db, mine.id, "pal", "image/png", PNG);
    await expect(updateTeamBranding(db, theirs.id, "pal", { name: "lol" })).rejects.toMatchObject({ code: "forbidden" });
    // Not even the commissioner may change someone else's team.
    await expect(updateTeamBranding(db, mine.id, "mig", { name: "Commish edit" })).rejects.toMatchObject({ code: "forbidden" });
    await expect(setTeamLogo(db, mine.id, "mig", "image/png", PNG)).rejects.toMatchObject({ code: "forbidden" });
    const after = (await getLeagueView(db, leagueId, "mig")).teams.find((t) => t.id === mine.id)!;
    expect(after).toMatchObject({ name: "Pal Pylons", abbrev: "PYL" });
    expect(after.logoUrl).toMatch(/^\/api\/images\//);
    expect(after.manager?.name).toBe("Pal");
  });
});

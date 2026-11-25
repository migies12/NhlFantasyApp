import { PGlite } from "@electric-sql/pglite";
import { games, leagues, schema, teams, users } from "@nhl/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  acceptInvite, addDaysIso, buildScoringWeeks, effectivePlayoffTeams, createInvite, createLeague, generateSchedule, getSeason, mondayOf,
  playoffWeekCount, roundRobin, splitSeason, updateLeagueSettings, DEFAULT_SETTINGS,
} from "./index";

const range = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDaysIso(from, i));

describe("scoring weeks", () => {
  it("runs Monday to Sunday, the first week from the start date", () => {
    expect(mondayOf("2026-11-26")).toBe("2026-11-23"); // a Thursday
    const w = buildScoringWeeks(range("2026-11-23", 21), "2026-11-25");
    expect(w.map((x) => [x.start, x.end])).toEqual([["2026-11-25", "2026-11-29"], ["2026-11-30", "2026-12-06"], ["2026-12-07", "2026-12-13"]]);
  });
  it("folds a thin week (holiday break) into the week before", () => {
    const days = [...range("2026-12-14", 7), "2026-12-21", "2026-12-22", ...range("2026-12-28", 7)];
    const w = buildScoringWeeks(days, "2026-12-14");
    expect(w).toHaveLength(2);
    expect(w[0]).toMatchObject({ start: "2026-12-14", end: "2026-12-27", gameDays: 9 });
  });
  it("never seeds more playoff teams than the league has", () => {
    expect(effectivePlayoffTeams({ ...DEFAULT_SETTINGS.h2h, playoffTeams: 8 }, 7)).toBe(6);
    expect(effectivePlayoffTeams(DEFAULT_SETTINGS.h2h, 2)).toBe(2);
  });
  it("reserves playoff weeks at the end", () => {
    expect(playoffWeekCount({ ...DEFAULT_SETTINGS.h2h, playoffTeams: 6, weeksPerRound: 2 })).toBe(6);
    const s = splitSeason(buildScoringWeeks(range("2026-11-23", 70), "2026-11-23"), DEFAULT_SETTINGS.h2h);
    expect(s.filter((w) => w.kind === "playoff").map((w) => w.week)).toEqual([9, 10]);
    expect(() => splitSeason(buildScoringWeeks(range("2026-11-23", 14), "2026-11-23"), DEFAULT_SETTINGS.h2h)).toThrow(/too few/);
  });
});

describe("round robin", () => {
  it("everyone meets everyone once per cycle, once per week", () => {
    const teams = ["a", "b", "c", "d", "e", "f"];
    const weeks = roundRobin(teams, 5);
    const met = new Set<string>();
    for (const wk of weeks) {
      const seen = wk.flatMap((p) => [p.home, p.away]);
      expect(new Set(seen).size).toBe(6);
      for (const p of wk) met.add([p.home, p.away].sort().join());
    }
    expect(met.size).toBe(15);
  });
  it("odd counts give exactly one bye per week, spread out", () => {
    const weeks = roundRobin(["a", "b", "c", "d", "e"], 5);
    expect(weeks.every((wk) => wk.filter((p) => p.away === null).length === 1)).toBe(true);
    expect(new Set(weeks.map((wk) => wk.find((p) => p.away === null)!.home)).size).toBe(5);
  });
  it("the second cycle swaps home and away", () => {
    const w = roundRobin(["a", "b", "c", "d"], 6);
    expect(w[3]![0]).toEqual({ home: w[0]![0]!.away, away: w[0]![0]!.home });
  });
});

describe("season service (PGlite)", () => {
  const db = drizzle(new PGlite(), { schema });
  const now = new Date("2026-11-25T15:00:00Z");
  let leagueId = "";

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
    await db.insert(users).values(["mig", "pal", "bud", "kit"].map((id) => ({ id, name: id, email: `${id}@example.test` })));
    await db.insert(teams).values({ id: 1, abbrev: "HOM", name: "Home" });
    await db.insert(games).values(range("2026-11-26", 120).map((d, i) => ({ id: 1000 + i, season: 20262027, gameType: 2, gameDate: d, state: "FUT", homeTeamId: 1, awayTeamId: 1 })));
    leagueId = await createLeague(db, "mig", { name: "H2H", teamName: "Mig", maxTeams: 4 }, now);
    const { token } = await createInvite(db, leagueId, "mig", {}, now);
    for (const u of ["pal", "bud", "kit"]) await acceptInvite(db, token, u, u, now);
  });

  it("is built only after the draft, by the commissioner, starting tomorrow or later", async () => {
    await expect(generateSchedule(db, leagueId, "mig", {}, now)).rejects.toThrow(/after the draft/);
    await db.update(leagues).set({ status: "active" }).where(eq(leagues.id, leagueId));
    await expect(generateSchedule(db, leagueId, "pal", {}, now)).rejects.toMatchObject({ code: "forbidden" });
    await expect(generateSchedule(db, leagueId, "mig", { start: "2026-11-25" }, now)).rejects.toThrow(/tomorrow/);
    const res = await generateSchedule(db, leagueId, "mig", {}, now);
    expect(res.matchups).toBe(res.regularWeeks * 2);
  });

  it("shows weeks, playoff weeks and my matchups", async () => {
    const s = await getSeason(db, leagueId, "pal", now);
    expect(s.weeks[0]).toMatchObject({ week: 1, start: "2026-11-26", end: "2026-11-29", kind: "regular" });
    expect(s.weeks.filter((w) => w.kind === "playoff")).toHaveLength(2);
    expect(s.weeks[0]!.matchups.some((m) => m.home?.mine || m.away?.mine)).toBe(true);
    expect(s.started).toBe(false);
  });

  it("locks once week 1 starts", async () => {
    const later = new Date("2026-11-27T12:00:00Z");
    await expect(generateSchedule(db, leagueId, "mig", {}, later)).rejects.toThrow(/already started/);
    await expect(updateLeagueSettings(db, leagueId, "mig", { settings: { h2h: { playoffTeams: 2 } } }, later)).rejects.toThrow(/locked/);
  });
});

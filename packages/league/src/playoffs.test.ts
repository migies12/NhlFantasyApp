import { PGlite } from "@electric-sql/pglite";
import { fantasyTeams, leagues, leagueWeeks, matchups, schema, users } from "@nhl/db";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { acceptInvite, advancePlayoffs, bracketView, championOf, createInvite, createLeague, firstRoundSlots, nextRoundPairs, slotWinner, standingsFromDb } from "./index";

describe("bracket rules", () => {
  it("seeds 1 and 2 get byes with six teams", () => {
    expect(firstRoundSlots(6)).toEqual([[1, null], [4, 5], [2, null], [3, 6]]);
    expect(nextRoundPairs([1, 5, 2, 3])).toEqual([[1, 5], [2, 3]]);
  });
  it("the better seed wins a tie", () => {
    expect(slotWinner(2, 3, 50, 50)).toBe(2);
    expect(slotWinner(2, 3, 50, 51)).toBe(3);
    expect(slotWinner(1, null, 0, 0)).toBe(1);
  });
});

describe("playoff progression (PGlite)", () => {
  const db = drizzle(new PGlite(), { schema });
  let leagueId = "";
  const id: Record<string, string> = {};

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
    await db.insert(users).values(["a", "b", "c", "d"].map((u) => ({ id: u, name: u, email: `${u}@example.test` })));
    leagueId = await createLeague(db, "a", { name: "P", teamName: "A", maxTeams: 4 });
    const { token } = await createInvite(db, leagueId, "a");
    for (const u of ["b", "c", "d"]) await acceptInvite(db, token, u, u.toUpperCase());
    await db.update(leagues).set({ status: "active" }).where(eq(leagues.id, leagueId));
    for (const t of await db.select().from(fantasyTeams).where(eq(fantasyTeams.leagueId, leagueId))) id[t.name] = t.id;
    const fin = new Date("2026-12-01T00:00:00Z");
    await db.insert(leagueWeeks).values([
      { leagueId, week: 1, start: "2026-11-23", end: "2026-11-29", kind: "regular", finalizedAt: fin },
      { leagueId, week: 2, start: "2026-11-30", end: "2026-12-06", kind: "playoff" },
      { leagueId, week: 3, start: "2026-12-07", end: "2026-12-13", kind: "playoff" },
    ]);
    // Regular season: A beats B by a lot, C beats D narrowly -> seeds A1, C2, B3, D4.
    await db.insert(matchups).values([
      { id: "r1", leagueId, week: 1, homeTeamId: id.A!, awayTeamId: id.B!, homePoints: 90, awayPoints: 50, winnerTeamId: id.A!, finalizedAt: fin },
      { id: "r2", leagueId, week: 1, homeTeamId: id.C!, awayTeamId: id.D!, homePoints: 60, awayPoints: 45, winnerTeamId: id.C!, finalizedAt: fin },
    ]);
  });

  const finish = async (slot: string, home: number, away: number) => {
    const [m] = await db.select().from(matchups).where(and(eq(matchups.leagueId, leagueId), eq(matchups.bracketSlot, slot)));
    await db.update(matchups).set({ homePoints: home, awayPoints: away, finalizedAt: new Date() }).where(eq(matchups.id, m!.id));
    return m!;
  };

  it("seeds round 1 from the standings: 1 v 4 and 2 v 3", async () => {
    const st = await standingsFromDb(db, leagueId);
    expect(st.map((r) => r.teamId)).toEqual([id.A, id.C, id.B, id.D]);
    await advancePlayoffs(db, leagueId, st);
    const r1 = await db.select().from(matchups).where(and(eq(matchups.leagueId, leagueId), eq(matchups.week, 2)));
    expect(r1.map((m) => [m.bracketSlot, m.homeTeamId, m.awayTeamId]).sort()).toEqual([["R1-0", id.A, id.D], ["R1-1", id.C, id.B]].sort());
  });

  it("winners meet in the final, losers play for third, the champion is crowned", async () => {
    await finish("R1-0", 40, 45); // D upsets A
    await finish("R1-1", 50, 50); // tie: C (seed 2) advances
    const st = await standingsFromDb(db, leagueId);
    await advancePlayoffs(db, leagueId, st);
    const final = (await db.select().from(matchups).where(and(eq(matchups.leagueId, leagueId), eq(matchups.bracketSlot, "R2-0"))))[0]!;
    expect([final.homeTeamId, final.awayTeamId]).toEqual([id.C, id.D]);
    const third = (await db.select().from(matchups).where(and(eq(matchups.leagueId, leagueId), eq(matchups.bracketSlot, "R2-3RD"))))[0]!;
    expect([third.homeTeamId, third.awayTeamId]).toEqual([id.A, id.B]);
    await finish("R2-0", 30, 70);
    await advancePlayoffs(db, leagueId, st);
    expect(await championOf(db, leagueId)).toBe(id.D);
    expect((await db.select().from(leagues).where(eq(leagues.id, leagueId)))[0]!.status).toBe("complete");
    const view = await bracketView(db, leagueId, st, "d");
    expect(view.champion).toMatchObject({ name: "D", mine: true });
    expect(view.rounds.map((r) => r.name)).toEqual(["Semifinals", "Final"]);
  });
});

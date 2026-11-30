import { PGlite } from "@electric-sql/pglite";
import { fantasyTeams, games, leagues, leagueWeeks, matchups, playerGameStats, players, rosterEntries, schema, teams, users } from "@nhl/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { acceptInvite, createInvite, createLeague, finalizeDueWeeks, getMatchup, getScoreboard, playerDayPoints, updateLeagueSettings, updateScoring, type RosterSlots } from "./index";

// A one-week league: Mon 2026-11-30 .. Sun 2026-12-06, games on Tue and Thu.
const slots: RosterSlots = { C: 1, LW: 0, RW: 0, D: 0, UTIL: 0, G: 1, BN: 1, IR: 0 };

describe("weekly scoring (PGlite)", () => {
  const db = drizzle(new PGlite(), { schema });
  let leagueId = "", mig = "", pal = "", matchupId = "";

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
    await db.insert(users).values([{ id: "mig", name: "Mig", email: "m@example.test" }, { id: "pal", name: "Pal", email: "p@example.test" }]);
    await db.insert(teams).values([{ id: 1, abbrev: "AAA", name: "A" }, { id: 2, abbrev: "BBB", name: "B" }]);
    // Mig: C 10 (team 1), G 11 (team 1), bench C 12 (team 2). Pal: C 20 (team 2), G 21 (team 2), bench C 22.
    await db.insert(players).values([
      { id: 10, firstName: "M", lastName: "C", position: "C", currentTeamId: 1 },
      { id: 11, firstName: "M", lastName: "G", position: "G", currentTeamId: 1 },
      { id: 12, firstName: "M", lastName: "Bench", position: "C", currentTeamId: 2 },
      { id: 20, firstName: "P", lastName: "C", position: "C", currentTeamId: 2 },
      { id: 21, firstName: "P", lastName: "G", position: "G", currentTeamId: 2 },
      { id: 22, firstName: "P", lastName: "Bench", position: "C", currentTeamId: 1 },
    ]);
    const done = new Date("2026-12-04T06:00:00Z");
    await db.insert(games).values([
      { id: 1, season: 20262027, gameType: 2, gameDate: "2026-12-01", startTimeUtc: new Date("2026-12-02T00:00:00Z"), state: "OFF", homeTeamId: 1, awayTeamId: 2, processedAt: done },
      { id: 2, season: 20262027, gameType: 2, gameDate: "2026-12-03", startTimeUtc: new Date("2026-12-04T00:00:00Z"), state: "FUT", homeTeamId: 2, awayTeamId: 1 },
    ]);
    const stat = (gameId: number, playerId: number, teamId: number, goals: number) => ({ gameId, playerId, teamId, position: "C", goals, points: goals, toiSeconds: 1000 });
    const goalie = (gameId: number, playerId: number, teamId: number, decision: string, ga: number) => ({ gameId, playerId, teamId, position: "G", saves: 30, goalsAgainst: ga, decision, toiSeconds: 3600 });
    await db.insert(playerGameStats).values([
      stat(1, 10, 1, 2), stat(1, 22, 1, 3), stat(1, 12, 2, 5), stat(1, 20, 2, 1), goalie(1, 11, 1, "W", 1), goalie(1, 21, 2, "L", 2),
      stat(2, 10, 1, 1), stat(2, 20, 2, 1), goalie(2, 11, 1, "L", 3), goalie(2, 21, 2, "W", 0),
    ]);

    leagueId = await createLeague(db, "mig", { name: "W", teamName: "Mig", maxTeams: 2 }, new Date("2026-11-01T12:00:00Z"));
    await updateLeagueSettings(db, leagueId, "mig", { settings: { roster: slots } }, new Date("2026-11-01T12:00:00Z"));
    await updateScoring(db, leagueId, "mig", { goals: 2, wins: 3, saves: 0.1, goalsAgainst: -1, shutouts: 2 }, new Date("2026-11-01T12:00:00Z"));
    const { token } = await createInvite(db, leagueId, "mig");
    await acceptInvite(db, token, "pal", "Pal");
    await db.update(leagues).set({ status: "active" }).where(eq(leagues.id, leagueId));
    const ts = await db.select().from(fantasyTeams).where(eq(fantasyTeams.leagueId, leagueId));
    mig = ts.find((t) => t.managerUserId === "mig")!.id;
    pal = ts.find((t) => t.managerUserId === "pal")!.id;
    const at = (i: number) => new Date(Date.UTC(2026, 10, 1, 0, i));
    await db.insert(rosterEntries).values([
      { leagueId, teamId: mig, playerId: 10, acquiredVia: "draft", acquiredAt: at(0) },
      { leagueId, teamId: mig, playerId: 11, acquiredVia: "draft", acquiredAt: at(1) },
      { leagueId, teamId: mig, playerId: 12, acquiredVia: "draft", acquiredAt: at(2) },
      { leagueId, teamId: pal, playerId: 20, acquiredVia: "draft", acquiredAt: at(3) },
      { leagueId, teamId: pal, playerId: 21, acquiredVia: "draft", acquiredAt: at(4) },
      { leagueId, teamId: pal, playerId: 22, acquiredVia: "draft", acquiredAt: at(5) },
    ]);
    await db.insert(leagueWeeks).values({ leagueId, week: 1, start: "2026-11-30", end: "2026-12-06", kind: "regular" });
    matchupId = "m1";
    await db.insert(matchups).values({ id: matchupId, leagueId, week: 1, homeTeamId: mig, awayTeamId: pal });
  });

  it("scores only active slots, with the day's scoring", async () => {
    const mid = new Date("2026-12-02T17:00:00Z"); // Wed
    const v = await getMatchup(db, leagueId, matchupId, "mig", "2026-12-01", mid);
    // Tue: Mig C 2 goals = 4, G W + 30 saves - 1 GA = 3 + 3 - 1 = 5 -> 9. Bench player's 5 goals don't count.
    expect(v.home?.daily.find((d) => d.day === "2026-12-01")?.points).toBe(9);
    expect(v.home?.players.find((p) => p.playerId === 12)?.dayPoints).toBe(10);
    expect(v.home?.total).toBe(9);
    // Pal: C 1 goal = 2, G L + 3 - 2 = 1 -> 3
    expect(v.away?.total).toBe(3);
    expect(v.home?.gamesLeft).toBe(2); // Thursday: Mig's C and G both play
  });

  it("breaks a player's day into stat × points, matching the lineup total", async () => {
    const g = await playerDayPoints(db, leagueId, "pal", 11, "2026-12-01");
    expect(g.items).toEqual([
      { stat: "wins", count: 1, weight: 3, points: 3 },
      { stat: "saves", count: 30, weight: 0.1, points: 3 },
      { stat: "goalsAgainst", count: 1, weight: -1, points: -1 },
    ]);
    expect(g.total).toBe(5);
    expect(g.played).toBe(true);
    expect((await playerDayPoints(db, leagueId, "mig", 10, "2026-12-02")).items).toEqual([]);
    await expect(playerDayPoints(db, leagueId, "stranger", 10, "2026-12-01")).rejects.toMatchObject({ code: "not_found" });
  });

  it("finalizes the week once it ends and every game is in", async () => {
    const mon = new Date("2026-12-07T17:00:00Z");
    expect(await finalizeDueWeeks(db, leagueId, mon)).toBe(0); // Thursday's game isn't processed yet
    await db.update(games).set({ state: "OFF", processedAt: new Date("2026-12-04T06:00:00Z") }).where(eq(games.id, 2));
    expect(await finalizeDueWeeks(db, leagueId, mon)).toBe(1);
    const sb = await getScoreboard(db, leagueId, "pal", 1, mon);
    const m = sb.matchups[0]!;
    expect(m.final).toBe(true);
    // Mig 9 + Thu (C 2, G loss 3 - 3 = 0) = 11; Pal 3 + Thu (C 2, G shutout win 3 + 3 + 2 = 8) = 13.
    expect([m.homePoints, m.awayPoints]).toEqual([11, 13]);
    expect(m.winnerTeamId).toBe(pal);
    expect(await finalizeDueWeeks(db, leagueId, mon)).toBe(0);
  });
});

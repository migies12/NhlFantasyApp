import { PGlite } from "@electric-sql/pglite";
import { games, leagues, playerGameStats, players, rosterEntries, schema, teams, users } from "@nhl/db";
import { and, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  acceptInvite, chooseAutopick, createInvite, createLeague, draftableSpots, getDraftState, makePick, pauseDraft,
  placePlayers, processExpiredPicks, rankedPlayerPool, resumeDraft, saveDraftSetup, slotFor, snakeSlots, startDraft,
  teamRoster, undoLastPick, updateLeagueSettings, type NhlPosition, type RosterSlots,
} from "./index";

const roster: RosterSlots = { C: 1, LW: 1, RW: 1, D: 2, UTIL: 1, G: 1, BN: 1, IR: 1 };

describe("draft rules", () => {
  it("snake order reverses every other round", () => {
    expect(snakeSlots(["a", "b", "c"], 3).map((s) => s.teamId).join("")).toBe("abccbaabc");
    expect(snakeSlots(["a", "b"], 2).at(-1)).toEqual({ overall: 4, round: 2, pickInRound: 2, teamId: "a" });
  });
  it("places players by position, then UTIL, then bench", () => {
    expect(draftableSpots(roster)).toBe(8);
    const { placed } = placePlayers(roster, ["C", "C", "C", "G", "G"]);
    expect(placed).toEqual(["C", "UTIL", "BN", "G", null]);
    expect(slotFor(roster, ["G"], "G")).toBe("BN");
    expect(slotFor(roster, ["G", "C", "C", "C"], "G")).toBe(null);
  });
  it("autopick prefers a starting spot over a higher ranked bench player", () => {
    const ranked = [
      { playerId: 1, position: "C" as NhlPosition },
      { playerId: 2, position: "D" as NhlPosition },
    ];
    expect(chooseAutopick(ranked, roster, ["C", "C"])?.playerId).toBe(2);
    expect(chooseAutopick(ranked, roster, [])?.playerId).toBe(1);
  });
});

describe("draft service (PGlite)", () => {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  const t0 = new Date("2026-11-25T12:00:00Z");
  let leagueId = "";

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
    await db.insert(users).values([
      { id: "mig", name: "Mig", email: "mig@example.test" },
      { id: "pal", name: "Pal", email: "pal@example.test" },
    ]);
    await db.insert(teams).values({ id: 1, abbrev: "HOM", name: "Home" });
    await db.insert(games).values({ id: 1, season: 20262027, gameType: 2, gameDate: "2026-11-20", state: "OFF", homeTeamId: 1, awayTeamId: 1 });
    // 120 skaters (so the pool uses this season) + 4 goalies; higher id = more goals.
    const pos = ["C", "L", "R", "D", "D"];
    const ps = Array.from({ length: 120 }, (_, i) => ({ id: 1000 + i, firstName: "S", lastName: String(i), position: pos[i % 5]!, currentTeamId: 1 }));
    const gs = Array.from({ length: 4 }, (_, i) => ({ id: 2000 + i, firstName: "G", lastName: String(i), position: "G", currentTeamId: 1 }));
    await db.insert(players).values([...ps, ...gs]);
    await db.insert(playerGameStats).values([
      ...ps.map((p, i) => ({ gameId: 1, playerId: p.id, teamId: 1, position: p.position, goals: i % 10, toiSeconds: 900 })),
      ...gs.map((g, i) => ({ gameId: 1, playerId: g.id, teamId: 1, position: "G", saves: 20 + i, goalsAgainst: 2, decision: i % 2 ? "W" : "L", toiSeconds: 3600 })),
    ]);
    leagueId = await createLeague(db, "mig", { name: "Draft League", teamName: "Mig", maxTeams: 2 }, t0);
    await updateLeagueSettings(db, leagueId, "mig", { settings: { roster } });
    const { token } = await createInvite(db, leagueId, "mig", {}, t0);
    await acceptInvite(db, token, "pal", "Pal", t0);
  });

  it("ranks the player pool by league scoring", async () => {
    const pool = await rankedPlayerPool(db, leagueId, t0);
    expect(pool).toHaveLength(124);
    expect(pool[0]!.fpts).toBeGreaterThanOrEqual(pool[1]!.fpts);
  });

  it("only the commissioner sets up and starts; rounds are capped by roster size", async () => {
    await expect(saveDraftSetup(db, leagueId, "pal", { rounds: 3, pickSeconds: 60, order: "random" })).rejects.toMatchObject({ code: "forbidden" });
    await expect(saveDraftSetup(db, leagueId, "mig", { rounds: 99, pickSeconds: 60, order: "random" })).rejects.toMatchObject({ code: "invalid_input" });
    const teamIds = (await getDraftState(db, leagueId, "mig", t0)).teams.map((t) => t.id);
    await saveDraftSetup(db, leagueId, "mig", { rounds: 8, pickSeconds: 60, order: teamIds });
    await startDraft(db, leagueId, "mig", t0);
    const s = await getDraftState(db, leagueId, "mig", t0);
    expect(s.draft?.status).toBe("in_progress");
    expect(s.picks).toHaveLength(16);
    expect(s.currentPick?.teamId).toBe(teamIds[0]);
    expect(s.isMyTurn).toBe(true);
    expect((await db.select().from(leagues).where(eq(leagues.id, leagueId)))[0]!.status).toBe("drafting");
  });

  it("enforces turns and availability", async () => {
    await expect(makePick(db, leagueId, "pal", 1119, t0)).rejects.toMatchObject({ code: "forbidden" });
    await makePick(db, leagueId, "mig", 1119, t0);
    await expect(makePick(db, leagueId, "pal", 1119, t0)).rejects.toThrow(/already been drafted/);
    const s = await getDraftState(db, leagueId, "pal", t0);
    expect(s.isMyTurn).toBe(true);
    expect(s.picks[0]!.playerName).toBe("S 119");
  });

  it("autopicks when the clock runs out, catching up missed picks in order", async () => {
    // Pal is on the clock from t0 (60s). Three minutes later: Pal (60s), Pal again (snake, 120s), Mig (180s) expired.
    const later = new Date(t0.getTime() + 181_000);
    expect(await processExpiredPicks(db, leagueId, later)).toBe(3);
    const s = await getDraftState(db, leagueId, "mig", later);
    expect(s.picks.filter((p) => p.playerId).length).toBe(4);
    expect(s.picks.slice(1, 4).every((p) => p.auto)).toBe(true);
    expect(s.currentPick?.overall).toBe(5);
  });

  it("pause, resume and undo", async () => {
    const t1 = new Date(t0.getTime() + 185_000);
    await pauseDraft(db, leagueId, "mig", t1);
    await expect(makePick(db, leagueId, "mig", 1000, t1)).rejects.toThrow(/paused/);
    await resumeDraft(db, leagueId, "mig", t1);
    const before = await getDraftState(db, leagueId, "mig", t1);
    await undoLastPick(db, leagueId, "mig", t1);
    const after = await getDraftState(db, leagueId, "mig", t1);
    expect(after.currentPick?.overall).toBe(before.currentPick!.overall - 1);
    const undonePlayer = before.picks[before.currentPick!.overall - 2]!.playerId!;
    expect(await db.select().from(rosterEntries).where(and(eq(rosterEntries.playerId, undonePlayer), isNull(rosterEntries.releasedAt)))).toHaveLength(0);
  });

  it("finishes the draft, fills rosters by slot, and makes the league active", async () => {
    let now = new Date(t0.getTime() + 200_000);
    for (let i = 0; i < 20; i++) {
      now = new Date(now.getTime() + 61_000);
      await processExpiredPicks(db, leagueId, now);
    }
    const s = await getDraftState(db, leagueId, "mig", now);
    expect(s.draft?.status).toBe("complete");
    expect((await db.select().from(leagues).where(eq(leagues.id, leagueId)))[0]!.status).toBe("active");
    const r = await teamRoster(db, s.myTeamId!, "mig");
    expect(r.players).toHaveLength(8);
    expect(r.players.every((p) => p.slot !== null)).toBe(true);
    expect(r.players.filter((p) => p.position === "G").length).toBeGreaterThanOrEqual(1);
  });
});

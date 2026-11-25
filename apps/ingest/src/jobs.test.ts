import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { NhlClient } from "@nhl/api";
import { games, playerGameOnIce, playerGameStats, schema, skaterSeasonTable, teamSeasonTable } from "@nhl/db";
import { and, eq } from "drizzle-orm";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { processGame, processPendingGames, syncSchedule } from "./jobs";

const GAME = 2026020100;
const HOME = { id: 10, abbrev: "HOM", placeName: { default: "Home" }, commonName: { default: "Hawks" }, score: 1 };
const AWAY = { id: 20, abbrev: "AWY", placeName: { default: "Away" }, commonName: { default: "Wolves" }, score: 0 };
const spot = (teamId: number, playerId: number, positionCode: string) => ({
  teamId, playerId, positionCode, firstName: { default: "P" }, lastName: { default: String(playerId) },
});
const home = [101, 102, 103, 104, 105];
const away = [201, 202, 203, 204, 205];

const responses: Record<string, unknown> = {
  "/schedule/2026-11-20": {
    gameWeek: [
      { date: "2026-11-20", games: [{ id: GAME, season: 20262027, gameType: 2, startTimeUTC: "2026-11-21T00:00:00Z", gameState: "OFF", homeTeam: HOME, awayTeam: AWAY }] },
    ],
  },
  [`/gamecenter/${GAME}/boxscore`]: {
    id: GAME, season: 20262027, gameType: 2, gameDate: "2026-11-20", gameState: "OFF", homeTeam: HOME, awayTeam: AWAY,
    playerByGameStats: {
      homeTeam: {
        forwards: [{ playerId: 101, name: { default: "x" }, position: "C", goals: 1, assists: 0, points: 1, sog: 2, hits: 3, toi: "18:30" }],
        defense: [{ playerId: 102, name: { default: "x" }, position: "D", goals: 0, assists: 1, points: 1, blockedShots: 2, toi: "22:00" }],
        goalies: [{ playerId: 100, name: { default: "g" }, position: "G", saveShotsAgainst: "1/1", decision: "W", toi: "60:00" }],
      },
      awayTeam: {
        forwards: [{ playerId: 201, name: { default: "x" }, position: "L", sog: 1, toi: "17:00" }],
        defense: [],
        goalies: [{ playerId: 200, name: { default: "g" }, position: "G", saveShotsAgainst: "1/2", decision: "L", toi: "59:00" }],
      },
    },
  },
  [`/gamecenter/${GAME}/play-by-play`]: {
    id: GAME, season: 20262027, gameType: 2, gameDate: "2026-11-20", gameState: "OFF", homeTeam: HOME, awayTeam: AWAY,
    rosterSpots: [spot(10, 100, "G"), ...home.map((p) => spot(10, p, "C")), spot(20, 200, "G"), ...away.map((p) => spot(20, p, "L"))],
    plays: [
      { eventId: 1, sortOrder: 1, periodDescriptor: { number: 1, periodType: "REG" }, timeInPeriod: "01:00", situationCode: "1551", typeCode: 506, typeDescKey: "shot-on-goal", homeTeamDefendingSide: "left", details: { eventOwnerTeamId: 10, shootingPlayerId: 101, xCoord: 70, yCoord: 5 } },
      { eventId: 2, sortOrder: 2, periodDescriptor: { number: 1, periodType: "REG" }, timeInPeriod: "02:00", situationCode: "1551", typeCode: 506, typeDescKey: "shot-on-goal", homeTeamDefendingSide: "left", details: { eventOwnerTeamId: 20, shootingPlayerId: 201, xCoord: -70, yCoord: 5 } },
      { eventId: 3, sortOrder: 3, periodDescriptor: { number: 1, periodType: "REG" }, timeInPeriod: "03:00", situationCode: "1551", typeCode: 505, typeDescKey: "goal", homeTeamDefendingSide: "left", details: { eventOwnerTeamId: 10, scoringPlayerId: 101, assist1PlayerId: 102, xCoord: 80, yCoord: 0 } },
    ],
  },
  [`/shiftcharts?cayenneExp=gameId=${GAME}`]: {
    total: 12,
    data: [...[100, ...home].map((p) => [10, p] as const), ...[200, ...away].map((p) => [20, p] as const)].map(([teamId, playerId], i) => ({
      id: i, gameId: GAME, playerId, teamId, period: 1, startTime: "00:00", endTime: "05:00", duration: "05:00", typeCode: 517,
    })),
  },
};

const fakeFetch = (async (url: string) => {
  const key = Object.keys(responses).find((k) => url.endsWith(k));
  if (!key) return new Response("not found", { status: 404 });
  return new Response(JSON.stringify(responses[key]), { status: 200 });
}) as unknown as typeof fetch;

const migrationsFolder = fileURLToPath(new URL("../../../packages/db/migrations", import.meta.url));
let db: ReturnType<typeof drizzle<typeof schema>>;
const api = new NhlClient({ fetchImpl: fakeFetch, minIntervalMs: 0 });

beforeAll(async () => {
  db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder });
});

describe("ingest pipeline (in-memory Postgres)", () => {
  it("syncs the schedule and processes the finished game", async () => {
    expect(await syncSchedule(db, api, "2026-11-20", "2026-11-20")).toBe(1);
    const res = await processPendingGames(db, api, undefined, () => {});
    expect(res).toEqual({ ok: 1, failed: [] });
    const [g] = await db.select().from(games).where(eq(games.id, GAME));
    expect(g?.processedAt).toBeInstanceOf(Date);
  });

  it("stores boxscore and derived on-ice stats", async () => {
    const box = await db.select().from(playerGameStats).where(eq(playerGameStats.gameId, GAME));
    expect(box).toHaveLength(5);
    expect(box.find((r) => r.playerId === 101)).toMatchObject({ goals: 1, toiSeconds: 1110 });
    expect(box.find((r) => r.playerId === 200)).toMatchObject({ saves: 1, shotsAgainst: 2 });

    const [oi] = await db
      .select()
      .from(playerGameOnIce)
      .where(and(eq(playerGameOnIce.playerId, 101), eq(playerGameOnIce.strength, "5v5")));
    expect(oi).toMatchObject({ cf: 2, ca: 1, gf: 1, toiSeconds: 300 });
  });

  it("is idempotent when a game is reprocessed", async () => {
    await processGame(db, api, GAME);
    expect(await db.select().from(playerGameStats).where(eq(playerGameStats.gameId, GAME))).toHaveLength(5);
  });

  it("answers the explorer queries", async () => {
    const skaters = await skaterSeasonTable(db, 20262027);
    expect(skaters[0]).toMatchObject({ playerId: 101, points: 1, cf5v5: 2, ca5v5: 1 });
    const teams = await teamSeasonTable(db, 20262027);
    expect(teams.find((t) => t.abbrev === "HOM")).toMatchObject({ gp: 1, cf: 2, ca: 1, gf: 1 });
  });
});

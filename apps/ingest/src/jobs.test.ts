import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { NhlClient } from "@nhl/api";
import { gameClock, games, playerInjuries, playerNews, players, teams, playerCareer, playerGameLog, playerGameOnIce, playerGameStats, playerStrengthSplits, schema, skaterSeasonTable, teamSeasonTable } from "@nhl/db";
import { and, eq } from "drizzle-orm";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { liveCycle, processGame, processPendingGames, syncConfirmedStarters, syncInjuries, syncNews, syncSeasonTotals, syncSchedule, syncSpecialTeams } from "./jobs";

const GAME = 2026020100;
const HOME = { id: 10, abbrev: "HOM", placeName: { default: "Home" }, commonName: { default: "Hawks" }, score: 1 };
const AWAY = { id: 20, abbrev: "AWY", placeName: { default: "Away" }, commonName: { default: "Wolves" }, score: 0 };
const spot = (teamId: number, playerId: number, positionCode: string) => ({
  teamId, playerId, positionCode, sweaterNumber: playerId % 100, firstName: { default: "P" }, lastName: { default: String(playerId) },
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

  it("falls back to the HTML shift reports when the shift-chart API is empty", async () => {
    const report = (ids: number[]) =>
      ids
        .map(
          (p) => `<td class="playerHeading + border">${p % 100} P, ${p}</td></tr>
<tr><td>1</td><td>1</td><td>0:00 / 20:00</td><td>5:00 / 15:00</td><td>05:00</td><td>&nbsp;</td></tr>`,
        )
        .join("\n");
    const fetchImpl = (async (url: string) => {
      if (url.includes("shiftcharts")) return new Response(JSON.stringify({ data: [], total: 0 }));
      if (url.endsWith("TH020100.HTM")) return new Response(report([100, ...home]));
      if (url.endsWith("TV020100.HTM")) return new Response(report([200, ...away]));
      return fakeFetch(url);
    }) as unknown as typeof fetch;
    const r = await processGame(db, new NhlClient({ fetchImpl, minIntervalMs: 0 }), GAME);
    expect(r).toMatchObject({ shifts: 12, shiftSource: "htmlreports" });
    const [oi] = await db
      .select()
      .from(playerGameOnIce)
      .where(and(eq(playerGameOnIce.playerId, 101), eq(playerGameOnIce.strength, "5v5")));
    expect(oi).toMatchObject({ cf: 2, ca: 1, gf: 1, toiSeconds: 300 });
  });

  it("answers the explorer queries", async () => {
    const skaters = await skaterSeasonTable(db, 20262027);
    expect(skaters[0]).toMatchObject({ playerId: 101, points: 1, cf5v5: 2, ca5v5: 1 });
    const teams = await teamSeasonTable(db, 20262027);
    expect(teams.find((t) => t.abbrev === "HOM")).toMatchObject({ gp: 1, cf: 2, ca: 1, gf: 1 });
  });

  it("keeps preseason games out of player pages", async () => {
    await db.insert(games).values({
      id: 2026010001, season: 20262027, gameType: 1, gameDate: "2026-09-20", startTimeUtc: new Date("2026-09-20T23:00:00Z"),
      state: "FINAL", homeTeamId: 10, awayTeamId: 20,
    });
    await db.insert(playerGameStats).values({ gameId: 2026010001, playerId: 101, teamId: 10, position: "C", goals: 3, points: 3 });
    await db.insert(playerGameOnIce).values({ gameId: 2026010001, playerId: 101, teamId: 10, strength: "5v5", toiSeconds: 999 });
    expect((await playerGameLog(db, 101, 20262027)).map((g) => g.gameId)).toEqual([GAME]);
    const fiveOnFive = (await playerStrengthSplits(db, 101, 20262027)).find((r) => r.strength === "5v5");
    expect(fiveOnFive?.toiSeconds).toBe(300);
  });

  it("computes special-teams units and confirmed starters without errors", async () => {
    // the fixture game is all 5v5, so there are no units to assign yet
    expect(await syncSpecialTeams(db, 20262027)).toBe(0);
    expect(await syncConfirmedStarters(db, api, "2026-11-20")).toBe(0);
  });
});

describe("season totals", () => {
  it("loads every player's season line and replaces it on a re-run", async () => {
    let goals = 10;
    const fetchImpl = (async (url: string) => {
      const report = new URL(url).pathname.split("/en/")[1];
      const gameType = decodeURIComponent(url).includes("gameTypeId=3") ? 3 : 2;
      const data =
        gameType === 3 ? [] :
        report === "skater/summary" ? [{ playerId: 7, skaterFullName: "Old Timer", positionCode: "C", teamAbbrevs: "HOM", gamesPlayed: 50, goals, assists: 5, points: goals + 5, ppGoals: 2, ppPoints: 4, shots: 100, timeOnIcePerGame: 900 }] :
        report === "skater/realtime" ? [{ playerId: 7, hits: 30, blockedShots: 12 }] :
        report === "skater/faceoffwins" ? [{ playerId: 7, totalFaceoffWins: 200, totalFaceoffLosses: 180 }] :
        [{ playerId: 8, goalieFullName: "Old Goalie", teamAbbrevs: "AWY", gamesPlayed: 30, gamesStarted: 29, wins: 15, losses: 10, otLosses: 4, saves: 800, goalsAgainst: 80, shotsAgainst: 880, shutouts: 2 }];
      return new Response(JSON.stringify({ data, total: data.length }));
    }) as typeof fetch;
    const client = new NhlClient({ fetchImpl, minIntervalMs: 0 });
    expect(await syncSeasonTotals(db, client, 20152016, () => {})).toBe(2);
    goals = 12;
    await syncSeasonTotals(db, client, 20152016, () => {});
    const rows = await playerCareer(db, 7);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ season: 20152016, gameType: 2, goals: 12, ppa: 2, hits: 30, fow: 200, toiSeconds: 45000 });
    expect((await playerCareer(db, 8))[0]).toMatchObject({ position: "G", wins: 15, otl: 4 });
  });
});

describe("live watcher (in-memory Postgres)", () => {
  const LIVE = 2026020200;
  const box = responses[`/gamecenter/${GAME}/boxscore`] as Record<string, unknown>;
  const pbp = responses[`/gamecenter/${GAME}/play-by-play`] as Record<string, unknown>;
  const shiftsRes = responses[`/shiftcharts?cayenneExp=gameId=${GAME}`] as { data: { gameId: number }[] };
  let state = "LIVE";
  const liveFetch = (async (url: string) => {
    const body = (x: unknown) => new Response(JSON.stringify(x));
    if (url.endsWith("/score/2026-11-22"))
      return body({
        games: [
          {
            id: LIVE, season: 20262027, gameType: 2, gameDate: "2026-11-22", startTimeUTC: "2026-11-23T00:00:00Z", gameState: state,
            homeTeam: HOME, awayTeam: AWAY, periodDescriptor: { number: 2, periodType: "REG" },
            clock: { timeRemaining: "12:34", secondsRemaining: 754, running: true, inIntermission: false },
          },
        ],
      });
    if (url.endsWith("/score/2026-11-21")) return body({ games: [] });
    if (url.endsWith(`/gamecenter/${LIVE}/boxscore`)) return body({ ...box, id: LIVE, gameDate: "2026-11-22", gameState: state });
    if (url.endsWith(`/gamecenter/${LIVE}/play-by-play`)) return body({ ...pbp, id: LIVE, gameDate: "2026-11-22", gameState: state });
    if (url.endsWith(`gameId=${LIVE}`)) return body({ ...shiftsRes, data: shiftsRes.data.map((r) => ({ ...r, gameId: LIVE })) });
    return new Response("not found", { status: 404 });
  }) as unknown as typeof fetch;
  const liveApi = new NhlClient({ fetchImpl: liveFetch, minIntervalMs: 0 });
  const evening = new Date("2026-11-23T01:00:00Z"); // 8 PM ET on Nov 22

  it("writes stats so far for a game in progress without marking it processed", async () => {
    const r = await liveCycle(db, liveApi, evening, () => {});
    expect(r).toMatchObject({ live: 1, finished: 0 });
    const [g] = await db.select().from(games).where(eq(games.id, LIVE));
    expect(g).toMatchObject({ state: "LIVE", processedAt: null, gameDate: "2026-11-22" });
    expect(await db.select().from(playerGameStats).where(eq(playerGameStats.gameId, LIVE))).toHaveLength(5);
    const [c] = await db.select().from(gameClock).where(eq(gameClock.gameId, LIVE));
    expect(c).toMatchObject({ period: 2, periodType: "REG", clock: "12:34", secondsRemaining: 754, inIntermission: false });
  });

  it("does the full pass once the game is final", async () => {
    state = "OFF";
    const r = await liveCycle(db, liveApi, new Date("2026-11-23T03:00:00Z"), () => {});
    expect(r).toMatchObject({ live: 0, finished: 1 });
    const [g] = await db.select().from(games).where(eq(games.id, LIVE));
    expect(g?.processedAt).toBeInstanceOf(Date);
  });
});

describe("injury report (in-memory Postgres)", () => {
  const report = (name: string, team: string, status = "Injured Reserve", type = "INJURY_STATUS_IR") => ({
    status, date: "2026-11-28T20:09Z", shortComment: `${name} is hurt.`, type: { name: type },
    details: { fantasyStatus: { abbreviation: type === "INJURY_STATUS_IR" ? "IR" : "Day-To-Day" }, type: "Lower Body", returnDate: "2026-12-06" },
    athlete: { displayName: name, firstName: name.split(" ")[0], lastName: name.split(" ")[1], position: { abbreviation: "C" }, team: { abbreviation: team } },
  });
  let feed: unknown;
  const espn = new NhlClient({ fetchImpl: (async (url: string) => {
    if (url.includes("/search/player")) return new Response(JSON.stringify(url.includes("Missing") ? [{ playerId: "9003", name: "Missing Skater", positionCode: "C", teamAbbrev: "TBL" }] : []));
    if (url.endsWith("/player/9003/landing")) return new Response(JSON.stringify({ playerId: 9003, firstName: { default: "Missing" }, lastName: { default: "Skater" }, position: "C", currentTeamId: 99 }));
    return new Response(JSON.stringify(feed));
  }) as unknown as typeof fetch, minIntervalMs: 0 });

  it("replaces the report with the current one, matched by name and team", async () => {
    await db.insert(teams).values({ id: 99, abbrev: "TBL", name: "Tampa Bay Lightning" }).onConflictDoNothing();
    await db.insert(players).values([
      { id: 9001, firstName: "Nikita", lastName: "Kucherov", position: "R", currentTeamId: 99 },
      { id: 9002, firstName: "Brayden", lastName: "Point", position: "C", currentTeamId: 99 },
    ]).onConflictDoNothing();
    feed = { injuries: [{ injuries: [report("Nikita Kucherov", "TB"), report("Brayden Point", "TB", "Day-To-Day", "INJURY_STATUS_DAYTODAY"), report("Ghost Player", "TB"), report("Missing Skater", "TB")] }] };
    const r = await syncInjuries(db, espn, () => {});
    expect(r).toMatchObject({ reports: 4, matched: 3, added: 1, unmatched: ["Ghost Player (TBL)"] });
    const rows = await db.select().from(playerInjuries);
    expect(rows.map((x) => [x.playerId, x.status, x.injury, x.returnDate]).sort()).toEqual([[9001, "IR", "Lower body", "2026-12-06"], [9002, "DTD", "Lower body", "2026-12-06"], [9003, "IR", "Lower body", "2026-12-06"]]);
    // A player the NHL search found is stored, so the next sync matches him without looking him up.
    expect((await db.select().from(players).where(eq(players.id, 9003)))[0]).toMatchObject({ lastName: "Skater", currentTeamId: 99 });

    // Point recovered: he drops out of the next report.
    feed = { injuries: [{ injuries: [report("Nikita Kucherov", "TB")] }] };
    await syncInjuries(db, espn, () => {});
    expect((await db.select().from(playerInjuries)).map((x) => x.playerId)).toEqual([9001]);

    // An empty feed (an outage) keeps the last report.
    feed = { injuries: [] };
    await syncInjuries(db, espn, () => {});
    expect(await db.select().from(playerInjuries)).toHaveLength(1);
  });
});

describe("player news (in-memory Postgres)", () => {
  const item = (id: number, name: string, team: string, published: string, athleteId = id + 5000) => ({
    id, type: "Rotowire", headline: `${name} scored twice.`, story: `<p>${name} had a night &amp; more.</p>`, published,
    categories: [{ type: "athlete", athleteId, athlete: { id: athleteId, description: name } }, { type: "team", team: { abbreviation: team } }],
  });
  let pages: unknown[][] = [];
  const calls: string[] = [];
  const espn = new NhlClient({ fetchImpl: (async (url: string) => {
    calls.push(url);
    if (url.includes("/search/player")) return new Response(JSON.stringify([]));
    const offset = Number(new URL(url).searchParams.get("offset") ?? 0);
    return new Response(JSON.stringify({ headlines: pages[offset / 50] ?? [] }));
  }) as unknown as typeof fetch, minIntervalMs: 0 });
  const now = new Date("2026-11-29T22:00:00Z");

  it("adds new items matched to players, stops at items it has, and prunes old ones", async () => {
    await db.insert(teams).values({ id: 98, abbrev: "EDM", name: "Edmonton Oilers" }).onConflictDoNothing();
    await db.insert(players).values([{ id: 9101, firstName: "Connor", lastName: "McDavid", position: "C", currentTeamId: 98 }]).onConflictDoNothing();
    pages = [[item(1, "Connor McDavid", "EDM", "2026-11-29T20:00:00Z"), item(2, "Nobody Known", "EDM", "2026-11-29T19:00:00Z")]];
    const r = await syncNews(db, espn, { now, log: () => {} });
    expect(r).toMatchObject({ read: 2, added: 1, unmatched: ["Nobody Known (EDM)"] });
    const [row] = await db.select().from(playerNews);
    expect(row).toMatchObject({ id: "espn:1", playerId: 9101, story: "Connor McDavid had a night & more.", sourcePlayerId: "5001" });

    // Next pass: a full first page that holds an item we already have is the only request.
    const full = Array.from({ length: 49 }, (_, k) => item(100 + k, "Connor McDavid", "EDM", "2026-11-29T21:00:00Z", 5001));
    pages = [[...full, item(1, "Connor McDavid", "EDM", "2026-11-29T20:00:00Z")], [item(3, "Connor McDavid", "EDM", "2026-11-29T18:00:00Z")]];
    calls.length = 0;
    const r2 = await syncNews(db, espn, { now, log: () => {} });
    expect(calls).toHaveLength(1);
    expect(r2.added).toBe(49);

    // Items older than 30 days drop out.
    await db.insert(playerNews).values({ id: "espn:old", playerId: 9101, headline: "Old", publishedAt: new Date("2026-10-01T00:00:00Z"), source: "rotowire" });
    pages = [[item(1, "Connor McDavid", "EDM", "2026-11-29T20:00:00Z")]];
    await syncNews(db, espn, { now, log: () => {} });
    expect((await db.select().from(playerNews).where(eq(playerNews.id, "espn:old")))).toHaveLength(0);
  });
});

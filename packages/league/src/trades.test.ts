import { PGlite } from "@electric-sql/pglite";
import { games, playerGameStats, players, schema, teams, trades, users } from "@nhl/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  acceptInvite, cancelTrade, createInvite, createLeague, evaluateTrade, getDraftState, parseTradeProposal, processExpiredPicks,
  proposeTrade, respondToTrade, reviewTrade, saveDraftSetup, startDraft, teamRoster, tradesOverview, updateLeagueSettings,
  type RosterSlots,
} from "./index";

const roster: RosterSlots = { C: 1, LW: 1, RW: 1, D: 2, UTIL: 1, G: 1, BN: 1, IR: 1 };

describe("trade rules", () => {
  it("checks the offer", () => {
    expect(() => parseTradeProposal({ toTeamId: "t" })).toThrow(/at least one player/);
    expect(() => parseTradeProposal({ toTeamId: "t", give: [1], drops: [1] })).toThrow(/both traded and dropped/);
    expect(parseTradeProposal({ toTeamId: "t", give: ["5", 5], get: 6 })).toMatchObject({ give: [5], get: [6], drops: [] });
  });
  it("compares rest-of-season value", () => {
    const p = (playerId: number, fptsPerGame: number, gamesLeft: number) => ({ playerId, name: "", position: "C", fpts: 0, fptsPerGame, gamesLeft });
    expect(evaluateTrade([p(1, 3, 50)], [p(2, 1, 50)]).winner).toBe("proposer");
    expect(evaluateTrade([p(1, 2, 50)], [p(2, 2, 49)]).winner).toBe("even");
  });
});

describe("trades (PGlite)", () => {
  const db = drizzle(new PGlite(), { schema });
  const t0 = new Date("2026-11-25T12:00:00Z");
  let leagueId = "";
  let migTeam = "";
  let palTeam = "";
  const ids = async (teamId: string) => (await teamRoster(db, teamId, "mig")).players.map((p) => p.playerId);
  const pos = async (id: number) => (await db.select().from(players).where(eq(players.id, id)))[0]!.position;
  /** A player from each roster with the same position, so a one-for-one keeps both rosters valid. */
  const pair = async (from: number[], to: number[], skip = 0) => {
    let n = 0;
    for (const a of from) for (const b of to) if ((await pos(a)) === (await pos(b)) && n++ === skip) return [a, b] as const;
    throw new Error("no pair");
  };
  const statusOf = async (id: string) => (await db.select().from(trades).where(eq(trades.id, id)))[0]!.status;

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
    await db.insert(users).values([{ id: "mig", name: "Mig", email: "m@example.test" }, { id: "pal", name: "Pal", email: "p@example.test" }]);
    await db.insert(teams).values({ id: 1, abbrev: "HOM", name: "Home" });
    await db.insert(games).values({ id: 1, season: 20262027, gameType: 2, gameDate: "2026-11-20", state: "OFF", homeTeamId: 1, awayTeamId: 1 });
    const pos = ["C", "L", "R", "D", "D"];
    const ps = Array.from({ length: 120 }, (_, i) => ({ id: 1000 + i, firstName: "S", lastName: String(i), position: pos[i % 5]!, currentTeamId: 1 }));
    const gs = Array.from({ length: 4 }, (_, i) => ({ id: 2000 + i, firstName: "G", lastName: String(i), position: "G", currentTeamId: 1 }));
    await db.insert(players).values([...ps, ...gs]);
    await db.insert(playerGameStats).values([
      ...ps.map((p, i) => ({ gameId: 1, playerId: p.id, teamId: 1, position: p.position, goals: i % 10, toiSeconds: 900 })),
      ...gs.map((g, i) => ({ gameId: 1, playerId: g.id, teamId: 1, position: "G", saves: 20 + i, goalsAgainst: 2, decision: "W", toiSeconds: 3600 })),
    ]);
    leagueId = await createLeague(db, "mig", { name: "T", teamName: "Mig", maxTeams: 2 }, t0);
    await updateLeagueSettings(db, leagueId, "mig", { settings: { roster } });
    const { token } = await createInvite(db, leagueId, "mig", {}, t0);
    await acceptInvite(db, token, "pal", "Pal", t0);
    const s = await getDraftState(db, leagueId, "mig", t0);
    migTeam = s.teams.find((t) => t.mine)!.id;
    palTeam = s.teams.find((t) => !t.mine)!.id;
    await saveDraftSetup(db, leagueId, "mig", { rounds: 8, pickSeconds: 30, order: [migTeam, palTeam] });
    await startDraft(db, leagueId, "mig", t0);
    await processExpiredPicks(db, leagueId, new Date(t0.getTime() + 60 * 60_000));
  });

  it("an accepted one-for-one trade swaps the players", async () => {
    const [give, get] = await pair(await ids(migTeam), await ids(palTeam));
    const { id } = await proposeTrade(db, leagueId, "mig", { toTeamId: palTeam, give: [give], get: [get] }, t0);
    await expect(respondToTrade(db, id, "mig", "accept", t0)).rejects.toThrow(/Only the team receiving/);
    await respondToTrade(db, id, "pal", "accept", t0);
    expect(await statusOf(id)).toBe("completed");
    expect(await ids(migTeam)).toContain(get);
    expect(await ids(palTeam)).toContain(give);
    // An older offer for the same player can't be accepted any more.
    await expect(proposeTrade(db, leagueId, "mig", { toTeamId: palTeam, give: [give], get: [] }, t0)).rejects.toThrow(/no longer on the same team/);
  });

  it("a two-for-one needs a drop on the side that gets more players", async () => {
    const [mine, theirs] = [await ids(migTeam), await ids(palTeam)];
    await expect(proposeTrade(db, leagueId, "mig", { toTeamId: palTeam, give: [mine[1]!], get: [theirs[1]!, theirs[2]!] }, t0)).rejects.toThrow(/Add a player to drop/);
    const { id } = await proposeTrade(db, leagueId, "mig", { toTeamId: palTeam, give: [mine[1]!], get: [theirs[1]!, theirs[2]!], drops: [mine[2]!] }, t0);
    const view = await tradesOverview(db, leagueId, "pal", t0);
    expect(view.trades.find((t) => t.id === id)).toMatchObject({ canRespond: true, canCancel: false });
    await cancelTrade(db, id, "mig", t0);
    expect(await statusOf(id)).toBe("cancelled");
  });

  it("rejecting ends the offer", async () => {
    const [mine, theirs] = [await ids(migTeam), await ids(palTeam)];
    const { id } = await proposeTrade(db, leagueId, "mig", { toTeamId: palTeam, give: [mine[3]!], get: [theirs[3]!] }, t0);
    await respondToTrade(db, id, "pal", "reject", t0);
    expect(await statusOf(id)).toBe("rejected");
    await expect(respondToTrade(db, id, "pal", "accept", t0)).rejects.toThrow(/already answered/);
  });

  it("with commissioner review, an accepted trade waits for approval or a veto", async () => {
    await updateLeagueSettings(db, leagueId, "mig", { settings: { trades: { review: "commissioner" } } });
    const [palGives, migGives] = await pair(await ids(palTeam), await ids(migTeam), 1);
    const { id } = await proposeTrade(db, leagueId, "pal", { toTeamId: migTeam, give: [palGives], get: [migGives] }, t0);
    await respondToTrade(db, id, "mig", "accept", t0);
    expect(await statusOf(id)).toBe("review");
    await expect(reviewTrade(db, id, "pal", "approve", null, t0)).rejects.toThrow(/Only the commissioner/);
    await reviewTrade(db, id, "mig", "veto", "Too lopsided", t0);
    expect(await statusOf(id)).toBe("vetoed");
  });

  it("the commissioner's approval runs the trade", async () => {
    const [palGives, migGives] = await pair(await ids(palTeam), await ids(migTeam), 2);
    const { id } = await proposeTrade(db, leagueId, "pal", { toTeamId: migTeam, give: [palGives], get: [migGives] }, t0);
    await respondToTrade(db, id, "mig", "accept", t0);
    await reviewTrade(db, id, "mig", "approve", null, t0);
    expect(await statusOf(id)).toBe("completed");
    expect(await ids(migTeam)).toContain(palGives);
  });
});

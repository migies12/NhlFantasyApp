import { PGlite } from "@electric-sql/pglite";
import { games, playerGameStats, players, schema, teams, users } from "@nhl/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  acceptInvite, addFreeAgent, cancelClaim, createInvite, createLeague, dropPlayer, getDraftState, leaguePlayers,
  processExpiredPicks, processWaivers, saveDraftSetup, startDraft, submitClaim, teamRoster, updateLeagueSettings,
  waiverOverview, type RosterSlots,
} from "./index";

const roster: RosterSlots = { C: 1, LW: 1, RW: 1, D: 2, UTIL: 1, G: 1, BN: 1, IR: 1 };
const DAY = 86_400_000;

describe("free agents and waivers (PGlite)", () => {
  const db = drizzle(new PGlite(), { schema });
  const t0 = new Date("2026-11-25T12:00:00Z");
  let leagueId = "";
  let migTeam = "";
  let palTeam = "";
  const rosterIds = async (teamId: string, user: string) => (await teamRoster(db, teamId, user)).players.map((p) => p.playerId);
  const freeAgent = async (pos: string) =>
    (await leaguePlayers(db, leagueId, "mig", t0)).players.find((p) => p.availability.kind === "free_agent" && p.position === pos)!.playerId;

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
    leagueId = await createLeague(db, "mig", { name: "W", teamName: "Mig", maxTeams: 2 }, t0);
    await updateLeagueSettings(db, leagueId, "mig", { settings: { roster } });
    const { token } = await createInvite(db, leagueId, "mig", {}, t0);
    await acceptInvite(db, token, "pal", "Pal", t0);
    const s = await getDraftState(db, leagueId, "mig", t0);
    migTeam = s.teams.find((t) => t.mine)!.id;
    palTeam = s.teams.find((t) => !t.mine)!.id;
  });

  it("blocks moves until the draft is done", async () => {
    await expect(addFreeAgent(db, leagueId, "mig", 1000, null, t0)).rejects.toThrow(/draft is complete/);
    await saveDraftSetup(db, leagueId, "mig", { rounds: 8, pickSeconds: 30, order: [migTeam, palTeam] });
    await startDraft(db, leagueId, "mig", t0);
    await processExpiredPicks(db, leagueId, new Date(t0.getTime() + 60 * 60_000));
    expect((await getDraftState(db, leagueId, "mig", t0)).draft?.status).toBe("complete");
    // Reverse of round-1 order: Pal picked second, so Pal is first in line.
    expect((await waiverOverview(db, leagueId, "mig", t0)).order.map((t) => t.id)).toEqual([palTeam, migTeam]);
  });

  it("full roster needs a drop to add a free agent; the dropped player goes on waivers", async () => {
    const fa = await freeAgent("D");
    await expect(addFreeAgent(db, leagueId, "mig", fa, null, t0)).rejects.toThrow(/Choose a player to drop/);
    const mine = await rosterIds(migTeam, "mig");
    const drop = mine[0]!;
    await addFreeAgent(db, leagueId, "mig", fa, drop, t0);
    const after = await rosterIds(migTeam, "mig");
    expect(after).toContain(fa);
    expect(after).not.toContain(drop);
    const list = await leaguePlayers(db, leagueId, "pal", t0);
    expect(list.players.find((p) => p.playerId === drop)?.availability.kind).toBe("waivers");
    await expect(addFreeAgent(db, leagueId, "pal", drop, null, t0)).rejects.toThrow(/on waivers/);
  });

  it("the team first in the waiver order wins, then moves to the back", async () => {
    const onWaivers = (await waiverOverview(db, leagueId, "mig", t0)).open[0]!.playerId;
    const palMine = await rosterIds(palTeam, "pal");
    // Mig has no room (roster full again), so Mig must drop too.
    const migMine = await rosterIds(migTeam, "mig");
    await submitClaim(db, leagueId, "pal", onWaivers, palMine[0]!, t0);
    await submitClaim(db, leagueId, "mig", onWaivers, migMine[1]!, t0);
    await expect(submitClaim(db, leagueId, "mig", onWaivers, migMine[1]!, t0)).rejects.toThrow(/already have a claim/);

    expect(await processWaivers(db, leagueId, new Date(t0.getTime() + DAY))).toBe(0); // not due yet
    const later = new Date(t0.getTime() + 2 * DAY + 1000);
    expect(await processWaivers(db, leagueId, later)).toBe(1);
    expect(await rosterIds(palTeam, "pal")).toContain(onWaivers);
    const o = await waiverOverview(db, leagueId, "mig", later);
    expect(o.order.map((t) => t.id)).toEqual([migTeam, palTeam]);
    expect(o.claims[0]).toMatchObject({ status: "lost" });
    expect(o.moves[0]).toMatchObject({ type: "waiver.won", team: "Pal" });
  });

  it("a claim fails if its drop player is gone by processing time; claims can be cancelled", async () => {
    const now = new Date(t0.getTime() + 3 * DAY);
    const migMine = await rosterIds(migTeam, "mig");
    await dropPlayer(db, leagueId, "mig", migMine[0]!, now); // Mig drops A -> waivers
    const palMine = await rosterIds(palTeam, "pal");
    await submitClaim(db, leagueId, "pal", migMine[0]!, palMine[0]!, now);
    await dropPlayer(db, leagueId, "pal", palMine[0]!, now); // Pal drops the planned drop player early, so Pal has room, but the claim names a player no longer there
    const { id } = await submitClaim(db, leagueId, "mig", palMine[0]!, null, now);
    await expect(cancelClaim(db, id, "pal")).rejects.toMatchObject({ code: "forbidden" }); // only the claiming team
    await cancelClaim(db, id, "mig");
    await processWaivers(db, leagueId, new Date(now.getTime() + 2 * DAY + 1000));
    const claims = (await waiverOverview(db, leagueId, "pal", new Date(now.getTime() + 3 * DAY))).claims;
    expect(claims.find((c) => c.playerId === migMine[0])).toMatchObject({ status: "failed" });
    expect((await waiverOverview(db, leagueId, "mig", now)).claims.find((c) => c.id === id)?.status).toBe("cancelled");
  });

  it("with a 0-day waiver period, dropped players are free agents right away", async () => {
    await updateLeagueSettings(db, leagueId, "mig", { settings: { waivers: { periodDays: 0 } } });
    const now = new Date(t0.getTime() + 10 * DAY);
    const mine = await rosterIds(migTeam, "mig");
    await dropPlayer(db, leagueId, "mig", mine[0]!, now);
    await addFreeAgent(db, leagueId, "pal", mine[0]!, null, now);
    expect(await rosterIds(palTeam, "pal")).toContain(mine[0]);
  });

  it("only your own players can be dropped", async () => {
    const theirs = await rosterIds(palTeam, "pal");
    await expect(dropPlayer(db, leagueId, "mig", theirs[0]!)).rejects.toThrow(/isn't on your roster/);
  });
});

import { PGlite } from "@electric-sql/pglite";
import { fantasyTeams, games, leagues, players, rosterEntries, schema, teams, users } from "@nhl/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  acceptInvite, autoSetWeek, createInvite, createLeague, eligibleSlots, getLineup, nhlToday, resolveLineup, saveLineup, startActive,
  startActivePlayers, updateLeagueSettings, validateLineup, type Assignment, type RosterSlots,
} from "./index";

const slots: RosterSlots = { C: 1, LW: 1, RW: 0, D: 1, UTIL: 1, G: 1, BN: 2, IR: 0 };
const roster = [
  { playerId: 1, position: "C" },
  { playerId: 2, position: "C" },
  { playerId: 3, position: "L" },
  { playerId: 4, position: "D" },
  { playerId: 5, position: "G" },
  { playerId: 6, position: "C" },
];

describe("lineup rules", () => {
  it("eligibility", () => {
    expect(eligibleSlots("L")).toEqual(["LW", "UTIL", "BN", "IR"]);
    expect(eligibleSlots("G")).toEqual(["G", "BN", "IR"]);
  });
  it("keeps saved slots and places newcomers in what is left", () => {
    const saved: Assignment[] = [{ playerId: 2, slot: "C" }, { playerId: 1, slot: "BN" }];
    const l = resolveLineup(roster, saved, slots);
    expect(l.find((a) => a.playerId === 2)?.slot).toBe("C");
    expect(l.find((a) => a.playerId === 1)?.slot).toBe("BN");
    expect(l.find((a) => a.playerId === 6)?.slot).toBe("UTIL");
    expect(() => validateLineup(roster, l, slots)).not.toThrow();
  });
  it("rejects bad lineups", () => {
    const base = resolveLineup(roster, [], slots);
    expect(() => validateLineup(roster, base.map((a) => (a.playerId === 5 ? { ...a, slot: "C" } : a)), slots)).toThrow(/can't play C/);
    expect(() => validateLineup(roster, base.slice(1), slots)).toThrow(/needs a slot/);
    expect(() => validateLineup(roster, base.map((a) => ({ ...a, slot: "BN" })), slots)).toThrow(/Only 2 BN/);
  });
  it("Start Active only fills empty slots and never replaces anyone", () => {
    const cur: Assignment[] = [
      { playerId: 1, slot: "C" }, { playerId: 2, slot: "BN" }, { playerId: 3, slot: "LW" },
      { playerId: 4, slot: "D" }, { playerId: 5, slot: "G" }, { playerId: 6, slot: "BN" },
    ];
    // 1 (no game) keeps C; only UTIL is empty, so the better of 2 and 6 takes it.
    const next = startActive(roster, cur, slots, new Set([2, 6, 3]), new Set(), (id) => (id === 6 ? 5 : 1));
    expect(next.find((a) => a.playerId === 1)!.slot).toBe("C");
    expect(next.find((a) => a.playerId === 6)!.slot).toBe("UTIL");
    expect(next.find((a) => a.playerId === 2)!.slot).toBe("BN");
    expect(next.filter((a, i) => cur[i]!.slot !== "BN" && a.slot !== cur[i]!.slot)).toEqual([]);
  });
});

describe("lineup service (PGlite)", () => {
  const db = drizzle(new PGlite(), { schema });
  // 2026-11-25 20:30 Eastern: the 7:00 PM game has started, the 10:00 PM game hasn't.
  const now = new Date("2026-11-26T01:30:00Z");
  const today = "2026-11-25";
  let leagueId = "", migTeam = "";

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
    await db.insert(users).values([{ id: "mig", name: "Mig", email: "m@example.test" }, { id: "pal", name: "Pal", email: "p@example.test" }]);
    await db.insert(teams).values([{ id: 1, abbrev: "EAR", name: "Early" }, { id: 2, abbrev: "LAT", name: "Late" }, { id: 3, abbrev: "OFF", name: "Off" }]);
    await db.insert(players).values(roster.map((p) => ({ id: p.playerId, firstName: "P", lastName: String(p.playerId), position: p.position, currentTeamId: p.playerId <= 2 ? 1 : p.playerId <= 4 ? 2 : 3 })));
    await db.insert(games).values([
      { id: 1, season: 20262027, gameType: 2, gameDate: today, startTimeUtc: new Date("2026-11-26T00:00:00Z"), state: "LIVE", homeTeamId: 1, awayTeamId: 3 },
      { id: 2, season: 20262027, gameType: 2, gameDate: today, startTimeUtc: new Date("2026-11-26T03:00:00Z"), state: "FUT", homeTeamId: 2, awayTeamId: 3 },
    ]);
    leagueId = await createLeague(db, "mig", { name: "L", teamName: "Mig", maxTeams: 2 });
    await updateLeagueSettings(db, leagueId, "mig", { settings: { roster: slots } });
    const { token } = await createInvite(db, leagueId, "mig");
    await acceptInvite(db, token, "pal", "Pal");
    await db.update(leagues).set({ status: "active" }).where(eq(leagues.id, leagueId));
    migTeam = (await db.select().from(fantasyTeams).where(eq(fantasyTeams.managerUserId, "mig")))[0]!.id;
    await db.insert(rosterEntries).values(roster.map((p, i) => ({ leagueId, teamId: migTeam, playerId: p.playerId, acquiredVia: "draft", acquiredAt: new Date(Date.UTC(2026, 10, 1, 0, i)) })));
  });

  it("uses Eastern dates", () => {
    expect(nhlToday(now)).toBe(today);
  });

  it("shows games and locks players whose game has started", async () => {
    const v = await getLineup(db, migTeam, "mig", today, now);
    expect(v.editable).toBe(true);
    const p1 = v.players.find((p) => p.playerId === 1)!;
    expect(p1.locked).toBe(true);
    expect(p1.game?.opponent).toBe("OFF");
    expect(v.players.find((p) => p.playerId === 3)!.locked).toBe(false);
    expect((await getLineup(db, migTeam, "pal", today, now)).editable).toBe(false);
  });

  it("refuses moving a locked player and saves allowed changes", async () => {
    const v = await getLineup(db, migTeam, "mig", today, now);
    const cur = v.players.map((p) => ({ playerId: p.playerId, slot: p.slot }));
    const swapLocked = cur.map((a) => (a.playerId === 1 ? { ...a, slot: "BN" as const } : a.playerId === 6 ? { ...a, slot: "C" as const } : a));
    await expect(saveLineup(db, migTeam, "mig", today, swapLocked, now)).rejects.toThrow(/locked/);
    await expect(saveLineup(db, migTeam, "pal", today, cur, now)).rejects.toMatchObject({ code: "forbidden" });
    await expect(saveLineup(db, migTeam, "mig", "2026-11-24", cur, now)).rejects.toThrow(/Past days/);
    const benchLW = cur.map((a) => (a.playerId === 3 ? { ...a, slot: "BN" as const } : a));
    await saveLineup(db, migTeam, "mig", today, benchLW, now);
    expect((await getLineup(db, migTeam, "mig", today, now)).players.find((p) => p.playerId === 3)!.slot).toBe("BN");
  });

  it("auto-sets the rest of the week, only for the manager", async () => {
    await expect(autoSetWeek(db, migTeam, "pal", today, now)).rejects.toMatchObject({ code: "forbidden" });
    const { days } = await autoSetWeek(db, migTeam, "mig", today, now);
    expect(days[0]).toBe(today);
    expect(days).toHaveLength(7); // no league weeks here: today plus six days
    const v = await getLineup(db, migTeam, "mig", today, now);
    expect(v.players.find((p) => p.playerId === 1)!.locked).toBe(true); // locked player untouched
    expect(v.players.find((p) => p.playerId === 3)!.slot).toBe("LW"); // plays tonight at 10, starts
  });

  it("carries a saved day forward and Start Active fills slots", async () => {
    const tomorrow = "2026-11-26";
    const next = await startActivePlayers(db, migTeam, "mig", tomorrow, now);
    expect(next).toHaveLength(6);
    const t = await getLineup(db, migTeam, "mig", "2026-11-27", now);
    expect(t.players.map((p) => p.slot).sort()).toEqual(next.map((a) => a.slot).sort());
  });
});

import { optimizeDay } from "./lineup";
describe("optimizeDay", () => {
  const s: RosterSlots = { C: 1, LW: 1, RW: 0, D: 1, UTIL: 1, G: 1, BN: 2, IR: 0 };
  const cur: Assignment[] = [
    { playerId: 1, slot: "C" }, { playerId: 2, slot: "UTIL" }, { playerId: 3, slot: "LW" },
    { playerId: 4, slot: "D" }, { playerId: 5, slot: "G" }, { playerId: 6, slot: "BN" },
  ];
  const value = (id: number) => ({ 1: 3, 2: 1, 6: 2 })[id] ?? 1;
  it("starts the best players who play, benches the idle", () => {
    const next = optimizeDay(roster, cur, s, new Set([1, 2, 6, 4]), new Set(), value);
    expect(next.find((a) => a.playerId === 1)!.slot).toBe("C");
    expect(next.find((a) => a.playerId === 6)!.slot).toBe("UTIL"); // 6 beats 2
    expect(next.find((a) => a.playerId === 2)!.slot).toBe("BN");
    expect(next.find((a) => a.playerId === 3)!.slot).toBe("BN"); // no game
    expect(() => validateLineup(roster, next, s)).not.toThrow();
  });
  it("keeps a full bench for players who have nowhere else to go", () => {
    // Three idle centres and an idle defenceman, one bench spot: the D takes his own open slot.
    const slots: RosterSlots = { C: 1, LW: 0, RW: 0, D: 1, UTIL: 1, G: 0, BN: 1, IR: 0 };
    const r = [
      { playerId: 10, position: "D" }, { playerId: 11, position: "C" }, { playerId: 12, position: "C" }, { playerId: 13, position: "C" },
    ] as typeof roster;
    const next = optimizeDay(r, [], slots, new Set(), new Set(), () => 1);
    expect(() => validateLineup(r, next, slots)).not.toThrow();
    expect(next.find((a) => a.playerId === 10)!.slot).toBe("D");
  });
  it("never moves locked players", () => {
    const next = optimizeDay(roster, cur, s, new Set([6]), new Set([2]), value);
    expect(next.find((a) => a.playerId === 2)!.slot).toBe("UTIL");
    expect(next.find((a) => a.playerId === 6)!.slot).toBe("C");
  });
});

describe("IR slot: injured reserve or out only", () => {
  const s: RosterSlots = { C: 1, LW: 1, RW: 0, D: 1, UTIL: 1, G: 1, BN: 1, IR: 1 };
  const team = [
    { playerId: 1, position: "C" },
    { playerId: 2, position: "C" },
    { playerId: 3, position: "L" },
    { playerId: 4, position: "D" },
    { playerId: 5, position: "G" },
    { playerId: 6, position: "C" },
  ];
  const base: Assignment[] = [
    { playerId: 1, slot: "C" }, { playerId: 2, slot: "UTIL" }, { playerId: 3, slot: "LW" },
    { playerId: 4, slot: "D" }, { playerId: 5, slot: "G" }, { playerId: 6, slot: "BN" },
  ];
  const onIr = (ids: number[]) => (id: number) => ids.includes(id);

  it("rejects putting a healthy player on IR and accepts an injured one", () => {
    const toIr = base.map((a) => (a.playerId === 6 ? { ...a, slot: "IR" as const } : a));
    expect(() => validateLineup(team, toIr, s, onIr([]), base)).toThrow(/injured reserve or out/);
    expect(() => validateLineup(team, toIr, s, onIr([6]), base)).not.toThrow();
  });

  it("lets a player already on IR stay after he gets healthy", () => {
    const ir = base.map((a) => (a.playerId === 6 ? { ...a, slot: "IR" as const } : a));
    expect(() => validateLineup(team, ir, s, onIr([]), ir)).not.toThrow();
  });

  it("never parks a new healthy player on IR", () => {
    const full: RosterSlots = { ...s, BN: 0 };
    const placed = resolveLineup(team, base.slice(0, 5), full, onIr([]));
    expect(placed.find((a) => a.playerId === 6)?.slot).toBe("BN"); // over the limit, flagged by validateLineup
    expect(resolveLineup(team, base.slice(0, 5), full, onIr([6])).find((a) => a.playerId === 6)?.slot).toBe("IR");
  });

  it("auto lineup brings a healthy player off IR when there's room, keeps an injured one there", () => {
    const ir = base.map((a) => (a.playerId === 6 ? { ...a, slot: "IR" as const } : a));
    expect(optimizeDay(team, ir, s, new Set(), new Set(), () => 0, onIr([])).find((a) => a.playerId === 6)?.slot).toBe("BN");
    expect(optimizeDay(team, ir, s, new Set(), new Set(), () => 0, onIr([6])).find((a) => a.playerId === 6)?.slot).toBe("IR");
  });
});

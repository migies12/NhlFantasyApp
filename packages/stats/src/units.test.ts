import { describe, expect, it } from "vitest";
import { assignUnits, specialTeamsUsage, type UnitGame } from "./units";
import type { Shift } from "./types";

const HOME = 10;
const AWAY = 20;
const HG = 100;
const AG = 200;
const goalies = new Set([HG, AG]);
const sh = (teamId: number, playerId: number, start: number, end: number): Shift => ({ gameId: 1, playerId, teamId, start, end });
const line = (teamId: number, ids: number[], start: number, end: number) => ids.map((p) => sh(teamId, p, start, end));

// Home team, one game:
//   0-100   5v5 (doesn't count)
//   100-190 home PP 5v4, unit A = 101-105
//   190-230 home PP 5v4, unit B = 106-110
//   300-360 home PK 4v5: F 111,112 + D 121,122
//   360-400 home PK 4v5: F 113,114 + D 123,124
//   500-560 away pulls goalie: 5v6 with no away goalie (not a PK)
const awayFive = [201, 202, 203, 204, 205];
const shifts: Shift[] = [
  sh(HOME, HG, 0, 600),
  sh(AWAY, AG, 0, 500),
  ...line(HOME, [101, 102, 103, 104, 105], 0, 100),
  ...line(AWAY, awayFive, 0, 100),
  ...line(HOME, [101, 102, 103, 104, 105], 100, 190),
  ...line(HOME, [106, 107, 108, 109, 110], 190, 230),
  ...line(AWAY, awayFive.slice(0, 4), 100, 230),
  ...line(HOME, [111, 112, 121, 122], 300, 360),
  ...line(HOME, [113, 114, 123, 124], 360, 400),
  ...line(AWAY, awayFive, 300, 400),
  ...line(HOME, [131, 132, 133, 134, 135], 500, 560),
  ...line(AWAY, [...awayFive, 206], 500, 560),
];
const games: UnitGame[] = [{ homeTeamId: HOME, awayTeamId: AWAY, shifts }];
const positions = new Map<number, string>([121, 122, 123, 124].map((id) => [id, "D"]));

describe("special-teams units", () => {
  const usage = specialTeamsUsage(games, HOME, goalies);

  it("measures PP and PK time per player, ignoring pulled-goalie play", () => {
    expect(usage.seconds.PP.get(101)).toBe(90);
    expect(usage.seconds.PP.get(106)).toBe(40);
    expect(usage.seconds.PK.get(111)).toBe(60);
    expect(usage.seconds.PK.has(131)).toBe(false);
    expect(usage.seconds.PP.has(131)).toBe(false);
  });

  it("labels PP1/PP2 by group and PK1/PK2 by forward and defence pairs", () => {
    const units = assignUnits(usage, positions);
    const ids = (kind: string, unit: number) => units.filter((u) => u.kind === kind && u.unit === unit).map((u) => u.playerId).sort();
    expect(ids("PP", 1)).toEqual([101, 102, 103, 104, 105]);
    expect(ids("PP", 2)).toEqual([106, 107, 108, 109, 110]);
    expect(ids("PK", 1)).toEqual([111, 112, 121, 122]);
    expect(ids("PK", 2)).toEqual([113, 114, 123, 124]);
    expect(units.find((u) => u.playerId === 101)?.secondsPerGame).toBe(90);
  });

  it("works from the away team's side", () => {
    const away = assignUnits(specialTeamsUsage(games, AWAY, goalies), new Map());
    // away killed 130 s with 201-204 and was on the PP 300-400
    expect(away.filter((u) => u.kind === "PP" && u.unit === 1).map((u) => u.playerId).sort()).toEqual(awayFive);
    expect(away.filter((u) => u.kind === "PK" && u.unit === 1).map((u) => u.playerId).sort()).toEqual([201, 202]);
  });
});

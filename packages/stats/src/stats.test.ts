import { describe, expect, it } from "vitest";
import type { PlayByPlayResponse } from "@nhl/api";
import { normalizePlayByPlay, shotGeometry } from "./normalize";
import { onIceShotCounts, pdo } from "./corsi";
import { toiByStrength } from "./toi";
import { parseSituationCode, strengthFor } from "./strength";
import { fantasyPoints, PRESETS, rankByFantasyPoints } from "./fantasy";
import type { Shift } from "./types";

const HOME = 10;
const AWAY = 20;
const HG = 100; // home goalie
const AG = 200; // away goalie
const homeSkaters = [101, 102, 103, 104, 105];
const awaySkaters = [201, 202, 203, 204, 205];

const pbp: PlayByPlayResponse = {
  id: 1,
  season: 20262027,
  gameType: 2,
  gameDate: "2026-11-24",
  gameState: "OFF",
  homeTeam: { id: HOME, abbrev: "HOM" },
  awayTeam: { id: AWAY, abbrev: "AWY" },
  plays: [
    // home shot on goal at 1:00, home attacks right (defends left)
    { eventId: 1, sortOrder: 1, periodDescriptor: { number: 1, periodType: "REG" }, timeInPeriod: "01:00", situationCode: "1551", typeCode: 506, typeDescKey: "shot-on-goal", homeTeamDefendingSide: "left", details: { eventOwnerTeamId: HOME, shootingPlayerId: 101, goalieInNetId: AG, xCoord: 69, yCoord: 0, shotType: "wrist" } },
    // away attempt blocked by home: the live API lists the shooting team as owner
    { eventId: 2, sortOrder: 2, periodDescriptor: { number: 1, periodType: "REG" }, timeInPeriod: "02:00", situationCode: "1551", typeCode: 508, typeDescKey: "blocked-shot", homeTeamDefendingSide: "left", details: { eventOwnerTeamId: AWAY, shootingPlayerId: 201, blockingPlayerId: 102, xCoord: -60, yCoord: 10 } },
    // home goal at 3:00 on a power play (away has 4 skaters)
    { eventId: 3, sortOrder: 3, periodDescriptor: { number: 1, periodType: "REG" }, timeInPeriod: "03:00", situationCode: "1451", typeCode: 505, typeDescKey: "goal", homeTeamDefendingSide: "left", details: { eventOwnerTeamId: HOME, scoringPlayerId: 101, assist1PlayerId: 102, goalieInNetId: AG, xCoord: 80, yCoord: 9 } },
  ],
};

// Everyone plays 0:00-4:00, except away skater 205 who sits from 2:30 (penalty).
const shifts: Shift[] = [
  ...[HG, ...homeSkaters].map((p) => ({ gameId: 1, playerId: p, teamId: HOME, start: 0, end: 240 })),
  ...[AG, ...awaySkaters.slice(0, 4)].map((p) => ({ gameId: 1, playerId: p, teamId: AWAY, start: 0, end: 240 })),
  { gameId: 1, playerId: 205, teamId: AWAY, start: 0, end: 150 },
];
const goalies = new Set([HG, AG]);

describe("strength", () => {
  it("parses situation codes", () => {
    const s = parseSituationCode("1451")!;
    expect(s).toEqual({ awayGoalie: true, awaySkaters: 4, homeSkaters: 5, homeGoalie: true });
    expect(strengthFor(s, true)).toBe("PP");
    expect(strengthFor(s, false)).toBe("SH");
    expect(strengthFor(parseSituationCode("0651")!, true)).toBe("EN-for");
    expect(parseSituationCode("bad")).toBeNull();
  });
});

describe("normalizePlayByPlay", () => {
  const ev = normalizePlayByPlay(pbp);
  it("credits blocked shots to the shooting team", () => {
    expect(ev[1]!.teamId).toBe(AWAY);
    expect(ev[1]!.playerId).toBe(201);
  });
  it("uses the shooter's roster team when the owner is the blocking team (older data)", () => {
    const legacy: PlayByPlayResponse = {
      ...pbp,
      rosterSpots: [{ teamId: AWAY, playerId: 201, firstName: { default: "A" }, lastName: { default: "B" }, positionCode: "C" }],
      plays: [{ ...pbp.plays[1]!, details: { ...pbp.plays[1]!.details, eventOwnerTeamId: HOME } }],
    };
    expect(normalizePlayByPlay(legacy)[0]!.teamId).toBe(AWAY);
  });
  it("computes shot distance to the attacked net", () => {
    expect(ev[0]!.shotDistance).toBe(20);
    expect(ev[0]!.shotAngle).toBe(0);
    expect(ev[0]!.t).toBe(60);
  });
  it("handles the away team attacking left", () => {
    const g = shotGeometry(pbp.plays[1]!, false)!;
    expect(g.distance).toBeCloseTo(Math.hypot(29, 10), 1);
  });
});

describe("onIceShotCounts", () => {
  const rows = onIceShotCounts(normalizePlayByPlay(pbp), shifts, goalies);
  const get = (pid: number, s: string) => rows.find((r) => r.playerId === pid && r.strength === s);

  it("counts 5v5 Corsi for and against", () => {
    expect(get(101, "5v5")).toMatchObject({ cf: 1, ca: 1, ff: 1, fa: 0, sf: 1 });
    expect(get(201, "5v5")).toMatchObject({ cf: 1, ca: 1, ff: 0, fa: 1 });
  });
  it("puts the PP goal in PP / SH buckets and skips goalies", () => {
    expect(get(101, "PP")).toMatchObject({ cf: 1, gf: 1 });
    expect(get(201, "SH")).toMatchObject({ ca: 1, ga: 1 });
    expect(get(205, "SH")).toBeUndefined(); // in the box
    expect(rows.some((r) => goalies.has(r.playerId))).toBe(false);
  });
  it("computes PDO", () => {
    expect(pdo({ gf: 1, sf: 10, ga: 1, sa: 10 })).toBeCloseTo(1.0);
  });
});

describe("toiByStrength", () => {
  const rows = toiByStrength(shifts, HOME, AWAY, goalies);
  it("splits time by strength from shifts", () => {
    const pp = rows.find((r) => r.playerId === 101 && r.strength === "PP");
    const ev = rows.find((r) => r.playerId === 101 && r.strength === "5v5");
    expect(ev?.seconds).toBe(150);
    expect(pp?.seconds).toBe(90);
    expect(rows.find((r) => r.playerId === 205)?.seconds).toBe(150);
  });
});

describe("fantasy", () => {
  it("scores with custom weights", () => {
    expect(fantasyPoints({ goals: 2, assists: 1, sog: 5, hits: 3 }, PRESETS.points!.rules)).toBe(5.8);
    expect(fantasyPoints({ hits: 10 }, { hits: 1, goals: 99 })).toBe(10);
  });
  it("ranks players", () => {
    const r = rankByFantasyPoints([{ id: 1, line: { goals: 1 } }, { id: 2, line: { goals: 3 } }], { goals: 1 });
    expect(r.map((x) => [x.id, x.rank])).toEqual([[2, 1], [1, 2]]);
  });
});

import { SCORABLE_STATS as ALL_STATS, SCORING_SECTIONS } from "./fantasy";
describe("scoring sections", () => {
  it("cover every scorable stat exactly once", () => {
    const listed = SCORING_SECTIONS.flatMap((s) => s.stats);
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual(Object.keys(ALL_STATS).sort());
  });
});

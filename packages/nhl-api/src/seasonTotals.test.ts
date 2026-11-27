import { describe, expect, it } from "vitest";
import { goalieTotals, mergeSkaterReports, statsReport } from "./seasonTotals";
import { NhlClient } from "./client";

describe("season totals", () => {
  it("merges the three skater reports into one line per player", () => {
    const [row] = mergeSkaterReports(
      20252026,
      2,
      [{ playerId: 1, skaterFullName: "A Player", positionCode: "C", teamAbbrevs: "TOR,BOS", gamesPlayed: 10, goals: 4, assists: 6, points: 10, plusMinus: 2, penaltyMinutes: 4, ppGoals: 1, ppPoints: 3, shGoals: 1, shPoints: 1, gameWinningGoals: 1, shots: 30, timeOnIcePerGame: 1000.4 }],
      [{ playerId: 1, hits: 12, blockedShots: 5, takeaways: 3, giveaways: 2 }],
      [{ playerId: 1, totalFaceoffWins: 50, totalFaceoffLosses: 40 }],
    );
    expect(row).toMatchObject({ teams: "TOR, BOS", ppa: 2, sha: 0, hits: 12, blocks: 5, fow: 50, fol: 40, toiSeconds: 10004, wins: null });
  });

  it("treats missing numbers as zero and keeps goalie stats", () => {
    const [g] = goalieTotals(20252026, 2, [{ playerId: 2, goalieFullName: "A Goalie", gamesPlayed: 5, gamesStarted: 4, wins: 3, losses: 1, otLosses: null, saves: 120, goalsAgainst: 9, shotsAgainst: 129, shutouts: 1 }]);
    expect(g).toMatchObject({ position: "G", otl: 0, wins: 3, saves: 120, sog: 0 });
  });

  it("pages through a report until it has every row", async () => {
    const urls: string[] = [];
    const fetchImpl = (async (url: string) => {
      urls.push(url);
      const start = Number(new URL(url).searchParams.get("start"));
      const data = start === 0 ? Array.from({ length: 100 }, (_, i) => ({ playerId: i })) : [{ playerId: 100 }];
      return new Response(JSON.stringify({ data, total: 101 }));
    }) as typeof fetch;
    const rows = await statsReport(new NhlClient({ fetchImpl, minIntervalMs: 0 }), "skater/summary", 20252026, 2);
    expect(rows).toHaveLength(101);
    expect(urls).toHaveLength(2);
  });
});

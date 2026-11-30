import { describe, expect, it } from "vitest";
import { parseEspnNews } from "./news";

describe("ESPN player news", () => {
  it("keeps items about exactly one player, in our team abbreviations, as plain text", () => {
    const list = parseEspnNews({
      headlines: [
        {
          id: 1, headline: "Kopitar was scratched.", story: "<p>He&rsquo;s day to day &amp; resting.</p>", published: "2026-11-29T20:00:00Z",
          categories: [{ type: "athlete", athleteId: 7, athlete: { id: 7, description: "Anze Kopitar" } }, { type: "team", team: { abbreviation: "LA" } }],
        },
        { id: 2, headline: "Two players", published: "2026-11-29T20:00:00Z", categories: [{ type: "athlete", athleteId: 1, athlete: { description: "A B" } }, { type: "athlete", athleteId: 2, athlete: { description: "C D" } }] },
        { id: 3, headline: "No date", categories: [{ type: "athlete", athleteId: 3, athlete: { description: "E F" } }] },
      ],
    });
    expect(list).toEqual([
      {
        id: "espn:1", sourcePlayerId: "7", name: "Anze Kopitar", firstName: "Anze", lastName: "Kopitar", team: "LAK", position: null,
        headline: "Kopitar was scratched.", story: "He's day to day & resting.", publishedAt: new Date("2026-11-29T20:00:00Z"),
      },
    ]);
  });
});

import { describe, expect, it } from "vitest";
import { matchInjuries, nameKey, parseEspnInjuries, type EspnInjury } from "./injuries";

let seq = 0;
const entry = (over: Partial<EspnInjury> & { name: string; team: string; pos?: string; fantasy?: string; typeName?: string }): EspnInjury => ({
  id: "1",
  status: over.status ?? "Injured Reserve",
  date: over.date ?? "2026-11-28T20:09Z",
  shortComment: "Placed on IR Saturday.",
  longComment: "Will miss at least a week.",
  type: { name: over.typeName ?? "INJURY_STATUS_IR" },
  details: { fantasyStatus: { abbreviation: over.fantasy ?? "IR" }, type: "Upper Body", returnDate: "2026-12-06" },
  athlete: {
    displayName: over.name,
    firstName: over.name.split(" ")[0],
    lastName: over.name.split(" ").slice(1).join(" "),
    position: { abbreviation: over.pos ?? "C" },
    team: { abbreviation: over.team },
    links: [{ href: `https://www.espn.com/nhl/player/_/id/${++seq}` }],
  },
});

describe("ESPN injuries", () => {
  it("maps statuses, teams, positions and labels to ours", () => {
    const list = parseEspnInjuries({
      injuries: [
        { injuries: [entry({ name: "A.J. Greer", team: "ANA", pos: "LW", fantasy: "IR-LT" })] },
        { injuries: [entry({ name: "Quinton Byfield", team: "LA", status: "Day-To-Day", typeName: "INJURY_STATUS_DAYTODAY", fantasy: "Day-To-Day" })] },
        { injuries: [entry({ name: "Some Goon", team: "TB", status: "Suspension", typeName: "INJURY_STATUS_SUSPENSION", fantasy: "OUT" })] },
        { injuries: [entry({ name: "David Pastrnak", team: "BOS", pos: "RW", status: "Out", typeName: "INJURY_STATUS_OUT", fantasy: "OUT" })] },
      ],
    });
    expect(list.map((r) => [r.name, r.team, r.position, r.status])).toEqual([
      ["A.J. Greer", "ANA", "L", "IR-LT"],
      ["Quinton Byfield", "LAK", "C", "DTD"],
      ["Some Goon", "TBL", "C", "SUSP"],
      ["David Pastrnak", "BOS", "R", "OUT"],
    ]);
    expect(list[0]).toMatchObject({ injury: "Upper body", returnDate: "2026-12-06", note: "Placed on IR Saturday.", sourcePlayerId: "1" });
  });

  it("skips entries without a name or a known status and survives missing fields", () => {
    expect(parseEspnInjuries({ injuries: [{ injuries: [{ status: "Active", athlete: { displayName: "X" } }, { status: "Out" }] }] })).toEqual([]);
    expect(parseEspnInjuries({})).toEqual([]);
    const [junk] = parseEspnInjuries({ injuries: [{ injuries: [{ ...entry({ name: "Leo Carlsson", team: "ANA" }), shortComment: "ir", longComment: "day-to-day" }] }] });
    expect(junk).toMatchObject({ note: null, detail: null });
  });

  it("matches names across accents, nicknames and namesakes", () => {
    expect(nameKey("Alexis Lafrenière")).toBe(nameKey("alexis lafreniere"));
    const players = [
      { id: 1, firstName: "Alexis", lastName: "Lafrenière", position: "L", team: "NYR" },
      { id: 2, firstName: "Sebastian", lastName: "Aho", position: "C", team: "CAR" },
      { id: 3, firstName: "Sebastian", lastName: "Aho", position: "D", team: "NYI" },
      { id: 4, firstName: "Alexander", lastName: "Wennberg", position: "C", team: "SJS" },
    ];
    const reports = parseEspnInjuries({
      injuries: [
        { injuries: [entry({ name: "Alexis Lafreniere", team: "NYR", pos: "LW" })] },
        { injuries: [entry({ name: "Sebastian Aho", team: "NYI", pos: "D" })] },
        { injuries: [entry({ name: "Alex Wennberg", team: "SJ" })] },
        { injuries: [entry({ name: "Nobody Known", team: "TOR" })] },
      ],
    });
    const { matched, unmatched } = matchInjuries(reports, players);
    expect(matched.map((m) => [m.report.name, m.playerId])).toEqual([["Alexis Lafreniere", 1], ["Sebastian Aho", 3], ["Alex Wennberg", 4]]);
    expect(unmatched.map((r) => r.name)).toEqual(["Nobody Known"]);
  });
});

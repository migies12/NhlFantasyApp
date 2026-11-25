import { describe, expect, it, vi } from "vitest";
import { NhlClient } from "./client";
import { parseShiftReport } from "./shiftReport";

// Trimmed from a real TH report (2026020160), structure unchanged.
const heading = (n: string) =>
  `<tr>\n<td align="center" valign="top" class="playerHeading + border" colspan="8">${n}</td>\n</tr>
<tr>
<td class="heading + lborder + bborder" align="center" valign="middle">Shift #</td>
<td class="heading + lborder + bborder" align="center" valign="middle">Per</td>
<td class="heading + lborder + bborder" align="center">Start of Shift<br>Elapsed / Game</td>
<td class="heading + lborder + bborder" align="center">End of Shift<br>Elapsed / Game</td>
<td class="heading + lborder + bborder" align="center" valign="middle">Duration</td>
<td class="heading + lborder + bborder + rborder" align="center" valign="middle">Event<br><span class="note">G=Goal<br>P=Penalty</span></td>
</tr>`;
const row = (n: number, per: string, start: string, end: string, ev = "&nbsp;") =>
  `<tr class="oddColor">
<td align="center" class="lborder + bborder">${n}</td>
<td align="center" class="lborder + bborder">${per}</td>
<td align="center" class="lborder + bborder">${start}</td>
<td align="center" class="lborder + bborder">${end}</td>
<td align="center" class="lborder + bborder">00:00</td>
<td align="center" class="lborder + bborder + rborder">${ev}</td>
</tr>`;
const html = [
  heading("6 BROBERG, PHILIP"),
  row(1, "1", "0:45 / 19:15", "1:50 / 18:10"),
  row(2, "OT", "2:10 / 2:50", "2:55 / 2:05", "G"),
  // per-period summary rows that follow each player's shifts
  `<tr><td>1</td><td>12</td><td>15:02</td><td>01:15</td></tr>`,
  heading("30 BINNINGTON, JORDAN"),
  row(1, "1", "0:00 / 20:00", "20:00 / 0:00"),
].join("\n");

describe("parseShiftReport", () => {
  it("reads every shift with its player and period", () => {
    expect(parseShiftReport(html)).toEqual([
      { sweaterNumber: 6, name: "BROBERG, PHILIP", period: 1, startTime: "0:45", endTime: "1:50" },
      { sweaterNumber: 6, name: "BROBERG, PHILIP", period: 4, startTime: "2:10", endTime: "2:55" },
      { sweaterNumber: 30, name: "BINNINGTON, JORDAN", period: 1, startTime: "0:00", endTime: "20:00" },
    ]);
  });

  it("builds report URLs", async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => new Response("<html></html>"));
    const c = new NhlClient({ fetchImpl, minIntervalMs: 0 });
    await c.shiftReportHtml(2026020160, "home");
    await c.shiftReportHtml(2026020160, "away");
    expect(fetchImpl.mock.calls.map((c) => c[0])).toEqual([
      "https://www.nhl.com/scores/htmlreports/20262027/TH020160.HTM",
      "https://www.nhl.com/scores/htmlreports/20262027/TV020160.HTM",
    ]);
  });
});

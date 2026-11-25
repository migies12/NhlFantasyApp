/**
 * Parser for the NHL's HTML time-on-ice reports (www.nhl.com/scores/htmlreports/<season>/TH|TV<game>.HTM).
 * Each player has a heading row "<sweater> LAST, FIRST" followed by one row per shift:
 * Shift # | Per | Start "elapsed / remaining" | End "elapsed / remaining" | Duration | Event.
 */

export interface ReportShift {
  sweaterNumber: number;
  /** "LAST, FIRST" as printed */
  name: string;
  period: number;
  /** "M:SS" elapsed in period */
  startTime: string;
  endTime: string;
}

const HEADING = /<td[^>]*class="playerHeading[^"]*"[^>]*>\s*(\d+)\s+([^<]+?)\s*<\/td>/g;
const ROW = /<tr[^>]*>([\s\S]*?)<\/tr>/g;
const CELL = /<td[^>]*>([\s\S]*?)<\/td>/g;
const ELAPSED = /^(\d{1,2}:\d{2})\s*\//;

const text = (html: string) => html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();

/** "OT" is period 4; shootouts have no shifts. Playoff OTs are printed as numbers. */
function periodNumber(p: string): number | null {
  if (/^\d+$/.test(p)) return Number(p);
  if (p === "OT") return 4;
  return null;
}

export function parseShiftReport(html: string): ReportShift[] {
  const headings = [...html.matchAll(HEADING)];
  const out: ReportShift[] = [];
  headings.forEach((h, i) => {
    const chunk = html.slice(h.index! + h[0].length, headings[i + 1]?.index ?? html.length);
    for (const row of chunk.matchAll(ROW)) {
      const cells = [...row[1]!.matchAll(CELL)].map((c) => text(c[1]!));
      if (cells.length < 5 || !/^\d+$/.test(cells[0]!)) continue;
      const period = periodNumber(cells[1]!);
      const start = ELAPSED.exec(cells[2]!)?.[1];
      const end = ELAPSED.exec(cells[3]!)?.[1];
      if (period == null || !start || !end) continue;
      out.push({ sweaterNumber: Number(h[1]), name: text(h[2]!), period, startTime: start, endTime: end });
    }
  });
  return out;
}

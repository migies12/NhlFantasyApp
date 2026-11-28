/**
 * Fantasy position eligibility, like ESPN and Yahoo: a forward can qualify at more than one position.
 * A position string is the NHL codes joined with "/", listed position first: "C", "L/C", "C/R".
 * Pure: no I/O, safe for browser code.
 */
export type NhlPosition = "C" | "L" | "R" | "D" | "G";

const CODES: NhlPosition[] = ["C", "L", "R", "D", "G"];
const LABEL: Record<NhlPosition, string> = { C: "C", L: "LW", R: "RW", D: "D", G: "G" };

/** Every position a player qualifies at, listed position first. Unknown input reads as C. */
export function positionsOf(p: string | null | undefined): NhlPosition[] {
  const out = [...new Set((p ?? "").split("/").map((s) => s.trim().toUpperCase()))]
    .map((s) => (s === "LW" ? "L" : s === "RW" ? "R" : s))
    .filter((s): s is NhlPosition => CODES.includes(s as NhlPosition));
  return out.length ? out : ["C"];
}

/** The listed (primary) position. */
export function asPosition(p: string): NhlPosition {
  return positionsOf(p)[0]!;
}

/** Display form: "C/LW", "RW", "D". */
export function positionLabel(p: string | null | undefined): string {
  if (!p) return "–";
  return positionsOf(p).map((x) => LABEL[x]).join("/");
}

/** True if the player qualifies at this NHL position (used by position filters). */
export function playsPosition(p: string, pos: string): boolean {
  return positionsOf(p).includes(positionsOf(pos)[0]!);
}

/** Per-player game counts the eligibility rule reads (regular season, current plus last season). */
export interface PositionUsage {
  listed: string;
  shoots: string | null;
  games: number;
  /** games with 5+ faceoffs taken: played center */
  centerGames: number;
  /** games with at most 1 faceoff taken: played wing */
  wingGames: number;
}

/** A forward qualifies at an extra position once at least half his games (5 or more) were there. */
export const ELIGIBILITY_RULE = { minGames: 5, share: 0.5 };

/**
 * Eligibility from how a forward was used. A winger who regularly takes faceoffs adds C; a listed center
 * who rarely takes them adds the wing on his shooting side (left shot: LW, right shot: RW).
 * Defensemen and goalies keep their listed position.
 */
export function eligibilityFrom(u: PositionUsage): string {
  const listed = asPosition(u.listed);
  if (listed === "D" || listed === "G" || u.games < ELIGIBILITY_RULE.minGames) return listed;
  const out: NhlPosition[] = [listed];
  const often = (n: number) => n / u.games >= ELIGIBILITY_RULE.share;
  if (listed !== "C" && often(u.centerGames)) out.push("C");
  if (listed === "C" && often(u.wingGames)) out.push(u.shoots === "R" ? "R" : "L");
  return out.join("/");
}

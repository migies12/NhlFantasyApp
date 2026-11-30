/**
 * Pacing for the live watcher (`pnpm ingest live`), kept pure so it can be tested:
 * poll every minute while any game is on, wake up just before the next puck drop otherwise,
 * and never sleep so long that a schedule change goes unnoticed.
 */

export const LIVE_STATES = new Set(["LIVE", "CRIT"]);
export const FINAL_STATES = new Set(["FINAL", "OFF"]);

export interface WatchedGame {
  state: string;
  /** Scheduled puck drop. */
  start: Date | null;
}

export interface PollPacing {
  /** While a game is on. */
  liveMs: number;
  /** Start polling this long before a scheduled puck drop (games often run a few minutes late). */
  leadMs: number;
  /** Longest sleep when nothing is on, so postponements and new days are picked up. */
  idleMs: number;
}

export const DEFAULT_PACING: PollPacing = { liveMs: 60_000, leadMs: 5 * 60_000, idleMs: 30 * 60_000 };

/** A game the watcher should poll every minute: on the ice, or past its start time and not final yet. */
export function isInPlay(g: WatchedGame, now: Date) {
  if (LIVE_STATES.has(g.state)) return true;
  if (FINAL_STATES.has(g.state) || g.state === "PPD" || g.state === "CNCL") return false;
  return !!g.start && g.start.getTime() <= now.getTime();
}

/** How long to wait before the next poll. */
export function nextPollDelay(list: WatchedGame[], now: Date, pacing: PollPacing = DEFAULT_PACING) {
  if (list.some((g) => isInPlay(g, now))) return pacing.liveMs;
  const upcoming = list
    .filter((g) => !FINAL_STATES.has(g.state) && g.start && g.start.getTime() > now.getTime())
    .map((g) => g.start!.getTime() - pacing.leadMs - now.getTime());
  const soonest = upcoming.length ? Math.min(...upcoming) : Infinity;
  return Math.max(pacing.liveMs, Math.min(pacing.idleMs, soonest));
}

/** The NHL's game day: the date in Eastern time (a 10:30 PM ET game belongs to that evening). */
export function easternDate(now: Date) {
  return now.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
}

/** Re-read the injury report this often (and on start). One request to ESPN. */
export const INJURIES_EVERY_MS = 15 * 60_000;

/** Re-read the schedule and process missed finals this often (and on start). */
export const CATCH_UP_EVERY_MS = 30 * 60_000;

/**
 * Whether the watcher should run the full refresh (standings, rosters, units, season totals) now:
 * never while a game is on, and only when the last one is older than `everyHours`.
 */
export function dailyRefreshDue(last: Date | null, now: Date, anyInPlay: boolean, everyHours = 12) {
  if (anyInPlay) return false;
  return !last || now.getTime() - last.getTime() >= everyHours * 3_600_000;
}

/** "MM:SS" -> seconds */
export function clockToSeconds(clock: string | null | undefined): number {
  if (!clock) return 0;
  const [m, s] = clock.split(":").map(Number);
  return (m ?? 0) * 60 + (s ?? 0);
}

/** Seconds since puck drop. Regular-season OT is 5 min but every period starts at a 20 min boundary. */
export function gameSeconds(period: number, clock: string): number {
  return (period - 1) * 1200 + clockToSeconds(clock);
}

/** Season id for a date: seasons start in the fall. 2026-11-25 -> 20262027 */
export function seasonForDate(d: Date): number {
  const y = d.getUTCFullYear();
  const start = d.getUTCMonth() >= 8 ? y : y - 1; // Sep or later = new season
  return start * 10000 + (start + 1);
}

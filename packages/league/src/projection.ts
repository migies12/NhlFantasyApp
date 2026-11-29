/**
 * Matchup projections (pure): projected final scores from points so far plus expected points from the
 * games still to play, and a rough win chance. A single game's fantasy points vary about as much as
 * their average, so each remaining game adds variance; the win chance is the normal approximation.
 */

/** Spread of one game's fantasy points around the player's average (rough, from typical box scores). */
export const gameSd = (ppg: number) => 0.9 * Math.max(ppg, 0) + 0.8;

/** The rest of a game in progress: the player's points per game and the share of the game left (0..1). */
export interface PartialGame {
  ppg: number;
  share: number;
}

export interface SideProjection {
  /** Points so far this week. */
  current: number;
  /**
   * One entry per game still to play from an active slot: expected points for a whole game, or the rest of
   * a game in progress. Points so far in that game are already in `current`.
   */
  remaining: (number | PartialGame)[];
}

/** Expected points still to come from one entry, and their variance (a share of a game varies by that share). */
const gameMean = (g: number | PartialGame) => (typeof g === "number" ? g : g.ppg * g.share);
const gameVar = (g: number | PartialGame) => (typeof g === "number" ? gameSd(g) ** 2 : g.share * gameSd(g.ppg) ** 2);

// Abramowitz-Stegun approximation of the error function, accurate to about 1e-7.
function erf(x: number) {
  const s = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}
const normalCdf = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));

/** Projected finals and the first side's chance to win (ties split evenly). With no games left it's 1, 0 or 0.5. */
export function projectMatchup(a: SideProjection, b: SideProjection) {
  const mean = (s: SideProjection) => s.current + s.remaining.reduce((x: number, y) => x + gameMean(y), 0);
  const variance = (s: SideProjection) => s.remaining.reduce((x: number, y) => x + gameVar(y), 0);
  const pa = mean(a);
  const pb = mean(b);
  const sd = Math.sqrt(variance(a) + variance(b));
  const winChance = sd === 0 ? (pa > pb ? 1 : pa < pb ? 0 : 0.5) : normalCdf((pa - pb) / sd);
  return { projected: [pa, pb] as const, winChance };
}

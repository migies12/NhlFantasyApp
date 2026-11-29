/**
 * Games in progress (pure): a short clock line for lineups ("2nd 12:34", "End of 1st", "OT 3:12")
 * and how much of a game is still to play, so live projections only expect the rest of a game.
 */

export interface GameClockInfo {
  period: number | null;
  /** REG, OT or SO */
  periodType: string | null;
  /** "MM:SS" left in the period */
  clock: string | null;
  secondsRemaining: number | null;
  inIntermission: boolean;
}

const ordinal = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
const REG_PERIODS = 3;
const PERIOD_SECONDS = 1200;

function periodName(c: GameClockInfo, gameType: number) {
  const p = c.period ?? 1;
  if (c.periodType === "SO") return "Shootout";
  if (c.periodType === "OT" || p > REG_PERIODS) {
    const ot = p - REG_PERIODS;
    return gameType === 3 && ot > 1 ? `${ot}OT` : "OT";
  }
  return ordinal(p);
}

/** "2nd 12:34", "End of 1st", "OT 3:12", "Shootout", or null when the clock isn't known. */
export function clockLabel(c: GameClockInfo | null | undefined, gameType = 2): string | null {
  if (!c || c.period == null) return null;
  const name = periodName(c, gameType);
  if (c.periodType === "SO") return name;
  if (c.inIntermission || c.secondsRemaining === 0) return `End of ${name}`;
  const clock = c.clock?.replace(/^0(\d:)/, "$1");
  return clock ? `${name} ${clock}` : name;
}

/** Share of regulation still to play, 0..1. Overtime counts as nothing left; an unknown clock as nothing left. */
export function shareLeft(c: GameClockInfo | null | undefined): number {
  if (!c || c.period == null) return 0;
  if (c.periodType === "OT" || c.periodType === "SO" || c.period > REG_PERIODS) return 0;
  const inPeriod = c.inIntermission ? 0 : Math.max(0, Math.min(PERIOD_SECONDS, c.secondsRemaining ?? 0));
  const left = (REG_PERIODS - c.period) * PERIOD_SECONDS + inPeriod;
  return Math.max(0, Math.min(1, left / (REG_PERIODS * PERIOD_SECONDS)));
}

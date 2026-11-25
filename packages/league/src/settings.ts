import { LeagueError } from "./errors";

export const ROSTER_SLOTS = {
  C: "Center",
  LW: "Left wing",
  RW: "Right wing",
  D: "Defense",
  UTIL: "Utility (any skater)",
  G: "Goalie",
  BN: "Bench",
  IR: "Injured reserve",
} as const;
export type RosterSlot = keyof typeof ROSTER_SLOTS;
export type RosterSlots = Record<RosterSlot, number>;

/**
 * Stored as JSON on the league. `version` lets old rows be upgraded when the shape changes.
 * Draft, waiver and trade rules get their own sections here when those features land.
 */
export interface LeagueSettings {
  version: 1;
  maxTeams: number;
  scoringType: "points";
  roster: RosterSlots;
  waivers: WaiverSettings;
}

export interface WaiverSettings {
  /** "rolling": a successful claim sends the team to the back of the line. FAAB and standings-based later. */
  type: "rolling";
  /** Days a dropped player stays on waivers before becoming a free agent. 0 = straight to free agency. */
  periodDays: number;
}

export const LIMITS = { minTeams: 2, maxTeams: 20, maxSlot: 10, nameLength: 60 } as const;

export const DEFAULT_SETTINGS: LeagueSettings = {
  version: 1,
  maxTeams: 10,
  scoringType: "points",
  roster: { C: 2, LW: 2, RW: 2, D: 4, UTIL: 1, G: 2, BN: 4, IR: 1 },
  waivers: { type: "rolling", periodDays: 2 },
};

const int = (v: unknown, min: number, max: number, field: string): number => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new LeagueError("invalid_input", `${field} must be a whole number from ${min} to ${max}.`);
  }
  return n;
};

/** Validates and normalizes untrusted input (a form, an API body) into full settings. */
export function parseSettings(input: unknown, base: LeagueSettings = DEFAULT_SETTINGS): LeagueSettings {
  const raw = (input ?? {}) as Omit<Partial<LeagueSettings>, "waivers"> & { waivers?: Partial<WaiverSettings> };
  const roster = { ...base.roster };
  for (const slot of Object.keys(ROSTER_SLOTS) as RosterSlot[]) {
    const v = raw.roster?.[slot];
    if (v !== undefined) roster[slot] = int(v, 0, LIMITS.maxSlot, ROSTER_SLOTS[slot]);
  }
  if (Object.values(roster).reduce((a, b) => a + b, 0) - roster.IR < 1) {
    throw new LeagueError("invalid_input", "A roster needs at least one active or bench spot.");
  }
  return {
    version: 1,
    scoringType: "points",
    maxTeams: raw.maxTeams === undefined ? base.maxTeams : int(raw.maxTeams, LIMITS.minTeams, LIMITS.maxTeams, "Number of teams"),
    roster,
    waivers: {
      type: "rolling",
      periodDays: raw.waivers?.periodDays === undefined ? base.waivers.periodDays : int(raw.waivers.periodDays, 0, 7, "Waiver period (days)"),
    },
  };
}

/** Reads settings saved by any earlier version of the app. */
export function readSettings(stored: unknown): LeagueSettings {
  // Older rows lack newer sections; parseSettings fills them from the defaults.
  return parseSettings(stored, DEFAULT_SETTINGS);
}

export function parseName(v: unknown, field = "Name"): string {
  const s = String(v ?? "").trim().replace(/\s+/g, " ");
  if (!s) throw new LeagueError("invalid_input", `${field} is required.`);
  if (s.length > LIMITS.nameLength) throw new LeagueError("invalid_input", `${field} must be ${LIMITS.nameLength} characters or fewer.`);
  return s;
}

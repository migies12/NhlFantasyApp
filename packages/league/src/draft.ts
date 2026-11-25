/** Pure draft rules: pick order, roster fit and autopick. No I/O, so the phone app can reuse them. */
import { LeagueError } from "./errors";
import type { RosterSlot, RosterSlots } from "./settings";

export type NhlPosition = "C" | "L" | "R" | "D" | "G";
export type DraftStatus = "scheduled" | "in_progress" | "paused" | "complete";

/** Pick clock choices in seconds; null = no clock (slow draft, pick whenever). */
export const PICK_CLOCKS: { value: number | null; label: string }[] = [
  { value: 30, label: "30 seconds" },
  { value: 60, label: "1 minute" },
  { value: 90, label: "90 seconds" },
  { value: 120, label: "2 minutes" },
  { value: 300, label: "5 minutes" },
  { value: null, label: "No clock (slow draft)" },
];

const PRIMARY_SLOT: Record<NhlPosition, RosterSlot> = { C: "C", L: "LW", R: "RW", D: "D", G: "G" };

export function asPosition(p: string): NhlPosition {
  return (["C", "L", "R", "D", "G"].includes(p) ? p : "C") as NhlPosition;
}

/** Spots filled by drafting: every slot except injured reserve. */
export function draftableSpots(roster: RosterSlots): number {
  return Object.entries(roster).reduce((sum, [slot, n]) => (slot === "IR" ? sum : sum + n), 0);
}

export interface PickSlot {
  overall: number;
  round: number;
  pickInRound: number;
  teamId: string;
}

/** Snake order: round 1 follows `order`, round 2 reverses it, and so on. */
export function snakeSlots(order: string[], rounds: number): PickSlot[] {
  const slots: PickSlot[] = [];
  for (let r = 1; r <= rounds; r++) {
    const teams = r % 2 === 1 ? order : [...order].reverse();
    teams.forEach((teamId, i) => slots.push({ overall: slots.length + 1, round: r, pickInRound: i + 1, teamId }));
  }
  return slots;
}

/**
 * Places players into roster slots: own position first, then UTIL (skaters), then bench.
 * Each NHL player has one position, so this greedy pass is optimal.
 */
export function placePlayers(roster: RosterSlots, positions: NhlPosition[]) {
  const free = { ...roster, IR: 0 };
  const placed: (RosterSlot | null)[] = [];
  for (const pos of positions) {
    const primary = PRIMARY_SLOT[pos];
    let slot: RosterSlot | null = null;
    if (free[primary] > 0) slot = primary;
    else if (pos !== "G" && free.UTIL > 0) slot = "UTIL";
    else if (free.BN > 0) slot = "BN";
    if (slot) free[slot]--;
    placed.push(slot);
  }
  return { placed, free };
}

/** Where a new player would go on this roster, or null if there's no room. */
export function slotFor(roster: RosterSlots, current: NhlPosition[], pos: NhlPosition): RosterSlot | null {
  const { placed } = placePlayers(roster, [...current, pos]);
  return placed[placed.length - 1] ?? null;
}

/**
 * Best available player for a team: the highest ranked one who fills a starting spot,
 * otherwise the highest ranked one who fits on the bench.
 */
export function chooseAutopick<T extends { playerId: number; position: NhlPosition }>(
  rankedAvailable: T[],
  roster: RosterSlots,
  current: NhlPosition[],
): T | null {
  let benchFallback: T | null = null;
  for (const p of rankedAvailable) {
    const slot = slotFor(roster, current, p.position);
    if (slot && slot !== "BN") return p;
    if (slot === "BN" && !benchFallback) benchFallback = p;
  }
  return benchFallback;
}

export function parseDraftSetup(input: { rounds: unknown; pickSeconds: unknown }, roster: RosterSlots) {
  const max = draftableSpots(roster);
  const rounds = Number(input.rounds);
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > max) {
    throw new LeagueError("invalid_input", `Rounds must be from 1 to ${max} (your roster size without IR).`);
  }
  const pickSeconds = input.pickSeconds === null || input.pickSeconds === "" || input.pickSeconds === "none" ? null : Number(input.pickSeconds);
  if (pickSeconds !== null && !PICK_CLOCKS.some((c) => c.value === pickSeconds)) {
    throw new LeagueError("invalid_input", "Pick a clock from the list.");
  }
  return { rounds, pickSeconds };
}

/** Validates a commissioner-provided order: every team exactly once. */
export function parseDraftOrder(order: unknown, teamIds: string[]): string[] {
  if (!Array.isArray(order) || order.length !== teamIds.length || new Set(order).size !== order.length || !order.every((t) => teamIds.includes(t))) {
    throw new LeagueError("invalid_input", "The draft order must list every team once.");
  }
  return order as string[];
}

export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

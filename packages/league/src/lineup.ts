/** Pure daily-lineup rules: slot eligibility, carry-over, validation and Start Active Players. */
import { placePlayers } from "./draft";
import { positionLabel, positionsOf } from "./positions";
import { LeagueError } from "./errors";
import type { RosterSlot, RosterSlots } from "./settings";

export const ACTIVE_SLOTS: RosterSlot[] = ["C", "LW", "RW", "D", "UTIL", "G"];
export const isActiveSlot = (s: RosterSlot) => ACTIVE_SLOTS.includes(s);

/** Which slots a player may fill, from his position string ("C", "L/C"…): each position he qualifies at. */
export function eligibleSlots(pos: string): RosterSlot[] {
  const own = { C: "C", L: "LW", R: "RW", D: "D", G: "G" } as const;
  const ps = positionsOf(pos);
  if (ps.includes("G")) return ["G", "BN", "IR"];
  return [...new Set(ps.map((p) => own[p] as RosterSlot)), "UTIL", "BN", "IR"];
}

/** Whether a player may sit in the IR slot (on the injury report as IR or out). Defaults to anyone, for past days. */
export type IrCheck = (playerId: number) => boolean;
const anyoneOnIr: IrCheck = () => true;

/** The message when a healthy, day-to-day or suspended player is put on IR. */
export const IR_SLOT_RULE = "Only players on the injury report as injured reserve or out can go in the IR slot.";

export interface LineupPlayer {
  playerId: number;
  position: string;
}

export interface Assignment {
  playerId: number;
  slot: RosterSlot;
}

/**
 * The lineup for a day: the saved (or carried-over) assignment for players still on the roster,
 * then anyone new placed into what is left (their own slot, UTIL, bench, IR last).
 */
export function resolveLineup(roster: LineupPlayer[], saved: Assignment[], slots: RosterSlots, irOk: IrCheck = anyoneOnIr): Assignment[] {
  const onRoster = new Set(roster.map((p) => p.playerId));
  const free: Record<RosterSlot, number> = { ...slots };
  const out: Assignment[] = [];
  const kept = new Set<number>();
  for (const a of saved) {
    const p = roster.find((r) => r.playerId === a.playerId);
    if (!p || !onRoster.has(a.playerId) || kept.has(a.playerId)) continue;
    if (free[a.slot] > 0 && eligibleSlots(p.position).includes(a.slot)) {
      free[a.slot]--;
      out.push(a);
      kept.add(a.playerId);
    }
  }
  const rest = roster.filter((p) => !kept.has(p.playerId));
  const { placed } = placePlayers({ ...free, IR: 0 }, rest.map((p) => p.position));
  rest.forEach((p, i) => {
    let slot = placed[i] ?? null;
    if (!slot && free.IR > 0 && irOk(p.playerId)) slot = "IR";
    if (slot) {
      free[slot]--;
      out.push({ playerId: p.playerId, slot });
    } else out.push({ playerId: p.playerId, slot: "BN" }); // over the limit: shown on the bench, flagged by validateLineup
  });
  return out;
}

/**
 * Throws unless every rostered player has exactly one slot he may play, within each slot's size.
 * The IR slot takes only players `irOk` allows, except someone already on IR in `before` (he got healthy):
 * he may stay there until moved, he just can't be put back once moved off.
 */
export function validateLineup(roster: LineupPlayer[], next: Assignment[], slots: RosterSlots, irOk: IrCheck = anyoneOnIr, before: Assignment[] = []): void {
  const ids = new Set(roster.map((p) => p.playerId));
  const seen = new Set<number>();
  const used: Partial<Record<RosterSlot, number>> = {};
  for (const a of next) {
    if (!ids.has(a.playerId)) throw new LeagueError("invalid_input", "That player isn't on this team.");
    if (seen.has(a.playerId)) throw new LeagueError("invalid_input", "A player can only be in one slot.");
    seen.add(a.playerId);
    const p = roster.find((r) => r.playerId === a.playerId)!;
    if (!(a.slot in slots) || !eligibleSlots(p.position).includes(a.slot)) {
      throw new LeagueError("invalid_input", `A ${positionLabel(p.position)} can't play ${a.slot}.`);
    }
    if (a.slot === "IR" && !irOk(a.playerId) && !before.some((b) => b.playerId === a.playerId && b.slot === "IR")) {
      throw new LeagueError("invalid_input", IR_SLOT_RULE);
    }
    used[a.slot] = (used[a.slot] ?? 0) + 1;
    if (used[a.slot]! > slots[a.slot]) throw new LeagueError("invalid_input", `Only ${slots[a.slot]} ${a.slot} spot${slots[a.slot] === 1 ? "" : "s"}.`);
  }
  if (seen.size !== ids.size) throw new LeagueError("invalid_input", "Every player on the roster needs a slot.");
}

/** Locked players (game started) must keep the slot they had; nobody may move into or out of their place. */
export function assertLocksKept(before: Assignment[], next: Assignment[], locked: Set<number>): void {
  for (const id of locked) {
    const was = before.find((a) => a.playerId === id)?.slot;
    const now = next.find((a) => a.playerId === id)?.slot;
    if (was !== now) throw new LeagueError("invalid_input", "That player's game has started, so he's locked for today.");
  }
}

/**
 * Start Active Players: moves bench players who play that day into EMPTY active slots only,
 * best first. It never moves anyone out of a slot the manager filled; replacing starters is
 * only done by the explicit Auto-set week (optimizeDay). Locked players never move.
 */
export function startActive(
  roster: LineupPlayer[],
  current: Assignment[],
  slots: RosterSlots,
  playsToday: Set<number>,
  locked: Set<number>,
  value: (playerId: number) => number = () => 0,
): Assignment[] {
  const next = current.map((a) => ({ ...a }));
  const pos = (id: number) => roster.find((r) => r.playerId === id)?.position ?? "C";
  const count = (s: RosterSlot) => next.filter((a) => a.slot === s).length;
  const bench = next
    .filter((a) => a.slot === "BN" && playsToday.has(a.playerId) && !locked.has(a.playerId))
    .sort((a, b) => value(b.playerId) - value(a.playerId));
  for (const b of bench) {
    const open = eligibleSlots(pos(b.playerId)).filter(isActiveSlot).find((s) => count(s) < slots[s]);
    if (open) b.slot = open;
  }
  return next;
}

/**
 * The best lineup for one day: locked players stay put; among the rest, players with a game that day
 * fill active slots best-first (own position, then UTIL); everyone else sits on the bench (or an
 * open active slot if the bench is full). Injured players on IR stay on IR; a player on IR who is healthy again
 * (`irOk` says no) comes off it when there's room, and stays on IR otherwise.
 * @param value expected points per game, used to pick who starts when there are more players than slots
 */
export function optimizeDay(
  roster: LineupPlayer[],
  current: Assignment[],
  slots: RosterSlots,
  playsToday: Set<number>,
  locked: Set<number>,
  value: (playerId: number) => number,
  irOk: IrCheck = anyoneOnIr,
): Assignment[] {
  const free: Record<RosterSlot, number> = { ...slots };
  const wasOnIr = new Set(current.filter((a) => a.slot === "IR").map((a) => a.playerId));
  const out = new Map<number, RosterSlot>();
  const pos = (id: number) => roster.find((r) => r.playerId === id)?.position ?? "C";
  // Locked players and IR stay where they are.
  for (const a of current) {
    if (locked.has(a.playerId) || (a.slot === "IR" && irOk(a.playerId))) {
      out.set(a.playerId, a.slot);
      free[a.slot]--;
    }
  }
  const open = roster.map((r) => r.playerId).filter((id) => !out.has(id));
  const starters = open.filter((id) => playsToday.has(id)).sort((a, b) => value(b) - value(a));
  // Best first; a multi-position player may shift to his other position so a later starter still fits.
  const { placed: startSlots } = placePlayers({ ...free, BN: 0, IR: 0 }, starters.map(pos));
  starters.forEach((id, i) => {
    const slot = startSlots[i];
    if (slot) {
      out.set(id, slot);
      free[slot]--;
    }
  });
  // Idle players: first place them so everyone fits (own slot, UTIL, bench), then move as many as the
  // bench holds onto it. Benching first could leave a player with no spot while a slot he fits sits empty.
  const idle = open.filter((x) => !out.has(x));
  const { placed } = placePlayers({ ...free, IR: 0 }, idle.map(pos));
  idle.forEach((id, i) => {
    const s = placed[i] ?? (wasOnIr.has(id) && free.IR > 0 ? "IR" : "BN"); // over the limit: flagged by validateLineup
    out.set(id, s);
    free[s]--;
  });
  for (const id of idle) {
    const s = out.get(id)!;
    if (s !== "BN" && free.BN > 0) {
      out.set(id, "BN");
      free.BN--;
      free[s]++;
    }
  }
  return roster.map((r) => ({ playerId: r.playerId, slot: out.get(r.playerId)! }));
}

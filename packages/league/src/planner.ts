/**
 * Games-left planner (pure): for each remaining day of a scoring week, which rostered players have a
 * game, how many of those games the roster slots can actually start, and which nights are light.
 */
import { isActiveSlot, optimizeDay, type Assignment, type LineupPlayer } from "./lineup";
import type { RosterSlots } from "./settings";

/** A night with fewer NHL games than this is "light": fewer teams play, so streamers face less competition. */
export const LIGHT_NIGHT_MAX_GAMES = 7;

export interface PlannerPlayer extends LineupPlayer {
  nhlTeamId: number | null;
  /** Today's slot; players on IR never count. */
  slot: Assignment["slot"];
}

export interface PlannerInput {
  /** Every day of the scoring week, in order. */
  days: string[];
  /** Days before this have been played and don't count. */
  today: string;
  roster: PlannerPlayer[];
  slots: RosterSlots;
  /** NHL team ids playing on each day. */
  teamsPlaying: Map<string, Set<number>>;
  /** Expected fantasy points per game, to pick starters and project points. */
  value: (playerId: number) => number;
}

export interface PlannerDay {
  date: string;
  past: boolean;
  nhlGames: number;
  light: boolean;
  /** Rostered (non-IR) players with a game. */
  playing: number[];
  /** Of those, the ones the active slots can start. */
  starts: number[];
  /** Playing but no open slot: a game that won't count. */
  benched: number[];
}

export interface WeekPlan {
  days: PlannerDay[];
  /** Remaining games per player (non-IR, from today on). */
  gamesLeft: Map<number, number>;
  totals: { gamesLeft: number; starts: number; benched: number; projected: number };
}

export function planWeek(input: PlannerInput): WeekPlan {
  const { days, today, roster, slots, teamsPlaying, value } = input;
  const healthy = roster.filter((p) => p.slot !== "IR");
  const current: Assignment[] = roster.map((p) => ({ playerId: p.playerId, slot: p.slot }));
  const gamesLeft = new Map<number, number>(healthy.map((p) => [p.playerId, 0]));
  const totals = { gamesLeft: 0, starts: 0, benched: 0, projected: 0 };
  const out: PlannerDay[] = days.map((date) => {
    const teams = teamsPlaying.get(date) ?? new Set<number>();
    const past = date < today;
    const playing = healthy.filter((p) => p.nhlTeamId != null && teams.has(p.nhlTeamId)).map((p) => p.playerId);
    const plays = new Set(playing);
    const best = optimizeDay(roster, current, slots, plays, new Set(), value);
    const starts = best.filter((a) => isActiveSlot(a.slot) && plays.has(a.playerId)).map((a) => a.playerId);
    const started = new Set(starts);
    const benched = playing.filter((id) => !started.has(id));
    if (!past) {
      for (const id of playing) gamesLeft.set(id, (gamesLeft.get(id) ?? 0) + 1);
      totals.gamesLeft += playing.length;
      totals.starts += starts.length;
      totals.benched += benched.length;
      totals.projected += starts.reduce((s, id) => s + value(id), 0);
    }
    const nhlGames = teams.size / 2;
    return { date, past, nhlGames, light: nhlGames > 0 && nhlGames <= LIGHT_NIGHT_MAX_GAMES, playing, starts, benched };
  });
  return { days: out, gamesLeft, totals };
}

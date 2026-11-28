/** Trade rules that need no database: input checks, roster fit and the "who wins" comparison. */
import { asPosition, placePlayers } from "./draft";
import { LeagueError } from "./errors";
import type { RosterSlots } from "./settings";

export interface TradeProposalInput {
  toTeamId: string;
  /** Players the proposer sends. */
  give: number[];
  /** Players the proposer asks for. */
  get: number[];
  /** Proposer's players released to make room (go on waivers like any drop). */
  drops: number[];
  message: string | null;
}

const ids = (v: unknown, field: string): number[] => {
  const list = Array.isArray(v) ? v : v == null ? [] : [v];
  const out = list.map(Number);
  if (out.some((n) => !Number.isInteger(n) || n <= 0)) throw new LeagueError("invalid_input", `${field} must be a list of players.`);
  return [...new Set(out)];
};

export const TRADE_MAX_PLAYERS = 8;

export function parseTradeProposal(input: Record<string, unknown>): TradeProposalInput {
  const toTeamId = String(input.toTeamId ?? "").trim();
  if (!toTeamId) throw new LeagueError("invalid_input", "Pick a team to trade with.");
  const give = ids(input.give, "Players you give");
  const get = ids(input.get, "Players you get");
  const drops = ids(input.drops, "Players you drop");
  if (give.length + get.length === 0) throw new LeagueError("invalid_input", "Pick at least one player to trade.");
  if (give.length > TRADE_MAX_PLAYERS || get.length > TRADE_MAX_PLAYERS) throw new LeagueError("invalid_input", `A trade can include up to ${TRADE_MAX_PLAYERS} players a side.`);
  if (drops.some((d) => give.includes(d))) throw new LeagueError("invalid_input", "A player can't be both traded and dropped.");
  const message = String(input.message ?? "").trim().slice(0, 280) || null;
  return { toTeamId, give, get, drops, message };
}

/**
 * True when every player fits a roster spot (IR players don't need one). `keep` is who stays,
 * `incoming` who arrives; both as NHL positions. Uses the same placement as the draft and waivers.
 */
export function rosterFits(slots: RosterSlots, keep: string[], incoming: string[]): boolean {
  const { placed } = placePlayers(slots, [...keep, ...incoming].map(asPosition));
  return placed.every((s) => s !== null);
}

export interface TradeValuePlayer {
  playerId: number;
  name: string;
  position: string;
  fpts: number;
  fptsPerGame: number;
  /** NHL games their team has left this regular season. */
  gamesLeft: number;
}

export interface TradeSideValue {
  players: (TradeValuePlayer & { restOfSeason: number })[];
  fpts: number;
  restOfSeason: number;
}

/** Value of each side's incoming players: season points so far and projected points for the rest of the season. */
export function evaluateTrade(proposerGets: TradeValuePlayer[], receiverGets: TradeValuePlayer[]) {
  const side = (ps: TradeValuePlayer[]): TradeSideValue => {
    const players = ps.map((p) => ({ ...p, restOfSeason: p.fptsPerGame * p.gamesLeft }));
    return { players, fpts: players.reduce((s, p) => s + p.fpts, 0), restOfSeason: players.reduce((s, p) => s + p.restOfSeason, 0) };
  };
  const proposer = side(proposerGets);
  const receiver = side(receiverGets);
  const diff = proposer.restOfSeason - receiver.restOfSeason;
  // Within 5% of the bigger side (or 5 points) counts as even.
  const even = Math.abs(diff) <= Math.max(5, 0.05 * Math.max(proposer.restOfSeason, receiver.restOfSeason));
  return { proposer, receiver, diff, winner: even ? ("even" as const) : diff > 0 ? ("proposer" as const) : ("receiver" as const) };
}

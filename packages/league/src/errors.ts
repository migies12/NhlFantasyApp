/** Every rule violation is a LeagueError with a stable code, so web and mobile can map it to their own copy. */
export type LeagueErrorCode =
  | "not_found"
  | "forbidden"
  | "invalid_input"
  | "league_full"
  | "invite_invalid"
  | "invite_expired"
  | "invite_revoked"
  | "invite_used_up";

export class LeagueError extends Error {
  constructor(public readonly code: LeagueErrorCode, message: string) {
    super(message);
    this.name = "LeagueError";
  }
}

export const isLeagueError = (e: unknown): e is LeagueError => e instanceof LeagueError;

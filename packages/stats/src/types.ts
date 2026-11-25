/**
 * Normalized, source-agnostic shapes the stats engine works on.
 * Anything (NHL API, MoneyPuck, a future provider) can be mapped into these.
 */

export type EventType =
  | "goal"
  | "shot-on-goal"
  | "missed-shot"
  | "blocked-shot"
  | "hit"
  | "giveaway"
  | "takeaway"
  | "faceoff"
  | "penalty"
  | "other";

export interface Situation {
  awayGoalie: boolean;
  awaySkaters: number;
  homeSkaters: number;
  homeGoalie: boolean;
}

export interface GameEvent {
  gameId: number;
  eventId: number;
  period: number;
  /** seconds since puck drop */
  t: number;
  type: EventType;
  rawType: string;
  /** team credited with the event (the shooter's team for shots, even blocked ones) */
  teamId: number | null;
  homeTeamId: number;
  awayTeamId: number;
  situation: Situation | null;
  x: number | null;
  y: number | null;
  /** feet from the net the shooter attacks */
  shotDistance: number | null;
  /** degrees off the centre line, 0 = straight on */
  shotAngle: number | null;
  shotType: string | null;
  /** shooter / scorer / hitter / penalized player / faceoff winner */
  playerId: number | null;
  /** assist1, assist2, hittee, blocker, goalie, faceoff loser */
  secondaryPlayerIds: number[];
  goalieId: number | null;
}

export interface Shift {
  gameId: number;
  playerId: number;
  teamId: number;
  /** game seconds, start exclusive */
  start: number;
  /** game seconds, end inclusive */
  end: number;
}

export type Strength = "5v5" | "PP" | "SH" | "4v4" | "3v3" | "EN-for" | "EN-against" | "other";

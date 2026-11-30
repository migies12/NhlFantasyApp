/**
 * Types for the parts of the NHL web API we use.
 * The API is unofficial and undocumented; fields we don't use are left out,
 * and anything that may be missing is optional.
 * Reference: https://github.com/Zmalski/NHL-API-Reference
 */

export type LocalizedString = { default: string; [lang: string]: string };

/** 8-digit season id, e.g. 20252026 */
export type SeasonId = number;

/** 2 = regular season, 3 = playoffs */
export type GameType = 1 | 2 | 3;

export interface ApiTeamRef {
  id: number;
  abbrev: string;
  commonName?: LocalizedString;
  placeName?: LocalizedString;
  logo?: string;
  score?: number;
}

export interface ScheduleGame {
  id: number;
  season: SeasonId;
  gameType: GameType;
  gameDate?: string;
  startTimeUTC: string;
  gameState: string; // FUT, PRE, LIVE, CRIT, FINAL, OFF
  awayTeam: ApiTeamRef;
  homeTeam: ApiTeamRef;
}

export interface ScheduleResponse {
  nextStartDate?: string;
  gameWeek: { date: string; games: ScheduleGame[] }[];
}

/** One game on the /score/{date} feed: like a schedule game plus where a live game stands. */
export interface ScoreGame extends ScheduleGame {
  gameDate?: string;
  period?: number;
  periodDescriptor?: { number: number; periodType: string };
  clock?: { timeRemaining?: string; secondsRemaining?: number; running?: boolean; inIntermission?: boolean };
}

export interface ScoreResponse {
  currentDate?: string;
  games: ScoreGame[];
}

export interface StandingsTeam {
  teamAbbrev: LocalizedString;
  teamName: LocalizedString;
  teamCommonName?: LocalizedString;
  placeName?: LocalizedString;
  teamLogo?: string;
  conferenceName?: string;
  divisionName?: string;
  gamesPlayed: number;
  wins: number;
  losses: number;
  otLosses: number;
  points: number;
  goalFor: number;
  goalAgainst: number;
}

export interface StandingsResponse {
  standings: StandingsTeam[];
}

export interface RosterPlayer {
  id: number;
  firstName: LocalizedString;
  lastName: LocalizedString;
  sweaterNumber?: number;
  positionCode: string; // C, L, R, D, G
  shootsCatches?: string;
  heightInInches?: number;
  weightInPounds?: number;
  birthDate?: string;
  birthCountry?: string;
  headshot?: string;
}

export interface RosterResponse {
  forwards: RosterPlayer[];
  defensemen: RosterPlayer[];
  goalies: RosterPlayer[];
}

export interface PlayDetails {
  xCoord?: number;
  yCoord?: number;
  zoneCode?: "O" | "D" | "N";
  shotType?: string;
  eventOwnerTeamId?: number;
  shootingPlayerId?: number;
  scoringPlayerId?: number;
  assist1PlayerId?: number;
  assist2PlayerId?: number;
  goalieInNetId?: number;
  blockingPlayerId?: number;
  hittingPlayerId?: number;
  hitteePlayerId?: number;
  playerId?: number;
  committedByPlayerId?: number;
  drawnByPlayerId?: number;
  winningPlayerId?: number;
  losingPlayerId?: number;
  typeCode?: string;
  descKey?: string;
  duration?: number;
  reason?: string;
}

export interface Play {
  eventId: number;
  sortOrder: number;
  periodDescriptor: { number: number; periodType: string };
  timeInPeriod: string; // "MM:SS"
  timeRemaining?: string;
  /** 4 digits: away goalie in net (1/0), away skaters, home skaters, home goalie in net */
  situationCode?: string;
  typeCode: number;
  typeDescKey: string;
  homeTeamDefendingSide?: "left" | "right";
  details?: PlayDetails;
}

export interface PlayByPlayResponse {
  id: number;
  season: SeasonId;
  gameType: GameType;
  gameDate: string;
  gameState: string;
  awayTeam: ApiTeamRef;
  homeTeam: ApiTeamRef;
  rosterSpots?: {
    teamId: number;
    playerId: number;
    firstName: LocalizedString;
    lastName: LocalizedString;
    positionCode: string;
    sweaterNumber?: number;
  }[];
  plays: Play[];
}

export interface BoxscoreSkater {
  playerId: number;
  name: LocalizedString;
  position: string;
  goals?: number;
  assists?: number;
  points?: number;
  plusMinus?: number;
  pim?: number;
  hits?: number;
  powerPlayGoals?: number;
  sog?: number;
  blockedShots?: number;
  shifts?: number;
  giveaways?: number;
  takeaways?: number;
  toi?: string;
  faceoffWinningPctg?: number;
}

export interface BoxscoreGoalie {
  playerId: number;
  name: LocalizedString;
  position: "G";
  toi?: string;
  saveShotsAgainst?: string; // "28/30"
  goalsAgainst?: number;
  shotsAgainst?: number;
  saves?: number;
  decision?: "W" | "L" | "O";
  starter?: boolean;
}

export interface BoxscoreTeamStats {
  forwards: BoxscoreSkater[];
  defense: BoxscoreSkater[];
  goalies: BoxscoreGoalie[];
}

export interface BoxscoreResponse {
  id: number;
  season: SeasonId;
  gameType: GameType;
  gameDate: string;
  gameState: string;
  awayTeam: ApiTeamRef;
  homeTeam: ApiTeamRef;
  playerByGameStats?: { awayTeam: BoxscoreTeamStats; homeTeam: BoxscoreTeamStats };
}

/** From api.nhle.com/stats/rest/en/shiftcharts */
export interface ShiftRow {
  id: number;
  gameId: number;
  playerId: number;
  teamId: number;
  period: number;
  startTime: string; // "MM:SS" elapsed in period
  endTime: string;
  duration: string | null;
  typeCode: number; // 517 = shift, 505 = goal marker
}

export interface ShiftChartResponse {
  data: ShiftRow[];
  total: number;
}

/** api-web /player/{id}/landing: the bio fields we use. */
export interface PlayerLanding {
  playerId: number;
  isActive?: boolean;
  currentTeamId?: number;
  currentTeamAbbrev?: string;
  firstName: LocalizedString;
  lastName: LocalizedString;
  sweaterNumber?: number;
  position: string;
  headshot?: string;
  heightInInches?: number;
  weightInPounds?: number;
  birthDate?: string;
  birthCountry?: string;
  shootsCatches?: string;
}

/** search.d3.nhle.com player search result (ids come back as strings). */
export interface PlayerSearchResult {
  playerId: string;
  name: string;
  positionCode?: string;
  teamAbbrev?: string | null;
  active?: boolean;
}

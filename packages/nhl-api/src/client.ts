import type {
  BoxscoreResponse,
  PlayByPlayResponse,
  PlayerLanding,
  PlayerSearchResult,
  RosterResponse,
  ScheduleResponse,
  ScoreResponse,
  SeasonId,
  ShiftChartResponse,
  StandingsResponse,
} from "./types";

export const WEB_API = "https://api-web.nhle.com/v1";
export const STATS_API = "https://api.nhle.com/stats/rest/en";
export const SEARCH_API = "https://search.d3.nhle.com/api/v1/search";
export const HTML_REPORTS = "https://www.nhl.com/scores/htmlreports";

export interface NhlClientOptions {
  /** Minimum ms between requests. The API has no published limit; be polite. */
  minIntervalMs?: number;
  maxRetries?: number;
  fetchImpl?: typeof fetch;
  userAgent?: string;
  /**
   * Keep every response in memory until `clearCache()`, so the same pass can be written to several
   * databases (the live database and the sandbox) with one set of requests.
   */
  cache?: boolean;
}

export class NhlApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly url: string,
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Small typed client for the NHL web + stats APIs.
 * Rate-limits itself and retries 429/5xx with backoff.
 */
export class NhlClient {
  private lastRequest = 0;
  private readonly minIntervalMs: number;
  private readonly maxRetries: number;
  private readonly fetchImpl: typeof fetch;
  private readonly userAgent: string;
  private readonly cache: Map<string, Promise<string>> | null;

  constructor(opts: NhlClientOptions = {}) {
    this.minIntervalMs = opts.minIntervalMs ?? 250;
    this.maxRetries = opts.maxRetries ?? 3;
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.userAgent = opts.userAgent ?? "nhl-stats-personal/0.1";
    this.cache = opts.cache ? new Map() : null;
  }

  /** Forget cached responses (with `cache: true`); call at the start of each pass. */
  clearCache() {
    this.cache?.clear();
  }

  async get<T>(url: string): Promise<T> {
    return JSON.parse(await this.getText(url)) as T;
  }

  async getText(url: string): Promise<string> {
    if (!this.cache) return (await this.request(url)).text();
    let hit = this.cache.get(url);
    if (!hit) {
      hit = this.request(url).then((r) => r.text());
      hit.catch(() => this.cache?.delete(url));
      this.cache.set(url, hit);
    }
    return hit;
  }

  private async request(url: string): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      const wait = this.lastRequest + this.minIntervalMs - Date.now();
      if (wait > 0) await sleep(wait);
      this.lastRequest = Date.now();

      const res = await this.fetchImpl(url, { headers: { "user-agent": this.userAgent } });
      if (res.ok) return res;

      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt >= this.maxRetries) {
        throw new NhlApiError(`NHL API ${res.status} for ${url}`, res.status, url);
      }
      await sleep(500 * 2 ** attempt);
    }
  }

  schedule(date: string) {
    return this.get<ScheduleResponse>(`${WEB_API}/schedule/${date}`);
  }
  /** Every game on one date with scores, period and clock (one request; what the live watcher polls). */
  score(date: string) {
    return this.get<ScoreResponse>(`${WEB_API}/score/${date}`);
  }
  standings(date: string | "now" = "now") {
    return this.get<StandingsResponse>(`${WEB_API}/standings/${date}`);
  }
  roster(teamAbbrev: string, season: SeasonId | "current" = "current") {
    return this.get<RosterResponse>(`${WEB_API}/roster/${teamAbbrev}/${season}`);
  }
  /** Player bio and current team (also covers players missing from "current" rosters, such as long-term IR). */
  playerLanding(playerId: number) {
    return this.get<PlayerLanding>(`${WEB_API}/player/${playerId}/landing`);
  }
  /** NHL.com player search by name (active players only by default). */
  searchPlayers(q: string, active = true) {
    return this.get<PlayerSearchResult[]>(`${SEARCH_API}/player?culture=en-us&limit=20&q=${encodeURIComponent(q)}${active ? "&active=true" : ""}`);
  }
  teamSeasonSchedule(teamAbbrev: string, season: SeasonId) {
    return this.get<{ games: ScheduleResponse["gameWeek"][number]["games"] }>(
      `${WEB_API}/club-schedule-season/${teamAbbrev}/${season}`,
    );
  }
  boxscore(gameId: number) {
    return this.get<BoxscoreResponse>(`${WEB_API}/gamecenter/${gameId}/boxscore`);
  }
  playByPlay(gameId: number) {
    return this.get<PlayByPlayResponse>(`${WEB_API}/gamecenter/${gameId}/play-by-play`);
  }
  shifts(gameId: number) {
    return this.get<ShiftChartResponse>(`${STATS_API}/shiftcharts?cayenneExp=gameId=${gameId}`);
  }
  /**
   * Official HTML time-on-ice report (TH = home, TV = visitor). The shift-chart API is
   * sometimes empty for whole blocks of games; these reports are the fallback.
   * Parse with parseShiftReport().
   */
  shiftReportHtml(gameId: number, side: "home" | "away") {
    const season = Math.floor(gameId / 1_000_000);
    const seasonId = `${season}${season + 1}`;
    const code = side === "home" ? "TH" : "TV";
    return this.getText(`${HTML_REPORTS}/${seasonId}/${code}${String(gameId).slice(4)}.HTM`);
  }
}

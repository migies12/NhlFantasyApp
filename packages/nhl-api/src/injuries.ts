/**
 * Injury reports. The NHL's public API has no injury feed, so this reads ESPN's public NHL injuries
 * JSON (the one their injuries page uses): every team's injured, day-to-day and suspended players, with
 * the injury, an expected return date and a one-line update. One request covers the whole league.
 * Unofficial, like the NHL API: every field may be missing.
 */

export const ESPN_INJURIES_URL = "https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/injuries";

/** The fields we read from ESPN's feed. */
export interface EspnInjuriesResponse {
  timestamp?: string;
  injuries?: {
    id?: string;
    displayName?: string;
    injuries?: EspnInjury[];
  }[];
}

export interface EspnInjury {
  id?: string;
  status?: string;
  date?: string;
  shortComment?: string;
  longComment?: string;
  type?: { name?: string; abbreviation?: string; description?: string };
  details?: { fantasyStatus?: { abbreviation?: string; description?: string }; type?: string; returnDate?: string };
  athlete?: {
    firstName?: string;
    lastName?: string;
    displayName?: string;
    position?: { abbreviation?: string };
    team?: { abbreviation?: string };
    links?: { href?: string; rel?: string[] }[];
  };
}

/** Our status codes, most serious first. */
export const INJURY_STATUSES = ["IR-LT", "IR", "IR-NR", "SUSP", "OUT", "DTD"] as const;
export type InjuryStatus = (typeof INJURY_STATUSES)[number];

/** One player's report, in our terms (NHL team abbreviations, our status codes). */
export interface InjuryReport {
  sourcePlayerId: string | null;
  firstName: string;
  lastName: string;
  name: string;
  /** NHL abbreviation (LAK, not ESPN's LA). */
  team: string | null;
  /** C, L, R, D or G when known. */
  position: string | null;
  status: InjuryStatus;
  injury: string | null;
  returnDate: string | null;
  note: string | null;
  detail: string | null;
  reportedAt: Date | null;
}

/** ESPN uses a few short abbreviations where the NHL uses three letters. */
export const ESPN_TEAM: Record<string, string> = { LA: "LAK", NJ: "NJD", SJ: "SJS", TB: "TBL", NAS: "NSH", WAS: "WSH", UTAH: "UTA" };
const ESPN_POS: Record<string, string> = { C: "C", LW: "L", RW: "R", W: "R", F: "C", D: "D", G: "G" };

/** Our status from ESPN's fields; null when the entry isn't a missed-games status. */
export function injuryStatus(i: EspnInjury): InjuryStatus | null {
  const type = (i.type?.name ?? "").toUpperCase();
  const fantasy = (i.details?.fantasyStatus?.abbreviation ?? "").toUpperCase();
  const status = (i.status ?? "").toLowerCase();
  if (type.includes("SUSPENSION") || status.includes("suspen")) return "SUSP";
  if (fantasy === "IR-LT" || fantasy === "IR-NR" || fantasy === "IR") return fantasy as InjuryStatus;
  if (type.includes("_IR") || status.includes("injured reserve")) return "IR";
  if (type.includes("DAYTODAY") || fantasy.startsWith("DAY") || status.includes("day-to-day")) return "DTD";
  if (type.includes("OUT") || fantasy === "OUT" || status === "out") return "OUT";
  return null;
}

/** Sentence-case an ESPN label: "Upper Body" → "Upper body". */
function sentence(s: string | undefined) {
  const t = s?.trim();
  if (!t) return null;
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
}

/** ESPN sometimes fills the comment with just the status ("ir", "day-to-day"); keep only real sentences. */
function realComment(s: string | undefined) {
  const t = s?.trim();
  return t && t.length >= 20 && t.includes(" ") ? t : null;
}

/** ESPN athlete id from the player-card link (".../player/_/id/3648015"). */
function espnAthleteId(i: EspnInjury) {
  for (const l of i.athlete?.links ?? []) {
    const m = l.href?.match(/\/id\/(\d+)/);
    if (m) return m[1]!;
  }
  return null;
}

/** Flatten ESPN's per-team lists into one report per player (the newest wins if a player repeats). */
export function parseEspnInjuries(body: EspnInjuriesResponse): InjuryReport[] {
  const out = new Map<string, InjuryReport>();
  for (const team of body.injuries ?? []) {
    for (const i of team.injuries ?? []) {
      const status = injuryStatus(i);
      const a = i.athlete;
      const name = a?.displayName?.trim() || [a?.firstName, a?.lastName].filter(Boolean).join(" ").trim();
      if (!status || !name) continue;
      const abbrev = a?.team?.abbreviation?.toUpperCase() ?? null;
      const injury = i.details?.type === "Suspension" ? null : sentence(i.details?.type);
      const r: InjuryReport = {
        sourcePlayerId: espnAthleteId(i),
        firstName: a?.firstName?.trim() ?? "",
        lastName: a?.lastName?.trim() ?? "",
        name,
        team: abbrev ? ESPN_TEAM[abbrev] ?? abbrev : null,
        position: ESPN_POS[a?.position?.abbreviation?.toUpperCase() ?? ""] ?? null,
        status,
        injury,
        returnDate: /^\d{4}-\d{2}-\d{2}$/.test(i.details?.returnDate ?? "") ? i.details!.returnDate! : null,
        note: realComment(i.shortComment),
        detail: realComment(i.longComment),
        reportedAt: i.date && !Number.isNaN(Date.parse(i.date)) ? new Date(i.date) : null,
      };
      const key = r.sourcePlayerId ?? `${name}|${r.team}`;
      const prev = out.get(key);
      if (!prev || (r.reportedAt?.getTime() ?? 0) > (prev.reportedAt?.getTime() ?? 0)) out.set(key, r);
    }
  }
  return [...out.values()];
}

/** Lower-case, accents and punctuation stripped: "Alexis Lafrenière" and "Alexis Lafreniere" match. */
export function nameKey(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\b(jr|sr|ii|iii)\b\.?/g, "")
    .replace(/[^a-z]/g, "");
}

export interface PlayerForMatch {
  id: number;
  firstName: string;
  lastName: string;
  position: string;
  team: string | null;
}

/**
 * Match reports to NHL players: full name on the same team first, then full name alone when only one player
 * has it, then last name + team + position (catches "Alex" vs "Alexander"). Returns the matches and the
 * reports nobody matched (logged by the job so a new nickname can be spotted).
 */
export function matchInjuries<R extends Pick<InjuryReport, "name" | "lastName" | "team" | "position">>(reports: R[], list: PlayerForMatch[]) {
  const byName = new Map<string, PlayerForMatch[]>();
  const byLast = new Map<string, PlayerForMatch[]>();
  for (const p of list) {
    const full = nameKey(`${p.firstName} ${p.lastName}`);
    byName.set(full, [...(byName.get(full) ?? []), p]);
    const last = nameKey(p.lastName);
    byLast.set(last, [...(byLast.get(last) ?? []), p]);
  }
  const matched: { playerId: number; report: R }[] = [];
  const unmatched: R[] = [];
  const used = new Set<number>();
  for (const r of reports) {
    const same = byName.get(nameKey(r.name)) ?? [];
    let hit = same.filter((p) => r.team && p.team === r.team);
    if (hit.length !== 1 && same.length === 1) hit = same;
    if (hit.length !== 1 && r.team) {
      const pos = (p: PlayerForMatch) => !r.position || p.position === r.position || (r.position !== "G" && p.position !== "G" && r.position !== "D" && p.position !== "D");
      hit = (byLast.get(nameKey(r.lastName || r.name.split(" ").slice(-1)[0]!)) ?? []).filter((p) => p.team === r.team && pos(p));
    }
    if (hit.length === 1 && !used.has(hit[0]!.id)) {
      used.add(hit[0]!.id);
      matched.push({ playerId: hit[0]!.id, report: r });
    } else unmatched.push(r);
  }
  return { matched, unmatched };
}

/** The whole league's current injury reports (one request). */
export async function fetchInjuries(api: { get<T>(url: string): Promise<T> }) {
  return parseEspnInjuries(await api.get<EspnInjuriesResponse>(ESPN_INJURIES_URL));
}

/**
 * Player news. The NHL's public API has no news feed, so this reads ESPN's public news JSON filtered to
 * RotoWire's player blurbs (the short "what happened and what it means for fantasy" notes ESPN shows on
 * its player cards). Each item names one player. 50 items a page, newest first, pages by offset.
 * Unofficial, like the NHL API: every field may be missing.
 */
import { ESPN_TEAM } from "./injuries";

export const ESPN_NEWS_URL = "https://now.core.api.espn.com/v1/sports/news";
export const NEWS_PAGE_SIZE = 50;

export const newsPageUrl = (offset = 0) =>
  `${ESPN_NEWS_URL}?sport=hockey&league=nhl&content=rotowire&limit=${NEWS_PAGE_SIZE}&offset=${offset}`;

export interface EspnNewsCategory {
  type?: string;
  description?: string;
  athleteId?: number;
  athlete?: { id?: number; description?: string };
  team?: { id?: number; abbreviation?: string; description?: string };
}

export interface EspnNewsItem {
  id?: number;
  type?: string;
  headline?: string;
  description?: string;
  story?: string;
  published?: string;
  lastModified?: string;
  categories?: EspnNewsCategory[];
}

export interface EspnNewsResponse {
  headlines?: EspnNewsItem[];
}

/** One news item about one player, in our terms. */
export interface NewsItem {
  /** "espn:60173590" */
  id: string;
  sourcePlayerId: string | null;
  name: string;
  firstName: string;
  lastName: string;
  /** NHL abbreviation when the item names a team. */
  team: string | null;
  position: null;
  headline: string;
  story: string | null;
  publishedAt: Date;
}

/** Plain text: ESPN stories are mostly plain, but strip any tags and decode the common entities. */
function plain(s: string | undefined) {
  const t = s
    ?.replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
  return t || null;
}

/** Items that name exactly one player (RotoWire blurbs always do). Items without a date or headline are skipped. */
export function parseEspnNews(body: EspnNewsResponse): NewsItem[] {
  const out: NewsItem[] = [];
  for (const h of body.headlines ?? []) {
    const athletes = (h.categories ?? []).filter((c) => c.type === "athlete");
    const teams = (h.categories ?? []).filter((c) => c.type === "team");
    const a = athletes[0];
    const name = (a?.athlete?.description ?? a?.description ?? "").trim();
    const headline = plain(h.headline ?? h.description);
    const published = h.published ?? h.lastModified;
    if (h.id == null || athletes.length !== 1 || !name || !headline || !published || Number.isNaN(Date.parse(published))) continue;
    const abbrev = teams.length === 1 ? teams[0]!.team?.abbreviation?.toUpperCase() : undefined;
    const parts = name.split(" ");
    out.push({
      id: `espn:${h.id}`,
      sourcePlayerId: a?.athleteId != null ? String(a.athleteId) : a?.athlete?.id != null ? String(a.athlete.id) : null,
      name,
      firstName: parts[0] ?? "",
      lastName: parts.slice(1).join(" "),
      team: abbrev ? ESPN_TEAM[abbrev] ?? abbrev : null,
      position: null,
      headline,
      story: plain(h.story),
      publishedAt: new Date(published),
    });
  }
  return out;
}

/**
 * Newest news first, one page at a time, until a page holds an item we already have (`known`), the items get
 * older than `since`, or `maxPages` pages were read. The watcher passes the ids it has, so a normal pass is one request.
 */
export async function fetchNews(
  api: { get<T>(url: string): Promise<T> },
  { since, maxPages = 1, known }: { since?: Date; maxPages?: number; known?: (id: string) => boolean } = {},
) {
  const items: NewsItem[] = [];
  for (let page = 0; page < maxPages; page++) {
    const body = await api.get<EspnNewsResponse>(newsPageUrl(page * NEWS_PAGE_SIZE));
    const raw = body.headlines ?? [];
    const got = parseEspnNews(body);
    items.push(...got.filter((i) => !since || i.publishedAt >= since));
    const oldest = got.at(-1)?.publishedAt;
    if (raw.length < NEWS_PAGE_SIZE || (since && oldest && oldest < since) || (known && got.some((i) => known(i.id)))) break;
  }
  return items;
}

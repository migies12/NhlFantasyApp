/**
 * Player news rules. Pure, so the web app (and later the phone app) decide the news dot and word times the same way.
 */

/** Only news from the last three days lights the dot, so a new account doesn't start with dots everywhere. */
export const NEWS_DOT_HOURS = 72;

/** True when the player has news the user hasn't opened yet: newer than their last look and within NEWS_DOT_HOURS. */
export function hasUnseenNews(latest: number | undefined, seenAt: number | undefined, now: number) {
  if (latest == null) return false;
  if (latest < now - NEWS_DOT_HOURS * 3_600_000) return false;
  return seenAt == null || latest > seenAt;
}

/** "Just now", "25m ago", "3h ago", "Yesterday", "Thu" (this week) or "Nov 12". Times in Eastern, like the rest of the app. */
export function newsAge(at: number, now: number) {
  const mins = Math.floor((now - at) / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (mins < 12 * 60) return `${Math.floor(mins / 60)}h ago`;
  const day = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const days = Math.round((Date.parse(`${day(now)}T12:00:00Z`) - Date.parse(`${day(at)}T12:00:00Z`)) / 86_400_000);
  if (days <= 0) return `${Math.floor(mins / 60)}h ago`;
  if (days === 1) return "Yesterday";
  const opts: Intl.DateTimeFormatOptions = days < 7 ? { weekday: "short" } : { month: "short", day: "numeric" };
  return new Date(at).toLocaleDateString("en-US", { ...opts, timeZone: "America/New_York" });
}

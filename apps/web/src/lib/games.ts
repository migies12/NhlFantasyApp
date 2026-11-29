import type { LineupView } from "@nhl/league";

/** Short game lines for lineups ("vs BOS, 7:00 PM ET", "at TOR, 2-1, 2nd 12:34", "vs MTL, final 3-2 OT"). Safe on server and client. */
type Game = NonNullable<LineupView["players"][number]["game"]>;

const gameTime = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET";
const isFinal = (g: Game) => g.state === "OFF" || g.state === "FINAL";
export const isLive = (g: Game | null | undefined) => !!g && g.started && !isFinal(g);
export function gameText(g: Game | null | undefined) {
  if (!g) return "No game";
  const vs = `${g.home ? "vs" : "at"} ${g.opponent}`;
  if (!g.started) return `${vs}, ${g.start ? gameTime(g.start) : "time TBD"}`;
  if (isFinal(g)) return `${vs}, final${g.score ? ` ${g.score}` : ""}${g.ended ? ` ${g.ended}` : ""}`;
  return [vs, g.score ?? "started", g.clock].filter(Boolean).join(", ");
}

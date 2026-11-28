import { getLeagueView, isLeagueError, leaguePlayers, teamRoster } from "@nhl/league";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LeaguePlayers } from "@/components/league/LeaguePlayers";
import { StatFilters } from "@/components/StatFilters";
import { requireDb } from "@/lib/leagues";
import { readPlayingDay, readStatWindow, windowGoalies, windowLabel, windowSkaters } from "@/lib/statWindow";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The league's Players tab: the main Players page, scored with this league's rules, plus availability and Add / Claim. */
export default async function LeaguePlayersPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser(`/leagues/${id}/players`);
  const db = requireDb();
  const data = await leaguePlayers(db, id, user.id).catch((e) => {
    if (isLeagueError(e) && e.code === "not_found") notFound();
    throw e;
  });
  const view = await getLeagueView(db, id, user.id);
  const base = `/leagues/${id}/players`;
  const goalies = sp.view === "goalies" || sp.pos === "G";
  const posParam = typeof sp.pos === "string" && ["F", "C", "L", "R", "D"].includes(sp.pos) ? sp.pos : "all";
  const qs = (v?: string) => {
    const p = new URLSearchParams();
    for (const k of ["stats", "season", "day"]) if (typeof sp[k] === "string") p.set(k, sp[k]);
    if (v) p.set("view", v);
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };
  const { window, options, value } = await readStatWindow(db, sp);
  const past = window.kind === "past";
  const day = past ? null : await readPlayingDay(db, sp);
  const mine = data.myTeamId ? (await teamRoster(db, data.myTeamId, user.id)).players : [];
  const [skaters, goalieRows] = await Promise.all([goalies ? [] : windowSkaters(db, window), goalies ? windowGoalies(db, window) : []]);
  const dayNote = day && (Object.keys(day.games).length ? ` Showing players whose team plays on ${day.date}.` : ` No NHL games on ${day.date}.`);

  return (
    <div>
      <p className="mb-1 text-sm font-semibold text-[var(--ink-2)]">{windowLabel(window)}</p>
      <h1 className="page-title">{goalies ? "Goalies" : "Skaters"}</h1>
      <nav className="tabs mb-4 mt-4" aria-label="Player type">
        <Link href={qs()} className="tab" aria-current={!goalies ? "page" : undefined}>Skaters</Link>
        <Link href={qs("goalies")} className="tab" aria-current={goalies ? "page" : undefined}>Goalies</Link>
      </nav>
      <p className="lede mb-6 text-sm">
        Fantasy points use this league&rsquo;s scoring. Pick who to show, then Add a free agent or Claim a player on waivers.{" "}
        <Link href={`/leagues/${id}/waivers`} className="link">Waivers and recent moves</Link>.
        {past && " Past seasons are the NHL’s official season totals, so units, special-teams time and 5-on-5 numbers aren’t available for them."}
        {dayNote}
      </p>
      <LeaguePlayers
        leagueId={id}
        goalies={goalies}
        skaters={skaters}
        goalieRows={goalieRows}
        availability={Object.fromEntries(data.players.map((p) => [p.playerId, p.availability]))}
        myRoster={mine.map((p) => ({ playerId: p.playerId, name: p.name, position: p.position, slot: p.slot }))}
        movesOpen={data.movesOpen}
        hasTeam={!!data.myTeamId}
        playing={day?.games ?? null}
        filters={<StatFilters options={options} value={value} day={day?.value ?? null} showDay={!past} />}
        scoring={view.scoring?.rules ?? {}}
        goaliesHref={qs("goalies")}
        skatersHref={qs()}
        initialPos={posParam}
      />
    </div>
  );
}

import Link from "next/link";
import { GoalieExplorer } from "@/components/GoalieExplorer";
import { SetupNotice } from "@/components/SetupNotice";
import { SkaterExplorer } from "@/components/SkaterExplorer";
import { StatFilters } from "@/components/StatFilters";
import { getDb } from "@/lib/db";
import { readPlayingDay, readStatWindow, windowGoalies, windowLabel, windowSkaters } from "@/lib/statWindow";

export const dynamic = "force-dynamic";

/** The league-free stats explorer, scored with the visitor's own rules from /fantasy. Linked from My Teams. */
export default async function PlayersExplorer({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const posParam = typeof sp.pos === "string" && ["F", "C", "L", "R", "D"].includes(sp.pos) ? sp.pos : "all";
  const goalies = sp.view === "goalies" || sp.pos === "G";
  const db = getDb();
  const qs = (view?: string) => {
    const p = new URLSearchParams();
    for (const k of ["stats", "season", "day"]) if (typeof sp[k] === "string") p.set(k, sp[k]);
    if (view) p.set("view", view);
    const s = p.toString();
    return s ? `/players?${s}` : "/players";
  };
  if (!db) return <SetupNotice />;

  const { window, options, value } = await readStatWindow(db, sp);
  const past = window.kind === "past";
  const day = past ? null : await readPlayingDay(db, sp);
  const filters = <StatFilters options={options} value={value} day={day?.value ?? null} showDay={!past} />;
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
        {goalies
          ? "Every goalie who has played: starts, record, save percentage, goals-against average, shutouts and fantasy points under your own scoring. Click a column to sort it."
          : "Counting stats, power-play and penalty-kill units, 5-on-5 shot share and fantasy points under your own scoring. Click a column to sort it; hover a column name for its definition."}
        {past && " Past seasons are the NHL’s official season totals, so units, special-teams time and 5-on-5 numbers aren’t available for them."}
        {dayNote}
      </p>
      {goalies ? (
        <GoalieExplorer rows={await windowGoalies(db, window)} skatersHref={qs()} filters={filters} playing={day?.games ?? null} />
      ) : (
        <SkaterExplorer rows={await windowSkaters(db, window)} goaliesHref={qs("goalies")} initialPos={posParam} filters={filters} playing={day?.games ?? null} />
      )}
    </div>
  );
}

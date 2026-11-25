import { goalieSeasonTable } from "@nhl/db";
import Link from "next/link";
import { GoalieExplorer } from "@/components/GoalieExplorer";
import { SetupNotice } from "@/components/SetupNotice";
import { SkaterExplorer } from "@/components/SkaterExplorer";
import { getDb, seasonLabel, seasonParam } from "@/lib/db";
import { skaterRows } from "@/lib/skaters";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const season = seasonParam(sp.season);
  const posParam = typeof sp.pos === "string" && ["F", "C", "L", "R", "D"].includes(sp.pos) ? sp.pos : "all";
  const goalies = sp.view === "goalies" || sp.pos === "G";
  const db = getDb();
  const tab = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm font-semibold ${active ? "bg-[var(--navy)] text-white" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`;
  const qs = (view?: string) => {
    const p = new URLSearchParams();
    if (sp.season) p.set("season", String(sp.season));
    if (view) p.set("view", view);
    const s = p.toString();
    return s ? `/?${s}` : "/";
  };
  return (
    <div>
      <p className="mb-1 font-display text-lg font-semibold text-[var(--text-secondary)]">{seasonLabel(season)} regular season</p>
      <h1 className="page-title">{goalies ? "Goalies" : "Skaters"}</h1>
      <nav className="mb-4 mt-3 flex gap-1" aria-label="Player type">
        <Link href={qs()} className={tab(!goalies)} aria-current={!goalies ? "page" : undefined}>Skaters</Link>
        <Link href={qs("goalies")} className={tab(goalies)} aria-current={goalies ? "page" : undefined}>Goalies</Link>
      </nav>
      <p className="lede mb-6 text-sm">
        {goalies
          ? "Every goalie who has played: starts, record, save percentage, goals-against average, shutouts and fantasy points under your own scoring. Click a column to sort it."
          : "Counting stats, power-play and penalty-kill units, 5-on-5 shot share and fantasy points under your own scoring. Click a column to sort it; hover a column name for its definition."}
      </p>
      {!db ? (
        <SetupNotice />
      ) : goalies ? (
        <GoalieExplorer rows={await goalieSeasonTable(db, season)} skatersHref={qs()} />
      ) : (
        <SkaterExplorer rows={await skaterRows(db, season)} goaliesHref={qs("goalies")} initialPos={posParam} />
      )}
    </div>
  );
}

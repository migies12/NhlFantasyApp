import { SetupNotice } from "@/components/SetupNotice";
import { SkaterExplorer } from "@/components/SkaterExplorer";
import { getDb, seasonLabel, seasonParam } from "@/lib/db";
import { skaterRows } from "@/lib/skaters";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const season = seasonParam((await searchParams).season);
  const db = getDb();
  return (
    <div>
      <p className="mb-1 font-display text-lg font-semibold text-[var(--text-secondary)]">{seasonLabel(season)} regular season</p>
      <h1 className="page-title">Skaters</h1>
      <p className="lede mb-6 mt-2 text-sm">
        Counting stats, power-play and penalty-kill units, 5-on-5 shot share and fantasy points under your own scoring. Click a column to sort it; hover a column name for its definition.
      </p>
      {db ? <SkaterExplorer rows={await skaterRows(db, season)} /> : <SetupNotice />}
    </div>
  );
}

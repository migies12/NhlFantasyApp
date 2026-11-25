import { skaterSeasonTable } from "@nhl/db";
import { SetupNotice } from "@/components/SetupNotice";
import { SkaterExplorer } from "@/components/SkaterExplorer";
import { getDb, seasonLabel, seasonParam } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const season = seasonParam((await searchParams).season);
  const db = getDb();
  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Skaters, {seasonLabel(season)}</h1>
      <p className="mb-4 text-sm text-[var(--text-secondary)]">
        Every skater with counting stats, 5v5 shot share (CF%), PDO and fantasy points under your own scoring. Click a header to sort; hover it for a definition.
      </p>
      {db ? <SkaterExplorer rows={await skaterSeasonTable(db, season)} /> : <SetupNotice />}
    </div>
  );
}

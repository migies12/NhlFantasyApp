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
      <h1 className="text-2xl font-semibold tracking-tight">Skaters <span className="text-[var(--text-secondary)]">{seasonLabel(season)}</span></h1>
      <p className="mb-4 mt-1 max-w-3xl text-sm text-[var(--text-secondary)]">
        Counting stats, power-play and penalty-kill units, 5v5 shot share (CF%), PDO and fantasy points under your own scoring. Click a header to sort; hover it for a definition.
      </p>
      {db ? <SkaterExplorer rows={await skaterRows(db, season)} /> : <SetupNotice />}
    </div>
  );
}

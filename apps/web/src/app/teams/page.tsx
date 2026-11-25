import { teamSeasonTable } from "@nhl/db";
import Link from "next/link";
import { SetupNotice } from "@/components/SetupNotice";
import { getDb, seasonLabel, seasonParam } from "@/lib/db";
import { fmtPct, pct } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function TeamsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const season = seasonParam((await searchParams).season);
  const db = getDb();
  if (!db) return <SetupNotice />;
  const rows = (await teamSeasonTable(db, season)).filter((t) => t.gp > 0).sort((a, b) => (pct(b.cf, b.ca) ?? 0) - (pct(a.cf, a.ca) ?? 0));
  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Teams, {seasonLabel(season)}</h1>
      <p className="mb-4 text-sm text-[var(--text-secondary)]">5-on-5 play only, sorted by shot-attempt share. CF% above 50 means a team controls play; PDO far from 100 tends to regress.</p>
      <table className="num w-full text-sm">
        <thead><tr className="border-b border-[var(--grid)] text-left text-[var(--text-secondary)]"><th className="py-2">Team</th><th className="text-right">GP</th><th className="text-right" title="Shot attempts for">CF</th><th className="text-right">CA</th><th className="text-right">CF%</th><th className="text-right">GF</th><th className="text-right">GA</th><th className="text-right">GF%</th><th className="text-right" title="On-ice shooting % + save %">PDO</th></tr></thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id} className="border-b border-[var(--grid)]/60">
              <td className="py-1.5"><Link href={`/teams/${t.abbrev}`} className="hover:underline">{t.name}</Link></td>
              <td className="text-right">{t.gp}</td><td className="text-right">{t.cf}</td><td className="text-right">{t.ca}</td>
              <td className="text-right">{fmtPct(pct(t.cf, t.ca))}</td>
              <td className="text-right">{t.gf}</td><td className="text-right">{t.ga}</td>
              <td className="text-right">{fmtPct(pct(t.gf, t.ga))}</td>
              <td className="text-right">{t.sf && t.sa ? (100 * (t.gf / t.sf + 1 - t.ga / t.sa)).toFixed(1) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

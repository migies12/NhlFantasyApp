import { teamSeasonTable, teams as teamsTable } from "@nhl/db";
import Link from "next/link";
import { TeamLogo } from "@/components/Badges";
import { DailyFaceoffLink } from "@/components/DailyFaceoffLink";
import { SetupNotice } from "@/components/SetupNotice";
import { getDb, seasonLabel, seasonParam } from "@/lib/db";
import { fmtPct, pct } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function TeamsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const season = seasonParam((await searchParams).season);
  const db = getDb();
  if (!db) return <SetupNotice />;
  const logos = new Map((await db.select({ id: teamsTable.id, logo: teamsTable.logoUrl }).from(teamsTable)).map((t) => [t.id, t.logo]));
  const rows = (await teamSeasonTable(db, season)).filter((t) => t.gp > 0).sort((a, b) => (pct(b.cf, b.ca) ?? 0) - (pct(a.cf, a.ca) ?? 0));
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Teams <span className="text-[var(--text-secondary)]">{seasonLabel(season)}</span></h1>
      <p className="mb-4 mt-1 text-sm text-[var(--text-secondary)]">5-on-5 play only, sorted by shot-attempt share. CF% above 50 means a team controls play; PDO far from 100 tends to regress. &ldquo;Lines&rdquo; opens the team&rsquo;s line combinations on DailyFaceoff.</p>
      <div className="overflow-x-auto rounded-md border border-[var(--grid)]">
      <table className="num w-full text-sm">
        <thead className="sticky top-0 bg-[var(--surface-1)]"><tr className="border-b border-[var(--grid)] text-left text-xs uppercase tracking-wide text-[var(--text-secondary)]"><th className="w-8 py-2 pl-3 text-right font-medium">#</th><th className="py-2 pl-3 font-medium">Team</th><th className="font-medium">Lineups</th><th className="text-right">GP</th><th className="text-right" title="Shot attempts for">CF</th><th className="text-right">CA</th><th className="text-right">CF%</th><th className="text-right">GF</th><th className="text-right">GA</th><th className="text-right">GF%</th><th className="pr-3 text-right" title="On-ice shooting % + save %">PDO</th></tr></thead>
        <tbody>
          {rows.map((t, i) => (
            <tr key={t.id} className="border-b border-[var(--grid)]/60 even:bg-black/[0.02] hover:bg-black/5 dark:even:bg-white/[0.03] dark:hover:bg-white/5">
              <td className="py-1.5 pl-3 text-right text-[var(--text-secondary)]">{i + 1}</td>
              <td className="py-1.5 pl-3"><Link href={`/teams/${t.abbrev}`} className="inline-flex items-center gap-2 font-medium hover:underline"><TeamLogo src={logos.get(t.id)} size={22} />{t.name}</Link></td>
              <td><DailyFaceoffLink teamName={t.name} compact /></td>
              <td className="text-right">{t.gp}</td><td className="text-right">{t.cf}</td><td className="text-right">{t.ca}</td>
              <td className="text-right">{fmtPct(pct(t.cf, t.ca))}</td>
              <td className="text-right">{t.gf}</td><td className="text-right">{t.ga}</td>
              <td className="text-right">{fmtPct(pct(t.gf, t.ga))}</td>
              <td className="pr-3 text-right">{t.sf && t.sa ? (100 * (t.gf / t.sf + 1 - t.ga / t.sa)).toFixed(1) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}

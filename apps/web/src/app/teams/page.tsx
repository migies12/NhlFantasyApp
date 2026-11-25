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
      <p className="mb-1 font-display text-lg font-semibold text-[var(--text-secondary)]">{seasonLabel(season)} regular season</p>
      <h1 className="page-title">Teams</h1>
      <p className="lede mb-6 mt-2 text-sm">5-on-5 play only, ranked by shot-attempt share. CF% above 50 means a team controls play; PDO far from 100 tends to come back to earth. &ldquo;Lines&rdquo; opens the team&rsquo;s line combinations on DailyFaceoff.</p>
      <div className="table-wrap">
      <table className="stat-table">
        <thead><tr><th className="r w-10">Rank</th><th>Team</th><th>Lineups</th><th className="r">GP</th><th className="r" title="Shot attempts for">CF</th><th className="r">CA</th><th className="r sorted">CF% ↓</th><th className="r">GF</th><th className="r">GA</th><th className="r">GF%</th><th className="r" title="On-ice shooting % + save %">PDO</th></tr></thead>
        <tbody>
          {rows.map((t, i) => (
            <tr key={t.id}>
              <td className="r font-display text-base font-bold text-[var(--text-secondary)]">{i + 1}</td>
              <td className="whitespace-nowrap"><Link href={`/teams/${t.abbrev}`} className="inline-flex items-center gap-2.5 font-semibold hover:text-[var(--blue)] hover:underline"><TeamLogo src={logos.get(t.id)} size={26} />{t.name}</Link></td>
              <td><DailyFaceoffLink teamName={t.name} compact /></td>
              <td className="r">{t.gp}</td><td className="r">{t.cf}</td><td className="r">{t.ca}</td>
              <td className="r sorted">{fmtPct(pct(t.cf, t.ca))}</td>
              <td className="r">{t.gf}</td><td className="r">{t.ga}</td>
              <td className="r">{fmtPct(pct(t.gf, t.ga))}</td>
              <td className="r">{t.sf && t.sa ? (100 * (t.gf / t.sf + 1 - t.ga / t.sa)).toFixed(1) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}

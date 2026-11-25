import { getScoreboard, isLeagueError } from "@nhl/league";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { TeamLogo } from "@/components/Avatar";
import { btnCls, cardCls } from "@/components/ui";
import { requireDb } from "@/lib/leagues";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export default async function ScoreboardPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ week?: string }> }) {
  const { id } = await params;
  const wk = Number((await searchParams).week);
  const user = await requireUser(`/leagues/${id}/scoreboard`);
  const sb = await getScoreboard(requireDb(), id, user.id, Number.isInteger(wk) && wk > 0 ? wk : undefined).catch((e) => {
    if (isLeagueError(e) && e.code === "not_found") notFound();
    throw e;
  });
  if (!sb.week) {
    return (
      <div className="space-y-3">
        <Link href={`/leagues/${id}`} className="text-sm text-[var(--text-secondary)] hover:underline">← League</Link>
        <h1 className="page-title">Scoreboard</h1>
        <p className="text-sm text-[var(--text-secondary)]">No schedule yet. It&apos;s built when the draft finishes.</p>
      </div>
    );
  }
  const w = sb.week;
  return (
    <div className="max-w-4xl space-y-5">
      {!w.final && <AutoRefresh seconds={60} />}
      <div>
        <Link href={`/leagues/${id}`} className="text-sm text-[var(--text-secondary)] hover:underline">← League</Link>
        <h1 className="page-title">Scoreboard</h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {w.week > 1 && <Link href={`?week=${w.week - 1}`} className={btnCls}>←</Link>}
        <span className="font-display text-lg font-semibold">{w.kind === "playoff" ? "Playoffs · " : ""}Week {w.week}</span>
        <span className="text-sm text-[var(--text-secondary)]">{fmt(w.start)} – {fmt(w.end)} · {w.final ? "Final" : sb.today < w.start ? "Upcoming" : "Live"}</span>
        {w.week < sb.weeks.length && <Link href={`?week=${w.week + 1}`} className={btnCls}>→</Link>}
      </div>
      {sb.matchups.length === 0 && <p className="text-sm text-[var(--text-secondary)]">{w.kind === "playoff" ? "Playoff matchups are set from the final standings." : "No matchups."}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {sb.matchups.map((m) => {
          const side = (t: typeof m.home, pts: number | null, won: boolean) => (
            <div className={`flex items-center gap-3 ${won ? "font-bold" : ""}`}>
              {t ? <TeamLogo name={t.name} abbrev={t.abbrev} src={t.logoUrl} size={32} /> : <span className="w-8" />}
              <span className="flex-1 truncate">{t?.name ?? "Bye"}{t?.mine && <span className="ml-1 text-xs font-normal text-[var(--text-secondary)]">(you)</span>}</span>
              <span className="font-display text-xl tabular-nums">{pts == null ? "–" : pts.toFixed(1)}</span>
            </div>
          );
          return (
            <Link key={m.id} href={`/leagues/${id}/matchups/${m.id}`} className={`${cardCls} block space-y-2 hover:border-[var(--text-secondary)] ${m.home?.mine || m.away?.mine ? "ring-2 ring-[var(--series-1)]" : ""}`}>
              {side(m.home, m.homePoints, m.final && m.winnerTeamId === m.home?.id)}
              {side(m.away, m.awayPoints, m.final && !!m.away && m.winnerTeamId === m.away.id)}
              {m.final && <p className="text-xs text-[var(--text-secondary)]">{m.isTie ? "Final · tie" : "Final"}</p>}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

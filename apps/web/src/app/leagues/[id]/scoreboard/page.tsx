import { getScoreboard, isLeagueError } from "@nhl/league";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { TeamLogo } from "@/components/Avatar";
import { cardCls } from "@/components/ui";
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
        <h1 className="page-title">Scoreboard</h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {w.week > 1 && <Link href={`?week=${w.week - 1}`} className="btn btn-sm" aria-label="Previous week">←</Link>}
        <span className="font-display text-xl font-bold">{w.kind === "playoff" ? "Playoffs · " : ""}Week {w.week}</span>
        <span className="text-sm text-[var(--text-secondary)]">{fmt(w.start)} – {fmt(w.end)} · {w.final ? "Final" : sb.today < w.start ? "Upcoming" : "Live"}</span>
        {w.week < sb.weeks.length && <Link href={`?week=${w.week + 1}`} className="btn btn-sm" aria-label="Next week">→</Link>}
      </div>
      {sb.matchups.length === 0 && <p className="text-sm text-[var(--text-secondary)]">{w.kind === "playoff" ? "Playoff matchups are set from the final standings." : "No matchups."}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {sb.matchups.map((m) => {
          const hp = m.homePoints ?? 0, ap = m.awayPoints ?? 0;
          const side = (t: typeof m.home, pts: number | null, ahead: boolean, won: boolean) => (
            <div className="flex items-center gap-3">
              {t ? <TeamLogo name={t.name} abbrev={t.abbrev} src={t.logoUrl} size={32} /> : <span className="w-8" />}
              <span className="flex-1 truncate font-semibold">{t?.name ?? "Bye"}{t?.mine && <span className="badge badge-soft ml-2">You</span>}{won && <span className="badge badge-win ml-2">W</span>}</span>
              <span className={`score text-2xl ${ahead ? "" : "text-[var(--text-muted)]"}`}>{pts == null ? "–" : pts.toFixed(1)}</span>
            </div>
          );
          const live = !m.final && sb.today >= w.start;
          return (
            <Link key={m.id} href={`/leagues/${id}/matchups/${m.id}`} className={`${cardCls} block space-y-2.5 hover:border-[var(--text-muted)] ${m.home?.mine || m.away?.mine ? "panel-hot" : ""}`}>
              {side(m.home, m.homePoints, hp >= ap, m.final && m.winnerTeamId === m.home?.id)}
              {side(m.away, m.awayPoints, ap >= hp, m.final && !!m.away && m.winnerTeamId === m.away.id)}
              <div className="flex items-center justify-between border-t border-[var(--grid)] pt-2 text-xs text-[var(--text-secondary)]">
                {m.final ? <span>{m.isTie ? "Final, tie" : "Final"}</span> : live ? <span className="live-pill"><span className="live-dot" />Live</span> : <span>Starts {fmt(w.start)}</span>}
                {m.projection ? (
                  <span className="num" title="Projected final score and each team's chance to win (top team first)">
                    Proj {m.projection.projected[0].toFixed(0)}–{m.projection.projected[1].toFixed(0)} · win {Math.round(100 * m.projection.winChance)}–{100 - Math.round(100 * m.projection.winChance)}%
                  </span>
                ) : (
                  <span>Matchup details →</span>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

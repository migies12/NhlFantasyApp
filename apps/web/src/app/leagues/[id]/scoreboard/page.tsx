import { getScoreboard, isLeagueError } from "@nhl/league";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LiveNote, LiveRefresh, TickNumber } from "@/components/LiveScores";
import { TeamLogo } from "@/components/Avatar";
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
        <p className="text-sm text-[var(--ink-2)]">No schedule yet. It&apos;s built when the draft finishes.</p>
      </div>
    );
  }
  const w = sb.week;
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {!w.final && <LiveRefresh info={sb.live} />}
      <div>
        <h1 className="page-title">Scoreboard</h1>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="stepper">
          {w.week > 1 ? <Link href={`?week=${w.week - 1}`} aria-label="Previous week">‹</Link> : <span aria-hidden>‹</span>}
          <span className="stepper-label">{w.kind === "playoff" ? "Playoffs, w" : "W"}eek {w.week}</span>
          {w.week < sb.weeks.length ? <Link href={`?week=${w.week + 1}`} aria-label="Next week">›</Link> : <span aria-hidden>›</span>}
        </div>
        <span className="text-sm text-[var(--ink-2)]">{fmt(w.start)} – {fmt(w.end)}, {w.final ? "final" : sb.today < w.start ? "upcoming" : "in progress"}</span>
        {!w.final && sb.today >= w.start && sb.today <= w.end && <LiveNote info={sb.live} className="text-sm text-[var(--ink-2)] sm:ml-auto" />}
      </div>
      {sb.matchups.length === 0 && <p className="text-[var(--ink-2)]">{w.kind === "playoff" ? "Playoff matchups are set from the final standings." : "No matchups."}</p>}
      <div className="grid gap-x-8 md:grid-cols-2">
        {sb.matchups.map((m) => {
          const hp = m.homePoints ?? 0, ap = m.awayPoints ?? 0;
          const side = (t: typeof m.home, pts: number | null, ahead: boolean, won: boolean) => (
            <div className="flex items-center gap-3">
              {t ? <TeamLogo name={t.name} abbrev={t.abbrev} src={t.logoUrl} size={30} /> : <span className="w-[30px]" />}
              <span className="min-w-0 flex-1 truncate">
                <span className="player-name-sm">{t?.name ?? "Bye"}</span>
                {t?.mine && <span className="badge badge-ink ml-2 align-[3px]">You</span>}
                {won && <span className="badge badge-win ml-2 align-[3px]">W</span>}
              </span>
              <TickNumber value={pts} className={`score text-[34px] ${ahead ? "" : "text-[var(--ink-2)]"}`} />
            </div>
          );
          const live = !m.final && sb.today >= w.start;
          const mine = m.home?.mine || m.away?.mine;
          return (
            <Link key={m.id} href={`/leagues/${id}/matchups/${m.id}`} className={`group block space-y-2 py-4 ${mine ? "border-t-2 border-[var(--ink)]" : "border-t border-[var(--line)]"}`}>
              {side(m.home, m.homePoints, hp >= ap, m.final && m.winnerTeamId === m.home?.id)}
              {side(m.away, m.awayPoints, ap >= hp, m.final && !!m.away && m.winnerTeamId === m.away.id)}
              <div className="flex items-center justify-between gap-3 pt-1 text-[13px] text-[var(--ink-2)]">
                {m.final ? <span>{m.isTie ? "Final, tie" : "Final"}</span> : live ? (m.playingNow ? <span className="live-pill !text-[13px]" title="Players in active slots whose NHL game is on now"><span className="live-dot" />{m.playingNow} playing now</span> : <span>In progress</span>) : <span>Starts {fmt(w.start)}</span>}
                {m.projection ? (
                  <span className="num" title="Projected final score and each team's chance to win (top team first)">
                    Projected {m.projection.projected[0].toFixed(0)}–{m.projection.projected[1].toFixed(0)}, win {Math.round(100 * m.projection.winChance)}–{100 - Math.round(100 * m.projection.winChance)}%
                  </span>
                ) : (
                  <span className="group-hover:underline">Matchup details</span>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

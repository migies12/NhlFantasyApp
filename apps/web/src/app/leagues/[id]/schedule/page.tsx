import { addDaysIso, getSeason, isLeagueError, isoDay } from "@nhl/league";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TeamLogo } from "@/components/Avatar";
import { ScheduleControls } from "@/components/league/ScheduleControls";
import { cardCls } from "@/components/ui";
import { requireDb } from "@/lib/leagues";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export default async function SchedulePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/leagues/${id}/schedule`);
  const s = await getSeason(requireDb(), id, user.id).catch((e) => {
    if (isLeagueError(e) && e.code === "not_found") notFound();
    throw e;
  });
  const regularWeeks = s.weeks.filter((w) => w.kind === "regular").length;
  return (
    <div className="max-w-5xl space-y-5">
      <div>
        <Link href={`/leagues/${id}`} className="text-sm text-[var(--text-secondary)] hover:underline">← {s.leagueName}</Link>
        <h1 className="page-title">Schedule</h1>
        <p className="lede mt-1 text-sm">
          {s.weeks.length === 0
            ? "No schedule yet. It's built automatically when the draft finishes, or the commissioner can build it below."
            : `${regularWeeks} regular-season weeks, then ${s.weeks.length - regularWeeks} playoff week${s.weeks.length - regularWeeks === 1 ? "" : "s"} for the top ${s.settings.playoffTeams} teams.`}
        </p>
      </div>

      {s.canManage && !s.started && (
        <section className={cardCls}>
          <h2 className="mb-3 font-semibold">Commissioner</h2>
          {s.status === "active" ? (
            <ScheduleControls leagueId={id} hasSchedule={s.weeks.length > 0} defaultStart={s.weeks[0]?.start ?? addDaysIso(isoDay(new Date()), 1)} />
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">The schedule can be built once the draft is complete.</p>
          )}
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {s.weeks.map((w) => (
          <section key={w.week} className={`${cardCls} ${w.week === s.currentWeek ? "ring-2 ring-[var(--series-1)]" : ""}`}>
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h2 className="font-semibold">
                {w.kind === "playoff" ? "Playoffs · " : ""}Week {w.week}
                {w.week === s.currentWeek && <span className="ml-2 rounded bg-[var(--series-1)] px-1.5 py-0.5 text-xs font-semibold text-white">{s.started ? "This week" : "Up next"}</span>}
              </h2>
              <span className="text-sm text-[var(--text-secondary)]">{fmt(w.start)} – {fmt(w.end)}</span>
            </div>
            {w.matchups.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">{w.kind === "playoff" ? "Matchups are set from the final standings." : "No matchups."}</p>
            ) : (
              <ul className="space-y-1.5">
                {w.matchups.map((m) => {
                  const mine = m.home?.mine || m.away?.mine;
                  return (
                    <li key={m.id}><Link href={`/leagues/${id}/matchups/${m.id}`} className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-[var(--surface-2)] ${mine ? "bg-[var(--surface-2)] font-semibold" : ""}`}>
                      <span className="flex flex-1 items-center gap-2 truncate">
                        {m.home && <TeamLogo name={m.home.name} abbrev={m.home.abbrev} src={m.home.logoUrl} size={24} />}
                        <span className="truncate">{m.home?.name}</span>
                      </span>
                      <span className="whitespace-nowrap text-xs tabular-nums text-[var(--text-secondary)]">{m.final || (m.homePoints ?? 0) > 0 ? `${(m.homePoints ?? 0).toFixed(1)} – ${m.awayPoints == null ? "–" : m.awayPoints.toFixed(1)}` : "vs"}</span>
                      <span className="flex flex-1 items-center justify-end gap-2 truncate text-right">
                        {m.away ? (
                          <>
                            <span className="truncate">{m.away.name}</span>
                            <TeamLogo name={m.away.name} abbrev={m.away.abbrev} src={m.away.logoUrl} size={24} />
                          </>
                        ) : (
                          <span className="text-[var(--text-secondary)]">{s.settings.oddTeams === "median" ? "League median" : "Bye"}</span>
                        )}
                      </span>
                    </Link></li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

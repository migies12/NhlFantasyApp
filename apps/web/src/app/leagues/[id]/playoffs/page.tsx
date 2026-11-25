import { getPlayoffs, isLeagueError, type PlayoffsView } from "@nhl/league";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TeamLogo } from "@/components/Avatar";
import { cardCls } from "@/components/ui";
import { requireDb } from "@/lib/leagues";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

type Slot = PlayoffsView["rounds"][number]["slots"][number];
type T = NonNullable<PlayoffsView["champion"]>;

function TeamLine({ t, pts, won }: { t: T | null; pts?: number; won?: boolean }) {
  if (!t) return <div className="flex h-9 items-center text-sm text-[var(--text-secondary)]">To be decided</div>;
  return (
    <div className={`flex h-9 items-center gap-2 ${won ? "font-bold" : ""} ${t.mine ? "text-[var(--series-1)]" : ""}`}>
      <span className="w-5 text-right text-xs text-[var(--text-secondary)]">{t.seed}</span>
      <TeamLogo name={t.name} abbrev={t.abbrev} src={t.logoUrl} size={24} />
      <span className="flex-1 truncate">{t.name}</span>
      {pts !== undefined && <span className="tabular-nums">{pts.toFixed(1)}</span>}
    </div>
  );
}

function SlotCard({ leagueId, s, label }: { leagueId: string; s: Slot | null; label?: string }) {
  if (!s) return null;
  const inner =
    "bye" in s ? (
      <>
        <TeamLine t={s.bye ?? null} />
        <p className="text-xs text-[var(--text-secondary)]">Bye to the next round</p>
      </>
    ) : "pending" in s ? (
      <>
        <TeamLine t={null} />
        <TeamLine t={null} />
      </>
    ) : (
      <>
        <TeamLine t={s.home} pts={s.homePoints} won={s.final && s.winnerTeamId === s.home?.id} />
        <TeamLine t={s.away} pts={s.awayPoints} won={s.final && s.winnerTeamId === s.away?.id} />
        <p className="text-xs text-[var(--text-secondary)]">{s.final ? "Final" : `Week${s.weeks.length > 1 ? "s" : ""} ${s.weeks.join(" & ")}`}</p>
      </>
    );
  const body = (
    <div className={`${cardCls} w-64 space-y-1`}>
      {label && <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">{label}</p>}
      {inner}
    </div>
  );
  return "matchupId" in s ? <Link href={`/leagues/${leagueId}/matchups/${s.matchupId}`} className="block hover:opacity-90">{body}</Link> : body;
}

export default async function PlayoffsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/leagues/${id}/playoffs`);
  const p = await getPlayoffs(requireDb(), id, user.id).catch((e) => {
    if (isLeagueError(e) && e.code === "not_found") notFound();
    throw e;
  });
  return (
    <div className="space-y-5">
      <div>
        <Link href={`/leagues/${id}`} className="text-sm text-[var(--text-secondary)] hover:underline">← League</Link>
        <h1 className="page-title">Playoffs</h1>
        <p className="lede mt-1 text-sm">
          {p.playoffTeams === 0
            ? "This league has no playoffs; the regular-season leader wins."
            : `The top ${p.playoffTeams} teams after the regular season. Seeds come from the final regular-season standings, and a tie goes to the better seed.`}
        </p>
      </div>
      {p.champion && (
        <section className={`${cardCls} flex items-center gap-4 border-2 border-[var(--series-1)]`}>
          <span className="text-4xl" aria-hidden>🏆</span>
          <TeamLogo name={p.champion.name} abbrev={p.champion.abbrev} src={p.champion.logoUrl} size={56} />
          <div>
            <p className="text-sm text-[var(--text-secondary)]">League champion</p>
            <p className="font-display text-2xl font-bold">{p.champion.name}</p>
          </div>
        </section>
      )}
      {p.playoffTeams > 0 && p.rounds[0]?.slots.every((x) => "pending" in x || "bye" in x) && (
        <section className={cardCls}>
          <h2 className="mb-2 font-semibold">If the season ended today</h2>
          <ol className="grid gap-1 sm:grid-cols-2">
            {p.seeds.map((x) => <li key={x.seed}><TeamLine t={x.team} /></li>)}
          </ol>
        </section>
      )}
      {p.playoffTeams > 0 && (
        <div className="flex gap-8 overflow-x-auto pb-2">
          {p.rounds.map((r) => (
            <div key={r.round} className="flex shrink-0 flex-col justify-around gap-4">
              <h2 className="font-display text-lg font-semibold">{r.name}</h2>
              {r.slots.map((s) => <SlotCard key={s.slot} leagueId={id} s={s} />)}
              {r.round === p.rounds.length && p.thirdPlace && <SlotCard leagueId={id} s={p.thirdPlace} label="Third place" />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

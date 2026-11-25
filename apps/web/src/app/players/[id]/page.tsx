import { allPlayerUnits, eq, goalieOutlook, players, playerGameLog, playerShots, playerStrengthSplits, teams } from "@nhl/db";
import Link from "next/link";

import { notFound } from "next/navigation";
import { RollingChart } from "@/components/RollingChart";
import { SetupNotice } from "@/components/SetupNotice";
import { ShotMap, type Shot } from "@/components/ShotMap";
import { StarterBadge, TeamLogo, UNIT_HELP, UnitBadge } from "@/components/Badges";
import { DailyFaceoffLink } from "@/components/DailyFaceoffLink";
import { getDb, seasonLabel, seasonParam, todayEastern } from "@/lib/db";
import { fmtPct, pct, per60, toi } from "@/lib/format";

export const dynamic = "force-dynamic";

const STRENGTH_LABEL: Record<string, string> = { "5v5": "5 on 5", PP: "Power play", SH: "Short-handed", "4v4": "4 on 4", "3v3": "3 on 3 (OT)", "EN-for": "Opponent net empty", "EN-against": "Own net empty", other: "Other" };

export default async function PlayerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const id = Number((await params).id);
  const season = seasonParam((await searchParams).season);
  const db = getDb();
  if (!db) return <SetupNotice />;

  const [p] = await db.select().from(players).leftJoin(teams, eq(teams.id, players.currentTeamId)).where(eq(players.id, id));
  if (!p) notFound();
  const isGoalie = p.players.position === "G";
  const [log, splits, shotRes, unitMap, outlook] = await Promise.all([
    playerGameLog(db, id, season),
    playerStrengthSplits(db, id, season),
    playerShots(db, id, season),
    allPlayerUnits(db),
    isGoalie ? goalieOutlook(db, id, season, todayEastern()) : Promise.resolve(null),
  ]);
  const units = unitMap.get(id) ?? [];
  const ppSplit = splits.find((s) => s.strength === "PP");
  const shSplit = splits.find((s) => s.strength === "SH");
  const shots = (Array.isArray(shotRes) ? shotRes : (shotRes as { rows: unknown[] }).rows) as Shot[];

  const chrono = [...log].reverse();
  const rolling = chrono.map((g, i) => {
    const win = chrono.slice(Math.max(0, i - 9), i + 1);
    return { date: String(g.date), value: win.reduce((s, x) => s + x.points, 0) / win.length, label: `${g.goals}G ${g.assists}A that game` };
  });
  const totals = log.reduce((a, g) => ({ gp: a.gp + 1, g: a.g + g.goals, a: a.a + g.assists, p: a.p + g.points, s: a.s + g.sog, toi: a.toi + g.toiSeconds }), { gp: 0, g: 0, a: 0, p: 0, s: 0, toi: 0 });

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-4">
        {p.players.headshotUrl && <img src={p.players.headshotUrl} alt="" className="h-20 w-20 rounded-full bg-black/5" />}
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
            {p.players.firstName} {p.players.lastName}
            {units.map((u) => <UnitBadge key={u.label} label={u.label} />)}
            {outlook && <StarterBadge status={outlook.me.status} />}
          </h1>
          <p className="flex flex-wrap items-center gap-1.5 text-sm text-[var(--text-secondary)]">
            {p.players.sweaterNumber != null && <span>#{p.players.sweaterNumber} ·</span>}
            {p.players.position} ·
            {p.teams ? <Link href={`/teams/${p.teams.abbrev}`} className="inline-flex items-center gap-1 hover:underline"><TeamLogo src={p.teams.logoUrl} size={18} />{p.teams.name}</Link> : "No team"}
            · {seasonLabel(season)}
            {p.players.birthDate ? ` · born ${p.players.birthDate}` : ""}
            {p.teams && <span className="ml-1"><DailyFaceoffLink teamName={p.teams.name} compact /></span>}
          </p>
          <p className="num mt-1 text-sm">{totals.gp} GP · {totals.g} G · {totals.a} A · {totals.p} P · {totals.s} SOG · {totals.gp ? toi(totals.toi / totals.gp) : "–"} TOI/GP</p>
        </div>
      </div>

      {!isGoalie && (
        <section className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-[var(--grid)] p-4" title={UNIT_HELP}>
            <p className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Current units</p>
            <div className="mt-2 flex gap-1.5">{units.length ? units.map((u) => <UnitBadge key={u.label} label={u.label} />) : <span className="text-sm text-[var(--text-secondary)]">Not on a PP or PK unit</span>}</div>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">From the team&rsquo;s last {units[0]?.games ?? 5} games{p.teams ? <> · <DailyFaceoffLink teamName={p.teams.name} compact /></> : null}</p>
          </div>
          <div className="rounded-lg border border-[var(--grid)] p-4">
            <p className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Power play TOI / game</p>
            <p className="num mt-1 text-2xl font-semibold">{totals.gp && ppSplit ? toi(ppSplit.toiSeconds / totals.gp) : "0:00"}</p>
            <p className="num text-xs text-[var(--text-secondary)]">Last {units[0]?.games ?? 5}: {toi(units.find((u) => u.label.startsWith("PP"))?.secondsPerGame ?? 0)} · season PP GF {ppSplit?.gf ?? 0}</p>
          </div>
          <div className="rounded-lg border border-[var(--grid)] p-4">
            <p className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Penalty kill TOI / game</p>
            <p className="num mt-1 text-2xl font-semibold">{totals.gp && shSplit ? toi(shSplit.toiSeconds / totals.gp) : "0:00"}</p>
            <p className="num text-xs text-[var(--text-secondary)]">Last {units[0]?.games ?? 5}: {toi(units.find((u) => u.label.startsWith("PK"))?.secondsPerGame ?? 0)} · season PK GA {shSplit?.ga ?? 0}</p>
          </div>
        </section>
      )}

      {outlook && (
        <section className="rounded-lg border border-[var(--grid)] p-4">
          <p className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Next game</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <StarterBadge status={outlook.me.status} />
            {outlook.nextGame ? <span className="text-sm">{outlook.nextGame.date} {outlook.nextGame.home ? "vs" : "@"} {outlook.nextGame.opponent}</span> : <span className="text-sm text-[var(--text-secondary)]">No upcoming game scheduled</span>}
          </div>
          <p className="num mt-2 text-sm text-[var(--text-secondary)]">
            {outlook.me.starts} starts this season · {outlook.me.startsLast5} of the team&rsquo;s last 5 · {outlook.me.startedLastGame ? "started last game" : `last start ${outlook.me.lastStart ?? "–"}`}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">{outlook.confirmed ? "Confirmed by the NHL (game under way)." : "Projected from recent starts; the NHL confirms the starter once the game begins."}</p>
        </section>
      )}

      <section>
        <h2 className="mb-2 font-semibold">Points per game, rolling 10 games</h2>
        <RollingChart points={rolling} yLabel="Points/GP (last 10)" />
      </section>

      <section>
        <h2 className="mb-2 font-semibold">By game situation</h2>
        <table className="num w-full max-w-2xl text-sm">
          <thead><tr className="border-b border-[var(--grid)] text-left text-[var(--text-secondary)]"><th className="py-2">Situation</th><th className="text-right">TOI</th><th className="text-right">TOI/GP</th><th className="text-right">On-ice CF%</th><th className="text-right">GF</th><th className="text-right">GA</th><th className="text-right">GF/60</th></tr></thead>
          <tbody>
            {splits.sort((a, b) => b.toiSeconds - a.toiSeconds).map((s) => (
              <tr key={s.strength} className="border-b border-[var(--grid)]/60">
                <td className="py-1.5">{STRENGTH_LABEL[s.strength] ?? s.strength}</td>
                <td className="text-right">{toi(s.toiSeconds)}</td>
                <td className="text-right">{totals.gp ? toi(s.toiSeconds / totals.gp) : "–"}</td>
                <td className="text-right">{fmtPct(pct(s.cf, s.ca))}</td>
                <td className="text-right">{s.gf}</td>
                <td className="text-right">{s.ga}</td>
                <td className="text-right">{per60(s.gf, s.toiSeconds)?.toFixed(2) ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {p.players.position !== "G" && (
        <section>
          <h2 className="mb-2 font-semibold">Shot map</h2>
          <ShotMap shots={shots} />
        </section>
      )}

      <section>
        <h2 className="mb-2 font-semibold">Game log</h2>
        <table className="num w-full text-sm">
          <thead><tr className="border-b border-[var(--grid)] text-left text-[var(--text-secondary)]"><th className="py-2">Date</th><th className="text-right">G</th><th className="text-right">A</th><th className="text-right">P</th><th className="text-right">+/-</th><th className="text-right">SOG</th><th className="text-right">HIT</th><th className="text-right">BLK</th><th className="text-right">PIM</th><th className="text-right">TOI</th></tr></thead>
          <tbody>
            {log.map((g) => (
              <tr key={g.gameId} className="border-b border-[var(--grid)]/60">
                <td className="py-1.5">{String(g.date)}</td>
                <td className="text-right">{g.goals}</td><td className="text-right">{g.assists}</td><td className="text-right">{g.points}</td>
                <td className="text-right">{g.plusMinus}</td><td className="text-right">{g.sog}</td><td className="text-right">{g.hits}</td>
                <td className="text-right">{g.blocks}</td><td className="text-right">{g.pim}</td><td className="text-right">{toi(g.toiSeconds)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

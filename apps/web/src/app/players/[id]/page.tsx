import { allPlayerUnits, eq, goalieOutlook, players, playerGameLog, playerShots, playerStrengthSplits, teams } from "@nhl/db";
import Link from "next/link";

import { notFound } from "next/navigation";
import { RollingChart } from "@/components/RollingChart";
import { SetupNotice } from "@/components/SetupNotice";
import { ShotMap, type Shot } from "@/components/ShotMap";
import { StarterBadge, TeamLogo, UNIT_HELP, UnitBadge } from "@/components/Badges";
import { DailyFaceoffLink } from "@/components/DailyFaceoffLink";
import { getDb, seasonLabel, seasonParam, todayEastern } from "@/lib/db";
import { teamColor } from "@/lib/teamColors";
import { fmtPct, pct, per60, toi } from "@/lib/format";

export const dynamic = "force-dynamic";

const POSITION_NAME: Record<string, string> = { C: "Centre", L: "Left wing", R: "Right wing", D: "Defence", G: "Goalie" };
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
      <div className="relative overflow-hidden rounded-2xl border border-[var(--grid)] bg-[var(--surface-1)] p-5 sm:p-6">
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5" style={{ background: teamColor(p.teams?.abbrev) }} />
        <div className="flex flex-wrap items-center gap-5">
          {p.players.headshotUrl && <img src={p.players.headshotUrl} alt="" className="h-24 w-24 rounded-full bg-[var(--surface-2)] ring-2 ring-[var(--grid)]" />}
          <div className="mr-auto min-w-0">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--text-secondary)]">
              {p.teams ? <Link href={`/teams/${p.teams.abbrev}`} className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)] hover:underline"><TeamLogo src={p.teams.logoUrl} size={20} />{p.teams.name}</Link> : <span>No team</span>}
              <span>{POSITION_NAME[p.players.position] ?? p.players.position}</span>
              {p.players.birthDate && <span>Born {p.players.birthDate}</span>}
              {p.teams && <DailyFaceoffLink teamName={p.teams.name} compact />}
            </p>
            <h1 className="page-title mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
              <span>{p.players.firstName} {p.players.lastName}</span>
              <span className="flex gap-1.5 text-base">
                {units.map((u) => <UnitBadge key={u.label} label={u.label} />)}
                {outlook && <StarterBadge status={outlook.me.status} />}
              </span>
            </h1>
          </div>
          {p.players.sweaterNumber != null && (
            <span aria-label={`Number ${p.players.sweaterNumber}`} className="font-display text-7xl font-extrabold leading-none tracking-tight sm:text-8xl" style={{ color: teamColor(p.teams?.abbrev), WebkitTextStroke: "1px rgba(0,0,0,0.08)" }}>
              {p.players.sweaterNumber}
            </span>
          )}
        </div>
        <dl className="mt-5 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-[var(--grid)] bg-[var(--grid)] sm:grid-cols-6">
          {[
            ["Games", totals.gp],
            ["Goals", totals.g],
            ["Assists", totals.a],
            ["Points", totals.p],
            ["Shots", totals.s],
            ["TOI / game", totals.gp ? toi(totals.toi / totals.gp) : "–"],
          ].map(([k, v]) => (
            <div key={k as string} className="bg-[var(--surface-1)] px-4 py-3">
              <dt className="stat-label">{k}</dt>
              <dd className="big-stat mt-1">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      {!isGoalie && (
        <section className="grid gap-3 sm:grid-cols-3">
          <div className="panel" title={UNIT_HELP}>
            <p className="stat-label">Current units</p>
            <div className="mt-2 flex gap-1.5">{units.length ? units.map((u) => <UnitBadge key={u.label} label={u.label} />) : <span className="text-sm text-[var(--text-secondary)]">Not on a PP or PK unit</span>}</div>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">From the team&rsquo;s last {units[0]?.games ?? 5} games. {p.teams ? <DailyFaceoffLink teamName={p.teams.name} compact /> : null}</p>
          </div>
          <div className="panel panel-blue">
            <p className="stat-label">Power-play time per game</p>
            <p className="big-stat mt-1">{totals.gp && ppSplit ? toi(ppSplit.toiSeconds / totals.gp) : "0:00"}</p>
            <p className="num text-xs text-[var(--text-secondary)]">{toi(units.find((u) => u.label.startsWith("PP"))?.secondsPerGame ?? 0)} over the last {units[0]?.games ?? 5} games, {ppSplit?.gf ?? 0} PP goals for on ice</p>
          </div>
          <div className="panel panel-red">
            <p className="stat-label">Penalty-kill time per game</p>
            <p className="big-stat mt-1">{totals.gp && shSplit ? toi(shSplit.toiSeconds / totals.gp) : "0:00"}</p>
            <p className="num text-xs text-[var(--text-secondary)]">{toi(units.find((u) => u.label.startsWith("PK"))?.secondsPerGame ?? 0)} over the last {units[0]?.games ?? 5} games, {shSplit?.ga ?? 0} PK goals against on ice</p>
          </div>
        </section>
      )}

      {outlook && (
        <section className="panel panel-red">
          <p className="stat-label">Next game</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <StarterBadge status={outlook.me.status} />
            {outlook.nextGame ? <span className="text-sm">{outlook.nextGame.date} {outlook.nextGame.home ? "vs" : "at"} {outlook.nextGame.opponent}</span> : <span className="text-sm text-[var(--text-secondary)]">No upcoming game scheduled</span>}
          </div>
          <p className="num mt-2 text-sm text-[var(--text-secondary)]">
            {outlook.me.starts} starts this season, {outlook.me.startsLast5} of the team&rsquo;s last 5. {outlook.me.startedLastGame ? "Started the last game." : `Last start ${outlook.me.lastStart ?? "–"}.`}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">{outlook.confirmed ? "Confirmed by the NHL (game under way)." : "Projected from recent starts; the NHL confirms the starter once the game begins."}</p>
        </section>
      )}

      <section>
        <h2 className="section-title mb-3">Points per game, rolling 10 games</h2>
        <div className="panel"><RollingChart points={rolling} yLabel="Points/GP (last 10)" /></div>
      </section>

      <section>
        <h2 className="section-title mb-3">By game situation</h2>
        <div className="table-wrap max-w-3xl"><table className="stat-table">
          <thead><tr><th>Situation</th><th className="r">TOI</th><th className="r">TOI/GP</th><th className="r">On-ice CF%</th><th className="r">GF</th><th className="r">GA</th><th className="r">GF/60</th></tr></thead>
          <tbody>
            {splits.sort((a, b) => b.toiSeconds - a.toiSeconds).map((s) => (
              <tr key={s.strength}>
                <td className="whitespace-nowrap">{STRENGTH_LABEL[s.strength] ?? s.strength}</td>
                <td className="r">{toi(s.toiSeconds)}</td>
                <td className="r">{totals.gp ? toi(s.toiSeconds / totals.gp) : "–"}</td>
                <td className="r">{fmtPct(pct(s.cf, s.ca))}</td>
                <td className="r">{s.gf}</td>
                <td className="r">{s.ga}</td>
                <td className="r">{per60(s.gf, s.toiSeconds)?.toFixed(2) ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>

      {p.players.position !== "G" && (
        <section>
          <h2 className="section-title mb-3">Shot map</h2>
          <div className="panel"><ShotMap shots={shots} /></div>
        </section>
      )}

      <section>
        <h2 className="section-title mb-3">Game log</h2>
        <div className="table-wrap"><table className="stat-table">
          <thead><tr><th>Date</th><th className="r">G</th><th className="r">A</th><th className="r">P</th><th className="r">+/-</th><th className="r">SOG</th><th className="r">HIT</th><th className="r">BLK</th><th className="r">PIM</th><th className="r">TOI</th></tr></thead>
          <tbody>
            {log.map((g) => (
              <tr key={g.gameId}>
                <td className="whitespace-nowrap">{String(g.date)}</td>
                <td className="r">{g.goals}</td><td className="r">{g.assists}</td><td className="r">{g.points}</td>
                <td className="r">{g.plusMinus}</td><td className="r">{g.sog}</td><td className="r">{g.hits}</td>
                <td className="r">{g.blocks}</td><td className="r">{g.pim}</td><td className="r">{toi(g.toiSeconds)}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>
    </div>
  );
}

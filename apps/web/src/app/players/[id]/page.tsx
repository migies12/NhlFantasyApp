import { allPlayerUnits, eq, goalieOutlook, playerCareer, playerInjury, players, playerGameLog, playerShots, playerStrengthSplits, teams } from "@nhl/db";
import { eligibilityOf, positionLabel } from "@nhl/league";
import Link from "next/link";

import { notFound } from "next/navigation";
import { RollingChart } from "@/components/RollingChart";
import { SetupNotice } from "@/components/SetupNotice";
import { ShotMap, type Shot } from "@/components/ShotMap";
import { StarterBadge, TeamLogo, UNIT_HELP, UnitBadge } from "@/components/Badges";
import { DailyFaceoffLink } from "@/components/DailyFaceoffLink";
import { getDb, seasonLabel, seasonParam, todayEastern } from "@/lib/db";
import { PlayerCard } from "@/components/PlayerCard";
import { InjuryTag } from "@/components/Injury";
import { NewsButton } from "@/components/PlayerNews";
import { InjuryNotice } from "@/components/InjuryNotice";
import { jerseyAccent } from "@/lib/jerseys";
import { fmtPct, pct, per60, toi } from "@/lib/format";
import { StatLinesTable, type StatLineRow } from "@/components/PlayerTables";

export const dynamic = "force-dynamic";

const POSITION_NAME: Record<string, string> = { C: "Centre", L: "Left wing", R: "Right wing", D: "Defence", G: "Goalie" };
const TABS = [
  { key: "overview", label: "Overview" },
  { key: "stats", label: "Stats" },
  { key: "log", label: "Game log" },
  { key: "shots", label: "Shot map", skatersOnly: true },
] as const;
type Tab = (typeof TABS)[number]["key"];

const STRENGTH_LABEL: Record<string, string> = { "5v5": "5 on 5", PP: "Power play", SH: "Short-handed", "4v4": "4 on 4", "3v3": "3 on 3 (OT)", "EN-for": "Opponent net empty", "EN-against": "Own net empty", other: "Other" };

const ZERO = {
  gp: 0, goals: 0, assists: 0, points: 0, plusMinus: 0, pim: 0, ppg: 0, ppa: 0, shg: 0, sha: 0, gwg: 0, sog: 0, hits: 0, blocks: 0,
  takeaways: 0, giveaways: 0, fow: 0, fol: 0, toiSeconds: 0, gs: 0, wins: 0, losses: 0, otl: 0, shotsAgainst: 0, saves: 0, goalsAgainst: 0, shutouts: 0,
};

export default async function PlayerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const id = Number((await params).id);
  const sp = await searchParams;
  const season = seasonParam(sp.season);
  const playoffs = sp.type === "playoffs";
  const db = getDb();
  if (!db) return <SetupNotice />;

  const [p] = await db.select().from(players).leftJoin(teams, eq(teams.id, players.currentTeamId)).where(eq(players.id, id));
  const fantasyPos = p ? await eligibilityOf(db, id, p.players.position) : "";
  if (!p) notFound();
  const isGoalie = p.players.position === "G";
  const tab: Tab = TABS.some((t) => t.key === sp.tab && !(isGoalie && "skatersOnly" in t)) ? (sp.tab as Tab) : "overview";
  const [fullLog, splits, shotRes, unitMap, outlook, career, teamRows, injury] = await Promise.all([
    playerGameLog(db, id, season),
    playerStrengthSplits(db, id, season),
    playerShots(db, id, season),
    allPlayerUnits(db),
    isGoalie ? goalieOutlook(db, id, season, todayEastern()) : Promise.resolve(null),
    playerCareer(db, id),
    db.select({ id: teams.id, abbrev: teams.abbrev }).from(teams),
    playerInjury(db, id),
  ]);
  const abbrev = new Map(teamRows.map((t) => [t.id, t.abbrev]));
  // Backup goalies are listed in games they never played; only count games with ice time.
  const log = isGoalie ? fullLog.filter((g) => g.toiSeconds > 0) : fullLog;
  const units = unitMap.get(id) ?? [];
  const ppSplit = splits.find((s) => s.strength === "PP");
  const shSplit = splits.find((s) => s.strength === "SH");
  const shots = (Array.isArray(shotRes) ? shotRes : (shotRes as { rows: unknown[] }).rows) as Shot[];

  const chrono = [...log].reverse();
  const rolling = isGoalie
    ? chrono.filter((g) => (g.shotsAgainst ?? 0) > 0).map((g, i, arr) => {
        const win = arr.slice(Math.max(0, i - 9), i + 1);
        const sa = win.reduce((s, x) => s + (x.shotsAgainst ?? 0), 0);
        return { date: String(g.date), value: sa ? win.reduce((s, x) => s + (x.saves ?? 0), 0) / sa : 0, label: `${g.saves ?? 0} saves on ${g.shotsAgainst ?? 0} shots that game` };
      })
    : chrono.map((g, i) => {
        const win = chrono.slice(Math.max(0, i - 9), i + 1);
        return { date: String(g.date), value: win.reduce((s, x) => s + x.points, 0) / win.length, label: `${g.goals}G ${g.assists}A that game` };
      });
  const totals = log.reduce((a, g) => ({ gp: a.gp + 1, g: a.g + g.goals, a: a.a + g.assists, p: a.p + g.points, s: a.s + g.sog, toi: a.toi + g.toiSeconds }), { gp: 0, g: 0, a: 0, p: 0, s: 0, toi: 0 });

  const tabHref = (t: Tab, type?: "playoffs") => {
    const q = new URLSearchParams();
    if (t !== "overview") q.set("tab", t);
    if (sp.season) q.set("season", String(sp.season));
    if (type) q.set("type", type);
    const qs = q.toString();
    return `/players/${id}${qs ? `?${qs}` : ""}`;
  };

  const gameRows: StatLineRow[] = log.map((g) => {
    const home = g.teamId === g.homeTeamId;
    const opp = abbrev.get(home ? g.awayTeamId : g.homeTeamId) ?? "?";
    const us = home ? g.homeScore : g.awayScore;
    const them = home ? g.awayScore : g.homeScore;
    return {
      ...g,
      key: String(g.gameId),
      label: String(g.date),
      sub: `${home ? "vs" : "at"} ${opp}`,
      result: us == null || them == null ? null : `${us > them ? "W" : "L"} ${us}-${them}`,
      gp: 1,
      wins: g.decision === "W" ? 1 : 0,
      losses: g.decision === "L" ? 1 : 0,
      otl: g.decision === "O" ? 1 : 0,
      shutouts: g.decision === "W" && (g.goalsAgainst ?? 0) === 0 && (g.shotsAgainst ?? 0) > 0 ? 1 : 0,
    };
  });

  // Career: NHL season totals, with this season's regular season replaced by our own (fresher) game data.
  const sum = (rows: StatLineRow[], base: Omit<StatLineRow, keyof typeof ZERO>): StatLineRow =>
    rows.reduce<StatLineRow>((a, r) => {
      const out = { ...a };
      for (const k of Object.keys(ZERO) as (keyof typeof ZERO)[]) out[k] = (a[k] ?? 0) + (r[k] ?? 0);
      return out;
    }, { ...base, ...ZERO });
  const type = playoffs ? 3 : 2;
  const currentSeason = seasonParam(undefined);
  const careerRows: StatLineRow[] = career
    .filter((c) => c.gameType === type && !(type === 2 && c.season === currentSeason && log.length && season === currentSeason))
    .map((c) => ({ ...c, key: `${c.season}-${c.gameType}`, label: seasonLabel(c.season), sub: c.teams ?? "", gs: c.gamesStarted }));
  if (type === 2 && season === currentSeason && log.length) {
    careerRows.push({ ...sum(gameRows, { key: "ours", label: seasonLabel(season), sub: p.teams?.abbrev ?? "", ours: true }), gs: log.filter((g) => g.started).length });
  }
  careerRows.sort((a, b) => a.label.localeCompare(b.label));
  if (careerRows.length > 1) careerRows.push(sum(careerRows, { key: "total", label: "Career", sub: `${careerRows.length} seasons`, total: true }));

  const goalieTotals = gameRows.reduce((a, g) => ({ w: a.w + (g.wins ?? 0), sa: a.sa + (g.shotsAgainst ?? 0), sv: a.sv + (g.saves ?? 0), ga: a.ga + (g.goalsAgainst ?? 0), so: a.so + (g.shutouts ?? 0) }), { w: 0, sa: 0, sv: 0, ga: 0, so: 0 });
  const games = `${totals.gp} game${totals.gp === 1 ? "" : "s"}`;
  // The card back's four big stats, for the season shown.
  const figs: [string, string | number, string?][] = isGoalie
    ? [
        [goalieTotals.sa ? (goalieTotals.sv / goalieTotals.sa).toFixed(3).replace(/^0/, "") : "–", "", "Save percentage"],
        [totals.toi ? ((goalieTotals.ga * 3600) / totals.toi).toFixed(2) : "–", "", "Goals against average"],
        [String(goalieTotals.w), `Wins in ${games}`],
        [String(goalieTotals.so), "Shutouts"],
      ]
    : [
        [String(totals.p), `Points in ${games}`],
        [String(totals.g), "Goals"],
        [String(totals.s), "Shots on goal"],
        [totals.gp ? toi(totals.toi / totals.gp) : "–", "Time on ice per game"],
      ];
  const age = p.players.birthDate ? Math.floor((Date.now() - Date.parse(`${p.players.birthDate}T12:00:00Z`)) / (365.25 * 864e5)) : null;
  const posName = POSITION_NAME[p.players.position] ?? p.players.position;
  const hand = p.players.shootsCatches === "L" ? "left" : p.players.shootsCatches === "R" ? "right" : null;
  const fullName = `${p.players.firstName} ${p.players.lastName}`;

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-10">
      <div className="mx-auto w-full max-w-[220px] sm:max-w-[280px] lg:sticky lg:top-24 lg:max-w-none">
        <PlayerCard
          name={fullName}
          surname={p.players.lastName}
          number={p.players.sweaterNumber}
          team={p.teams?.abbrev}
          flag={positionLabel(fantasyPos || p.players.position)}
          line={[p.teams?.name ?? "No team", hand ? `${isGoalie ? "catches" : "shoots"} ${hand}` : null].filter(Boolean).join(", ")}
        />
      </div>
      <div className="min-w-0 space-y-7">
      <div>
        <div className="flex items-center gap-4 sm:gap-5">
          {p.players.headshotUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.players.headshotUrl} alt="" width={96} height={96} className="h-[72px] w-[72px] shrink-0 rounded-full bg-[var(--boards)] object-cover object-top sm:h-24 sm:w-24" />
          )}
          <h1 className="page-title mr-auto flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            <span>{fullName}</span>
            <span className="flex gap-1.5 text-base">
              <InjuryTag playerId={id} long className="!ml-0 !align-baseline" />
              <NewsButton playerId={id} name={fullName} className="!m-0 self-center" />
              {units.map((u) => <UnitBadge key={u.label} label={u.label} />)}
              {outlook && <StarterBadge status={outlook.me.status} />}
            </span>
          </h1>
          {p.players.sweaterNumber != null && (
            <span aria-label={`Number ${p.players.sweaterNumber}`} className="big-number max-sm:hidden" style={{ "--num": jerseyAccent(p.teams?.abbrev) } as React.CSSProperties}>
              {p.players.sweaterNumber}
            </span>
          )}
        </div>
        <p className="mb-5 mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[var(--ink-2)]">
          <span>{[posName, age != null ? String(age) : null].filter(Boolean).join(", ")}{p.players.sweaterNumber != null ? `, #${p.players.sweaterNumber}` : ""}</span>
          {p.teams ? <Link href={`/teams/${p.teams.abbrev}`} className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)] hover:underline"><TeamLogo src={p.teams.logoUrl} size={20} />{p.teams.name}</Link> : <span>No team</span>}
          {fantasyPos.includes("/") && <span className="badge badge-soft" title="Fantasy eligibility, from how he's been used this season and last (faceoffs taken per game)">Fantasy {positionLabel(fantasyPos)}</span>}
          {p.teams && <DailyFaceoffLink teamName={p.teams.name} compact />}
        </p>
        {injury && <InjuryNotice report={injury} today={todayEastern()} />}
        <div className="figs" aria-label={`${seasonLabel(season)} season`}>
          {figs.map(([v, label, title]) => (
            <div key={title ?? label}>
              <b>{v}</b>
              <span title={title}>{label || title}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[13px] text-[var(--ink-3)]">{seasonLabel(season)} regular season{totals.gp ? "" : ": no games yet"}.</p>
      </div>

      <nav className="tabs" aria-label="Player sections">
        {TABS.filter((t) => !(isGoalie && "skatersOnly" in t)).map((t) => (
          <Link key={t.key} href={tabHref(t.key)} className="tab" aria-current={tab === t.key ? "page" : undefined} scroll={false}>{t.label}</Link>
        ))}
      </nav>

      {tab === "overview" && (
        <>
          {!isGoalie && (
            <section className="grid gap-3 sm:grid-cols-3">
              <div className="panel" title={UNIT_HELP}>
                <p className="stat-label">Current units</p>
                <div className="mt-2 flex gap-1.5">{units.length ? units.map((u) => <UnitBadge key={u.label} label={u.label} />) : <span className="text-sm text-[var(--ink-2)]">Not on a PP or PK unit</span>}</div>
                <p className="mt-2 text-xs text-[var(--ink-2)]">From the team&rsquo;s last {units[0]?.games ?? 5} games. {p.teams ? <DailyFaceoffLink teamName={p.teams.name} compact /> : null}</p>
              </div>
              <div className="panel panel-blue">
                <p className="stat-label">Power-play time per game</p>
                <p className="big-stat mt-1">{totals.gp && ppSplit ? toi(ppSplit.toiSeconds / totals.gp) : "0:00"}</p>
                <p className="num text-xs text-[var(--ink-2)]">{toi(units.find((u) => u.label.startsWith("PP"))?.secondsPerGame ?? 0)} over the last {units[0]?.games ?? 5} games, {ppSplit?.gf ?? 0} PP goals for on ice</p>
              </div>
              <div className="panel panel-red">
                <p className="stat-label">Penalty-kill time per game</p>
                <p className="big-stat mt-1">{totals.gp && shSplit ? toi(shSplit.toiSeconds / totals.gp) : "0:00"}</p>
                <p className="num text-xs text-[var(--ink-2)]">{toi(units.find((u) => u.label.startsWith("PK"))?.secondsPerGame ?? 0)} over the last {units[0]?.games ?? 5} games, {shSplit?.ga ?? 0} PK goals against on ice</p>
              </div>
            </section>
          )}
          {outlook && (
            <section className="panel panel-red">
              <p className="stat-label">Next game</p>
              <div className="mt-1 flex flex-wrap items-center gap-3">
                <StarterBadge status={outlook.me.status} />
                {outlook.nextGame ? <span className="text-sm">{outlook.nextGame.date} {outlook.nextGame.home ? "vs" : "at"} {outlook.nextGame.opponent}</span> : <span className="text-sm text-[var(--ink-2)]">No upcoming game scheduled</span>}
              </div>
              <p className="num mt-2 text-sm text-[var(--ink-2)]">
                {outlook.me.starts} starts this season, {outlook.me.startsLast5} of the team&rsquo;s last 5. {outlook.me.startedLastGame ? "Started the last game." : `Last start ${outlook.me.lastStart ?? "–"}.`}
              </p>
              <p className="mt-1 text-xs text-[var(--ink-2)]">{outlook.confirmed ? "Confirmed by the NHL (game under way)." : "Projected from recent starts; the NHL confirms the starter once the game begins."}</p>
            </section>
          )}
          <section>
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 className="section-title">Last 5 games</h2>
              <Link href={tabHref("log")} className="text-sm text-[var(--blue)] hover:underline" scroll={false}>Full game log →</Link>
            </div>
            {gameRows.length ? <StatLinesTable rows={gameRows.slice(0, 5)} goalie={isGoalie} kind="game" playerName={fullName} /> : <p className="panel text-sm text-[var(--ink-2)]">No games yet this season.</p>}
          </section>
          <section>
            <h2 className="section-title mb-3">{isGoalie ? "Save percentage, rolling 10 games" : "Points per game, rolling 10 games"}</h2>
            <div className="panel"><RollingChart points={rolling} yLabel={isGoalie ? "SV% (last 10)" : "Points/GP (last 10)"} /></div>
          </section>
        </>
      )}

      {tab === "stats" && (
        <>
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="section-title">NHL career</h2>
              <nav className="tabs" aria-label="Season type">
                <Link href={tabHref("stats")} className="tab" aria-current={!playoffs ? "page" : undefined} scroll={false}>Regular season</Link>
                <Link href={tabHref("stats", "playoffs")} className="tab" aria-current={playoffs ? "page" : undefined} scroll={false}>Playoffs</Link>
              </nav>
            </div>
            {careerRows.length ? <StatLinesTable rows={careerRows} goalie={isGoalie} kind="season" /> : <p className="panel text-sm text-[var(--ink-2)]">{playoffs ? "No NHL playoff games on record." : "No NHL seasons on record yet."}</p>}
            <p className="mt-2 text-xs text-[var(--ink-2)]">Past seasons are the NHL&rsquo;s official season totals. The current regular season is counted from every game we&rsquo;ve processed, so it stays up to date. Fantasy points use your scoring rules.</p>
          </section>
          <section>
            <h2 className="section-title mb-3">By game situation, {seasonLabel(season)}</h2>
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
        </>
      )}

      {tab === "log" && (
        <section>
          <h2 className="section-title mb-3">Game log, {seasonLabel(season)}</h2>
          {gameRows.length ? <StatLinesTable rows={gameRows} goalie={isGoalie} kind="game" playerName={fullName} /> : <p className="panel text-sm text-[var(--ink-2)]">No games in {seasonLabel(season)}.</p>}
        </section>
      )}

      {tab === "shots" && !isGoalie && (
        <section>
          <h2 className="section-title mb-3">Shot map, {seasonLabel(season)}</h2>
          <div className="panel"><ShotMap shots={shots} /></div>
        </section>
      )}
      </div>
    </div>
  );
}

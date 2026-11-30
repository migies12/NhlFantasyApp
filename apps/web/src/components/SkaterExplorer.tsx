"use client";
import type { UnitLabel } from "@nhl/db";
import { skaterStatLine } from "@nhl/league/rules";
import { fantasyPoints, type ScoringRules } from "@nhl/stats";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { fmt, fmtPct, pct, per60, toi } from "@/lib/format";
import { useScoringRules } from "@/lib/scoring";
import { useRouter } from "next/navigation";
import { PlayerHeadshot, POSITION_OPTIONS, PositionBadge, TeamLogo, UNIT_HELP, UnitBadges } from "./Badges";
import { InjuryTag } from "@/components/Injury";
import { NewsButton } from "@/components/PlayerNews";

export interface SkaterRow {
  playerId: number;
  name: string;
  position: string;
  team: string | null;
  gp: number;
  goals: number;
  assists: number;
  points: number;
  plusMinus: number;
  pim: number;
  ppg: number;
  ppa: number;
  shg: number;
  sha: number;
  gwg: number;
  fow: number;
  fol: number;
  sog: number;
  hits: number;
  blocks: number;
  takeaways: number;
  giveaways: number;
  toiSeconds: number;
  cf5v5: number;
  ca5v5: number;
  gf5v5: number;
  ga5v5: number;
  sf5v5: number;
  sa5v5: number;
  toi5v5: number;
  /** current special-teams units */
  units: UnitLabel[];
  ppToi: number;
  shToi: number;
  teamLogo: string | null;
  headshotUrl?: string | null;
  /** False for past-season players we have no page for. */
  known?: boolean;
  /** Past season from NHL totals: no units, special-teams TOI or 5v5 numbers. */
  limited?: boolean;
}

/** Totals, per game or per 60 minutes. */
export type StatMode = "total" | "game" | "p60";
export type PlayingMap = Record<string, { opponent: string; home: boolean; start: string | null; state: string }>;

type Col = {
  key: string;
  label: string;
  title: string;
  value: (r: SkaterRow, mode: StatMode) => number | null;
  digits?: number;
  render?: (v: number | null, r: SkaterRow) => string;
  /** counting stats get converted in per-60 mode */
  counting?: boolean;
  group: "Basic" | "Peripherals" | "Special teams" | "5v5 on-ice" | "Fantasy";
};

const count = (k: keyof SkaterRow, label: string, title: string, group: Col["group"]): Col => ({
  key: k,
  label,
  title,
  group,
  counting: true,
  value: (r, mode) => rate(r[k] as number, r, mode),
});

/** A counting stat as a total, per game or per 60 minutes. */
const rate = (v: number, r: SkaterRow, mode: StatMode) => (mode === "p60" ? per60(v, r.toiSeconds) : mode === "game" ? (r.gp ? v / r.gp : null) : v);
/** Hide numbers a past season doesn't have. */
const full = (r: SkaterRow, v: number | null) => (r.limited ? null : v);

const COLUMNS: Col[] = [
  { key: "gp", label: "GP", title: "Games played", group: "Basic", value: (r) => r.gp, digits: 0 },
  count("goals", "G", "Goals", "Basic"),
  count("assists", "A", "Assists", "Basic"),
  count("points", "P", "Points", "Basic"),
  { key: "plusMinus", label: "+/-", title: "Plus/minus", group: "Basic", value: (r) => r.plusMinus, digits: 0 },
  count("ppg", "PPG", "Power-play goals", "Basic"),
  { key: "ppp", label: "PPP", title: "Power-play points (goals + assists)", group: "Special teams", counting: true, value: (r, mode) => rate(r.ppg + r.ppa, r, mode) },
  count("ppa", "PPA", "Power-play assists", "Special teams"),
  { key: "shp", label: "SHP", title: "Short-handed points (goals + assists)", group: "Special teams", counting: true, value: (r, mode) => rate(r.shg + r.sha, r, mode) },
  count("gwg", "GWG", "Game-winning goals", "Basic"),
  { key: "toiPerGp", label: "TOI/GP", title: "Average time on ice", group: "Basic", value: (r) => (r.gp ? r.toiSeconds / r.gp : null), render: (v) => (v == null ? "–" : toi(v)) },
  { key: "ppToi", label: "PP TOI/GP", title: "Average power-play time on ice this season", group: "Special teams", value: (r) => full(r, r.gp ? r.ppToi / r.gp : null), render: (v) => (v == null ? "–" : toi(v)) },
  { key: "shToi", label: "PK TOI/GP", title: "Average short-handed time on ice this season", group: "Special teams", value: (r) => full(r, r.gp ? r.shToi / r.gp : null), render: (v) => (v == null ? "–" : toi(v)) },
  count("sog", "SOG", "Shots on goal", "Peripherals"),
  { key: "shPct", label: "Sh%", title: "Shooting percentage", group: "Peripherals", value: (r) => (r.sog ? (100 * r.goals) / r.sog : null), digits: 1 },
  count("hits", "HIT", "Hits", "Peripherals"),
  count("blocks", "BLK", "Blocked shots", "Peripherals"),
  count("pim", "PIM", "Penalty minutes", "Peripherals"),
  count("fow", "FOW", "Faceoffs won", "Peripherals"),
  { key: "foPct", label: "FO%", title: "Faceoff win percentage", group: "Peripherals", value: (r) => (r.fow + r.fol ? (100 * r.fow) / (r.fow + r.fol) : null), digits: 1 },
  count("takeaways", "TK", "Takeaways", "Peripherals"),
  count("giveaways", "GV", "Giveaways", "Peripherals"),
  { key: "cfPct", label: "CF%", title: "5v5 Corsi for %: share of all shot attempts while on ice", group: "5v5 on-ice", value: (r) => full(r, pct(r.cf5v5, r.ca5v5)), render: (v) => fmtPct(v) },
  { key: "gfPct", label: "GF%", title: "5v5 goals for % while on ice", group: "5v5 on-ice", value: (r) => full(r, pct(r.gf5v5, r.ga5v5)), render: (v) => fmtPct(v) },
  { key: "pdo", label: "PDO", title: "5v5 on-ice shooting % + save %. Far above 100 usually means luck", group: "5v5 on-ice", value: (r) => full(r, r.sf5v5 && r.sa5v5 ? 100 * (r.gf5v5 / r.sf5v5 + 1 - r.ga5v5 / r.sa5v5) : null), digits: 1 },
  { key: "toi5v5", label: "5v5 TOI/GP", title: "Average 5v5 time on ice", group: "5v5 on-ice", value: (r) => full(r, r.gp ? r.toi5v5 / r.gp : null), render: (v) => (v == null ? "–" : toi(v)) },
  { key: "p60_5v5", label: "CF/60", title: "5v5 on-ice shot attempts for per 60 minutes", group: "5v5 on-ice", value: (r) => full(r, per60(r.cf5v5, r.toi5v5)), digits: 1 },
];

const DEFAULT_VISIBLE = ["gp", "goals", "assists", "points", "ppp", "toiPerGp", "ppToi", "sog", "hits", "blocks", "cfPct", "pdo", "fpts"];
const VIEW_KEY = "rinklab.skaterView.v3";
const GROUPS = ["Basic", "Peripherals", "Special teams", "5v5 on-ice", "Fantasy"] as const;
const UNIT_FILTERS = ["PP1", "PP2", "PK1", "PK2"] as const;
const MODES: { value: StatMode; label: string; title: string }[] = [
  { value: "total", label: "Totals", title: "Totals for the period" },
  { value: "game", label: "Per game", title: "Averages per game played" },
  { value: "p60", label: "Per 60", title: "Per 60 minutes of ice time" },
];

/** "vs BOS 7:00 PM" in the viewer's time zone; LIVE or Final once it starts. */
export function GameCell({ g }: { g: PlayingMap[string] }) {
  const live = g.state === "LIVE" || g.state === "CRIT";
  const done = g.state === "FINAL" || g.state === "OFF";
  const time = g.start ? new Date(g.start).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
  return (
    <span className="num">
      {g.home ? "vs" : "at"} {g.opponent}{" "}
      {live ? <span className="live-pill !text-[inherit]"><span className="live-dot" />Live</span> : <span className="text-[var(--ink-2)]" suppressHydrationWarning>{done ? "Final" : time}</span>}
    </span>
  );
}
const ctl = "ctl";

/** goaliesHref: when set, the position filter offers "Goalies", which opens the goalie table. */
/**
 * playing: when set, only players whose team plays that day are listed, with the game shown.
 * onlyIds: limit the table to these players (a fantasy roster) and drop the team filter.
 */
export function SkaterExplorer({ rows, goaliesHref, initialPos = "all", playing, filters, onlyIds, compact = false, scoring, include, status }: {
  rows: SkaterRow[];
  goaliesHref?: string;
  initialPos?: string;
  playing?: PlayingMap | null;
  /** Extra controls (stat window, plays on) shown first in the filter row. */
  filters?: React.ReactNode;
  onlyIds?: number[];
  compact?: boolean;
  /** League scoring; defaults to the visitor's own rules from the Fantasy scoring page. */
  scoring?: ScoringRules;
  /** League view: only show these players (availability filter). */
  include?: (playerId: number) => boolean;
  /** League view: a trailing column (who has him, Add / Claim). */
  status?: { header: string; cell: (r: { playerId: number; name: string; position: string }) => React.ReactNode };
}) {
  const router = useRouter();
  const [myRules] = useScoringRules();
  const rules = scoring ?? myRules;
  const [q, setQ] = useState("");
  const [pos, setPos] = useState(initialPos);
  const [team, setTeam] = useState("all");
  const [minGp, setMinGp] = useState(0);
  const [mode, setMode] = useState<StatMode>("total");
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: "fpts", dir: -1 });
  const [visible, setVisible] = useState<string[]>(DEFAULT_VISIBLE);
  const [showCols, setShowCols] = useState(false);
  const [unit, setUnit] = useState("all");

  useEffect(() => {
    const saved = localStorage.getItem(VIEW_KEY);
    if (saved) setVisible(JSON.parse(saved));
  }, []);
  const toggleCol = (k: string) => {
    const next = visible.includes(k) ? visible.filter((v) => v !== k) : [...visible, k];
    setVisible(next);
    localStorage.setItem(VIEW_KEY, JSON.stringify(next));
  };

  const fptsCol: Col = {
    key: "fpts",
    label: "FPTS",
    title: scoring ? "Fantasy points with this league's scoring" : "Fantasy points with your scoring rules (edit on the Fantasy scoring page)",
    group: "Fantasy",
    counting: true,
    value: (r, m) => rate(fantasyPoints(skaterStatLine(r), rules), r, m),
    digits: 1,
  };
  const allCols = [...COLUMNS, fptsCol];
  const cols = allCols.filter((c) => visible.includes(c.key));
  const teams = useMemo(() => [...new Set(rows.flatMap((r) => r.team?.split(", ") ?? []))].sort(), [rows]);

  const shown = useMemo(() => {
    const sortCol = allCols.find((c) => c.key === sort.key);
    const needle = q.trim().toLowerCase();
    const only = onlyIds ? new Set(onlyIds) : null;
    return rows
      .filter((r) => !only || only.has(r.playerId))
      .filter((r) => !include || include(r.playerId))
      .filter((r) => !playing || (r.team != null && playing[r.team] != null))
      .filter((r) => (pos === "all" ? true : pos === "F" ? r.position !== "D" : r.position === pos))
      .filter((r) => team === "all" || (r.team?.split(", ").includes(team) ?? false))
      .filter((r) => unit === "all" || r.units.includes(unit as UnitLabel))
      .filter((r) => r.gp >= minGp)
      .filter((r) => !needle || r.name.toLowerCase().includes(needle))
      .map((r) => ({ r, sortValue: sortCol?.value(r, mode) ?? null }))
      .sort((a, b) => ((a.sortValue ?? -Infinity) - (b.sortValue ?? -Infinity)) * sort.dir)
      .map((x) => x.r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, q, pos, team, unit, minGp, sort, mode, rules, playing, onlyIds, include]);

  const onSort = (key: string) => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : -1 }));

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2.5 text-sm">
        {filters}
        {!compact && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search player" className={ctl} />}
        <select value={pos} onChange={(e) => (e.target.value === "G" && goaliesHref ? router.push(goaliesHref) : setPos(e.target.value))} className={ctl} aria-label="Position">
          {POSITION_OPTIONS.filter((o) => o.value !== "G" || goaliesHref).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {teams.length > 1 && !onlyIds && (
          <select value={team} onChange={(e) => setTeam(e.target.value)} className={ctl}>
            <option value="all">All teams</option>
            {teams.map((t) => <option key={t}>{t}</option>)}
          </select>
        )}
        <select value={unit} onChange={(e) => setUnit(e.target.value)} className={ctl} title={UNIT_HELP}>
          <option value="all">Any unit</option>
          {UNIT_FILTERS.map((u) => <option key={u}>{u}</option>)}
        </select>
        {!compact && (
          <label className="flex items-center gap-1.5 px-1 text-[var(--ink-2)]">Min GP
            <input type="number" min={0} value={minGp} onChange={(e) => setMinGp(Number(e.target.value))} className={`w-16 ${ctl}`} />
          </label>
        )}
        <div className="tabs" role="group" aria-label="Show stats as">
          {MODES.map((m) => (
            <button key={m.value} type="button" className="tab" aria-pressed={mode === m.value} title={m.title} onClick={() => setMode(m.value)}>{m.label}</button>
          ))}
        </div>
        <button onClick={() => setShowCols((s) => !s)} aria-expanded={showCols} className={ctl}>Columns</button>
        <span className="ml-auto text-[var(--ink-2)]">{shown.length} players</span>
      </div>
      {showCols && (
        <div className="panel mb-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-5">
          {GROUPS.map((g) => (
            <div key={g}>
              <p className="mb-1 font-semibold">{g}</p>
              {allCols.filter((c) => c.group === g).map((c) => (
                <label key={c.key} className="flex items-center gap-1" title={c.title}>
                  <input type="checkbox" className="accent-[var(--blue)]" checked={visible.includes(c.key)} onChange={() => toggleCol(c.key)} /> {c.label}
                </label>
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="table-wrap max-h-[75vh]">
        <table className="stat-table">
          <thead>
            <tr>
              <th className="sticky-col">Player</th>
              <th>Pos</th>
              <th>Team</th>
              {playing && <th>Game</th>}
              <th title={UNIT_HELP}>Units</th>
              {cols.map((c) => (
                <th key={c.key} title={c.title} aria-sort={sort.key === c.key ? (sort.dir === -1 ? "descending" : "ascending") : undefined}
                  className={`r cursor-pointer select-none hover:text-[var(--ink)] ${sort.key === c.key ? "sorted" : ""}`} onClick={() => onSort(c.key)}>
                  {c.label}{sort.key === c.key ? (sort.dir === -1 ? " ↓" : " ↑") : ""}
                </th>
              ))}
              {status && <th className="sticky-end">{status.header}</th>}
            </tr>
          </thead>
          <tbody>
            {shown.slice(0, 500).map((r) => (
              <tr key={r.playerId}>
                <td className="sticky-col whitespace-nowrap">
                  {r.known === false ? (
                    <span className="flex items-center gap-3" title="No player page: not on an NHL roster since we started tracking">
                      <PlayerHeadshot src={r.headshotUrl} name={r.name} size={40} />
                      <span className="font-semibold">{r.name}</span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-3">
                      <Link href={`/players/${r.playerId}`} className="group flex items-center gap-3">
                        <PlayerHeadshot src={r.headshotUrl} name={r.name} size={40} />
                        <span className="font-semibold group-hover:text-[var(--blue)] group-hover:underline">{r.name}</span>
                        <InjuryTag playerId={r.playerId} className="!ml-0" />
                      </Link>
                      <NewsButton playerId={r.playerId} name={r.name} className="!m-0 -ml-1.5" />
                    </span>
                  )}
                </td>
                <td><PositionBadge pos={r.position} /></td>
                <td className="whitespace-nowrap">{r.team ? <Link href={`/teams/${r.team}`} className="inline-flex items-center gap-1.5 hover:underline"><TeamLogo src={r.teamLogo} size={28} />{r.team}</Link> : "–"}</td>
                {playing && <td className="whitespace-nowrap">{r.team && playing[r.team] ? <GameCell g={playing[r.team]!} /> : "–"}</td>}
                <td className="whitespace-nowrap">{r.limited ? <span className="text-[var(--ink-3)]">–</span> : <UnitBadges labels={r.units} />}</td>
                {cols.map((c) => {
                  const v = c.value(r, mode);
                  const d = c.counting && mode !== "total" ? 2 : (c.digits ?? 0);
                  return <td key={c.key} className={`r ${sort.key === c.key ? "sorted" : ""}`}>{c.render ? c.render(v, r) : fmt(v, d)}</td>;
                })}
                {status && <td className="sticky-end whitespace-nowrap">{status.cell(r)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown.length === 0 && (
        <p className="notice mt-3 text-sm">{playing && Object.keys(playing).length === 0 ? "No NHL games that day. Pick another day." : "No skaters match these filters."}</p>
      )}
    </div>
  );
}

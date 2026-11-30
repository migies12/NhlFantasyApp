"use client";
import { goalieStatLine } from "@nhl/league/rules";
import { fantasyPoints, type ScoringRules } from "@nhl/stats";
import Link from "next/link";
import { useMemo, useState } from "react";
import { fmt, toi } from "@/lib/format";
import { useScoringRules } from "@/lib/scoring";
import { useRouter } from "next/navigation";
import { PlayerHeadshot, POSITION_OPTIONS, TeamLogo } from "./Badges";
import { GameCell, type PlayingMap } from "./SkaterExplorer";
import { InjuryTag } from "@/components/Injury";
import { NewsButton } from "@/components/PlayerNews";

export interface GoalieRow {
  playerId: number;
  name: string;
  team: string | null;
  teamLogo: string | null;
  headshotUrl?: string | null;
  /** False for past-season players we have no page for. */
  known?: boolean;
  gp: number;
  gs: number;
  wins: number;
  losses: number;
  otl: number;
  shotsAgainst: number;
  saves: number;
  goalsAgainst: number;
  shutouts: number;
  toiSeconds: number;
}

type Col = { key: string; label: string; title: string; value: (r: GoalieRow) => number | null; render?: (v: number | null) => string; digits?: number };

const svPct = (r: GoalieRow) => (r.shotsAgainst ? r.saves / r.shotsAgainst : null);
const gaa = (r: GoalieRow) => (r.toiSeconds ? (r.goalsAgainst * 3600) / r.toiSeconds : null);

const COLUMNS: Col[] = [
  { key: "gp", label: "GP", title: "Games played", value: (r) => r.gp },
  { key: "gs", label: "GS", title: "Games started", value: (r) => r.gs },
  { key: "wins", label: "W", title: "Wins", value: (r) => r.wins },
  { key: "losses", label: "L", title: "Regulation losses", value: (r) => r.losses },
  { key: "otl", label: "OTL", title: "Overtime and shootout losses", value: (r) => r.otl },
  { key: "shotsAgainst", label: "SA", title: "Shots against", value: (r) => r.shotsAgainst },
  { key: "saves", label: "SV", title: "Saves", value: (r) => r.saves },
  { key: "goalsAgainst", label: "GA", title: "Goals against", value: (r) => r.goalsAgainst },
  { key: "svPct", label: "SV%", title: "Save percentage", value: svPct, render: (v) => (v == null ? "–" : v.toFixed(3).replace(/^0/, "")) },
  { key: "gaa", label: "GAA", title: "Goals against per 60 minutes", value: gaa, digits: 2 },
  { key: "shutouts", label: "SO", title: "Shutouts (wins with no goals against)", value: (r) => r.shutouts },
  { key: "toiPerGp", label: "TOI/GP", title: "Average time on ice", value: (r) => (r.gp ? r.toiSeconds / r.gp : null), render: (v) => (v == null ? "–" : toi(v)) },
];

const ctl = "ctl";

/** skatersHref: base URL of the skater table; picking a skater position goes there with ?pos=. */
export function GoalieExplorer({ rows, skatersHref, filters, playing, onlyIds, scoring, include, status }: {
  rows: GoalieRow[];
  skatersHref?: string;
  filters?: React.ReactNode;
  playing?: PlayingMap | null;
  onlyIds?: number[];
  /** League scoring; defaults to the visitor's own rules. */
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
  const [team, setTeam] = useState("all");
  const [minGp, setMinGp] = useState(0);
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: "fpts", dir: -1 });

  const cols: Col[] = [
    ...COLUMNS,
    { key: "fpts", label: "FPTS", title: scoring ? "Fantasy points with this league's scoring" : "Fantasy points with your scoring rules (edit on the Fantasy scoring page)", value: (r) => fantasyPoints(goalieStatLine(r), rules), digits: 1 },
  ];
  const teams = useMemo(() => [...new Set(rows.flatMap((r) => r.team?.split(", ") ?? []))].sort(), [rows]);
  const shown = useMemo(() => {
    const col = cols.find((c) => c.key === sort.key);
    const needle = q.trim().toLowerCase();
    const only = onlyIds ? new Set(onlyIds) : null;
    return rows
      .filter((r) => !only || only.has(r.playerId))
      .filter((r) => !include || include(r.playerId))
      .filter((r) => !playing || (r.team != null && playing[r.team] != null))
      .filter((r) => team === "all" || (r.team?.split(", ").includes(team) ?? false))
      .filter((r) => r.gp >= minGp)
      .filter((r) => !needle || r.name.toLowerCase().includes(needle))
      .map((r) => ({ r, v: col?.value(r) ?? null }))
      .sort((a, b) => ((a.v ?? -Infinity) - (b.v ?? -Infinity)) * sort.dir)
      .map((x) => x.r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, q, team, minGp, sort, rules, playing, onlyIds, include]);

  // Lower is better for these, so the first click sorts ascending.
  const ASC_FIRST = new Set(["gaa", "goalsAgainst", "losses", "otl"]);
  const onSort = (key: string) => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : ASC_FIRST.has(key) ? 1 : -1 }));

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2.5 text-sm">
        {filters}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search goalie" className={ctl} />
        {skatersHref && (
          <select value="G" onChange={(e) => router.push(`${skatersHref}${skatersHref.includes("?") ? "&" : "?"}pos=${e.target.value}`)} className={ctl} aria-label="Position">
            {POSITION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        )}
        {teams.length > 1 && !onlyIds && (
          <select value={team} onChange={(e) => setTeam(e.target.value)} className={ctl}>
            <option value="all">All teams</option>
            {teams.map((t) => <option key={t}>{t}</option>)}
          </select>
        )}
        <label className="flex items-center gap-1.5 px-1 text-[var(--ink-2)]">Min GP
          <input type="number" min={0} value={minGp} onChange={(e) => setMinGp(Number(e.target.value))} className={`w-16 ${ctl}`} />
        </label>
        <span className="ml-auto text-[var(--ink-2)]">{shown.length} goalies</span>
      </div>
      <div className="table-wrap max-h-[75vh]">
        <table className="stat-table">
          <thead>
            <tr>
              <th className="sticky-col">Goalie</th>
              <th>Team</th>
              {playing && <th>Game</th>}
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
            {shown.map((r) => (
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
                <td className="whitespace-nowrap">{r.team ? <Link href={`/teams/${r.team}`} className="inline-flex items-center gap-1.5 hover:underline"><TeamLogo src={r.teamLogo} size={28} />{r.team}</Link> : "–"}</td>
                {playing && <td className="whitespace-nowrap">{r.team && playing[r.team] ? <GameCell g={playing[r.team]!} /> : "–"}</td>}
                {cols.map((c) => {
                  const v = c.value(r);
                  return <td key={c.key} className={`r ${sort.key === c.key ? "sorted" : ""}`}>{c.render ? c.render(v) : fmt(v, c.digits ?? 0)}</td>;
                })}
                {status && <td className="sticky-end whitespace-nowrap">{status.cell({ ...r, position: "G" })}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown.length === 0 && (
        <p className="notice mt-3 text-sm">{playing && Object.keys(playing).length === 0 ? "No NHL games that day. Pick another day." : "No goalies match these filters."}</p>
      )}
    </div>
  );
}

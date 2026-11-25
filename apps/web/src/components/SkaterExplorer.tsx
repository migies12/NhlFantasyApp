"use client";
import { fantasyPoints, type StatLine } from "@nhl/stats";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { fmt, fmtPct, pct, per60, toi } from "@/lib/format";
import { useScoringRules } from "@/lib/scoring";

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
}

type Col = {
  key: string;
  label: string;
  title: string;
  value: (r: SkaterRow, p60: boolean) => number | null;
  digits?: number;
  render?: (v: number | null, r: SkaterRow) => string;
  /** counting stats get converted in per-60 mode */
  counting?: boolean;
  group: "Basic" | "Peripherals" | "5v5 on-ice" | "Fantasy";
};

const count = (k: keyof SkaterRow, label: string, title: string, group: Col["group"]): Col => ({
  key: k,
  label,
  title,
  group,
  counting: true,
  value: (r, p60) => (p60 ? per60(r[k] as number, r.toiSeconds) : (r[k] as number)),
});

const COLUMNS: Col[] = [
  { key: "gp", label: "GP", title: "Games played", group: "Basic", value: (r) => r.gp, digits: 0 },
  count("goals", "G", "Goals", "Basic"),
  count("assists", "A", "Assists", "Basic"),
  count("points", "P", "Points", "Basic"),
  { key: "plusMinus", label: "+/-", title: "Plus/minus", group: "Basic", value: (r) => r.plusMinus, digits: 0 },
  count("ppg", "PPG", "Power-play goals", "Basic"),
  { key: "toiPerGp", label: "TOI/GP", title: "Average time on ice", group: "Basic", value: (r) => (r.gp ? r.toiSeconds / r.gp : null), render: (v) => (v == null ? "–" : toi(v)) },
  count("sog", "SOG", "Shots on goal", "Peripherals"),
  { key: "shPct", label: "Sh%", title: "Shooting percentage", group: "Peripherals", value: (r) => (r.sog ? (100 * r.goals) / r.sog : null), digits: 1 },
  count("hits", "HIT", "Hits", "Peripherals"),
  count("blocks", "BLK", "Blocked shots", "Peripherals"),
  count("pim", "PIM", "Penalty minutes", "Peripherals"),
  count("takeaways", "TK", "Takeaways", "Peripherals"),
  count("giveaways", "GV", "Giveaways", "Peripherals"),
  { key: "cfPct", label: "CF%", title: "5v5 Corsi for %: share of all shot attempts while on ice", group: "5v5 on-ice", value: (r) => pct(r.cf5v5, r.ca5v5), render: (v) => fmtPct(v) },
  { key: "gfPct", label: "GF%", title: "5v5 goals for % while on ice", group: "5v5 on-ice", value: (r) => pct(r.gf5v5, r.ga5v5), render: (v) => fmtPct(v) },
  { key: "pdo", label: "PDO", title: "5v5 on-ice shooting % + save %. Far above 100 usually means luck", group: "5v5 on-ice", value: (r) => (r.sf5v5 && r.sa5v5 ? 100 * (r.gf5v5 / r.sf5v5 + 1 - r.ga5v5 / r.sa5v5) : null), digits: 1 },
  { key: "toi5v5", label: "5v5 TOI/GP", title: "Average 5v5 time on ice", group: "5v5 on-ice", value: (r) => (r.gp ? r.toi5v5 / r.gp : null), render: (v) => (v == null ? "–" : toi(v)) },
  { key: "p60_5v5", label: "CF/60", title: "5v5 on-ice shot attempts for per 60 minutes", group: "5v5 on-ice", value: (r) => per60(r.cf5v5, r.toi5v5), digits: 1 },
];

const DEFAULT_VISIBLE = ["gp", "goals", "assists", "points", "ppg", "toiPerGp", "sog", "hits", "blocks", "cfPct", "pdo", "fpts"];
const VIEW_KEY = "rinklab.skaterView";

export function SkaterExplorer({ rows }: { rows: SkaterRow[] }) {
  const [rules] = useScoringRules();
  const [q, setQ] = useState("");
  const [pos, setPos] = useState("all");
  const [team, setTeam] = useState("all");
  const [minGp, setMinGp] = useState(0);
  const [p60, setP60] = useState(false);
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: "fpts", dir: -1 });
  const [visible, setVisible] = useState<string[]>(DEFAULT_VISIBLE);
  const [showCols, setShowCols] = useState(false);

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
    title: "Fantasy points with your scoring rules (edit on the Fantasy scoring page)",
    group: "Fantasy",
    value: (r) => {
      const line: StatLine = { goals: r.goals, assists: r.assists, points: r.points, plusMinus: r.plusMinus, pim: r.pim, ppg: r.ppg, sog: r.sog, hits: r.hits, blocks: r.blocks, takeaways: r.takeaways, giveaways: r.giveaways, toiMinutes: r.toiSeconds / 60, cfOnIce5v5: r.cf5v5 };
      return fantasyPoints(line, rules);
    },
    digits: 1,
  };
  const allCols = [...COLUMNS, fptsCol];
  const cols = allCols.filter((c) => visible.includes(c.key));
  const teams = useMemo(() => [...new Set(rows.map((r) => r.team).filter(Boolean))].sort() as string[], [rows]);

  const shown = useMemo(() => {
    const sortCol = allCols.find((c) => c.key === sort.key);
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => (pos === "all" ? true : pos === "F" ? r.position !== "D" : r.position === pos))
      .filter((r) => team === "all" || r.team === team)
      .filter((r) => r.gp >= minGp)
      .filter((r) => !needle || r.name.toLowerCase().includes(needle))
      .map((r) => ({ r, sortValue: sortCol?.value(r, p60) ?? null }))
      .sort((a, b) => ((a.sortValue ?? -Infinity) - (b.sortValue ?? -Infinity)) * sort.dir)
      .map((x) => x.r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, q, pos, team, minGp, sort, p60, rules]);

  const onSort = (key: string) => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : -1 }));

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search player" className="rounded border border-[var(--grid)] bg-transparent px-2 py-1" />
        <select value={pos} onChange={(e) => setPos(e.target.value)} className="rounded border border-[var(--grid)] bg-transparent px-2 py-1">
          <option value="all">All skaters</option>
          <option value="F">Forwards</option>
          <option value="C">C</option>
          <option value="L">LW</option>
          <option value="R">RW</option>
          <option value="D">D</option>
        </select>
        <select value={team} onChange={(e) => setTeam(e.target.value)} className="rounded border border-[var(--grid)] bg-transparent px-2 py-1">
          <option value="all">All teams</option>
          {teams.map((t) => <option key={t}>{t}</option>)}
        </select>
        <label className="flex items-center gap-1">Min GP
          <input type="number" min={0} value={minGp} onChange={(e) => setMinGp(Number(e.target.value))} className="w-16 rounded border border-[var(--grid)] bg-transparent px-2 py-1" />
        </label>
        <label className="flex items-center gap-1"><input type="checkbox" checked={p60} onChange={(e) => setP60(e.target.checked)} /> Per 60 min</label>
        <button onClick={() => setShowCols((s) => !s)} className="rounded border border-[var(--grid)] px-2 py-1">Columns</button>
        <span className="ml-auto text-[var(--text-secondary)]">{shown.length} players</span>
      </div>
      {showCols && (
        <div className="mb-3 grid grid-cols-2 gap-x-6 gap-y-1 rounded border border-[var(--grid)] p-3 text-sm sm:grid-cols-4">
          {(["Basic", "Peripherals", "5v5 on-ice", "Fantasy"] as const).map((g) => (
            <div key={g}>
              <p className="mb-1 font-medium">{g}</p>
              {allCols.filter((c) => c.group === g).map((c) => (
                <label key={c.key} className="flex items-center gap-1" title={c.title}>
                  <input type="checkbox" checked={visible.includes(c.key)} onChange={() => toggleCol(c.key)} /> {c.label}
                </label>
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="num w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--grid)] text-left text-[var(--text-secondary)]">
              <th className="py-2 pr-3">Player</th>
              <th className="pr-3">Pos</th>
              <th className="pr-3">Team</th>
              {cols.map((c) => (
                <th key={c.key} title={c.title} className="cursor-pointer select-none pr-3 text-right hover:text-[var(--text-primary)]" onClick={() => onSort(c.key)}>
                  {c.label}{sort.key === c.key ? (sort.dir === -1 ? " ↓" : " ↑") : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.slice(0, 500).map((r) => (
              <tr key={r.playerId} className="border-b border-[var(--grid)]/60 hover:bg-black/5 dark:hover:bg-white/5">
                <td className="py-1.5 pr-3"><Link href={`/players/${r.playerId}`} className="hover:underline">{r.name}</Link></td>
                <td className="pr-3">{r.position}</td>
                <td className="pr-3">{r.team ? <Link href={`/teams/${r.team}`} className="hover:underline">{r.team}</Link> : "–"}</td>
                {cols.map((c) => {
                  const v = c.value(r, p60);
                  const d = c.counting && p60 ? 2 : (c.digits ?? 0);
                  return <td key={c.key} className="pr-3 text-right">{c.render ? c.render(v, r) : fmt(v, d)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

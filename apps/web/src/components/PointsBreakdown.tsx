"use client";
import { pointsBreakdown, SCORABLE_STATS, STAT_ABBREV, type PointsBreakdownItem, type ScoringRules, type StatLine } from "@nhl/stats";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AnchoredPopup } from "@/components/Popup";
import { callApi } from "@/lib/client-api";

type Breakdown = { items: PointsBreakdownItem[]; total: number; live?: boolean; played?: boolean };

/** Where the numbers come from: the league's scoring on the server, or a stat line scored right here. */
export type BreakdownSource =
  | { kind: "league"; leagueId: string; playerId: number; day: string }
  | { kind: "line"; line: StatLine; rules: ScoringRules };

/** Up to two decimals, at least one: 3.0, 1.6, 1.85. */
export const fmtPts = (n: number) => {
  const r = Math.round(n * 100) / 100;
  return r.toFixed(Math.abs(r * 10 - Math.round(r * 10)) < 1e-9 ? 1 : 2);
};
const fmtWeight = (n: number) => String(Math.round(n * 1000) / 1000);
const fmtCount = (stat: PointsBreakdownItem["stat"], n: number) =>
  stat === "toiMinutes" ? `${Math.floor(n)}:${String(Math.round((n % 1) * 60)).padStart(2, "0")}` : String(Math.round(n * 100) / 100);
const signed = (n: number) => (n > 0 ? `+${fmtPts(n)}` : n < 0 ? `−${fmtPts(-n)}` : fmtPts(0));

/**
 * A fantasy point total that opens a small popup showing how it adds up (1 G × 3 = 3.0 …, then the total).
 * League totals load from the server when opened, and reload whenever the shown value changes, so a live game's
 * popup keeps up with the page's live refresh.
 */
export function PointsButton({
  value,
  name,
  context,
  source,
  rulesNote,
  className = "",
  children,
}: {
  value: number | null;
  name: string;
  /** One line under the name, like the game ("at TOR, 2-1, 2nd 12:34") or the date. */
  context?: string;
  source: BreakdownSource;
  /** Whose scoring this is, shown at the bottom ("League scoring" by default). */
  rulesNote?: string;
  className?: string;
  /** What to show in the cell (defaults to the value with one decimal). */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) btn.current?.focus();
  }, []);
  if (value == null) return <span className={`zero ${className}`}>–</span>;
  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`pts-btn ${className}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${fmtPts(value)} fantasy points for ${name}. Show how they add up`}
        title="How these points add up"
        onClick={() => (open ? close(true) : setOpen(true))}
      >
        {children ?? value.toFixed(1)}
      </button>
      {open && <PointsPopup anchor={btn.current} value={value} name={name} context={context} source={source} rulesNote={rulesNote} onClose={close} />}
    </>
  );
}

function PointsPopup({ anchor, value, name, context, source, rulesNote, onClose }: { anchor: HTMLButtonElement | null; value: number; name: string; context?: string; source: BreakdownSource; rulesNote?: string; onClose: (returnFocus: boolean) => void }) {
  const [data, setData] = useState<Breakdown | null>(source.kind === "line" ? pointsBreakdown(source.line, source.rules) : null);
  const [error, setError] = useState<string | null>(null);

  // League numbers come from the server; fetch again when the cell's value changes (live games).
  const url = source.kind === "league" ? `/api/leagues/${source.leagueId}/players/${source.playerId}/points?day=${source.day}` : null;
  useEffect(() => {
    if (!url) return;
    let alive = true;
    callApi<Breakdown>(url)
      .then((d) => alive && (setData(d), setError(null)))
      .catch((e) => alive && setError((e as Error).message));
    return () => {
      alive = false;
    };
  }, [url, value]);

  const total = data?.total ?? value;
  return (
    <AnchoredPopup anchor={anchor} title={name} context={context} live={data?.live} label={`Fantasy points for ${name}`} className="pts-pop" onClose={onClose}>
      {error ? (
        <p className="none" role="alert">{error}</p>
      ) : !data ? (
        <p className="none">Loading…</p>
      ) : data.items.length === 0 ? (
        <p className="none">{data.live ? "Nothing that scores yet." : data.played === false ? "He didn't play that day." : "Nothing that scores under these rules."}</p>
      ) : (
        <table>
          <tbody>
            {data.items.map((it) => (
              <tr key={it.stat}>
                <th scope="row"><abbr title={SCORABLE_STATS[it.stat]}>{STAT_ABBREV[it.stat]}</abbr></th>
                <td className="calc">{fmtCount(it.stat, it.count)} × {fmtWeight(it.weight)}</td>
                <td className={`r ${it.points < 0 ? "neg" : ""}`}>{signed(it.points)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="tot">
        <span>Total{data?.live ? " so far" : ""}</span>
        <b>{fmtPts(total)}</b>
      </div>
      <p className="note">{rulesNote ?? "League scoring for that day."}{data?.live ? " Game in progress: updates as it goes." : ""}</p>
    </AnchoredPopup>
  );
}

"use client";
import type { PlayerAvailability } from "@nhl/league";
import { playsPosition, positionLabel } from "@nhl/league/rules";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { callApi } from "@/lib/client-api";
import { btnCls, FormError, inputCls, primaryBtnCls } from "../ui";
import { GameCell, type PlayingMap } from "../SkaterExplorer";

type Row = { playerId: number; name: string; position: string; team: string | null; gp: number; fpts: number; fptsPerGame: number; rank: number; availability: PlayerAvailability };
type Mine = { playerId: number; name: string; position: string; slot: string | null };

const POSITIONS = ["All", "C", "L", "R", "D", "G"] as const;
const SHOW = ["Available", "Free agents", "On waivers", "All players"] as const;

/** playing: only players whose NHL team plays that day (with the game shown). filters: extra controls like the day picker. */
export function PlayersBrowser({ leagueId, rows, myRoster, movesOpen, hasTeam, playing, filters }: {
  leagueId: string;
  rows: Row[];
  myRoster: Mine[];
  movesOpen: boolean;
  hasTeam: boolean;
  playing?: PlayingMap | null;
  filters?: React.ReactNode;
}) {
  const router = useRouter();
  const [pos, setPos] = useState<(typeof POSITIONS)[number]>("All");
  const [show, setShow] = useState<(typeof SHOW)[number]>("Available");
  const [q, setQ] = useState("");
  const [target, setTarget] = useState<Row | null>(null);
  const [drop, setDrop] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => !playing || (r.team != null && playing[r.team] != null))
      .filter((r) => pos === "All" || playsPosition(r.position, pos))
      .filter((r) => {
        const k = r.availability.kind;
        if (show === "Available") return k !== "rostered";
        if (show === "Free agents") return k === "free_agent";
        if (show === "On waivers") return k === "waivers";
        return true;
      })
      .filter((r) => !needle || r.name.toLowerCase().includes(needle))
      .slice(0, 200);
  }, [rows, pos, show, q, playing]);

  const submit = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      const claim = target.availability.kind === "waivers";
      await callApi(`/api/leagues/${leagueId}/${claim ? "waivers/claims" : "roster/add"}`, { method: "POST", body: { playerId: target.playerId, dropPlayerId: drop ? Number(drop) : null } });
      setDone(claim ? `Claim submitted for ${target.name}. It's settled when waivers clear.` : `${target.name} added to your team.`);
      setTarget(null);
      setDrop("");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {!movesOpen && <p className="text-sm text-[var(--text-secondary)]">Adds, drops and waiver claims open once the draft is complete.</p>}
      {done && <p className="text-sm">{done}</p>}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {filters}
        <input placeholder="Search players" value={q} onChange={(e) => setQ(e.target.value)} className="ctl w-48" />
        <select value={show} onChange={(e) => setShow(e.target.value as (typeof SHOW)[number])} className="ctl w-auto">
          {SHOW.map((s) => <option key={s}>{s}</option>)}
        </select>
        <div className="tabs">
          {POSITIONS.map((p) => (
            <button key={p} onClick={() => setPos(p)} aria-pressed={pos === p} className="tab">{p === "L" ? "LW" : p === "R" ? "RW" : p}</button>
          ))}
        </div>
      </div>

      {target && (
        <div className="notice" role="dialog" aria-label="Confirm move">
          <p className="mb-2 font-medium">
            {target.availability.kind === "waivers" ? "Claim" : "Add"} {target.name} ({positionLabel(target.position)})
          </p>
          <label className="block">
            Drop a player (needed if your roster has no spot for this position)
            <select value={drop} onChange={(e) => setDrop(e.target.value)} className={inputCls}>
              <option value="">Don&apos;t drop anyone</option>
              {myRoster.map((p) => <option key={p.playerId} value={p.playerId}>{p.name} ({positionLabel(p.position)}{p.slot ? `, ${p.slot}` : ""})</option>)}
            </select>
          </label>
          <div className="mt-3 flex gap-2">
            <button disabled={busy} onClick={submit} className={primaryBtnCls}>{busy ? "Working…" : target.availability.kind === "waivers" ? "Submit claim" : "Add player"}</button>
            <button onClick={() => { setTarget(null); setError(null); }} className={btnCls}>Cancel</button>
          </div>
          <FormError error={error} />
        </div>
      )}

      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
          <tr><th className="py-1 font-normal">Rk</th><th className="font-normal">Player</th><th className="font-normal">Pos</th><th className="font-normal">NHL</th>{playing && <th className="font-normal">Game</th>}<th className="text-right font-normal">GP</th><th className="text-right font-normal">FPTS</th><th className="text-right font-normal">/GP</th><th className="pl-4 font-normal">Status</th><th /></tr>
        </thead>
        <tbody>
          {list.map((r) => {
            const a = r.availability;
            return (
              <tr key={r.playerId} className="border-t border-[var(--grid)]">
                <td className="num py-1.5 text-[var(--text-secondary)]">{r.rank}</td>
                <td><Link href={`/players/${r.playerId}`} className="hover:underline">{r.name}</Link></td>
                <td>{positionLabel(r.position)}</td>
                <td>{r.team ?? "–"}</td>
                {playing && <td className="whitespace-nowrap">{r.team && playing[r.team] ? <GameCell g={playing[r.team]!} /> : "–"}</td>}
                <td className="num text-right">{r.gp}</td>
                <td className="num text-right font-medium">{r.fpts.toFixed(1)}</td>
                <td className="num text-right">{r.fptsPerGame.toFixed(2)}</td>
                <td className="pl-4 text-[var(--text-secondary)]">
                  {a.kind === "free_agent" ? "Free agent" : a.kind === "waivers" ? `Waivers until ${new Date(a.clearsAt).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}` : a.teamName}
                </td>
                <td className="text-right">
                  {movesOpen && hasTeam && a.kind !== "rostered" && (
                    <button onClick={() => { setTarget(r); setDone(null); setError(null); }} className="btn btn-primary btn-sm">
                      {a.kind === "waivers" ? "Claim" : "Add"}
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {list.length === 0 && <p className="notice text-sm">{playing && Object.keys(playing).length === 0 ? "No NHL games that day. Pick another day." : "No players match these filters."}</p>}
      {list.length === 200 && <p className="text-xs text-[var(--text-secondary)]">Showing the top 200. Search or filter to find others.</p>}
    </div>
  );
}

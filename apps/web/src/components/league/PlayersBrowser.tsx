"use client";
import type { PlayerAvailability } from "@nhl/league";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { callApi } from "@/lib/client-api";
import { btnCls, FormError, inputCls, primaryBtnCls } from "../ui";

type Row = { playerId: number; name: string; position: string; team: string | null; gp: number; fpts: number; fptsPerGame: number; rank: number; availability: PlayerAvailability };
type Mine = { playerId: number; name: string; position: string; slot: string | null };

const POSITIONS = ["All", "C", "L", "R", "D", "G"] as const;
const SHOW = ["Available", "Free agents", "On waivers", "All players"] as const;

export function PlayersBrowser({ leagueId, rows, myRoster, movesOpen, hasTeam }: { leagueId: string; rows: Row[]; myRoster: Mine[]; movesOpen: boolean; hasTeam: boolean }) {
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
      .filter((r) => pos === "All" || r.position === pos)
      .filter((r) => {
        const k = r.availability.kind;
        if (show === "Available") return k !== "rostered";
        if (show === "Free agents") return k === "free_agent";
        if (show === "On waivers") return k === "waivers";
        return true;
      })
      .filter((r) => !needle || r.name.toLowerCase().includes(needle))
      .slice(0, 200);
  }, [rows, pos, show, q]);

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
      <div className="flex flex-wrap items-center gap-2">
        <input placeholder="Search players" value={q} onChange={(e) => setQ(e.target.value)} className={`${inputCls} w-48`} />
        <select value={show} onChange={(e) => setShow(e.target.value as (typeof SHOW)[number])} className={`${inputCls} w-auto`}>
          {SHOW.map((s) => <option key={s}>{s}</option>)}
        </select>
        <div className="flex gap-1">
          {POSITIONS.map((p) => (
            <button key={p} onClick={() => setPos(p)} className={`rounded px-2 py-1 text-xs ${pos === p ? "bg-[var(--action)] text-white" : "border border-[var(--grid)]"}`}>{p}</button>
          ))}
        </div>
      </div>

      {target && (
        <div className="rounded border border-[var(--action)] p-3 text-sm" role="dialog" aria-label="Confirm move">
          <p className="mb-2 font-medium">
            {target.availability.kind === "waivers" ? "Claim" : "Add"} {target.name} ({target.position})
          </p>
          <label className="block">
            Drop a player (needed if your roster has no spot for this position)
            <select value={drop} onChange={(e) => setDrop(e.target.value)} className={inputCls}>
              <option value="">Don&apos;t drop anyone</option>
              {myRoster.map((p) => <option key={p.playerId} value={p.playerId}>{p.name} ({p.position}{p.slot ? `, ${p.slot}` : ""})</option>)}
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
          <tr><th className="py-1 font-normal">Rk</th><th className="font-normal">Player</th><th className="font-normal">Pos</th><th className="font-normal">NHL</th><th className="text-right font-normal">GP</th><th className="text-right font-normal">FPTS</th><th className="text-right font-normal">/GP</th><th className="pl-4 font-normal">Status</th><th /></tr>
        </thead>
        <tbody>
          {list.map((r) => {
            const a = r.availability;
            return (
              <tr key={r.playerId} className="border-t border-[var(--grid)]">
                <td className="num py-1.5 text-[var(--text-secondary)]">{r.rank}</td>
                <td><Link href={`/players/${r.playerId}`} className="hover:underline">{r.name}</Link></td>
                <td>{r.position}</td>
                <td>{r.team ?? "–"}</td>
                <td className="num text-right">{r.gp}</td>
                <td className="num text-right font-medium">{r.fpts.toFixed(1)}</td>
                <td className="num text-right">{r.fptsPerGame.toFixed(2)}</td>
                <td className="pl-4 text-[var(--text-secondary)]">
                  {a.kind === "free_agent" ? "Free agent" : a.kind === "waivers" ? `Waivers until ${new Date(a.clearsAt).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}` : a.teamName}
                </td>
                <td className="text-right">
                  {movesOpen && hasTeam && a.kind !== "rostered" && (
                    <button onClick={() => { setTarget(r); setDone(null); setError(null); }} className="rounded bg-[var(--action)] px-2 py-0.5 text-xs text-white">
                      {a.kind === "waivers" ? "Claim" : "Add"}
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {list.length === 200 && <p className="text-xs text-[var(--text-secondary)]">Showing the top 200. Search or filter to find others.</p>}
    </div>
  );
}

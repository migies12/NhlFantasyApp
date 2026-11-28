"use client";
import type { LineupView } from "@nhl/league";
import { eligibleSlots, positionLabel, type RosterSlot } from "@nhl/league/rules";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { callApi } from "@/lib/client-api";
import { PlayerHeadshot } from "../Badges";
import { DropButton } from "./LeagueMoveButtons";
import { btnCls, FormError, primaryBtnCls } from "../ui";

const ORDER: RosterSlot[] = ["C", "LW", "RW", "D", "UTIL", "G", "BN", "IR"];
const SLOT_LABEL: Record<RosterSlot, string> = { C: "C", LW: "LW", RW: "RW", D: "D", UTIL: "UTIL", G: "G", BN: "Bench", IR: "IR" };

const shift = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const dayLabel = (d: string, today: string) =>
  d === today ? "Today" : d === shift(today, 1) ? "Tomorrow" : d === shift(today, -1) ? "Yesterday" : new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const gameTime = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET";

type Row = LineupView["players"][number];

export function LineupEditor({ view, basePath, canDrop, waiverDays, leagueId }: { view: LineupView; basePath: string; canDrop: boolean; waiverDays: number; leagueId: string }) {
  const router = useRouter();
  const [slots, setSlots] = useState<Record<number, RosterSlot>>(() => Object.fromEntries(view.players.map((p) => [p.playerId, p.slot])));
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [justMoved, setJustMoved] = useState<number[]>([]);
  const dirty = view.players.some((p) => slots[p.playerId] !== p.slot);
  const api = `/api/leagues/${leagueId}/teams/${view.team.id}/lineup`;

  const rows = useMemo(() => {
    const out: { slot: RosterSlot; p: Row | null }[] = [];
    for (const s of ORDER) {
      const inSlot = view.players.filter((p) => slots[p.playerId] === s);
      const n = s === "BN" || s === "IR" ? Math.max(view.slots[s], inSlot.length) : view.slots[s];
      for (let i = 0; i < n; i++) out.push({ slot: s, p: inSlot[i] ?? null });
    }
    return out;
  }, [view, slots]);

  /** Move a player; if the target slot is full, swap with an unlocked player who can take his old slot. */
  const move = (p: Row, to: RosterSlot) => {
    setError(null);
    setMsg(null);
    const from = slots[p.playerId]!;
    const occupants = view.players.filter((q) => slots[q.playerId] === to && q.playerId !== p.playerId);
    if (occupants.length < view.slots[to]) {
      setJustMoved([p.playerId]);
      return setSlots({ ...slots, [p.playerId]: to });
    }
    const swap = occupants.find((q) => !q.locked && eligibleSlots(q.position).includes(from));
    if (!swap) return setError(`No room in ${SLOT_LABEL[to]}: nobody there can move to ${SLOT_LABEL[from]}.`);
    setJustMoved([p.playerId, swap.playerId]);
    setSlots({ ...slots, [p.playerId]: to, [swap.playerId]: from });
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await callApi(api, { method: "PUT", body: { day: view.day, assignments: view.players.map((p) => ({ playerId: p.playerId, slot: slots[p.playerId] })) } });
      setMsg("Lineup saved. It carries over to the next days until you change it.");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const startActive = async () => {
    setBusy(true);
    setError(null);
    try {
      await callApi(`${api}/start-active`, { method: "POST", body: { day: view.day } });
      setMsg("Bench players with games were moved into open spots.");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const autoWeek = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await callApi<{ days: string[] }>(`${api}/auto`, { method: "POST", body: { day: view.day } });
      setMsg(`Best lineup set for ${r.days.length} day${r.days.length === 1 ? "" : "s"}, through ${dayLabel(r.days.at(-1)!, view.today)}. Players with games start, best first; locked players weren't moved.`);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`${basePath}?day=${shift(view.day, -1)}`} className={btnCls} aria-label="Previous day">←</Link>
        <span className="min-w-28 text-center font-display text-lg font-semibold">{dayLabel(view.day, view.today)}</span>
        <Link href={`${basePath}?day=${shift(view.day, 1)}`} className={btnCls} aria-label="Next day">→</Link>
        {view.day !== view.today && <Link href={basePath} className="link text-sm font-semibold">Today</Link>}
        {view.editable && (
          <span className="ml-auto flex gap-2">
            <button disabled={busy} onClick={autoWeek} className={btnCls} title="Set the best lineup for every remaining day of this scoring week">Auto-set week</button>
            <button disabled={busy} onClick={startActive} className={btnCls}>Start active players</button>
            <button disabled={busy || !dirty} onClick={save} className={primaryBtnCls}>{busy ? "Saving…" : "Save lineup"}</button>
          </span>
        )}
      </div>
      {msg && <p className="text-sm text-[var(--text-secondary)]">{msg}</p>}
      <FormError error={error} />
      <div className="table-wrap">
        <table className="stat-table">
          <thead>
            <tr><th>Slot</th><th className="sticky-col">Player</th><th>Game</th>{view.editable && <th>Move to</th>}{canDrop && <th />}</tr>
          </thead>
          <tbody>
            {rows.map(({ slot, p }, i) => (
              <tr key={`${slot}-${i}-${p?.playerId ?? "open"}`} className={`${slot === "BN" || slot === "IR" ? "opacity-80" : ""} ${p && justMoved.includes(p.playerId) ? "flash" : ""}`}>
                <td><span className="inline-block w-12 rounded-md bg-[var(--surface-2)] text-center font-display text-[13px] font-semibold leading-6">{SLOT_LABEL[slot]}</span></td>
                {p ? (
                  <>
                    <td className="sticky-col">
                      <Link href={`/players/${p.playerId}`} className="group flex items-center gap-3">
                        <PlayerHeadshot src={p.headshotUrl} name={p.name} size={36} />
                        <span>
                          <span className="block font-semibold group-hover:underline">{p.name}</span>
                          <span className="text-xs text-[var(--text-secondary)]">{positionLabel(p.position)} · {p.nhlTeam ?? "–"}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="whitespace-nowrap text-sm">
                      {p.game ? (
                        <>
                          {p.game.home ? "vs" : "@"} {p.game.opponent} · {p.game.started ? (p.game.score ? `${p.game.state === "OFF" || p.game.state === "FINAL" ? "Final" : "Live"} ${p.game.score}` : "Started") : p.game.start ? gameTime(p.game.start) : "TBD"}
                        </>
                      ) : (
                        <span className="text-[var(--text-secondary)]">No game</span>
                      )}
                      {p.locked && <span className="ml-2 text-xs text-[var(--text-secondary)]" title="His game has started">🔒</span>}
                    </td>
                    {view.editable && (
                      <td>
                        {p.locked ? (
                          <span className="text-xs text-[var(--text-secondary)]">Locked</span>
                        ) : (
                          <select value={slots[p.playerId]} onChange={(e) => move(p, e.target.value as RosterSlot)} className="ctl" aria-label={`Move ${p.name}`}>
                            {eligibleSlots(p.position).filter((s) => view.slots[s] > 0).map((s) => <option key={s} value={s}>{SLOT_LABEL[s]}</option>)}
                          </select>
                        )}
                      </td>
                    )}
                    {canDrop && <td className="text-right"><DropButton leagueId={leagueId} playerId={p.playerId} name={p.name} waiverDays={waiverDays} /></td>}
                  </>
                ) : (
                  <td colSpan={2 + (view.editable ? 1 : 0) + (canDrop ? 1 : 0)} className="text-[var(--text-secondary)]">Empty</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {view.editable && <p className="text-xs text-[var(--text-secondary)]">Players lock when their game starts. Only C, LW, RW, D, UTIL and G score; the bench and IR don&apos;t.</p>}
    </div>
  );
}

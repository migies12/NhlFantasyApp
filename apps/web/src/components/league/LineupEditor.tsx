"use client";
import type { LineupView } from "@nhl/league";
import { eligibleSlots, injuryLabel, isOut, positionLabel, type RosterSlot } from "@nhl/league/rules";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { callApi } from "@/lib/client-api";
import { gameText, isLive } from "@/lib/games";
import { TickNumber } from "@/components/LiveScores";
import { PointsButton } from "@/components/PointsBreakdown";
import { Jersey } from "../Jersey";
import { DropButton } from "./LeagueMoveButtons";
import { btnCls, FormError, primaryBtnCls } from "../ui";
import { InjuryTag, useInjuries } from "@/components/Injury";
import { NewsButton } from "@/components/PlayerNews";

const ORDER: RosterSlot[] = ["C", "LW", "RW", "D", "UTIL", "G", "BN", "IR"];
const SLOT_LABEL: Record<RosterSlot, string> = { C: "C", LW: "LW", RW: "RW", D: "D", UTIL: "UTIL", G: "G", BN: "BN", IR: "IR" };
const SLOT_NAME: Record<RosterSlot, string> = { C: "C", LW: "LW", RW: "RW", D: "D", UTIL: "UTIL", G: "G", BN: "the bench", IR: "IR" };
const GROUP: Record<RosterSlot, string> = { C: "Forwards", LW: "Forwards", RW: "Forwards", D: "Defence", UTIL: "Utility", G: "Goalies", BN: "Bench", IR: "Injured reserve" };

const shift = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const dayLabel = (d: string, today: string) =>
  d === today ? "Today" : d === shift(today, 1) ? "Tomorrow" : d === shift(today, -1) ? "Yesterday" : new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
type Row = LineupView["players"][number];
const gameCls = (g: Row["game"]) => `game${!g ? " none" : isLive(g) ? " live" : ""}`;

type Option = { slot: RosterSlot; with: Row | null };

/**
 * The lineup for one day. Each row's Move button opens a popup that lists only legal moves: the player fits the
 * target slot, and whoever is there now fits his slot (the eligibility rules from @nhl/league/rules, dual positions
 * included). The server checks everything again on save.
 */
export function LineupEditor({ view, basePath, canDrop, waiverDays, leagueId, dayPoints }: { view: LineupView; basePath: string; canDrop: boolean; waiverDays: number; leagueId: string; dayPoints?: Record<number, number> | null }) {
  const router = useRouter();
  const [slots, setSlots] = useState<Record<number, RosterSlot>>(() => Object.fromEntries(view.players.map((p) => [p.playerId, p.slot])));
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [justMoved, setJustMoved] = useState<number[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [focusAfter, setFocusAfter] = useState<number | null>(null);
  const buttons = useRef(new Map<number, HTMLButtonElement>());
  const dirty = view.players.some((p) => slots[p.playerId] !== p.slot);
  const api = `/api/leagues/${leagueId}/teams/${view.team.id}/lineup`;

  // A fresh server view (new day, saved, auto-set) resets the local slots.
  useEffect(() => {
    setSlots(Object.fromEntries(view.players.map((p) => [p.playerId, p.slot])));
    setOpen(null);
  }, [view]);

  const rows = useMemo(() => {
    const out: { slot: RosterSlot; p: Row | null }[] = [];
    for (const s of ORDER) {
      const inSlot = view.players.filter((p) => slots[p.playerId] === s);
      const n = s === "BN" || s === "IR" ? Math.max(view.slots[s], inSlot.length) : view.slots[s];
      for (let i = 0; i < n; i++) out.push({ slot: s, p: inSlot[i] ?? null });
    }
    return out;
  }, [view, slots]);

  /**
   * Whether a player may go in a slot: his positions, and for IR, the injury report (IR or out only).
   * Someone who was on IR when the page loaded may go back there (he can stay until moved; the server agrees).
   */
  const fits = useCallback(
    (q: Row, s: RosterSlot) => eligibleSlots(q.position).includes(s) && (s !== "IR" || q.irEligible || q.slot === "IR"),
    [],
  );

  /** Legal moves for a player: open slots he fits, and swaps where the other player fits his slot. */
  const optionsFor = useCallback(
    (p: Row): Option[] => {
      const from = slots[p.playerId]!;
      const out: Option[] = [];
      for (const s of ORDER) {
        if (s === from || !view.slots[s] || !fits(p, s)) continue;
        const there = view.players.filter((q) => slots[q.playerId] === s);
        for (const q of there) if (!q.locked && fits(q, from)) out.push({ slot: s, with: q });
        if (there.length < view.slots[s]) out.push({ slot: s, with: null });
      }
      return out;
    },
    [slots, view, fits],
  );

  const openRef = useRef<number | null>(null);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  const close = useCallback((returnFocus: boolean) => {
    if (returnFocus && openRef.current != null) setFocusAfter(openRef.current);
    setOpen(null);
  }, []);

  useEffect(() => {
    if (focusAfter == null) return;
    buttons.current.get(focusAfter)?.focus();
    setFocusAfter(null);
  }, [focusAfter, rows]);

  const pick = (p: Row, o: Option) => {
    const from = slots[p.playerId]!;
    setError(null);
    setMsg(null);
    setSlots({ ...slots, [p.playerId]: o.slot, ...(o.with ? { [o.with.playerId]: from } : {}) });
    setJustMoved(o.with ? [p.playerId, o.with.playerId] : [p.playerId]);
    setOpen(null);
    setFocusAfter(p.playerId);
  };

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setError(null);
    try {
      setMsg(await fn());
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const save = () =>
    run(async () => {
      await callApi(api, { method: "PUT", body: { day: view.day, assignments: view.players.map((p) => ({ playerId: p.playerId, slot: slots[p.playerId] })) } });
      return "Lineup saved. It carries over to the next days until you change it.";
    });
  const startActive = () =>
    run(async () => {
      await callApi(`${api}/start-active`, { method: "POST", body: { day: view.day } });
      return "Bench players with games were moved into open spots.";
    });
  const autoWeek = () =>
    run(async () => {
      const r = await callApi<{ days: string[] }>(`${api}/auto`, { method: "POST", body: { day: view.day } });
      return `Best lineup set for ${r.days.length} day${r.days.length === 1 ? "" : "s"}, through ${dayLabel(r.days.at(-1)!, view.today)}. Players with games start, best first; locked players weren't moved.`;
    });

  // Injured or suspended players sitting in active slots score nothing: say so above the table.
  const injuries = useInjuries();
  const hurtStarters = view.editable
    ? view.players.filter((p) => slots[p.playerId] !== "BN" && slots[p.playerId] !== "IR" && injuries[p.playerId] && isOut(injuries[p.playerId]!.status))
    : [];

  // Healthy (or day-to-day/suspended) players still on IR: they can stay, but nobody else can join them there.
  const healthyOnIr = view.editable ? view.players.filter((p) => slots[p.playerId] === "IR" && !p.irEligible) : [];

  const openRow = open != null ? view.players.find((p) => p.playerId === open) ?? null : null;
  const cols = 4 + (view.editable ? 1 : 0) + (canDrop ? 1 : 0);
  let group = "";

  return (
    <section className="space-y-3" aria-labelledby="lineup-title">
      <div className="flex flex-wrap items-center gap-2.5 pt-2">
        <h2 id="lineup-title" className="section-title mr-auto">Lineup</h2>
        <div className="stepper">
          <Link href={`${basePath}?day=${shift(view.day, -1)}`} aria-label="Previous day" scroll={false}>‹</Link>
          <span className="stepper-label">{dayLabel(view.day, view.today)}</span>
          <Link href={`${basePath}?day=${shift(view.day, 1)}`} aria-label="Next day" scroll={false}>›</Link>
        </div>
        {view.day !== view.today && <Link href={basePath} className="link text-sm font-semibold" scroll={false}>Today</Link>}
        {view.editable && (
          <>
            <button disabled={busy} onClick={startActive} className={btnCls} title="Move bench players with games into empty active spots">Start active players</button>
            <button disabled={busy} onClick={autoWeek} className={btnCls} title="Set the best lineup for every remaining day of this scoring week">Auto-set week</button>
            {dirty && <span className="text-[13px] text-[var(--ink-2)]" role="status">Unsaved changes</span>}
            <button disabled={busy || !dirty} onClick={save} className={primaryBtnCls}>{busy ? "Saving…" : "Save lineup"}</button>
          </>
        )}
      </div>
      {msg && <p className="text-sm text-[var(--ink-2)]" role="status">{msg}</p>}
      <FormError error={error} />
      {healthyOnIr.length > 0 && (
        <p className="notice notice-warn">
          <b className="font-semibold">{healthyOnIr.map((p) => p.name).join(" and ")}</b>{" "}
          {healthyOnIr.length === 1 ? "is" : "are"} on IR but no longer listed as injured reserve or out. Move {healthyOnIr.length === 1 ? "him" : "them"} off IR to play; once moved off, only an IR or out player can take the spot.
        </p>
      )}
      {hurtStarters.length > 0 && (
        <p className="notice notice-warn">
          <b className="font-semibold">
            {hurtStarters.map((p, i) => (
              <span key={p.playerId}>{i > 0 && (i === hurtStarters.length - 1 ? " and " : ", ")}{p.name} ({injuryLabel(injuries[p.playerId]!.status).text.toLowerCase()})</span>
            ))}
          </b>{" "}
          {hurtStarters.length === 1 ? "is" : "are"} in your active lineup and won&apos;t score. Use Move to bench {hurtStarters.length === 1 ? "him" : "them"} or put {hurtStarters.length === 1 ? "him" : "them"} on IR.
        </p>
      )}
      <div className="table-wrap">
        <table className="stat-table rows-58">
          <thead>
            <tr>
              <th className="w-14 max-sm:w-10">Slot</th>
              <th>Player</th>
              <th className="max-sm:hidden">{view.day === view.today ? "Tonight" : "Game"}</th>
              <th className="r" title="Fantasy points that day">Fan pts</th>
              {view.editable && <th className="r"><span className="max-sm:sr-only">Move</span></th>}
              {canDrop && <th className="max-sm:hidden"><span className="sr-only">Drop</span></th>}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ slot, p }, i) => {
              const head = GROUP[slot] !== group ? (group = GROUP[slot]) : null;
              const pts = p && dayPoints ? dayPoints[p.playerId] ?? 0 : null;
              return [
                head && (
                  <tr key={`g-${head}`} className="grp"><td colSpan={cols}>{head}</td></tr>
                ),
                <tr key={`${slot}-${i}-${p?.playerId ?? "open"}`} className={`${p && justMoved.includes(p.playerId) ? "flash" : ""} ${p && open === p.playerId ? "moving" : ""}`}>
                  <td className="slot-letter max-sm:!text-xl">{SLOT_LABEL[slot]}</td>
                  {p ? (
                    <>
                      <td>
                        <Link href={`/players/${p.playerId}`} className="player-cell">
                          <Jersey number={p.sweaterNumber} team={p.nhlTeam} />
                          <span className="min-w-0">
                            <span className="player-name">{p.name}<InjuryTag playerId={p.playerId} /><NewsButton playerId={p.playerId} name={p.name} /></span>
                            <span className="player-meta">
                              {positionLabel(p.position)}, {p.nhlTeam ?? "no team"}
                              <span className={`sm:hidden ${gameCls(p.game)} block !text-[13px]`}>{gameText(p.game)}</span>
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className={`${gameCls(p.game)} max-sm:hidden`}>{gameText(p.game)}</td>
                      <td className={`r pts ${pts === 0 ? "zero" : ""}`}>
                        <PointsButton value={pts} name={p.name} context={`${dayLabel(view.day, view.today)}, ${gameText(p.game)}${slot === "BN" || slot === "IR" ? ` (${slot === "BN" ? "bench" : "IR"}, doesn't count)` : ""}`} source={{ kind: "league", leagueId, playerId: p.playerId, day: view.day }}>
                          {pts != null && <TickNumber value={pts} />}
                        </PointsButton>
                      </td>
                      {view.editable && (
                        <td className="r">
                          {p.locked ? (
                            <button className="move-btn" disabled title="His game has started, so he's locked for this day">Locked</button>
                          ) : (
                            <button
                              ref={(el) => { if (el) buttons.current.set(p.playerId, el); else buttons.current.delete(p.playerId); }}
                              className="move-btn"
                              aria-haspopup="dialog"
                              aria-expanded={open === p.playerId}
                              aria-label={`Move ${p.name}`}
                              onClick={() => (open === p.playerId ? close(true) : setOpen(p.playerId))}
                            >
                              Move <i className="caret max-sm:hidden" aria-hidden />
                            </button>
                          )}
                        </td>
                      )}
                      {canDrop && <td className="r max-sm:hidden"><DropButton leagueId={leagueId} playerId={p.playerId} name={p.name} waiverDays={waiverDays} /></td>}
                    </>
                  ) : (
                    <td colSpan={cols - 1} className="zero">Empty</td>
                  )}
                </tr>,
              ];
            })}
          </tbody>
        </table>
      </div>
      {view.editable && <p className="text-[13px] text-[var(--ink-3)]">Players lock when their game starts. Only C, LW, RW, D, UTIL and G score; the bench and IR don&apos;t. IR takes only players listed as injured reserve or out.</p>}
      {openRow && (
        <MovePopup
          player={openRow}
          from={slots[openRow.playerId]!}
          options={optionsFor(openRow)}
          irNote={!!view.slots.IR && slots[openRow.playerId] !== "IR" && !openRow.irEligible}
          anchor={buttons.current.get(openRow.playerId) ?? null}
          onPick={(o) => pick(openRow, o)}
          onClose={close}
        />
      )}
    </section>
  );
}

/** The Move popup: anchored under the button on wide screens, a bottom sheet over a scrim under 640px. */
function MovePopup({ player, from, options, irNote, anchor, onPick, onClose }: { player: Row; from: RosterSlot; options: Option[]; irNote: boolean; anchor: HTMLButtonElement | null; onPick: (o: Option) => void; onClose: (returnFocus: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      if (!anchor) return;
      const b = anchor.getBoundingClientRect();
      setPos({ top: window.scrollY + b.bottom + 6, left: Math.max(8, window.scrollX + b.right - 320) });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [anchor]);

  // Focus the first option once the popup is placed (it is hidden until then, and hidden things can't take focus).
  const placed = pos != null;
  useEffect(() => {
    if (placed) ref.current?.querySelector<HTMLButtonElement>("button.opt")?.focus();
  }, [placed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose(true);
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const opts = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button.opt") ?? [])];
        if (!opts.length) return;
        e.preventDefault();
        const i = opts.indexOf(document.activeElement as HTMLButtonElement);
        opts[(i + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length]!.focus();
      }
    };
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || anchor?.contains(t)) return;
      onClose(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [anchor, onClose]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <>
      <div className="scrim" aria-hidden onClick={() => onClose(true)} />
      <div ref={ref} className="move-pop" role="dialog" aria-modal="false" aria-label={`Move ${player.name}`} style={pos ?? { visibility: "hidden" }}>
        <h3>Move <b>{player.name}</b> from {SLOT_NAME[from]}</h3>
        {options.length ? (
          options.map((o) => (
            <button key={`${o.slot}-${o.with?.playerId ?? "open"}`} className="opt" onClick={() => onPick(o)}>
              <span className="os">{o.slot === "BN" ? "Bench" : o.slot}</span>
              <span className="on">
                {o.with ? <>{o.with.name}<small>{gameText(o.with.game)}</small></> : "Empty"}
              </span>
              <span className="act">{o.with ? "Swap" : "Move here"}</span>
            </button>
          ))
        ) : (
          <p className="none">No open slot fits a {positionLabel(player.position)}, and nobody he could swap with can play {SLOT_NAME[from]}.</p>
        )}
        {irNote && <p className="none">IR is only for players listed as injured reserve or out.</p>}
      </div>
    </>,
    document.body,
  );
}

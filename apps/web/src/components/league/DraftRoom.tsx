"use client";
import type { DraftState, PoolPlayer } from "@nhl/league";
import { asPosition, PICK_CLOCKS, placePlayers, ROSTER_SLOTS, slotFor, type RosterSlot } from "@nhl/league/rules";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TeamLogo } from "../Avatar";
import { btnCls, cardCls, FormError, inputCls, primaryBtnCls } from "../ui";

const POLL_MS = 3000;
const POSITIONS = ["All", "C", "L", "R", "D", "G"] as const;

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "content-type": "application/json" }, cache: "no-store" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Something went wrong.");
  return json as T;
}

export function DraftRoom({ leagueId, initial }: { leagueId: string; initial: DraftState }) {
  const base = `/api/leagues/${leagueId}/draft`;
  const [state, setState] = useState(initial);
  const [pool, setPool] = useState<PoolPlayer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const clockOffset = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const s = await call<DraftState>(base);
      clockOffset.current = new Date(s.serverNow).getTime() - Date.now();
      setState(s);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [base]);

  const done = state.draft?.status === "complete";
  useEffect(() => {
    if (done) return;
    const t = setInterval(refresh, POLL_MS);
    return () => clearInterval(t);
  }, [done, refresh]);

  const picksMade = state.picks.filter((p) => p.playerId !== null).length;
  useEffect(() => {
    if (!state.draft || state.draft.status === "scheduled") return;
    call<{ players: PoolPlayer[] }>(`${base}/players`).then((r) => setPool(r.players)).catch(() => {});
  }, [base, picksMade, state.draft]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const control = (action: string) => act(() => call(`${base}/control`, { method: "POST", body: JSON.stringify({ action }) }));
  const pick = (playerId: number) => act(() => call(`${base}/pick`, { method: "POST", body: JSON.stringify({ playerId }) }));

  if (!state.draft || state.draft.status === "scheduled") {
    return <DraftSetup state={state} base={base} onSaved={refresh} onStart={() => control("start")} busy={busy} error={error} />;
  }

  return (
    <div className="space-y-4">
      <StatusBar state={state} offset={clockOffset} busy={busy} onControl={control} />
      <FormError error={error} />
      {done ? (
        <MyRoster state={state} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <PlayerBoard state={state} pool={pool} busy={busy} onPick={pick} />
          <MyRoster state={state} />
        </div>
      )}
      <DraftBoard state={state} />
    </div>
  );
}

/* ----------------------------- status + clock ----------------------------- */

function useCountdown(deadline: string | null, offset: React.RefObject<number>) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  if (!deadline) return null;
  return Math.max(0, new Date(deadline).getTime() - (now + (offset.current ?? 0)));
}

const fmtClock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function StatusBar({ state, offset, busy, onControl }: { state: DraftState; offset: React.RefObject<number>; busy: boolean; onControl: (a: string) => void }) {
  const d = state.draft!;
  const remaining = useCountdown(d.status === "in_progress" ? d.deadline : null, offset);
  const cur = state.currentPick;
  const urgent = remaining !== null && remaining < 10_000;
  return (
    <div className={`${cardCls} flex flex-wrap items-center gap-4 ${state.isMyTurn ? "border-[var(--series-1)]" : ""}`}>
      <div className="flex-1">
        {d.status === "complete" ? (
          <p className="font-semibold">The draft is complete. Rosters are set and the season is live.</p>
        ) : (
          <>
            <p className="text-sm text-[var(--text-secondary)]">Round {cur?.round} · Pick {cur?.pickInRound} · #{cur?.overall} overall</p>
            <p className="text-lg font-semibold">
              {state.isMyTurn ? "You're on the clock!" : `${cur?.teamName} is on the clock`}
              {d.status === "paused" && <span className="ml-2 text-sm font-normal text-[var(--text-secondary)]">(paused by the commissioner)</span>}
            </p>
          </>
        )}
      </div>
      {d.status === "in_progress" && (
        <div className={`num text-3xl font-semibold ${urgent ? "text-red-600 dark:text-red-400" : ""}`} aria-live="polite">
          {remaining === null ? "No clock" : fmtClock(remaining)}
        </div>
      )}
      {state.isCommissioner && (
        <div className="flex gap-2">
          {d.status === "in_progress" && <button disabled={busy} onClick={() => onControl("pause")} className={btnCls}>Pause</button>}
          {d.status === "paused" && <button disabled={busy} onClick={() => onControl("resume")} className={primaryBtnCls}>Resume</button>}
          {state.picks.some((p) => p.playerId) && (
            <button disabled={busy} onClick={() => confirm("Undo the last pick?") && onControl("undo")} className={btnCls}>Undo last pick</button>
          )}
        </div>
      )}
    </div>
  );
}

/* ----------------------------- available players ----------------------------- */

function PlayerBoard({ state, pool, busy, onPick }: { state: DraftState; pool: PoolPlayer[] | null; busy: boolean; onPick: (id: number) => void }) {
  const [pos, setPos] = useState<(typeof POSITIONS)[number]>("All");
  const [q, setQ] = useState("");
  const onClockTeam = state.currentPick?.teamId ?? null;
  const canPick = state.draft?.status === "in_progress" && (state.isMyTurn || state.isCommissioner);
  const onClockPositions = useMemo(
    () => state.picks.filter((p) => p.teamId === onClockTeam && p.playerPosition).map((p) => asPosition(p.playerPosition!)),
    [state.picks, onClockTeam],
  );
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (pool ?? []).filter((p) => (pos === "All" || p.position === pos) && (!needle || p.name.toLowerCase().includes(needle))).slice(0, 150);
  }, [pool, pos, q]);

  return (
    <section className={cardCls}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">Available players</h2>
        <input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} className={`${inputCls} w-40`} />
        <div className="flex gap-1">
          {POSITIONS.map((p) => (
            <button key={p} onClick={() => setPos(p)} className={`rounded px-2 py-1 text-xs ${pos === p ? "bg-[var(--series-1)] text-white" : "border border-[var(--grid)]"}`}>{p}</button>
          ))}
        </div>
      </div>
      {state.isCommissioner && !state.isMyTurn && canPick && (
        <p className="mb-2 text-xs text-[var(--text-secondary)]">As commissioner you can pick for {state.currentPick?.teamName}.</p>
      )}
      {!pool ? (
        <p className="text-sm text-[var(--text-secondary)]">Loading players…</p>
      ) : (
        <div className="max-h-[520px] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-[var(--surface-1)] text-left text-[var(--text-secondary)]">
              <tr><th className="py-1 font-normal">Rk</th><th className="font-normal">Player</th><th className="font-normal">Pos</th><th className="font-normal">Team</th><th className="text-right font-normal">GP</th><th className="text-right font-normal">FPTS</th><th className="text-right font-normal">/GP</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const fits = state.league.roster && slotFor(state.league.roster, onClockPositions, p.position) !== null;
                return (
                  <tr key={p.playerId} className="border-t border-[var(--grid)]">
                    <td className="num py-1.5 text-[var(--text-secondary)]">{p.rank}</td>
                    <td><Link href={`/players/${p.playerId}`} target="_blank" className="hover:underline">{p.name}</Link></td>
                    <td>{p.position}</td>
                    <td>{p.team ?? "–"}</td>
                    <td className="num text-right">{p.gp}</td>
                    <td className="num text-right font-medium">{p.fpts.toFixed(1)}</td>
                    <td className="num text-right">{p.fptsPerGame.toFixed(2)}</td>
                    <td className="pl-2 text-right">
                      {canPick && (
                        <button disabled={busy || !fits} title={fits ? "" : "No roster spot left for this position"} onClick={() => onPick(p.playerId)} className="rounded bg-[var(--series-1)] px-2 py-0.5 text-xs text-white disabled:opacity-30">
                          Draft
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* ----------------------------- my roster ----------------------------- */

function MyRoster({ state }: { state: DraftState }) {
  const mine = state.picks.filter((p) => p.teamId === state.myTeamId && p.playerId);
  const { placed } = placePlayers(state.league.roster, mine.map((p) => asPosition(p.playerPosition ?? "C")));
  const bySlot = new Map<RosterSlot, string[]>();
  mine.forEach((p, i) => {
    const s = placed[i];
    if (s) bySlot.set(s, [...(bySlot.get(s) ?? []), `${p.playerName} (${p.playerPosition})`]);
  });
  if (!state.myTeamId) return null;
  return (
    <section className={cardCls}>
      <h2 className="mb-3 font-semibold">My roster</h2>
      <ul className="space-y-1 text-sm">
        {(Object.keys(ROSTER_SLOTS) as RosterSlot[]).filter((s) => s !== "IR").flatMap((slot) =>
          Array.from({ length: state.league.roster[slot] }, (_, i) => (
            <li key={`${slot}-${i}`} className="flex gap-3">
              <span className="w-10 text-[var(--text-secondary)]">{slot}</span>
              <span className={bySlot.get(slot)?.[i] ? "" : "text-[var(--text-secondary)]"}>{bySlot.get(slot)?.[i] ?? "–"}</span>
            </li>
          )),
        )}
      </ul>
    </section>
  );
}

/* ----------------------------- board ----------------------------- */

function DraftBoard({ state }: { state: DraftState }) {
  const d = state.draft!;
  const rounds = Array.from({ length: d.rounds }, (_, i) => i + 1);
  return (
    <section className={cardCls}>
      <h2 className="mb-3 font-semibold">Draft board</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] table-fixed text-xs">
          <thead>
            <tr>
              <th className="w-10" />
              {d.order.map((t) => <th key={t.id} className="px-1 py-1 text-left font-medium"><span className="flex items-center gap-1.5"><TeamLogo name={t.name} src={t.logoUrl} size={20} /><span className="truncate">{t.name}</span></span></th>)}
            </tr>
          </thead>
          <tbody>
            {rounds.map((r) => {
              const inRound = state.picks.filter((p) => p.round === r);
              return (
                <tr key={r} className="border-t border-[var(--grid)]">
                  <td className="py-1 text-[var(--text-secondary)]">R{r}</td>
                  {d.order.map((t) => {
                    const p = inRound.find((x) => x.originalTeamId === t.id);
                    const current = p && state.currentPick?.overall === p.overall;
                    return (
                      <td key={t.id} className={`px-1 py-1 align-top ${current ? "rounded bg-[var(--series-1)]/15" : ""}`}>
                        {p?.playerName ? (
                          <span title={p.auto ? "Autopick" : ""}>
                            <span className="block truncate">{p.playerName}</span>
                            <span className="text-[var(--text-secondary)]">{p.playerPosition} · {p.playerTeam ?? "–"}{p.auto ? " · auto" : ""}</span>
                          </span>
                        ) : (
                          <span className="text-[var(--text-secondary)]">{current ? "On the clock" : `#${p?.overall ?? ""}`}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ----------------------------- setup ----------------------------- */

function DraftSetup({ state, base, onSaved, onStart, busy, error }: { state: DraftState; base: string; onSaved: () => Promise<void>; onStart: () => void; busy: boolean; error: string | null }) {
  const saved = state.draft;
  const teamName = new Map(state.teams.map((t) => [t.id, t.name]));
  const initialOrder = saved ? [...saved.order.map((t) => t.id), ...state.teams.map((t) => t.id).filter((id) => !saved.order.some((o) => o.id === id))] : state.teams.map((t) => t.id);
  const [order, setOrder] = useState(initialOrder);
  const [rounds, setRounds] = useState(saved?.rounds ?? state.maxRounds);
  const [clock, setClock] = useState<string>(saved ? String(saved.pickSeconds ?? "none") : "90");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!state.isCommissioner) {
    return (
      <div className={cardCls}>
        <p className="font-semibold">The draft hasn&apos;t started yet.</p>
        {saved ? (
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {saved.rounds} rounds · {PICK_CLOCKS.find((c) => c.value === saved.pickSeconds)?.label ?? "No clock"} per pick. Order: {saved.order.map((t) => t.name).join(", ")}. This page updates when the commissioner starts it.
          </p>
        ) : (
          <p className="mt-1 text-sm text-[var(--text-secondary)]">The commissioner hasn&apos;t set it up yet.</p>
        )}
      </div>
    );
  }

  const move = (i: number, dir: -1 | 1) => {
    const next = [...order];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j]!, next[i]!];
    setOrder(next);
  };
  const save = async (o: string[] | "random") => {
    setErr(null);
    setMsg(null);
    const res = await fetch(base, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ rounds, pickSeconds: clock === "none" ? null : Number(clock), order: o }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return setErr(j.error ?? "Couldn't save."), false;
    await onSaved();
    setMsg("Saved.");
    return true;
  };

  return (
    <div className={`${cardCls} space-y-4`}>
      <h2 className="font-semibold">Set up the draft</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Rounds (max {state.maxRounds})
          <input type="number" min={1} max={state.maxRounds} value={rounds} onChange={(e) => setRounds(Number(e.target.value))} className={`${inputCls} num`} />
        </label>
        <label className="text-sm">
          Time per pick
          <select value={clock} onChange={(e) => setClock(e.target.value)} className={inputCls}>
            {PICK_CLOCKS.map((c) => <option key={String(c.value)} value={c.value === null ? "none" : c.value}>{c.label}</option>)}
          </select>
        </label>
      </div>
      <div>
        <div className="mb-2 flex items-center gap-3">
          <span className="text-sm font-medium">Draft order (round 1)</span>
          <button type="button" onClick={async () => { if (await save("random")) location.reload(); }} className="text-xs underline">Randomize</button>
        </div>
        <ol className="space-y-1 text-sm">
          {order.map((id, i) => (
            <li key={id} className="flex items-center gap-2">
              <span className="num w-6 text-[var(--text-secondary)]">{i + 1}</span>
              <span className="flex-1">{teamName.get(id)}</span>
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="px-1 disabled:opacity-30" aria-label="Move up">↑</button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === order.length - 1} className="px-1 disabled:opacity-30" aria-label="Move down">↓</button>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-xs text-[var(--text-secondary)]">Snake format: the order reverses every round. Teams that join later are added to the end.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => save(order)} className={btnCls}>Save setup</button>
        <button
          type="button"
          disabled={busy || state.teams.length < 2}
          onClick={async () => { if ((await save(order)) && confirm("Start the draft now? Everyone's clock starts right away.")) onStart(); }}
          className={primaryBtnCls}
        >
          Start draft
        </button>
        {msg && <span className="text-sm text-[var(--text-secondary)]">{msg}</span>}
      </div>
      {state.teams.length < 2 && <p className="text-sm text-[var(--text-secondary)]">Invite at least one friend before starting.</p>}
      <FormError error={err ?? error} />
    </div>
  );
}

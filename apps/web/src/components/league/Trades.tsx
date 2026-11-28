"use client";
import type { TradesOverview } from "@nhl/league";
import { evaluateTrade, positionLabel, type TradeValuePlayer } from "@nhl/league/rules";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { callApi } from "@/lib/client-api";
import { FormError, primaryBtnCls } from "../ui";

type Team = TradesOverview["teams"][number];
type Trade = TradesOverview["trades"][number];
type Evaluation = ReturnType<typeof evaluateTrade>;

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "Waiting for an answer", cls: "badge-warn" },
  review: { label: "Waiting for the commissioner", cls: "badge-warn" },
  completed: { label: "Completed", cls: "badge-win" },
  rejected: { label: "Rejected", cls: "badge-soft" },
  cancelled: { label: "Cancelled", cls: "badge-soft" },
  vetoed: { label: "Vetoed", cls: "badge-live" },
  failed: { label: "Couldn't go through", cls: "badge-soft" },
};

/**
 * "Who wins": projected fantasy points for the rest of the season that each side receives
 * (points per game so far times NHL games left), with a share bar like the matchup page.
 */
export function WhoWins({ evaluation, left, right }: { evaluation: Evaluation; left: string; right: string }) {
  const a = evaluation.proposer.restOfSeason;
  const b = evaluation.receiver.restOfSeason;
  const share = a + b > 0 ? (100 * a) / (a + b) : 50;
  const verdict =
    evaluation.winner === "even"
      ? "About even"
      : evaluation.winner === "proposer" && left === "You" ? `You win by ${Math.abs(evaluation.diff).toFixed(0)} projected points` : `${evaluation.winner === "proposer" ? left : right} wins by ${Math.abs(evaluation.diff).toFixed(0)} projected points`;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span><span className="score text-2xl">{a.toFixed(0)}</span> <span className="text-[var(--text-secondary)]">{left === "You" ? "You get" : `${left} gets`}</span></span>
        <span className="text-right"><span className="text-[var(--text-secondary)]">{right} gets</span> <span className="score text-2xl">{b.toFixed(0)}</span></span>
      </div>
      <div className="mt-2 flex h-2 gap-[3px] overflow-hidden rounded-full bg-[var(--surface-3)]" aria-hidden>
        <span className="rounded-full bg-[var(--action)]" style={{ width: `${share}%` }} />
        <span className="flex-1 rounded-full bg-[var(--text-muted)]" />
      </div>
      <p className="mt-2 text-sm font-semibold">{verdict}</p>
      <p className="text-xs text-[var(--text-secondary)]">Projected rest-of-season fantasy points: each player&rsquo;s points per game so far times their NHL team&rsquo;s games left. Season points so far: {evaluation.proposer.fpts.toFixed(0)} vs {evaluation.receiver.fpts.toFixed(0)}.</p>
    </div>
  );
}

function PlayerList({ players }: { players: (TradeValuePlayer & { nhlTeam?: string | null })[] }) {
  if (!players.length) return <p className="text-sm text-[var(--text-secondary)]">Nobody</p>;
  return (
    <ul className="space-y-1 text-sm">
      {players.map((p) => (
        <li key={p.playerId} className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate">
            <Link href={`/players/${p.playerId}`} className="font-semibold hover:underline">{p.name}</Link>{" "}
            <span className="text-xs text-[var(--text-secondary)]">{positionLabel(p.position)}{p.nhlTeam ? `, ${p.nhlTeam}` : ""}</span>
          </span>
          <span className="num shrink-0 text-xs text-[var(--text-secondary)]" title="Fantasy points per game, NHL games left">{p.fptsPerGame.toFixed(2)}/gm · {p.gamesLeft} left</span>
        </li>
      ))}
    </ul>
  );
}

/** One offer or completed trade, with the actions the viewer may take. */
export function TradeCard({ trade, leagueId }: { trade: Trade; leagueId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const act = async (action: string) => {
    setBusy(action);
    setError(null);
    try {
      await callApi(`/api/leagues/${leagueId}/trades/${trade.id}`, { method: "POST", body: { action, note: note || undefined } });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const st = STATUS[trade.status] ?? { label: trade.status, cls: "badge-soft" };
  const ev = trade.evaluation;
  const withNames = (side: typeof ev.proposer, items: Trade["toProposer"]) => side.players.map((p) => ({ ...p, nhlTeam: items.find((i) => i.playerId === p.playerId)?.nhlTeam ?? null }));
  return (
    <article className="panel space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg font-bold">
          <Link href={`/leagues/${leagueId}/teams/${trade.proposer.id}`} className="hover:underline">{trade.proposer.name}</Link>
          <span className="mx-2 text-[var(--text-muted)]">⇄</span>
          <Link href={`/leagues/${leagueId}/teams/${trade.receiver.id}`} className="hover:underline">{trade.receiver.name}</Link>
        </h3>
        <span className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          {new Date(trade.resolvedAt ?? trade.createdAt).toLocaleDateString([], { month: "short", day: "numeric" })}
          <span className={`badge ${st.cls}`}>{st.label}</span>
        </span>
      </div>
      {trade.message && <p className="text-sm italic">&ldquo;{trade.message}&rdquo;</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="stat-label mb-1">{trade.proposer.name} gets</p>
          <PlayerList players={withNames(ev.proposer, trade.toProposer)} />
          {trade.drops.length > 0 && <p className="mt-1 text-xs text-[var(--text-secondary)]">and drops {trade.drops.map((d) => d.name).join(", ")}</p>}
        </div>
        <div>
          <p className="stat-label mb-1">{trade.receiver.name} gets</p>
          <PlayerList players={withNames(ev.receiver, trade.toReceiver)} />
        </div>
      </div>
      <WhoWins evaluation={ev} left={trade.proposer.name} right={trade.receiver.name} />
      {trade.note && <p className="notice text-sm">{trade.note}</p>}
      {(trade.canRespond || trade.canCancel || trade.canReview) && (
        <div className="flex flex-wrap items-center gap-2">
          {trade.canRespond && (
            <>
              <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => act("accept")}>{busy === "accept" ? "Working…" : "Accept trade"}</button>
              <button className="btn btn-sm" disabled={!!busy} onClick={() => act("reject")}>Reject</button>
            </>
          )}
          {trade.canCancel && <button className="btn btn-sm" disabled={!!busy} onClick={() => act("cancel")}>Cancel offer</button>}
          {trade.canReview && (
            <>
              <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => act("approve")}>{busy === "approve" ? "Working…" : "Approve"}</button>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason for a veto (optional)" className="ctl w-56" />
              <button className="btn btn-danger btn-sm" disabled={!!busy} onClick={() => act("veto")}>Veto</button>
            </>
          )}
        </div>
      )}
      <FormError error={error} />
    </article>
  );
}

function PickList({ title, players, picked, toggle, disabled }: { title: string; players: TradeValuePlayer[]; picked: Set<number>; toggle: (id: number) => void; disabled?: Set<number> }) {
  return (
    <fieldset>
      <legend className="stat-label mb-2">{title}</legend>
      <ul className="max-h-80 space-y-1 overflow-y-auto pr-1 text-sm">
        {[...players].sort((a, b) => b.fptsPerGame - a.fptsPerGame).map((p) => (
          <li key={p.playerId}>
            <label className={`flex cursor-pointer items-center justify-between gap-3 rounded-[10px] px-2 py-1.5 ${picked.has(p.playerId) ? "bg-[var(--action-soft)]" : "hover:bg-[var(--surface-2)]"} ${disabled?.has(p.playerId) ? "opacity-40" : ""}`}>
              <span className="flex min-w-0 items-center gap-2">
                <input type="checkbox" className="accent-[var(--action)]" checked={picked.has(p.playerId)} disabled={disabled?.has(p.playerId)} onChange={() => toggle(p.playerId)} />
                <span className="truncate font-medium">{p.name}</span>
                <span className="text-xs text-[var(--text-secondary)]">{positionLabel(p.position)}</span>
              </span>
              <span className="num shrink-0 text-xs text-[var(--text-secondary)]">{p.fptsPerGame.toFixed(2)}/gm · {p.gamesLeft} left</span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

/** Build an offer: pick a team, the players each way, optional drops, and see who wins before sending. */
export function TradeBuilder({ leagueId, teams, myTeamId, initialWith }: { leagueId: string; teams: Team[]; myTeamId: string; initialWith?: string | null }) {
  const router = useRouter();
  const others = teams.filter((t) => t.id !== myTeamId);
  const mine = teams.find((t) => t.id === myTeamId)!;
  const [withId, setWithId] = useState(others.some((t) => t.id === initialWith) ? initialWith! : (others[0]?.id ?? ""));
  const [give, setGive] = useState<Set<number>>(new Set());
  const [get, setGet] = useState<Set<number>>(new Set());
  const [drops, setDrops] = useState<Set<number>>(new Set());
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const them = others.find((t) => t.id === withId);
  const flip = (set: Set<number>, setter: (s: Set<number>) => void) => (id: number) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setter(next);
  };
  const evaluation = useMemo(
    () => evaluateTrade((them?.players ?? []).filter((p) => get.has(p.playerId)), mine.players.filter((p) => give.has(p.playerId))),
    [them, mine, give, get],
  );
  const extra = get.size - give.size - drops.size;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await callApi(`/api/leagues/${leagueId}/trades`, { method: "POST", body: { toTeamId: withId, give: [...give], get: [...get], drops: [...drops], message } });
      setGive(new Set());
      setGet(new Set());
      setDrops(new Set());
      setMessage("");
      setSent(true);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!them) return <p className="text-sm text-[var(--text-secondary)]">There are no other teams to trade with yet.</p>;
  return (
    <div className="space-y-4">
      <label className="flex flex-wrap items-center gap-2 text-sm">
        Trade with
        <select value={withId} onChange={(e) => { setWithId(e.target.value); setGet(new Set()); setSent(false); }} className="ctl w-auto">
          {others.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>
      <div className="grid gap-4 md:grid-cols-2">
        <PickList title={`You give (${mine.name})`} players={mine.players} picked={give} toggle={flip(give, setGive)} disabled={drops} />
        <PickList title={`You get (${them.name})`} players={them.players} picked={get} toggle={flip(get, setGet)} />
      </div>
      {extra > 0 && (
        <details className="panel" open>
          <summary className="cursor-pointer text-sm font-semibold">You&rsquo;d get {extra} more player{extra === 1 ? "" : "s"} than you send. Pick who to drop if your roster is full.</summary>
          <div className="mt-3">
            <PickList title="Drop (goes on waivers when the trade goes through)" players={mine.players.filter((p) => !give.has(p.playerId))} picked={drops} toggle={flip(drops, setDrops)} />
          </div>
        </details>
      )}
      {(give.size > 0 || get.size > 0) && (
        <section className="panel panel-blue">
          <h3 className="section-title mb-2">Who wins?</h3>
          <WhoWins evaluation={evaluation} left="You" right={them.name} />
        </section>
      )}
      <label className="block text-sm">
        Message (optional)
        <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={280} placeholder="Make your pitch" className="ctl w-full" />
      </label>
      <div className="flex items-center gap-3">
        <button className={primaryBtnCls} disabled={busy || give.size + get.size === 0} onClick={submit}>{busy ? "Sending…" : "Send offer"}</button>
        {sent && <span className="text-sm text-[var(--text-secondary)]">Offer sent. {them.name} can accept or reject it on this page.</span>}
      </div>
      <FormError error={error} />
    </div>
  );
}

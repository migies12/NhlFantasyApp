"use client";
import type { PlayerAvailability } from "@nhl/league";
import { injuryLabel, positionLabel } from "@nhl/league/rules";
import { useInjuries } from "../Injury";
import type { ScoringRules } from "@nhl/stats";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { callApi } from "@/lib/client-api";
import { GoalieExplorer, type GoalieRow } from "../GoalieExplorer";
import { SkaterExplorer, type PlayingMap, type SkaterRow } from "../SkaterExplorer";
import { btnCls, FormError, inputCls, primaryBtnCls } from "../ui";

type Mine = { playerId: number; name: string; position: string; slot: string | null };
const SHOW = ["Available", "Free agents", "On waivers", "All players"] as const;
type Show = (typeof SHOW)[number];
const HEALTH = ["Any health", "Healthy only", "Injured only"] as const;
type Health = (typeof HEALTH)[number];

/**
 * The league's Players tab: the same tables as the main Players page (league scoring), plus who has each
 * player, an availability filter, and Add / Claim with an optional drop. The server checks every move.
 */
export function LeaguePlayers({ leagueId, goalies, skaters, goalieRows, availability, myRoster, movesOpen, hasTeam, playing, filters, scoring, goaliesHref, skatersHref, initialPos }: {
  leagueId: string;
  goalies: boolean;
  skaters: SkaterRow[];
  goalieRows: GoalieRow[];
  availability: Record<number, PlayerAvailability>;
  myRoster: Mine[];
  movesOpen: boolean;
  hasTeam: boolean;
  playing: PlayingMap | null;
  filters: React.ReactNode;
  scoring: ScoringRules;
  goaliesHref: string;
  skatersHref: string;
  initialPos: string;
}) {
  const router = useRouter();
  const [show, setShow] = useState<Show>("Available");
  const injuries = useInjuries();
  const [health, setHealth] = useState<Health>("Any health");
  const [target, setTarget] = useState<{ playerId: number; name: string; position: string; kind: "waivers" | "free_agent" } | null>(null);
  const [drop, setDrop] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const avail = useCallback((id: number): PlayerAvailability => availability[id] ?? { kind: "free_agent" }, [availability]);
  const include = useCallback(
    (id: number) => {
      const k = avail(id).kind;
      if (health === "Healthy only" && injuries[id]) return false;
      if (health === "Injured only" && !injuries[id]) return false;
      return show === "All players" ? true : show === "Available" ? k !== "rostered" : show === "Free agents" ? k === "free_agent" : k === "waivers";
    },
    [avail, show, health, injuries],
  );
  const status = useMemo(
    () => ({
      header: "Status",
      cell: (r: { playerId: number; name: string; position: string }) => {
        const a = avail(r.playerId);
        return (
          <span className="flex items-center justify-between gap-3">
            <span className="text-[var(--ink-2)]">
              {a.kind === "free_agent" ? "Free agent" : a.kind === "waivers" ? `Waivers until ${new Date(a.clearsAt).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}` : a.teamName}
            </span>
            {movesOpen && hasTeam && a.kind !== "rostered" && (
              <button onClick={() => { setTarget({ ...r, kind: a.kind }); setDone(null); setError(null); }} className="btn btn-sm">
                {a.kind === "waivers" ? "Claim" : "Add"}
              </button>
            )}
          </span>
        );
      },
    }),
    [avail, movesOpen, hasTeam],
  );

  const submit = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      const claim = target.kind === "waivers";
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

  const controls = (
    <>
      {filters}
      <select value={show} onChange={(e) => setShow(e.target.value as Show)} className="ctl" aria-label="Show">
        {SHOW.map((s) => <option key={s}>{s}</option>)}
      </select>
      <select value={health} onChange={(e) => setHealth(e.target.value as Health)} className="ctl" aria-label="Injuries" title="Injury report: IR, out, day to day and suspended players">
        {HEALTH.map((s) => <option key={s}>{s}</option>)}
      </select>
    </>
  );

  return (
    <div className="space-y-3">
      {!movesOpen && <p className="text-sm text-[var(--ink-2)]">Adds, drops and waiver claims open once the draft is complete.</p>}
      {done && <p className="text-sm" role="status">{done}</p>}
      {target && (
        <div className="notice" role="dialog" aria-label="Confirm move">
          <p className="mb-2 font-semibold">{target.kind === "waivers" ? "Claim" : "Add"} {target.name} ({positionLabel(target.position)})</p>
          <label className="block text-sm">
            Drop a player (needed if your roster has no spot for this position)
            <select value={drop} onChange={(e) => setDrop(e.target.value)} className={inputCls}>
              <option value="">Don&apos;t drop anyone</option>
              {myRoster.map((p) => <option key={p.playerId} value={p.playerId}>{p.name} ({positionLabel(p.position)}{p.slot ? `, ${p.slot}` : ""}){injuries[p.playerId] ? `, ${injuryLabel(injuries[p.playerId]!.status).tag}` : ""}</option>)}
            </select>
          </label>
          <div className="mt-3 flex gap-2">
            <button disabled={busy} onClick={submit} className={primaryBtnCls}>{busy ? "Working…" : target.kind === "waivers" ? "Submit claim" : "Add player"}</button>
            <button onClick={() => { setTarget(null); setError(null); }} className={btnCls}>Cancel</button>
          </div>
          <FormError error={error} />
        </div>
      )}
      {goalies ? (
        <GoalieExplorer rows={goalieRows} skatersHref={skatersHref} filters={controls} playing={playing} scoring={scoring} include={include} status={status} />
      ) : (
        <SkaterExplorer rows={skaters} goaliesHref={goaliesHref} initialPos={initialPos} filters={controls} playing={playing} scoring={scoring} include={include} status={status} />
      )}
    </div>
  );
}

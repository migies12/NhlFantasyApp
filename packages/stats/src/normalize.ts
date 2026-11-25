import type { Play, PlayByPlayResponse } from "@nhl/api";
import { gameSeconds } from "@nhl/api";
import { parseSituationCode } from "./strength";
import type { EventType, GameEvent } from "./types";

const TYPE_MAP: Record<string, EventType> = {
  goal: "goal",
  "shot-on-goal": "shot-on-goal",
  "missed-shot": "missed-shot",
  "blocked-shot": "blocked-shot",
  hit: "hit",
  giveaway: "giveaway",
  takeaway: "takeaway",
  faceoff: "faceoff",
  penalty: "penalty",
};

/** Net is at x = ±89 ft on the NHL rink. */
const NET_X = 89;

export function shotGeometry(
  play: Play,
  shooterIsHome: boolean,
): { distance: number; angle: number } | null {
  const x = play.details?.xCoord;
  const y = play.details?.yCoord;
  if (x == null || y == null || !play.homeTeamDefendingSide) return null;
  // The team attacks the net on the side it is NOT defending.
  const homeAttacksRight = play.homeTeamDefendingSide === "left";
  const attacksRight = shooterIsHome ? homeAttacksRight : !homeAttacksRight;
  const netX = attacksRight ? NET_X : -NET_X;
  const dx = Math.abs(netX - x);
  const distance = Math.hypot(dx, y);
  const angle = (Math.atan2(Math.abs(y), dx) * 180) / Math.PI;
  return { distance: round1(distance), angle: round1(angle) };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function primaryPlayer(p: Play): number | null {
  const d = p.details ?? {};
  return (
    d.scoringPlayerId ??
    d.shootingPlayerId ??
    d.hittingPlayerId ??
    d.committedByPlayerId ??
    d.winningPlayerId ??
    d.playerId ??
    null
  );
}

function secondaryPlayers(p: Play): number[] {
  const d = p.details ?? {};
  return [d.assist1PlayerId, d.assist2PlayerId, d.hitteePlayerId, d.blockingPlayerId, d.losingPlayerId, d.drawnByPlayerId].filter(
    (v): v is number => typeof v === "number",
  );
}

export function normalizePlayByPlay(pbp: PlayByPlayResponse): GameEvent[] {
  const homeTeamId = pbp.homeTeam.id;
  const awayTeamId = pbp.awayTeam.id;
  const teamOf = new Map((pbp.rosterSpots ?? []).map((r) => [r.playerId, r.teamId]));
  return pbp.plays.map((p) => {
    const type = TYPE_MAP[p.typeDescKey] ?? "other";
    let teamId = p.details?.eventOwnerTeamId ?? null;
    // We credit blocked shots to the shooting team (Corsi convention). The live API (2026-27) already
    // sets eventOwnerTeamId to the shooter's team, but older data credited the blocker, so prefer the
    // shooter's roster team when we know it.
    if (type === "blocked-shot") {
      const shooter = p.details?.shootingPlayerId;
      teamId = (shooter != null ? teamOf.get(shooter) : undefined) ?? teamId;
    }
    const isShot = type === "goal" || type === "shot-on-goal" || type === "missed-shot" || type === "blocked-shot";
    const geo = isShot && teamId != null ? shotGeometry(p, teamId === homeTeamId) : null;
    return {
      gameId: pbp.id,
      eventId: p.eventId,
      period: p.periodDescriptor.number,
      t: gameSeconds(p.periodDescriptor.number, p.timeInPeriod),
      type,
      rawType: p.typeDescKey,
      teamId,
      homeTeamId,
      awayTeamId,
      situation: parseSituationCode(p.situationCode),
      x: p.details?.xCoord ?? null,
      y: p.details?.yCoord ?? null,
      shotDistance: geo?.distance ?? null,
      shotAngle: geo?.angle ?? null,
      shotType: p.details?.shotType ?? null,
      playerId: primaryPlayer(p),
      secondaryPlayerIds: secondaryPlayers(p),
      goalieId: p.details?.goalieInNetId ?? null,
    };
  });
}

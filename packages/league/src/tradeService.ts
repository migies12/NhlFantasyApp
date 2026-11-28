/**
 * Trades: propose, accept or reject, cancel, commissioner review, and the "who wins" comparison.
 * A trade runs inside one transaction that locks the league row, like every other roster move,
 * and re-checks that every player is still where the offer expects and that both rosters fit.
 */
import { positionMap, withEligibility } from "./eligibilityService";
import { fantasyTeams, games, leagueActivity, leagueMembers, leagues, players, rosterEntries, teams as nhlTeams, tradeItems, trades } from "@nhl/db";
import { and, asc, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { rankedPlayerPool } from "./draftService";
import { LeagueError } from "./errors";
import { nhlToday } from "./lineupService";
import type { LeagueRole } from "./permissions";
import type { AnyDb } from "./service";
import { readSettings } from "./settings";
import { evaluateTrade, parseTradeProposal, rosterFits, type TradeValuePlayer } from "./trades";
import { release } from "./transactions";

type Tx = Parameters<Parameters<AnyDb["transaction"]>[0]>[0];
type Q = AnyDb | Tx;

async function membership(db: Q, leagueId: string, userId: string) {
  const [m] = await db.select({ role: leagueMembers.role }).from(leagueMembers).where(and(eq(leagueMembers.leagueId, leagueId), eq(leagueMembers.userId, userId)));
  if (!m) throw new LeagueError("not_found", "League not found.");
  const [team] = await db.select().from(fantasyTeams).where(and(eq(fantasyTeams.leagueId, leagueId), eq(fantasyTeams.managerUserId, userId)));
  return { role: m.role as LeagueRole, team: team ?? null };
}

async function loadTrade(db: Q, tradeId: string, userId: string) {
  const [t] = await db.select().from(trades).where(eq(trades.id, tradeId));
  if (!t) throw new LeagueError("not_found", "Trade not found.");
  const m = await membership(db, t.leagueId, userId);
  return { trade: t, ...m };
}

/** Active roster (players and positions) of a team. */
async function activeRoster(db: Q, teamId: string) {
  return db
    .select({ entryId: rosterEntries.id, playerId: rosterEntries.playerId, position: players.position, nhlTeamId: players.currentTeamId, name: sql<string>`${players.firstName} || ' ' || ${players.lastName}` })
    .from(rosterEntries)
    .innerJoin(players, eq(players.id, rosterEntries.playerId))
    .where(and(eq(rosterEntries.teamId, teamId), isNull(rosterEntries.releasedAt)))
    .orderBy(asc(rosterEntries.acquiredAt), asc(rosterEntries.id));
}

/** NHL team ids whose game today has started: their players can't change fantasy teams until tomorrow. */
async function teamsInProgress(db: Q, now: Date) {
  const rows = await db
    .select({ home: games.homeTeamId, away: games.awayTeamId, state: games.state, start: games.startTimeUtc })
    .from(games)
    .where(eq(games.gameDate, nhlToday(now)));
  const out = new Set<number>();
  for (const g of rows) {
    if (!["FUT", "PRE"].includes(g.state) || (g.start && g.start.getTime() <= now.getTime())) out.add(g.home).add(g.away);
  }
  return out;
}

type Items = { fromTeamId: string; playerId: number; kind: string }[];

/** Why the trade can't run right now, or null. Checks ownership, game locks and that both rosters fit. */
async function tradeProblem(db: Q, trade: typeof trades.$inferSelect, items: Items, slots: ReturnType<typeof readSettings>["roster"], now: Date, elig: Map<number, string>) {
  const sides = [trade.proposerTeamId, trade.receiverTeamId];
  const withElig = (rows: Awaited<ReturnType<typeof activeRoster>>) => rows.map((p) => ({ ...p, position: elig.get(p.playerId) ?? p.position }));
  const rosters = new Map(await Promise.all(sides.map(async (id) => [id, withElig(await activeRoster(db, id))] as const)));
  const started = await teamsInProgress(db, now);
  for (const it of items) {
    const r = rosters.get(it.fromTeamId)!.find((p) => p.playerId === it.playerId);
    if (!r) return "A player in this trade is no longer on the same team.";
    if (it.kind === "move" && r.nhlTeamId != null && started.has(r.nhlTeamId)) return `${r.name}'s game today has started. Try again tomorrow.`;
  }
  for (const id of sides) {
    const other = id === trade.proposerTeamId ? trade.receiverTeamId : trade.proposerTeamId;
    const leaving = new Set(items.filter((i) => i.fromTeamId === id).map((i) => i.playerId));
    const keep = rosters.get(id)!.filter((p) => !leaving.has(p.playerId)).map((p) => p.position);
    const incoming = items.filter((i) => i.kind === "move" && i.fromTeamId === other).map((i) => rosters.get(other)!.find((p) => p.playerId === i.playerId)!.position);
    if (!rosterFits(slots, keep, incoming)) {
      const [t] = await db.select({ name: fantasyTeams.name }).from(fantasyTeams).where(eq(fantasyTeams.id, id));
      return id === trade.proposerTeamId
        ? `${t?.name ?? "The proposing team"} wouldn't have room for everyone. Add a player to drop.`
        : `${t?.name ?? "The other team"} wouldn't have room for everyone. They'd need to drop a player before this trade can work.`;
    }
  }
  return null;
}

/** Moves the players and records it. Other pending offers that include a moved player fail. */
async function execute(tx: Tx, league: { id: string; settings: ReturnType<typeof readSettings> }, trade: typeof trades.$inferSelect, items: Items, actorUserId: string, now: Date) {
  for (const d of items.filter((i) => i.kind === "drop")) await release(tx, league, d.fromTeamId, d.playerId, actorUserId, now);
  const moves = items.filter((i) => i.kind === "move");
  for (const m of moves) {
    const to = m.fromTeamId === trade.proposerTeamId ? trade.receiverTeamId : trade.proposerTeamId;
    await tx.update(rosterEntries).set({ releasedAt: now }).where(and(eq(rosterEntries.teamId, m.fromTeamId), eq(rosterEntries.playerId, m.playerId), isNull(rosterEntries.releasedAt)));
    await tx.insert(rosterEntries).values({ leagueId: league.id, teamId: to, playerId: m.playerId, acquiredVia: "trade", acquiredAt: now });
  }
  await tx.update(trades).set({ status: "completed", resolvedAt: now }).where(eq(trades.id, trade.id));
  await tx.insert(leagueActivity).values({
    leagueId: league.id,
    actorUserId,
    type: "trade.complete",
    payload: { tradeId: trade.id, proposerTeamId: trade.proposerTeamId, receiverTeamId: trade.receiverTeamId, moves: moves.map((m) => ({ playerId: m.playerId, from: m.fromTeamId })) },
  });
  const moved = [...moves, ...items.filter((i) => i.kind === "drop")].map((m) => m.playerId);
  const clash = await tx
    .selectDistinct({ id: trades.id })
    .from(trades)
    .innerJoin(tradeItems, eq(tradeItems.tradeId, trades.id))
    .where(and(eq(trades.leagueId, league.id), inArray(trades.status, ["pending", "review"]), inArray(tradeItems.playerId, moved)));
  if (clash.length) {
    await tx.update(trades).set({ status: "failed", note: "A player in it was traded in another deal.", resolvedAt: now }).where(inArray(trades.id, clash.map((c) => c.id)));
  }
}

async function lockActive(tx: Tx, leagueId: string) {
  const [l] = await tx.select().from(leagues).where(eq(leagues.id, leagueId)).for("update");
  if (!l) throw new LeagueError("not_found", "League not found.");
  if (l.status !== "active") throw new LeagueError("invalid_input", "Trades open once the draft is complete and close when the season ends.");
  return { ...l, settings: readSettings(l.settings) };
}

const itemsOf = (tx: Q, tradeId: string) => tx.select({ fromTeamId: tradeItems.fromTeamId, playerId: tradeItems.playerId, kind: tradeItems.kind }).from(tradeItems).where(eq(tradeItems.tradeId, tradeId));

/* ----------------------------- use cases ----------------------------- */

export async function proposeTrade(db: AnyDb, leagueId: string, userId: string, input: Record<string, unknown>, now = new Date()) {
  const p = parseTradeProposal(input);
  const { team } = await membership(db, leagueId, userId);
  if (!team) throw new LeagueError("forbidden", "You don't manage a team in this league.");
  if (p.toTeamId === team.id) throw new LeagueError("invalid_input", "Pick another team to trade with.");
  const elig = await positionMap(db);
  return db.transaction(async (tx) => {
    const league = await lockActive(tx, leagueId);
    const [other] = await tx.select().from(fantasyTeams).where(and(eq(fantasyTeams.id, p.toTeamId), eq(fantasyTeams.leagueId, leagueId)));
    if (!other) throw new LeagueError("invalid_input", "That team isn't in this league.");
    if (!other.managerUserId) throw new LeagueError("invalid_input", "That team has no manager to answer the offer.");
    const id = crypto.randomUUID();
    const trade = { id, leagueId, proposerTeamId: team.id, receiverTeamId: other.id, status: "pending", message: p.message, note: null, createdBy: userId, createdAt: now, respondedAt: null, resolvedAt: null };
    const items: Items = [
      ...p.give.map((playerId) => ({ fromTeamId: team.id, playerId, kind: "move" })),
      ...p.get.map((playerId) => ({ fromTeamId: other.id, playerId, kind: "move" })),
      ...p.drops.map((playerId) => ({ fromTeamId: team.id, playerId, kind: "drop" })),
    ];
    const problem = await tradeProblem(tx, trade, items, league.settings.roster, now, elig);
    // Game locks only matter when the trade runs, so they don't block an offer.
    if (problem && !problem.includes("game today")) throw new LeagueError("invalid_input", problem);
    await tx.insert(trades).values(trade);
    await tx.insert(tradeItems).values(items.map((i) => ({ ...i, tradeId: id })));
    await tx.insert(leagueActivity).values({ leagueId, actorUserId: userId, type: "trade.propose", payload: { tradeId: id, toTeamId: other.id } });
    return { id };
  });
}

/** The receiving manager accepts (runs it, or sends it to the commissioner) or rejects. */
export async function respondToTrade(db: AnyDb, tradeId: string, userId: string, action: "accept" | "reject", now = new Date()) {
  const { trade, team } = await loadTrade(db, tradeId, userId);
  if (team?.id !== trade.receiverTeamId) throw new LeagueError("forbidden", "Only the team receiving the offer can answer it.");
  const elig = await positionMap(db);
  const failure = await db.transaction(async (tx) => {
    const league = await lockActive(tx, trade.leagueId);
    const [t] = await tx.select().from(trades).where(eq(trades.id, tradeId)).for("update");
    if (t!.status !== "pending") throw new LeagueError("invalid_input", "This offer was already answered.");
    if (action === "reject") {
      await tx.update(trades).set({ status: "rejected", respondedAt: now, resolvedAt: now }).where(eq(trades.id, tradeId));
      await tx.insert(leagueActivity).values({ leagueId: trade.leagueId, actorUserId: userId, type: "trade.reject", payload: { tradeId } });
      return null;
    }
    const items = await itemsOf(tx, tradeId);
    const problem = await tradeProblem(tx, t!, items, league.settings.roster, now, elig);
    if (problem) return problem;
    await tx.update(trades).set({ respondedAt: now }).where(eq(trades.id, tradeId));
    if (league.settings.trades.review === "commissioner") {
      await tx.update(trades).set({ status: "review" }).where(eq(trades.id, tradeId));
      await tx.insert(leagueActivity).values({ leagueId: trade.leagueId, actorUserId: userId, type: "trade.accept", payload: { tradeId, review: true } });
    } else {
      await execute(tx, league, t!, items, userId, now);
    }
    return null;
  });
  // A lock just means "not today": the offer stays open. Anything else ends it.
  if (failure && !failure.includes("game today")) {
    await db.update(trades).set({ status: "failed", note: failure, resolvedAt: now }).where(eq(trades.id, tradeId));
  }
  if (failure) throw new LeagueError("invalid_input", failure);
}

/** The commissioner approves (runs it) or vetoes a trade both managers accepted. */
export async function reviewTrade(db: AnyDb, tradeId: string, userId: string, action: "approve" | "veto", note: string | null = null, now = new Date()) {
  const { trade, role } = await loadTrade(db, tradeId, userId);
  if (role !== "commissioner") throw new LeagueError("forbidden", "Only the commissioner reviews trades.");
  const elig = await positionMap(db);
  const failure = await db.transaction(async (tx) => {
    const league = await lockActive(tx, trade.leagueId);
    const [t] = await tx.select().from(trades).where(eq(trades.id, tradeId)).for("update");
    if (t!.status !== "review") throw new LeagueError("invalid_input", "This trade isn't waiting for review.");
    if (action === "veto") {
      await tx.update(trades).set({ status: "vetoed", note: note?.trim().slice(0, 280) || null, resolvedAt: now }).where(eq(trades.id, tradeId));
      await tx.insert(leagueActivity).values({ leagueId: trade.leagueId, actorUserId: userId, type: "trade.veto", payload: { tradeId } });
      return null;
    }
    const items = await itemsOf(tx, tradeId);
    const problem = await tradeProblem(tx, t!, items, league.settings.roster, now, elig);
    if (problem) return problem;
    await execute(tx, league, t!, items, userId, now);
    return null;
  });
  if (failure && !failure.includes("game today")) {
    await db.update(trades).set({ status: "failed", note: failure, resolvedAt: now }).where(eq(trades.id, tradeId));
  }
  if (failure) throw new LeagueError("invalid_input", failure);
}

/** The proposer withdraws an offer that hasn't been answered. */
export async function cancelTrade(db: AnyDb, tradeId: string, userId: string, now = new Date()) {
  const { trade, team } = await loadTrade(db, tradeId, userId);
  if (team?.id !== trade.proposerTeamId) throw new LeagueError("forbidden", "Only the team that made the offer can cancel it.");
  if (trade.status !== "pending") throw new LeagueError("invalid_input", "This offer was already answered.");
  await db.update(trades).set({ status: "cancelled", resolvedAt: now }).where(eq(trades.id, tradeId));
}

/* ----------------------------- reading ----------------------------- */

/** Games each NHL team has left this regular season, from today on. */
async function gamesLeftByTeam(db: Q, season: number, today: string) {
  const rows = await db
    .select({ home: games.homeTeamId, away: games.awayTeamId })
    .from(games)
    .where(and(eq(games.season, season), eq(games.gameType, 2), gte(games.gameDate, today)));
  const out = new Map<number, number>();
  for (const g of rows) {
    out.set(g.home, (out.get(g.home) ?? 0) + 1);
    out.set(g.away, (out.get(g.away) ?? 0) + 1);
  }
  return out;
}

/** Value numbers for players: season fantasy points with this league's scoring and NHL games left. */
async function valueLookup(db: AnyDb, league: { id: string; season: number }, now: Date) {
  const [pool, left] = await Promise.all([rankedPlayerPool(db, league.id, now), gamesLeftByTeam(db, league.season, nhlToday(now))]);
  const byId = new Map(pool.map((p) => [p.playerId, p]));
  return (p: { playerId: number; name: string; position: string; nhlTeamId: number | null }): TradeValuePlayer => {
    const v = byId.get(p.playerId);
    return { playerId: p.playerId, name: p.name, position: p.position, fpts: v?.fpts ?? 0, fptsPerGame: v?.fptsPerGame ?? 0, gamesLeft: p.nhlTeamId ? (left.get(p.nhlTeamId) ?? 0) : 0 };
  };
}

/**
 * Everything the Trades page needs: offers involving the viewer (and all of them for the commissioner),
 * recent completed trades in the league, and rosters with value numbers for building an offer.
 */
export async function tradesOverview(db: AnyDb, leagueId: string, userId: string, now = new Date()) {
  const { role, team } = await membership(db, leagueId, userId);
  const [l] = await db.select().from(leagues).where(eq(leagues.id, leagueId));
  const league = { ...l!, settings: readSettings(l!.settings) };
  const value = await valueLookup(db, league, now);
  const teamRows = await db.select({ id: fantasyTeams.id, name: fantasyTeams.name, managerUserId: fantasyTeams.managerUserId }).from(fantasyTeams).where(eq(fantasyTeams.leagueId, leagueId)).orderBy(asc(fantasyTeams.name));
  const teamName = new Map(teamRows.map((t) => [t.id, t.name]));
  const rosters = await Promise.all(
    teamRows.map(async (t) => ({
      id: t.id,
      name: t.name,
      mine: t.id === team?.id,
      players: (await withEligibility(db, await activeRoster(db, t.id))).map((p) => value(p)),
    })),
  );

  const visible = await db
    .select()
    .from(trades)
    .where(
      and(
        eq(trades.leagueId, leagueId),
        or(
          eq(trades.status, "completed"),
          role === "commissioner" ? sql`true` : sql`false`,
          team ? or(eq(trades.proposerTeamId, team.id), eq(trades.receiverTeamId, team.id)) : sql`false`,
        ),
      ),
    )
    .orderBy(desc(trades.createdAt))
    .limit(50);
  const allItems = visible.length
    ? await db
        .select({ tradeId: tradeItems.tradeId, fromTeamId: tradeItems.fromTeamId, playerId: tradeItems.playerId, kind: tradeItems.kind, name: sql<string>`${players.firstName} || ' ' || ${players.lastName}`, position: players.position, nhlTeamId: players.currentTeamId, nhlTeam: nhlTeams.abbrev })
        .from(tradeItems)
        .innerJoin(players, eq(players.id, tradeItems.playerId))
        .leftJoin(nhlTeams, eq(nhlTeams.id, players.currentTeamId))
        .where(inArray(tradeItems.tradeId, visible.map((t) => t.id)))
    : [];
  const list = visible.map((t) => {
    const items = allItems.filter((i) => i.tradeId === t.id);
    const toProposer = items.filter((i) => i.kind === "move" && i.fromTeamId === t.receiverTeamId);
    const toReceiver = items.filter((i) => i.kind === "move" && i.fromTeamId === t.proposerTeamId);
    return {
      id: t.id,
      status: t.status,
      message: t.message,
      note: t.note,
      createdAt: t.createdAt.toISOString(),
      resolvedAt: t.resolvedAt?.toISOString() ?? null,
      proposer: { id: t.proposerTeamId, name: teamName.get(t.proposerTeamId) ?? "?" },
      receiver: { id: t.receiverTeamId, name: teamName.get(t.receiverTeamId) ?? "?" },
      toProposer: toProposer.map((i) => ({ ...i, nhlTeam: i.nhlTeam })),
      toReceiver: toReceiver.map((i) => ({ ...i, nhlTeam: i.nhlTeam })),
      drops: items.filter((i) => i.kind === "drop").map((i) => ({ playerId: i.playerId, name: i.name })),
      evaluation: evaluateTrade(toProposer.map(value), toReceiver.map(value)),
      canRespond: t.status === "pending" && team?.id === t.receiverTeamId,
      canCancel: t.status === "pending" && team?.id === t.proposerTeamId,
      canReview: t.status === "review" && role === "commissioner",
    };
  });
  return {
    leagueId,
    status: league.status,
    review: league.settings.trades.review,
    isCommissioner: role === "commissioner",
    myTeamId: team?.id ?? null,
    teams: rosters,
    trades: list,
  };
}
export type TradesOverview = Awaited<ReturnType<typeof tradesOverview>>;

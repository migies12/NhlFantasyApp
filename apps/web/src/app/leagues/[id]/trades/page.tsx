import { isLeagueError, tradesOverview } from "@nhl/league";
import { notFound } from "next/navigation";
import { TradeBuilder, TradeCard } from "@/components/league/Trades";
import { requireDb } from "@/lib/leagues";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function TradesPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ with?: string }> }) {
  const { id } = await params;
  const { with: withTeam } = await searchParams;
  const user = await requireUser(`/leagues/${id}/trades`);
  const o = await tradesOverview(requireDb(), id, user.id).catch((e) => {
    if (isLeagueError(e) && e.code === "not_found") notFound();
    throw e;
  });
  const open = o.trades.filter((t) => t.status === "pending" || t.status === "review");
  const done = o.trades.filter((t) => !(t.status === "pending" || t.status === "review"));
  const canTrade = o.status === "active" && !!o.myTeamId;
  return (
    <div className="max-w-5xl space-y-6">
      <header>
        <h1 className="page-title">Trades</h1>
        <p className="lede mt-2 text-sm">
          {o.review === "commissioner"
            ? "Trades go through once the other manager accepts and the commissioner approves."
            : "A trade goes through as soon as the other manager accepts."}{" "}
          A player whose NHL team has already played or started today can only move tomorrow.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="section-title">Open offers</h2>
        {open.length === 0 ? <p className="text-sm text-[var(--text-secondary)]">No open offers.</p> : open.map((t) => <TradeCard key={t.id} trade={t} leagueId={id} />)}
      </section>

      <section className="panel space-y-3">
        <h2 className="section-title">Propose a trade</h2>
        {canTrade ? (
          <TradeBuilder leagueId={id} teams={o.teams} myTeamId={o.myTeamId!} initialWith={withTeam ?? null} />
        ) : (
          <p className="text-sm text-[var(--text-secondary)]">
            {o.myTeamId ? "Trades open once the draft is complete and close when the season ends." : "You need a team in this league to trade."}
          </p>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="section-title">Recent trades</h2>
        {done.length === 0 ? <p className="text-sm text-[var(--text-secondary)]">No trades yet.</p> : done.map((t) => <TradeCard key={t.id} trade={t} leagueId={id} />)}
      </section>
    </div>
  );
}

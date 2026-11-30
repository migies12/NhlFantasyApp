import { isLeagueError, positionLabel, waiverOverview } from "@nhl/league";
import Link from "next/link";
import { InjuryTag } from "@/components/Injury";
import { NewsButton } from "@/components/PlayerNews";
import { notFound } from "next/navigation";
import { CancelClaimButton } from "@/components/league/LeagueMoveButtons";
import { cardCls } from "@/components/ui";
import { requireDb } from "@/lib/leagues";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { pending: "Pending", won: "Won", lost: "Lost", failed: "Failed", cancelled: "Cancelled" };
const when = (iso: string | Date) => new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default async function WaiversPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/leagues/${id}/waivers`);
  const o = await waiverOverview(requireDb(), id, user.id).catch((e) => {
    if (isLeagueError(e) && e.code === "not_found") notFound();
    throw e;
  });
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="page-title">Waivers</h1>
        <p className="text-sm text-[var(--ink-2)]">
          Dropped players stay on waivers for {o.periodDays} day{o.periodDays === 1 ? "" : "s"}. When they clear, the team highest in the order gets them and moves to the back.{" "}
          <Link href={`/leagues/${id}/players`} className="link">Find players</Link>
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <section className={cardCls}>
          <h2 className="section-title mb-2">Waiver order</h2>
          <ol className="space-y-1 text-sm">
            {o.order.map((t, i) => <li key={t.id} className={t.id === o.myTeamId ? "font-medium" : ""}><span className="num mr-2 text-[var(--ink-2)]">{i + 1}</span>{t.name}{t.id === o.myTeamId ? " (you)" : ""}</li>)}
          </ol>
        </section>
        <section className={cardCls}>
          <h2 className="section-title mb-2">On waivers now</h2>
          {o.open.length === 0 ? <p className="text-sm text-[var(--ink-2)]">Nobody.</p> : (
            <ul className="space-y-1 text-sm">
              {o.open.map((w) => <li key={w.playerId}>{w.name}<InjuryTag playerId={w.playerId} /><NewsButton playerId={w.playerId} name={w.name} /> <span className="text-[var(--ink-2)]">({positionLabel(w.position)}, {w.team ?? "–"}) clears {when(w.clearsAt)}</span></li>)}
            </ul>
          )}
        </section>
      </div>
      {o.myTeamId && (
        <section className={cardCls}>
          <h2 className="section-title mb-2">My claims</h2>
          {o.claims.length === 0 ? <p className="text-sm text-[var(--ink-2)]">No claims yet.</p> : (
            <table className="stat-table">
              <tbody>
                {o.claims.map((c) => (
                  <tr key={c.id}>
                    <td>{c.name}{c.dropName ? <span className="text-[var(--ink-2)]"> (drop {c.dropName})</span> : null}</td>
                    <td>{STATUS[c.status] ?? c.status}{c.note ? <span className="block text-xs text-[var(--ink-2)]">{c.note}</span> : null}</td>
                    <td className="text-[var(--ink-2)]">{when(c.createdAt)}</td>
                    <td className="text-right">{c.status === "pending" && <CancelClaimButton leagueId={id} claimId={c.id} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
      <section className={cardCls}>
        <h2 className="section-title mb-2">Recent moves</h2>
        {o.moves.length === 0 ? <p className="text-sm text-[var(--ink-2)]">No moves yet.</p> : (
          <ul className="space-y-1 text-sm">
            {o.moves.map((m, i) => (
              <li key={i}>
                <span className="text-[var(--ink-2)]">{when(m.at)} · </span>
                {m.team} {m.type === "roster.drop" ? "dropped" : m.type === "waiver.won" ? "claimed" : "added"} {m.player}
                {m.dropped && m.type !== "roster.drop" ? `, dropped ${m.dropped}` : ""}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

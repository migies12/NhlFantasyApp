import { isLeagueError, profilesFor, ROSTER_SLOTS, teamRoster, type RosterSlot } from "@nhl/league";
import { Avatar, TeamLogo } from "@/components/Avatar";
import { TeamBrandingEditor } from "@/components/league/TeamBrandingEditor";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DropButton } from "@/components/league/LeagueMoveButtons";
import { cardCls } from "@/components/ui";
import { requireDb } from "@/lib/leagues";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const VIA: Record<string, string> = { draft: "Draft", waiver: "Waivers", free_agent: "Free agent", trade: "Trade" };

export default async function TeamPage({ params }: { params: Promise<{ id: string; teamId: string }> }) {
  const { id, teamId } = await params;
  const user = await requireUser(`/leagues/${id}/teams/${teamId}`);
  const r = await teamRoster(requireDb(), teamId, user.id).catch((e) => {
    if (isLeagueError(e) && e.code === "not_found") notFound();
    throw e;
  });
  if (r.team.leagueId !== id) notFound();
  const manager = r.team.managerUserId ? (await profilesFor(requireDb(), [r.team.managerUserId])).get(r.team.managerUserId) ?? null : null;
  const canDrop = r.team.managerUserId === user.id && r.league.status === "active";
  const slots = (Object.keys(ROSTER_SLOTS) as RosterSlot[]).filter((s) => s !== "IR");
  const rows = slots.flatMap((slot) => {
    const inSlot = r.players.filter((p) => p.slot === slot);
    return Array.from({ length: r.league.roster[slot] }, (_, i) => ({ slot, player: inSlot[i] ?? null }));
  });
  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <Link href={`/leagues/${id}`} className="text-sm text-[var(--text-secondary)] hover:underline">← {r.league.name}</Link>
        <div className="mt-1 flex flex-wrap items-center gap-4">
          <TeamLogo name={r.team.name} abbrev={r.team.abbrev} src={r.team.logoUrl} accent={manager?.accentColor} size={64} />
          <div className="flex-1">
            <h1 className="text-2xl font-semibold tracking-tight">{r.team.name}{r.team.abbrev ? <span className="ml-2 text-base font-normal text-[var(--text-secondary)]">{r.team.abbrev}</span> : null}</h1>
            {r.team.motto && <p className="text-sm italic">&ldquo;{r.team.motto}&rdquo;</p>}
            {manager && (
              <p className="mt-1 flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                <Avatar name={manager.name} src={manager.imageUrl} accent={manager.accentColor} size={22} />
                {manager.name}
                {manager.favoriteTeam ? ` · ${manager.favoriteTeam.name} fan` : ""}
                {manager.tagline ? <span className="italic"> · &ldquo;{manager.tagline}&rdquo;</span> : null}
              </p>
            )}
          </div>
          {r.canEdit && <TeamBrandingEditor leagueId={id} team={r.team} accent={manager?.accentColor} />}
        </div>
      </div>
      <section className={cardCls}>
        {r.players.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No players yet. Rosters fill during the draft.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-[var(--text-secondary)]">
              <tr><th className="py-1 font-normal">Slot</th><th className="font-normal">Player</th><th className="font-normal">Pos</th><th className="font-normal">Team</th><th className="font-normal">Acquired</th><th /></tr>
            </thead>
            <tbody>
              {rows.map(({ slot, player }, i) => (
                <tr key={i} className="border-t border-[var(--grid)]">
                  <td className="py-1.5 text-[var(--text-secondary)]">{slot}</td>
                  {player ? (
                    <>
                      <td><Link href={`/players/${player.playerId}`} className="hover:underline">{player.name}</Link></td>
                      <td>{player.position}</td>
                      <td>{player.team ?? "–"}</td>
                      <td className="text-[var(--text-secondary)]">{VIA[player.acquiredVia] ?? player.acquiredVia}</td>
                      <td className="text-right">{canDrop && <DropButton leagueId={id} playerId={player.playerId} name={player.name} waiverDays={r.league.waiverDays} />}</td>
                    </>
                  ) : (
                    <td colSpan={5} className="text-[var(--text-secondary)]">Empty{canDrop ? <> · <Link href={`/leagues/${id}/players`} className="underline">find a player</Link></> : null}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

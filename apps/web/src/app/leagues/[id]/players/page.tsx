import { isLeagueError, leaguePlayers, teamRoster } from "@nhl/league";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PlayersBrowser } from "@/components/league/PlayersBrowser";
import { cardCls } from "@/components/ui";
import { requireDb } from "@/lib/leagues";
import { StatFilters } from "@/components/StatFilters";
import { readPlayingDay } from "@/lib/statWindow";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function LeaguePlayersPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const user = await requireUser(`/leagues/${id}/players`);
  const db = requireDb();
  const data = await leaguePlayers(db, id, user.id).catch((e) => {
    if (isLeagueError(e) && e.code === "not_found") notFound();
    throw e;
  });
  const day = await readPlayingDay(db, await searchParams);
  const mine = data.myTeamId ? (await teamRoster(db, data.myTeamId, user.id)).players : [];
  return (
    <div className="space-y-4">
      <div>
        <h1 className="page-title">Players</h1>
        <p className="text-sm text-[var(--text-secondary)]">Ranked by your league&apos;s scoring. <Link href={`/leagues/${id}/waivers`} className="underline">Waivers and recent moves</Link></p>
      </div>
      <section className={cardCls}>
        <PlayersBrowser
          leagueId={id}
          rows={data.players}
          myRoster={mine.map((p) => ({ playerId: p.playerId, name: p.name, position: p.position, slot: p.slot }))}
          movesOpen={data.movesOpen}
          hasTeam={!!data.myTeamId}
          playing={day?.games ?? null}
          filters={<StatFilters options={[]} value="season" day={day?.value ?? null} />}
        />
      </section>
    </div>
  );
}

import { NhlTeams } from "@/components/NhlTeams";
import { seasonParam } from "@/lib/db";

export const dynamic = "force-dynamic";

/** The league's "NHL teams" tab: the real-world team table, so it stays one click away inside a league. */
export default async function LeagueNhlTeamsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <NhlTeams season={seasonParam((await searchParams).season)} />;
}

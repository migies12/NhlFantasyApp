import { NhlTeams } from "@/components/NhlTeams";
import { seasonParam } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function TeamsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <NhlTeams season={seasonParam((await searchParams).season)} />;
}

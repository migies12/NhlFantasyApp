import { getLeagueView, isLeagueError } from "@nhl/league";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ScoringEditor } from "@/components/league/ScoringEditor";
import { SettingsForm } from "@/components/league/SettingsForm";
import { cardCls } from "@/components/ui";
import { requireDb } from "@/lib/leagues";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function LeagueSettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/leagues/${id}/settings`);
  const view = await getLeagueView(requireDb(), id, user.id).catch((e) => {
    if (isLeagueError(e) && e.code === "not_found") notFound();
    throw e;
  });
  const { league, permissions } = view;
  if (!permissions.editSettings) {
    return <p className="text-sm">Only the commissioner can change league settings. <Link href={`/leagues/${id}`} className="underline">Back to the league</Link></p>;
  }
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href={`/leagues/${id}`} className="text-sm text-[var(--text-secondary)] hover:underline">← {league.name}</Link>
        <h1 className="text-2xl font-semibold tracking-tight">League settings</h1>
      </div>
      <section className={cardCls}>
        <h2 className="mb-3 font-semibold">League</h2>
        <SettingsForm leagueId={id} name={league.name} settings={league.settings} teamCount={view.teams.length} />
      </section>
      <section className={cardCls}>
        <h2 className="mb-3 font-semibold">Scoring</h2>
        <ScoringEditor leagueId={id} rules={view.scoring?.rules ?? {}} inSetup={league.status === "setup"} />
      </section>
    </div>
  );
}

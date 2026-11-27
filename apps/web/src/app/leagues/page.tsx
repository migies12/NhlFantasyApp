import { listLeaguesForUser } from "@nhl/league";
import Link from "next/link";
import { CreateLeagueForm } from "@/components/league/CreateLeagueForm";
import { cardCls } from "@/components/ui";
import { seasonLabel } from "@/lib/db";
import { requireDb } from "@/lib/leagues";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function LeaguesPage() {
  const user = await requireUser("/leagues");
  const leagues = await listLeaguesForUser(requireDb(), user.id);
  return (
    <div className="max-w-3xl space-y-8">
      <section>
        <div className="mb-3 flex items-baseline justify-between gap-3"><h1 className="page-title">Your leagues</h1><Link href="/profile" className="link text-sm font-semibold">Edit your profile</Link></div>
        {leagues.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">You&apos;re not in a league yet. Create one below, or open an invite link a friend sent you.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {leagues.map((l) => (
              <li key={l.id}>
                <div className={`${cardCls} flex h-full flex-col gap-3`}>
                  <Link href={`/leagues/${l.id}`} className="group">
                    <div className="font-medium group-hover:text-[var(--blue)] group-hover:underline">{l.name}</div>
                    <div className="text-sm text-[var(--text-secondary)]">
                      {seasonLabel(l.season)} · {l.teams}/{l.maxTeams} teams{l.role === "commissioner" ? " · Commissioner" : ""}
                    </div>
                  </Link>
                  <div className="mt-auto flex flex-wrap gap-2">
                    {l.myTeam && <Link href={`/leagues/${l.id}/teams/${l.myTeam.id}`} className="btn btn-primary btn-sm">My team</Link>}
                    <Link href={`/leagues/${l.id}/standings`} className="btn btn-sm">Standings</Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className={cardCls}>
        <h2 className="section-title mb-3">Create a league</h2>
        <CreateLeagueForm defaultTeamName={`${user.name.split(" ")[0]}'s Team`} />
      </section>
    </div>
  );
}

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
        <div className="mb-3 flex items-baseline justify-between gap-3"><h1 className="text-2xl font-semibold tracking-tight">Your leagues</h1><Link href="/profile" className="text-sm underline">Edit your profile</Link></div>
        {leagues.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">You&apos;re not in a league yet. Create one below, or open an invite link a friend sent you.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {leagues.map((l) => (
              <li key={l.id}>
                <Link href={`/leagues/${l.id}`} className={`${cardCls} block hover:border-[var(--text-secondary)]`}>
                  <div className="font-medium">{l.name}</div>
                  <div className="text-sm text-[var(--text-secondary)]">
                    {seasonLabel(l.season)} · {l.teams}/{l.maxTeams} teams{l.role === "commissioner" ? " · Commissioner" : ""}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className={cardCls}>
        <h2 className="mb-3 text-lg font-semibold">Create a league</h2>
        <CreateLeagueForm defaultTeamName={`${user.name.split(" ")[0]}'s Team`} />
      </section>
    </div>
  );
}

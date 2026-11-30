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
    <div className="mx-auto max-w-3xl space-y-8">
      <section>
        <div className="mb-3 flex items-baseline justify-between gap-3"><h1 className="page-title">My Teams</h1><Link href="/profile" className="link text-sm font-semibold">Edit your profile</Link></div>
        {leagues.length === 0 ? (
          <p className="text-sm text-[var(--ink-2)]">You&apos;re not in a league yet. Create one below, or open an invite link a friend sent you.</p>
        ) : (
          <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {leagues.map((l) => {
              const home = l.myTeam ? `/leagues/${l.id}/teams/${l.myTeam.id}` : `/leagues/${l.id}`;
              return (
                <li key={l.id}>
                  <div className={`${cardCls} flex h-full flex-col gap-3`}>
                    <Link href={home} className="group">
                      <div className="sub-title group-hover:underline">{l.myTeam?.name ?? l.name}</div>
                      <div className="text-sm text-[var(--ink-2)]">
                        {l.myTeam ? `${l.name}, ` : ""}{seasonLabel(l.season)} season, {l.teams} of {l.maxTeams} teams{l.role === "commissioner" ? ", you run it" : ""}
                      </div>
                    </Link>
                    <div className="mt-auto flex flex-wrap gap-2">
                      {l.myTeam && <Link href={home} className="btn btn-sm btn-primary">My team</Link>}
                      <Link href={`/leagues/${l.id}`} className="btn btn-sm">League</Link>
                      <Link href={`/leagues/${l.id}/scoreboard`} className="btn btn-sm">Scoreboard</Link>
                      <Link href={`/leagues/${l.id}/players`} className="btn btn-sm">Players</Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section className={cardCls}>
        <h2 className="section-title mb-3">Create a league</h2>
        <CreateLeagueForm defaultTeamName={`${user.name.split(" ")[0]}'s Team`} />
      </section>
      <section>
        <h2 className="section-title mb-1">Stats without a league</h2>
        <p className="mb-3 text-sm text-[var(--ink-2)]">Every league has these inside it too, scored with that league&apos;s rules.</p>
        <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)] text-sm">
          {[
            { href: "/players", label: "Players", note: "Every skater and goalie, with your own scoring" },
            { href: "/teams", label: "NHL teams", note: "5-on-5 shot share, goals and PDO for all 32 teams" },
            { href: "/fantasy", label: "Fantasy scoring", note: "Set the points the Players page uses, saved in this browser" },
          ].map((r) => (
            <li key={r.href}>
              <Link href={r.href} className="group flex items-baseline justify-between gap-4 py-3">
                <span className="font-semibold text-[var(--ink)] group-hover:underline">{r.label}</span>
                <span className="text-right text-[var(--ink-2)]">{r.note}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

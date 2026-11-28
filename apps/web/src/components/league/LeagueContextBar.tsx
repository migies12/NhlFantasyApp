"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { TeamLogo } from "@/components/Avatar";
import { leaveLeagueAction } from "@/app/leagues/context-actions";

export type LeagueContext = {
  id: string;
  name: string;
  myTeam: { id: string; name: string; abbrev: string | null; logoUrl: string | null } | null;
};

/**
 * Slim "you're in this league" bar shown on pages outside the league (a player page, the Players or Teams
 * section…) so the league and My team are one click away until the person leaves the league.
 * League pages have their own full header, so it hides there.
 */
export function LeagueContextBar({ league }: { league: LeagueContext }) {
  const path = usePathname();
  if (path === `/leagues/${league.id}` || path.startsWith(`/leagues/${league.id}/`)) return null;
  const base = `/leagues/${league.id}`;
  const links = [
    ...(league.myTeam ? [{ href: `${base}/teams/${league.myTeam.id}`, label: "My team" }] : []),
    { href: `${base}/scoreboard`, label: "Scoreboard" },
    { href: `${base}/players`, label: "Players" },
    { href: `${base}/standings`, label: "Standings" },
  ];
  return (
    <div className="league-context border-b border-[var(--grid)] bg-[var(--surface-1)]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1.5 text-sm">
        <Link href={base} className="flex min-w-0 items-center gap-2 font-semibold hover:text-[var(--blue)]">
          {league.myTeam && <TeamLogo name={league.myTeam.name} abbrev={league.myTeam.abbrev} src={league.myTeam.logoUrl} size={22} />}
          <span className="truncate">{league.name}</span>
        </Link>
        <nav aria-label="Your league" className="-mx-1 flex items-center gap-1 overflow-x-auto [scrollbar-width:none]">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-full px-2.5 py-1 font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]">
              {l.label}
            </Link>
          ))}
        </nav>
        <form action={leaveLeagueAction} className="ml-auto">
          <button type="submit" className="rounded-full px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]" title="Stop showing this league on other pages">
            Leave league view ×
          </button>
        </form>
      </div>
    </div>
  );
}

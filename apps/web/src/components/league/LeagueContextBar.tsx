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
 * League pages have their own full header, and My Teams lists every league, so it hides there.
 */
export function LeagueContextBar({ league }: { league: LeagueContext }) {
  const path = usePathname();
  if (path === "/leagues" || path === `/leagues/${league.id}` || path.startsWith(`/leagues/${league.id}/`)) return null;
  const base = `/leagues/${league.id}`;
  const links = [
    ...(league.myTeam ? [{ href: `${base}/teams/${league.myTeam.id}`, label: "My team" }] : []),
    { href: `${base}/scoreboard`, label: "Scoreboard" },
    { href: `${base}/players`, label: "Players" },
    { href: `${base}/standings`, label: "Standings" },
  ];
  return (
    <div className="league-context border-b border-[var(--line)] bg-[var(--boards)]">
      <div className="frame flex flex-wrap items-center gap-x-5 gap-y-1 py-1 text-sm">
        <Link href={base} className="flex min-w-0 items-center gap-2 font-bold text-[var(--ink)] hover:underline">
          {league.myTeam && <TeamLogo name={league.myTeam.name} abbrev={league.myTeam.abbrev} src={league.myTeam.logoUrl} size={22} />}
          <span className="truncate">{league.name}</span>
        </Link>
        <nav aria-label="Your league" className="flex items-center gap-4 overflow-x-auto [scrollbar-width:none]">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="py-1.5 font-semibold text-[var(--ink-2)] transition-colors hover:text-[var(--ink)]">
              {l.label}
            </Link>
          ))}
        </nav>
        <form action={leaveLeagueAction} className="ml-auto">
          <button type="submit" className="py-1.5 text-[13px] font-medium text-[var(--ink-2)] transition-colors hover:text-[var(--ink)]" title="Stop showing this league on other pages">
            Leave league view ×
          </button>
        </form>
      </div>
    </div>
  );
}

"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

type Tab = { href: string; label: string; also?: string[] };

/** A league's section tabs: text with an ink underline on the current one. Scrolls sideways on phones. */
export function LeagueTabs({ leagueId, canEditSettings, draftLive, myTeamId }: { leagueId: string; canEditSettings: boolean; draftLive: boolean; myTeamId: string | null }) {
  const path = usePathname();
  const base = `/leagues/${leagueId}`;
  const tabs: Tab[] = [
    ...(myTeamId ? [{ href: `${base}/teams/${myTeamId}`, label: "My team" }] : []),
    { href: base, label: "League" },
    { href: `${base}/scoreboard`, label: "Scoreboard", also: [`${base}/matchups`] },
    { href: `${base}/standings`, label: "Standings" },
    { href: `${base}/schedule`, label: "Schedule" },
    { href: `${base}/playoffs`, label: "Playoffs" },
    { href: `${base}/players`, label: "Players" },
    { href: `${base}/nhl-teams`, label: "NHL teams" },
    { href: `${base}/waivers`, label: "Waivers" },
    { href: `${base}/trades`, label: "Trades" },
    { href: `${base}/draft`, label: draftLive ? "Draft (live)" : "Draft" },
    ...(canEditSettings ? [{ href: `${base}/settings`, label: "Settings" }] : []),
  ];
  const isActive = (t: Tab) =>
    t.href === base ? path === base : [t.href, ...(t.also ?? [])].some((h) => path === h || path.startsWith(`${h}/`));
  return (
    <nav aria-label="League sections" className="tabs">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={isActive(t) ? "page" : undefined} className="tab">
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

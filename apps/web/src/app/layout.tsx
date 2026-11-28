import type { Metadata } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/Avatar";
import { NavLink } from "@/components/NavLink";
import { NavProgress } from "@/components/NavProgress";
import { SandboxBar, SandboxEntry } from "@/components/SandboxBar";
import { SignOutButton } from "@/components/UserMenu";
import { Wordmark } from "@/components/Wordmark";
import { LeagueContextBar } from "@/components/league/LeagueContextBar";
import { currentLeagueContext } from "@/lib/leagueContext.server";
import { getUser } from "@/lib/session";
import "./globals.css";

const body = Barlow({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-body", display: "swap" });
const display = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-display-face", display: "swap" });

export const metadata: Metadata = {
  title: "Rink Lab · NHL stats explorer",
  description: "Deeper NHL player, team and league stats, plus custom fantasy scoring.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  const league = await currentLeagueContext(user);
  return (
    <html lang="en" className={`${body.variable} ${display.variable}`}>
      <body className="min-h-screen antialiased">
        <Suspense fallback={null}><NavProgress /></Suspense>
        <header className="sticky top-0 z-30 border-b border-white/8 bg-[var(--header)]">
          <nav className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center gap-x-6 px-4">
            <Wordmark />
            <span className="-mx-1 flex items-center gap-1 overflow-x-auto py-2 [scrollbar-width:none]">
              <NavLink href="/">Players</NavLink>
              <NavLink href="/teams">Teams</NavLink>
              <NavLink href="/fantasy">Fantasy scoring</NavLink>
              <NavLink href="/leagues">Leagues</NavLink>
            </span>
            <span className="ml-auto flex items-center gap-4 text-sm font-medium text-white/80 [&_button]:text-white/60 [&_button:hover]:text-white">
              <SandboxEntry />
              {user ? (
                <>
                  <Link href="/profile" className="flex items-center gap-2 hover:text-white" title="Edit your profile">
                    <Avatar name={user.name} src={user.image} size={26} />
                    <span className="hidden sm:inline">{user.name}</span>
                  </Link>
                  <SignOutButton />
                </>
              ) : (
                <Link href="/sign-in" className="rounded-full bg-[var(--action)] px-4 py-1.5 font-semibold text-white hover:bg-[var(--action-hover)]">Sign in</Link>
              )}
            </span>
          </nav>
        </header>
        {league && <LeagueContextBar league={league} />}
        <SandboxBar />
        <main className="mx-auto max-w-7xl px-4 py-8">{children}</main>
        <footer className="mx-auto max-w-7xl border-t border-[var(--grid)] px-4 py-6 text-xs text-[var(--text-secondary)]">
          Data: NHL (unofficial API). Expected-goals data, when added, from MoneyPuck.com. Personal, non-commercial use.
        </footer>
      </body>
    </html>
  );
}

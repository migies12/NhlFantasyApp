import type { Metadata } from "next";
import { Archivo, Big_Shoulders } from "next/font/google";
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

// Card set type (docs/DESIGN.md): Big Shoulders Display for names and numbers (Google now serves it as the
// "Big Shoulders" family), Archivo for everything you read.
const body = Archivo({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-body", display: "swap" });
const display = Big_Shoulders({ subsets: ["latin"], weight: ["800", "900"], variable: "--font-display-face", display: "swap" });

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
        <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--ice)]">
          <nav className="frame flex min-h-[58px] flex-wrap items-center gap-x-4 sm:flex-nowrap sm:gap-x-[26px]">
            <Wordmark />
            <span className="order-3 -mt-1 flex w-full items-center gap-5 overflow-x-auto [scrollbar-width:none] sm:order-none sm:mt-0 sm:w-auto sm:gap-[26px]">
              <NavLink href="/">Players</NavLink>
              <NavLink href="/teams">Teams</NavLink>
              <NavLink href="/fantasy">Fantasy scoring</NavLink>
              <NavLink href="/leagues">Leagues</NavLink>
            </span>
            <span className="ml-auto flex items-center gap-4 py-2 text-sm font-semibold text-[var(--ink-2)]">
              <SandboxEntry />
              {user ? (
                <>
                  <Link href="/profile" className="flex items-center gap-2 text-[var(--ink)] hover:underline" title="Edit your profile">
                    <Avatar name={user.name} src={user.image} size={30} />
                    <span className="hidden sm:inline">{user.name}</span>
                  </Link>
                  <SignOutButton />
                </>
              ) : (
                <Link href="/sign-in" className="btn btn-primary">Sign in</Link>
              )}
            </span>
          </nav>
        </header>
        {league && <LeagueContextBar league={league} />}
        <SandboxBar />
        <main className="frame pb-16 pt-6">{children}</main>
        <footer className="frame border-t border-[var(--line)] py-6 text-[13px] text-[var(--ink-2)]">
          Data: NHL (unofficial API). Expected-goals data, when added, from MoneyPuck.com. Personal, non-commercial use.
        </footer>
      </body>
    </html>
  );
}

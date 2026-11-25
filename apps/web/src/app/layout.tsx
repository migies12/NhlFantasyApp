import type { Metadata } from "next";
import Link from "next/link";
import { SignOutButton } from "@/components/UserMenu";
import { getUser } from "@/lib/session";
import "./globals.css";

export const metadata: Metadata = {
  title: "Rink Lab · NHL stats explorer",
  description: "Deeper NHL player, team and league stats, plus custom fantasy scoring.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <header className="border-b border-[var(--grid)]">
          <nav className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3 text-sm">
            <Link href="/" className="font-semibold tracking-tight">Rink Lab</Link>
            <Link href="/" className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Skaters</Link>
            <Link href="/teams" className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Teams</Link>
            <Link href="/fantasy" className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Fantasy scoring</Link>
            <Link href="/leagues" className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Leagues</Link>
            <span className="ml-auto flex items-center gap-4">
              {user ? (
                <>
                  <span className="text-[var(--text-secondary)]">{user.name}</span>
                  <SignOutButton />
                </>
              ) : (
                <Link href="/sign-in" className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Sign in</Link>
              )}
            </span>
          </nav>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
        <footer className="mx-auto max-w-7xl px-4 py-6 text-xs text-[var(--text-secondary)]">
          Data: NHL (unofficial API). Expected-goals data, when added, from MoneyPuck.com. Personal, non-commercial use.
        </footer>
      </body>
    </html>
  );
}

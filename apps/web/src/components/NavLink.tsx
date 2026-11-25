"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Top-bar link; the current section gets a goal-red underline. */
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = href === "/" ? path === "/" || path.startsWith("/players") : path.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`relative py-4 text-[0.9rem] font-medium transition-colors ${active ? "text-white" : "text-white/70 hover:text-white"}`}
    >
      {children}
      {active && <span className="absolute inset-x-0 bottom-0 h-[3px] rounded-t bg-[var(--rink-red)]" />}
    </Link>
  );
}

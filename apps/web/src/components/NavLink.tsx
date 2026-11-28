"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Top-bar link; the current section is ink with a 2px ink underline. */
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = href === "/" ? path === "/" || path.startsWith("/players") : path.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`relative whitespace-nowrap py-2.5 sm:py-[17px] font-semibold transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 ${active ? "text-[var(--ink)] after:bg-[var(--ink)]" : "text-[var(--ink-2)] hover:text-[var(--ink)]"}`}
    >
      {children}
    </Link>
  );
}

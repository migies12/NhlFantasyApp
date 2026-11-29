import Link from "next/link";

/** "Rink Lab" in arena signage type with the red puck dot. Leads to My Teams (sign-in first when signed out). */
export function Wordmark() {
  return (
    <Link href="/leagues" className="flex items-center gap-2 py-3 font-display text-[26px] font-black leading-none text-[var(--ink)]" aria-label="Rink Lab home">
      <i aria-hidden className="inline-block h-3.5 w-3.5 rounded-full bg-[var(--red)] shadow-[0_0_0_3px_var(--ice),0_0_0_5px_var(--red)]" />
      Rink Lab
    </Link>
  );
}

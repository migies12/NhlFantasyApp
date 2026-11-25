import Link from "next/link";

/** Puck seen at an angle + condensed wordmark. */
export function Wordmark() {
  return (
    <Link href="/" className="flex items-center gap-2 py-3 text-white" aria-label="Rink Lab home">
      <svg width="26" height="18" viewBox="0 0 26 18" aria-hidden="true">
        <ellipse cx="13" cy="11" rx="12" ry="6" fill="#000" stroke="#ffffff" strokeOpacity="0.35" />
        <rect x="1" y="5" width="24" height="6" fill="#000" />
        <ellipse cx="13" cy="5" rx="12" ry="5" fill="#1b1b1b" stroke="#ffffff" strokeOpacity="0.5" />
        <ellipse cx="13" cy="5" rx="5" ry="2" fill="none" stroke="var(--rink-red)" strokeWidth="1.5" />
      </svg>
      <span className="font-display text-[1.45rem] font-extrabold leading-none tracking-tight">Rink Lab</span>
    </Link>
  );
}

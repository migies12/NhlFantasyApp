import { initials } from "@nhl/league/rules";

/** A person's photo, or their initials on their accent color. */
export function Avatar({ name, src, accent, size = 32 }: { name: string; src?: string | null; accent?: string | null; size?: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} style={style} className="shrink-0 rounded-full object-cover" />;
  }
  return (
    <span aria-hidden style={{ ...style, background: accent ?? "var(--series-1)" }} className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white">
      {initials(name)}
    </span>
  );
}

/** A fantasy team's logo, or its abbreviation in a rounded square. */
export function TeamLogo({ name, abbrev, src, accent, size = 32 }: { name: string; abbrev?: string | null; src?: string | null; accent?: string | null; size?: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * (abbrev && abbrev.length > 2 ? 0.3 : 0.38)) };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} style={style} className="shrink-0 rounded-md object-cover" />;
  }
  return (
    <span aria-hidden style={{ ...style, background: accent ?? "var(--text-secondary)" }} className="inline-flex shrink-0 items-center justify-center rounded-md font-bold text-white">
      {abbrev ?? initials(name)}
    </span>
  );
}

import type { GoalieOutlook, UnitLabel } from "@nhl/db";

// Special-teams units keep their colour (DESIGN.md exception): power play in blue, penalty kill in red; unit 1 solid, unit 2 outlined.
const UNIT_STYLE: Record<UnitLabel, string> = {
  PP1: "bg-[var(--blue-fill)] text-white",
  PP2: "text-[var(--blue)] ring-[1.5px] ring-inset ring-[var(--blue)]",
  PK1: "bg-[var(--red)] text-white",
  PK2: "text-[var(--red)] ring-[1.5px] ring-inset ring-[var(--red)]",
};

export const UNIT_HELP =
  "Special-teams unit, from who played together on the power play (PP) and penalty kill (PK) over the team's last 5 games. Recent usage, not tonight's announced lines.";

export function UnitBadge({ label, title }: { label: UnitLabel; title?: string }) {
  return (
    <span title={title ?? UNIT_HELP} className={`inline-block rounded-[3px] px-1.5 py-px text-[12px] font-bold leading-4 ${UNIT_STYLE[label]}`}>
      {label}
    </span>
  );
}

export function UnitBadges({ labels }: { labels: UnitLabel[] }) {
  if (!labels.length) return <span className="text-[var(--ink-2)]">–</span>;
  return (
    <span className="inline-flex gap-1">
      {labels.map((l) => <UnitBadge key={l} label={l} />)}
    </span>
  );
}

const STARTER: Record<GoalieOutlook["status"], { text: string; cls: string; help: string }> = {
  "confirmed-starter": { text: "Confirmed starter", cls: "bg-[var(--ink)] text-[var(--ice)]", help: "The NHL lists this goalie as the starter for the game in progress." },
  "confirmed-backup": { text: "Backup", cls: "bg-[var(--glass)] text-[var(--ink-2)]", help: "The NHL lists the other goalie as the starter." },
  "projected-starter": { text: "Projected starter", cls: "border border-dashed border-[var(--ink-2)] text-[var(--ink)]", help: "Not announced yet. Projected from who started most of the last 5 games (ties go to whoever started the last game). Confirmed once the game starts." },
  backup: { text: "Backup", cls: "bg-[var(--glass)] text-[var(--ink-2)]", help: "Projected backup from recent starts." },
};

export function StarterBadge({ status }: { status: GoalieOutlook["status"] }) {
  const s = STARTER[status];
  return <span title={s.help} className={`inline-block whitespace-nowrap rounded-[3px] px-1.5 py-px text-[12px] font-bold leading-4 ${s.cls}`}>{s.text}</span>;
}

export function PositionBadge({ pos }: { pos: string }) {
  return <span className="inline-block min-w-8 rounded-[3px] bg-[var(--boards)] px-1 text-center font-display text-[15px] font-extrabold leading-6 text-[var(--ink-2)]">{pos}</span>;
}

/** NHL logos come in _light and _dark variants; show the dark one in dark mode. */
export function TeamLogo({ src, size = 20, className = "" }: { src?: string | null; size?: number; className?: string }) {
  if (!src) return null;
  const dark = src.includes("_light.") ? src.replace("_light.", "_dark.") : null;
  return (
    <picture className="inline-flex shrink-0">
      {dark && <source srcSet={dark} media="(prefers-color-scheme: dark)" />}
      <img src={src} alt="" width={size} height={size} className={`inline-block shrink-0 ${className}`} loading="lazy" />
    </picture>
  );
}

/** Round player headshot from the NHL, with initials when there's no photo. */
export function PlayerHeadshot({ src, name, size = 40 }: { src?: string | null; name: string; size?: number }) {
  const initials = name.split(" ").map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--glass)] font-display font-extrabold text-[var(--ink-2)]"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" width={size} height={size} loading="lazy" decoding="async" className="h-full w-full object-cover object-top" />
      ) : (
        initials
      )}
    </span>
  );
}

/** Position filter shared by the skater and goalie tables; "G" switches to the goalie table. */
export const POSITION_OPTIONS = [
  { value: "all", label: "All skaters" },
  { value: "F", label: "Forwards" },
  { value: "C", label: "Centers" },
  { value: "L", label: "Left wings" },
  { value: "R", label: "Right wings" },
  { value: "D", label: "Defensemen" },
  { value: "G", label: "Goalies" },
] as const;

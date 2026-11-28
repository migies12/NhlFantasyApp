import type { GoalieOutlook, UnitLabel } from "@nhl/db";

// Power play wears blue-line blue, penalty kill wears goal-line red; unit 1 solid, unit 2 outlined.
const UNIT_STYLE: Record<UnitLabel, string> = {
  PP1: "bg-[var(--pp-fill)] text-white",
  PP2: "text-[var(--blue)] ring-[1.5px] ring-inset ring-[var(--blue)]",
  PK1: "bg-[var(--pk-fill)] text-white",
  PK2: "text-[var(--red)] ring-[1.5px] ring-inset ring-[var(--red)]",
};

export const UNIT_HELP =
  "Special-teams unit, from who played together on the power play (PP) and penalty kill (PK) over the team's last 5 games. Recent usage, not tonight's announced lines.";

export function UnitBadge({ label, title }: { label: UnitLabel; title?: string }) {
  return (
    <span title={title ?? UNIT_HELP} className={`inline-block rounded-md px-1.5 py-px font-display text-[12px] font-bold leading-4 tracking-wide ${UNIT_STYLE[label]}`}>
      {label}
    </span>
  );
}

export function UnitBadges({ labels }: { labels: UnitLabel[] }) {
  if (!labels.length) return <span className="text-[var(--text-secondary)]">–</span>;
  return (
    <span className="inline-flex gap-1">
      {labels.map((l) => <UnitBadge key={l} label={l} />)}
    </span>
  );
}

const STARTER: Record<GoalieOutlook["status"], { text: string; cls: string; help: string }> = {
  "confirmed-starter": { text: "Confirmed starter", cls: "bg-[var(--pk-fill)] text-white", help: "The NHL lists this goalie as the starter for the game in progress." },
  "confirmed-backup": { text: "Backup", cls: "bg-[var(--surface-3)] text-[var(--text-secondary)]", help: "The NHL lists the other goalie as the starter." },
  "projected-starter": { text: "Projected starter", cls: "border border-dashed border-[var(--text-secondary)] text-[var(--text-primary)]", help: "Not announced yet. Projected from who started most of the last 5 games (ties go to whoever started the last game). Confirmed once the game starts." },
  backup: { text: "Backup", cls: "bg-[var(--surface-3)] text-[var(--text-secondary)]", help: "Projected backup from recent starts." },
};

export function StarterBadge({ status }: { status: GoalieOutlook["status"] }) {
  const s = STARTER[status];
  return <span title={s.help} className={`inline-block whitespace-nowrap rounded-md px-1.5 py-px text-[12px] font-semibold leading-4 ${s.cls}`}>{s.text}</span>;
}

export function PositionBadge({ pos }: { pos: string }) {
  return <span className="inline-block min-w-8 rounded-md bg-[var(--surface-3)] px-1 text-center font-display text-[13px] font-semibold leading-6 text-[var(--text-secondary)]">{pos}</span>;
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
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--surface-3)] font-display font-semibold text-[var(--text-secondary)] ring-1 ring-[var(--grid)]"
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

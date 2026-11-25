import type { GoalieOutlook, UnitLabel } from "@nhl/db";

const UNIT_STYLE: Record<UnitLabel, string> = {
  PP1: "bg-emerald-600 text-white",
  PP2: "bg-emerald-600/15 text-emerald-700 ring-1 ring-inset ring-emerald-600/40 dark:text-emerald-300",
  PK1: "bg-sky-600 text-white",
  PK2: "bg-sky-600/15 text-sky-700 ring-1 ring-inset ring-sky-600/40 dark:text-sky-300",
};

export const UNIT_HELP =
  "Special-teams unit, from who played together on the power play (PP) and penalty kill (PK) over the team's last 5 games. Recent usage, not tonight's announced lines.";

export function UnitBadge({ label, title }: { label: UnitLabel; title?: string }) {
  return (
    <span title={title ?? UNIT_HELP} className={`inline-block rounded px-1.5 py-px text-[11px] font-semibold leading-4 tracking-wide ${UNIT_STYLE[label]}`}>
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
  "confirmed-starter": { text: "Confirmed starter", cls: "bg-emerald-600 text-white", help: "The NHL lists this goalie as the starter for the game in progress." },
  "confirmed-backup": { text: "Backup", cls: "bg-black/10 dark:bg-white/10", help: "The NHL lists the other goalie as the starter." },
  "projected-starter": { text: "Projected starter", cls: "bg-amber-500/20 text-amber-800 ring-1 ring-inset ring-amber-500/50 dark:text-amber-200", help: "Not announced yet. Projected from who started most of the last 5 games (ties go to whoever started the last game). Confirmed once the game starts." },
  backup: { text: "Backup", cls: "bg-black/10 dark:bg-white/10", help: "Projected backup from recent starts." },
};

export function StarterBadge({ status }: { status: GoalieOutlook["status"] }) {
  const s = STARTER[status];
  return <span title={s.help} className={`inline-block rounded px-1.5 py-px text-[11px] font-semibold leading-4 ${s.cls}`}>{s.text}</span>;
}

export function PositionBadge({ pos }: { pos: string }) {
  return <span className="inline-block w-6 rounded bg-black/5 text-center text-[11px] font-medium leading-5 text-[var(--text-secondary)] dark:bg-white/10">{pos}</span>;
}

export function TeamLogo({ src, size = 20 }: { src?: string | null; size?: number }) {
  return src ? <img src={src} alt="" width={size} height={size} className="inline-block shrink-0" loading="lazy" /> : null;
}

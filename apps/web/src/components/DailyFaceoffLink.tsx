import { dailyFaceoffUrl } from "@/lib/dailyfaceoff";

export function DailyFaceoffLink({ teamName, compact = false }: { teamName: string; compact?: boolean }) {
  return (
    <a
      href={dailyFaceoffUrl(teamName)}
      target="_blank"
      rel="noopener noreferrer"
      title={`${teamName} line combinations on DailyFaceoff (opens in a new tab)`}
      className={compact
        ? "whitespace-nowrap text-[13px] font-medium text-[var(--blue)] hover:underline"
        : "inline-flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90 dark:bg-[var(--surface-2)] dark:ring-1 dark:ring-[var(--grid)]"}
    >
      {compact ? "Lines ↗" : "Lineups on DailyFaceoff ↗"}
    </a>
  );
}

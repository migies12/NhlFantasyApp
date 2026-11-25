import { dailyFaceoffUrl } from "@/lib/dailyfaceoff";

export function DailyFaceoffLink({ teamName, compact = false }: { teamName: string; compact?: boolean }) {
  return (
    <a
      href={dailyFaceoffUrl(teamName)}
      target="_blank"
      rel="noopener noreferrer"
      title={`${teamName} line combinations on DailyFaceoff (opens in a new tab)`}
      className={compact
        ? "text-xs text-[var(--series-1)] hover:underline"
        : "inline-flex items-center gap-1 rounded border border-[var(--grid)] px-3 py-1.5 text-sm hover:border-[var(--text-secondary)]"}
    >
      {compact ? "Lines ↗" : "Lineups on DailyFaceoff ↗"}
    </a>
  );
}

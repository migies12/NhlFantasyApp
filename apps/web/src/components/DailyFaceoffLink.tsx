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
        : "btn"}
    >
      {compact ? "Lines ↗" : "Lineups on DailyFaceoff ↗"}
    </a>
  );
}

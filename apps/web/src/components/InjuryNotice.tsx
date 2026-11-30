import { injuryLabel, shortDate } from "@nhl/league/rules";

interface Report {
  status: string;
  injury: string | null;
  returnDate: string | null;
  note: string | null;
  reportedAt: Date | null;
}

/** "3 hours ago", "2 days ago". */
function ago(d: Date, now: Date) {
  const m = Math.max(0, Math.round((now.getTime() - d.getTime()) / 60_000));
  if (m < 60) return m <= 1 ? "just now" : `${m} minutes ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const days = Math.round(h / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/** The player page's injury box: status, injury, expected return, the latest update and where it came from. */
export function InjuryNotice({ report, today, now = new Date() }: { report: Report; today: string; now?: Date }) {
  const l = injuryLabel(report.status);
  const back = report.returnDate && report.returnDate >= today ? `Expected back ${shortDate(report.returnDate)}` : null;
  return (
    <div className={`notice mb-5 ${l.tone === "dtd" ? "notice-warn" : ""}`} role="status">
      <p className="text-[var(--ink)]">
        <b className="font-semibold">{report.injury && report.status !== "SUSP" ? `${l.text}, ${report.injury.toLowerCase()}` : l.text}.</b>
        {back && <span className="text-[var(--ink-2)]"> {back}.</span>}
      </p>
      {report.note && <p className="mt-1.5 text-[var(--ink)]">{report.note}</p>}
      <p className="mt-1.5 text-[13px] text-[var(--ink-3)]">
        {report.reportedAt ? `Updated ${ago(report.reportedAt, now)}. ` : ""}Injury report from ESPN. Return dates are estimates.
      </p>
    </div>
  );
}

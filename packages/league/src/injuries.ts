/**
 * How injury statuses read on screen. Pure, so the web app (and later the phone app) label them the same way.
 * Status codes come from the injury report (player_injuries.status): IR, IR-LT, IR-NR, OUT, DTD, SUSP.
 */

export type InjuryTone = "out" | "dtd";

export interface InjuryLabel {
  /** Tag text: IR, OUT, DTD or SUSP. */
  tag: string;
  /** Plain words: "Injured reserve (long term)". */
  text: string;
  /** "out" (red wash) misses games; "dtd" (gold wash) might play. */
  tone: InjuryTone;
}

const LABELS: Record<string, InjuryLabel> = {
  "IR-LT": { tag: "IR", text: "Long-term injured reserve", tone: "out" },
  IR: { tag: "IR", text: "Injured reserve", tone: "out" },
  "IR-NR": { tag: "IR", text: "Injured reserve (non-roster)", tone: "out" },
  OUT: { tag: "OUT", text: "Out", tone: "out" },
  SUSP: { tag: "SUSP", text: "Suspended", tone: "out" },
  DTD: { tag: "DTD", text: "Day to day", tone: "dtd" },
};

export function injuryLabel(status: string): InjuryLabel {
  return LABELS[status] ?? { tag: "OUT", text: "Out", tone: "out" };
}

/** True when the player is expected to miss games (anything but day to day). */
export const isOut = (status: string) => injuryLabel(status).tone === "out";

/** "Sat, Dec 6" for a YYYY-MM-DD date. */
export function shortDate(d: string) {
  return new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

/** One plain line for a tooltip or a screen reader: "Injured reserve: upper body. Expected back Sat, Dec 6." */
export function injurySummary(i: { status: string; injury: string | null; returnDate: string | null }, today?: string) {
  const l = injuryLabel(i.status);
  const what = i.injury && i.status !== "SUSP" ? `${l.text}: ${i.injury.toLowerCase()}.` : `${l.text}.`;
  const back = i.returnDate && (!today || i.returnDate >= today) ? ` Expected back ${shortDate(i.returnDate)}.` : "";
  return what + back;
}

/** Statuses that may use a fantasy IR slot: injured reserve (any kind) and out. Day to day and suspended may not. */
export const IR_SLOT_STATUSES = ["IR", "IR-LT", "IR-NR", "OUT"];
export const irSlotEligible = (status: string | null | undefined) => !!status && IR_SLOT_STATUSES.includes(status);

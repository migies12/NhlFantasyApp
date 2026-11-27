"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

export interface WindowOption { value: string; label: string }

/**
 * "Stats from" (this season, last 30/15/7 days, past seasons) and "Plays on" (any day, today, tomorrow,
 * a date). Both live in the URL so the server loads the right numbers and links can be shared.
 */
export function StatFilters({ options, value, day, showDay = true }: { options: WindowOption[]; value: string; day: string | null; showDay?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [picking, setPicking] = useState(day != null && day !== "today" && day !== "tomorrow");

  const go = (key: string, v: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (key === "stats") next.delete("season");
    if (v == null || v === "" || (key === "stats" && v === "season")) next.delete(key);
    else next.set(key, v);
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const dayChoice = day == null ? "" : day === "today" || day === "tomorrow" ? day : "pick";
  const recent = options.filter((o) => /^l\d+$/.test(o.value) || o.value === "season");
  const past = options.filter((o) => /^\d{8}$/.test(o.value));
  return (
    <>
      {options.length > 0 && <label className="flex items-center gap-1.5 text-[var(--text-secondary)]">
        Stats
        <select value={value} onChange={(e) => go("stats", e.target.value)} className="ctl text-[var(--text-primary)]">
          {recent.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          {past.length > 0 && (
            <optgroup label="Past seasons">
              {past.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </optgroup>
          )}
        </select>
      </label>}
      {showDay && (
        <label className="flex items-center gap-1.5 text-[var(--text-secondary)]">
          Plays
          <select
            value={picking ? "pick" : dayChoice}
            onChange={(e) => {
              const v = e.target.value;
              setPicking(v === "pick");
              if (v !== "pick") go("day", v || null);
            }}
            className="ctl text-[var(--text-primary)]"
          >
            <option value="">Any day</option>
            <option value="today">Today</option>
            <option value="tomorrow">Tomorrow</option>
            <option value="pick">On a date…</option>
          </select>
          {picking && (
            <input type="date" aria-label="Game date" defaultValue={dayChoice === "pick" ? (day ?? "") : ""} onChange={(e) => e.target.value && go("day", e.target.value)} className="ctl text-[var(--text-primary)]" />
          )}
        </label>
      )}
    </>
  );
}

"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { callApi } from "@/lib/client-api";
import { FormError, inputCls, primaryBtnCls } from "../ui";

export function ScheduleControls({ leagueId, hasSchedule, defaultStart }: { leagueId: string; hasSchedule: boolean; defaultStart: string }) {
  const router = useRouter();
  const [start, setStart] = useState(defaultStart);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-sm">
        Week 1 starts
        <input type="date" value={start} min={defaultStart} onChange={(e) => setStart(e.target.value)} className={inputCls} />
      </label>
      <button
        disabled={busy}
        className={primaryBtnCls}
        onClick={async () => {
          if (hasSchedule && !confirm("Rebuild the schedule? Matchups are reshuffled.")) return;
          setBusy(true);
          setError(null);
          try {
            await callApi(`/api/leagues/${leagueId}/season`, { method: "POST", body: { start } });
            router.refresh();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Building…" : hasSchedule ? "Rebuild schedule" : "Build schedule"}
      </button>
      <p className="w-full text-xs text-[var(--text-secondary)]">Weeks run Monday to Sunday. You can rebuild until week 1 starts; after that the schedule is locked.</p>
      <FormError error={error} />
    </div>
  );
}

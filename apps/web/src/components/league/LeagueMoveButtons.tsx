"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { callApi } from "@/lib/client-api";

export function DropButton({ leagueId, playerId, name, waiverDays }: { leagueId: string; playerId: number; name: string; waiverDays: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      disabled={busy}
      className="text-xs underline disabled:opacity-50"
      onClick={async () => {
        const where = waiverDays > 0 ? `on waivers for ${waiverDays} day${waiverDays === 1 ? "" : "s"}` : "straight into free agency";
        if (!confirm(`Drop ${name}? They go ${where}.`)) return;
        setBusy(true);
        try {
          await callApi(`/api/leagues/${leagueId}/roster/drop`, { method: "POST", body: { playerId } });
          router.refresh();
        } catch (e) {
          alert((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      Drop
    </button>
  );
}

export function CancelClaimButton({ leagueId, claimId }: { leagueId: string; claimId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      disabled={busy}
      className="text-xs underline disabled:opacity-50"
      onClick={async () => {
        setBusy(true);
        try {
          await callApi(`/api/leagues/${leagueId}/waivers/claims/${claimId}`, { method: "DELETE" });
          router.refresh();
        } catch (e) {
          alert((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      Cancel
    </button>
  );
}

import { getDraftState, isLeagueError } from "@nhl/league";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DraftRoom } from "@/components/league/DraftRoom";
import { requireDb } from "@/lib/leagues";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function DraftPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/leagues/${id}/draft`);
  const state = await getDraftState(requireDb(), id, user.id).catch((e) => {
    if (isLeagueError(e) && e.code === "not_found") notFound();
    throw e;
  });
  return (
    <div className="space-y-4">
      <div>
        <h1 className="page-title">Draft room</h1>
      </div>
      <DraftRoom leagueId={id} initial={state} />
    </div>
  );
}

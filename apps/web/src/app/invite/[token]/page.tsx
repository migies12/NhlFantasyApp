import { isLeagueError, previewInvite } from "@nhl/league";
import Link from "next/link";
import { redirect } from "next/navigation";
import { JoinLeagueForm } from "@/components/league/JoinLeagueForm";
import { cardCls, primaryBtnCls } from "@/components/ui";
import { seasonLabel } from "@/lib/db";
import { requireDb } from "@/lib/leagues";
import { getUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const PROBLEM: Record<string, string> = {
  expired: "This invite link has expired. Ask the commissioner for a new one.",
  revoked: "This invite link was turned off. Ask the commissioner for a new one.",
  used_up: "This invite link has been used up. Ask the commissioner for a new one.",
};

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await getUser();
  const preview = await previewInvite(requireDb(), token, user?.id ?? null).catch((e) => {
    if (isLeagueError(e)) return null;
    throw e;
  });
  if (!preview) {
    return <Shell><p>This invite link isn&apos;t valid. Check that you copied the whole link.</p></Shell>;
  }
  if (preview.alreadyMember) redirect(`/leagues/${preview.leagueId}`);

  const problem = PROBLEM[preview.status] ?? (preview.full ? "This league is full." : null);
  return (
    <Shell>
      <p className="text-sm text-[var(--text-secondary)]">{preview.commissioner ?? "A friend"} invited you to join</p>
      <h1 className="text-2xl font-semibold tracking-tight">{preview.leagueName}</h1>
      <p className="mb-5 text-sm text-[var(--text-secondary)]">{seasonLabel(preview.season)} · {preview.teams}/{preview.maxTeams} teams</p>
      {problem ? (
        <p>{problem}</p>
      ) : user ? (
        <JoinLeagueForm token={token} defaultTeamName={`${user.name.split(" ")[0]}'s Team`} />
      ) : (
        <div className="space-y-2">
          <Link href={`/sign-in?mode=sign-up&next=${encodeURIComponent(`/invite/${token}`)}`} className={`${primaryBtnCls} block text-center`}>Create an account to join</Link>
          <p className="text-center text-sm text-[var(--text-secondary)]">
            Have one? <Link href={`/sign-in?next=${encodeURIComponent(`/invite/${token}`)}`} className="underline">Sign in</Link>
          </p>
        </div>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className={`${cardCls} mx-auto mt-6 max-w-md`}>{children}</div>;
}

import { getProfile, nhlTeamChoices } from "@nhl/league";
import { ProfileEditor } from "@/components/ProfileEditor";
import { requireDb } from "@/lib/leagues";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await requireUser("/profile");
  const db = requireDb();
  const [profile, nhlTeams] = await Promise.all([getProfile(db, user.id), nhlTeamChoices(db)]);
  return (
    <div className="max-w-4xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Your profile</h1>
        <p className="text-sm text-[var(--text-secondary)]">Shown to everyone in your leagues.</p>
      </div>
      <ProfileEditor profile={profile} nhlTeams={nhlTeams} />
    </div>
  );
}

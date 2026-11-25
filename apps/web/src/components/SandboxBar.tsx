import { sandboxAccounts } from "@nhl/sandbox";
import Link from "next/link";
import { actAsAction } from "@/app/sandbox/actions";
import { requireDb } from "@/lib/leagues";
import { sandboxOn } from "@/lib/sandbox";
import { getUser } from "@/lib/session";
import { SandboxSwitch } from "./SandboxSwitch";

/** A strip under the header in sandbox mode: who you are acting as, and a switcher. Renders nothing elsewhere. */
export async function SandboxBar() {
  if (!sandboxOn()) return null;
  const [user, accounts] = await Promise.all([getUser(), sandboxAccounts(requireDb())]);
  return (
    <div className="border-b border-[var(--warn)]/40 bg-[color-mix(in_srgb,var(--warn)_14%,transparent)]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1.5 text-sm">
        <span className="badge badge-warn">Sandbox</span>
        <span className="text-[var(--text-secondary)]">Fake data. Acting as</span>
        <SandboxSwitch action={actAsAction} accounts={accounts.map((a) => ({ id: a.id, name: a.name }))} current={user?.id ?? ""} />
        <Link href="/sandbox" className="link ml-auto font-semibold">Sandbox tools</Link>
      </div>
    </div>
  );
}

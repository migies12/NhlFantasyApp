import { sandboxAccounts } from "@nhl/sandbox";
import Link from "next/link";
import { actAsAction } from "@/app/sandbox/actions";
import { requireDb } from "@/lib/leagues";
import { SANDBOX_OFF_PATH, SANDBOX_ON_PATH, sandboxUpstream } from "@nhl/sandbox/config";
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
        {/* A plain link: the proxy handles it, so it works even if this server is in trouble. */}
        <a href={SANDBOX_OFF_PATH} className="link font-semibold">Leave sandbox</a>
      </div>
    </div>
  );
}

/** On the real site, while the toggle is switched on: a header link into the sandbox. */
export function SandboxEntry() {
  if (!sandboxUpstream(process.env)) return null;
  return (
    <a href={SANDBOX_ON_PATH} className="rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-white/80 hover:text-white" title="Test features with fake leagues. Your real account and leagues aren't touched.">
      Try the sandbox
    </a>
  );
}

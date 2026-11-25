import { sandboxOverview } from "@nhl/sandbox";
import Link from "next/link";
import { cardCls } from "@/components/ui";
import { requireDb } from "@/lib/leagues";
import { requireSandbox } from "@/lib/sandbox";
import { getUser } from "@/lib/session";
import { actAsAction, autopickAction } from "./actions";

export const dynamic = "force-dynamic";

const STAGE: Record<string, string> = { setup: "Setup", drafting: "Drafting", active: "In season", complete: "Season over" };

export default async function SandboxPage() {
  requireSandbox();
  const user = await getUser();
  const leagues = await sandboxOverview(requireDb());
  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <h1 className="page-title">Sandbox</h1>
        <p className="lede">
          Fake managers and leagues on a copy of the real NHL stats (database <code>nhl_sandbox</code>). Sign in as anyone with
          one click to test a feature from every side. Nothing here touches the live site.
        </p>
        <p className="text-sm text-[var(--text-secondary)]">
          Start over any time with <code>pnpm sandbox seed</code> (fake leagues only) or <code>pnpm sandbox reset</code> (also
          re-copies the NHL data).
        </p>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {leagues.map((l) => {
          const mine = l.teams.find((t) => t.managerUserId === user?.id);
          const drafting = l.draftStatus === "in_progress";
          return (
            <section key={l.id} className={`${cardCls} space-y-3`}>
              <div className="flex items-baseline justify-between gap-3">
                <Link href={`/leagues/${l.id}`} className="section-title hover:underline">{l.name}</Link>
                <span className="badge badge-soft">{STAGE[l.status] ?? l.status}</span>
              </div>
              {drafting && (
                <div className="flex flex-wrap gap-2">
                  {mine && (
                    <form action={autopickAction}>
                      <input type="hidden" name="leagueId" value={l.id} />
                      <input type="hidden" name="mode" value="mine" />
                      <button className="btn btn-primary" disabled={l.onClockTeamId === mine.id}>Draft for others until my turn</button>
                    </form>
                  )}
                  <form action={autopickAction}>
                    <input type="hidden" name="leagueId" value={l.id} />
                    <input type="hidden" name="mode" value="one" />
                    <button className="btn">Make the next pick</button>
                  </form>
                  <form action={autopickAction}>
                    <input type="hidden" name="leagueId" value={l.id} />
                    <input type="hidden" name="mode" value="end" />
                    <button className="btn">Finish the draft</button>
                  </form>
                </div>
              )}
              <ul className="divide-y divide-[var(--grid)] text-sm">
                {l.teams.map((t) => {
                  const me = t.managerUserId === user?.id;
                  return (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-1.5">
                      <span className="min-w-0">
                        <span className={me ? "font-semibold text-[var(--action)]" : "font-medium"}>{t.name}</span>
                        <span className="text-[var(--text-secondary)]">
                          {" "}· {t.managerName ?? "no manager"}
                          {t.commissioner ? " · Commissioner" : ""}
                          {l.onClockTeamId === t.id ? " · on the clock" : ""}
                        </span>
                      </span>
                      {t.managerUserId && !me && (
                        <form action={actAsAction}>
                          <input type="hidden" name="userId" value={t.managerUserId} />
                          <input type="hidden" name="next" value={`/leagues/${l.id}`} />
                          <button className="btn shrink-0 !px-3 !py-1 text-xs">Act as</button>
                        </form>
                      )}
                      {me && <span className="badge badge-action shrink-0">You</span>}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

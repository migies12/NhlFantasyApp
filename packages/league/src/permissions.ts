export type LeagueRole = "commissioner" | "member";

export type LeagueAction =
  | "league.view"
  | "league.edit_settings"
  | "league.edit_scoring"
  | "league.manage_invites"
  | "team.rename_own"
  | "team.rename_any"
  | "draft.manage";

const GRANTS: Record<LeagueRole, ReadonlySet<LeagueAction>> = {
  commissioner: new Set<LeagueAction>([
    "league.view",
    "league.edit_settings",
    "league.edit_scoring",
    "league.manage_invites",
    "team.rename_own",
    "team.rename_any",
    "draft.manage",
  ]),
  member: new Set<LeagueAction>(["league.view", "team.rename_own"]),
};

/** Single source of truth for who may do what. A null role means "not in this league". */
export function can(role: LeagueRole | null | undefined, action: LeagueAction): boolean {
  return role ? GRANTS[role].has(action) : false;
}

import type { WeekPlannerView } from "@nhl/league";
import { positionLabel } from "@nhl/league/rules";
import Link from "next/link";
import { PlayerHeadshot, PositionBadge, TeamLogo } from "../Badges";
import { InjuryTag } from "@/components/Injury";
import { NewsButton } from "@/components/PlayerNews";

const weekday = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
const monthDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/**
 * Games left this week: who plays each night, light nights (few NHL games, good for streaming),
 * and how many of those games the lineup slots can start, next to the opponent's numbers.
 */
export function WeekPlanner({ view, leagueId }: { view: WeekPlannerView; leagueId: string }) {
  const { days, players, totals, opponent, week } = view;
  const benchedIds = new Map(days.map((d) => [d.date, new Set(d.benched)]));
  const sorted = [...players].sort((a, b) => (a.slot === "IR" ? 1 : 0) - (b.slot === "IR" ? 1 : 0) || b.gamesLeft - a.gamesLeft || b.fptsPerGame - a.fptsPerGame);
  const chips: [string, string, string?][] = [
    ["Games left", String(totals.gamesLeft), opponent ? String(opponent.totals.gamesLeft) : undefined],
    ["Games you can start", String(totals.starts), opponent ? String(opponent.totals.starts) : undefined],
    ["Games lost to a full lineup", String(totals.benched), opponent ? String(opponent.totals.benched) : undefined],
    ["Projected points left", totals.projected.toFixed(1), opponent ? opponent.totals.projected.toFixed(1) : undefined],
  ];
  const remaining = days.filter((d) => !d.past);
  const light = remaining.filter((d) => d.light);

  return (
    <div className="space-y-4">
      <section className="panel panel-blue">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="section-title">{week.week ? `Week ${week.week}${week.kind === "playoff" ? " (playoffs)" : ""}` : "This week"}, {monthDay(week.start)} – {monthDay(week.end)}</h2>
          {opponent && <span className="text-sm text-[var(--ink-2)]">vs <Link href={`/leagues/${leagueId}/teams/${opponent.id}?view=week`} className="font-semibold text-[var(--ink)] hover:underline">{opponent.name}</Link></span>}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {chips.map(([label, mine, theirs]) => (
            <div key={label} className="chip">
              <div className="stat-label">{label}</div>
              <div className="flex items-baseline gap-2">
                <span className="chip-value">{mine}</span>
                {theirs != null && <span className="num text-sm text-[var(--ink-2)]" title={`${opponent!.name}`}>vs {theirs}</span>}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm text-[var(--ink-2)]">
          {totals.benched > 0
            ? `${totals.benched} game${totals.benched === 1 ? "" : "s"} won't count because every slot that player fits is already full that night. `
            : "Every remaining game fits in your lineup. "}
          {light.length > 0
            ? `Light nights left: ${light.map((d) => weekday(d.date)).join(", ")}. Fewer teams play, so they're good nights to add a player who has a game.`
            : "No light nights left this week."}
          {" "}Projections use each player&rsquo;s fantasy points per game this season.
        </p>
      </section>

      <div className="table-wrap">
        <table className="stat-table">
          <thead>
            <tr>
              <th className="sticky-col">Player</th>
              {days.map((d) => (
                <th key={d.date} className={`text-center ${d.past ? "opacity-50" : ""}`} title={`${d.nhlGames} NHL game${d.nhlGames === 1 ? "" : "s"}${d.light ? " (light night)" : ""}`}>
                  <span className="block">{weekday(d.date)}</span>
                  <span className="block font-normal normal-case tracking-normal">{monthDay(d.date)}</span>
                </th>
              ))}
              <th className="r" title="Games left this week (today on)">Left</th>
              <th className="r" title="Fantasy points per game this season">FPTS/GP</th>
            </tr>
            <tr>
              <th className="sticky-col font-normal normal-case tracking-normal">NHL games</th>
              {days.map((d) => (
                <th key={d.date} className={`text-center font-normal normal-case tracking-normal ${d.past ? "opacity-50" : ""}`}>
                  <span className="num">{d.nhlGames}</span>
                  {d.light && !d.past && <span className="badge badge-warn ml-1">Light</span>}
                </th>
              ))}
              <th /><th />
            </tr>
          </thead>
          <tbody>
            {sorted.map((p) => (
              <tr key={p.playerId} className={p.slot === "IR" ? "opacity-60" : undefined}>
                <td className="sticky-col">
                  <span className="flex items-center gap-3">
                    <PlayerHeadshot src={p.headshotUrl} name={p.name} size={32} />
                    <span className="min-w-0">
                      <Link href={`/players/${p.playerId}`} className="block truncate font-semibold hover:underline">{p.name}</Link>
                      <span className="flex items-center gap-1.5 text-xs text-[var(--ink-2)]">
                        <TeamLogo src={p.nhlLogo} size={16} />{p.nhlTeam ?? "–"} <PositionBadge pos={positionLabel(p.position)} />
                        {p.slot === "IR" && <span className="badge badge-live" title="In your injured reserve slot">IR slot</span>}
                        <InjuryTag playerId={p.playerId} className="!ml-0" />
                        <NewsButton playerId={p.playerId} name={p.name} className="!my-[-8px] !ml-0" />
                      </span>
                    </span>
                  </span>
                </td>
                {days.map((d, i) => {
                  const game = p.schedule[i];
                  const lost = !d.past && p.slot !== "IR" && benchedIds.get(d.date)?.has(p.playerId);
                  return (
                    <td key={d.date} className={`whitespace-nowrap text-center text-xs ${d.past ? "opacity-50" : ""}`}>
                      {game ? (
                        <span className={lost ? "text-[var(--ink-3)] line-through" : "font-semibold"} title={lost ? "Plays, but no open slot that night" : undefined}>{game}</span>
                      ) : (
                        <span className="text-[var(--ink-3)]">·</span>
                      )}
                    </td>
                  );
                })}
                <td className="r font-display text-base font-extrabold">{p.slot === "IR" ? "–" : p.gamesLeft}</td>
                <td className="r">{p.fptsPerGame.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className="sticky-col text-sm font-semibold">Starts / slots</td>
              {days.map((d) => (
                <td key={d.date} className={`num text-center text-sm ${d.past ? "opacity-50" : ""} ${!d.past && d.benched.length ? "text-[var(--gold)]" : ""}`} title={d.benched.length ? `${d.benched.length} playing on the bench` : undefined}>
                  {d.past ? "–" : `${d.starts.length}/${d.startSlots}`}
                </td>
              ))}
              <td className="r num font-semibold">{totals.starts}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="text-xs text-[var(--ink-2)]">
        Struck-through games are nights a player plays but every slot they fit is taken, so that game won&rsquo;t score. Use Auto-set week on the Lineup tab to start the best players each night.
      </p>
    </div>
  );
}

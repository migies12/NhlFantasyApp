import { NhlClient, seasonForDate } from "@nhl/api";
import { createDb } from "@nhl/db";
import { CATCH_UP_EVERY_MS, INJURIES_EVERY_MS, dailyRefreshDue, easternDate, isInPlay, nextPollDelay } from "./live";
import { addDays, backfillScoringPlays, catchUpGames, dailyRefresh, DAILY_EVERY_HOURS, lastDailyRefresh, liveCycle, processGame, processPendingGames, recordRun, syncConfirmedStarters, syncRosters, syncSchedule, syncSpecialTeams, syncStandings, syncSeasonTotals, syncInjuries, syncNews } from "./jobs";

const HELP = `Usage:
  pnpm ingest daily                 Sync last 3 days of schedule, standings, rosters; process finished games
  pnpm ingest season <20252026>     Backfill a whole season (schedule + every finished game)
  pnpm ingest game <gameId>         (Re)process one game
  pnpm ingest rosters               Refresh rosters and player bios
  pnpm ingest today                 Quick refresh for game days: today's scores, finished games,
                                    confirmed starting goalies, special-teams units (run often)
  pnpm ingest live [--once]         Live watcher: keeps today's games, scores and fantasy points current,
                                    every minute while games are on, then sleeps until the next puck drop.
                                    Also catches up missed finals (every 30 min) and, with no game on, refreshes
                                    standings, rosters, units and season totals (every 12 h). Injury
                                    report and player news every 15 minutes.
                                    Leave it running next to the live server (see docs/OPERATIONS.md)
  pnpm ingest injuries              Replace the injury report (IR, out, day to day, suspended) from ESPN
  pnpm ingest news [days]           Add new player news (RotoWire notes via ESPN); fills the last 7 days by default
  pnpm ingest units [20262027]      Recompute PP1/PP2/PK1/PK2 from recent games
  pnpm ingest schedule [20262027]   Load the whole season's schedule, future games included (for fantasy weeks)
  pnpm ingest totals [from] [to]    Season totals for every player from the NHL stats API, for past seasons
                                    and career pages (default: 2010-11 through this season)
  pnpm ingest plays [20262027]      Recompute PPA/SHG/SHA/GWG/faceoffs for processed games from stored events`;

/** One line the auto-refresh status can show. */
function summarize(r: { scheduled: number; ok: number; failed: unknown[]; starters: number; units: number }) {
  console.log(`${r.ok} new games processed, ${r.failed.length} failed, ${r.starters} confirmed starters, ${r.units} unit spots, ${r.scheduled} games on the schedule checked`);
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  const db = createDb();
  const api = new NhlClient();
  const today = new Date().toISOString().slice(0, 10);

  switch (cmd) {
    case "daily":
      await recordRun(db, "daily", async () => {
        const scheduled = await syncSchedule(db, api, addDays(today, -3), addDays(today, 14));
        await syncStandings(db, api);
        await syncRosters(db, api);
        await syncInjuries(db, api).catch((e) => console.error(`injuries failed: ${String(e)}`));
        await syncNews(db, api).catch((e) => console.error(`news failed: ${String(e)}`));
        const res = await processPendingGames(db, api);
        const starters = await syncConfirmedStarters(db, api, today);
        const units = await syncSpecialTeams(db, seasonForDate(new Date()));
        return { scheduled, ...res, starters, units };
      }).then(summarize);
      break;
    case "today":
      await recordRun(db, "today", async () => {
        const scheduled = await syncSchedule(db, api, addDays(today, -1), today);
        await syncInjuries(db, api).catch((e) => console.error(`injuries failed: ${String(e)}`));
        await syncNews(db, api).catch((e) => console.error(`news failed: ${String(e)}`));
        const res = await processPendingGames(db, api);
        const starters = await syncConfirmedStarters(db, api, today);
        const units = await syncSpecialTeams(db, seasonForDate(new Date()));
        return { scheduled, ...res, starters, units };
      }).then(summarize);
      break;
    case "live": {
      const stamp = () => new Date().toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
      // The sandbox keeps its own copy of the NHL tables; LIVE_ALSO_DATABASE_URLS keeps those copies live too,
      // reusing this pass's responses (no extra NHL requests for live games).
      const extra = (process.env.LIVE_ALSO_DATABASE_URLS ?? "").split(",").map((u) => u.trim()).filter(Boolean);
      const cached = new NhlClient({ cache: true });
      const targets = [
        { name: "", db, lastCatchUp: 0, lastInjuries: 0 },
        ...extra.map((u) => ({ name: ` [${u.split("/").pop()}]`, db: createDb(u), lastCatchUp: 0, lastInjuries: 0 })),
      ];
      for (;;) {
        let wait = 60_000;
        cached.clearCache();
        for (const [i, t] of targets.entries()) {
          try {
            // Missed finals and schedule changes first (on start, then every 30 minutes).
            if (Date.now() - t.lastCatchUp >= CATCH_UP_EVERY_MS) {
              const c = await catchUpGames(t.db, cached, easternDate(new Date()), () => {});
              t.lastCatchUp = Date.now();
              if (c.ok || c.failed) console.log(`${stamp()} ET${t.name}: catch-up processed ${c.ok} finished games${c.failed ? `, ${c.failed} failed` : ""}`);
            }
            // Injury report (one ESPN request): pre-game scratches and IR moves show up within 15 minutes.
            if (Date.now() - t.lastInjuries >= INJURIES_EVERY_MS) {
              t.lastInjuries = Date.now();
              const inj = await recordRun(t.db, "watcher:injuries", () => syncInjuries(t.db, cached, () => {})).catch((e) => {
                console.error(`${stamp()} ET${t.name}: injury report failed: ${String(e).slice(0, 300)}`);
                return null;
              });
              if (inj && i === 0) console.log(`${stamp()} ET: injury report: ${inj.matched} players${inj.unmatched.length ? `, not matched: ${inj.unmatched.join(", ")}` : ""}`);
              // Player news on the same beat (usually one ESPN request: it stops at the first item it already has).
              const news = await recordRun(t.db, "watcher:news", () => syncNews(t.db, cached, { log: () => {} })).catch((e) => {
                console.error(`${stamp()} ET${t.name}: player news failed: ${String(e).slice(0, 300)}`);
                return null;
              });
              if (news && i === 0 && news.added) console.log(`${stamp()} ET: player news: ${news.added} new${news.unmatched.length ? `, not matched: ${news.unmatched.join(", ")}` : ""}`);
            }
            const r = await liveCycle(t.db, cached, new Date(), () => {});
            const now = new Date();
            const anyInPlay = r.games.some((g) => isInPlay(g, now));
            // Standings, rosters, units and season totals once nothing is on the ice.
            if (dailyRefreshDue(await lastDailyRefresh(t.db), now, anyInPlay, DAILY_EVERY_HOURS)) {
              const d = await dailyRefresh(t.db, cached, now, () => {});
              console.log(`${stamp()} ET${t.name}: full refresh done (standings, rosters, ${d.units} unit spots, ${d.totals} season-total lines)`);
            }
            if (i === 0) {
              wait = nextPollDelay(r.games, new Date());
              const on = r.games.filter((g) => g.state === "LIVE" || g.state === "CRIT").length;
              console.log(`${stamp()} ET: ${r.games.length} games today, ${on} on now, ${r.live} updated, ${r.finished} finished${r.failed ? `, ${r.failed} failed` : ""}${targets.length > 1 ? ` (also ${targets.length - 1} mirror)` : ""}; next check in ${Math.round(wait / 60_000)} min`);
            }
          } catch (e) {
            console.error(`${stamp()} ET${t.name}: live check failed: ${String((e as { cause?: unknown })?.cause ?? e).slice(0, 300)}`);
          }
        }
        if (arg === "--once") break;
        await new Promise((r) => setTimeout(r, wait));
      }
      break;
    }
    case "schedule": {
      const season = Number(arg ?? seasonForDate(new Date()));
      const n = await recordRun(db, `schedule:${season}`, () => syncSchedule(db, api, `${String(season).slice(0, 4)}-09-15`, `${String(season).slice(4)}-07-01`));
      console.log(`${n} games on the ${season} schedule`);
      break;
    }
    case "plays": {
      const season = Number(arg ?? seasonForDate(new Date()));
      console.log(`${await recordRun(db, `plays:${season}`, () => backfillScoringPlays(db, season))} games recomputed`);
      break;
    }
    case "units":
      console.log({ assigned: await syncSpecialTeams(db, Number(arg ?? seasonForDate(new Date()))) });
      break;
    case "season": {
      const season = Number(arg ?? seasonForDate(new Date()));
      const start = `${String(season).slice(0, 4)}-09-15`;
      const end = `${String(season).slice(4)}-07-01`;
      await recordRun(db, `season:${season}`, async () => {
        const scheduled = await syncSchedule(db, api, start, end < today ? end : today);
        await syncStandings(db, api);
        await syncRosters(db, api);
        const res = await processPendingGames(db, api, season);
        const units = await syncSpecialTeams(db, season);
        return { scheduled, ...res, units };
      });
      break;
    }
    case "game":
      if (!arg) throw new Error("game id required");
      console.log(await processGame(db, api, Number(arg)));
      break;
    case "totals": {
      const current = seasonForDate(new Date());
      const from = Math.floor(Number(arg ?? 20102011) / 10000);
      const to = Math.floor(Number(process.argv[4] ?? current) / 10000);
      const n = await recordRun(db, `totals:${from}-${to}`, async () => {
        let rows = 0;
        for (let y = from; y <= to; y++) rows += await syncSeasonTotals(db, api, y * 10000 + y + 1);
        return rows;
      });
      console.log(`${n} player-season lines loaded`);
      break;
    }
    case "news": {
      const days = Number(arg ?? 7);
      const r = await recordRun(db, "news", () => syncNews(db, api, { days: Number.isFinite(days) && days > 0 ? days : 7 }));
      console.log(`${r.read} items read, ${r.added} new${r.unmatched.length ? `, not matched: ${r.unmatched.join(", ")}` : ""}`);
      break;
    }
    case "injuries": {
      const r = await recordRun(db, "injuries", () => syncInjuries(db, api));
      console.log(`${r.reports} reports, ${r.matched} matched to NHL players${r.unmatched.length ? `, not matched: ${r.unmatched.join(", ")}` : ""}`);
      break;
    }
    case "rosters":
      await syncRosters(db, api);
      break;
    default:
      console.log(HELP);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

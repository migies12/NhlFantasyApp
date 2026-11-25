import { NhlClient, seasonForDate } from "@nhl/api";
import { createDb } from "@nhl/db";
import { addDays, backfillScoringPlays, processGame, processPendingGames, recordRun, syncConfirmedStarters, syncRosters, syncSchedule, syncSpecialTeams, syncStandings } from "./jobs";

const HELP = `Usage:
  pnpm ingest daily                 Sync last 3 days of schedule, standings, rosters; process finished games
  pnpm ingest season <20252026>     Backfill a whole season (schedule + every finished game)
  pnpm ingest game <gameId>         (Re)process one game
  pnpm ingest rosters               Refresh rosters and player bios
  pnpm ingest today                 Quick refresh for game days: today's scores, finished games,
                                    confirmed starting goalies, special-teams units (run often)
  pnpm ingest units [20262027]      Recompute PP1/PP2/PK1/PK2 from recent games
  pnpm ingest schedule [20262027]   Load the whole season's schedule, future games included (for fantasy weeks)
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
        const res = await processPendingGames(db, api);
        const starters = await syncConfirmedStarters(db, api, today);
        const units = await syncSpecialTeams(db, seasonForDate(new Date()));
        return { scheduled, ...res, starters, units };
      }).then(summarize);
      break;
    case "today":
      await recordRun(db, "today", async () => {
        const scheduled = await syncSchedule(db, api, addDays(today, -1), today);
        const res = await processPendingGames(db, api);
        const starters = await syncConfirmedStarters(db, api, today);
        const units = await syncSpecialTeams(db, seasonForDate(new Date()));
        return { scheduled, ...res, starters, units };
      }).then(summarize);
      break;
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

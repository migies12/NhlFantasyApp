import { NhlClient, seasonForDate } from "@nhl/api";
import { createDb } from "@nhl/db";
import { addDays, processGame, processPendingGames, recordRun, syncRosters, syncSchedule, syncStandings } from "./jobs";

const HELP = `Usage:
  pnpm ingest daily                 Sync last 3 days of schedule, standings, rosters; process finished games
  pnpm ingest season <20252026>     Backfill a whole season (schedule + every finished game)
  pnpm ingest game <gameId>         (Re)process one game
  pnpm ingest rosters               Refresh rosters and player bios`;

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
        return { scheduled, ...res };
      });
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
        return { scheduled, ...res };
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

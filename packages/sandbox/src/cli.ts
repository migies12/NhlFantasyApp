/**
 * Sandbox commands (run from the repo root):
 *
 *   pnpm sandbox reset   Recreate nhl_sandbox: migrations, a fresh copy of the NHL data, fake leagues
 *   pnpm sandbox seed    Replace only the fake accounts and leagues (keeps the copied NHL data)
 *   pnpm sandbox stats   Re-copy the NHL data only (after an ingest), then re-seed
 *
 * The source is DATABASE_URL (the live `nhl` database by default). The sandbox is SANDBOX_DATABASE_URL,
 * or the same server with the database name `nhl_sandbox`. Nothing is ever written to the source.
 */
import { createDb } from "@nhl/db";
import { databaseName } from "./config";
import { copyStats, recreateDatabase, wipeLeagues, withDatabase, assertSandboxTarget, STATS_TABLES } from "./database";
import { seed } from "./seed";
import postgres from "postgres";

const source = process.env.DATABASE_URL ?? "postgres://nhl:nhl@localhost:5432/nhl";
const target = process.env.SANDBOX_DATABASE_URL ?? withDatabase(source, "nhl_sandbox");
const log = (s: string) => console.log(s);

async function runSeed() {
  log(`Seeding fake leagues into ${databaseName(target)}…`);
  const db = createDb(target);
  const started = Date.now();
  const res = await seed(db, { log });
  log(`\nDone in ${Math.round((Date.now() - started) / 1000)}s: ${res.users} fake accounts.`);
  for (const l of res.leagues) log(`  ${l.name.padEnd(24)} ${l.stage}`);
  log(`\nStart the sandbox app with: pnpm sandbox:dev  (http://localhost:3003)`);
  // postgres-js keeps the pool open; exit explicitly.
  process.exit(0);
}

async function main() {
  const cmd = process.argv[2] ?? "help";
  assertSandboxTarget(target, source);
  if (cmd === "reset") {
    log(`Recreating ${databaseName(target)} (copying NHL data from ${databaseName(source)}, read only)…`);
    await recreateDatabase(target);
    await copyStats(source, target, log);
    await runSeed();
  } else if (cmd === "seed") {
    await wipeLeagues(target);
    await runSeed();
  } else if (cmd === "stats") {
    const sql = postgres(target, { max: 1, onnotice: () => {} });
    await sql.unsafe(`TRUNCATE ${STATS_TABLES.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);
    await sql.end();
    await wipeLeagues(target);
    await copyStats(source, target, log);
    await runSeed();
  } else {
    log("Usage: pnpm sandbox <reset|seed|stats>\n  reset  recreate the sandbox database from scratch\n  seed   replace the fake accounts and leagues only\n  stats  re-copy the NHL data, then re-seed");
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

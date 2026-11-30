/**
 * Creating the sandbox database: a fresh database with the app's migrations, plus a copy of the real
 * NHL data (players, games, stats) from the source database. Accounts and leagues are never copied.
 */
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { databaseName, isSandboxDatabase, SANDBOX_DB_SUFFIX } from "./config";

/** NHL fact and derived tables, parents first so foreign keys hold while copying. */
export const STATS_TABLES = [
  "teams",
  "players",
  "games",
  "events",
  "shifts",
  "player_game_stats",
  "player_game_onice",
  "team_units",
  "game_starters",
  "ingest_runs",
  "player_season_totals",
  "player_injuries",
  "player_news",
] as const;

const MIGRATIONS = fileURLToPath(new URL("../../db/migrations", import.meta.url));

export function withDatabase(url: string, name: string): string {
  const u = new URL(url);
  u.pathname = `/${name}`;
  return u.toString();
}

/** Refuses anything that isn't clearly a sandbox database, so a typo can't wipe real data. */
export function assertSandboxTarget(target: string, source?: string) {
  if (!isSandboxDatabase(target)) {
    throw new Error(`Refusing to touch "${databaseName(target)}": the sandbox database name must end with "${SANDBOX_DB_SUFFIX}".`);
  }
  if (source && databaseName(source) === databaseName(target) && new URL(source).host === new URL(target).host) {
    throw new Error("The sandbox and the source database are the same.");
  }
}

const quote = (id: string) => `"${id.replace(/"/g, '""')}"`;

/** Drops and recreates the sandbox database, then applies every migration. */
export async function recreateDatabase(target: string) {
  assertSandboxTarget(target);
  const name = databaseName(target)!;
  const admin = postgres(withDatabase(target, "postgres"), { max: 1, onnotice: () => {} });
  try {
    await admin.unsafe(`DROP DATABASE IF EXISTS ${quote(name)} WITH (FORCE)`);
    await admin.unsafe(`CREATE DATABASE ${quote(name)}`);
  } finally {
    await admin.end();
  }
  const sql = postgres(target, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(sql), { migrationsFolder: MIGRATIONS });
  } finally {
    await sql.end();
  }
}

async function columns(sql: postgres.Sql, table: string): Promise<string[]> {
  const rows = await sql<{ column_name: string }[]>`
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = ${table}
    order by ordinal_position`;
  return rows.map((r) => r.column_name);
}

/** Streams the NHL tables from source to sandbox with COPY. Returns rows copied per table. */
export async function copyStats(source: string, target: string, log: (s: string) => void = () => {}) {
  assertSandboxTarget(target, source);
  const src = postgres(source, { max: 1, onnotice: () => {} });
  const dst = postgres(target, { max: 1, onnotice: () => {} });
  const counts: Record<string, number> = {};
  try {
    for (const table of STATS_TABLES) {
      const have = new Set(await columns(src, table));
      const cols = (await columns(dst, table)).filter((c) => have.has(c));
      if (cols.length === 0) {
        log(`  ${table}: not in the source database, skipped`);
        continue;
      }
      const list = cols.map(quote).join(", ");
      const readable = await src.unsafe(`COPY (SELECT ${list} FROM ${quote(table)}) TO STDOUT`).readable();
      const writable = await dst.unsafe(`COPY ${quote(table)} (${list}) FROM STDIN`).writable();
      await pipeline(readable, writable);
      const [{ n }] = (await dst.unsafe(`SELECT count(*)::int AS n FROM ${quote(table)}`)) as unknown as [{ n: number }];
      counts[table] = n;
      log(`  ${table}: ${n.toLocaleString()} rows`);
    }
    // Serial ids continue after the copied rows.
    const serials = await dst<{ table_name: string; column_name: string }[]>`
      select table_name, column_name from information_schema.columns
      where table_schema = 'public' and column_default like 'nextval(%'`;
    for (const s of serials) {
      await dst.unsafe(
        `SELECT setval(pg_get_serial_sequence('${quote(s.table_name)}', '${s.column_name}'), coalesce((SELECT max(${quote(s.column_name)}) FROM ${quote(s.table_name)}), 0) + 1, false)`,
      );
    }
  } finally {
    await src.end();
    await dst.end();
  }
  return counts;
}

/** Deletes every account and league (and everything hanging off them), keeping the NHL data. */
export async function wipeLeagues(target: string) {
  assertSandboxTarget(target);
  const sql = postgres(target, { max: 1, onnotice: () => {} });
  try {
    await sql.unsafe(`TRUNCATE users, sessions, accounts, verifications, user_profiles, images, leagues RESTART IDENTITY CASCADE`);
  } finally {
    await sql.end();
  }
}

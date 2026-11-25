import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export function createDb(url = process.env.DATABASE_URL) {
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.");
  const sql = postgres(url, { max: 5 });
  return drizzle(sql, { schema });
}

export type Db = ReturnType<typeof createDb>;

import path from "node:path";
import type { NextConfig } from "next";

// Next.js only reads .env files from apps/web, but the repo keeps one .env at the root
// (shared with the ingest jobs). Load it here; variables already set (e.g. on Vercel) win.
try {
  process.loadEnvFile(path.resolve(process.cwd(), "../../.env"));
} catch {
  // no root .env: fine in hosted environments
}

const config: NextConfig = {
  // The sandbox server builds into its own folder (scripts/sandbox-dev.sh), away from the live .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Internal workspace packages ship TypeScript source.
  transpilePackages: ["@nhl/api", "@nhl/db", "@nhl/league", "@nhl/stats", "@nhl/sandbox"],
  serverExternalPackages: ["postgres"],
};

export default config;

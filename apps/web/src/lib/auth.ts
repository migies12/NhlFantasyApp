import "server-only";
import { accounts, sessions, users, verifications } from "@nhl/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { SANDBOX_COOKIE_PREFIX, sandboxEnabled } from "@nhl/sandbox/config";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "./db";

const db = getDb();

/**
 * Email + password accounts stored in our own Postgres (works locally and on Vercel + Neon).
 * Add Google/Apple sign-in later via `socialProviders`; magic links need an email sender.
 */
export const auth = betterAuth({
  appName: "Rink Lab",
  // Left unset locally, Better Auth uses the request's own origin (so localhost and an ngrok link both work).
  baseURL: process.env.BETTER_AUTH_URL || undefined,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
  database: db
    ? drizzleAdapter(db, { provider: "pg", schema: { user: users, session: sessions, account: accounts, verification: verifications } })
    : undefined,
  emailAndPassword: { enabled: true, minPasswordLength: 8, autoSignIn: true },
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
  telemetry: { enabled: false },
  // The sandbox server shares the site's address (see proxy.ts), so its cookies get their own names.
  advanced: sandboxEnabled(process.env) ? { cookiePrefix: SANDBOX_COOKIE_PREFIX } : undefined,
  plugins: [nextCookies()],
});

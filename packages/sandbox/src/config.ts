/**
 * Sandbox ("dev mode") settings shared by the seed CLI and the web app. Pure: no database, no Node APIs.
 *
 * The sandbox is a separate database (nhl_sandbox) full of fake managers and leagues. The web app turns on
 * its account switcher only when every guard in `sandboxEnabled` passes, so the live site can never offer it.
 */

/** Every fake account's email ends with this. The switcher refuses any other account. */
export const SANDBOX_EMAIL_DOMAIN = "@sandbox.test";

/** Shared password of every fake account (test value: these accounts exist only in the sandbox database). */
export const SANDBOX_PASSWORD = "sandbox-only-password";

/** The account Mig plays as by default: commissioner of most sandbox leagues. */
export const SANDBOX_HOME_EMAIL = `mig${SANDBOX_EMAIL_DOMAIN}`;

/** A database name counts as a sandbox only when it ends with this. */
export const SANDBOX_DB_SUFFIX = "_sandbox";

export function databaseName(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return decodeURIComponent(new URL(url).pathname.replace(/^\//, "")) || null;
  } catch {
    return null;
  }
}

export const isSandboxDatabase = (url: string | undefined) => !!databaseName(url)?.endsWith(SANDBOX_DB_SUFFIX);

export const isSandboxEmail = (email: string) => email.toLowerCase().endsWith(SANDBOX_EMAIL_DOMAIN);

/**
 * True only when all three hold: RINK_LAB_SANDBOX=1, the app is not a production build (`next start`),
 * and DATABASE_URL points at a database whose name ends in "_sandbox".
 */
export function sandboxEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.RINK_LAB_SANDBOX === "1" && env.NODE_ENV !== "production" && isSandboxDatabase(env.DATABASE_URL);
}

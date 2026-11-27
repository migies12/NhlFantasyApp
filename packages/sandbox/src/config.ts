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

type Env = Record<string, string | undefined>;

/**
 * True for the sandbox server itself: RINK_LAB_SANDBOX=1 and DATABASE_URL points at a database whose name
 * ends in "_sandbox". The live server runs on `nhl` without the flag, so it never turns the switcher on.
 */
export function sandboxEnabled(env: Env = process.env): boolean {
  return env.RINK_LAB_SANDBOX === "1" && isSandboxDatabase(env.DATABASE_URL);
}

/* ------------------------------------------------------------------ *
 * Sandbox toggle on the shared site (temporary, for the testing phase) *
 * ------------------------------------------------------------------ */

/** Visitors with this cookie set to "sandbox" are served by the sandbox server instead of the real app. */
export const SANDBOX_MODE_COOKIE = "rinklab-mode";

/** The sandbox server's sign-in cookies use this prefix, so they never replace a visitor's real sign-in. */
export const SANDBOX_COOKIE_PREFIX = "rinklab-sandbox";

export const SANDBOX_ON_PATH = "/sandbox-mode/on";
export const SANDBOX_OFF_PATH = "/sandbox-mode/off";

/**
 * The single on/off switch for the toggle: the real server offers "Try the sandbox" only when
 * RINK_LAB_SANDBOX_UPSTREAM is the sandbox server's address (for example http://localhost:3003).
 * Unset it (and restart) to turn the toggle off for everyone.
 */
export function sandboxUpstream(env: Env = process.env): string | null {
  if (sandboxEnabled(env)) return null; // the sandbox never forwards to itself
  const v = env.RINK_LAB_SANDBOX_UPSTREAM?.trim();
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:" ? u.origin : null;
  } catch {
    return null;
  }
}

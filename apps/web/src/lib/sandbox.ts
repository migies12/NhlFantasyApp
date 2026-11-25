import "server-only";
import { sandboxEnabled } from "@nhl/sandbox/config";
import { notFound } from "next/navigation";

/**
 * Sandbox (dev mode) is on only with RINK_LAB_SANDBOX=1, a non-production build and a database named *_sandbox.
 * The live site (`next start` on the `nhl` database) fails two of those three checks.
 */
export const sandboxOn = () => sandboxEnabled(process.env);

/** Pages and actions that only exist in the sandbox answer 404 everywhere else. */
export function requireSandbox() {
  if (!sandboxOn()) notFound();
}

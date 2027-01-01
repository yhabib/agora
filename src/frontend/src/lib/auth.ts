import { AuthClient } from "@icp-sdk/auth/client";
import type { Identity } from "@icp-sdk/core/agent";
import { errorMessage } from "../api/types";
import { canisterEnv } from "./ic";

/** The Internet Identity of a local network that has `ii: true`. Only a build with `VITE_II=local` uses it. */
function localII() {
  return {
    identityProvider: {
      authorizeUrl: `http://id.ai.localhost:${window.location.port}/authorize`,
      canisterId: "rdmx6-jaaaa-aaaaa-aaadq-cai",
    },
    agentOptions: { rootKey: canisterEnv().rootKey },
  };
}

// One client for the page. Mainnet II by default (no identityProvider).
// No derivationOrigin: Agora does not publish `/.well-known/ii-derivation-origin`, so II uses the origin of the page.
let authClient: AuthClient | null = null;
export function client(): AuthClient {
  authClient ??= new AuthClient(import.meta.env.VITE_II === "local" ? localII() : undefined);
  return authClient;
}

// The library waits 120 s for the first answer of the II window. If the window closes, it stops sooner.
const NO_ANSWER_LIMIT = 115_000;
let startedAt = 0;

/** Opens the II window, so the call must be in the task of a click. */
export function openSignIn(): Promise<Identity> {
  startedAt = Date.now();
  return client().signIn();
}

/**
 * True if a failed `getIdentity` needs a new sign-in. Each other error, for example no network, can work later.
 * The library does not export each class, so the name decides.
 */
export function needsSignIn(e: unknown): boolean {
  return !client().isAuthenticated() || (e instanceof Error && /^Session\w+Error$/.test(e.name));
}

/** The text for a failed `openSignIn`, or `null` if the person cancelled. */
export function signInError(e: unknown): string | null {
  const msg = errorMessage(e);
  if (/closed|cancel|abort|supersed/i.test(msg)) return null;
  // The library gives this error for a closed window and for a window that does not answer.
  if (/could not be established/i.test(msg) && Date.now() - startedAt < NO_ANSWER_LIMIT) return null;
  return `Sign-in failed: ${msg}`;
}

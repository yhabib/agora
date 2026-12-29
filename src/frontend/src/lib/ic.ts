import { safeGetCanisterEnv } from "@icp-sdk/core/agent/canister-env";
import { IS_MOCK } from "./boot";

export { IS_MOCK };
export const MOCK_CANISTER_ID = "uxrrr-q7777-77774-qaaaq-cai";

interface AgoraCanisterEnv {
  readonly "PUBLIC_CANISTER_ID:backend"?: string;
}

/** Canister ids and root key from the `ic_env` cookie (set by the asset canister, or the Vite dev server). */
export function canisterEnv(): { backendId: string | undefined; rootKey: Uint8Array | undefined } {
  const env = safeGetCanisterEnv<AgoraCanisterEnv>();
  return { backendId: env?.["PUBLIC_CANISTER_ID:backend"], rootKey: env?.IC_ROOT_KEY };
}

function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".localhost");
}

/** The network argument of `icp` for the canisters of this page. */
export function networkFlag(): string {
  return !IS_MOCK && isLocalHost(window.location.hostname) ? "-n local" : "-n ic";
}

/**
 * Base URL of the backend's public HTTP API, as client apps will call it.
 * Mainnet: https://<id>.icp.net. Local network: http://<id>.localhost:<gateway port>.
 */
export function backendBaseUrl(canisterId: string): string {
  const { hostname, port, protocol } = window.location;
  if (!IS_MOCK && isLocalHost(hostname)) {
    // Served by the local gateway (frontend.local.localhost:8000) or by Vite with a known gateway.
    let gwPort = port;
    if (__LOCAL_GATEWAY__) {
      try {
        gwPort = new URL(__LOCAL_GATEWAY__).port;
      } catch {
        /* keep page port */
      }
    }
    return `${protocol}//${canisterId}.localhost${gwPort ? `:${gwPort}` : ""}`;
  }
  return `https://${canisterId}.icp.net`;
}

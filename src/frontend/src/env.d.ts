/// <reference types="vite/client" />

declare const __LOCAL_GATEWAY__: string;
declare const __APP_VERSION__: string;
/** `AGORA_SITE_URL` of the build, or "". With an address, the build has the landing page. */
declare const __SITE_URL__: string;

interface ImportMetaEnv {
  readonly VITE_MOCK?: string;
  /** `local`: sign in with the Internet Identity of the local network, for tests. */
  readonly VITE_II?: string;
}

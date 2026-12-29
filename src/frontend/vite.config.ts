import { defineConfig, type Plugin, type ServerOptions } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { icpBindgen } from "@icp-sdk/bindgen/plugins/vite";
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BACKEND = "backend";

/**
 * The address of the install: `AGORA_SITE_URL=https://<your address> npm run build`.
 * With it, `/` is the landing page, and the page names this address in its tags. Without it, `/` is a small sign-in
 * page, and no file has an address.
 */
const SITE_URL = process.env.AGORA_SITE_URL ?? "";
if (SITE_URL && !/^https:\/\/[a-z0-9.-]+$/.test(SITE_URL))
  throw new Error(`AGORA_SITE_URL is "${SITE_URL}". It must be an https address with no path and no slash at the end.`);

/** Puts the tags of the landing page into `index.html`. Without an address, search engines must not list the page. */
function siteHead(): Plugin {
  return {
    name: "agora-site-head",
    transformIndexHtml(html) {
      const slot = /<title>[\s\S]*?<!--[\s\S]*?-->/;
      const tags = SITE_URL
        ? readFileSync("./src/landing/head.html", "utf-8").trim().replaceAll("{SITE}", SITE_URL)
        : '<title>Agora</title>\n    <meta name="robots" content="noindex" />';
      if (!slot.test(html)) throw new Error("index.html has no title and comment for the tags");
      const page = SITE_URL ? html.replace(/<meta name="description"[^>]*>\s*/, "") : html;
      return page.replace(slot, () => tags);
    },
  };
}

/**
 * Cloud Engine Analytics. The three values belong together. Without them, the page has no script of another origin, so
 * the visits of an install go to nobody.
 */
const ANALYTICS = {
  AGORA_ANALYTICS_SRC: process.env.AGORA_ANALYTICS_SRC ?? "",
  AGORA_ANALYTICS_SITE: process.env.AGORA_ANALYTICS_SITE ?? "",
  AGORA_ANALYTICS_CANISTER: process.env.AGORA_ANALYTICS_CANISTER ?? "",
};
const HAS_ANALYTICS = Object.values(ANALYTICS).some(Boolean);
if (HAS_ANALYTICS) {
  // `connect-src` in `public/_headers` permits these hosts, and the script sends its events to the canister.
  const FORMATS: Record<keyof typeof ANALYTICS, [RegExp, string]> = {
    AGORA_ANALYTICS_SRC: [/^https:\/\/[a-z0-9.-]+\/[\w./-]+\.js$/, "the https address of a .js file"],
    AGORA_ANALYTICS_SITE: [/^[\w.-]+$/, "a name of letters, digits, dots, hyphens and underscores"],
    AGORA_ANALYTICS_CANISTER: [/^https:\/\/[a-z0-9-]+\.(icp\.net|icp0\.io)$/, "https://<canister id>.icp.net, with no slash at the end"],
  };
  for (const [name, [format, text]] of Object.entries(FORMATS)) {
    const value = ANALYTICS[name as keyof typeof ANALYTICS];
    if (!format.test(value)) throw new Error(`${name} is "${value}". It must be ${text}. Set the three analytics values, or none.`);
  }
}

/** Puts the analytics script into the page, and its origin into the policy of `_headers`. */
function analytics(): Plugin {
  const { AGORA_ANALYTICS_SRC: src, AGORA_ANALYTICS_SITE: site, AGORA_ANALYTICS_CANISTER: canister } = ANALYTICS;
  return {
    name: "agora-analytics",
    transformIndexHtml(html) {
      const tag = `<script defer src="${src}" data-site-id="${site}" data-canister-url="${canister}"></script>`;
      return html.replace("  </body>", () => `    ${tag}\n  </body>`);
    },
    writeBundle({ dir }) {
      const file = join(dir!, "_headers");
      const headers = readFileSync(file, "utf-8");
      const policy = "script-src 'self';";
      if (!headers.includes(policy)) throw new Error(`public/_headers has no "${policy}"`);
      writeFileSync(file, headers.replace(policy, () => `script-src 'self' ${new URL(src).origin};`));
    },
  };
}

/**
 * `@icp-sdk/bindgen`'s Candid parser rejects named method arguments
 * (`(apiKey : text, …)`), which are valid Candid. Strip comments and argument
 * names into a cached copy, quote keyword field names (`principal :`) (keeping the `backend.did` file name, which names
 * the generated module) and generate bindings from that.
 */
function sanitizedDid(): string {
  const src = readFileSync("../backend/backend.did", "utf-8");
  const out = src
    .replace(/\/\/[^\n]*/g, "")
    .replace(/([(,]\s*)[A-Za-z_][A-Za-z0-9_]*\s*:\s*(?=[A-Za-z(])/g, "$1")
    // Candid keywords used as record field names must be quoted.
    .replace(
      /([{;]\s*)(principal|func|record|variant|vec|opt|blob|text|nat|int|bool|null|reserved|empty|query)(\s*:)/g,
      '$1"$2"$3',
    );
  mkdirSync("./node_modules/.agora", { recursive: true });
  writeFileSync("./node_modules/.agora/backend.did", out);
  return "./node_modules/.agora/backend.did";
}

/** Writes the modules of each chunk to a file. `scripts/check-dist.mjs` reads it. */
function chunkModules(): Plugin {
  return {
    name: "agora-chunk-modules",
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).flatMap((c) => (c.type === "chunk" ? [[c.fileName, c.moduleIds]] : []));
      writeFileSync("./node_modules/.agora/modules.json", JSON.stringify(Object.fromEntries(chunks), null, 1));
    },
  };
}

/**
 * Simulates the `ic_env` cookie that the certified-assets canister sets in
 * production, so `safeGetCanisterEnv()` works under `vite dev`.
 * Requires a running local network with the backend deployed.
 */
function getDevServerConfig(): { server: ServerOptions; gateway: string } {
  const environment = process.env.ICP_ENVIRONMENT || "local";
  try {
    const networkStatus = JSON.parse(
      execSync(`icp network status -e ${environment} --json`, {
        encoding: "utf-8",
        stdio: "pipe",
      }),
    ) as { root_key: string; api_url: string };
    const canisterId = execSync(
      `icp canister status ${BACKEND} -e ${environment} --id-only`,
      { encoding: "utf-8", stdio: "pipe" },
    ).trim();
    return {
      gateway: networkStatus.api_url,
      server: {
        headers: {
          "Set-Cookie": `ic_env=${encodeURIComponent(
            `PUBLIC_CANISTER_ID:${BACKEND}=${canisterId}&ic_root_key=${networkStatus.root_key}`,
          )}; SameSite=Lax;`,
        },
        proxy: {
          "/api": { target: networkStatus.api_url, changeOrigin: true },
        },
      },
    };
  } catch {
    console.warn(`
  ⚠  Could not read the local network / "${BACKEND}" canister (environment "${environment}").
     Start it with:   icp network start -d && icp deploy ${BACKEND}
     Or run the UI without a backend:   npm run dev:mock
`);
    return { server: {}, gateway: "" };
  }
}

export default defineConfig(({ command }) => {
  const isMock = process.env.VITE_MOCK === "1";
  const dev = command === "serve" && !isMock ? getDevServerConfig() : null;
  return {
    plugins: [
      react(),
      tailwindcss(),
      icpBindgen({
        didFile: sanitizedDid(),
        outDir: "./src/bindings",
      }),
      chunkModules(),
      siteHead(),
      // The dev server and mock mode load nothing from another origin.
      HAS_ANALYTICS && command === "build" && !isMock ? analytics() : null,
    ],
    define: {
      __LOCAL_GATEWAY__: JSON.stringify(dev?.gateway ?? ""),
      __APP_VERSION__: JSON.stringify((JSON.parse(readFileSync("./package.json", "utf-8")) as { version: string }).version),
      __SITE_URL__: JSON.stringify(SITE_URL),
    },
    server: dev?.server,
    build: { sourcemap: false, chunkSizeWarningLimit: 900, manifest: true },
  };
});

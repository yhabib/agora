// Writes the first page into `dist/index.html`: the landing page, or the small sign-in page if AGORA_SITE_URL is not set.
// It also writes the text for assistants into `dist/llms.txt`. `npm run build` runs it after `vite build`.
import react from "@vitejs/plugin-react";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const PAGE = `${root}dist/index.html`;
const SLOT = '<div id="root"></div>';

// The server code is not in `dist`, so the deploy does not upload it.
await build({
  root,
  configFile: false,
  logLevel: "warn",
  plugins: [react()],
  define: { __SITE_URL__: JSON.stringify(process.env.AGORA_SITE_URL ?? "") },
  build: { ssr: "src/landing/entry-server.tsx", outDir: "node_modules/.agora/ssr", emptyOutDir: true, copyPublicDir: false },
});
const { llms, render } = await import("../node_modules/.agora/ssr/entry-server.js");

const page = readFileSync(PAGE, "utf-8");
if (!page.includes(SLOT)) throw new Error(`prerender: dist/index.html has no ${SLOT}`);
const font = readdirSync(`${root}dist/assets`).find((file) => /^inter-latin-wght-normal-.*\.woff2$/.test(file));
if (!font) throw new Error("prerender: dist/assets has no Latin font file");

const preload = `<link rel="preload" href="/assets/${font}" as="font" type="font/woff2" crossorigin />`;
const markup = await render();
writeFileSync(
  PAGE,
  // Functions, because "$" in a replacement string has a special meaning.
  page.replace(SLOT, () => `<div id="root">${markup}</div>`).replace("</title>", (end) => `${end}\n    ${preload}`),
);
console.log(`prerender: dist/index.html has the ${process.env.AGORA_SITE_URL ? "landing page" : "sign-in page"}`);

writeFileSync(`${root}dist/llms.txt`, llms());
console.log("prerender: dist/llms.txt has the text for assistants");

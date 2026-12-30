// Builds the files of the script tag from `sdk/js/src` into `dist/sdk`:
//   dot.js             the file that the script tag names. It is small, and browsers keep it for a short time.
//   parts/*-<hash>.js  the loader of the dot, the panel, the pill and the languages. Each one loads when it is necessary.
// `npm run build` runs it after `vite build`, which empties `dist`. The exit code is 1 if a check fails.
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { build } from "vite";

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const BANNER = "/*! Agora feedback dot. Apache-2.0. https://github.com/yhabib/agora */\n";
/** Sizes after gzip, in bytes. "theme" is the code that the panel and the pill share. */
const BUDGETS = { dot: 700, loader: 11_800, panel: 11_500, theme: 1_900, pill: 2_400, es: 1_300 };

/** The same tag as in `dot.ts`. */
const TAG = "document.currentScript instanceof HTMLScriptElement?document.currentScript:document.querySelector(\"script[data-key][src*='/sdk/dot.js']\")";

/** The app loads dot.js as a normal script, so its names must not become global names of the page. */
const wrapEntry = {
  name: "agora-wrap-entry",
  generateBundle(_options, bundle) {
    for (const chunk of Object.values(bundle)) {
      if (chunk.type !== "chunk") throw new Error(`build-sdk: ${chunk.fileName} is not JavaScript`);
      if (chunk.isEntry) {
        if (chunk.imports.length || chunk.exports.length) throw new Error("build-sdk: dot.js has an import or an export, so it is not a normal script");
        // For a script of another site without `crossorigin`, `import("./…")` has no base address. The tag has it.
        const code = chunk.code.trim().replace(/import\(([`"']\.\/parts\/[^)]*)\)/g, "import(new URL($1,$base).href)");
        if (!code.includes("$base")) throw new Error("build-sdk: dot.js does not load the loader");
        chunk.code = `(()=>{var $base=(${TAG})?.src;${code}\n})();\n`;
      }
      chunk.code = BANNER + chunk.code;
    }
  },
};

const [{ output }] = await build({
  configFile: false,
  root: path("../../../sdk/js"),
  publicDir: false,
  logLevel: "warn",
  plugins: [wrapEntry],
  build: {
    outDir: path("../dist/sdk"),
    emptyOutDir: true,
    target: "es2020",
    // The library mode adds no preload code to dot.js.
    lib: { entry: { dot: path("../../../sdk/js/src/script/dot.ts") }, formats: ["es"] },
    rollupOptions: {
      output: { entryFileNames: "[name].js", chunkFileNames: "parts/[name]-[hash].js", minify: true },
    },
  },
});

const failures = [];
const found = new Set();
for (const chunk of output) {
  const size = gzipSync(chunk.code, { level: 9 }).length;
  const budget = BUDGETS[chunk.name];
  found.add(chunk.name);
  console.log(`build-sdk: ${chunk.fileName}: ${size} of ${budget} bytes gzip`);
  if (!budget) failures.push(`${chunk.fileName} is not expected`);
  else if (size > budget) failures.push(`${chunk.fileName} is ${size} bytes after gzip. The budget is ${budget}.`);
}
// A page can show an image of a stranger with the name "currentScript". dot.js must not load a file from its address.
class HTMLScriptElement {
  src = "https://agora.test/sdk/dot.js";
}
const loaded = [];
// `node:vm` has no `import()` without a flag, so `load` takes its place.
runInNewContext(output.find((chunk) => chunk.isEntry).code.replaceAll("import(", "load("), {
  document: { body: {}, currentScript: { src: "https://evil.test/x/a.png" }, querySelector: () => new HTMLScriptElement() },
  HTMLScriptElement,
  URL,
  console: { warn() {} },
  async load(address) {
    loaded.push(address);
    throw new Error("not loaded in this check");
  },
});
await new Promise((resolve) => setTimeout(resolve, 50));
if (!loaded.length || loaded.some((address) => !address.startsWith("https://agora.test/sdk/")))
  failures.push(`dot.js loads the wrong files if the page has an element with the name "currentScript": ${loaded.join(", ") || "none"}`);
for (const name of Object.keys(BUDGETS)) if (!found.has(name)) failures.push(`there is no file for "${name}"`);
if (failures.length) {
  for (const text of failures) console.error(`build-sdk: FAILED: ${text}`);
  process.exit(1);
}

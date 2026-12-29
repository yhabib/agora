// Checks the gzip size of the built files, as `tsc` writes them (the app minifies them later).
// A part is all the files that load together. Usage: node scripts/check-size.mjs
import { existsSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const DIST = new URL("../dist/", import.meta.url);

/** The files that `entry` imports, itself included. A dynamic `import()` is a part of its own. */
function graph(entry, skip = [], seen = new Set()) {
  if (seen.has(entry) || skip.includes(entry)) return seen;
  seen.add(entry);
  const source = readFileSync(new URL(entry, DIST), "utf8");
  for (const [, file] of source.matchAll(/^(?:import|export)\b[^;]*?from "\.\/([^"]+)"/gm)) graph(file, skip, seen);
  return seen;
}

const client = [...graph("client.js")];
const loader = [...graph("widget.js", client)];
const parts = [
  ["loader (widget.js)", loader, 11_000],
  ["panel (panel.js)", [...graph("panel.js", [...client, ...loader])], 16_300],
  ["pill (pill.js)", [...graph("pill.js", [...client, ...loader])], 4_800],
  ["client.js", ["client.js"], 3_700],
  ["locales/es.js", ["locales/es.js"], 1_250],
];

let failed = false;
for (const [name, files, budget] of parts) {
  if (!files.every((file) => existsSync(new URL(file, DIST)))) continue;
  const size = gzipSync(Buffer.concat(files.map((file) => readFileSync(new URL(file, DIST)))), { level: 9 }).length;
  const over = size > budget;
  failed ||= over;
  console.log(`${over ? "TOO BIG" : "ok"}  ${name}: ${size} of ${budget} bytes gzip`);
}
if (failed) process.exit(1);

// Writes THIRD-PARTY-NOTICES.txt: the licenses of the software that a release contains.
//   node scripts/notices.mjs           write the file
//   node scripts/notices.mjs --check   fail if the file is not up to date, or a license is not allowed
// Run `npm ci` in src/frontend and `mops install` first. Development tools are not in a release,
// so they are not in the file. Tailwind CSS is the exception: its base styles are in the CSS.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const frontend = join(root, "src/frontend");
const output = join(root, "THIRD-PARTY-NOTICES.txt");
const allowed = new Set(["0BSD", "Apache-2.0", "BSD-3-Clause", "ISC", "MIT", "OFL-1.1"]);
const alsoShipped = new Set(["node_modules/tailwindcss"]);
const read = (file) => readFileSync(file, "utf8").replace(/\r\n/g, "\n").trim();
const errors = [];

/** The text of the license and notice files. The Apache license itself is in LICENSE. */
function texts(dir, license) {
  const files = readdirSync(dir).filter((name) => /^(licen[cs]e|copying|notice)/i.test(name)).sort();
  return files
    .filter((name) => !(license === "Apache-2.0" && !/^notice/i.test(name)))
    .map((name) => read(join(dir, name)));
}

/** The text for a package that names the MIT license, but has no license file. */
const mit = (author) => `Copyright (c) ${author}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

const entries = [];
const add = (name, version, license, source, text) => {
  if (!allowed.has(license)) errors.push(`${name} ${version} has the license '${license}', which is not in the list of this script`);
  entries.push({ name, version, license, source, text });
};

const lock = JSON.parse(read(join(frontend, "package-lock.json")));
for (const [path, entry] of Object.entries(lock.packages)) {
  if (!path || entry.link || ((entry.dev || entry.devOptional) && !alsoShipped.has(path))) continue;
  const dir = join(frontend, path);
  if (!existsSync(dir)) {
    if (!entry.optional) errors.push(`${path} is not installed; run npm ci in src/frontend`);
    continue;
  }
  const pkg = JSON.parse(read(join(dir, "package.json")));
  if (pkg.version !== entry.version) errors.push(`${path} is ${pkg.version}, not ${entry.version}; run npm ci in src/frontend`);
  const repository = typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url;
  const source = (repository ?? pkg.homepage ?? `https://www.npmjs.com/package/${pkg.name}`)
    .replace(/^git\+/, "").replace(/\.git$/, "").replace(/^(git:\/\/|git@|github:)(github\.com[:/])?/, "https://github.com/");
  const text = texts(dir, pkg.license);
  if (!text.length && pkg.license === "MIT") text.push(mit(pkg.author?.name ?? pkg.author ?? `the authors of ${pkg.name}`));
  add(pkg.name, pkg.version, pkg.license, source, text);
}

const mops = JSON.parse(read(join(root, "mops.lock"))).deps;
for (const [name, version] of Object.entries(mops)) {
  const dir = join(root, ".mops", `${name}@${version}`);
  if (!existsSync(dir)) {
    errors.push(`${name}@${version} is not installed; run mops install`);
    continue;
  }
  const license = read(join(dir, "mops.toml")).match(/^license\s*=\s*"([^"]+)"/m)?.[1];
  add(name, version, license, `https://mops.one/${name}`, texts(dir, license));
}

// The recipe of the frontend in icp.yaml downloads this canister.
add("certified-assets", "1.0.0", "Apache-2.0", "https://github.com/dfinity/certified-assets", []);

// One text covers all packages that have the same text.
entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
const groups = new Map();
for (const entry of entries) {
  if (!entry.text.length && entry.license !== "Apache-2.0") errors.push(`${entry.name} has no license text`);
  const text = entry.text.join("\n\n") || "The text of the Apache License 2.0 is in LICENSE.";
  if (!groups.has(text)) groups.set(text, []);
  groups.get(text).push(entry);
}

const line = "=".repeat(78);
const body = [
  "Third-party notices",
  "",
  "Agora has the Apache License 2.0 (see LICENSE). A release of Agora also contains",
  "the software below. Each package keeps its own license.",
  "`node scripts/notices.mjs` writes this file. Do not edit it.",
  ...[...groups].flatMap(([text, list]) => [
    "",
    line,
    ...list.map((entry) => `${entry.name} ${entry.version} (${entry.license}) ${entry.source}`),
    line,
    "",
    text,
  ]),
  "",
].join("\n");

const stale = !existsSync(output) || readFileSync(output, "utf8") !== body;
if (process.argv[2] === "--check") {
  if (stale) errors.push("THIRD-PARTY-NOTICES.txt is not up to date; run node scripts/notices.mjs");
} else {
  writeFileSync(output, body);
}
if (errors.length) {
  for (const error of errors) console.error(`notices: ${error}`);
  process.exit(1);
}
console.log(`notices: ok, ${entries.length} packages`);

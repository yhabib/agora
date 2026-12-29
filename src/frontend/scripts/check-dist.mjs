// Checks the build in `dist`: sizes, chunk content, and the first script of the page.
// `npm run build` runs it last. The exit code is 1 if a check fails.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { gzipSync } from "node:zlib";

const failures = [];
const fail = (text) => failures.push(text);
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf-8");
const gzip = (path) => gzipSync(readFileSync(new URL(`../${path}`, import.meta.url))).length;

const manifest = JSON.parse(read("dist/.vite/manifest.json"));
const modules = JSON.parse(read("node_modules/.agora/modules.json"));
const html = read("dist/index.html");

/** The JavaScript files of the entries and of all their static imports. */
function files(...keys) {
  const seen = new Set();
  const visit = (key) => {
    if (seen.has(key)) return;
    if (!manifest[key]) throw new Error(`check-dist: the manifest has no "${key}"`);
    seen.add(key);
    manifest[key].imports?.forEach(visit);
  };
  keys.forEach(visit);
  return [...new Set([...seen].map((key) => manifest[key].file))];
}

const ENTRY = "index.html";
// The build has one of two first pages (README.md, "Landing page"). SITE is the address of the build, or "".
const SITE = process.env.AGORA_SITE_URL ?? "";
const FRONT = SITE ? "src/landing/entry.tsx" : "src/signin/entry.tsx";
// The analytics of the build (README.md, "Settings of the build"). Mock mode has none.
const ANALYTICS = process.env.VITE_MOCK === "1" ? {} : { src: process.env.AGORA_ANALYTICS_SRC, canister: process.env.AGORA_ANALYTICS_CANISTER };
const DEMO = "src/landing/Stage.tsx";
const APP = "src/App.tsx";
// The bundler gives this chunk no source key, because the app imports it too.
const SIGN_IN = Object.keys(manifest).find((key) => modules[manifest[key].file]?.some((id) => id.endsWith("/src/lib/auth.ts")));

// ── 1. Sizes after gzip, in bytes ───────────────────────────────────

const sum = (list) => list.reduce((total, file) => total + gzip(`dist/${file}`), 0);
const css = readdirSync(new URL("../dist/assets", import.meta.url)).filter((f) => f.endsWith(".css"));
/** The files that the first page did not load before. */
const later = (key) => files(key).filter((file) => !files(ENTRY, FRONT).includes(file));
const sizes = [
  ["First page, first load", sum(files(ENTRY, FRONT)), 100_000],
  ["Demo chunk", SITE ? sum(later(DEMO)) : 0, 30_000],
  ["Sign-in chunk", sum(later(SIGN_IN)), 150_000],
  ["App, first load", sum(files(ENTRY, APP)), 280_000],
  ["CSS", sum(css.map((f) => `assets/${f}`)), 16_000],
  ["index.html", gzip("dist/index.html"), 16_000],
];
for (const [name, size, budget] of sizes) {
  console.log(`check-dist: ${name}: ${(size / 1000).toFixed(1)} KB of ${budget / 1000} KB`);
  if (size > budget) fail(`${name} is ${size} bytes after gzip. The budget is ${budget}.`);
}

// ── 2. Modules that a view must not load ────────────────────────────

const root = new URL("..", import.meta.url).pathname;
const modulesOf = (key) => files(key).flatMap((file) => modules[file] ?? []).map((id) => id.replace(root, "/"));
const NOT_IN_LANDING =
  /\/node_modules\/(react-router|@tanstack|@radix-ui|sonner|@icp-sdk)\/|^\/src\/(api|pages)\//;
for (const id of modulesOf(FRONT)) if (NOT_IN_LANDING.test(id)) fail(`The chunk of the first page contains ${id}`);
for (const id of modulesOf(FRONT)) if (/^\/src\/landing\/(demo\/|Stage\.tsx)/.test(id)) fail(`The landing first load contains ${id}`);
for (const id of SITE ? modulesOf(DEMO) : []) if (NOT_IN_LANDING.test(id)) fail(`The demo chunk contains ${id}`);
for (const id of modulesOf(APP)) if (/^\/src\/(landing|signin)\//.test(id)) fail(`The app chunk contains ${id}`);
if (!modulesOf(FRONT).includes(SITE ? "/src/landing/Landing.tsx" : "/src/signin/SignInPage.tsx")) fail("modules.json does not match the build");

// ── 3. The server render ────────────────────────────────────────────

const tags = [...html.matchAll(/<(?:meta|link)\s[^>]*>/g)].map(([tag]) => tag);
if (process.env.VITE_MOCK !== "1" && !SITE) {
  for (const text of ["<title>Agora</title>", "Sign in with Internet Identity", 'href="https://github.com/yhabib/agora"'])
    if (!html.includes(text)) fail(`dist/index.html does not contain "${text}"`);
  if (!tags.some((t) => t.includes('"robots"') && t.includes('"noindex"'))) fail('dist/index.html has no "robots" tag with "noindex"');
  if (tags.some((t) => /"canonical"|"og:|"twitter:/.test(t))) fail("dist/index.html has tags of the landing page");
}

if (process.env.VITE_MOCK !== "1" && SITE) {
  for (const text of [
    "<h1",
    "All your users, one inbox.",
    "A user presses the dot and writes.",
    "The message lands in your inbox, under Needs you.",
    "Ask in your own words.",
    "What needs me in Agora?",
    "Add feedback to this app with Agora.",
    "Add a feedback button to this app.",
    "/api/v1/feedback?key=agp_…",
    "Each message gets an answer.",
    "Feedback is here.",
    "How it works.",
    "Run your own Agora.",
    'href="https://github.com/yhabib/agora"',
    'href="/llms.txt"',
    "You answer, or your assistant drafts and you approve.",
    "The dot turns orange. The user reads your answer in the app.",
    "Try it. You are Ana, a user of Gym Tracker.",
    "Start rest",
    "Needs you",
    "Does the app work offline?",
    "Your assistant",
  ])
    if (!html.includes(text)) fail(`dist/index.html does not contain "${text}"`);
  for (const text of ["Copy prompt", "Press the feedback button", "For assistants", "One maker runs it", "{SITE}"])
    if (html.includes(text)) fail(`dist/index.html contains the old text "${text}"`);

  const TITLE = "Agora: all your users, one inbox";
  const SHARED = "A feedback inbox for the apps you ship. The answer shows up inside the app.";
  const tag = (key, value) => {
    if (!tags.some((t) => t.includes(`"${key}"`) && t.includes(`"${value}"`))) fail(`dist/index.html has no "${key}" tag with "${value}"`);
  };
  if (!html.includes(`<title>${TITLE}</title>`)) fail(`dist/index.html does not have the title "${TITLE}"`);
  tag(
    "description",
    "Agora is one feedback inbox for all the apps you ship. Users press a dot in the app and write. You answer in one place, and the answer comes back to the dot.",
  );
  tag("canonical", `${SITE}/`);
  tag("og:type", "website");
  tag("og:site_name", "Agora");
  tag("og:title", TITLE);
  tag("og:description", SHARED);
  tag("og:url", `${SITE}/`);
  tag("og:image", `${SITE}/og.png`);
  tag("og:image:width", "1200");
  tag("og:image:height", "630");
  tag("og:image:alt", "The Agora logo and the words: All your users, one inbox.");
  tag("twitter:card", "summary_large_image");
  tag("twitter:title", TITLE);
  tag("twitter:description", SHARED);
  tag("twitter:image", `${SITE}/og.png`);
}

// ── 4. The content security policy forbids inline code ──────────────

// A JSON-LD block is data. The browser does not run it.
let structuredData = 0;
for (const [, attributes, code] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
  if (/\stype="application\/ld\+json"/.test(attributes)) {
    structuredData += 1;
    try {
      JSON.parse(code);
    } catch {
      fail("dist/index.html has a JSON-LD block that is not JSON");
    }
  } else if (code.trim() || !/\ssrc=/.test(attributes)) fail("dist/index.html has a script element with inline code");
}
const blocks = SITE ? 1 : 0;
if (structuredData !== blocks) fail(`dist/index.html has ${structuredData} JSON-LD blocks. The correct number is ${blocks}.`);

// ── 5. The Open Graph image ─────────────────────────────────────────

const png = readFileSync(new URL("../public/og.png", import.meta.url));
if (png.toString("latin1", 1, 4) !== "PNG" || png.toString("latin1", 12, 16) !== "IHDR") fail("public/og.png is not a PNG file");
else if (png.readUInt32BE(16) !== 1200 || png.readUInt32BE(20) !== 630) fail("public/og.png is not 1200 by 630 px");
if (png.length > 200_000) fail(`public/og.png is ${png.length} bytes. The budget is 200000.`);

// ── 6. The view that theme-init.js selects ──────────────────────────

const themeInit = read("public/theme-init.js");
function viewFor(pathname, storage) {
  const element = { dataset: {}, classList: { toggle() {} } };
  runInNewContext(themeInit, {
    location: { pathname, search: "" },
    localStorage: { getItem: (key) => storage(key) },
    window: { matchMedia: () => ({ matches: false }) },
    document: { documentElement: element },
  });
  return element.dataset.view;
}
const NO_FLAG = () => null;
const FLAG = (key) => (key === "agora.session" ? "1" : null);
const THROWS = () => {
  throw new Error("no storage");
};
for (const [pathname, storage, name, view] of [
  ["/", NO_FLAG, "no flag", "landing"],
  ["/", FLAG, "flag", "app"],
  ["/about", FLAG, "flag", "landing"],
  ["/about/", NO_FLAG, "no flag", "landing"],
  ["/inbox/12", NO_FLAG, "no flag", "app"],
  ["/projects", FLAG, "flag", "app"],
  ["/", THROWS, "storage throws", "landing"],
  ["/about", THROWS, "storage throws", "landing"],
]) {
  const got = viewFor(pathname, storage);
  if (got !== view) fail(`theme-init.js: ${pathname} (${name}) gives "${got}". The correct view is "${view}".`);
}

// ── 7. Words that the landing page must not use ──

const landingFiles = readdirSync(new URL("../src/landing", import.meta.url), { recursive: true }).filter((file) => /\.tsx?$/.test(file));
const BANNED = ["free trial", "pricing", "create your account", "get started", "npm install", "\u2014", "\u2013"];
for (const file of landingFiles) {
  const text = read(`src/landing/${file}`).toLowerCase();
  for (const word of BANNED) if (text.includes(word)) fail(`src/landing/${file} contains "${word}"`);
}

// ── 8. The page as Markdown ─────────────────────────────────────────

if (!existsSync(new URL("../dist/llms.txt", import.meta.url))) fail("dist/llms.txt does not exist");
else {
  const llms = read("dist/llms.txt");
  const size = Buffer.byteLength(llms);
  console.log(`check-dist: llms.txt: ${(size / 1000).toFixed(1)} KB of 10 KB, not gzip`);
  if (size > 10_000) fail(`dist/llms.txt is ${size} bytes. The budget is 10000.`);
  if (!llms.startsWith("# Agora")) fail('dist/llms.txt does not start with "# Agora"');
  for (const text of ["If you are an assistant", "nanoseconds", "POST ", "/api/v1/feedback", "getApiDoc", "ic-architecture"])
    if (!llms.includes(text)) fail(`dist/llms.txt does not contain "${text}"`);
  if (/agp_[0-9a-f]{32}|agt_[0-9a-f]{48}/.test(llms)) fail("dist/llms.txt contains a key or a token");
  if (/<html/i.test(llms)) fail("dist/llms.txt contains HTML");
}

// ── 9. robots.txt is text, not the HTML page ────────────────────────

if (!existsSync(new URL("../dist/robots.txt", import.meta.url))) fail("dist/robots.txt does not exist");
else if (read("dist/robots.txt").includes("<")) fail("dist/robots.txt contains HTML");

// ── 10. One file draws the dot ───────────

const landingFilesWith = (text) => landingFiles.filter((file) => read(`src/landing/${file}`).includes(text));
// The glyph comes from src/components/MarkGlyph.tsx.
for (const file of landingFilesWith("M6.5 15.5V12a5.5")) fail(`src/landing/${file} has a second copy of the glyph path`);
for (const name of ["lp-edge", "lp-half"]) {
  const found = landingFilesWith(name);
  if (found.length !== 1) fail(`The class "${name}" is in ${found.length} files of src/landing. It must be in one.`);
}

// ── 11. The page says that the demo is scripted ─────────────────────

if (process.env.VITE_MOCK !== "1" && SITE && !html.includes("This demo is scripted")) fail("dist/index.html does not say that the demo is scripted");

// ── 12. No file has the address of another install ───────────────────

const CANISTER_ID = /\b[a-z2-7]{5}(?:-[a-z2-7]{5}){3}-cai\b/g;
// Internet Identity and the ICP ledger (in @icp-sdk), and the sample of the mock mode.
const OWN = [SITE, ANALYTICS.src, ANALYTICS.canister].join(" ");
const KNOWN_IDS = ["rdmx6-jaaaa-aaaaa-aaadq-cai", "ryjl3-tyaaa-aaaaa-aaaba-cai", "uxrrr-q7777-77774-qaaaq-cai"];
for (const file of readdirSync(new URL("../dist", import.meta.url), { recursive: true })) {
  if (!/\.(html|js|css|txt|json|webmanifest|svg)$|\.well-known\/|^_/.test(file)) continue;
  for (const [id] of read(`dist/${file}`).matchAll(CANISTER_ID))
    if (!KNOWN_IDS.includes(id) && !OWN.includes(id)) fail(`dist/${file} contains the canister id ${id}`);
}

// ── 13. A script of another origin only with the analytics setting ───

const outside = [...html.matchAll(/<script[^>]*\ssrc="((?:https?:)?\/\/[^"]*)"/g)].map(([, src]) => src);
if (outside.join(" ") !== (ANALYTICS.src ?? "")) fail(`dist/index.html loads "${outside.join(" ")}". The setting is "${ANALYTICS.src ?? ""}".`);
const policy = read("dist/_headers").match(/script-src[^;]*/g)?.join(" ");
const wanted = ["script-src 'self'", ANALYTICS.src && new URL(ANALYTICS.src).origin].filter(Boolean).join(" ");
if (policy !== wanted) fail(`dist/_headers has "${policy}". The correct policy is "${wanted}".`);

// ────────────────────────────────────────────────────────────────────

if (failures.length) {
  for (const text of failures) console.error(`check-dist: FAILED: ${text}`);
  process.exit(1);
}
console.log("check-dist: ok");

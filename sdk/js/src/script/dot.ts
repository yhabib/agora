/**
 * The file `/sdk/dot.js` of an Agora install. An app loads it with a script tag. It has no import and no
 * export at the top level, so it runs as a normal script. All the other files have a hash in the name.
 */
import type { DotScript } from "./loader.js";

// No `currentScript`: the tag has `type="module"`, or `again` loaded this file. An element of the page with
// `name="currentScript"` takes its place, and its address can be the address of an attacker.
const current = document.currentScript;
const tag = (current instanceof HTMLScriptElement ? current : document.querySelector("script[data-key][src*='/sdk/dot.js']")) as DotScript | null;

/**
 * An upgrade of Agora removes the old files. A page that holds the old `dot.js` then finds no file, so this
 * loads the new `dot.js`, one time for each page.
 */
function again(error: unknown): Promise<unknown> {
  if (!tag?.src || tag.agoraAgain) return Promise.reject(error);
  tag.agoraAgain = true;
  const url = new URL(tag.src);
  url.searchParams.set("again", String(Date.now()));
  return import(/* @vite-ignore */ url.href).catch(() => {
    // Offline. A later try can work.
    tag.agoraAgain = false;
    throw error;
  });
}

function start() {
  import("./loader.js")
    .then(({ mount }) => mount(tag, again), again)
    .catch((error) => console.warn("Agora: the feedback dot did not load.", error));
}

if (document.body) start();
else document.addEventListener("DOMContentLoaded", start);

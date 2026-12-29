import type { AgoraMetadata } from "./types.js";

export const METADATA_MAX_KEYS = 20;
export const METADATA_MAX_KEY_LENGTH = 50;
export const METADATA_MAX_VALUE_LENGTH = 500;

interface NavigatorLike {
  userAgent?: string;
  language?: string;
  product?: string;
  platform?: string;
  maxTouchPoints?: number;
}

/** Parses a user agent into `{ os, browser }`. Best effort, never throws. */
export function parseUserAgent(ua: string, maxTouchPoints = 0): { os?: string; browser?: string } {
  const out: { os?: string; browser?: string } = {};
  let m: RegExpMatchArray | null;

  if ((m = ua.match(/(?:iPhone|iPad|iPod).*? OS (\d+)[_.](\d+)/))) {
    out.os = `iOS ${m[1]}.${m[2]}`;
  } else if (/Macintosh/.test(ua) && maxTouchPoints > 1) {
    out.os = "iPadOS"; // iPadOS 13+ reports a desktop UA
  } else if (/Android 10; K\)/.test(ua)) {
    out.os = "Android"; // Chrome freezes the version, and the model is always "K"
  } else if ((m = ua.match(/Android (\d+(?:\.\d+)?)/))) {
    out.os = `Android ${m[1]}`;
  } else if ((m = ua.match(/Mac OS X (\d+)[_.](\d+)/))) {
    // Each browser freezes the version at 10.15.
    out.os = m[1] === "10" && m[2] === "15" ? "macOS" : `macOS ${m[1]}.${m[2]}`;
  } else if (/Windows NT 10/.test(ua)) {
    out.os = "Windows 10+";
  } else if ((m = ua.match(/Windows NT (\d+\.\d+)/))) {
    out.os = `Windows NT ${m[1]}`;
  } else if (/CrOS/.test(ua)) {
    out.os = "ChromeOS";
  } else if (/Linux/.test(ua)) {
    out.os = "Linux";
  }

  if ((m = ua.match(/Edg(?:e|A|iOS)?\/(\d+)/))) out.browser = `Edge ${m[1]}`;
  else if ((m = ua.match(/OPR\/(\d+)/))) out.browser = `Opera ${m[1]}`;
  else if ((m = ua.match(/Firefox\/(\d+)/)) || (m = ua.match(/FxiOS\/(\d+)/))) out.browser = `Firefox ${m[1]}`;
  else if ((m = ua.match(/CriOS\/(\d+)/))) out.browser = `Chrome ${m[1]}`;
  else if ((m = ua.match(/Chrome\/(\d+)/))) out.browser = `Chrome ${m[1]}`;
  else if ((m = ua.match(/Version\/(\d+(?:\.\d+)?).*Safari/))) out.browser = `Safari ${m[1]}`;

  return out;
}

/**
 * Metadata collected from the environment. Browsers: platform "web", os, browser,
 * locale, timezone, url (origin + path only). React Native: platform "react-native",
 * locale, timezone. Elsewhere: just locale/timezone when available.
 */
export function collectAutoMetadata(g: typeof globalThis = globalThis): AgoraMetadata {
  const meta: AgoraMetadata = {};
  const nav = (g as { navigator?: NavigatorLike }).navigator;
  const loc = (g as { location?: { origin?: string; pathname?: string; protocol?: string } }).location;
  const hasDocument = typeof (g as { document?: unknown }).document !== "undefined";

  try {
    if (nav?.product === "ReactNative") {
      meta.platform = "react-native";
    } else if (hasDocument && nav) {
      meta.platform = "web";
      const { os, browser } = parseUserAgent(nav.userAgent ?? "", nav.maxTouchPoints ?? 0);
      if (os) meta.os = os;
      if (browser) meta.browser = browser;
      if (loc?.origin && loc.origin !== "null" && /^https?:$/.test(loc.protocol ?? "")) {
        meta.url = `${loc.origin}${loc.pathname ?? ""}`;
      }
    }
    if (nav?.language) meta.locale = nav.language;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) meta.timezone = tz;
  } catch {
    // Never let metadata collection break a submission.
  }
  return meta;
}

/** What the widget adds to the automatic metadata. */
export function collectViewMetadata(): AgoraMetadata {
  const installed = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  return { viewport: `${innerWidth}x${innerHeight}`, display: installed ? "installed" : "browser" };
}

/**
 * Merges metadata layers (later wins), stringifies values, drops null/undefined,
 * and enforces the API limits so the request isn't rejected over metadata.
 * When there are too many keys, the later (more specific) layers are kept.
 */
export function mergeMetadata(
  ...layers: Array<Record<string, string | number | boolean | null | undefined> | undefined>
): AgoraMetadata {
  const merged = new Map<string, string>();
  for (const layer of layers) {
    if (!layer) continue;
    for (const [rawKey, rawValue] of Object.entries(layer)) {
      const key = rawKey.slice(0, METADATA_MAX_KEY_LENGTH);
      if (!key) continue;
      merged.delete(key); // re-insert so later layers sort last
      if (rawValue === null || rawValue === undefined) continue;
      merged.set(key, String(rawValue).slice(0, METADATA_MAX_VALUE_LENGTH));
    }
  }
  const entries = [...merged.entries()];
  return Object.fromEntries(entries.slice(Math.max(0, entries.length - METADATA_MAX_KEYS)));
}

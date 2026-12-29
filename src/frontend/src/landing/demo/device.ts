import type { Facts } from "./state";

type Device = Pick<Navigator, "userAgent" | "language" | "maxTouchPoints">;

/** The first match, with its groups after the name: `["iOS", /…/]` gives "iOS 18.1". */
function first(ua: string, rules: Array<[name: string, pattern: RegExp]>): string {
  for (const [name, pattern] of rules) {
    const match = pattern.exec(ua);
    if (match) return [name, match.slice(1).filter(Boolean).join(".")].filter(Boolean).join(" ");
  }
  return "";
}

/** The rules are a copy of `parseUserAgent` in `sdk/js/src/metadata.ts`. */
export function deviceOf({ userAgent, language, maxTouchPoints }: Device) {
  const iPad = /Macintosh/.test(userAgent) && maxTouchPoints > 1;
  const os = first(userAgent, [
    ["iOS", /(?:iPhone|iPad|iPod).*? OS (\d+)[_.](\d+)/],
    ...(iPad ? [["iPadOS", /Macintosh/] as [string, RegExp]] : []),
    ["Android", /Android 10; K\)/], // Chrome freezes the version, and the model is always "K"
    ["Android", /Android (\d+(?:\.\d+)?)/],
    ["macOS", /Mac OS X 10[_.]15(?!\d)/], // Each browser freezes the version at 10.15.
    ["macOS", /Mac OS X (\d+)[_.](\d+)/],
    ["Windows 10+", /Windows NT 10/],
    ["Windows NT", /Windows NT (\d+\.\d+)/],
    ["ChromeOS", /CrOS/],
    ["Linux", /Linux/],
  ]);
  const browser = first(userAgent, [
    ["Edge", /Edg(?:e|A|iOS)?\/(\d+)/],
    ["Opera", /OPR\/(\d+)/],
    ["Firefox", /(?:Firefox|FxiOS)\/(\d+)/],
    ["Chrome", /(?:CriOS|Chrome)\/(\d+)/],
    ["Safari", /Version\/(\d+(?:\.\d+)?).*Safari/],
  ]);
  return { browser, os, locale: language };
}

/** The device line of a message, for example "Chrome 131 · macOS · en-US". */
export function deviceLine(device: Device): string {
  const { browser, os, locale } = deviceOf(device);
  return [browser, os, locale].filter(Boolean).join(" · ");
}

/** The values of the visitor for the list "What is sent with it". Call it only in an event handler. */
export const readFacts = (): Facts => ({
  ...deviceOf(navigator),
  viewport: `${window.innerWidth}x${window.innerHeight}`,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
});

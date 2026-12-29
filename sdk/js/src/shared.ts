/** What the loader, the launchers and the panel share. */

export const EASE = "cubic-bezier(.23,1,.32,1)";

/** The same for each part: the order in the root decides what is on top. */
export const Z = 2147483000;

export function icon(paths: string, size = 18, width = 2): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

/** An arch with a dot below it. */
export function glyph(size: number): string {
  return icon('<path d="M6.5 15.5V12a5.5 5.5 0 0 1 11 0v3.5"/><circle cx="12" cy="17.6" r="2.3" fill="currentColor" stroke="none"/>', size, 2.3);
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export const badge = (count: number) => (count > 9 ? "9+" : String(count));

/** The words before the panel loads. The other words are in `labels.ts`. */
export const WORDS = {
  button: "Feedback",
  introTitle: "Problem or idea?",
  introBody: "Tap the dot at this edge. It is on each screen.",
  introBodyPointer: "Click the dot at this edge. It is on each screen.",
  unreadLabel: "Feedback, {n} new replies",
  unreadLabelOne: "Feedback, 1 new reply",
  errorOffline: "You seem to be offline. Please try again.",
};

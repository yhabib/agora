import { useEffect, useReducer, useRef, useSyncExternalStore, type RefObject } from "react";
import { deviceLine } from "./demo/device";
import { reduce, START, type Demo, type Send, type Step } from "./demo/model";

const DESKTOP = "(min-width: 1024px)";
const NARROW = "(max-width: 767.98px)";
const matches = (query: string) => window.matchMedia(query).matches;

/** The layout of the stage now. Call it only in an event handler: the server render cannot know it. */
export const readScreen = () => ({ desktop: matches(DESKTOP), narrow: matches(NARROW) });

export const readDevice = () => deviceLine(navigator);

/** The stage shows one pane. It is false in the server render and in the first client render. */
export function useNarrow(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia(NARROW);
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    },
    () => matches(NARROW),
    () => false,
  );
}

/** The state of the demo. `stage` is the element that holds each control that can get the focus. */
export function useDemo(): [demo: Demo, send: Send, stage: RefObject<HTMLDivElement | null>] {
  const [demo, send] = useReducer(reduce, START);
  const stage = useRef<HTMLDivElement>(null);

  // `?step=1` starts at a step, for a shared link and for screenshots.
  useEffect(() => {
    const step = /^[1-3]$/.exec(new URLSearchParams(window.location.search).get("step") ?? "");
    if (step) send({ type: "scene", step: Number(step[0]) as Step, meta: readDevice() });
  }, []);

  useEffect(() => {
    if (demo.focus && stage.current) moveFocus(stage.current, demo.focus.key);
  }, [demo.focus]);

  return [demo, send, stage];
}

/** The list. On a small screen an open thread hides it, and then the button "Back to list" takes the focus. */
export function findList(parent: HTMLElement) {
  const list = parent.querySelector<HTMLElement>('[data-focus="list"]');
  return list?.getClientRects().length ? list : parent.querySelector<HTMLElement>('[data-focus="back"]');
}

function moveFocus(stage: HTMLElement, key: string) {
  // A control can be absent, for example the text field when no thread is open.
  const target = (key !== "list" && stage.querySelector<HTMLElement>(`[data-focus="${key}"]`)) || findList(stage);
  if (!target || getComputedStyle(target).visibility === "hidden") return;
  // On a touch screen, the focus on a text field opens the keyboard, and the keyboard covers the story.
  if (target instanceof HTMLTextAreaElement && matches("(pointer: coarse)")) return;
  target.focus({ preventScroll: true });
}

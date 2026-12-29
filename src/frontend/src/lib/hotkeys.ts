import { useEffect, useRef } from "react";

export function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

function overlayOpen(): boolean {
  return !!document.querySelector('[role="dialog"], [role="menu"], [role="listbox"][data-popover]');
}

export type HotkeyMap = Record<string, (e: KeyboardEvent) => void>;

/**
 * Single-key shortcuts (Linear-style). Keys are `KeyboardEvent.key` values; "g i" style
 * two-key chords are supported. Ignored while typing or when a dialog/menu is open.
 */
export function useHotkeys(map: HotkeyMap, enabled = true): void {
  const ref = useRef(map);
  useEffect(() => {
    ref.current = map;
  });
  useEffect(() => {
    if (!enabled) return;
    let prefix: string | null = null;
    let timer: number | undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      // Enter presses the focused button or link.
      if (e.key === "Enter" && e.target instanceof HTMLElement && e.target.closest("button, a[href]")) return;
      if (e.key !== "Escape" && overlayOpen()) return;
      const k = e.key;
      const handlers = ref.current;
      if (prefix) {
        const chord = `${prefix} ${k}`;
        prefix = null;
        window.clearTimeout(timer);
        if (handlers[chord]) {
          e.preventDefault();
          handlers[chord](e);
          return;
        }
      }
      if (Object.keys(handlers).some((h) => h.startsWith(`${k} `))) {
        prefix = k;
        timer = window.setTimeout(() => (prefix = null), 900);
        return;
      }
      const h = handlers[k];
      if (h) {
        e.preventDefault();
        h(e);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [enabled]);
}

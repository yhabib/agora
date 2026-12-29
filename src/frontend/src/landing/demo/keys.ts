import type { KeyboardEvent } from "react";
import { STATUSES } from "./data";
import type { Demo, Event, Send } from "./model";

const isField = (el: EventTarget) => el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type !== "radio");
const isSendKey = (e: KeyboardEvent) => e.key === "Enter" && (e.metaKey || e.ctrlKey);

/** Left and right arrow keys in a `role="tablist"`. The new tab gets the focus. */
export function onTabArrow(e: KeyboardEvent<HTMLElement>): boolean {
  const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!by || !(e.target instanceof HTMLElement) || e.target.role !== "tab") return false;
  e.preventDefault();
  const tabs = [...e.target.closest('[role="tablist"]')!.querySelectorAll<HTMLElement>('[role="tab"]')];
  const next = tabs[(tabs.indexOf(e.target) + by + tabs.length) % tabs.length];
  next.click();
  next.focus({ preventScroll: true });
  return true;
}

/** The keys of the real widget, for the pane of the sample app. */
export function onAppKey(e: KeyboardEvent<HTMLElement>, demo: Demo, send: Send, meta: () => string) {
  if (onTabArrow(e)) return;
  const widget = demo.widget[demo.app];
  let event: Event | undefined;
  if (e.key === "Escape") event = widget.pointing ? { type: "cancelPoint" } : widget.open ? { type: "closeWidget" } : widget.peek !== null || demo.intro ? { type: "closePeek" } : undefined;
  else if (isSendKey(e) && isField(e.target)) event = widget.view === "new" ? { type: "sendFeedback", meta: meta() } : { type: "userReply" };
  if (!event) return;
  e.preventDefault();
  send(event);
}

/**
 * The keys of the product, for the inbox pane (`pages/Inbox.tsx`, `components/thread/Composer.tsx`). The listener is on
 * the pane, so a key works only while the focus is in the pane.
 */
export function onInboxKey(e: KeyboardEvent<HTMLElement>, demo: Demo, send: Send, screen: { desktop: boolean; narrow: boolean }, toList: () => void) {
  const { key } = e;
  const handle = (event: Event) => {
    e.preventDefault();
    send(event);
  };

  if (isField(e.target)) {
    if (isSendKey(e)) handle(demo.mode === "note" ? { type: "addNote" } : { type: e.shiftKey ? "replyAndClose" : "reply", key: true, ...screen });
    else if (key === "Escape") {
      e.preventDefault();
      toList();
    }
    return;
  }

  if (demo.menu) {
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    const by = { ArrowDown: 1, ArrowUp: -1 }[key];
    if (key === "Escape") return handle({ type: "menu" });
    if (by) {
      e.preventDefault();
      const at = items.indexOf(document.activeElement as HTMLElement);
      items[(at + by + items.length) % items.length].focus({ preventScroll: true });
      return;
    }
    // `Tab` leaves the menu, so the menu closes. `Enter` selects the item.
    if (key === "Tab") return handle({ type: "menu" });
  }

  if (e.metaKey || e.ctrlKey || e.altKey || onTabArrow(e)) return;

  const onList = (e.target as HTMLElement).role === "listbox";
  const move = (by: 1 | -1) => handle({ type: "move", by, desktop: screen.desktop });
  const status = /^[1-5]$/.test(key) ? STATUSES[Number(key) - 1] : undefined;
  if (status) return handle({ type: "setStatus", status, key: true });
  switch (key) {
    case "ArrowDown":
      return onList ? move(1) : undefined;
    case "ArrowUp":
      return onList ? move(-1) : undefined;
    case "j":
      return move(1);
    case "k":
      return move(-1);
    case "Enter":
    case "o":
      if (demo.cursor === null || (key === "Enter" && !onList)) return;
      return handle({ type: "openThread", id: demo.cursor });
    case "Escape":
      return demo.open === null ? undefined : handle({ type: "closeThread" });
    case "r":
      return handle({ type: "compose", mode: "reply" });
    case "n":
      return handle({ type: "compose", mode: "note" });
    case "e":
      return handle({ type: "handled", desktop: screen.desktop });
    case "u":
      return handle({ type: "needsYou" });
  }
}

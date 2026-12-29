/**
 * The model of the demo: one state object (`state.ts`) and one pure reducer. `docs/DESIGN.md` has its
 * specification, and `scripts/check-demo.mjs` checks it. The reducer never reads the clock, `navigator` or `window`:
 * the event carries these values.
 *
 * Known differences from the product. They are intended.
 * - A reply shows up in the sample app at once. The real widget checks for replies when the page loads, when the page
 *   becomes visible, and when the user opens the panel, at most one time each 5 minutes.
 * - After a status change, the demo keeps the thread open. The product opens the next thread when the thread leaves
 *   the view.
 * - "Mark handled" is a button in the thread bar. In the product it is in the "more" menu.
 * - The demo has no search, no filter, no tags, no priority, no bulk select, no "All" tab, no details rail, and no
 *   delete.
 * - The demo has no "Add an email address" link in the widget.
 * - The entry point does not read "Close" while the sheet is open, because the sheet covers it.
 * - The fix of the bug is part of the demo, not of Agora.
 * - The assistant pane is not a part of Agora, and its answers are scripted.
 * - The first meeting shows after the bug, not 1200 ms after the load, and it has no end time.
 * - The reply tab has no end time. It stays until the visitor acts.
 * - The point step shows one target for each named thing. The real widget follows the pointer over each element.
 * - In the list "What is sent with it", `screen`, `display`, `platform` and `url` are sample values.
 * - A "Sent" sheet closes when the visitor acts as the owner.
 * - Below 768 px the mark is at `max(62%, 300px)`, so that it covers no button of the timer card.
 * - The states "hidden" and "away", the "More" menu, the drag from the mark and the shortcut `Alt+Shift+F` are not in
 *   the demo.
 */
import type { Kind, Status } from "../../api/types";
import { APPS, CATEGORIES, REGIONS, TIMER, startReply, USER_STATUS, USER_THANKS, type AppId, type Question } from "./data";
import { getsDot } from "./guide";
import {
  hasNewReply,
  isClosed,
  needs,
  openCards,
  replyCount,
  REST_SECONDS,
  rows,
  secondsLeft,
  START,
  targetOf,
  threadOf,
  unseen,
  type Demo,
  type Facts,
  type ListTab,
  type Mode,
  type Pane,
  type Side,
  type Step,
  type Thread,
} from "./state";

export * from "./state";

export type Event =
  // The sample app
  | { type: "app"; app: AppId }
  | { type: "start"; now: number }
  | { type: "reset" }
  | { type: "tick"; now: number }
  | { type: "lock"; now: number }
  | { type: "unlock" }
  | { type: "babyAdd"; name: string }
  | { type: "category"; index: number }
  | { type: "openWidget"; facts?: Facts }
  | { type: "closeWidget" }
  | { type: "widgetTab"; view: "new" | "list"; facts?: Facts }
  | { type: "kind"; kind: Kind }
  | { type: "text"; text: string }
  | { type: "another"; facts?: Facts }
  | { type: "point" }
  | { type: "pick"; name: string; region: string }
  /** The corner dot showed. The component sends it after a moment. */
  | { type: "picked" }
  | { type: "cancelPoint" }
  | { type: "unpick" }
  | { type: "details"; open: boolean }
  | { type: "sendFeedback"; meta: string }
  | { type: "openWidgetThread"; id: number }
  | { type: "closePeek" }
  /** The mark played its return. The component sends it, because the reducer does not know which pane is in view. */
  | { type: "arrived"; app: AppId }
  | { type: "userDraft"; text: string }
  | { type: "userReply" }
  // The inbox. `key` is true for a keyboard action: it moves no row. `desktop` is a screen with the list and the thread.
  // `narrow` is a screen with one pane, so the user cannot see the phone at that moment.
  | { type: "tab"; tab: ListTab }
  | { type: "move"; by: 1 | -1; desktop: boolean }
  | { type: "openThread"; id: number; compose?: boolean }
  | { type: "closeThread" }
  | { type: "compose"; mode: Mode; focusTab?: boolean }
  | { type: "reply"; key?: boolean; narrow?: boolean }
  | { type: "replyAndClose"; key?: boolean; narrow?: boolean; desktop: boolean }
  | { type: "addNote" }
  | { type: "setStatus"; status: Status; key?: boolean }
  | { type: "handled"; desktop: boolean }
  | { type: "needsYou" }
  | { type: "undo" }
  | { type: "menu" }
  /** The draft of the open thread, or of the thread `id` in the assistant pane. */
  | { type: "draft"; text: string; id?: number }
  // The assistant
  | { type: "ask"; q: Question }
  | { type: "editDraft"; id: number }
  | { type: "approve"; id: number; narrow?: boolean }
  | { type: "skip"; id: number }
  // The frame
  | { type: "pane"; pane: Pane }
  | { type: "side"; side: Side }
  | { type: "scene"; step: Step; meta: string }
  | { type: "again" };

export type Send = (event: Event) => void;

/** These events move the story, so the last event text leaves the guide line. */
const STORY: ReadonlySet<Event["type"]> = new Set([
  "start",
  "lock",
  "unlock",
  "sendFeedback",
  "openWidgetThread",
  "reply",
  "replyAndClose",
  "addNote",
  "setStatus",
  "handled",
  "needsYou",
  "userReply",
  "undo",
  "ask",
  "approve",
  "skip",
]);
const ASSISTANT: ReadonlySet<Event["type"]> = new Set(["ask", "editDraft", "approve", "skip"]);
const CLEARS_TOAST: ReadonlySet<Event["type"]> = new Set([
  "reply",
  "setStatus",
  "handled",
  "openThread",
  "sendFeedback",
  "tab",
  "move",
  "compose",
]);

/** With these events the visitor acts as the owner: the user put the phone down. */
const OWNER: ReadonlySet<Event["type"]> = new Set(["openThread", "move", "compose", "handled", "side", "ask", "tab"]);
const isOwner = (e: Event) => OWNER.has(e.type) || (e.type === "setStatus" && !!e.key) || (e.type === "pane" && e.pane !== "app");

export function reduce(state: Demo, event: Event): Demo {
  switch (event.type) {
    // The clock and the end of a motion are not actions of the visitor, so they close no menu and move no focus.
    case "tick":
      if (!state.gym.running || state.gym.locked || event.now < state.gym.end) return state;
      return { ...state, gym: { ...state.gym, running: false, left: 0, over: true } };
    case "arrived":
      return { ...state, widget: { ...state.widget, [event.app]: { ...state.widget[event.app], fresh: false } } };
    case "again":
      return { ...START, focus: { key: "start" } };
    case "scene":
      return scene(event.step, event.meta);
  }

  const s = structuredClone(state);
  s.touched = true;
  s.motion = {};
  s.focus = null;
  if (event.type !== "menu") s.menu = false;
  if (STORY.has(event.type)) {
    s.say = null;
    s.loopNew = false;
  }
  if (CLEARS_TOAST.has(event.type)) s.toast = null;
  if (event.type !== "draft") s.aiFocus = ASSISTANT.has(event.type);

  // The first meeting ends at the next event of the visitor.
  if (s.intro && event.type !== "pane" && event.type !== "side") Object.assign(s, { intro: null, met: true });
  // A "Sent" sheet covers the mark, and then the reply has no place to arrive.
  if (isOwner(event)) for (const w of Object.values(s.widget)) if (w.view === "sent") w.open = false;

  if (apply(s, event) === IGNORED) return state;

  if (s.did.read && !state.did.read) {
    s.loopNew = true;
    s.say = null;
  }
  if (needs(s).length === 0) {
    s.did.zero = true;
    if (needs(state).length > 0) s.say ??= "Nothing needs you. That is the goal.";
  }
  return s;
}

/** The events that lead to a step, with no focus change. The one motion is the return of the reply in step 2. */
function scene(step: Step, meta: string): Demo {
  const events: Event[][] = [
    [],
    [
      { type: "openWidget" },
      { type: "point" },
      { type: "pick", name: TIMER, region: REGIONS.gym },
      { type: "picked" },
      { type: "sendFeedback", meta },
      { type: "pane", pane: "inbox" },
      { type: "openThread", id: START.nextId },
    ],
    [{ type: "reply" }, { type: "pane", pane: "app" }],
    [{ type: "openWidget" }, { type: "openWidgetThread", id: START.nextId }],
  ];
  const s = events.slice(0, step + 1).flat().reduce(reduce, START);
  return { ...s, motion: { set: true }, focus: null, say: null, touched: step > 0 };
}

// ── The changes ─────────────────────────────────────────────────────

const IGNORED = Symbol("The condition of the event is false");
type Result = typeof IGNORED | void;

/** Changes the copy `s`. */
function apply(s: Demo, e: Exclude<Event, { type: "tick" | "arrived" | "again" | "scene" }>): Result {
  const { gym } = s;
  const widget = s.widget[s.app];
  if ("facts" in e && e.facts) s.facts = e.facts;
  const focus = (key: string) => {
    s.focus = { key };
  };

  switch (e.type) {
    case "app":
      s.app = e.app;
      return showOpenThread(s);
    case "start":
      if (gym.running) return IGNORED;
      Object.assign(gym, { running: true, end: e.now + REST_SECONDS * 1000, bug: false, over: false });
      return focus("lock");
    case "reset":
      Object.assign(gym, { running: false, left: REST_SECONDS, bug: false, over: false });
      return focus("start");
    case "lock":
      if (gym.locked) return IGNORED;
      Object.assign(gym, { left: secondsLeft(gym, e.now), wasRunning: gym.running, locked: true });
      s.motion.lock = true;
      return focus("unlock");
    case "unlock":
      if (!gym.locked) return IGNORED;
      gym.locked = false;
      if (!gym.wasRunning) return focus("lock");
      if (gym.fixed) {
        s.say = "The timer kept the time. The fix works.";
        return focus("lock");
      }
      Object.assign(gym, { running: false, left: REST_SECONDS, bug: true });
      if (!s.met) {
        s.intro = "gym";
        s.motion.intro = true;
      }
      return focus("entry");
    case "babyAdd":
      s.baby = [...s.baby, { name: e.name, at: "now" }].slice(-5);
      return;
    case "category":
      s.budget[e.index] = (s.budget[e.index] + 1) % CATEGORIES.length;
      return;

    case "openWidget":
      if (widget.open) return IGNORED;
      Object.assign(widget, { open: true, peek: null, fresh: false });
      s.met = true;
      s.motion.sheet = true;
      if (unseen(s, s.app)) widget.view = "list";
      if (widget.view === "thread" && widget.thread !== null) showReplies(s, threadOf(s, widget.thread));
      return focus({ new: "w-text", sent: "w-view", list: "w-first", thread: "w-back" }[widget.view]);
    case "closeWidget":
      widget.open = false;
      return focus("entry");
    case "widgetTab":
      widget.view = e.view;
      s.motion.view = true;
      return focus(e.view === "new" ? "w-text" : "w-first");
    case "kind":
      widget.kind = e.kind;
      return;
    case "text":
      widget.text = e.text;
      return;
    case "another":
      widget.view = "new";
      widget.kind = APPS[s.app].kind;
      s.motion.view = true;
      return focus("w-text");
    case "point":
      if (!widget.open || widget.view !== "new") return IGNORED;
      Object.assign(widget, { pointing: true, picked: null });
      s.motion.point = true;
      return focus("thing");
    case "pick":
      if (!widget.pointing || widget.picked !== null) return IGNORED;
      Object.assign(widget, { about: { about: e.name, in: e.region }, picked: e.name });
      return;
    case "picked":
    case "cancelPoint":
      if (e.type === "picked" ? widget.picked === null : !widget.pointing) return IGNORED;
      Object.assign(widget, { pointing: false, picked: null });
      s.motion.back = true;
      if (e.type === "cancelPoint") return focus("w-point");
      // With no text, "Send" is disabled and cannot take the focus.
      return focus(widget.text.trim() ? "w-send" : "w-text");
    case "unpick":
      widget.about = null;
      return focus("w-point");
    case "details":
      // The browser sends the event also for a list that it draws open.
      if (widget.details === e.open) return IGNORED;
      widget.details = e.open;
      return;
    case "sendFeedback":
      return sendFeedback(s, e.meta);
    case "openWidgetThread": {
      const t = threadOf(s, e.id);
      const w = s.widget[t.app];
      s.motion[w.open ? "view" : "sheet"] = true;
      Object.assign(w, { open: true, view: "thread", thread: t.id, peek: null, fresh: false });
      showReplies(s, t);
      const messages = t.items.some((i) => i.type !== "note") ? "[ … ]" : "[]";
      wire(s, "app", `GET /api/v1/feedback/${t.id}?token=agt_…`, `200 { "status": "${t.status}", "messages": ${messages} }`);
      return focus("w-back");
    }
    case "closePeek":
      widget.peek = null;
      return focus("entry");
    case "userDraft":
      if (widget.thread === null) return IGNORED;
      widget.drafts[widget.thread] = e.text;
      return;
    case "userReply":
      return userReply(s);

    case "tab":
      s.tab = e.tab;
      s.cursor = null;
      return;
    case "move": {
      const list = rows(s);
      if (!list.length) return IGNORED;
      const from = list.findIndex((t) => t.id === (s.cursor ?? s.open));
      const to = from < 0 ? (e.by > 0 ? 0 : list.length - 1) : Math.min(list.length - 1, Math.max(0, from + e.by));
      s.cursor = list[to].id;
      if (s.open !== null && e.desktop) show(s, s.cursor);
      return focus("list");
    }
    case "openThread":
      show(s, e.id);
      s.cursor = e.id;
      s.motion.thread = true;
      return focus(e.compose ? "composer" : "list");
    case "closeThread":
      s.open = null;
      return focus("list");
    case "compose": {
      const t = targetOf(s);
      if (!t) return IGNORED;
      if (s.open === null) show(s, t.id);
      s.mode = e.mode;
      return focus(e.focusTab ? `mode-${e.mode}` : "composer");
    }
    case "reply": {
      const t = replyFromInbox(s, e);
      if (!t) return IGNORED;
      return focus("composer");
    }
    case "replyAndClose": {
      const t = replyFromInbox(s, e);
      if (!t) return IGNORED;
      const was = t.status;
      const say = s.say;
      changeStatus(s, t, "done");
      s.say = say ?? s.say;
      const next = needs(s).at(0)?.id ?? null;
      s.cursor = next;
      show(s, e.desktop ? next : null);
      s.toast = { id: t.id, was };
      s.motion.toast = true;
      return focus("list");
    }
    case "addNote": {
      const t = threadOrNull(s);
      const body = t && s.notes[t.id]?.trim();
      if (!t || !body || s.mode !== "note") return IGNORED;
      t.items.push({ type: "note", body, at: "now" });
      s.notes[t.id] = "";
      s.did.note = true;
      s.motion.last = t.id;
      s.say = `A private note. Look in ${APPS[t.app].name}: ${APPS[t.app].user} does not see it.`;
      wire(s, "you", `addNote(${t.id}, "…")`, "ok");
      return focus("composer");
    }
    case "setStatus": {
      const t = targetOf(s);
      if (!t) return IGNORED;
      // The menu closes also if the visitor selects the current status.
      if (t.status !== e.status) changeStatus(s, t, e.status);
      return focus(e.key || s.open === null ? "list" : "status");
    }
    case "handled": {
      const t = targetOf(s);
      if (!t) return IGNORED;
      const before = rows(s);
      if (t.unread) {
        t.unread = false;
        if (!isClosed(t)) s.say = "Handled. The thread is in Waiting now.";
        wire(s, "you", `markRead(${t.id}, true)`, "ok");
      }
      const at = before.findIndex((r) => r.id === t.id);
      const next = (before.at(at + 1) ?? before[at - 1])?.id ?? null;
      s.cursor = next;
      if (s.open !== null) show(s, e.desktop ? next : null);
      return focus("list");
    }
    case "needsYou": {
      const t = targetOf(s);
      if (!t || t.unread) return IGNORED;
      t.unread = true;
      wire(s, "you", `markRead(${t.id}, false)`, "ok");
      return;
    }
    case "undo": {
      if (!s.toast) return IGNORED;
      const t = threadOf(s, s.toast.id);
      t.status = s.toast.was;
      s.toast = null;
      wireStatus(s, t);
      return focus("list");
    }
    case "menu":
      if (s.open === null) return IGNORED;
      s.menu = !s.menu;
      s.motion.menu = s.menu;
      return focus(s.menu ? `m-${threadOf(s, s.open).status}` : "status");
    case "draft": {
      const id = e.id ?? s.open;
      if (id === null) return IGNORED;
      if (e.id === undefined && s.mode === "note") s.notes[id] = e.text;
      else threadOf(s, id).draft = e.text;
      return;
    }

    case "ask":
      return ask(s, e.q);
    case "editDraft":
      if (!s.ai || !openCards(s).includes(e.id)) return IGNORED;
      s.ai.card[e.id] = "edit";
      return focus(`draft-${e.id}`);
    case "approve": {
      if (!s.ai || !openCards(s).includes(e.id)) return IGNORED;
      const t = threadOf(s, e.id);
      const body = t.draft.trim();
      if (!body) return IGNORED;
      addReply(s, t, body, "ai", e.narrow);
      s.ai.sent[t.id] = body;
      s.ai.card[t.id] = "sent";
      s.did.ai = true;
      s.toast = null;
      s.motion.card = t.id;
      return focus(nextCard(s));
    }
    case "skip":
      if (!s.ai || !openCards(s).includes(e.id)) return IGNORED;
      s.ai.card[e.id] = "skipped";
      s.say = "Skipped. Nothing was sent, and the thread still needs you.";
      s.motion.card = e.id;
      return focus(nextCard(s));

    case "pane":
      s.pane = e.pane;
      if (e.pane !== "app") s.side = e.pane;
      else showOpenThread(s);
      s.aiFocus = e.pane === "ai";
      return;
    case "side":
      s.side = s.pane = e.side;
      s.aiFocus = e.side === "ai";
      return;
  }
}

function wire(s: Demo, who: "app" | "you" | "ai", req: string, res: string) {
  s.wire = { who, req, res, n: (s.wire?.n ?? 0) + 1 };
  s.motion.wire = true;
}
const wireStatus = (s: Demo, t: Thread) => wire(s, "you", `updateFeedback(${t.id}, { status = ?#${t.status}; … })`, "ok");

const threadOrNull = (s: Demo) => (s.open === null ? null : threadOf(s, s.open));

/** Opens a thread in the thread column, or closes the column. */
function show(s: Demo, id: number | null) {
  s.open = id;
  s.mode = "reply";
}

/** The user sees the replies of a thread. */
function showReplies(s: Demo, t: Thread) {
  t.seenBefore = t.seen;
  t.seen = replyCount(t);
  if (t.id === s.did.sent && s.did.replied) s.did.read = true;
  const { drafts } = s.widget[t.app];
  if (t.seen > 0 && !t.items.some((i) => i.type === "user")) drafts[t.id] ??= USER_THANKS;
}

/** If the sheet of the app in the phone shows a thread with a new reply, the user reads it now. */
function showOpenThread(s: Demo) {
  const { open, view, thread } = s.widget[s.app];
  if (!open || view !== "thread" || thread === null) return;
  const t = threadOf(s, thread);
  if (hasNewReply(t)) showReplies(s, t);
}

function sendFeedback(s: Demo, meta: string): Result {
  const app = APPS[s.app];
  const widget = s.widget[s.app];
  const body = widget.text.trim();
  if (!body) return IGNORED;
  const { about } = widget;
  const id = s.nextId++;
  s.threads.push({
    id,
    app: app.id,
    kind: widget.kind,
    title: body.split("\n")[0],
    body,
    at: "now",
    sentAt: "now",
    order: s.tick++,
    status: "new",
    unread: true,
    items: [],
    seen: 0,
    seenBefore: 0,
    meta,
    about,
    screen: app.screen,
    draft: startReply(widget.kind, app.user, about?.about),
  });
  Object.assign(widget, { view: "sent", sentId: id, text: "", about: null, details: false });
  s.did.sent ??= id;
  s.tab = "open";
  Object.assign(s.motion, { sent: true, enters: id });
  const metadata = about ? ` { …, "metadata": { "about": "${about.about}", … } }` : "";
  wire(s, "app", `POST /api/v1/feedback?key=agp_…${metadata}`, `201 { "id": ${id}, "token": "agt_…", "status": "new" }`);
  s.focus = { key: "w-view" };
}

function userReply(s: Demo): Result {
  const widget = s.widget[s.app];
  const body = widget.thread !== null && widget.drafts[widget.thread]?.trim();
  if (!body || widget.thread === null) return IGNORED;
  const t = threadOf(s, widget.thread);
  t.items.push({ type: "user", body, at: "now" });
  Object.assign(t, { unread: true, order: s.tick++, at: "now", seenBefore: t.seen });
  widget.drafts[t.id] = "";
  s.did.back = true;
  s.say = "The thread needs you again. Orange is back in the inbox.";
  Object.assign(s.motion, { enters: t.id, last: t.id });
  wire(s, "app", `POST /api/v1/feedback/${t.id}/messages?token=agt_…`, `201 { "message": { "author": "user", … } }`);
  s.focus = { key: "w-reply" };
}

/** Sends the draft of the open thread. */
function replyFromInbox(s: Demo, { key, narrow }: { key?: boolean; narrow?: boolean }): Thread | null {
  const t = threadOrNull(s);
  const body = t?.draft.trim();
  if (!t || !body || s.mode !== "reply") return null;
  if (t.unread && !key) s.motion.moved = t.id;
  addReply(s, t, body, "you", narrow);
  return t;
}

/** One reply reaches the user. The inbox and the assistant use the same call. */
function addReply(s: Demo, t: Thread, body: string, who: "you" | "ai", narrow = false) {
  t.items.push({ type: "admin", body, at: "now" });
  Object.assign(t, { draft: "", order: s.tick++, at: "now", unread: false });
  s.motion.last = t.id;
  wire(s, who, `reply(${t.id}, "…")`, "ok, the thread waits for the user");

  if (t.id === s.did.sent) s.did.replied = true;
  const widget = s.widget[t.app];
  if (!narrow) showOpenThread(s);
  if (!hasNewReply(t)) return;
  s.motion.badge = t.app;
  widget.fresh = true;
  if (!widget.open) widget.peek = t.id;
  if (t.id !== s.did.sent) s.say = `${getsDot(t.app)} Open that app to see it.`;
}

function changeStatus(s: Demo, t: Thread, status: Status) {
  const { user } = APPS[t.app];
  t.status = status;
  if (isClosed(t)) t.unread = false;
  wireStatus(s, t);
  if (status !== "done") {
    s.say = `${user} sees “${USER_STATUS[status]}” in the app.`;
    return;
  }
  s.did.done = true;
  if (t.app !== "gym" || s.gym.fixed) {
    s.say = `${user} sees Done in the app. The thread is in Closed now.`;
    return;
  }
  Object.assign(s.gym, { fixed: true, bug: false });
  s.motion.version = true;
  s.say = `${user} sees Done. In this demo, the fix ships too: version 1.1. Lock the phone again.`;
}

// ── The assistant. Its answers are scripted. ────────────────────────

function ask(s: Demo, q: Question) {
  const ids = needs(s).map((t) => t.id).reverse();
  const count = (word: string) => `${ids.length} ${word}${ids.length === 1 ? "" : "s"}`;
  const calls: Array<[string, string]> = [
    ["getApiDoc()", "the guide of Agora: a user sees each reply"],
    ["listFeedback({ unreadOnly = true; … })", count("thread")],
  ];
  if (q === "drafts" && ids.length) calls.push([ids.map((id) => `getFeedback(${id})`).join(", "), "each thread, with the thing that the user pointed at"]);
  // A thread that you answered before has no draft.
  if (q === "drafts") for (const t of needs(s)) t.draft = t.draft.trim() ? t.draft : startReply("general", APPS[t.app].user);
  s.ai = { n: (s.ai?.n ?? 0) + 1, q, ids, calls, card: {}, sent: {} };
  s.motion.answer = true;
  const result = !ids.length ? "nothing needs you" : q === "drafts" ? `${count("draft")}, nothing sent yet` : count("thread");
  wire(s, "ai", calls.map(([call]) => call).join(", "), result);
  s.focus = { key: !ids.length ? "ask-needs" : q === "needs" ? "ask-drafts" : nextCard(s) };
}

/** The control of the next open card, or the first request. */
function nextCard(s: Demo): string {
  const id = openCards(s).at(0);
  if (id === undefined) return "ask-needs";
  return threadOf(s, id).draft.trim() ? `approve-${id}` : `draft-${id}`;
}

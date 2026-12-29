import type { Kind, Status } from "../../api/types";
import { APPS, APP_IDS, type About, type AppId, type Question } from "./data";

export type Pane = "app" | "inbox" | "ai";
export type Side = "inbox" | "ai";
export type Mode = "reply" | "note";
export type ListTab = "open" | "closed";
export type WidgetView = "new" | "sent" | "list" | "thread";
export type Step = 0 | 1 | 2 | 3;

export interface Item {
  type: "user" | "admin" | "note";
  body: string;
  at: string;
}

export interface Thread {
  id: number;
  app: AppId;
  kind: Kind;
  title: string;
  body: string;
  /** The time of the last activity, and the time of the first message. */
  at: string;
  sentAt: string;
  order: number;
  status: Status;
  /** The thread needs you. */
  unread: boolean;
  /** Everything after the first message. */
  items: Item[];
  /** The replies that the user saw, now and before the last time that the thread opened. */
  seen: number;
  seenBefore: number;
  meta: string;
  about: About | null;
  screen: string;
  draft: string;
}

export interface Widget {
  open: boolean;
  view: WidgetView;
  kind: Kind;
  text: string;
  thread: number | null;
  sentId: number | null;
  /** The thread of the reply preview. */
  peek: number | null;
  /** The answers that the user writes. */
  drafts: Record<number, string>;
  /** A reply arrived, and the mark did not play its return yet. */
  fresh: boolean;
  /** The point step: the sheet is away, and the user selects a thing in the app. */
  pointing: boolean;
  /** The target that shows the corner dot, for a moment. */
  picked: string | null;
  about: About | null;
  /** The list "What is sent with it" is open. */
  details: boolean;
}

/** The values of the visitor in the list "What is sent with it". */
export interface Facts {
  viewport: string;
  os: string;
  browser: string;
  locale: string;
  timezone: string;
}

/** What the last event started. The next event clears it, so no animation starts a second time. */
export interface Motion {
  set?: boolean;
  lock?: boolean;
  version?: boolean;
  sheet?: boolean;
  /** The sheet comes back from the point step. */
  back?: boolean;
  point?: boolean;
  view?: boolean;
  sent?: boolean;
  /** The thread that enters "Needs you", and the thread that moves to "Waiting". */
  enters?: number;
  moved?: number;
  /** The thread with a new last message. */
  last?: number;
  badge?: AppId;
  intro?: boolean;
  thread?: boolean;
  menu?: boolean;
  toast?: boolean;
  wire?: boolean;
  answer?: boolean;
  card?: number;
}

export type Card = "draft" | "edit" | "sent" | "skipped" | "inbox";

export interface Assistant {
  /** It is new for each request. */
  n: number;
  q: Question;
  ids: number[];
  calls: Array<[call: string, result: string]>;
  card: Record<number, "edit" | "sent" | "skipped">;
  sent: Record<number, string>;
}

export interface Demo {
  pane: Pane;
  side: Side;
  aiFocus: boolean;
  ai: Assistant | null;
  loopNew: boolean;
  app: AppId;
  /** The app that shows the first meeting now: the tab "Problem or idea?". */
  intro: AppId | null;
  /** The first meeting is over, or the visitor opened a sheet. */
  met: boolean;
  /** An event that can show the view "New" carries them. */
  facts: Facts | null;
  threads: Thread[];
  nextId: number;
  tick: number;
  open: number | null;
  cursor: number | null;
  tab: ListTab;
  mode: Mode;
  notes: Record<number, string>;
  menu: boolean;
  toast: { id: number; was: Status } | null;
  widget: Record<AppId, Widget>;
  gym: {
    running: boolean;
    end: number;
    left: number;
    locked: boolean;
    wasRunning: boolean;
    bug: boolean;
    fixed: boolean;
    over: boolean;
  };
  baby: Array<{ name: string; at: string }>;
  /** The index in `CATEGORIES` of each payment. */
  budget: number[];
  did: {
    sent: number | null;
    replied: boolean;
    read: boolean;
    done: boolean;
    note: boolean;
    back: boolean;
    zero: boolean;
    ai: boolean;
  };
  say: string | null;
  touched: boolean;
  /** `n` is new for each request, so that the text can fade in again. */
  wire: { who: "app" | "you" | "ai"; req: string; res: string; n: number } | null;
  motion: Motion;
  /** The `data-focus` name of the control that gets the focus. A new object moves the focus again. */
  focus: { key: string } | null;
}

export const REST_SECONDS = 60;

const widget = (id: AppId): Widget => ({
  open: false,
  view: "new",
  kind: APPS[id].kind,
  text: APPS[id].text,
  thread: null,
  sentId: null,
  peek: null,
  drafts: {},
  fresh: false,
  pointing: false,
  picked: null,
  about: null,
  details: false,
});

export const START: Demo = {
  pane: "app",
  side: "inbox",
  aiFocus: false,
  ai: null,
  loopNew: false,
  app: "gym",
  intro: null,
  met: false,
  facts: null,
  threads: [
    {
      id: 41,
      app: "baby",
      kind: "question",
      title: "Does the app work offline?",
      body: "We're going camping for a week with no signal. Does the app work offline?",
      at: "2h",
      sentAt: "2h",
      order: 41,
      status: "new",
      unread: true,
      items: [],
      seen: 0,
      seenBefore: 0,
      meta: "Safari 18.1 · iOS 18.1 · en-US",
      about: null,
      screen: "Log",
      draft: "Yes, Grace. The app works offline. It syncs when you are online again.",
    },
    {
      id: 40,
      app: "budget",
      kind: "question",
      title: "Can I export a month as a file?",
      body: "I need the numbers of March for my tax form. Can I export a month as a file?",
      at: "5h",
      sentAt: "5h",
      order: 40,
      status: "new",
      unread: true,
      items: [],
      seen: 0,
      seenBefore: 0,
      meta: "Chrome 131 · Windows 10+ · en-GB",
      about: null,
      screen: "Month",
      draft: "Yes, Nina. Open the month, then press Export. You get a CSV file.",
    },
    {
      id: 38,
      app: "budget",
      kind: "feature",
      title: "Split transactions across categories",
      body: "A Costco run is groceries + household + clothes. Can I split one payment?",
      at: "1d",
      sentAt: "1d",
      order: 38,
      status: "planned",
      unread: false,
      items: [{ type: "admin", body: "Good idea, Nina. It is on the plan.", at: "1d" }],
      seen: 1,
      seenBefore: 1,
      meta: "Chrome 131 · Windows 10+ · en-GB",
      about: null,
      screen: "Month",
      draft: "",
    },
  ],
  nextId: 42,
  tick: 100,
  open: null,
  cursor: null,
  tab: "open",
  mode: "reply",
  notes: {},
  menu: false,
  toast: null,
  widget: { gym: widget("gym"), baby: widget("baby"), budget: widget("budget") },
  gym: { running: false, end: 0, left: REST_SECONDS, locked: false, wasRunning: false, bug: false, fixed: false, over: false },
  baby: [
    { name: "Feed", at: "07:10" },
    { name: "Nap", at: "09:30" },
    { name: "Diaper", at: "10:05" },
  ],
  budget: [0, 2, 0],
  did: { sent: null, replied: false, read: false, done: false, note: false, back: false, zero: false, ai: false },
  say: null,
  touched: false,
  wire: null,
  motion: {},
  focus: null,
};

// ── Derived values ──────────────────────────────────────────────────

const byActivity = (a: Thread, b: Thread) => b.order - a.order;
export const isClosed = (t: Thread) => t.status === "done" || t.status === "declined";

export function threadOf(s: Demo, id: number): Thread {
  const t = s.threads.find((t) => t.id === id);
  if (!t) throw new Error(`The demo has no thread ${id}`);
  return t;
}
export const needs = (s: Demo) => s.threads.filter((t) => t.unread).sort(byActivity);
export const waiting = (s: Demo) => s.threads.filter((t) => !t.unread && !isClosed(t)).sort(byActivity);
export const closed = (s: Demo) => s.threads.filter(isClosed).sort(byActivity);
/** The rows of the list, from the top. */
export const rows = (s: Demo) => (s.tab === "open" ? [...needs(s), ...waiting(s)] : closed(s));

export const replyCount = (t: Thread) => t.items.filter((i) => i.type === "admin").length;
export const hasNewReply = (t: Thread) => replyCount(t) > t.seen;
/** The threads of the app with a reply that the user did not see. */
export const unseen = (s: Demo, app: AppId) => s.threads.filter((t) => t.app === app && hasNewReply(t)).length;
export const unseenAll = (s: Demo) => APP_IDS.reduce((n, id) => n + unseen(s, id), 0);

/** The user message that starts your turn: -1 for the first message, an index in `items`, or null. */
export function turnAt(t: Thread): number | null {
  if (!t.unread) return null;
  const lastReply = t.items.map((i) => i.type).lastIndexOf("admin");
  if (lastReply < 0) return -1;
  const next = t.items.findIndex((i, n) => n > lastReply && i.type === "user");
  return next < 0 ? null : next;
}

/** The thread that a key works on. */
export const targetOf = (s: Demo) => s.threads.find((t) => t.id === (s.open ?? s.cursor));

export function cardOf(s: Demo, id: number): Card {
  const card = s.ai?.card[id];
  // You can answer the thread in the inbox after the request. Then the draft has no use.
  if (card !== "sent" && !threadOf(s, id).unread) return "inbox";
  return card ?? "draft";
}
/** The drafts that wait for your approval. */
export function openCards(s: Demo): number[] {
  if (s.ai?.q !== "drafts") return [];
  return s.ai.ids.filter((id) => ["draft", "edit"].includes(cardOf(s, id)));
}

/** The current step of the list below the stage. */
export const stepOf = ({ did }: Demo): Step => (did.read ? 3 : did.replied ? 2 : did.sent ? 1 : 0);

/** The seconds that the rest timer shows. */
export const secondsLeft = (gym: Demo["gym"], now: number) =>
  gym.running ? Math.min(REST_SECONDS, Math.max(0, Math.ceil((gym.end - now) / 1000))) : gym.left;

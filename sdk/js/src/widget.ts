import { clientStores, countUnread, createAgora, type AgoraClient } from "./client.js";
import { createEdge, createPaint, focused, isField } from "./edge.js";
import type { AgoraError } from "./errors.js";
import type { Panel } from "./panel.js";
import { glyph, WORDS } from "./shared.js";
import { memoryStorage } from "./storage.js";
import type { AgoraKind, AgoraMessage, AgoraOptions, AgoraReceipt, AgoraStatus, AgoraStorage, AgoraThread } from "./types.js";

export interface AgoraWidgetOptions extends Partial<AgoraOptions> {
  /** Reuse an existing client. Otherwise `endpoint` + `apiKey` are required. */
  client?: AgoraClient;
  /** Corner of the pill. Default "bottom-right". For the edge mark, "bottom-left" is the same as `edge: "left"`. */
  position?: "bottom-right" | "bottom-left";
  /** "auto" follows the colors of the page, as the edge mark does. Default "auto". */
  theme?: "auto" | "light" | "dark";
  /** Accent color for the Send button and the pill. The edge mark takes the text color of the page. Default: dark in the light theme, light in the dark theme. */
  accentColor?: string;
  /** Entry point. "edge" is a small half dot in the edge of the screen. "pill" is a button with a label. "icon" is a 44 px circle. Default "edge". */
  launcher?: "edge" | "pill" | "icon";
  /** Side of the edge mark. Default "right". Use "left" only if the right edge has a control. */
  edge?: "right" | "left";
  /** Height of the edge mark, in percent of the viewport height. 40 to 75. Default 62. */
  at?: number;
  /** Corner radius of the controls and the pill: a px number, or "pill". Default "pill". */
  radius?: number | "pill";
  /** Panel corner radius in px. Default 16. */
  panelRadius?: number;
  /** CSS font-family for the widget. "inherit" uses the font of the host page. Default: system font. */
  fontFamily?: string;
  /** Distance of the pill from the viewport edges in px. Default { x: 20, y: 20 }. No effect on the edge mark. */
  offset?: { x?: number; y?: number };
  /** Name on your replies, for example "Gym Tracker team". Default "Team". */
  teamName?: string;
  /** Show the Messages tab and the new replies. Default true. */
  replies?: boolean;
  /** Minimum time between reply checks in ms. Default 300000. */
  replyCheckIntervalMs?: number;
  /** Called when the unread reply count changes. */
  onUnreadChange?: (count: number) => void;
  /** Kinds the user can pick, in order. Default all four. */
  kinds?: AgoraKind[];
  /** Show the optional email field. Default true. */
  showEmail?: boolean;
  /** Attached to every submission from the widget. */
  userId?: string;
  /** Element to mount into. Default `document.body`. */
  container?: HTMLElement;
  /**
   * What the person can name in the point step. "controls": the labels of buttons, links and fields, and
   * each `data-agora-label`. "labels": only each `data-agora-label`, for an app with private data in its
   * button labels. `false`: no point step. Default "controls".
   */
  point?: "controls" | "labels" | false;
  /** Name of the current screen. Default: the first visible `data-agora-region`. */
  screen?: () => string | undefined;
  /** Keyboard shortcut that opens and closes the panel. Default "Alt+Shift+F". `false` turns it off. */
  shortcut?: string | false;
  /**
   * The first meeting: a large half dot in the first 5 visits, until the person opens the panel, and a short
   * note next to it, one time on each device. "auto" shows the note 1200 ms after the first mount, "manual" only
   * with `introduce()`. `false`: no large half dot and no note. Default "auto".
   */
  intro?: "auto" | "manual" | false;
  /** Start with the entry point hidden, until `setHidden(false)`. `open()` still works. */
  hidden?: boolean;
  /** @deprecated Use `hidden`. */
  hideButton?: boolean;
  /** UI strings, for localization. */
  labels?: Partial<AgoraWidgetLabels>;
  /** Called when the state changes. */
  onStateChange?: (state: AgoraWidgetState) => void;
  onSubmitted?: (receipt: AgoraReceipt) => void;
  onError?: (error: AgoraError) => void;
}

export type AgoraWidgetState =
  | "rest"
  | "intro"
  | "compose"
  | "point"
  | "sending"
  | "sent"
  | "reply"
  | "messages"
  | "thread"
  | "hidden";

/** The glyph of the edge mark as an SVG string, for a menu item of the host. */
export const agoraMarkSvg: string = glyph(20);

export interface AgoraWidgetLabels {
  button: string;
  heading: string;
  kindLegend: string;
  kinds: Record<AgoraKind, string>;
  message: string;
  messagePlaceholder: string;
  email: string;
  emailHint: string;
  send: string;
  sending: string;
  close: string;
  thanksTitle: string;
  /** Shows only with `replies`, because it promises one. */
  thanksBody: string;
  /** The same for `launcher: "pill"` and `"icon"`. */
  thanksBodyPill: string;
  another: string;
  errorGeneric: string;
  errorRateLimited: string;
  errorOffline: string;
  /** Link that shows the email field. */
  addEmail: string;
  /** @deprecated Not shown. `sentWith` shows the list of the data. */
  footer: string;
  /** Shown instead of the form when the project does not accept feedback. */
  unavailable: string;
  tabNew: string;
  tabMessages: string;
  viewMessage: string;
  replyPlaceholder: string;
  replySend: string;
  noMessages: string;
  statuses: Record<AgoraStatus, string>;
  back: string;
  /** Read by screen readers before the team name on the reply preview. */
  newReplyFrom: string;
  /** Accessible name of the entry point when replies wait. `{n}` is the count. */
  unreadLabel: string;
  /** The same for one reply. */
  unreadLabelOne: string;
  errorEmpty: string;
  /** The email address has no "@", or it has a space. */
  errorEmail: string;
  introTitle: string;
  /** @deprecated Not shown. */
  introBody: string;
  /** @deprecated Not shown. */
  introBodyPointer: string;
  /** Title of the note for a new reply. `{team}` is `teamName`. */
  replied: string;
  /** The button in an empty Messages tab. */
  writeOne: string;
  more: string;
  hideMark: string;
  showMark: string;
  /** Shows after the person hides the edge mark. */
  hiddenNote: string;
  /** The feedback is about the screen, not about one thing. */
  aboutScreen: string;
  point: string;
  pointChange: string;
  aboutRemove: string;
  /** Text of the point step, for a finger and for a mouse. */
  pointTouch: string;
  pointPointer: string;
  cancel: string;
  /** Opens the list of the data that goes with the message. */
  sentWith: string;
  never: string;
  /** The words for a thing that the person points at. */
  kindsOf: Record<"button" | "link" | "tab" | "field" | "text" | "heading" | "picture" | "row", string>;
  /** Joins the label of a control and its kind, for example “Save” button. */
  named: string;
}

export interface AgoraWidget {
  /** Opens the panel on a tab, or on one thread. */
  open(target?: "new" | "messages" | { threadId: number }): void;
  close(): void;
  /** Removes the widget from the page. */
  destroy(): void;
  /** Checks for replies now. Resolves with the unread count. */
  refresh(): Promise<number>;
  /** Starts the point step: the person picks a thing on the screen, and writes about it. */
  point(): void;
  /** Shows the first note now, if it did not show before on this device and the person did not open the panel. */
  introduce(): void;
  /** Hides or shows the entry point, for example in a game. A new reply does not show it. */
  setHidden(hidden: boolean): void;
  /**
   * Makes an element of the host open the panel. Sets `data-agora-unread="<n>"` on it, and adds the count
   * to its accessible name. Returns a function that removes the binding. An element with the attribute
   * `data-agora-open` needs no call.
   */
  bind(element: HTMLElement): () => void;
  readonly state: AgoraWidgetState;
  readonly unreadCount: number;
  readonly client: AgoraClient;
}


/** What the parts of the widget share. The loader makes it, and changes the values. */
export interface WidgetHost {
  readonly root: ShadowRoot;
  /** Removes the listeners on the page after `destroy()`. */
  readonly signal: AbortSignal;
  readonly options: AgoraWidgetOptions;
  readonly client: AgoraClient;
  /** The storage of the client. */
  readonly store: { storage: AgoraStorage; namespace: string };
  /** The words that show before the panel loads. */
  readonly words: typeof WORDS;
  readonly isEdge: boolean;
  /** The entry point is at the left. */
  readonly left: boolean;
  /** Height of the edge mark, in percent. */
  readonly at: number;
  /** The threads that were fetched, by id. The panel and the notes use them too. */
  readonly cache: Map<number, AgoraThread>;
  launcher: Launcher | undefined;
  receipts: AgoraReceipt[];
  unread: number;
  /** The panel is open, or the person points at a thing. */
  isOpen: boolean;
  /** The person opened the panel, and its code is on the way. */
  isLoading: boolean;
  /** The last input of the person was a key, not a pointer. */
  byKey: boolean;
  destroyed: boolean;
  /** The app hid the entry point, so only the app or the person shows it again. */
  appHidden: boolean;
  isHidden(): boolean;
  /** Counts a visit of a new person. True: the half dot is large. `undefined`: the device did not answer yet. */
  visit(): boolean | undefined;
  addStyles(css: string): void;
  /** Reads the colors of the page, now and after a fade. */
  paint(): void;
  setState(state: AgoraWidgetState): void;
  /** What the launcher showed is away. */
  settle(): void;
  /** The accessible name of an entry point: its own name, and the count of new replies. */
  name(own: string): string;
  /** Loads the code of the panel, before the person needs it. */
  preload(): void;
  open(target?: AgoraWidgetTarget): void;
  /** Opens what the person expects: the new reply, or the form. */
  enter(): void;
  /** Starts the point step. `dragging`: the pointer is down, and its release picks. */
  point(dragging?: boolean): void;
  /** Opens the panel with its menu open. */
  menu(): void;
  close(): void;
  /** The person can see a note now: shows what waits. */
  announce(): void;
  /** The person hides the mark, or a reply or the person shows it again. */
  hide(hidden: boolean): void;
  /** Reads the receipts from the device, then updates the counts. No network. */
  loadReceipts(): Promise<void>;
  /** Asks Agora for new replies, at most one time each interval unless `force`. */
  check(force?: boolean): Promise<void>;
  /** Keeps a thread in the cache. */
  keep(thread: AgoraThread): void;
}

/** The entry point: the edge mark, or the pill. */
export interface Launcher {
  /** Takes the focus when the panel closes. */
  readonly element: HTMLElement;
  /** Draws it again, after a change of the state or the unread count. */
  render(): void;
  /** The person can see a note now. */
  readonly isFree: boolean;
  /** Shows a new reply. */
  announce(threadId: number, message: AgoraMessage, title: string): void;
  /** Shows the first meeting. */
  introduce?(): void;
  /** Tells the person that the panel did not load. */
  fail?(): void;
  /** Hides the note. True if there was one. */
  dismiss(): boolean;
  destroy(): void;
}

/** Kept on the device. */
interface Mark {
  /** The person opened the panel or the point step. */
  met: boolean;
  /** The person hid the edge mark. */
  hidden: boolean;
  /** The counted visits with the large half dot. This version always writes it. */
  seen: number;
  /** The start of the last counted visit. */
  at: number;
  /** The first note showed. */
  said: boolean;
}

type AgoraWidgetTarget = "new" | "messages" | { threadId: number };

const STYLES = `
:host{all:initial;--surface:#fff;--fg:#16161a;--muted:#55555f;--shadow:0 0 0 1px rgba(16,16,24,.06),0 16px 40px -8px rgba(16,16,24,.24);--lift:rgba(16,16,24,.32);
font:13px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--fg)}
:host([data-theme=dark]){--surface:#151518;--fg:#ededf0;--muted:#a3a3ae;--shadow:0 0 0 1px rgba(255,255,255,.08),0 16px 40px -8px rgba(0,0,0,.7);--lift:rgba(0,0,0,.6);color-scheme:dark}
@media print{:host{display:none}}
*{box-sizing:border-box;font:inherit}
[hidden]{display:none!important}
svg{flex:none;display:block}
button{border:0;background:none;padding:0;color:inherit;line-height:1.45;cursor:pointer;-webkit-tap-highlight-color:transparent}
:focus-visible{outline:2px solid var(--fg);outline-offset:2px}
.bdg{position:absolute;top:-5px;right:-5px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#c2410c;color:#fff;font-size:11px;font-weight:700;line-height:18px;text-align:center}
`;

let last: AgoraWidget | undefined;

/** Not public. */
export const parts: {
  panel(host: WidgetHost): Promise<typeof import("./panel.js")>;
  pill(): Promise<typeof import("./pill.js")>;
} = { panel: () => import("./panel.js"), pill: () => import("./pill.js") };

/**
 * Mounts the feedback entry point in a shadow root. Its panel loads later.
 * A second call destroys the first widget.
 * Requires a browser (DOM).
 */
export function mountAgoraWidget(options: AgoraWidgetOptions): AgoraWidget {
  if (typeof document === "undefined") throw new Error("mountAgoraWidget needs a DOM");
  last?.destroy();
  const client =
    options.client ??
    createAgora({ ...(options as AgoraOptions), endpoint: options.endpoint ?? "", apiKey: options.apiKey ?? "" });
  const { intro = "auto", shortcut = "Alt+Shift+F" } = options;
  const isEdge = (options.launcher ?? "edge") === "edge";

  const element = document.createElement("div");
  element.dataset.agoraWidget = "";
  element.style.fontFamily = options.fontFamily ?? "";
  const root = element.attachShadow({ mode: "open" });
  const home = options.container ?? document.body;
  home.append(element);

  let css = "";
  let sheet: CSSStyleSheet | undefined;
  /** A strict CSP blocks a style element, but not a constructed sheet. */
  function addStyles(more: string) {
    if (css.includes(more)) return;
    css += more;
    try {
      if (!sheet) root.adoptedStyleSheets = [(sheet = new CSSStyleSheet())];
      sheet.replaceSync(css);
    } catch {
      // Before Safari 16.4 and Firefox 101.
      const style = document.createElement("style");
      style.textContent = more;
      root.append(style);
    }
  }
  addStyles(STYLES);

  let mark: Mark = { met: false, hidden: false, seen: 0, at: 0, said: false };
  /** The mark and the receipts were read. */
  let ready = false;
  let state: AgoraWidgetState = "rest";
  let lastCheck = -Infinity;
  let checking: Promise<void> | undefined;
  let panel: Panel | undefined;
  let loading: Promise<Panel> | undefined;
  /** The last open or close wins. */
  let ticket = 0;
  /** The slot that opened the panel. It gets the focus back. */
  let opener: HTMLElement | undefined;
  /** The same in a modal dialog. */
  let inner: Element | null | undefined;
  /** The first meeting waits until the person can see it. */
  let introDue = false;

  const store = clientStores.get(client) ?? { storage: memoryStorage(), namespace: "" };
  const markKey = `agora:${store.namespace}:mark`;
  const checkedKey = `agora:${store.namespace}:checked`;

  /** A full storage forgets it. */
  function save(key: string, value: unknown) {
    void (async () => store.storage.setItem(key, JSON.stringify(value)))().catch(() => undefined);
  }
  function saveMark(change: Partial<Mark>) {
    mark = { ...mark, ...change };
    save(markKey, mark);
  }

  function load(): Promise<Panel> {
    return (loading ??= parts.panel(host).then(
      ({ createPanel }) => (panel = createPanel(host)),
      (error) => {
        loading = undefined;
        throw error;
      },
    ));
  }

  /**
   * All outside a modal dialog is inert, so the widget is in it while it `shows` something.
   * The dialog cannot clip a popover.
   */
  function seat(shows = host.isOpen) {
    let modal: Element | undefined;
    try {
      // The backdrop of the top dialog covers all the others.
      if (shows) modal = document.elementFromPoint(1, 1)?.closest("dialog:modal") ?? [...document.querySelectorAll("dialog:modal")].pop();
    } catch {
      // Before Safari 15.6 and Firefox 103.
    }
    const place = modal ?? home;
    if (!modal || document.activeElement !== element) inner = modal && focused();
    if (host.destroyed || element.parentNode === place) return;
    place.append(element);
    element.popover = modal ? "manual" : null;
    if (modal) element.showPopover?.();
    // Without a layout here, the panel does not move in.
    void element.offsetWidth;
  }

  function present(use: (panel: Panel) => void) {
    const mine = ++ticket;
    const run = (ready: Panel) => {
      if (mine !== ticket || host.destroyed) return;
      host.isLoading = false;
      host.isOpen = true;
      if (isEdge && !mark.met) saveMark({ met: true });
      host.paint();
      seat();
      host.launcher?.dismiss();
      host.launcher?.render();
      use(ready);
    };
    opener = undefined;
    if (panel) return run(panel);
    host.isLoading = true;
    load().then(run, () => {
      if (mine !== ticket || host.destroyed) return;
      host.isLoading = false;
      seat(true);
      host.launcher?.fail?.();
    });
  }

  const unreadIn = (r: AgoraReceipt) => countUnread(host.cache.get(r.id) ?? { messages: [] }, r.lastSeenAt);

  const isQuiet = () => mark.met || host.receipts.length || intro === false;

  const life = new AbortController();
  const { signal } = life;
  const host: WidgetHost = {
    root,
    signal,
    options,
    client,
    store,
    words: { ...WORDS, ...options.labels },
    isEdge,
    left: isEdge && options.edge ? options.edge === "left" : options.position === "bottom-left",
    at: Math.min(75, Math.max(40, options.at ?? 62)),
    cache: new Map(),
    launcher: undefined,
    receipts: [],
    unread: 0,
    isOpen: false,
    isLoading: false,
    byKey: false,
    destroyed: false,
    appHidden: !!(options.hidden ?? options.hideButton),
    isHidden: () => host.appHidden || mark.hidden,
    visit() {
      if (!ready) return;
      const now = Date.now();
      // 5 visits, 8 hours or more apart.
      const fresh = Math.abs(now - mark.at) >= 28_800_000;
      const large = !isQuiet() && mark.seen < (fresh ? 5 : 6);
      if (large && fresh && !host.isHidden() && !document.hidden) saveMark({ seen: mark.seen + 1, at: now });
      return large;
    },
    addStyles,
    paint() {
      read();
      clearTimeout(faded);
      faded = setTimeout(read, 500);
    },
    setState(next) {
      if (next === state || host.destroyed) return;
      state = next;
      options.onStateChange?.(next);
    },
    settle() {
      if (host.isOpen) return;
      host.setState(host.isHidden() ? "hidden" : "rest");
      // The panel moves out first, or the person reads that the mark is hidden.
      if (element.parentNode !== home) setTimeout(seat, host.isHidden() ? 3000 : 300);
    },
    name(own) {
      const { unread, words } = host;
      if (!unread) return own;
      const text = unread === 1 ? words.unreadLabelOne : words.unreadLabel;
      return text.replace("{n}", String(unread)).replace(words.button, () => own);
    },
    preload: () => void load().catch(() => undefined),
    open(target) {
      present((ready) => {
        autoCheck(!host.cache.size);
        ready.open(target);
      });
    },
    enter() {
      const waiting = host.receipts.filter(unreadIn);
      host.open(!waiting.length ? "new" : waiting.length > 1 ? "messages" : { threadId: waiting[0]!.id });
    },
    point(dragging) {
      if (options.point === false) return;
      const release = () => (dragging = false);
      // If the person lets go before that, a press picks.
      if (dragging && !panel) window.addEventListener("pointerup", release, { capture: true, once: true });
      present((ready) => {
        window.removeEventListener("pointerup", release, true);
        ready.point(dragging);
      });
    },
    menu() {
      present((ready) => {
        ready.open("new");
        ready.menu(true);
      });
    },
    close() {
      ticket++;
      if (host.isLoading) {
        host.isLoading = false;
        host.launcher?.render();
      }
      if (!host.isOpen) return;
      host.isOpen = false;
      panel?.close();
      host.launcher?.render();
      host.settle();
      // An element that is gone, hidden or behind a dialog takes no focus.
      [opener, inner as HTMLElement, host.launcher?.element].find((el) => {
        el?.focus({ preventScroll: true });
        return el?.matches(":focus");
      });
    },
    announce() {
      if (introDue) introduce();
      void panel?.announce();
    },
    hide(hidden) {
      if (mark.hidden !== hidden) saveMark({ hidden });
      setHidden(false);
    },
    async loadReceipts() {
      host.receipts = await client.getReceipts();
      if (host.destroyed) return;
      const count = host.receipts.reduce((n, r) => n + unreadIn(r), 0);
      const changed = count !== host.unread;
      host.unread = count;
      panel?.renderTabs();
      if (!changed) return;
      host.launcher?.render();
      for (const { update } of slots.values()) update();
      options.onUnreadChange?.(count);
    },
    async check(force = false) {
      if (options.replies === false) return;
      await host.loadReceipts();
      if (host.destroyed || !host.receipts.length) return;
      if (!checking) {
        // A device can turn its clock back.
        if (!force && Math.abs(Date.now() - lastCheck) < (options.replyCheckIntervalMs ?? 300_000)) return;
        lastCheck = Date.now();
        checking = client
          .checkForReplies()
          .then(async ({ threads }) => {
            if (host.destroyed) return;
            threads.forEach(host.keep);
            await host.loadReceipts();
            save(checkedKey, host.unread || threads.length < host.receipts.length ? 0 : lastCheck);
            if (host.unread) await load().catch(() => undefined);
            await panel?.refresh();
            await panel?.announce();
          })
          .finally(() => {
            checking = undefined;
          });
      }
      await checking;
    },
    keep(thread) {
      // A slow answer can have fewer messages.
      if (thread.messages.length >= (host.cache.get(thread.id)?.messages.length ?? 0)) host.cache.set(thread.id, thread);
    },
  };

  const read = createPaint(host);
  let faded: ReturnType<typeof setTimeout> | undefined;
  const theme = new MutationObserver(host.paint);
  for (const el of [document.documentElement, document.body]) theme.observe(el, { attributeFilter: ["class", "data-theme", "style"] });
  matchMedia("(prefers-color-scheme:dark)").addEventListener("change", host.paint, { signal });
  host.paint();

  function setHidden(hidden: boolean) {
    host.appHidden = hidden;
    host.launcher?.render();
    host.settle();
  }

  /** A failure is silent: the next check tries again. */
  const autoCheck = (force?: boolean) => void host.check(force).catch(() => undefined);

  function introduce() {
    const { launcher } = host;
    if (!ready) introDue = true;
    if (!ready || host.destroyed || mark.said || isQuiet() || host.isOpen || host.isHidden() || document.hidden || !launcher?.introduce || !launcher.isFree) return;
    introDue = false;
    saveMark({ said: true });
    launcher.introduce();
    host.setState("intro");
  }

  /** The elements of the app that open the panel. */
  const slots = new Map<HTMLElement, { update(): void; free(): void }>();

  function bind(el: HTMLElement): () => void {
    slots.get(el)?.free();
    const own = el.getAttribute("aria-label");
    const label = (text: string | null) => (text === null ? el.removeAttribute("aria-label") : el.setAttribute("aria-label", text));
    const onClick = (e: Event) => {
      e.preventDefault();
      host.enter();
      opener = el;
    };
    const update = () => {
      el.setAttribute("data-agora-unread", String(host.unread));
      label(host.unread ? host.name(own ?? (el.textContent ?? "").trim()) : own);
    };
    const free = () => {
      el.removeEventListener("click", onClick);
      slots.delete(el);
      el.removeAttribute("data-agora-unread");
      label(own);
    };
    el.addEventListener("click", onClick);
    slots.set(el, { update, free });
    update();
    return free;
  }
  function scan() {
    for (const [el, { free }] of slots) if (!el.isConnected && el.hasAttribute("data-agora-open")) free();
    for (const el of document.querySelectorAll<HTMLElement>("[data-agora-open]")) if (!slots.has(el)) bind(el);
  }
  const watch = new MutationObserver((records) => {
    if (records.some((r) => r.addedNodes.length)) scan();
    // A modal dialog opened, closed or went away.
    if (host.isOpen) seat();
  });

  const keys = (shortcut || "").toLowerCase().split("+");
  const letter = keys.pop();
  /** Option types another character on a Mac. */
  const isShortcut = (e: KeyboardEvent) =>
    !!letter &&
    [`key${letter}`, `digit${letter}`, letter].some((name) => name === e.code?.toLowerCase() || name === e.key?.toLowerCase()) &&
    (["alt", "shift", "ctrl", "meta"] as const).every((name) => e[`${name}Key`] === keys.includes(name));

  const onKey = (e: KeyboardEvent) => {
    host.byKey = true;
    // An autofill can send an event with no key.
    if (e.isComposing) return;
    if (e.key === "Escape") {
      if (host.isLoading) return host.close();
      if (!host.isOpen) return void host.launcher?.dismiss();
      if (!panel?.menu(false)) host.close();
    } else if (isShortcut(e) && !e.repeat && (!isField(focused()) || (host.isOpen && !!root.activeElement))) {
      if (host.isOpen) host.close();
      else host.enter();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  document.addEventListener("keydown", onKey, { capture: true, signal });
  root.addEventListener("pointerdown", () => (host.byKey = false), true);

  let marked: unknown;
  if (isEdge) {
    host.launcher = createEdge(host);
    if (shortcut) host.launcher.element.setAttribute("aria-keyshortcuts", shortcut);
    const use = (saved: string | null | undefined) => {
      try {
        const own = JSON.parse(saved || "{}");
        mark = { ...mark, ...own };
        // Before `seen`, `met` was also true when only the note showed.
        if (own.met && !("seen" in own)) mark = { ...mark, met: false, said: true };
      } catch {
        /* A bad value only shows the first meeting again. */
      }
      host.settle();
    };
    const saved = store.storage.getItem(markKey);
    if (saved && typeof saved === "object") marked = saved.then(use, () => use(null));
    else use(saved);
  } else {
    host.settle();
    loadPill();
  }
  function loadPill() {
    parts.pill().then(
      ({ createPill }) => {
        if (host.destroyed || host.launcher) return;
        host.launcher = createPill(host);
        host.launcher.render();
      },
      // Tried again when online.
      () => window.addEventListener("online", loadPill, { once: true, signal }),
    );
  }

  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) return;
      if (host.launcher) host.launcher.render();
      else loadPill();
      autoCheck();
      host.announce();
    },
    { signal },
  );
  // Most stores answer at once: this is before the first frame.
  void Promise.all([marked, host.loadReceipts()]).finally(() => {
    if (host.destroyed) return;
    ready = true;
    host.launcher?.render();
    host.announce();
  });
  void (async () => (lastCheck = Number(await store.storage.getItem(checkedKey))))().catch(() => undefined);
  setTimeout(autoCheck, 600);
  setTimeout(() => {
    introDue ||= intro === "auto";
    if (introDue) introduce();
  }, 1200);
  scan();
  watch.observe(document.body, { childList: true, subtree: true, attributeFilter: ["open"] });

  return (last = {
    open: host.open,
    close: host.close,
    destroy() {
      host.destroyed = true;
      life.abort();
      clearTimeout(faded);
      theme.disconnect();
      watch.disconnect();
      for (const { free } of slots.values()) free();
      host.launcher?.destroy();
      panel?.destroy();
      element.remove();
    },
    async refresh() {
      await host.check(true);
      return host.unread;
    },
    point: () => host.point(),
    introduce,
    setHidden(value) {
      host.launcher?.dismiss();
      setHidden(value);
    },
    bind,
    get state() {
      return state;
    },
    get unreadCount() {
      return host.unread;
    },
    client,
  });
}

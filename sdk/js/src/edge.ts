import { light, readColor, type Rgba } from "./color.js";
import { badge, EASE, escapeHtml, glyph, Z } from "./shared.js";
import type { Launcher, WidgetHost } from "./widget.js";

/** `.mark` is the half dot, the disc and the orange dot. `direction` turns it for the left edge. */
const EDGE_STYLES = `
.edge{position:fixed;top:var(--at);inset-inline-end:calc(env(safe-area-inset-right,0px) + var(--gap,0px));z-index:${Z};display:flex;align-items:center;justify-content:flex-end;
width:22px;height:64px;margin-top:-32px;direction:ltr;outline:none;touch-action:pan-y;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;transition:opacity .2s ${EASE}}
.edge.left{direction:rtl;inset-inline-end:env(safe-area-inset-left,0px)}
.mark{position:relative;flex:none;display:grid;place-items:center;width:8px;height:16px;border-radius:20px;border-start-end-radius:0;border-end-end-radius:0;background:var(--mark);color:var(--fg);
transition:width .26s ${EASE},height .26s ${EASE},margin .26s ${EASE},border-radius .26s ${EASE},transform .12s ${EASE},background-color .16s,box-shadow .16s}
.mark svg{opacity:0;transform:scale(.6);transition:opacity .12s,transform .26s ${EASE}}
.edge.near .mark,.edge.show .mark{width:11px;height:20px;background:var(--mark-near)}
.edge.unread .mark{width:12px;height:12px;margin-inline-end:4px;border-radius:20px;background:#c2410c;box-shadow:0 0 0 2px var(--page)}
.edge.lean,.edge.key{width:60px}
.edge.lean .mark,.edge.key .mark{width:40px;height:40px;margin-inline-end:8px;border-radius:20px;background:var(--surface);box-shadow:var(--shadow)}
.edge.lean svg,.edge.key svg{opacity:1;transform:none}
.edge.key .mark{outline:2px solid var(--fg);outline-offset:2px}
.edge.press .mark{transform:scale(.94)}
.edge .bdg{top:-4px;right:-4px;opacity:0;transition:opacity .12s}
.edge.lean .bdg,.edge.key .bdg{opacity:1}
.edge.away:not(.key){opacity:0;pointer-events:none}
:host([popover]) .edge,.edge.gone{opacity:0;visibility:hidden;transition:opacity .2s ${EASE},visibility 0s .2s}
.tab{position:fixed;top:var(--at);right:calc(24px + env(safe-area-inset-right,0px) + var(--gap,0px));z-index:${Z};max-width:min(264px,calc(100vw - 48px));padding:9px 14px;border-radius:16px;background:var(--surface);box-shadow:var(--shadow);
text-align:start;overflow-wrap:anywhere;visibility:hidden;pointer-events:none;opacity:0;transform:translate(22px,-50%) scale(.2);transform-origin:right center;transition:opacity .22s ease-in,transform .3s cubic-bezier(.4,0,1,1),visibility 0s .3s}
.tab.left{right:auto;left:calc(24px + env(safe-area-inset-left,0px));transform:translate(-22px,-50%) scale(.2);transform-origin:left center}
.tab.open{visibility:visible;pointer-events:auto;opacity:1;transform:translate(0,-50%);transition:opacity .28s ${EASE},transform .32s ${EASE},translate .26s ${EASE}}
.edge:is(.lean,.key)+div .tab{translate:-36px}
.edge.left:is(.lean,.key)+div .tab{translate:36px}
.tab b{display:block;font-weight:650;font-size:13.5px}
.tab span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;unicode-bidi:plaintext;color:var(--muted);font-size:12.5px}
@media (prefers-contrast:more){.edge{--mark:var(--ink);--mark-near:var(--ink)}.tab{border:1px solid var(--fg)}}
@media (forced-colors:active){
.tab{border:1px solid ButtonText}
.mark{forced-color-adjust:none;background:ButtonText!important;color:ButtonFace}
.edge.unread:not(.lean,.key) .mark{border:2px solid ButtonText;background:Highlight!important}
}
@media (prefers-reduced-motion:reduce){
.edge,.edge.gone,.edge .bdg,.mark svg{transition:opacity .12s}
.mark{transition:none}
.mark svg,.edge.press .mark{transform:none}
.tab,.tab.left,.tab.open{transform:translate(0,-50%);transition:opacity .12s,visibility .12s}
}
`;

/** The smallest opacity, from 50%, that gives the half dot 3.2:1 on the page. */
export function markAlpha(ink: Rgba, page: Rgba): number {
  const back = light(page);
  for (let alpha = 50; alpha < 100; alpha += 2) {
    const dot = light([0, 1, 2].map((i) => (ink[i]! * alpha + page[i]! * (100 - alpha)) / 100));
    if (Math.max(dot, back) / Math.min(dot, back) >= 3.2) return alpha / 100;
  }
  return 1;
}

const NO_TEXT = /^(button|checkbox|color|file|image|radio|range|reset|submit)$/;

export function isField(el: EventTarget | null | undefined): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || (el.matches("input,textarea,select") && !NO_TEXT.test((el as HTMLInputElement).type));
}

/** The element with the focus, also in a shadow root. */
export function focused(): Element | null {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el;
}

/** What is at the height of the mark, without the last one: `<html>`. */
const under = ({ left, at }: WidgetHost) =>
  (document.elementsFromPoint?.(left ? 2 : document.documentElement.clientWidth - 2, (innerHeight * at) / 100) ?? []).slice(0, -1) as HTMLElement[];

/** The half dot and `theme: "auto"` take the colors of the page, or of its opaque wrapper. */
export function createPaint(host: WidgetHost) {
  const { style, dataset } = host.root.host as HTMLElement;
  const { theme = "auto" } = host.options;
  let cover: Element | undefined;
  return () => {
    // A backdrop hides the wrapper from `under`.
    if (!document.querySelector("dialog[open]")) {
      // A section can scroll away. A wrapper is fixed, or most of the page.
      cover = under(host).find(
        (el) =>
          (getComputedStyle(el).position === "fixed" || el.offsetHeight > document.documentElement.scrollHeight / 2) &&
          readColor(getComputedStyle(el).backgroundColor)?.[3] === 1,
      );
    }
    const [body, html] = [cover ?? document.body, document.documentElement].map((el) => getComputedStyle(el));
    let ink = readColor(body!.color) ?? [0, 0, 0, 1];
    // A page with a picture or no color: a light text needs a dark page.
    const page = [body, html].map((s) => readColor(s!.backgroundColor)).find((c) => c && c[3] > 0.5) ?? (isLight(ink) ? [17, 17, 17, 1] : [255, 255, 255, 1]);
    // The text color can be on inner elements only.
    if (markAlpha(ink, page as Rgba) === 1) ink = isLight(page) ? [0, 0, 0, 1] : [255, 255, 255, 1];
    const color = (name: string, c: number[], a: number) => style.setProperty(name, `rgba(${c.slice(0, 3).join()},${a})`);
    const alpha = markAlpha(ink, page as Rgba);
    color("--page", page, 1);
    color("--ink", ink, 1);
    color("--mark", ink, alpha);
    color("--mark-near", ink, Math.min(1, alpha + 0.3));
    dataset.theme = theme !== "auto" ? theme : isLight(page) ? "light" : "dark";
  };
}

/** Black has more contrast on it than white. */
const isLight = (color: number[]) => light(color) > 0.23;

export function createEdge(host: WidgetHost): Launcher {
  const { root, options, words, left, at, signal } = host;
  host.addStyles(EDGE_STYLES);
  const fine = matchMedia("(hover:hover) and (pointer:fine)");

  const button = document.createElement("button");
  button.type = "button";
  button.className = left ? "edge left" : "edge";
  button.setAttribute("aria-haspopup", "dialog");
  button.innerHTML = `<span class="mark">${glyph(20)}<span class="bdg" aria-hidden="true" hidden></span></span>`;
  root.append(button);
  const live = document.createElement("div");
  live.setAttribute("role", "status");
  live.innerHTML = `<button class="tab${left ? " left" : ""}" type="button"></button>`;
  root.append(live);
  const tab = live.firstElementChild as HTMLButtonElement;
  const count = button.querySelector<HTMLElement>(".bdg")!;
  const { style } = root.host as HTMLElement;
  style.setProperty("--at", `${at}%`);

  /** Keeps the dot off the classic scrollbar of an inner scroll area. */
  function measure() {
    if (left) return;
    const edge = document.documentElement.clientWidth;
    const size = (el: HTMLElement) => el.offsetWidth - el.clientWidth - 2 * el.clientLeft;
    const bar = under(host).find(
      (el) =>
        el !== document.body &&
        el.clientWidth > 0 &&
        size(el) > 0 &&
        Math.abs(el.getBoundingClientRect().right - edge) < 1,
    );
    style.setProperty("--gap", `${bar ? size(bar) : 0}px`);
  }

  const set = (name: string, on: boolean) => button.classList.toggle(name, on);

  /** Away while the person writes in the app, or the app has the full screen. */
  function away() {
    const vv = window.visualViewport;
    const keyboard = !!vv && vv.height * vv.scale < innerHeight * 0.75;
    const el = focused();
    set("away", keyboard || !!document.fullscreenElement || (isField(el) && !root.contains(el)));
    // The focus can be between two fields.
    clearTimeout(back);
    back = setTimeout(() => {
      host.paint();
      if (!isAway()) host.announce();
    }, 500);
  }
  let back: ReturnType<typeof setTimeout> | undefined;
  const isAway = () => button.classList.contains("away");

  let timer: ReturnType<typeof setTimeout> | undefined;
  let shrink: ReturnType<typeof setTimeout> | undefined;
  let onTab: (() => void) | undefined;
  const onPress = (e: Event) => !e.composedPath().includes(root.host) && dismiss();

  function arm(ms: number) {
    clearTimeout(timer);
    timer = setTimeout(dismiss, ms);
  }
  function show(title: string, body: string, ms: number, press: () => void) {
    onTab = press;
    tab.innerHTML = `<b>${escapeHtml(title)}</b><span>${escapeHtml(body)}</span>`;
    clearTimeout(shrink);
    set("show", true);
    tab.classList.add("open");
    arm(ms);
    tab.onmouseenter = tab.onfocus = () => clearTimeout(timer);
    tab.onmouseleave = tab.onblur = () => onTab && root.activeElement !== tab && arm(ms);
  }
  function dismiss(): boolean {
    if (!onTab) return false;
    clearTimeout(timer);
    onTab = undefined;
    document.removeEventListener("pointerdown", onPress, true);
    if (root.activeElement === tab) button.focus({ preventScroll: true });
    tab.classList.remove("open");
    shrink = setTimeout(() => set("show", false), 300);
    host.settle();
    return true;
  }
  tab.onclick = () => onTab?.();

  const drop = () => {
    // The disc stays until the panel is there.
    if (host.isLoading) return;
    set("lean", false);
    set("press", false);
  };
  let down: PointerEvent | undefined;
  const release = () => {
    down = undefined;
    drop();
  };
  function toThing() {
    if (options.point === false) return;
    release();
    host.point(true);
  }
  button.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    host.preload();
    down = e;
    set("lean", true);
    set("press", true);
  });
  button.addEventListener("pointermove", (e) => {
    if (!down || Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) <= 8) return;
    // A finger that moves does not press. A mouse drags the mark.
    if (e.pointerType === "mouse") return toThing();
    release();
  });
  button.addEventListener("pointerup", () => set("press", false));
  button.addEventListener("pointercancel", release);
  button.addEventListener("pointerenter", () => {
    host.preload();
    if (fine.matches) set("lean", true);
  });
  button.addEventListener("pointerleave", (e) => {
    // A fast mouse leaves the mark with its first move.
    if (down && e.pointerType === "mouse" && e.buttons === 1 && e.relatedTarget) toThing();
    // A finger leaves before its click, so the press still counts.
    drop();
  });
  button.addEventListener("click", (e) => {
    // `detail` is 0 for a click by a key or a script.
    if (!down && e.detail) return;
    down = undefined;
    host.enter(true);
    // The disc comes back while the panel loads.
    if (host.isLoading) set("lean", true);
  });
  button.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    down = undefined;
    host.menu();
  });
  button.addEventListener("focus", () => set("key", host.byKey));
  button.addEventListener("blur", () => set("key", false));

  const onMove = (e: PointerEvent) => {
    const near = Math.hypot(left ? e.clientX : e.clientX - innerWidth, e.clientY - (innerHeight * at) / 100) < 90;
    if (near && !button.classList.contains("near")) measure();
    set("near", near);
    // A removed field can send no `focusout`.
    if (isAway()) away();
  };
  if (fine.matches) {
    document.addEventListener("pointermove", onMove, { passive: true, signal });
    document.documentElement.addEventListener("pointerleave", () => set("near", false), { signal });
  }
  // `focusout` comes before the focus moves.
  const onFocus = () => queueMicrotask(away);
  document.addEventListener("focusin", onFocus, { signal });
  document.addEventListener("focusout", onFocus, { signal });
  document.addEventListener("fullscreenchange", away, { signal });
  window.visualViewport?.addEventListener("resize", away, { signal });
  window.addEventListener("resize", measure, { signal });

  away();
  measure();

  return {
    element: button,
    render() {
      const { unread, isOpen } = host;
      button.hidden = host.isHidden();
      set("unread", unread > 0);
      set("gone", isOpen);
      away();
      if (isOpen || !button.matches(":hover")) drop();
      if (isOpen) set("near", false);
      count.hidden = !unread;
      count.textContent = badge(unread);
      button.setAttribute("aria-label", host.name(words.button));
    },
    get isFree() {
      return !isAway() && ![...document.querySelectorAll("dialog[open],[aria-modal=true]")].some((el) => el.getClientRects().length);
    },
    announce(id, message, title) {
      show(title, message.body, 6000, () => host.open({ threadId: id }));
    },
    introduce() {
      show(words.introTitle, fine.matches ? words.introBodyPointer : words.introBody, 5200, () => host.open("new"));
      document.addEventListener("pointerdown", onPress, { capture: true, signal });
    },
    fail() {
      drop();
      show(words.errorOffline, "", 5000, () => host.open());
    },
    dismiss,
    destroy() {
      clearTimeout(back);
      clearTimeout(timer);
      clearTimeout(shrink);
    },
  };
}

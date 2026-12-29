import { EASE, escapeHtml, glyph, Z } from "./shared.js";
import type { AgoraWidgetLabels } from "./widget.js";

export const POINT_STYLES = `
.ring{position:fixed;left:0;top:0;z-index:${Z};border-radius:10px;pointer-events:none;box-shadow:0 0 0 2px var(--fg),0 0 0 4px var(--surface),0 0 0 9999px rgba(0,0,0,.14);opacity:0;
transition:opacity .12s,transform .16s ${EASE},width .16s ${EASE},height .16s ${EASE},box-shadow .16s}
.ring.on{opacity:1}
.ring:after{content:"";position:absolute;top:-7px;right:-7px;width:12px;height:12px;border-radius:50%;background:var(--fg);box-shadow:0 0 0 2px var(--surface);transform:scale(0);transition:transform .2s ${EASE}}
.ring.picked{box-shadow:0 0 0 2px var(--fg),0 0 0 4px var(--surface),0 0 0 9999px rgba(0,0,0,.28)}
.ring.picked:after{transform:none}
.bar{position:fixed;top:calc(12px + env(safe-area-inset-top,0px));left:50%;z-index:${Z};display:flex;align-items:center;gap:10px;height:44px;max-width:calc(100vw - 24px);padding-inline:14px 6px;border-radius:22px;background:var(--fg);color:var(--surface);
font-weight:600;white-space:nowrap;box-shadow:var(--shadow);visibility:hidden;pointer-events:none;opacity:0;transform:translate(-50%,-10px);transition:opacity .14s,transform .14s ${EASE},visibility 0s .14s}
.bar.open{visibility:visible;pointer-events:auto;opacity:1;transform:translate(-50%,0);transition:opacity .2s,transform .24s ${EASE}}
.bar button{position:relative;height:32px;padding:0 12px;border-radius:16px;font-weight:600}
.bar button:before{content:"";position:absolute;inset:0;border-radius:inherit;background:currentColor;opacity:.18}
.bar button:after{content:"";position:absolute;inset:-6px}
.bar :focus-visible{outline-color:var(--surface);outline-offset:-2px}
@media (forced-colors:active){.ring{border:3px solid Highlight}.bar{border:1px solid ButtonText}}
@media (prefers-reduced-motion:reduce){
.ring,.ring:after{transition:opacity .12s}
.bar,.bar.open{transform:translate(-50%,0);transition:opacity .12s,visibility .12s}
}
`;

/** What a pick says about a thing, for the metadata. */
export interface Target {
  about: string;
  aboutIn?: string;
}

const CONTROL = "button,a[href],summary,[role=button],[role=tab],[role=link],[role=switch]";
const FIELD =
  "input,select,textarea,[contenteditable]:not([contenteditable=false]),[role=textbox],[role=combobox],[role=searchbox]";

const EDITOR = "[contenteditable]:not([contenteditable=false]),[role=textbox]";

/** The first line of the text that the person sees. It never has the content of a field. */
function visibleText(node: HTMLElement): string {
  let text = node.innerText ?? "";
  if (node.querySelector(FIELD)) {
    const copy = node.cloneNode(true) as HTMLElement;
    for (const field of copy.querySelectorAll(FIELD)) field.remove();
    text = copy.textContent ?? "";
  }
  return text.trim().split("\n")[0]!;
}

/**
 * Names the thing at an element. It reads the label of a control or a field, and what the host
 * wrote in `data-agora-label`. It never reads a value or the text of content.
 */
export function describe(
  el: Element,
  labels: Pick<AgoraWidgetLabels, "kindsOf" | "named">,
  labelsOnly = false,
): { node: Element; target: Target } | undefined {
  const kinds = labels.kindsOf;
  const region = el.closest<HTMLElement>("[data-agora-region]");
  const own = el.closest<HTMLElement>("[data-agora-label]");
  const label = el.closest("label");
  // A link in a text editor is text that the person typed, so the editor comes first.
  const control = el.closest<HTMLElement>(EDITOR) ?? el.closest<HTMLElement>(`${CONTROL},${FIELD}`) ?? label?.control;
  let node: Element = el;
  let about: string;
  if (own && (labelsOnly || !control || control.contains(own))) {
    node = own;
    about = own.dataset.agoraLabel!;
  } else if (control) {
    node = control.contains(el) ? control : label!;
    const button = control instanceof HTMLInputElement && /^(button|submit|reset|image)$/.test(control.type);
    const field = !button && control.matches(FIELD);
    const kind = field
      ? kinds.field
      : control.matches("a,[role=link]")
        ? kinds.link
        : control.matches("[role=tab]")
          ? kinds.tab
          : kinds.button;
    let name = "";
    if (!labelsOnly) {
      const text = field ? (control as HTMLInputElement).labels?.[0] : button ? undefined : control;
      name = control.getAttribute("aria-label") || (text && visibleText(text)) || "";
      name = name.trim().replace(/\s+/g, " ").slice(0, 60);
    }
    about = name
      ? labels.named.replace("{name}", () => name).replace("{kind}", () => kind)
      : kind.charAt(0).toUpperCase() + kind.slice(1);
  } else {
    const row = el.closest("li,tr,[role=row]");
    const heading = el.closest("h1,h2,h3,h4,h5,h6,[role=heading]");
    const picture = el.closest("img,svg,canvas,video,[role=img]");
    node = row ?? heading ?? picture ?? el;
    about = row ? kinds.row : heading ? kinds.heading : picture ? kinds.picture : kinds.text;
    const { width, height } = node.getBoundingClientRect();
    // The empty area of a page is not a thing. Its section is.
    if (node === el && width > innerWidth * 0.9 && height > innerHeight * 0.9) {
      if (!region) return undefined;
      node = region;
      about = region.dataset.agoraRegion!;
    }
  }
  if (node.contains(document.body) && node !== region) return undefined;
  about = about.slice(0, 120);
  const aboutIn = region?.dataset.agoraRegion;
  return { node, target: aboutIn && aboutIn !== about ? { about, aboutIn } : { about } };
}

export interface PointHost {
  readonly root: ShadowRoot;
  readonly labels: AgoraWidgetLabels;
  readonly labelsOnly: boolean;
  onPick(target: Target): void;
  onCancel(): void;
}

export interface Point {
  /** `dragging`: the pointer is down, and its release picks. */
  start(dragging?: boolean): void;
  stop(): void;
}

/** Events that would press a thing of the host. The point step takes them. */
const PRESSES = ["pointerdown", "mousedown", "touchstart", "pointerup", "mouseup", "touchend", "click", "auxclick", "dblclick", "contextmenu"];
const OTHERS = ["pointermove", "pointercancel", "focusin", "keydown", "scroll"];

export function createPoint(host: PointHost): Point {
  const { root, labels } = host;
  const ring = document.createElement("div");
  ring.className = "ring";
  const bar = document.createElement("div");
  bar.className = "bar";
  bar.innerHTML = `${glyph(18)}<span role="status"></span><button type="button">${escapeHtml(labels.cancel)}</button>`;
  root.append(ring, bar);
  const cancel = bar.querySelector("button")!;

  let active = false;
  let drag = false;
  /** Where the pointer went down. */
  let down: PointerEvent | undefined;
  let hover: ReturnType<typeof describe>;
  let picked: ReturnType<typeof setTimeout> | undefined;
  let cursor: CSSStyleSheet | undefined;

  function place() {
    if (!hover) return;
    const r = hover.node.getBoundingClientRect();
    const x = Math.max(4, r.left - 4);
    const y = Math.max(4, r.top - 4);
    ring.style.transform = `translate(${x}px,${y}px)`;
    ring.style.width = `${Math.max(0, Math.min(r.right + 4, innerWidth - 4) - x)}px`;
    ring.style.height = `${Math.max(0, Math.min(r.bottom + 4, innerHeight - 4) - y)}px`;
  }
  function ringTo(el: unknown) {
    hover = el instanceof Element ? describe(el, labels, host.labelsOnly) : undefined;
    place();
    // Without a layout here, a ring that was away comes from its last place.
    if (!ring.classList.contains("on")) void ring.offsetWidth;
    ring.classList.toggle("on", !!hover);
  }
  function pick() {
    if (!hover || picked) return;
    const { target } = hover;
    ring.classList.add("picked");
    picked = setTimeout(() => {
      stop();
      host.onPick(target);
    }, 420);
  }

  function onEvent(event: Event) {
    const e = event as PointerEvent & KeyboardEvent;
    const path = e.composedPath();
    const inside = path.includes(root.host);
    if (e.type === "scroll") return picked ? undefined : place();
    if (e.type === "keydown") {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        stop();
        host.onCancel();
      } else if (inside || document.activeElement === document.body) {
        if (e.key !== "Tab" || e.shiftKey) return;
        // The widget is the last stop of the page, so go to the first one.
        const first = [...(root.host.closest("dialog") ?? document).querySelectorAll<HTMLElement>(`${CONTROL},${FIELD},[tabindex]:not([tabindex^="-"])`)].find(
          (el) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && el.getClientRects().length > 0,
        );
        if (!first) return;
        e.preventDefault();
        first.focus();
      } else if (e.key === "Enter") {
        e.preventDefault();
        e.stopImmediatePropagation();
        pick();
      }
      return;
    }
    if (inside) return;
    if (PRESSES.includes(e.type)) {
      e.stopImmediatePropagation();
      // No default for a touch or a pointer: that would also stop the scroll.
      if (/^(mouse|click|aux|dbl|context)/.test(e.type) && e.cancelable) e.preventDefault();
    }
    if (picked) return;
    if (e.type === "pointerdown") down = e;
    if (e.type === "pointerup") {
      // A disabled control sends no click, so the release picks.
      const press = drag || (down && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 10);
      drag = false;
      down = undefined;
      if (!press) return;
      ringTo(document.elementFromPoint(e.clientX, e.clientY));
      pick();
    } else if (e.type === "click") {
      ringTo(path[0]);
      pick();
    } else if (e.type === "pointercancel") {
      down = undefined;
      ring.classList.remove("on");
    } else if (e.type === "pointerdown" || e.type === "focusin" || (e.type === "pointermove" && e.pointerType !== "touch")) {
      ringTo(path[0]);
    }
  }

  function listen(change: "addEventListener" | "removeEventListener") {
    for (const type of PRESSES) window[change](type, onEvent, { capture: true, passive: type.startsWith("touch") });
    for (const type of OTHERS) window[change](type, onEvent, true);
  }

  function stop() {
    if (!active) return;
    active = drag = false;
    down = undefined;
    clearTimeout(picked);
    picked = undefined;
    listen("removeEventListener");
    bar.classList.remove("open");
    ring.classList.remove("on", "picked");
    if (cursor) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== cursor);
    cursor = undefined;
  }

  cancel.addEventListener("click", () => {
    stop();
    host.onCancel();
  });

  return {
    start(dragging = false) {
      if (active) return;
      active = true;
      drag = dragging;
      listen("addEventListener");
      bar.classList.add("open");
      const pointer = matchMedia("(hover:hover) and (pointer:fine)").matches;
      bar.querySelector("span")!.textContent = pointer ? labels.pointPointer : labels.pointTouch;
      if (!dragging) cancel.focus({ preventScroll: true });
      try {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync("*{cursor:crosshair!important}");
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
        cursor = sheet;
      } catch {
        /* An old browser keeps its cursor. */
      }
    },
    stop,
  };
}

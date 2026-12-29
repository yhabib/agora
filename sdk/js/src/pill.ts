import { badge, EASE, escapeHtml, icon, Z } from "./shared.js";
import { allLabels, X } from "./labels.js";
import { applyTheme } from "./theme.js";
import type { Launcher, WidgetHost } from "./widget.js";

const CHAT = '<path d="M4 5h16v11H8l-4 4z"/>';

const PILL_STYLES = `
.bdg{box-shadow:0 0 0 2px var(--page)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.right{right:var(--x)}.left{left:var(--x)}
.live{position:fixed;bottom:calc(var(--y) + 52px);z-index:${Z}}
.peek{position:relative;width:min(300px,calc(100vw - 32px));background:var(--surface);color:var(--fg);border:1px solid var(--line-strong);
border-radius:min(var(--panel-radius),12px);box-shadow:var(--shadow);visibility:hidden;opacity:0;transform:translateY(8px);
transition:opacity .14s ${EASE},transform .14s ${EASE},visibility .14s}
.peek.open{visibility:visible;opacity:1;transform:none;transition:opacity .24s ${EASE},transform .24s ${EASE}}
.go{display:block;width:100%;padding:10px 12px;border-radius:inherit;text-align:start;overflow-wrap:anywhere}
.from{display:block;margin-bottom:3px;padding-inline-end:24px;font-size:12px;color:var(--muted)}
.from b{font-weight:600;color:var(--fg)}
.text{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;unicode-bidi:plaintext}
.peek .x{position:absolute;top:4px;inset-inline-end:4px;display:grid;place-items:center;width:28px;height:28px;border-radius:6px;color:var(--muted)}
.launcher{position:fixed;bottom:var(--y);z-index:${Z};display:inline-flex;align-items:center;gap:7px;height:40px;
padding-inline:12px 15px;border-radius:var(--radius);background:var(--accent);color:var(--accent-fg);font-size:14px;font-weight:600;
box-shadow:0 1px 2px rgba(0,0,0,.2),0 6px 16px -4px rgba(0,0,0,.3);transition:transform .12s ${EASE}}
.launcher.round{width:44px;height:44px;padding:0;justify-content:center}
.launcher:active{transform:scale(.97)}
@media (prefers-reduced-motion:reduce){
.peek{transform:none;transition:opacity .12s,visibility .12s}
.peek.open{transform:none;transition:opacity .12s}
.launcher{transition:none}
.launcher:active{transform:none}
}
@media (forced-colors:active){.launcher{border:1px solid ButtonText}}
`;

/** "2 hours ago", in the language of the host page. */
function ago(time: number): string {
  const seconds = (time - Date.now()) / 1000;
  const [unit, size] = (
    [
      ["day", 86_400],
      ["hour", 3600],
    ] as const
  ).find(([, n]) => Math.abs(seconds) >= n) ?? (["minute", 60] as const);
  let format: Intl.RelativeTimeFormat;
  try {
    format = new Intl.RelativeTimeFormat(document.documentElement.lang || "en", { numeric: "auto" });
  } catch {
    format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  }
  return format.format(Math.round(seconds / size), unit);
}

/** The floating button in a corner, with a preview card for a new reply. */
export function createPill(host: WidgetHost): Launcher {
  const { root, options } = host;
  const labels = allLabels(options.labels);
  applyTheme(host);
  host.addStyles(PILL_STYLES);
  const side = host.left ? "left" : "right";
  const iconOnly = options.launcher === "icon";

  const launcher = document.createElement("button");
  launcher.type = "button";
  launcher.className = `launcher ${side}${iconOnly ? " round" : ""}`;
  launcher.setAttribute("aria-haspopup", "dialog");
  const live = document.createElement("div");
  live.className = `live ${side}`;
  live.setAttribute("role", "status");
  live.innerHTML = '<div class="peek"></div>';
  // The panel can be there first, and it must stay above.
  root.prepend(launcher, live);
  const peek = live.firstElementChild as HTMLDivElement;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function dismiss(): boolean {
    clearTimeout(timer);
    if (!peek.classList.contains("open")) return false;
    if (live.contains(root.activeElement)) launcher.focus();
    peek.classList.remove("open");
    host.settle();
    return true;
  }
  function arm() {
    clearTimeout(timer);
    timer = setTimeout(dismiss, 8000);
  }

  launcher.addEventListener("pointerenter", host.preload);
  launcher.addEventListener("click", () => (host.isOpen ? host.close() : host.open(host.unread ? "messages" : undefined)));
  live.addEventListener("click", (e) => {
    const el = (e.target as Element).closest<HTMLElement>("button");
    if (el?.dataset.peek) host.open({ threadId: Number(el.dataset.peek) });
    else if (el?.className === "go") host.open();
    else if (el) dismiss();
  });
  for (const type of ["mouseenter", "focusin"]) live.addEventListener(type, () => clearTimeout(timer));
  for (const type of ["mouseleave", "focusout"]) {
    live.addEventListener(type, () => {
      if (peek.classList.contains("open") && !live.contains(root.activeElement)) arm();
    });
  }

  return {
    element: launcher,
    render() {
      const text = host.isOpen ? labels.close : labels.button;
      const count = host.isOpen ? 0 : host.unread;
      launcher.hidden = host.isHidden();
      launcher.innerHTML =
        icon(host.isOpen ? X : CHAT) +
        (iconOnly ? "" : `<span>${escapeHtml(text)}</span>`) +
        (count ? `<span class="bdg" aria-hidden="true">${badge(count)}</span>` : "");
      if (iconOnly || count) launcher.setAttribute("aria-label", count ? `${text}, ${count}` : text);
      else launcher.removeAttribute("aria-label");
      launcher.setAttribute("aria-expanded", String(host.isOpen));
    },
    isFree: true,
    announce(id, message) {
      peek.innerHTML = `<button class="go" type="button" data-peek="${id}"><span class="from"><span class="sr">${escapeHtml(labels.newReplyFrom)} </span><b>${escapeHtml(options.teamName || "Team")}</b> · ${escapeHtml(ago(message.createdAt))}</span><span class="text">${escapeHtml(message.body)}</span></button><button class="x" type="button" aria-label="${escapeHtml(labels.close)}">${icon(X)}</button>`;
      peek.classList.add("open");
      arm();
    },
    fail() {
      peek.innerHTML = `<button class="go" type="button"><span class="text">${escapeHtml(labels.errorOffline)}</span></button>`;
      peek.classList.add("open");
      arm();
    },
    dismiss,
    destroy: () => clearTimeout(timer),
  };
}

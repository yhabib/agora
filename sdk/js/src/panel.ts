import { clientStores, countUnread } from "./client.js";
import { AgoraError } from "./errors.js";
import { collectViewMetadata, mergeMetadata } from "./metadata.js";
import { createPoint, POINT_STYLES, type Target } from "./point.js";
import { createReplies } from "./replies.js";
import { badge, EASE, escapeHtml, glyph, icon, Z } from "./shared.js";
import { allLabels, X } from "./labels.js";
import { applyTheme } from "./theme.js";
import type { AgoraKind, AgoraMetadata } from "./types.js";
import type { WidgetHost } from "./widget.js";

const SHEET = "cubic-bezier(.32,.72,0,1)";

const ICONS = {
  more: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></g>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
};

/** The rules of the panel. They need the tokens and the base rules of the loader. */
const PANEL_STYLES = `
.panel{position:fixed;top:var(--top,16px);right:16px;z-index:${Z};display:flex;flex-direction:column;width:360px;max-width:calc(100vw - 32px);max-height:calc(var(--vh,100vh) - 32px);overflow:hidden;
background:var(--surface);color:var(--fg);border-radius:var(--panel-radius);box-shadow:var(--shadow);line-height:1.45;visibility:hidden;pointer-events:none;opacity:0;transform:translateX(12px) scale(.97);transform-origin:right var(--origin,50%);
transition:opacity .14s ${EASE},transform .14s ${EASE},visibility 0s .14s}
.panel.left{right:auto;left:16px;transform:translateX(-12px) scale(.97);transform-origin:left var(--origin,50%)}
.panel.corner{top:auto;right:var(--x);bottom:calc(var(--y) + 52px);max-height:calc(100vh - var(--y) - 68px);transform:translateY(8px)}
.panel.corner.left{right:auto;left:var(--x)}
.panel.open{visibility:visible;pointer-events:auto;opacity:1;transform:none;transition:opacity .2s ${EASE},transform .24s ${EASE}}
.scrim{position:fixed;inset:0;z-index:${Z};background:rgba(0,0,0,.32);opacity:0;visibility:hidden;pointer-events:none;touch-action:none;transition:opacity .2s,visibility 0s .2s}
.grab{display:none}
header{flex:none;display:flex;align-items:center;gap:4px;min-height:48px;padding-inline:10px 6px;border-bottom:1px solid var(--line)}
h2{margin:0 4px;font-size:14px;font-weight:650}
.tabs{display:flex;gap:2px}
.tabs button{display:flex;align-items:center;gap:6px;height:32px;padding:0 10px;border-radius:8px;font-weight:600;color:var(--muted)}
.tabs button[aria-pressed=true]{background-color:var(--surface-2);color:var(--fg)}
em{min-width:16px;height:16px;padding:0 4px;border-radius:8px;background:#c2410c;color:#fff;font-style:normal;font-size:10px;font-weight:700;line-height:16px;text-align:center}
.x{display:grid;place-items:center;width:36px;height:36px;border-radius:8px;color:var(--muted)}
header .x{margin-inline-start:auto}
.more~.x{margin:0}
.menu{position:absolute;top:44px;inset-inline-end:8px;z-index:1;min-width:210px;padding:4px;border-radius:10px;background:var(--surface);box-shadow:var(--shadow)}
.menu button{width:100%;min-height:36px;padding:0 10px;border-radius:6px;text-align:start}
.toast{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom,0px));z-index:${Z};width:max-content;max-width:calc(100vw - 24px);padding:9px 14px;border-radius:12px;background:var(--fg);color:var(--surface);font-weight:550;
visibility:hidden;pointer-events:none;opacity:0;transform:translate(-50%,8px);transition:opacity .2s,transform .2s ${EASE},visibility 0s .2s}
.toast.open{visibility:visible;opacity:1;transform:translate(-50%,0);transition:opacity .2s,transform .2s ${EASE}}
.view{display:flex;flex-direction:column;min-height:0;overflow:auto;overscroll-behavior:contain}
.view>*{flex:none}
.view.thread{overflow:hidden}
.view.new{scroll-padding-bottom:72px}
ul{list-style:none;margin:0;padding:4px}
.row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:2px 8px;width:100%;min-height:52px;padding:8px;border-radius:10px;text-align:start}
.row b,.row .last,.head b{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.row b,.head b{font-weight:600}
.row b,.last,.head b,.bub,textarea:not(:placeholder-shown){unicode-bidi:plaintext}
.row .chip{grid-column:3}
.row .last{grid-column:1/-1;color:var(--subtle);font-size:12px}
.dot{width:8px;height:8px;border-radius:50%;background:var(--dot)}
.chip{padding:1px 7px;border:1px solid var(--line-strong);border-radius:999px;font-size:11.5px;font-weight:600;color:var(--muted);white-space:nowrap}
.empty{padding:28px 20px;text-align:center;color:var(--muted)}
.empty p{margin:0 0 12px}
.head{display:flex;align-items:center;gap:6px;padding-block:6px 0;padding-inline:6px 12px}
.head .chip{margin-inline-start:auto}
.back:dir(rtl) svg{transform:scaleX(-1)}
.view .msgs{flex:0 1 auto;min-height:60px;overflow:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:8px;padding:12px}
.bub{flex:none;align-self:flex-start;max-width:86%;padding:8px 11px;border-radius:14px;background:var(--surface-2);font-size:13.5px;white-space:pre-wrap;overflow-wrap:anywhere}
.bub.user{align-self:flex-end;background:var(--accent);color:var(--accent-fg)}
.bub.sending{opacity:.6}
.bub small{display:block;font-size:11px;font-weight:600;opacity:.75}
.newm{text-align:center;font-size:11px;color:var(--subtle)}
.thread .error{margin:0 12px 8px}
.reply{display:flex;align-items:flex-end;gap:8px;padding:8px;border-top:1px solid var(--line)}
.reply textarea{flex:1;min-height:38px;max-height:96px;margin:0;padding:8px 12px}
.up{display:grid;place-items:center;flex:none;width:38px;height:38px;border-radius:50%;background:var(--accent);color:var(--accent-fg)}
.body{padding:12px}
.kinds{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;padding:3px;background:var(--surface-2);border-radius:calc(var(--control-radius) + 2px)}
.kinds label{position:relative}
.kinds input{position:absolute;opacity:0;pointer-events:none}
.kinds span{display:flex;align-items:center;justify-content:center;height:30px;border-radius:calc(var(--control-radius) - 1px);font-size:12.5px;
font-weight:550;color:var(--muted);cursor:pointer;white-space:nowrap}
.kinds input:checked+span{background:var(--thumb);color:var(--fg);border:1px solid var(--muted)}
.kinds input:focus-visible+span{outline:2px solid var(--fg)}
textarea,input[type=email]{display:block;width:100%;margin-top:10px;border:1px solid var(--control);border-radius:var(--control-radius);
background:var(--surface);color:var(--fg);padding:10px 12px;font-size:14px}
textarea{min-height:96px;max-height:calc(var(--vh,100vh)*.4);field-sizing:content;resize:none}
::placeholder{color:var(--subtle);opacity:1}
textarea:focus,input[type=email]:focus{outline:2px solid var(--fg);outline-offset:-1px}
.about{display:flex;align-items:center;gap:8px;margin-top:10px}
.item{display:inline-flex;align-items:center;gap:7px;min-width:0;height:32px;padding-inline:10px 12px;border-radius:16px;background:var(--surface-2);font-size:12.5px;font-weight:550}
.item span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.item i{flex:none;width:8px;height:8px;border-radius:50%;border:2px solid currentColor}
.item.set{padding-inline-end:4px}
.item.set i{background:currentColor}
.remove{flex:none;display:grid;place-items:center;width:24px;height:24px;border-radius:50%;color:var(--muted)}
.pick{flex:none;display:inline-flex;align-items:center;gap:6px;height:32px;margin-inline-start:auto;padding-inline:9px 12px;border:1px solid var(--line-strong);border-radius:16px;font-size:12.5px;font-weight:600;white-space:nowrap}
details{margin-top:8px;font-size:12px;color:var(--subtle)}
summary{display:inline-flex;align-items:center;min-height:28px;list-style:none;cursor:pointer;text-decoration:underline;text-underline-offset:3px;text-decoration-color:var(--line-strong)}
summary::-webkit-details-marker{display:none}
dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px 12px;margin:4px 0 0;padding:8px 10px;border-radius:8px;background:var(--surface-2);color:var(--muted);font:11.5px/1.5 ui-monospace,Menlo,Consolas,monospace}
dt{color:var(--subtle)}
dd{margin:0;overflow-wrap:anywhere}
details p{margin:6px 0 0}
.addmail{min-height:28px;color:var(--muted);text-decoration:underline;text-underline-offset:3px;text-decoration-color:var(--line-strong)}
.hint{margin:4px 0 0;font-size:12px;color:var(--subtle)}
.error{margin:8px 0 0;color:var(--danger)}
.error:empty{display:none}
footer{position:sticky;bottom:0;background:var(--surface);display:flex;align-items:center;gap:8px;padding:10px 12px;border-top:1px solid var(--line);font-size:12px}
.btn{flex:none;height:36px;padding:0 16px;border-radius:var(--control-radius);background:var(--accent);color:var(--accent-fg);font-size:13.5px;font-weight:600;transition:transform .12s ${EASE}}
footer .btn{margin-inline-start:auto}
.btn.ghost{background:none;color:var(--fg);border:1px solid var(--line-strong)}
.btn:active{transform:scale(.97)}
.btn:disabled{opacity:.55;cursor:progress}
.hp{position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden}
.na{margin:0;padding:28px 20px;text-align:center;color:var(--muted)}
.done{padding:28px 20px 20px;text-align:center}
.check{display:inline-grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--fg);color:var(--surface)}
.check path{stroke-dasharray:24;animation:draw .3s ${EASE} .1s both}
@keyframes draw{from{stroke-dashoffset:24}}
.done h3{margin:12px 0 4px;font-size:16px;font-weight:650}
.done p{margin:0 auto 16px;max-width:30ch;color:var(--muted)}
.acts{display:flex;gap:8px;justify-content:center}
@media (hover:hover) and (pointer:fine){.x:hover,.row:hover,.pick:hover,.menu button:hover{background:var(--surface-2)}.remove:hover{color:var(--fg)}}
@media (max-width:599px),(pointer:coarse){
textarea,input[type=email]{font-size:16px}
.btn{height:44px;padding:0 20px;font-size:15px}
.kinds span{height:44px;font-size:13.5px}
.x,.up{width:44px;height:44px}
.tabs button{height:44px;border-block:6px solid transparent;border-radius:14px;background-clip:padding-box}
.back{flex:none}
.reply textarea{min-height:44px;padding:9px 12px}
.addmail,summary{min-height:44px}
.menu button{min-height:44px}
.item,.pick{height:44px;border-radius:22px}
.item{padding-inline-start:14px}
.item.set{padding-inline-end:0}
.remove{width:44px;height:44px}
.pick{padding-inline:13px 16px}
details{margin-top:2px}
}
@media (max-width:599px){
.panel,.panel.left,.panel.corner,.panel.corner.left{top:auto;right:0;left:0;bottom:var(--kb,0px);width:auto;max-width:none;max-height:calc(var(--vh,100vh) * .88);border-radius:20px 20px 0 0;
box-shadow:0 var(--below,0px) 0 calc(var(--below,0px) - 20px) var(--surface),var(--shadow);
opacity:1;transform:translateY(calc(100% + var(--below,0px)));transition:transform .26s ${SHEET},visibility 0s .26s}
.panel.open,.panel.corner.open{transform:none;transition:transform .36s ${SHEET}}
.panel.drag{transition:none!important}
.scrim.open{opacity:1;visibility:visible;pointer-events:auto;transition:opacity .3s}
.grab{display:block;flex:none;width:36px;height:5px;margin:7px auto -2px;border-radius:3px;background:var(--line-strong)}
.grab,header{touch-action:none}
.menu{top:52px}
footer,.reply,.done{padding-bottom:calc(10px + max(0px,env(safe-area-inset-bottom,0px) - var(--below,0px)))}
}
@media (prefers-contrast:more){.panel{border:1px solid var(--fg)}}
@media (forced-colors:active){
.panel,.menu,.btn,.up,.toast{border:1px solid ButtonText}
.tabs button{border-color:Canvas}
.tabs [aria-pressed=true],.kinds input:checked+span,.dot{forced-color-adjust:none;background-color:Highlight;color:HighlightText}
}
@media (prefers-reduced-motion:reduce){
.panel,.panel.open,.panel.left,.panel.corner,.panel.corner.left,.scrim{transform:none!important;transition:opacity .12s,visibility .12s!important}
.panel.open,.scrim.open{transition:opacity .12s!important}
.panel:not(.open){opacity:0!important}
.toast,.toast.open{transform:translate(-50%,0);transition:opacity .12s,visibility .12s}
.btn{transition:none}
.btn:active{transform:none}
.check path{animation:none}
}
`;

/** The panel moves in, so a scroll to the focus would move the page. */
const QUIET = { preventScroll: true };

type View = "new" | "list" | "thread";

export interface Panel {
  /** Shows the panel on a view. With no target, on the view that it had. */
  open(target?: "new" | "messages" | { threadId: number }): void;
  /** Hides the panel, and starts the point step. A pick or a cancel opens the panel again. */
  point(dragging?: boolean): void;
  /** Opens or closes the menu. True if that changed something. */
  menu(open: boolean): boolean;
  close(): void;
  /** Draws the tabs again, after the receipts or the unread count change. */
  renderTabs(): void;
  /** Draws the current view again, after a check for replies. */
  refresh(): Promise<void>;
  /** Shows a new reply next to the entry point, if the person can see it now. */
  announce(): Promise<void>;
  destroy(): void;
}

let counter = 0;

/** Adds the panel to the shadow root, closed. */
export function createPanel(host: WidgetHost): Panel {
  const { root, client, options, cache } = host;
  const labels = allLabels(options.labels);
  const replies = options.replies !== false;
  const teamName = options.teamName || "Team";
  const uid = `agora-${++counter}`;
  applyTheme(host);
  host.addStyles(PANEL_STYLES);
  host.addStyles(POINT_STYLES);
  const kinds = options.kinds?.length ? options.kinds : (["bug", "feature", "question", "general"] as AgoraKind[]);
  const kindsHtml = kinds
    .map(
      (k, i) =>
        `<label><input type="radio" name="kind" value="${k}"${i === 0 ? " checked" : ""}><span>${escapeHtml(labels.kinds[k])}</span></label>`,
    )
    .join("");

  const panel = document.createElement("div");
  panel.className = `panel${host.isEdge ? "" : " corner"}${host.left ? " left" : ""}`;
  panel.id = `${uid}-panel`;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "false");
  panel.setAttribute("aria-label", labels.heading);
  panel.innerHTML = `
  <div class="grab"></div>
  <header>
    <h2>${escapeHtml(labels.heading)}</h2>
    <div class="tabs" hidden>
      <button type="button" data-tab="new">${escapeHtml(labels.tabNew)}</button>
      <button type="button" data-tab="messages">${escapeHtml(labels.tabMessages)}</button>
    </div>
    ${host.isEdge ? `<button class="x more" type="button" aria-label="${escapeHtml(labels.more)}" aria-expanded="false">${icon(ICONS.more)}</button>` : ""}
    <button class="x shut" type="button" aria-label="${escapeHtml(labels.close)}">${icon(X)}</button>
  </header>
  <div class="menu" hidden><button type="button"></button></div>
  <div class="view new">
  <form class="compose" novalidate>
    <div class="body">
      <div class="kinds" role="radiogroup" aria-label="${escapeHtml(labels.kindLegend)}">${kindsHtml}</div>
      <textarea name="message" required maxlength="5000" aria-label="${escapeHtml(labels.message)}" placeholder="${escapeHtml(labels.messagePlaceholder)}"></textarea>
      ${
        options.showEmail === false
          ? ""
          : `<div class="mail" hidden>
        <input name="email" type="email" maxlength="254" autocomplete="email" aria-label="${escapeHtml(labels.email)}" placeholder="${escapeHtml(labels.email)}" aria-describedby="${uid}-hint">
        <p class="hint" id="${uid}-hint">${escapeHtml(labels.emailHint)}</p>
      </div>`
      }
      ${
        options.point === false
          ? ""
          : `<div class="about"><span class="item"><i></i><span></span><button class="remove" type="button" aria-label="${escapeHtml(labels.aboutRemove)}" hidden>${icon(X, 14)}</button></span>
      <button class="pick" type="button">${glyph(16)}<span></span></button></div>`
      }
      <div class="hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
      <p class="error" role="alert" aria-live="assertive"></p>
      <details><summary>${escapeHtml(labels.sentWith)}</summary><dl></dl><p>${escapeHtml(labels.never)}</p></details>
    </div>
    <footer>${
      options.showEmail === false ? "" : `<button class="addmail" type="button">${escapeHtml(labels.addEmail)}</button>`
    }<button class="btn send" type="submit">${escapeHtml(labels.send)}</button></footer>
  </form>
  <p class="na" role="status" hidden>${escapeHtml(labels.unavailable)}</p>
  <div class="done" hidden role="status" aria-live="polite">
    <span class="check">${icon(ICONS.check, 22)}</span>
    <h3>${escapeHtml(labels.thanksTitle)}</h3>
    ${
      // The default text promises a dot on the button.
      replies ? `<p>${escapeHtml(host.isEdge ? labels.thanksBody : labels.thanksBodyPill)}</p>` : ""
    }
    <div class="acts">
      <button class="btn ghost another" type="button">${escapeHtml(labels.another)}</button>
      ${replies ? `<button class="btn show" type="button">${escapeHtml(labels.viewMessage)}</button>` : ""}
    </div>
  </div>
  </div>
  <div class="view list" hidden></div>
  <div class="view thread" hidden>
    <div class="head">
      <button class="x back" type="button" aria-label="${escapeHtml(labels.back)}">${icon(ICONS.back)}</button>
      <b></b><span class="chip" hidden></span>
    </div>
    <div class="msgs" aria-live="polite"></div>
    <p class="error" role="alert"></p>
    <form class="reply" novalidate>
      <textarea rows="1" maxlength="5000" aria-label="${escapeHtml(labels.replyPlaceholder)}" placeholder="${escapeHtml(labels.replyPlaceholder)}"></textarea>
      <button class="up" type="submit" aria-label="${escapeHtml(labels.replySend)}">${icon(ICONS.up)}</button>
    </form>
  </div>`;
  const scrim = document.createElement("div");
  scrim.className = "scrim";
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.setAttribute("role", "status");
  root.append(scrim, panel, toast);

  const $ = <T extends Element>(sel: string) => panel.querySelector(sel) as T;
  const form = $<HTMLFormElement>(".compose");
  const textarea = $<HTMLTextAreaElement>("textarea");
  const errorEl = $<HTMLParagraphElement>(".compose .error");
  const sendBtn = $<HTMLButtonElement>(".send");
  const done = $<HTMLDivElement>(".done");
  const unavailable = $<HTMLParagraphElement>(".na");
  const views: Record<View, HTMLDivElement> = { new: $(".view.new"), list: $(".view.list"), thread: $(".view.thread") };
  const msgs = $<HTMLDivElement>(".msgs");
  const replyForm = $<HTMLFormElement>(".reply");
  const replyField = $<HTMLTextAreaElement>(".reply textarea");
  const replyError = $<HTMLParagraphElement>(".thread .error");

  let view: View = "new";
  let listError = "";
  let loading = false;
  let threadId = 0;
  /** Time of the newest team message that the user had seen when the open thread was opened. */
  let seenAt = 0;
  let sentId = 0;
  const drafts = new Map<number, string>();
  const pending = new Map<number, string>();
  /** The error of a failed reply, until the next try on that thread. */
  const failed = new Map<number, string>();
  /** A thread opens at its new replies. After the user sends, it stays at the end. */
  let toDivider = false;
  let busy = false;

  /** A retry cannot work. The warning is for the developer. */
  function isClosed({ code }: AgoraError): boolean {
    const closed = ["project_archived", "origin_not_allowed", "invalid_key"].includes(code);
    if (closed) console.warn(`Agora: ${code}. Check the key and the allowed origins of the project.`);
    return closed;
  }
  const errorText = (error: AgoraError) =>
    error.code === "rate_limited"
      ? labels.errorRateLimited
      : error.code === "network_error" || error.code === "timeout"
        ? labels.errorOffline
        : labels.errorGeneric;
  const toAgoraError = (err: unknown) => (err instanceof AgoraError ? err : new AgoraError("network_error", String(err)));

  function renderTabs() {
    const tabs = replies && (host.receipts.length > 0 || view !== "new");
    $<HTMLDivElement>(".tabs").hidden = !tabs;
    $<HTMLElement>("h2").hidden = tabs;
    for (const tab of panel.querySelectorAll<HTMLButtonElement>("[data-tab]")) {
      const messages = tab.dataset.tab === "messages";
      tab.setAttribute("aria-pressed", String(messages !== (view === "new")));
      if (messages) {
        tab.innerHTML = escapeHtml(labels.tabMessages) + (host.unread ? `<em>${badge(host.unread)}</em>` : "");
      }
    }
  }

  function tellState() {
    if (!host.isOpen) return;
    host.setState(view === "thread" ? "thread" : view === "list" ? "messages" : busy ? "sending" : done.hidden ? "compose" : "sent");
  }

  function show(next: View) {
    if (view === "thread") drafts.set(threadId, replyField.value);
    view = next;
    for (const name of Object.keys(views) as View[]) views[name].hidden = name !== next;
    renderTabs();
    tellState();
  }

  function renderList() {
    const el = views.list;
    const focused = (root.activeElement as HTMLElement | null)?.dataset.id;
    const rows = host.receipts.flatMap((receipt) => {
      const thread = cache.get(receipt.id);
      if (!thread) return [];
      const dot = countUnread(thread, receipt.lastSeenAt)
        ? `<i class="dot" role="img" aria-label="${escapeHtml(labels.tabNew)}"></i>`
        : "";
      const last = thread.messages[thread.messages.length - 1]?.body ?? thread.message;
      return `<li><button class="row" type="button" data-id="${thread.id}"><b>${escapeHtml(thread.title)}</b>${dot}<span class="chip">${escapeHtml(labels.statuses[thread.status] ?? thread.status)}</span><span class="last">${escapeHtml(last)}</span></button></li>`;
    });
    el.innerHTML = rows.length
      ? `<ul>${rows.join("")}</ul>`
      : `<div class="empty"><p>${escapeHtml(loading ? "…" : listError || labels.noMessages)}</p>${
          loading ? "" : `<button class="btn" type="button" data-tab="new">${escapeHtml(labels.writeOne)}</button>`
        }</div>`;
    if (focused) el.querySelector<HTMLElement>(`[data-id="${focused}"]`)?.focus(QUIET);
  }

  async function loadThreads() {
    loading = true;
    listError = "";
    try {
      await host.loadReceipts();
      await host.check(host.receipts.some((r) => !cache.has(r.id)));
    } catch (err) {
      listError = errorText(toAgoraError(err));
    }
    loading = false;
    await host.loadReceipts();
    if (!host.destroyed && view === "list") renderList();
  }

  function renderThread() {
    const thread = cache.get(threadId);
    const chip = $<HTMLSpanElement>(".head .chip");
    $<HTMLElement>(".head b").textContent = thread?.title ?? "";
    chip.hidden = !thread;
    chip.textContent = thread ? (labels.statuses[thread.status] ?? thread.status) : "";
    if (!thread) {
      msgs.textContent = "…";
      return;
    }
    const bubble = (author: string, body: string, state = "") =>
      `<div class="bub ${author === "team" ? "team" : "user"}${state}">${author === "team" ? `<small>${escapeHtml(teamName)}</small>` : ""}${escapeHtml(body)}</div>`;
    let marked = false;
    const html = [bubble("user", thread.message)];
    for (const m of thread.messages) {
      if (!marked && m.author === "team" && m.createdAt > seenAt) {
        marked = true;
        html.push(`<div class="newm">${escapeHtml(labels.tabNew)}</div>`);
      }
      html.push(bubble(m.author, m.body));
    }
    const sending = pending.get(threadId);
    if (sending) html.push(bubble("user", sending, " sending"));
    msgs.innerHTML = html.join("");
    const divider = msgs.querySelector<HTMLElement>(".newm");
    msgs.scrollTop = divider && toDivider ? divider.offsetTop - msgs.offsetTop : msgs.scrollHeight;
  }

  /** Draws the open thread and marks what is on the screen as seen. */
  async function showReplies() {
    renderThread();
    const thread = cache.get(threadId);
    if (!thread) return;
    await client.markSeen(thread.id, thread);
    await host.loadReceipts();
  }

  async function openThread(id: number) {
    show("thread");
    threadId = id;
    replyField.value = drafts.get(id) ?? "";
    replyError.textContent = failed.get(id) ?? "";
    replyForm.hidden = replyError.textContent === labels.unavailable;
    toDivider = true;
    $<HTMLButtonElement>(".back").focus(QUIET);
    await host.loadReceipts();
    const receipt = host.receipts.find((r) => r.id === id);
    if (!receipt) return showList();
    seenAt = receipt.lastSeenAt;
    renderThread();
    try {
      host.keep(await client.getThread(id));
    } catch (err) {
      if (!cache.has(id)) replyError.textContent = errorText(toAgoraError(err));
    }
    if (!host.destroyed && isShown() && view === "thread" && threadId === id) await showReplies();
  }

  function showList() {
    show("list");
    loading = true;
    renderList();
    $<HTMLButtonElement>("[data-tab=messages]").focus(QUIET);
    void loadThreads();
  }

  function showNew() {
    show("new");
    renderAbout();
    if (!form.hidden) textarea.focus(QUIET);
    else if (!done.hidden) $<HTMLButtonElement>(".another").focus(QUIET);
    else $<HTMLButtonElement>(".shut").focus(QUIET);
  }

  const news = createReplies(host, labels, teamName);
  const menu = $<HTMLDivElement>(".menu");
  const menuItem = menu.firstElementChild as HTMLButtonElement;
  const more = panel.querySelector<HTMLButtonElement>(".more");
  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  function setMenu(open: boolean): boolean {
    if (!more || open !== menu.hidden) return false;
    const inside = menu.contains(root.activeElement);
    menu.hidden = !open;
    more.setAttribute("aria-expanded", String(open));
    menuItem.textContent = host.isHidden() ? labels.showMark : labels.hideMark;
    if (open) menuItem.focus(QUIET);
    else if (inside) more.focus(QUIET);
    return true;
  }
  more?.addEventListener("click", () => setMenu(menu.hidden));
  // A press next to the menu closes it. The button does that itself.
  panel.addEventListener("pointerdown", (e) => {
    if (!menu.hidden && !e.composedPath().some((el) => el === menu || el === more)) setMenu(false);
  });
  menuItem.addEventListener("click", () => {
    const hidden = !host.isHidden();
    setMenu(false);
    host.hide(hidden);
    if (hidden) news.forget();
    if (!hidden) return;
    host.close();
    toast.textContent = labels.hiddenNote;
    toast.classList.add("open");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("open"), 2600);
  });

  let target: Target | undefined;
  /** The metadata in the list. The request sends this object, also if the person went to another screen. */
  let shown: AgoraMetadata | undefined;
  const store = clientStores.get(client);

  function screenName(): string | undefined {
    const name = options.screen?.();
    if (name) return name;
    for (const el of document.querySelectorAll<HTMLElement>("[data-agora-region]")) {
      if (el.getClientRects().length) return el.dataset.agoraRegion;
    }
    return undefined;
  }

  function metadata(): AgoraMetadata {
    const screen = screenName();
    const own = { ...(screen ? { screen } : {}), ...target };
    return store?.metadata(own, collectViewMetadata()) ?? mergeMetadata(own);
  }

  function renderAbout() {
    const item = panel.querySelector(".item");
    if (item) {
      const screen = screenName();
      item.classList.toggle("set", !!target);
      item.querySelector("span")!.textContent = target?.about ?? (screen ? `${labels.aboutScreen}: ${screen}` : labels.aboutScreen);
      item.querySelector("button")!.hidden = !target;
      $<HTMLElement>(".pick span").textContent = target ? labels.pointChange : labels.point;
    }
    const sent = { ...(options.userId ? { userId: options.userId } : {}), ...(shown = metadata()) };
    $<HTMLElement>("dl").innerHTML = Object.entries(sent)
      .map(([key, value]) => `<dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd>`)
      .join("");
  }

  const point = createPoint({
    root,
    labels,
    labelsOnly: options.point === "labels",
    onPick(picked) {
      target = picked;
      errorEl.textContent = "";
      api.open("new");
    },
    onCancel: () => api.open("new"),
  });
  panel.querySelector(".pick")?.addEventListener("click", () => api.point());
  panel.querySelector(".remove")?.addEventListener("click", () => {
    target = undefined;
    renderAbout();
    $<HTMLButtonElement>(".pick").focus(QUIET);
  });

  /** False in the point step: the person does not see the panel. */
  const isShown = () => panel.classList.contains("open");
  const isSheet = () => innerWidth < 600;
  const css = (name: string, px: number) => panel.style.setProperty(name, `${Math.round(px)}px`);
  /** Where the panel opened. It stays there when its content changes, so nothing moves away from the pointer. */
  let anchor: number | undefined;

  /** The height of the on-screen keyboard. */
  let keyboard = 0;

  /** Puts the panel next to the mark, or the sheet on the on-screen keyboard. */
  function place() {
    const vv = window.visualViewport;
    // A pinch zoom also makes the visual viewport small. It is not a keyboard.
    const visible = vv ? Math.min(innerHeight, vv.height * vv.scale) : innerHeight;
    css("--vh", visible);
    if (isSheet()) {
      const last = keyboard;
      keyboard = innerHeight - visible;
      if (keyboard < 60) keyboard = 0;
      // The scrim fills the layout viewport: iOS can put fixed elements above the keyboard, so measure it.
      const covered = keyboard && scrim.getBoundingClientRect().height - visible - vv!.offsetTop;
      css("--kb", Math.max(0, covered));
      // The keyboard is transparent, so a shadow fills the space below the sheet. iOS keeps the safe area, so the footer drops it.
      css("--below", keyboard);
      // The sheet is less high now, and its footer can cover the field.
      if (keyboard > last) (root.activeElement as HTMLElement | null)?.scrollIntoView?.({ block: "nearest" });
    } else if (host.isEdge) {
      const height = panel.offsetHeight;
      const mark = (innerHeight * host.at) / 100;
      const fit = (top: number) => Math.max(16, Math.min(top, visible - height - 16));
      anchor ??= fit(mark - height / 2);
      css("--top", fit(anchor));
      css("--origin", mark - fit(anchor));
    }
  }
  const replace = () => {
    anchor = undefined;
    place();
  };
  // The closed sheet is lower by the height of the keyboard. The next open starts at the bottom of the screen again.
  panel.addEventListener("transitionend", (e) => {
    if (e.target === panel && !isShown()) css("--below", (keyboard = 0));
  });
  const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(place) : undefined;

  function setOpen(open: boolean) {
    for (const el of [panel, scrim]) el.classList.toggle("open", open);
    const change = open ? "addEventListener" : "removeEventListener";
    window[change]("resize", replace);
    window.visualViewport?.[change]("resize", place);
    window.visualViewport?.[change]("scroll", place);
    if (open) sizes?.observe(panel);
    else sizes?.disconnect();
  }

  // The sheet follows the finger at its top, and closes after 90 px or after a flick.
  let drag: { y: number; at: number } | undefined;
  panel.addEventListener("pointerdown", (e) => {
    const on = e.target as Element;
    if (e.button || !isSheet() || !on.closest(".grab, header") || on.closest("button")) return;
    drag = { y: e.clientY, at: e.timeStamp };
    panel.classList.add("drag");
    panel.setPointerCapture(e.pointerId);
  });
  panel.addEventListener("pointermove", (e) => {
    if (drag) panel.style.transform = `translateY(${Math.max(0, e.clientY - drag.y)}px)`;
  });
  for (const type of ["pointerup", "pointercancel"] as const) {
    panel.addEventListener(type, (e) => {
      if (!drag) return;
      const moved = e.clientY - drag.y;
      const speed = moved / Math.max(1, e.timeStamp - drag.at);
      drag = undefined;
      panel.classList.remove("drag");
      panel.style.transform = "";
      if (type === "pointerup" && (moved >= 90 || (moved > 24 && speed > 0.5))) host.close();
    });
  }
  scrim.addEventListener("click", host.close);

  $<HTMLButtonElement>(".shut").addEventListener("click", host.close);
  $<HTMLButtonElement>(".back").addEventListener("click", showList);
  panel.querySelector(".show")?.addEventListener("click", () => void openThread(sentId));
  panel.addEventListener("click", (e) => {
    const el = (e.target as Element).closest<HTMLElement>("[data-tab], [data-id]");
    if (!el) return;
    if (el.dataset.id) void openThread(Number(el.dataset.id));
    else if (el.dataset.tab === "new") showNew();
    else showList();
  });
  replyForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = threadId;
    const text = replyField.value.trim();
    if (!text || pending.has(id)) return;
    pending.set(id, text);
    replyField.value = "";
    replyError.textContent = "";
    failed.delete(id);
    toDivider = false;
    renderThread();
    try {
      const message = await client.reply(id, text);
      const thread = cache.get(id);
      if (thread && !thread.messages.some((m) => m.id === message.id)) {
        cache.set(id, { ...thread, messages: [...thread.messages, message] });
      }
      pending.delete(id);
    } catch (err) {
      pending.delete(id);
      const error = toAgoraError(err);
      const open = view === "thread" && threadId === id;
      const typed = open ? replyField.value : (drafts.get(id) ?? "");
      const restored = typed ? `${text}\n${typed}` : text;
      drafts.set(id, restored);
      const closed = isClosed(error);
      const reason = closed ? labels.unavailable : errorText(error);
      failed.set(id, reason);
      if (open) {
        replyField.value = restored;
        replyForm.hidden = closed;
        replyError.textContent = reason;
      }
      options.onError?.(error);
    }
    if (!host.destroyed && view === "thread" && threadId === id) renderThread();
  });
  $<HTMLButtonElement>(".another").addEventListener("click", () => {
    done.hidden = true;
    form.hidden = false;
    renderAbout();
    tellState();
    textarea.focus(QUIET);
  });
  panel.querySelector(".addmail")?.addEventListener("click", (e) => {
    (e.target as HTMLElement).hidden = true;
    $<HTMLDivElement>(".mail").hidden = false;
    const mail = $<HTMLInputElement>("input[type=email]");
    mail.focus(QUIET);
    // The footer covers the end of a long form.
    mail.scrollIntoView?.({ block: "nearest" });
  });
  form.addEventListener("input", () => (errorEl.textContent = ""));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(form);
    const message = String(data.get("message") ?? "").trim();
    if (!message) {
      errorEl.textContent = labels.errorEmpty;
      textarea.focus(QUIET);
      return;
    }
    const email = String(data.get("email") ?? "").trim();
    if (email && !/^\S+@\S+$/.test(email)) {
      errorEl.textContent = labels.errorEmail;
      $<HTMLInputElement>("input[type=email]").focus(QUIET);
      return;
    }
    errorEl.textContent = "";
    busy = sendBtn.disabled = textarea.readOnly = true;
    sendBtn.textContent = labels.sending;
    if (view === "new") tellState();
    try {
      const receipt = await client.submit({
        kind: (data.get("kind") as AgoraKind | null) ?? kinds[0]!,
        message,
        email: email || undefined,
        userId: options.userId,
        website: String(data.get("website") ?? "") || undefined,
        metadata: shown ?? metadata(),
      });
      textarea.value = "";
      target = undefined;
      renderAbout();
      form.hidden = true;
      done.hidden = false;
      sentId = receipt.id;
      void host.loadReceipts();
      if (host.isOpen && view === "new") $<HTMLButtonElement>(".another").focus(QUIET);
      options.onSubmitted?.(receipt);
    } catch (err) {
      const error = toAgoraError(err);
      if (isClosed(error)) {
        form.hidden = true;
        unavailable.hidden = false;
        if (host.isOpen) $<HTMLButtonElement>(".shut").focus(QUIET);
      } else {
        errorEl.textContent = errorText(error);
      }
      options.onError?.(error);
    } finally {
      busy = sendBtn.disabled = textarea.readOnly = false;
      sendBtn.textContent = labels.send;
      if (view === "new") tellState();
    }
  });

  panel.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
    const owner = (e.target as Element).closest("form");
    if (!owner) return;
    e.preventDefault();
    owner.dispatchEvent(new Event("submit", { cancelable: true }));
  });

  const api: Panel = {
    open(where) {
      point.stop();
      const next = where ?? (view === "new" ? "new" : view === "list" ? "messages" : { threadId });
      const field = !replies || next === "new";
      if (field) show("new");
      if (!host.isOpen || !panel.classList.contains("open")) anchor = undefined;
      setOpen(true);
      if (field) showNew();
      else if (next === "messages") showList();
      else void openThread((next as { threadId: number }).threadId);
      place();
    },
    point(dragging) {
      setMenu(false);
      setOpen(false);
      host.setState("point");
      point.start(dragging);
    },
    menu: setMenu,
    close() {
      setMenu(false);
      point.stop();
      setOpen(false);
      if (!done.hidden) {
        done.hidden = true;
        form.hidden = false;
      }
    },
    renderTabs,
    async refresh() {
      if (view === "list") renderList();
      if (view === "thread" && isShown()) await showReplies();
    },
    announce: news.announce,
    destroy() {
      clearTimeout(toastTimer);
      point.stop();
      setOpen(false);
    },
  };
  return api;
}

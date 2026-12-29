import { ArrowUp, Check, ChevronLeft, X } from "lucide-react";
import { Fragment, useLayoutEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { MarkGlyph } from "../../components/MarkGlyph";
import { cn } from "../../lib/cn";
import { APPS, KINDS, USER_STATUS, type SampleApp } from "./data";
import { deviceLine, readFacts } from "./device";
import { ReplyBadge } from "./EntryPoint";
import type { Send } from "./model";
import { hasNewReply, threadOf, unseen, type Demo, type Thread } from "./state";

interface Props {
  demo: Demo;
  send: Send;
}

/** The feedback sheet of the web widget, as it shows on a phone. The sizes come from `sdk/js/src/widget.ts`. */
export function Widget({ demo, send }: Props) {
  const { view } = demo.widget[demo.app];
  const threads = demo.threads.filter((t) => t.app === demo.app).sort((a, b) => b.order - a.order);
  const unread = unseen(demo, demo.app);
  return (
    <div
      role="group"
      aria-label="Send feedback"
      className={cn(
        "absolute inset-x-0 bottom-0 z-5 flex max-h-[86%] flex-col rounded-t-2xl border-t border-line-strong bg-surface text-sm shadow-lg",
        demo.motion.sheet ? "lp-sheet" : demo.motion.back && "lp-set",
      )}
    >
      <div className="flex min-h-11 shrink-0 items-center gap-0.5 border-b border-line pr-2 pl-3 max-md:min-h-13 max-md:pr-1">
        <SheetTab pressed={view === "new" || view === "sent"} onClick={() => send({ type: "widgetTab", view: "new", facts: readFacts() })}>
          New
        </SheetTab>
        {threads.length > 0 && (
          <SheetTab pressed={view === "list" || view === "thread"} onClick={() => send({ type: "widgetTab", view: "list" })}>
            Messages
            {unread > 0 && (
              <>
                <ReplyBadge>{unread}</ReplyBadge>
                <span className="sr-only">, {unread} new</span>
              </>
            )}
          </SheetTab>
        )}
        <IconButton label="Close" className="ml-auto" onClick={() => send({ type: "closeWidget" })}>
          <X className="size-3.5" aria-hidden />
        </IconButton>
      </div>
      <div key={view} className={cn("flex min-h-0 flex-col", demo.motion.view && "lp-set")}>
        {view === "new" && <NewMessage demo={demo} send={send} />}
        {view === "sent" && <Sent demo={demo} send={send} />}
        {view === "list" && <Messages app={APPS[demo.app]} threads={threads} send={send} />}
        {view === "thread" && <WidgetThread demo={demo} send={send} />}
      </div>
    </div>
  );
}

function SheetTab({ pressed, children, onClick }: { pressed: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "flex h-7 items-center gap-1.5 rounded-lg px-[9px] font-semibold max-md:h-11 max-md:px-3",
        pressed ? "bg-surface-2 text-fg" : "text-fg-muted hover:text-fg",
      )}
    >
      {children}
    </button>
  );
}

function IconButton({ label, className, ...rest }: ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn("grid size-7 shrink-0 place-items-center rounded-lg text-fg-muted hover:bg-hover hover:text-fg max-md:size-11", className)}
      {...rest}
    />
  );
}

function SheetButton({ demo, ghost = false, className, ...rest }: ComponentProps<"button"> & { demo: Demo; ghost?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "press h-8 shrink-0 px-3.5 text-sm font-semibold disabled:opacity-50 max-md:h-11",
        ghost ? "border border-line-strong text-fg hover:bg-surface-2" : "bg-(--app) text-white",
        APPS[demo.app].radius,
        className,
      )}
      {...rest}
    />
  );
}

/** The metadata that the widget sends. See `docs/DOT.md`. */
function sentWith({ app, widget, facts }: Demo) {
  const { about } = widget[app];
  const { screen, url } = APPS[app];
  const { viewport, os, browser, locale, timezone } = facts ?? {};
  const list = { about: about?.about, aboutIn: about?.in, screen, viewport, display: "browser", platform: "web", os, browser, locale, timezone, url };
  return Object.entries(list).filter(([, value]) => value);
}

function NewMessage({ demo, send }: Props) {
  const { kind, text, about, details } = demo.widget[demo.app];
  return (
    <>
      <div className="min-h-0 overflow-y-auto overscroll-contain p-3">
        <div role="radiogroup" aria-label="What is it about?" className="grid grid-cols-4 gap-1 rounded-[9px] bg-surface-2 p-[3px]">
          {KINDS.map(({ value, label }) => (
            <label key={value} className="relative">
              <input
                type="radio"
                name="demo-kind"
                value={value}
                checked={kind === value}
                onChange={() => send({ type: "kind", kind: value })}
                className="peer absolute inset-0 size-full opacity-0"
              />
              <span className="flex h-7 items-center justify-center rounded-lg text-xs font-[550] text-fg-muted peer-checked:bg-surface peer-checked:text-fg peer-checked:shadow-sm peer-focus-visible:outline-2 peer-focus-visible:outline-ring max-md:h-11">
                {label}
              </span>
            </label>
          ))}
        </div>
        <textarea
          data-focus="w-text"
          aria-label="Message"
          maxLength={280}
          placeholder="What happened, or what would help?"
          value={text}
          onChange={(e) => send({ type: "text", text: e.target.value })}
          className="mt-2.5 block h-[76px] w-full resize-none rounded-xl border border-control bg-surface px-[11px] py-[9px] text-base leading-5 placeholder:text-fg-subtle focus-visible:rounded-xl focus-visible:-outline-offset-1 max-md:h-14 max-md:text-[16px]"
        />
        <div className="mt-2.5 flex items-center justify-between gap-2 text-[12.5px]">
          <span className="flex h-8 min-w-0 items-center gap-[7px] rounded-full bg-surface-2 pl-2.5 font-[550] max-md:h-11">
            <span aria-hidden className={cn("size-2 shrink-0 rounded-full", about ? "bg-fg" : "border-[1.5px] border-fg-subtle")} />
            <span className={cn("truncate", !about && "pr-3")}>{about ? about.about : "This screen"}</span>
            {about && (
              <button
                type="button"
                aria-label="Remove the item"
                onClick={() => send({ type: "unpick" })}
                className="mr-1 -ml-0.5 grid size-6 shrink-0 place-items-center rounded-full text-fg-muted hover:bg-hover focus-visible:rounded-full max-md:mr-0 max-md:size-11"
              >
                <X className="size-3" strokeWidth={2.5} aria-hidden />
              </button>
            )}
          </span>
          <button
            type="button"
            data-focus="w-point"
            onClick={() => send({ type: "point" })}
            className="press flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-line-strong pr-3 pl-2.5 font-semibold hover:bg-surface-2 focus-visible:rounded-full max-md:h-11"
          >
            <MarkGlyph className="size-[15px]" />
            {about ? "Change" : "Point at it"}
          </button>
        </div>
        <details open={details} onToggle={(e) => send({ type: "details", open: e.currentTarget.open })} className="mt-1.5 text-xs text-fg-muted">
          <summary className="w-fit content-center leading-6 max-md:h-11">What is sent with it</summary>
          <dl className="mt-1 mb-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 font-mono text-[11.5px] leading-[18px]">
            {sentWith(demo).map(([key, value]) => (
              <Fragment key={key}>
                <dt className="text-fg-subtle">{key}</dt>
                <dd className="truncate text-fg">{value}</dd>
              </Fragment>
            ))}
          </dl>
          Nothing that you typed in the app is sent.
        </details>
      </div>
      <div className="flex shrink-0 justify-end border-t border-line px-3 py-2.5">
        <SheetButton demo={demo} data-focus="w-send" disabled={!text.trim()} onClick={() => send({ type: "sendFeedback", meta: deviceLine(navigator) })}>
          Send
        </SheetButton>
      </div>
    </>
  );
}

function Sent({ demo, send }: Props) {
  const { sentId } = demo.widget[demo.app];
  const enters = demo.motion.sent;
  return (
    <div role="status" className={cn("flex flex-col items-center px-5 pt-6.5 pb-4.5 text-center", enters && "lp-fade")}>
      <span className={cn("grid size-10 place-items-center rounded-full bg-fg text-surface", enters && "lp-check")}>
        <Check className="size-5" strokeWidth={2.5} aria-hidden />
      </span>
      <p className="mt-3 text-[15px] font-semibold">Sent. Thank you.</p>
      <p className="mt-1 max-w-[260px] text-balance text-fg-muted">The dot at this edge turns orange when we reply.</p>
      <div className="mt-4 flex gap-2">
        <SheetButton demo={demo} ghost onClick={() => send({ type: "another", facts: readFacts() })}>
          Send another
        </SheetButton>
        <SheetButton demo={demo} data-focus="w-view" onClick={() => sentId !== null && send({ type: "openWidgetThread", id: sentId })}>
          View message
        </SheetButton>
      </div>
    </div>
  );
}

const shown = (t: Thread) => t.items.filter((i) => i.type !== "note");

function Messages({ app, threads, send }: { app: SampleApp; threads: Thread[]; send: Send }) {
  return (
    <ul className="min-h-[120px] overflow-y-auto p-1">
      {threads.map((t, i) => {
        const last = shown(t).at(-1);
        return (
          <li key={t.id}>
            <button
              type="button"
              data-focus={i === 0 ? "w-first" : undefined}
              onClick={() => send({ type: "openWidgetThread", id: t.id })}
              className="grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-2 gap-y-0.5 rounded-lg p-2 text-left hover:bg-hover focus-visible:-outline-offset-2"
            >
              <b className="truncate font-semibold">{t.title}</b>
              {hasNewReply(t) ? <span role="img" aria-label="New reply" className="size-2 rounded-full bg-[#C2410C]" /> : <span />}
              <StatusChip t={t} />
              <span className="col-span-3 truncate text-xs text-fg-subtle">
                {last?.type === "admin" ? app.team : "You"}: {last?.body ?? t.body}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function StatusChip({ t }: { t: Thread }) {
  return <span className="shrink-0 rounded-full border border-line-strong px-[7px] text-[11.5px] leading-[18px] font-semibold text-fg-muted">{USER_STATUS[t.status]}</span>;
}

function WidgetThread({ demo, send }: Props) {
  const { thread, drafts } = demo.widget[demo.app];
  const list = useRef<HTMLDivElement>(null);
  const t = thread === null ? null : threadOf(demo, thread);
  const count = t?.items.length;
  // The last message is in view.
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [thread, count]);
  if (!t) return null;

  const items = shown(t);
  const draft = drafts[t.id] ?? "";
  const replies = items.filter((i) => i.type === "admin");
  const firstNew = replies.at(t.seenBefore);
  return (
    <>
      <div className="flex shrink-0 items-center gap-2 py-2 pr-3 pl-2">
        <IconButton label="Back" data-focus="w-back" onClick={() => send({ type: "widgetTab", view: "list" })}>
          <ChevronLeft className="size-4" aria-hidden />
        </IconButton>
        <b className="min-w-0 flex-1 truncate font-semibold">{t.title}</b>
        <StatusChip t={t} />
      </div>
      <div ref={list} aria-live="polite" className="flex max-h-[210px] min-h-24 flex-col gap-2 overflow-y-auto p-3">
        <Bubble own>{t.body}</Bubble>
        {items.map((item, i) => (
          <Fragment key={i}>
            {item === firstNew && <div className="text-center text-[11px] text-fg-subtle">New</div>}
            <Bubble own={item.type === "user"} team={APPS[demo.app].team} enters={demo.motion.last === t.id && i === items.length - 1}>
              {item.body}
            </Bubble>
          </Fragment>
        ))}
      </div>
      <div className="flex shrink-0 items-end gap-2 border-t border-line p-2">
        <textarea
          data-focus="w-reply"
          aria-label="Reply"
          placeholder="Reply…"
          maxLength={280}
          value={draft}
          onChange={(e) => send({ type: "userDraft", text: e.target.value })}
          className="h-9 min-w-0 flex-1 resize-none rounded-xl border border-control bg-surface px-2.5 py-[7px] text-[13.5px] leading-5 placeholder:text-fg-subtle focus-visible:rounded-xl focus-visible:-outline-offset-1 max-md:h-11 max-md:py-[11px] max-md:text-[16px]"
        />
        <button
          type="button"
          aria-label="Send reply"
          disabled={!draft.trim()}
          onClick={() => send({ type: "userReply" })}
          className="press grid size-9 shrink-0 place-items-center rounded-full bg-(--app) text-white focus-visible:rounded-full disabled:opacity-50 max-md:size-11"
        >
          <ArrowUp className="size-4" aria-hidden />
        </button>
      </div>
    </>
  );
}

function Bubble({ own, team, enters, children }: { own: boolean; team?: string; enters?: boolean; children: string }) {
  return (
    <div
      className={cn(
        "max-w-[86%] shrink-0 rounded-[12px] px-[11px] py-2 text-[13.5px] leading-[1.45] whitespace-pre-wrap [overflow-wrap:anywhere]",
        own ? "self-end bg-(--app) text-white" : "self-start bg-surface-2",
        enters && "lp-fade",
      )}
    >
      {!own && <span className="block text-[11px] font-semibold opacity-75">{team}</span>}
      {children}
    </div>
  );
}

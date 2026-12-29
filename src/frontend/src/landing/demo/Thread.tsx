import { Check, ChevronLeft, Lock } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { KIND_META, KindIcon, ProjectDot, STATUS_META, StatusIcon } from "../../components/domain";
import { About } from "../../components/thread/About";
import { cn } from "../../lib/cn";
import { APPS, STATUSES } from "./data";
import type { Send } from "./model";
import { SmallButton } from "./SmallButton";
import { needs, threadOf, turnAt, type Demo, type Item, type Mode, type Thread } from "./state";

interface Props {
  demo: Demo;
  send: Send;
  /** Reads the screen in an event handler. */
  screen: () => { desktop: boolean; narrow: boolean };
}

/** The thread column of the admin inbox. The sizes come from `components/thread`. */
export function ThreadColumn({ demo, send, screen }: Props) {
  const t = demo.open === null ? null : threadOf(demo, demo.open);
  return (
    <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col", !t && "max-lg:hidden")}>
      {t ? <OpenThread key={t.id} t={t} demo={demo} send={send} screen={screen} /> : <Summary demo={demo} send={send} />}
    </div>
  );
}

/** The message after "Send and close". It covers no control of the next thread. */
export function Toast({ demo, send }: { demo: Demo; send: Send }) {
  if (!demo.toast) return null;
  return (
    <div
      role="status"
      className={cn(
        "absolute inset-x-3 bottom-3 z-9 flex items-center rounded-xl bg-fg px-3 py-2.5 text-sm font-medium text-surface shadow-lg lg:left-[284px]",
        demo.open !== null && "lg:bottom-[162px]",
        demo.motion.toast && "lp-toast",
      )}
    >
      Sent and closed
      <button
        type="button"
        onClick={() => send({ type: "undo" })}
        className="relative ml-auto font-semibold underline underline-offset-[3px] after:absolute after:-inset-x-3 after:-inset-y-3 focus-visible:outline-surface"
      >
        Undo
      </button>
    </div>
  );
}

function Summary({ demo, send }: { demo: Demo; send: Send }) {
  const waits = needs(demo);
  const oldest = waits.at(-1);
  return (
    <div className="p-6">
      <h3 className="text-[28px] leading-[34px] font-[650] tracking-[-0.03em] tabular-nums">
        {waits.length ? (
          <>
            <span className="text-signal-text">{waits.length}</span> {waits.length === 1 ? "needs" : "need"} you
          </>
        ) : (
          "Nothing needs you."
        )}
      </h3>
      {oldest && (
        <p className="mt-2 text-base text-fg-muted [overflow-wrap:anywhere]">
          {APPS[oldest.app].fullName} waits the longest: “{oldest.title}”, {oldest.at === "now" ? "1 min" : oldest.at.replace(/\d+/, "$& ")}.{" "}
          <button
            type="button"
            onClick={() => send({ type: "openThread", id: oldest.id, compose: true })}
            className="font-semibold text-fg underline decoration-line-strong underline-offset-[3px] hover:decoration-fg"
          >
            Open it
          </button>
        </p>
      )}
    </div>
  );
}

function OpenThread({ t, demo, send, screen }: Props & { t: Thread }) {
  const scroll = useRef<HTMLDivElement>(null);
  const count = t.items.length;
  // The area opens at "Your turn", or at its end. It never scrolls the page.
  useLayoutEffect(() => {
    const area = scroll.current;
    if (!area) return;
    const turn = area.querySelector<HTMLElement>("[data-turn]");
    area.scrollTop = turn ? turn.offsetTop - area.offsetTop - 12 : area.scrollHeight;
  }, [count]);

  const app = APPS[t.app];
  return (
    <>
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line pr-2 pl-4 text-sm whitespace-nowrap text-fg-muted max-lg:pl-1 max-md:h-13">
        <button
          type="button"
          data-focus="back"
          aria-label="Back to list"
          onClick={() => send({ type: "closeThread" })}
          className="grid size-7 place-items-center rounded-lg hover:bg-hover hover:text-fg max-md:size-11 lg:hidden"
        >
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <ProjectDot color={app.dot} />
        {app.name}
        <span className="font-mono text-xs text-fg-subtle">#{t.id}</span>
        <SmallButton data-focus="handled" text="text-xs" className="ml-auto" onClick={() => send(t.unread ? { type: "handled", desktop: screen().desktop } : { type: "needsYou" })}>
          {t.unread ? "Mark handled" : "Mark as needs you"}
        </SmallButton>
      </div>
      <div ref={scroll} className={cn("flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-3.5 *:shrink-0", demo.motion.thread && "lp-set")}>
        <h3 className="line-clamp-2 text-[16px] leading-[22px] font-[650] tracking-[-0.01em] [overflow-wrap:anywhere]">{t.title}</h3>
        <div className="relative flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-fg-subtle">
          <button
            type="button"
            data-focus="status"
            aria-haspopup="menu"
            aria-expanded={demo.menu}
            aria-label={`Change status: ${STATUS_META[t.status].label}`}
            onClick={() => send({ type: "menu" })}
            className="press inline-flex h-6.5 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2 text-sm font-medium text-fg hover:bg-surface-2 max-md:h-11 max-md:px-3"
          >
            <StatusIcon status={t.status} className="text-fg" />
            {STATUS_META[t.status].label}
          </button>
          <span className="inline-flex items-center gap-1 text-sm text-fg-muted">
            <KindIcon kind={t.kind} />
            {KIND_META[t.kind].label}
          </span>
          <span>{t.meta}</span>
          {demo.menu && <StatusMenu t={t} enters={demo.motion.menu} send={send} />}
        </div>
        {t.about && <About metadata={[["about", t.about.about], ["aboutIn", t.about.in], ["screen", t.screen]]} />}
        <Timeline t={t} enters={demo.motion.last === t.id} />
      </div>
      <Composer t={t} demo={demo} send={send} screen={screen} />
    </>
  );
}

function StatusMenu({ t, enters, send }: { t: Thread; enters?: boolean; send: Send }) {
  const menu = useRef<HTMLDivElement>(null);
  // A press outside closes the menu. The parent holds the status button, and that button closes the menu itself.
  useEffect(() => {
    const onPress = (e: PointerEvent) => {
      const outside = e.target instanceof Node && !menu.current?.parentElement?.contains(e.target);
      if (outside) send({ type: "menu" });
    };
    document.addEventListener("pointerdown", onPress);
    return () => document.removeEventListener("pointerdown", onPress);
  }, [send]);

  return (
    <div
      ref={menu}
      role="menu"
      aria-label="Status"
      className={cn("absolute top-[30px] left-0 z-8 w-[188px] rounded-xl border border-line-strong bg-surface p-1 shadow-lg max-md:top-12", enters && "lp-menu")}
    >
      {STATUSES.map((status) => (
        <button
          key={status}
          type="button"
          role="menuitemradio"
          aria-checked={t.status === status}
          data-focus={`m-${status}`}
          onClick={() => send({ type: "setStatus", status })}
          className="flex h-[30px] w-full items-center gap-2 rounded-lg px-2 text-left text-sm text-fg hover:bg-hover focus-visible:bg-hover focus-visible:outline-none max-md:h-11"
        >
          <StatusIcon status={status} />
          {STATUS_META[status].label}
          {t.status === status && <Check className="ml-auto size-3.5" aria-hidden />}
          <kbd aria-hidden className={cn("kbd", t.status !== status && "ml-auto")}>
            {STATUS_META[status].key}
          </kbd>
        </button>
      ))}
    </div>
  );
}

function Timeline({ t, enters }: { t: Thread; enters: boolean }) {
  const turn = turnAt(t);
  const name = APPS[t.app].fullName;
  return (
    <ol aria-label="Conversation" className="flex flex-col gap-3">
      {turn === -1 && <YourTurn />}
      <Message item={{ type: "user", body: t.body, at: t.sentAt }} name={name} />
      {t.items.map((item, i) => (
        <li key={i} className="contents">
          <ol className="contents">
            {turn === i && <YourTurn />}
            <Message item={item} name={name} enters={enters && i === t.items.length - 1} />
          </ol>
        </li>
      ))}
    </ol>
  );
}

function YourTurn() {
  return (
    <li data-turn className="flex items-center gap-2 text-xs font-semibold text-signal-text">
      Your turn
      <span aria-hidden className="h-px flex-1 bg-signal-text/35" />
    </li>
  );
}

function Message({ item, name, enters }: { item: Item; name: string; enters?: boolean }) {
  const { type, body, at } = item;
  if (type === "note")
    return (
      <li className={cn("flex flex-col gap-1", enters && "lp-fade")}>
        <div className="flex h-5 items-center gap-1.5 text-xs text-note-fg">
          <Lock className="size-3.5" aria-hidden />
          <span className="font-semibold">Private note</span>· {at}
        </div>
        <MessageBubble className="border border-note-line bg-note text-sm text-note-fg">{body}</MessageBubble>
      </li>
    );
  const own = type === "admin";
  return (
    <li className={cn("flex max-w-[88%] flex-col gap-1", own ? "items-end self-end" : "items-start self-start", enters && "lp-fade")}>
      <div className="text-xs text-fg-subtle">
        <span className="font-semibold text-fg">{own ? "You" : name}</span> · {at}
      </div>
      <MessageBubble className={cn("text-base leading-[21px]", own ? "border border-line-strong bg-surface" : "bg-surface-2")}>{body}</MessageBubble>
    </li>
  );
}

function MessageBubble({ className, children }: { className: string; children: ReactNode }) {
  return <div className={cn("max-w-full rounded-xl px-3 py-2.5 whitespace-pre-wrap [overflow-wrap:anywhere]", className)}>{children}</div>;
}

const MODES: Array<{ value: Mode; label: string }> = [
  { value: "reply", label: "Reply" },
  { value: "note", label: "Note" },
];

function Composer({ t, demo, send, screen }: Props & { t: Thread }) {
  const app = APPS[t.app];
  const isNote = demo.mode === "note";
  const text = isNote ? (demo.notes[t.id] ?? "") : t.draft;
  const empty = !text.trim();
  return (
    <div
      className={cn(
        "mx-3 mb-3 shrink-0 rounded-xl border shadow-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring",
        isNote ? "border-note-line bg-note" : "border-control bg-surface",
      )}
    >
      <div role="tablist" aria-label="Message type" className="flex gap-0.5 px-1.5 pt-1.5">
        {MODES.map(({ value, label }) => {
          const selected = demo.mode === value;
          return (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              data-focus={`mode-${value}`}
              // The arrow keys press the tab too (`detail` is 0). Then the focus stays on the tab.
              onClick={(e) => send({ type: "compose", mode: value, focusTab: e.detail === 0 })}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-sm font-medium max-md:h-11 max-md:px-3",
                isNote ? "text-note-fg" : selected ? "text-fg" : "text-fg-muted hover:text-fg",
                selected && (isNote ? "bg-active" : "bg-surface-2"),
              )}
            >
              {value === "note" && <Lock className="size-3.5" aria-hidden />}
              {label}
            </button>
          );
        })}
      </div>
      <textarea
        data-focus="composer"
        aria-label={isNote ? "Private note" : "Reply"}
        placeholder={isNote ? "Note for you. The user does not see it." : `Reply to ${app.user}…`}
        maxLength={280}
        rows={2}
        value={text}
        onChange={(e) => send({ type: "draft", text: e.target.value })}
        className={cn(
          "block h-[58px] w-full resize-none bg-transparent px-3.5 py-2 text-base leading-[21px] focus-visible:outline-none max-md:h-20 max-md:text-[16px]",
          isNote ? "text-note-fg placeholder:text-note-fg/80" : "placeholder:text-fg-subtle",
        )}
      />
      <div className={cn("flex flex-wrap items-center gap-2 border-t p-2", isNote ? "border-note-line" : "border-line")}>
        <span className={cn("min-w-0 flex-[1_1_140px] pl-1 text-xs", isNote ? "text-note-fg" : "text-fg-subtle")}>
          {isNote ? "Only you see this." : `${app.user} sees this in ${app.name}.`}
        </span>
        <div className="ml-auto flex gap-1.5">
          {isNote ? (
            <SmallButton primary disabled={empty} onClick={() => send({ type: "addNote" })}>
              Add note
            </SmallButton>
          ) : (
            <>
              <SmallButton disabled={empty} onClick={() => send({ type: "replyAndClose", ...screen() })}>
                Send and close
              </SmallButton>
              <SmallButton primary disabled={empty} onClick={() => send({ type: "reply", ...screen() })}>
                Send
              </SmallButton>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

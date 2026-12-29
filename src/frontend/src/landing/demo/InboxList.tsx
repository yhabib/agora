import type { ReactNode } from "react";
import { KindIcon, ProjectDot, STATUS_META, StatusIcon } from "../../components/domain";
import { cn } from "../../lib/cn";
import { APPS } from "./data";
import type { Send } from "./model";
import { closed, needs, rows, waiting, type Demo, type ListTab, type Motion, type Thread } from "./state";

const TABS: Array<{ value: ListTab; label: string }> = [
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
];

/** The list column of the admin inbox. The sizes come from `components/inbox/Row.tsx`. */
export function InboxList({ demo, send }: { demo: Demo; send: Send }) {
  const cursor = demo.cursor ?? demo.open;
  const row = (t: Thread) => (
    <Row
      key={t.id}
      t={t}
      open={demo.open === t.id}
      cursor={cursor === t.id}
      motion={demo.motion}
      onOpen={() => send({ type: "openThread", id: t.id })}
    />
  );
  const [needsYou, waits, done] = [needs(demo), waiting(demo), closed(demo)];

  return (
    <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col lg:w-[272px] lg:flex-none lg:border-r lg:border-line", demo.open !== null && "max-lg:hidden")}>
      <div className="flex h-11 shrink-0 items-center border-b border-line pr-3 pl-4 text-[15px] font-semibold max-md:h-13 max-md:pr-2">
        Inbox
        <div role="tablist" aria-label="Status filter" className="ml-auto flex rounded-lg bg-surface-2 p-0.5">
          {TABS.map(({ value, label }) => {
            const selected = demo.tab === value;
            return (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => send({ type: "tab", tab: value })}
                className={cn(
                  "relative h-6 rounded-[5px] px-2 text-xs font-medium max-md:h-9 max-md:px-3 max-md:after:absolute max-md:after:-inset-y-1 max-md:after:inset-x-0",
                  selected ? "bg-surface text-fg shadow-sm" : "text-fg-muted hover:text-fg",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>
      <div
        data-focus="list"
        role="listbox"
        tabIndex={0}
        aria-label="Feedback"
        aria-activedescendant={rows(demo).some((t) => t.id === cursor) ? `demo-row-${cursor}` : undefined}
        className="group/list min-h-0 flex-1 overflow-y-auto focus-visible:rounded-none focus-visible:-outline-offset-2"
      >
        {demo.tab === "open" ? (
          <>
            <Group label="Needs you" count={needsYou.length} lit={needsYou.length > 0} enters={demo.motion.enters !== undefined}>
              {needsYou.length ? needsYou.map(row) : <Empty>Nothing needs you.</Empty>}
            </Group>
            <Group label="Waiting" count={waits.length} hint="no action needed">
              {waits.map(row)}
            </Group>
          </>
        ) : (
          <ul role="presentation">{done.length ? done.map(row) : <Empty>No closed thread.</Empty>}</ul>
        )}
      </div>
      <KeyStrip />
    </div>
  );
}

function Empty({ children }: { children: string }) {
  return (
    <li role="presentation" className="flex h-14 items-center px-4 text-sm text-fg-muted">
      {children}
    </li>
  );
}

function Group({ label, count, hint, lit = false, enters, children }: { label: string; count: number; hint?: string; lit?: boolean; enters?: boolean; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className={cn(hint && "border-t border-line")}>
      <div aria-hidden className={cn("flex h-8 items-center gap-2 pr-3 pl-4 text-xs font-semibold", lit ? "text-signal-text" : "text-fg-muted")}>
        {label}
        <span key={count} className={cn("tabular-nums", enters && "lp-fade")}>
          {count}
        </span>
        {hint && <span className="ml-auto font-normal text-fg-subtle">{hint}</span>}
      </div>
      <ul role="presentation">{children}</ul>
    </div>
  );
}

function Row({ t, open, cursor, motion, onOpen }: { t: Thread; open: boolean; cursor: boolean; motion: Motion; onOpen: () => void }) {
  const app = APPS[t.app];
  const enters = motion.enters === t.id;
  const preview = t.items.filter((i) => i.type === "user").at(-1)?.body ?? t.body;
  return (
    <li
      id={`demo-row-${t.id}`}
      role="option"
      aria-selected={open}
      onClick={onOpen}
      className={cn(
        "relative grid h-14 cursor-default grid-cols-[18px_minmax(0,1fr)_auto] content-center items-center gap-x-2 border-t border-line pr-3 pl-3.5 select-none first:border-t-0",
        open ? "bg-surface-2" : "hover:bg-hover",
        !open && cursor && "group-focus/list:bg-hover",
        enters ? "lp-row" : motion.moved === t.id && "lp-fade",
      )}
    >
      {open && <span aria-hidden className="absolute inset-y-0 left-0 w-0.5 bg-fg" />}
      {t.unread && (
        <span role="img" aria-label="Needs you" className={cn("absolute top-[15px] left-1 size-1.5 rounded-full bg-signal-dot", enters && "lp-dot")} />
      )}
      <span className="grid size-[18px] place-items-center text-fg-subtle">
        <KindIcon kind={t.kind} />
      </span>
      <span className={cn("truncate text-sm leading-[18px]", t.unread ? "font-semibold text-fg" : "font-[450] text-fg-muted")}>{t.title}</span>
      <span className={cn("text-xs tabular-nums", t.unread ? "text-fg-muted" : "text-fg-subtle")}>{t.at}</span>
      <span className="col-span-2 col-start-2 mt-0.5 flex min-w-0 items-center gap-1.5 text-xs leading-[18px] whitespace-nowrap text-fg-subtle">
        <span className="inline-flex shrink-0 items-center gap-1 text-fg-muted">
          <ProjectDot color={app.dot} size="size-1.5" />
          {app.short}
        </span>
        <span className="min-w-0 flex-1 truncate">
          {app.fullName} · {preview}
        </span>
        <StatusIcon status={t.status} />
        <span className="sr-only">{STATUS_META[t.status].label}</span>
      </span>
    </li>
  );
}

const KEYS: Array<{ keys: ReactNode; text: string }> = [
  { keys: <><Key>J</Key><Key>K</Key></>, text: "move" },
  { keys: <Key>R</Key>, text: "reply" },
  { keys: <Key>N</Key>, text: "note" },
  { keys: <Key>E</Key>, text: "handled" },
  { keys: <><Key>1</Key>to<Key>5</Key></>, text: "status" },
];

function Key({ children }: { children: string }) {
  return <kbd className="kbd">{children}</kbd>;
}

function KeyStrip() {
  return (
    <div aria-hidden className="hidden shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line py-2 pr-3 pl-4 text-xs text-fg-muted lg:pointer-fine:flex">
      {KEYS.map(({ keys, text }) => (
        <span key={text} className="inline-flex items-center gap-1">
          {keys}
          {text}
        </span>
      ))}
    </div>
  );
}

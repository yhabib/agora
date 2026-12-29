import { useRef, type MouseEvent, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { findList, readScreen } from "./demo";
import { Assistant } from "./demo/Assistant";
import { InboxList } from "./demo/InboxList";
import { onInboxKey, onTabArrow } from "./demo/keys";
import { needs, type Demo, type Send, type Side } from "./demo/model";
import { ThreadColumn, Toast } from "./demo/Thread";

const SIDES: Array<{ value: Side; label: string }> = [
  { value: "inbox", label: "You, in Agora" },
  { value: "ai", label: "Your assistant" },
];
const CONTROLS = "button, textarea, input, a, [role=option], [role=listbox], [role=menu]";

/** The side of the owner: the inbox, or the assistant. */
export function InboxPane({ demo, send }: { demo: Demo; send: Send }) {
  const inbox = useRef<HTMLDivElement>(null);
  const count = needs(demo).length;
  const toList = () => inbox.current && findList(inbox.current)?.focus({ preventScroll: true });
  // The keys work after a click on an empty part of the inbox.
  const onClick = (e: MouseEvent) => {
    if (!(e.target as Element).closest(CONTROLS)) toList();
  };

  return (
    <div className="flex h-full min-w-0 flex-col">
      <div
        role="tablist"
        aria-label="The side of the owner"
        onKeyDown={onTabArrow}
        className="flex h-9 shrink-0 items-center gap-0.5 border-b border-line px-2 text-xs font-medium text-fg-muted max-md:hidden"
      >
        {SIDES.map(({ value, label }) => {
          const selected = demo.side === value;
          return (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`demo-side-${value}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => send({ type: "side", side: value })}
              className={cn("flex h-6.5 items-center gap-1.5 rounded-lg px-2 whitespace-nowrap", selected ? "bg-surface-2 text-fg" : "hover:text-fg")}
            >
              {label}
              {value === "inbox" && count > 0 && <NeedsCount count={count} />}
            </button>
          );
        })}
      </div>
      <div className={cn("relative min-h-0 flex-1", demo.motion.set && "lp-set")}>
        <SidePanel side="inbox" label="Your inbox in Agora" demo={demo}>
          <div
            ref={inbox}
            className="flex min-h-0 flex-1"
            onClick={onClick}
            onKeyDown={(e) => onInboxKey(e, demo, send, readScreen(), toList)}
          >
            <InboxList demo={demo} send={send} />
            <ThreadColumn demo={demo} send={send} screen={readScreen} />
            <Toast demo={demo} send={send} />
          </div>
        </SidePanel>
        <SidePanel side="ai" label="Your assistant" demo={demo}>
          <Assistant demo={demo} send={send} screen={readScreen} />
        </SidePanel>
      </div>
    </div>
  );
}

/** A hidden side stays in the layout, so it keeps its scroll position. */
function SidePanel({ side, label, demo, children }: { side: Side; label: string; demo: Demo; children: ReactNode }) {
  const shown = demo.side === side;
  return (
    <div role="tabpanel" id={`demo-side-${side}`} aria-label={label} inert={!shown} className={cn("absolute inset-0 flex flex-col", !shown && "invisible")}>
      {children}
    </div>
  );
}

/** The count of the threads that need the owner. */
export function NeedsCount({ count }: { count: number }) {
  return (
    <>
      <span aria-hidden className="font-semibold text-signal-text tabular-nums">
        {count}
      </span>
      <span className="sr-only">, {count} need you</span>
    </>
  );
}

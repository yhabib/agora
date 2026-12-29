import { useEffect, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { AppPane } from "./AppPane";
import { useDemo, useNarrow } from "./demo";
import { ReplyDot } from "./demo/EntryPoint";
import { guide } from "./demo/guide";
import { onTabArrow } from "./demo/keys";
import { needs, unseenAll, type Demo, type Pane, type Send } from "./demo/model";
import { InboxPane, NeedsCount } from "./InboxPane";
import { Steps } from "./Steps";

/** The demo: the stage and the step list. It is a lazy chunk (`Hero.tsx`). */
export default function Stage() {
  const [demo, send, stage] = useDemo();
  const narrow = useNarrow();

  // The server markup shows before the controls work. A test script waits for this attribute.
  useEffect(() => stage.current?.setAttribute("data-ready", ""), [stage]);

  return (
    <>
      <div
        ref={stage}
        // The height is fixed, so no action moves the page. `svh`: the height stays when the browser bar hides.
        className="mt-6 flex h-[640px] flex-col overflow-hidden rounded-2xl border border-line-strong bg-surface max-md:mt-4 max-md:h-[clamp(580px,calc(100svh-72px),700px)]"
      >
        <div className="flex h-11 shrink-0 items-center gap-4 border-b border-line px-4 text-base font-medium max-lg:leading-5 max-md:h-19">
          <p aria-live="polite" className="min-w-0 flex-1 text-pretty">
            {guide(demo, narrow)}
          </p>
          {demo.touched && (
            <button
              type="button"
              onClick={() => send({ type: "again" })}
              className="relative shrink-0 text-sm text-fg-muted underline decoration-line-strong underline-offset-[3px] after:absolute after:-inset-x-2 after:-inset-y-3 hover:text-fg hover:decoration-fg"
            >
              Start again
            </button>
          )}
        </div>
        <PaneTabs demo={demo} send={send} />
        <div className="relative min-h-0 flex-1 md:grid md:grid-cols-[344px_minmax(0,1fr)] lg:grid-cols-[minmax(376px,39fr)_minmax(0,61fr)]">
          <PaneFrame name="app" shown={demo.pane === "app"} narrow={narrow}>
            <AppPane demo={demo} send={send} inView={!narrow || demo.pane === "app"} />
          </PaneFrame>
          <PaneFrame name="owner" shown={demo.pane !== "app"} narrow={narrow}>
            <InboxPane demo={demo} send={send} />
          </PaneFrame>
        </div>
        <WireBar demo={demo} />
      </div>
      <Steps demo={demo} send={send} />
    </>
  );
}

const PANES: Array<{ value: Pane; label: string; panel: string }> = [
  { value: "app", label: "App", panel: "demo-pane-app" },
  { value: "inbox", label: "Inbox", panel: "demo-side-inbox" },
  { value: "ai", label: "Assistant", panel: "demo-side-ai" },
];

/** The tabs of a small screen. Only the visitor changes the pane. */
function PaneTabs({ demo, send }: { demo: Demo; send: Send }) {
  const replies = unseenAll(demo);
  const count = needs(demo).length;
  return (
    <div role="tablist" aria-label="Side of the conversation" onKeyDown={onTabArrow} className="flex h-[45px] shrink-0 border-b border-line md:hidden">
      {PANES.map(({ value, label, panel }) => {
        const selected = demo.pane === value;
        return (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panel}
            tabIndex={selected ? 0 : -1}
            onClick={() => send({ type: "pane", pane: value })}
            className={cn(
              "relative flex flex-1 items-center justify-center gap-1.5 text-base font-medium focus-visible:-outline-offset-4",
              selected ? "text-fg after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-fg" : "text-fg-muted",
            )}
          >
            {label}
            {value === "app" && replies > 0 && (
              <>
                <ReplyDot enters={!!demo.motion.badge} />
                <span className="sr-only">
                  , {replies} new {replies === 1 ? "reply" : "replies"}
                </span>
              </>
            )}
            {value === "inbox" && count > 0 && <NeedsCount count={count} />}
          </button>
        );
      })}
    </div>
  );
}

function PaneFrame({ name, shown, narrow, children }: { name: "app" | "owner"; shown: boolean; narrow: boolean; children: ReactNode }) {
  return (
    <div
      id={`demo-pane-${name}`}
      inert={narrow && !shown}
      className={cn(
        "min-h-0 min-w-0 overflow-hidden contain-[layout_paint] max-md:absolute max-md:inset-0",
        shown ? "max-md:transition-opacity max-md:duration-120" : "max-md:invisible max-md:opacity-0",
        name === "owner" && "border-line md:border-l",
      )}
    >
      {children}
    </div>
  );
}

const SENDER = { app: "A real app sends:", you: "The inbox calls:", ai: "Your assistant calls:" };

/** The request that a real app, the real inbox or a real assistant sends for the last action. The demo sends nothing. */
function WireBar({ demo: { wire, motion } }: { demo: Demo }) {
  return (
    <div role="group" aria-label="Last request" className="flex h-9 shrink-0 items-center border-t border-line bg-bg px-4 text-xs max-md:h-13">
      <p key={wire?.n} className={cn("min-w-0 flex-1 truncate leading-5 text-fg-muted", !wire && "max-md:whitespace-normal", motion.wire && "lp-fade")}>
        <span className={cn("mr-1.5 font-medium", wire && "max-md:block")}>{wire ? SENDER[wire.who] : "On the wire:"}</span>
        {wire ? (
          <>
            <code className="font-mono text-fg">{wire.req}</code>
            <span className="text-fg-subtle"> → {wire.res}</span>
          </>
        ) : (
          "nothing yet. Each action shows the request that a real app sends."
        )}
      </p>
    </div>
  );
}

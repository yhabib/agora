import { Lock } from "lucide-react";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { cn } from "../../lib/cn";
import { APPS, BABY_BUTTONS, buttonName, CATEGORIES, PAYMENTS, REGIONS, TIMER } from "./data";
import { readFacts } from "./device";
import { EntryPoint } from "./EntryPoint";
import { asksForDot } from "./guide";
import { REST_SECONDS, threadOf, unseen, type Demo, type Send } from "./model";
import { PointStep } from "./PointStep";
import { useRestTimer } from "./useRestTimer";
import { Widget } from "./Widget";

/** The phone of a user. `inView` is false while another pane covers it on a small screen. */
export function Phone({ demo, send, inView }: { demo: Demo; send: Send; inView: boolean }) {
  const app = APPS[demo.app];
  const widget = demo.widget[demo.app];
  const locked = demo.app === "gym" && demo.gym.locked;
  const reply = widget.peek === null ? undefined : threadOf(demo, widget.peek).items.filter((i) => i.type === "admin").at(-1);
  const left = useRestTimer(demo.gym, send);

  return (
    <div
      // The app gives its color to its buttons and to the feedback sheet.
      style={{ "--app": app.accent } as CSSProperties}
      className="relative flex h-full w-[min(320px,100%)] flex-col overflow-hidden rounded-[28px] border border-line-strong bg-surface max-md:w-full max-md:rounded-[20px]"
    >
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-4 text-sm font-semibold">
        <span aria-hidden className="size-2 rounded-full bg-(--app)" />
        {app.name}
        {demo.app === "gym" && (
          <span className={cn("ml-auto text-xs font-medium text-fg-subtle", demo.motion.version && "lp-fade")}>Version {demo.gym.fixed ? "1.1" : "1.0"}</span>
        )}
      </div>
      <div inert={locked || widget.open} className="min-h-0 flex-1 overflow-hidden px-4 pt-3 pb-4">
        {demo.app === "gym" && <Gym gym={demo.gym} left={left} send={send} />}
        {demo.app === "baby" && <Baby entries={demo.baby} send={send} />}
        {demo.app === "budget" && <Budget categories={demo.budget} send={send} />}
      </div>
      {widget.pointing ? (
        <PointStep key={app.id} demo={demo} send={send} />
      ) : widget.open ? (
        <Widget demo={demo} send={send} />
      ) : (
        <div inert={locked}>
          <EntryPoint
            key={app.id}
            team={app.team}
            unread={unseen(demo, app.id)}
            reply={reply?.body ?? null}
            arrives={widget.fresh && inView && !locked}
            intro={demo.intro === app.id}
            introEnters={demo.motion.intro}
            asked={demo.touched && inView && !locked && asksForDot(demo)}
            onOpen={() => send({ type: "openWidget", facts: readFacts() })}
            onOpenReply={() => widget.peek !== null && send({ type: "openWidgetThread", id: widget.peek })}
            onArrived={() => send({ type: "arrived", app: app.id })}
          />
        </div>
      )}
      {locked && <LockScreen enters={demo.motion.lock} send={send} />}
    </div>
  );
}

function Heading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h3 className="text-[15px] leading-5 font-semibold">{title}</h3>
      <p className="mt-0.5 text-xs text-fg-muted">{children}</p>
    </>
  );
}

function AppButton({ filled = false, label, className, children, ...rest }: ComponentProps<"button"> & { filled?: boolean; label: string }) {
  return (
    <button
      type="button"
      data-thing={buttonName(label)}
      className={cn(
        "press inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border px-2 text-sm font-semibold whitespace-nowrap max-md:h-11",
        filled ? "border-transparent bg-(--app) text-white" : "border-line-strong bg-surface hover:bg-surface-2",
        className,
      )}
      {...rest}
    >
      {children}
      {label}
    </button>
  );
}

function Gym({ gym, left, send }: { gym: Demo["gym"]; left: number; send: Send }) {
  const active = gym.running || gym.over;
  return (
    <>
      <Heading title={REGIONS.gym}>Set 2 of 3 · 60 kg</Heading>
      <div data-thing={TIMER} className="mt-2.5 rounded-[12px] border border-line px-3.5 py-3">
        <div role="status" className="text-xs font-medium text-fg-muted">
          {gym.over ? "Rest is over. Next set." : gym.bug ? "Rest stopped. Back at 1:00." : "Rest"}
        </div>
        <div className="mt-0.5 mb-1.5 text-[52px] leading-14 font-[650] tracking-[-0.03em] tabular-nums max-md:text-[44px] max-md:leading-12">
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
        </div>
        <div aria-hidden className="h-1 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full origin-left bg-(--app)" style={{ transform: `scaleX(${left / REST_SECONDS})` }} />
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <AppButton
            label={active ? "Reset" : "Start rest"}
            filled={!active}
            data-focus="start"
            onClick={() => send(active ? { type: "reset" } : { type: "start", now: Date.now() })}
          />
          <AppButton label="Lock phone" data-focus="lock" onClick={() => send({ type: "lock", now: Date.now() })}>
            <Lock className="size-3.5" aria-hidden />
          </AppButton>
        </div>
      </div>
    </>
  );
}

function LogList({ name, children }: { name: string; children: ReactNode }) {
  return <ul data-thing={name} className="mt-3 divide-y divide-line rounded-[12px] border border-line text-sm *:flex *:h-9 *:items-center *:gap-2 *:px-3 max-md:*:h-11">{children}</ul>;
}

function Baby({ entries, send }: { entries: Demo["baby"]; send: Send }) {
  return (
    <>
      <Heading title={REGIONS.baby}>{entries.length} entries</Heading>
      {/* The list grows. If the buttons were below it, the mark would cover one of them. */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        {BABY_BUTTONS.map((name) => (
          <AppButton key={name} label={name} onClick={() => send({ type: "babyAdd", name })} />
        ))}
      </div>
      <LogList name="Entries">
        {entries.map((entry, i) => (
          <li key={i}>
            {entry.name}
            <span className="ml-auto text-xs text-fg-subtle tabular-nums">{entry.at}</span>
          </li>
        ))}
      </LogList>
    </>
  );
}

function Budget({ categories, send }: { categories: number[]; send: Send }) {
  return (
    <>
      <Heading title={REGIONS.budget}>3 payments · 139.60</Heading>
      <LogList name="Payments">
        {PAYMENTS.map(({ name, amount }, index) => {
          const category = CATEGORIES[categories[index]];
          return (
            <li key={name}>
              {name}
              <button
                type="button"
                aria-label={`Category of ${name}: ${category}. Change`}
                onClick={() => send({ type: "category", index })}
                className="press relative ml-auto h-6 rounded-lg border border-line-strong px-2 text-xs font-medium text-fg-muted hover:bg-surface-2 max-md:h-9 max-md:after:absolute max-md:after:-inset-x-1 max-md:after:-inset-y-1"
              >
                {category}
              </button>
              <span className="w-11 text-right text-xs tabular-nums">{amount}</span>
            </li>
          );
        })}
      </LogList>
      <p data-thing="Text" className="mt-2.5 text-xs text-fg-muted">One category for each payment.</p>
    </>
  );
}

/** It has the same colors in the two themes. */
function LockScreen({ enters, send }: { enters?: boolean; send: Send }) {
  return (
    <div className={cn("absolute inset-0 z-6 flex flex-col items-center justify-center gap-1.5 bg-[#0E0E10] text-[#EDEDF0]", enters && "lp-fade")}>
      <div aria-hidden className="text-[64px] leading-[68px] font-light tracking-[-0.03em] tabular-nums">
        9:41
      </div>
      <p className="mb-5 flex items-center gap-1.5 text-sm text-[#A3A3AE]">
        <Lock className="size-3.5" aria-hidden />
        Locked
      </p>
      <button
        type="button"
        data-focus="unlock"
        onClick={() => send({ type: "unlock" })}
        className="press h-11 rounded-full border border-[#8B8B96] px-5 text-base font-semibold focus-visible:rounded-full focus-visible:outline-[#EDEDF0]"
      >
        Unlock
      </button>
    </div>
  );
}

import { cn } from "../lib/cn";
import { STEPS } from "./content";
import { readDevice } from "./demo";
import { stepOf, type Demo, type Send, type Step } from "./demo/model";

export function Steps({ demo, send }: { demo: Demo; send: Send }) {
  const step = stepOf(demo);
  return (
    <>
      <ol className="mt-4 grid gap-x-6 md:grid-cols-4">
        {STEPS.map(({ text, request }, i) => {
          const current = i === step;
          return (
            <li key={text}>
              <button
                type="button"
                aria-current={current ? "step" : undefined}
                onClick={() => send({ type: "scene", step: i as Step, meta: readDevice() })}
                className={cn(
                  "flex h-full w-full items-baseline gap-2 border-t-2 pt-2.5 pb-3 text-left text-base font-medium",
                  current ? "border-fg text-fg" : "border-line text-fg-muted hover:text-fg",
                )}
              >
                <span className="text-sm font-normal text-fg-subtle tabular-nums">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block text-balance">{text}</span>
                  <code className="mt-0.5 block font-mono text-xs leading-[18px] font-normal text-fg-subtle [overflow-wrap:anywhere]">{request}</code>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-[13px] leading-5 text-fg-subtle">
        This demo is scripted, with sample data. No AI runs on this page, and the demo sends nothing.
      </p>
    </>
  );
}

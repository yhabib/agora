import { useEffect, useLayoutEffect, useRef } from "react";
import { MarkGlyph } from "../../components/MarkGlyph";
import { cn } from "../../lib/cn";
import { REGIONS, thingsOf } from "./data";
import { Press } from "./EntryPoint";
import type { Demo, Send } from "./model";

/** How long the corner dot of the pick shows. */
const PICKED_MS = 420;

/** The user selects the thing that the message is about. Each named thing of the sample app has a button over it. */
export function PointStep({ demo, send }: { demo: Demo; send: Send }) {
  const { app, gym, motion } = demo;
  const { picked } = demo.widget[app];
  const layer = useRef<HTMLDivElement>(null);
  const things = thingsOf(app, gym.running || gym.over);

  // The content security policy forbids a `style` attribute in the markup, so the place is set here.
  useLayoutEffect(() => {
    const place = () => {
      const parent = layer.current;
      if (!parent?.parentElement) return;
      const from = parent.getBoundingClientRect();
      const elements = [...parent.parentElement.querySelectorAll<HTMLElement>("[data-thing]")];
      for (const target of parent.querySelectorAll("button")) {
        const rect = elements.find((el) => el.dataset.thing === target.ariaLabel)?.getBoundingClientRect();
        if (!rect) continue;
        target.style.setProperty("left", `${rect.left - from.left}px`);
        target.style.setProperty("top", `${rect.top - from.top}px`);
        target.style.setProperty("width", `${rect.width}px`);
        target.style.setProperty("height", `${rect.height}px`);
      }
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, []);

  useEffect(() => {
    if (picked === null) return;
    const ms = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : PICKED_MS;
    const id = setTimeout(() => send({ type: "picked" }), ms);
    return () => clearTimeout(id);
  }, [picked, send]);

  return (
    <>
      <div ref={layer} className={cn("absolute inset-0 z-6", picked === null ? "bg-black/14" : "bg-black/28")}>
        {things.map((name, i) => (
          <button
            key={i}
            type="button"
            aria-label={name}
            data-focus={i === 0 ? "thing" : undefined}
            onClick={() => send({ type: "pick", name, region: REGIONS[app] })}
            className={cn("lp-target", picked === name && "lp-picked")}
          />
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-2 top-3 z-7 flex justify-center max-md:top-2">
        <div
          className={cn(
            "pointer-events-auto flex h-11 items-center gap-2 rounded-full bg-fg pr-1.5 pl-3 text-sm font-semibold whitespace-nowrap text-surface shadow-lg",
            motion.point && "lp-bar",
          )}
        >
          <MarkGlyph className="size-[18px]" />
          <span>
            <Press /> the thing you mean
          </span>
          <button
            type="button"
            onClick={() => send({ type: "cancelPoint" })}
            className="relative h-8 rounded-full bg-surface/18 px-3 after:absolute after:-inset-1.5 focus-visible:rounded-full focus-visible:-outline-offset-4 focus-visible:outline-surface"
          >
            Cancel
          </button>
        </div>
      </div>
    </>
  );
}

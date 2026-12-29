import type { ReactNode } from "react";
import { MarkGlyph } from "../components/MarkGlyph";
import { cn } from "../lib/cn";
import { WHY } from "./content";
import { BODY, H2, RULE } from "./Section";

const MIDDLE = "absolute top-1/2 -translate-y-1/2";

/** The 3 shapes of the dot, 2.5 times the real size (2 times on mobile). The order is the order of `WHY.shapes`. */
const SHAPES: ReactNode[] = [
  <span className={`${MIDDLE} right-0 h-8 w-4 rounded-l-full bg-fg opacity-50 md:h-10 md:w-5`} />,
  <span className={`${MIDDLE} right-3.5 grid size-18 place-items-center rounded-full bg-surface shadow-lg md:right-5 md:size-25`}>
    <MarkGlyph className="size-1/2" />
  </span>,
  <span className={`${MIDDLE} right-2 size-6 rounded-full bg-[#C2410C] md:right-2.5 md:size-7.5`} />,
];

/** The section "The dot". The file has the name of the section that was here before. */
export function InboxSection() {
  return (
    <section id="why" aria-labelledby="why-title" className={RULE}>
      <h2 id="why-title" className={H2}>
        {WHY.title}
      </h2>
      <p className={`mt-3 ${BODY}`}>{WHY.text}</p>
      <p className="mt-8 text-[16px] leading-6 font-semibold md:mt-10">{WHY.line}</p>
      <div className="mt-4 grid gap-5 md:grid-cols-3 md:gap-4 lg:gap-6">
        {WHY.shapes.map(({ title, text }, i) => (
          <article key={title} className="flex items-center gap-4 md:block">
            <Tile wide={i === 1}>{SHAPES[i]}</Tile>
            <div className="min-w-0">
              <h3 className="text-[16px] leading-6 font-semibold md:mt-3.5">{title}</h3>
              <p className="mt-1 text-base text-pretty text-fg-muted">{text}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

/** A cut from the right edge of a screen. The bars stand for the content of an app. */
function Tile({ wide, children }: { wide: boolean; children: ReactNode }) {
  return (
    <div
      aria-hidden
      className="relative size-26 shrink-0 overflow-hidden rounded-r-[20px] border border-l-0 border-line-strong bg-surface [mask-image:linear-gradient(to_right,transparent,#000_60%)] md:h-37 md:w-full md:rounded-r-[28px]"
    >
      <div className={cn("absolute top-7 left-0 space-y-4 max-md:hidden", wide ? "right-37" : "right-24")}>
        {[0, 1, 2, 3].map((bar) => (
          <div key={bar} className="h-3.5 rounded-r-full bg-surface-2 last:mr-15" />
        ))}
      </div>
      {children}
    </div>
  );
}

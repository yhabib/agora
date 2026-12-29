import { lazy, Suspense } from "react";
import { REPO } from "../lib/links";
import { ACCESS, LEAD } from "./content";
import { TEXT_LINK } from "./controls";

/** After a deploy, an open page can ask for a chunk that is gone. Then the server markup stays, and it does not move. */
export const loadStage = () => import("./Stage").catch(() => new Promise<never>(() => {}));

const Stage = lazy(loadStage);

/** One constant element: a new render of the page must not replace the server markup before the chunk is here. */
const DEMO = (
  <Suspense fallback={null}>
    <Stage />
  </Suspense>
);

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="pt-8 md:pt-10">
      <h1
        id="hero-title"
        className="text-[34px] leading-[38px] font-[650] tracking-[-0.03em] text-balance md:text-[44px] md:leading-[48px] lg:text-[48px] lg:leading-[52px]"
      >
        All your users, one inbox.
      </h1>
      <p className="mt-3 lg:max-w-[1040px] text-[16px] leading-[26px] text-pretty text-fg-muted md:text-[18px] md:leading-[28px]">
        {LEAD}{" "}
        <a href={REPO} className={`${TEXT_LINK} font-medium`}>
          {ACCESS.link}
        </a>
      </p>

      <h2 className="sr-only">Demo: find a bug, point at it, and answer it by hand or with an assistant</h2>
      {DEMO}
    </section>
  );
}

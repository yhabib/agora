import type { ReactNode } from "react";

export const H2 = "text-[24px] leading-[30px] font-[650] tracking-[-0.02em] text-balance md:text-[28px] md:leading-[34px]";
export const BODY = "max-w-[560px] text-[16px] leading-[26px] text-pretty text-fg-muted";
export const RULE = "border-t border-line pt-8 md:pt-12 lg:pt-16";

/** The heading is in columns 1 to 4, and the content is in columns 6 to 12. Below 1024 px, the content is below the heading. */
export function Section({
  id,
  title,
  text,
  aside,
  below,
  children,
}: {
  /** The target of a link in the header. */
  id: string;
  title: string;
  text: string;
  /** More text below the heading. */
  aside?: ReactNode;
  /** Content with the full width, below the two columns. */
  below?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={RULE}>
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-4">
          <h2 id={`${id}-title`} className={H2}>
            {title}
          </h2>
          <p className={`mt-3 ${BODY}`}>{text}</p>
          {aside}
        </div>
        <div className="min-w-0 lg:col-span-7 lg:col-start-6">{children}</div>
      </div>
      {below}
    </section>
  );
}

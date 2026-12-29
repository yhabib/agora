import type { ComponentProps } from "react";
import { cn } from "../../lib/cn";

/** A button of the admin UI: 28 px high, and 44 px on a phone. */
export function SmallButton({ primary = false, text = "text-sm", className, ...rest }: ComponentProps<"button"> & { primary?: boolean; text?: string }) {
  return (
    <button
      type="button"
      className={cn(
        "press h-7 shrink-0 rounded-lg border px-2.5 font-medium whitespace-nowrap disabled:opacity-50 max-md:h-11 max-md:px-3.5",
        primary ? "border-transparent bg-accent text-accent-fg hover:bg-accent-hover" : "border-line-strong bg-surface text-fg hover:bg-surface-2",
        text,
        className,
      )}
      {...rest}
    />
  );
}

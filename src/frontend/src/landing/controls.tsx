import type { ComponentProps, KeyboardEvent, ReactNode } from "react";
import { cn } from "../lib/cn";

type Variant = "ink" | "secondary";
type Size = "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  ink: "bg-accent text-accent-fg hover:bg-accent-hover",
  secondary: "border border-line-strong bg-surface text-fg hover:bg-surface-2",
};
const SIZES: Record<Size, string> = { md: "h-8 px-3", lg: "h-10 px-4" };

/** The style of a text link. */
export const TEXT_LINK = "text-fg underline decoration-line-strong underline-offset-3 hover:decoration-fg";

/** Button styles, also for a link. */
export function buttonClass(variant: Variant = "ink", size: Size = "md", className?: string): string {
  return cn(
    "press inline-flex shrink-0 items-center justify-center gap-2 rounded-lg text-base font-medium whitespace-nowrap select-none max-md:h-11",
    "transition-[background-color,transform] duration-100 disabled:opacity-50",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

export function Button({
  variant,
  size,
  busy = false,
  icon,
  className,
  children,
  ...rest
}: ComponentProps<"button"> & {
  variant?: Variant;
  size?: Size;
  /** Disables the button and shows a spinner in place of the icon. */
  busy?: boolean;
  icon?: ReactNode;
}) {
  return (
    <button type="button" disabled={busy} className={buttonClass(variant, size, className)} {...rest}>
      {busy ? <Spinner /> : icon}
      {children}
    </button>
  );
}

function Spinner() {
  return (
    <svg viewBox="0 0 16 16" className="size-4 animate-spin" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="8" cy="8" r="6" opacity=".3" />
      <path d="M8 2a6 6 0 0 1 6 6" strokeLinecap="round" />
    </svg>
  );
}

/** The page column: 1120 px at most, plus the side padding. */
export function Container({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cn("mx-auto w-full max-w-[1168px] px-4 sm:px-6", className)} {...rest} />;
}

/** Left and right arrow keys for a `role="tablist"`. They move the focus and select the tab. */
export function onTabKey(e: KeyboardEvent<HTMLElement>) {
  const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!move) return;
  e.preventDefault();
  const tabs = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')];
  const next = tabs[(tabs.indexOf(document.activeElement as HTMLElement) + move + tabs.length) % tabs.length];
  next.click();
  next.focus();
}

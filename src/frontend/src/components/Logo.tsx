import { cn } from "../lib/cn";

/** Agora mark: an arcade of columns (the gathering place) with a speaker dot. */
export function LogoMark({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("shrink-0", className)} aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-accent" />
      <path d="M9 21.5V14a7 7 0 0 1 14 0v7.5" fill="none" className="stroke-accent-fg" strokeWidth="2.6" strokeLinecap="round" />
      <path
        d="M12.5 21.5V15a3.5 3.5 0 0 1 7 0v6.5"
        fill="none"
        className="stroke-accent-fg"
        strokeOpacity=".6"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="16" cy="22.5" r="2" className="fill-signal-dot" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-[-0.01em] text-fg">Agora</span>
    </span>
  );
}

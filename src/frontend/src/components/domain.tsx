import { Bug, Lightbulb, MessageCircleQuestion, MessageSquare } from "lucide-react";
import type { Kind, Priority, Status } from "../api/types";
import { cn } from "../lib/cn";

// ── Status ──────────────────────────────────────────────────────────

export const STATUS_META: Record<Status, { label: string; key: string }> = {
  new: { label: "New", key: "1" },
  planned: { label: "Planned", key: "2" },
  inProgress: { label: "In progress", key: "3" },
  done: { label: "Done", key: "4" },
  declined: { label: "Declined", key: "5" },
};

/** Linear-style status glyph: progress ring that fills as work advances. */
export function StatusIcon({ status, className = "text-fg-subtle" }: { status: Status; className?: string }) {
  const c = cn("size-3.5 shrink-0", className);
  switch (status) {
    case "new":
      return (
        <svg viewBox="0 0 14 14" className={c} aria-hidden>
          <circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case "planned":
      return (
        <svg viewBox="0 0 14 14" className={c} aria-hidden>
          <circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.2 1.6" />
        </svg>
      );
    case "inProgress":
      return (
        <svg viewBox="0 0 14 14" className={c} aria-hidden>
          <circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M7 3.5A3.5 3.5 0 0 1 7 10.5Z" fill="currentColor" />
        </svg>
      );
    case "done":
      return (
        <svg viewBox="0 0 14 14" className={c} aria-hidden>
          <circle cx="7" cy="7" r="6.25" fill="currentColor" />
          <path d="M4.4 7.2 6.2 9l3.4-3.6" fill="none" stroke="var(--surface)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "declined":
      return (
        <svg viewBox="0 0 14 14" className={c} aria-hidden>
          <circle cx="7" cy="7" r="6.25" fill="currentColor" />
          <path d="m5 5 4 4m0-4-4 4" stroke="var(--surface)" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
  }
}

// ── Kind ────────────────────────────────────────────────────────────

export const KIND_META: Record<Kind, { label: string; plural: string; Icon: typeof Bug; color: string }> = {
  bug: { label: "Bug", plural: "Bugs", Icon: Bug, color: "text-red-500 dark:text-red-400" },
  feature: { label: "Feature", plural: "Features", Icon: Lightbulb, color: "text-amber-500 dark:text-amber-400" },
  question: { label: "Question", plural: "Questions", Icon: MessageCircleQuestion, color: "text-sky-500 dark:text-sky-400" },
  general: { label: "General", plural: "General", Icon: MessageSquare, color: "text-fg-subtle" },
};

export function KindIcon({ kind, className, colored = false }: { kind: Kind; className?: string; colored?: boolean }) {
  const { Icon, color, label } = KIND_META[kind];
  return <Icon className={cn("size-3.5 shrink-0", colored && color, className)} aria-label={label} strokeWidth={2} />;
}

// ── Priority ────────────────────────────────────────────────────────

export const PRIORITY_META: Record<Priority, { label: string }> = {
  urgent: { label: "Urgent" },
  high: { label: "High" },
  medium: { label: "Medium" },
  low: { label: "Low" },
};

export function PriorityIcon({ priority, className }: { priority: Priority | null; className?: string }) {
  const c = cn("size-3.5 shrink-0", className);
  if (priority === "urgent") {
    return (
      <svg viewBox="0 0 14 14" className={cn(c, "text-fg")} aria-hidden>
        <rect x="1" y="1" width="12" height="12" rx="3" fill="currentColor" />
        <path d="M7 3.8v4" stroke="var(--surface)" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="7" cy="10.1" r=".95" fill="var(--surface)" />
      </svg>
    );
  }
  if (priority === null) {
    return (
      <svg viewBox="0 0 14 14" className={cn(c, "text-fg-subtle")} aria-hidden>
        {[2.5, 6, 9.5].map((x) => (
          <rect key={x} x={x - 0.75} y="6.25" width="1.5" height="1.5" rx=".5" fill="currentColor" />
        ))}
      </svg>
    );
  }
  const level = { low: 1, medium: 2, high: 3 }[priority];
  return (
    <svg viewBox="0 0 14 14" className={cn(c, "text-fg-muted")} aria-hidden>
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={1.5 + i * 4}
          y={9 - i * 3}
          width="3"
          height={3 + i * 3}
          rx=".8"
          fill="currentColor"
          opacity={i < level ? 1 : 0.25}
        />
      ))}
    </svg>
  );
}

// ── Projects ────────────────────────────────────────────────────────

// Literal class names so Tailwind picks them up.
export const PROJECT_COLOR_CLASS: Record<string, { dot: string; soft: string; text: string; ring: string }> = {
  slate: { dot: "bg-slate-500", soft: "bg-slate-500/10", text: "text-slate-700 dark:text-slate-300", ring: "ring-slate-500" },
  red: { dot: "bg-red-500", soft: "bg-red-500/10", text: "text-red-700 dark:text-red-300", ring: "ring-red-500" },
  orange: { dot: "bg-orange-500", soft: "bg-orange-500/10", text: "text-orange-700 dark:text-orange-300", ring: "ring-orange-500" },
  amber: { dot: "bg-amber-500", soft: "bg-amber-500/12", text: "text-amber-700 dark:text-amber-300", ring: "ring-amber-500" },
  green: { dot: "bg-green-500", soft: "bg-green-500/10", text: "text-green-700 dark:text-green-300", ring: "ring-green-500" },
  teal: { dot: "bg-teal-500", soft: "bg-teal-500/10", text: "text-teal-700 dark:text-teal-300", ring: "ring-teal-500" },
  sky: { dot: "bg-sky-500", soft: "bg-sky-500/10", text: "text-sky-700 dark:text-sky-300", ring: "ring-sky-500" },
  blue: { dot: "bg-blue-500", soft: "bg-blue-500/10", text: "text-blue-700 dark:text-blue-300", ring: "ring-blue-500" },
  indigo: { dot: "bg-indigo-500", soft: "bg-indigo-500/10", text: "text-indigo-700 dark:text-indigo-300", ring: "ring-indigo-500" },
  violet: { dot: "bg-violet-500", soft: "bg-violet-500/10", text: "text-violet-700 dark:text-violet-300", ring: "ring-violet-500" },
  pink: { dot: "bg-pink-500", soft: "bg-pink-500/10", text: "text-pink-700 dark:text-pink-300", ring: "ring-pink-500" },
};

export function colorOf(color: string | undefined) {
  return PROJECT_COLOR_CLASS[color ?? ""] ?? PROJECT_COLOR_CLASS.slate;
}

export function ProjectDot({ color, size = "size-2", className }: { color: string | undefined; size?: string; className?: string }) {
  return <span className={cn("inline-block shrink-0 rounded-full", size, colorOf(color).dot, className)} aria-hidden />;
}

// ── People & tags ───────────────────────────────────────────────────

export function initials(name: string | null, email: string | null): string {
  const src = name?.trim() || email?.split("@")[0] || "";
  if (!src) return "?";
  const parts = src.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

export function Avatar({
  name,
  email,
  size = "md",
  className,
}: {
  name: string | null;
  email: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sz = { sm: "size-5 text-[9px]", md: "size-7 text-[11px]", lg: "size-9 text-xs" }[size];
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-surface-3 font-semibold text-fg-muted", sz, className)}
      aria-hidden
    >
      {initials(name, email)}
    </span>
  );
}

export function Tag({ children, large = false }: { children: string; large?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-lg border border-dashed border-line-strong font-medium text-fg-muted",
        large ? "h-[26px] max-w-48 px-2 text-sm" : "h-5 px-1.5 text-xs",
      )}
    >
      <span className="truncate">{children}</span>
    </span>
  );
}

export function displayName(name: string | null, email: string | null): string {
  return name?.trim() || email || "Anonymous";
}

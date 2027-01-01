import { Check } from "lucide-react";
import { memo, useRef } from "react";
import type { FeedbackSummary, Project } from "../../api/types";
import { cn } from "../../lib/cn";
import { absolute, shortAgo } from "../../lib/time";
import { KindIcon, PriorityIcon, ProjectDot, STATUS_META, StatusIcon, displayName } from "../domain";

/** The preview without the words that the title shows. A feedback with no title of its own gets the start of its message as title. */
function restOf({ title, preview }: FeedbackSummary): string {
  const cut = title.endsWith("…");
  const start = cut ? title.slice(0, -1) : title;
  const rest = preview.trimStart();
  if (!rest.startsWith(start)) return preview;
  const after = rest.slice(start.length);
  // "Time" is not the start of "Timer resets".
  return cut || /^(\s|$)/.test(after) ? after.trim() : preview;
}

export const FeedbackRow = memo(function FeedbackRow({
  item,
  project,
  projectName,
  open,
  cursor,
  checked,
  selecting,
  leaving,
  onOpen,
  onToggle,
}: {
  item: FeedbackSummary;
  project: Project | undefined;
  /** Short name for line 2. Null hides the project. */
  projectName: string | null;
  open: boolean;
  cursor: boolean;
  checked: boolean;
  selecting: boolean;
  leaving: boolean;
  onOpen: (id: number, e: React.MouseEvent) => void;
  onToggle: (id: number, shift: boolean) => void;
}) {
  const time = Math.max(item.lastActivityAt, item.createdAt);
  const needsYou = item.unread;
  const rest = restOf(item);
  // On a touch screen, a long press selects the row. While a selection exists, a tap does.
  const press = useRef({ x: 0, y: 0, timer: 0, touch: false, long: false });
  const endPress = () => window.clearTimeout(press.current.timer);
  return (
    <li
      id={`row-${item.id}`}
      role="option"
      aria-selected={open}
      data-cursor={cursor || undefined}
      onPointerDown={(e) => {
        const row = e.currentTarget;
        const p = press.current;
        endPress();
        Object.assign(p, { x: e.clientX, y: e.clientY, touch: e.pointerType === "touch", long: false });
        if (!p.touch || selecting) return;
        p.timer = window.setTimeout(() => {
          // The list can lose the row during the press.
          if (!row.isConnected) return;
          p.long = true;
          onToggle(item.id, false);
        }, 500);
      }}
      onPointerMove={(e) => {
        if (Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) >= 8) endPress();
      }}
      onPointerUp={endPress}
      onPointerCancel={endPress}
      onClick={(e) => {
        const p = press.current;
        // The click at the end of a long press.
        if (p.long) p.long = false;
        else if (p.touch && selecting) onToggle(item.id, false);
        else onOpen(item.id, e);
      }}
      className={cn(
        "group relative grid h-14 cursor-default scroll-mt-8 grid-cols-[18px_minmax(0,1fr)_auto] content-center items-center gap-x-2 border-t border-line pr-3 pl-3.5 select-none first-of-type:border-t-0",
        open || checked ? "bg-surface-2" : cursor ? "bg-hover" : "hover:bg-hover",
        leaving ? "pointer-events-none opacity-0 transition-opacity duration-180" : "transition-colors duration-100",
      )}
    >
      {open && <span aria-hidden className="absolute inset-y-0 left-0 w-0.5 bg-fg" />}
      {needsYou && <span role="img" aria-label="Needs you" className="absolute top-[15px] left-1 size-1.5 rounded-full bg-signal-dot" />}

      <span className="relative grid size-[18px] place-items-center">
        <button
          type="button"
          role="checkbox"
          // The list is one tab stop, and "x" selects the row.
          tabIndex={-1}
          aria-checked={checked}
          aria-label={checked ? "Deselect" : "Select"}
          onClick={(e) => {
            e.stopPropagation();
            onToggle(item.id, e.shiftKey);
          }}
          className={cn(
            // The pseudo-element makes the pointer target 28 px.
            "absolute z-10 flex size-4 items-center justify-center rounded border after:absolute after:-inset-1.5",
            checked ? "border-accent bg-accent text-accent-fg" : "border-control bg-surface",
            checked || selecting
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 pointer-coarse:pointer-events-none",
          )}
        >
          {checked && <Check className="size-3" strokeWidth={3} />}
        </button>
        <span className={cn("pointer-events-none text-fg-subtle", checked || selecting ? "opacity-0" : "group-hover:opacity-0")}>
          <KindIcon kind={item.kind} />
        </span>
      </span>

      <span className={cn("truncate text-sm leading-[18px]", needsYou ? "font-semibold text-fg" : "font-[450] text-fg-muted")}>
        {item.title}
      </span>
      <time
        dateTime={new Date(time).toISOString()}
        title={absolute(time)}
        className={cn("text-xs tabular-nums", needsYou ? "text-fg-muted" : "text-fg-subtle")}
      >
        {shortAgo(time)}
      </time>

      <span className="col-span-2 col-start-2 mt-0.5 flex min-w-0 items-center gap-1.5 text-xs leading-[18px] whitespace-nowrap text-fg-subtle">
        {projectName !== null && (
          <span className="inline-flex max-w-32 shrink-0 items-center gap-1 text-fg-muted">
            <ProjectDot color={project?.color} size="size-1.5" />
            <span className="truncate">{projectName}</span>
          </span>
        )}
        <span className="min-w-0 flex-1 truncate">
          {displayName(item.name, item.email)}
          {rest && ` · ${rest}`}
        </span>
        {(item.priority === "urgent" || item.priority === "high") && (
          <span title={`Priority: ${item.priority}`} className="flex">
            <PriorityIcon priority={item.priority} />
            <span className="sr-only">Priority: {item.priority}</span>
          </span>
        )}
        <span title={STATUS_META[item.status].label} className="flex">
          <StatusIcon status={item.status} />
          <span className="sr-only">{STATUS_META[item.status].label}</span>
        </span>
      </span>
    </li>
  );
});

export function RowSkeleton() {
  return (
    <div className="grid h-14 grid-cols-[18px_minmax(0,1fr)_auto] content-center items-center gap-x-2 gap-y-2 border-t border-line pr-3 pl-3.5 first:border-t-0">
      <div className="skeleton size-3.5 rounded" />
      <div className="skeleton h-3 w-3/5" />
      <div className="skeleton h-3 w-6" />
      <div className="skeleton col-start-2 h-2.5 w-11/12" />
    </div>
  );
}

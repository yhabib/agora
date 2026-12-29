import { Lock, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { useDeleteNote } from "../../api/queries";
import type { Feedback } from "../../api/types";
import { cn } from "../../lib/cn";
import { absolute, ago } from "../../lib/time";
import { displayName } from "../domain";
import { IconButton, Skeleton, TOUCH_AREA } from "../ui";

type Entry =
  | { kind: "user" | "admin"; key: string; at: number; body: string }
  | { kind: "note"; key: string; at: number; body: string; noteId: number };

function entries(f: Feedback): Entry[] {
  const all: Entry[] = [
    { kind: "user", key: "first", at: f.createdAt, body: f.message },
    ...f.messages.map((m): Entry => ({ kind: m.author, key: `m${m.id}`, at: m.createdAt, body: m.body })),
    ...f.notes.map((n): Entry => ({ kind: "note", key: `n${n.id}`, at: n.createdAt, body: n.body, noteId: n.id })),
  ];
  return all.sort((a, b) => a.at - b.at);
}

/** The first user message after your last reply. Null if the user waits for nothing. */
export function unanswered(f: Feedback): { key: string; at: number } | null {
  const lastReply = Math.max(0, ...f.messages.filter((m) => m.author === "admin").map((m) => m.createdAt));
  return entries(f).find((e) => e.kind === "user" && e.at > lastReply) ?? null;
}

export function Timeline({ f, loading }: { f: Feedback; loading: boolean }) {
  const del = useDeleteNote();
  const name = displayName(f.name, f.email);
  const turn = f.unread && !loading ? unanswered(f)?.key : undefined;

  return (
    <ol className="flex flex-col gap-3" aria-label="Conversation">
      {entries(f).map((e) => (
        <li key={e.key} className="contents">
          {e.key === turn && (
            <div data-turn={e.key} className="flex items-center gap-2 text-xs font-semibold text-signal-text">
              Your turn
              <span aria-hidden className="h-px flex-1 bg-signal-text/35" />
            </div>
          )}
          {e.kind === "note" ? (
            <div className="group flex flex-col gap-1">
              <div className="flex h-5 items-center gap-1.5 text-xs text-note-fg">
                <Lock className="size-3.5" />
                <span className="font-semibold">Private note</span>
                <span>·</span>
                <Time at={e.at} />
                <IconButton
                  label="Delete note"
                  size="xs"
                  className={`ml-auto opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 ${TOUCH_AREA}`}
                  onClick={() => del.mutate({ id: f.id, noteId: e.noteId })}
                >
                  <Trash2 className="size-3.5" />
                </IconButton>
              </div>
              <Bubble note>{e.body}</Bubble>
            </div>
          ) : (
            <div className={cn("flex max-w-[88%] flex-col gap-1", e.kind === "admin" ? "items-end self-end" : "items-start self-start")}>
              <div className="flex max-w-full items-center gap-1 text-xs text-fg-subtle">
                <span className="truncate font-semibold text-fg">{e.kind === "admin" ? "You" : name}</span>
                <span className="shrink-0">
                  · <Time at={e.at} />
                </span>
              </div>
              <Bubble own={e.kind === "admin"}>
                {e.body}
              </Bubble>
            </div>
          )}
        </li>
      ))}
      {loading && (
        <li className="space-y-2">
          <Skeleton className="h-3 w-2/3" />
          <Skeleton className="h-3 w-1/2" />
        </li>
      )}
    </ol>
  );
}

function Bubble({ note, own, children }: { note?: boolean; own?: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        "rounded-xl px-3 py-2.5 whitespace-pre-wrap [overflow-wrap:anywhere]",
        note ? "border border-note-line bg-note text-sm text-note-fg" : "max-w-full text-base leading-[21px] text-fg",
        !note && (own ? "border border-line-strong bg-surface" : "bg-surface-2"),
      )}
    >
      {children}
    </div>
  );
}

function Time({ at }: { at: number }) {
  return (
    <time dateTime={new Date(at).toISOString()} title={absolute(at)}>
      {ago(at)}
    </time>
  );
}

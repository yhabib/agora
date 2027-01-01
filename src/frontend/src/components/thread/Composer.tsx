import { Lock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { useAddNote, useIsWriting, useReply, useUpdateFeedback } from "../../api/queries";
import { errorMessage, type Feedback, type Project } from "../../api/types";
import { cn } from "../../lib/cn";
import { focusList } from "../../lib/focus";
import { useHotkeys } from "../../lib/hotkeys";
import { Button, Textarea } from "../ui";
import { clearSent, useDraft, type Mode } from "./drafts";

export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const SEND_KEYS = isMac ? "⌘↵" : "Ctrl ↵";

const CLOSE_KEYS = isMac ? "⌘⇧↵" : "Ctrl ⇧ ↵";
const MODES: Mode[] = ["reply", "note"];

export function Composer({
  f,
  project,
  onClosed,
}: {
  f: Feedback;
  project: Project | undefined;
  /** Called after "Send and close" succeeds. */
  onClosed: (id: number) => void;
}) {
  const [mode, setMode] = useState<Mode>("reply");
  const [drafts, setDraft] = useDraft(f.id);
  const reply = useReply();
  const note = useAddNote();
  const update = useUpdateFeedback();
  const writing = useIsWriting(f.id);
  const ref = useRef<HTMLTextAreaElement>(null);
  /** The tab on the screen, or null after you leave the thread. */
  const shown = useRef<Mode | null>(null);
  useEffect(() => {
    shown.current = mode;
    return () => {
      shown.current = null;
    };
  }, [mode]);

  const isNote = mode === "note";
  const write = isNote ? note : reply;
  const draft = drafts[mode];
  const firstName = f.name?.trim().split(/\s+/)[0];
  const busy = writing || update.isPending;

  const focus = (next: Mode) => {
    flushSync(() => setMode(next));
    ref.current?.focus();
  };
  useHotkeys({ r: () => focus("reply"), n: () => focus("note") });

  const send = async (close = false) => {
    const sent = draft.trim();
    if (!sent || busy) return;
    const { id, status } = f;
    ref.current?.focus();
    // `mutateAsync`: the draft must clear even if you move to another thread before the reply arrives.
    try {
      await write.mutateAsync({ id, body: sent });
    } catch (e) {
      // The draft stays. Its tab shows the error, so a toast is only for a person who left the tab.
      if (shown.current !== mode) toast.error(errorMessage(e));
      return;
    }
    clearSent(id, mode, sent);
    if (!close) return;
    try {
      await update.mutateAsync({ id, patch: { status: "done" } });
    } catch {
      return; // The mutation cache shows the toast.
    }
    toast.success("Sent and closed", {
      id: `status-${id}`,
      action: { label: "Undo", onClick: () => update.mutate({ id, patch: { status } }) },
    });
    onClosed(id);
  };

  return (
    <div className="shrink-0 px-5 pt-2 pb-4">
      <div
        className={cn(
          "mx-auto max-w-[760px] rounded-xl border shadow-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring",
          isNote ? "border-note-line bg-note" : "border-control bg-surface",
        )}
      >
        <div
          role="tablist"
          aria-label="Message type"
          className="flex gap-0.5 px-1.5 pt-1.5"
          onKeyDown={(e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            e.preventDefault();
            const next = isNote ? "reply" : "note";
            setMode(next);
            e.currentTarget.querySelector<HTMLElement>(`[data-mode="${next}"]`)?.focus();
          }}
        >
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              data-mode={m}
              aria-selected={mode === m}
              tabIndex={mode === m ? 0 : -1}
              onClick={() => focus(m)}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-sm font-medium max-md:h-11 max-md:px-3",
                mode !== m ? "text-fg-muted hover:text-fg" : isNote ? "bg-active text-note-fg" : "bg-surface-2 text-fg",
              )}
            >
              {m === "note" && <Lock className="size-3.5" />}
              {m === "note" ? "Note" : "Reply"}
            </button>
          ))}
        </div>
        <Textarea
          ref={ref}
          id="composer"
          bare
          minRows={2}
          maxRows={8}
          value={draft}
          onChange={(e) => setDraft(mode, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void send(e.shiftKey && !isNote);
            } else if (e.key === "Escape") {
              e.preventDefault();
              focusList(e.currentTarget);
            }
          }}
          placeholder={isNote ? "Note for you. The user does not see it." : firstName ? `Reply to ${firstName}…` : "Reply…"}
          aria-label={isNote ? "Private note" : "Reply"}
          className="block px-3.5 py-2 leading-[21px] max-md:text-[16px]"
        />
        {write.isError && (
          <p role="alert" className="px-3.5 pb-2 text-xs text-danger">
            {errorMessage(write.error)}
          </p>
        )}
        <div className={cn("flex flex-wrap items-center gap-2 border-t p-2", isNote ? "border-note-line" : "border-line")}>
          <span className={cn("min-w-0 flex-1 basis-40 pl-1 text-xs", isNote ? "text-note-fg" : "text-fg-subtle")}>
            {isNote ? "Only you see this." : `${firstName ?? "The user"} sees this in ${project?.name ?? f.projectId}.`}
          </span>
          <div className="ml-auto flex gap-1.5">
            {!isNote && (
              <Button size="sm" disabled={!draft.trim() || busy} onClick={() => void send(true)}>
                Send and close
                <kbd className="font-sans text-[11px] opacity-70 pointer-coarse:hidden">{CLOSE_KEYS}</kbd>
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              disabled={!draft.trim()}
              loading={busy}
              onClick={() => void send()}
            >
              {isNote ? "Add note" : "Send"}
              <kbd className="font-sans text-[11px] opacity-70 pointer-coarse:hidden">{SEND_KEYS}</kbd>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

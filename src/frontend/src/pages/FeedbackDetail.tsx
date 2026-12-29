import { X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { isPlaceholder, useDeleteFeedback, useFeedback } from "../api/queries";
import { errorMessage, type Feedback, type Project, type Status } from "../api/types";
import { useTriage } from "../components/inbox/actions";
import { KindMenu, PriorityMenu, StatusMenu } from "../components/inbox/menus";
import { TagPicker } from "../components/inbox/TagPicker";
import { About } from "../components/thread/About";
import { Composer } from "../components/thread/Composer";
import { Details } from "../components/thread/Details";
import { ThreadBar, ThreadHeader } from "../components/thread/Header";
import { Timeline } from "../components/thread/Timeline";
import { ConfirmDialog, EmptyState, Skeleton } from "../components/ui";
import { useMediaQuery } from "../lib/useDebounced";

export function FeedbackDetail({
  id,
  projects,
  knownTags,
  onClose,
  onNavigate,
  neighbours,
  onDeleted,
  onStatusChange,
  onSetRead,
  onClosed,
}: {
  id: number;
  projects: Project[];
  knownTags: string[];
  onClose: () => void;
  onNavigate: (id: number) => void;
  neighbours: { prev: number | null; next: number | null };
  onDeleted: (id: number) => void;
  onStatusChange: (f: Feedback, s: Status) => void;
  onSetRead: (id: number, read: boolean) => void;
  onClosed: (id: number) => void;
}) {
  const q = useFeedback(id);
  const f = q.data;
  const triage = useTriage();
  const del = useDeleteFeedback();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const rail = useMediaQuery("(min-width: 1180px)");

  // Open at "Your turn", or at the end. A new message of yours scrolls to the end.
  const scroller = useRef<HTMLDivElement>(null);
  const count = f && !isPlaceholder(f) ? f.messages.length + f.notes.length : null;
  const lastCount = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || count === null) return;
    const before = lastCount.current;
    lastCount.current = count;
    if (before === null) {
      const turn = el.querySelector<HTMLElement>("[data-turn]");
      // If the whole thread is unanswered, the title stays in view.
      if (turn?.dataset.turn !== "first") el.scrollTop = turn ? turn.offsetTop - 12 : el.scrollHeight;
    } else if (count > before) el.scrollTop = el.scrollHeight;
  }, [count]);

  if (q.isError && !f) {
    return (
      <div className="flex flex-1 flex-col">
        <ThreadBar onClose={onClose} />
        <EmptyState icon={<X className="size-5" />} title="Couldn't open this feedback">
          {errorMessage(q.error)}
        </EmptyState>
      </div>
    );
  }
  if (!f) return <DetailSkeleton onClose={onClose} />;

  const project = projects.find((p) => p.id === f.projectId);
  const placeholder = isPlaceholder(f);
  const update = (patch: Parameters<typeof triage.update.mutate>[0]["patch"]) =>
    triage.update.mutate({ id: f.id, patch });
  const details = <Details f={f} loading={placeholder} />;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-surface">
      <ThreadHeader
        f={f}
        project={project}
        neighbours={neighbours}
        details={rail ? null : details}
        onClose={onClose}
        onNavigate={onNavigate}
        onSetRead={(read) => onSetRead(f.id, read)}
        onDelete={() => setConfirmDelete(true)}
      />

      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto px-5 pt-[18px] pb-2">
            <div className="mx-auto flex max-w-[760px] flex-col gap-3">
              <h1 className="text-lg leading-6 font-[650] tracking-[-0.015em] text-balance text-fg [overflow-wrap:anywhere]">
                {f.title}
              </h1>
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusMenu value={f.status} onChange={(s) => onStatusChange(f, s)} />
                <PriorityMenu value={f.priority} onChange={(p) => update({ priority: p })} />
                <KindMenu value={f.kind} onChange={(k) => update({ kind: k })} />
                <TagPicker value={f.tags} known={knownTags} onChange={(tags) => update({ tags })} />
              </div>
              <About metadata={f.metadata} />
              <Timeline f={f} loading={placeholder} />
            </div>
          </div>
          {!placeholder && <Composer f={f} project={project} onClosed={onClosed} />}
        </div>
        {rail && <aside className="w-56 shrink-0 overflow-y-auto border-l border-line px-4 py-5">{details}</aside>}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this feedback?"
        description="The conversation, its replies and private notes are removed permanently. The user's app will no longer be able to load the thread."
        confirmLabel="Delete"
        destructive
        loading={del.isPending}
        onConfirm={() =>
          del.mutate(f.id, {
            onSuccess: () => {
              setConfirmDelete(false);
              onDeleted(f.id);
            },
          })
        }
      />
    </div>
  );
}

function DetailSkeleton({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex flex-1 flex-col bg-surface">
      <ThreadBar onClose={onClose}>
        <Skeleton className="h-4 w-28" />
      </ThreadBar>
      <div className="w-full max-w-[800px] space-y-4 px-5 pt-[18px]">
        <Skeleton className="h-6 w-2/3" />
        <div className="flex gap-1.5">
          <Skeleton className="h-[26px] w-24" />
          <Skeleton className="h-[26px] w-20" />
          <Skeleton className="h-[26px] w-16" />
        </div>
        <Skeleton className="h-20 w-4/5" />
      </div>
    </div>
  );
}

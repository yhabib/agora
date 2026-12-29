import { useCallback } from "react";
import { toast } from "sonner";
import { useBulkUpdate, useMarkRead, useUpdateFeedback } from "../../api/queries";
import { OPEN_STATUSES, type Status } from "../../api/types";
import { STATUS_META } from "../domain";

const isClosed = (s: Status) => !OPEN_STATUSES.includes(s);

/** Triage actions with toasts + undo, shared by the list, keyboard shortcuts and the detail view. */
export function useTriage() {
  const update = useUpdateFeedback();
  const markRead = useMarkRead();
  const bulk = useBulkUpdate();

  /** Done and Declined also clear "needs you". The other statuses do not: the user has no reply yet. */
  const setStatus = useCallback(
    (id: number, status: Status, prev: Status | undefined, needsYou: boolean) => {
      const handles = needsYou && isClosed(status);
      if (prev === status) {
        if (handles) markRead.mutate({ id, read: true });
        return;
      }
      // Failures show as a toast from the mutation cache.
      const apply = async (next: Status, read: boolean | null) => {
        await update.mutateAsync({ id, patch: { status: next } });
        if (read !== null) await markRead.mutateAsync({ id, read });
      };
      void apply(status, handles ? true : null)
        .then(() =>
          toast.success(`Marked as ${STATUS_META[status].label}`, {
            id: `status-${id}`,
            action: prev
              ? { label: "Undo", onClick: () => void apply(prev, handles ? false : null).catch(() => {}) }
              : undefined,
          }),
        )
        .catch(() => {});
    },
    [update, markRead],
  );

  const setRead = useCallback(
    (id: number, read: boolean, opts?: { silent?: boolean }) => {
      markRead.mutate(
        { id, read },
        {
          onSuccess: () => {
            if (opts?.silent) return;
            toast(read ? "Marked handled" : "Marked as needs you", {
              id: `read-${id}`,
              action: { label: "Undo", onClick: () => markRead.mutate({ id, read: !read }) },
            });
          },
        },
      );
    },
    [markRead],
  );

  const bulkSet = useCallback(
    (ids: number[], patch: { status?: Status; read?: boolean }, onDone?: () => void) => {
      if (ids.length === 0) return;
      bulk.mutate(
        { ids, patch: patch.status && isClosed(patch.status) ? { ...patch, read: true } : patch },
        {
          onSuccess: (n) => {
            const what = patch.status
              ? `set to ${STATUS_META[patch.status].label}`
              : patch.read
                ? "marked handled"
                : "marked as needs you";
            toast.success(`${n} ${n === 1 ? "item" : "items"} ${what}`);
            onDone?.();
          },
        },
      );
    },
    [bulk],
  );

  return { setStatus, setRead, bulkSet, update };
}

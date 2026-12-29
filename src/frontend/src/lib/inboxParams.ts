import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";
import type { ListFilters } from "../api/queries";
import { KINDS, OPEN_STATUSES, PRIORITIES, STATUSES, type Kind, type Priority, type SortOrder } from "../api/types";

export type StatusFilter = "open" | "closed" | "all";

export interface InboxParams {
  status: StatusFilter;
  kind: Kind | null;
  priority: Priority | null;
  project: string | null;
  tag: string | null;
  sort: SortOrder;
  q: string;
}

const oneOf = <T extends string>(v: string | null, list: readonly T[]): T | null =>
  v !== null && (list as readonly string[]).includes(v) ? (v as T) : null;

export function parseInbox(sp: URLSearchParams): InboxParams {
  const s = sp.get("status");
  // A single status in an old link opens the tab that holds it.
  const single = oneOf(s, STATUSES);
  return {
    status:
      s === "all" || s === "closed" ? s : single && !OPEN_STATUSES.includes(single) ? "closed" : "open",
    kind: oneOf(sp.get("kind"), KINDS),
    priority: oneOf(sp.get("priority"), PRIORITIES),
    project: sp.get("project") || null,
    tag: sp.get("tag") || null,
    sort: oneOf(sp.get("sort"), ["newest", "oldest", "activity"] as const) ?? "activity",
    q: sp.get("q") ?? "",
  };
}

export function toFilters(p: InboxParams): ListFilters {
  return {
    projectId: p.project,
    status: null,
    kind: p.kind,
    priority: p.priority,
    tag: p.tag,
    search: p.q.trim() || null,
    unreadOnly: false,
    openOnly: p.status === "open",
    closedOnly: p.status === "closed",
    sort: p.sort,
  };
}

export function hasNarrowingFilters(p: InboxParams): boolean {
  return !!(p.project || p.kind || p.priority || p.tag || p.q.trim());
}

/** Inbox filters live in the URL so views are shareable and back-button friendly. */
export function useInboxParams() {
  const [sp, setSp] = useSearchParams();
  const params = useMemo(() => parseInbox(sp), [sp]);
  const update = useCallback(
    (patch: Partial<InboxParams>, opts?: { replace?: boolean }) => {
      setSp(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            const isDefault =
              v === null ||
              v === "" ||
              (k === "status" && v === "open") ||
              (k === "sort" && v === "activity");
            if (isDefault) next.delete(k);
            else next.set(k, String(v));
          }
          return next;
        },
        { replace: opts?.replace ?? false },
      );
    },
    [setSp],
  );
  return [params, update, sp] as const;
}

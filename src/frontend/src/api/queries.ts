import {
  useInfiniteQuery,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { useApi } from "../lib/session";
import { OPEN_STATUSES } from "./types";
import type {
  BulkPatch,
  CreateProjectInput,
  Feedback,
  FeedbackPatch,
  FeedbackSummary,
  ListQuery,
  ListResult,
  Project,
  UpdateProjectInput,
} from "./types";

export const PAGE_SIZE = 50;
export type ListFilters = Omit<ListQuery, "offset" | "limit">;

export const keys = {
  me: ["me"] as const,
  hasAdmin: ["hasAdmin"] as const,
  projects: ["projects"] as const,
  stats: ["stats"] as const,
  admins: ["admins"] as const,
  lists: ["feedback", "list"] as const,
  list: (f: ListFilters) => ["feedback", "list", f] as const,
  detail: (id: number) => ["feedback", "detail", id] as const,
  longestWaiting: ["feedback", "longest-waiting"] as const,
  latest: (projectId: string, at: number | null) => ["feedback", "latest", projectId, at] as const,
};

// ── Queries ──────────────────────────────────────────────────────────

export function useMe() {
  const api = useApi();
  return useQuery({ queryKey: keys.me, queryFn: () => api.whoami(), staleTime: 60_000 });
}

/** Asks if the install has an admin. Only the page for a person with no access needs it. */
export function useHasAdmin() {
  const api = useApi();
  return useQuery({ queryKey: keys.hasAdmin, queryFn: () => api.hasAdmin() });
}

/** `watch`: a project. Until its first feedback arrives, the list loads each 5 seconds. A hidden tab does not poll. */
export function useProjects(watch?: string) {
  const api = useApi();
  return useQuery({
    queryKey: keys.projects,
    queryFn: () => api.listProjects(),
    refetchInterval: (q) => (q.state.data?.find((p) => p.id === watch)?.lastFeedbackAt === null ? 5_000 : 60_000),
  });
}

export function useStats() {
  const api = useApi();
  return useQuery({ queryKey: keys.stats, queryFn: () => api.getStats(), refetchInterval: 60_000 });
}

export function useAdmins() {
  const api = useApi();
  return useQuery({ queryKey: keys.admins, queryFn: () => api.listAdmins() });
}

export function useFeedbackList(filters: ListFilters, enabled = true) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: keys.list(filters),
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.listFeedback({ ...filters, offset: pageParam, limit: PAGE_SIZE }),
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0);
      return loaded < last.total && last.items.length > 0 ? loaded : undefined;
    },
    placeholderData: (prev) => prev,
    refetchInterval: 60_000,
    enabled,
  });
}

const EVERYTHING: ListFilters = {
  projectId: null,
  status: null,
  kind: null,
  priority: null,
  tag: null,
  search: null,
  unreadOnly: false,
  openOnly: false,
  closedOnly: false,
  sort: "activity",
};

/** Every thread that needs you. A closed thread with a new user message is one of them. */
export function useNeedsYou(filters: ListFilters, enabled: boolean) {
  const needs = useFeedbackList({ ...filters, unreadOnly: true, openOnly: false }, enabled);
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = needs;
  // All pages load at once. A failed page waits for the next refetch.
  useEffect(() => {
    if (enabled && hasNextPage && !isFetchingNextPage && !isFetchNextPageError) void fetchNextPage();
  }, [enabled, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);
  return needs;
}

/**
 * The thread that needs you with the oldest last activity. That is the message that waits for an answer,
 * or a later one if the user wrote more than one time: a summary does not have the time of each message.
 */
export function useLongestWaiting() {
  const api = useApi();
  return useQuery({
    queryKey: keys.longestWaiting,
    queryFn: async () => {
      // The list starts with the newest activity, so the thread is the last one.
      const load = (offset: number) => api.listFeedback({ ...EVERYTHING, unreadOnly: true, offset, limit: PAGE_SIZE });
      const first = await load(0);
      const { items } = first.total > first.items.length ? await load(first.total - 1) : first;
      return items.at(-1) ?? first.items.at(-1) ?? null;
    },
    refetchInterval: 60_000,
  });
}

/** The newest thread of a project, with its metadata. It loads again when `lastFeedbackAt` changes. */
export function useLatestFeedback({ id, lastFeedbackAt }: Project) {
  const api = useApi();
  return useQuery({
    queryKey: keys.latest(id, lastFeedbackAt),
    queryFn: async () => {
      const r = await api.listFeedback({ ...EVERYTHING, projectId: id, sort: "newest", offset: 0, limit: 1 });
      return r.items[0] ? api.getFeedback(r.items[0].id) : null;
    },
    enabled: lastFeedbackAt !== null,
    placeholderData: (prev) => prev,
  });
}

/**
 * The inbox list. The "open" tab has two groups, "Needs you" and "Waiting". The groups come from
 * the flags of the loaded items, so an optimistic patch moves a row at once.
 */
export function useInbox(filters: ListFilters, tab: "open" | "closed" | "all") {
  const grouped = tab === "open";
  const closed = tab === "closed";
  const needs = useNeedsYou(filters, grouped);
  const rest = useFeedbackList(filters);
  const { sort } = filters;
  const data = useMemo(() => {
    const load = (q: typeof rest) => q.data?.pages.flatMap((p) => p.items) ?? [];
    const restItems = load(rest);
    const plain = (items: FeedbackSummary[]) => ({ needs: [], waiting: [], items, needsCount: 0, waitingCount: 0 });
    // A thread that you open again leaves the list at once.
    if (closed) return plain(restItems.filter((i) => !OPEN_STATUSES.includes(i.status)));
    if (!grouped) return plain(restItems);

    const time = (i: FeedbackSummary) => (sort === "activity" ? i.lastActivityAt : i.createdAt);
    // The order of the backend: by time, then by id.
    const order = sort === "oldest" ? 1 : -1;
    const all = [...new Map([...load(needs), ...restItems].map((i) => [i.id, i])).values()].sort(
      (a, b) => order * (time(a) - time(b) || a.id - b.id),
    );
    const total = rest.data?.pages[0]?.total ?? 0;
    const needsYou = all.filter((i) => i.unread);
    const waiting = all.filter((i) => !i.unread && OPEN_STATUSES.includes(i.status));
    const openNeeds = needsYou.filter((i) => OPEN_STATUSES.includes(i.status)).length;
    return {
      needs: needsYou,
      waiting,
      items: [...needsYou, ...waiting],
      needsCount: needsYou.length,
      waitingCount: Math.max(waiting.length, total - openNeeds),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grouped, closed, sort, needs.data, rest.data]);

  const active = [rest, ...(grouped ? [needs] : [])];
  return {
    ...data,
    isPending:
      active.some((q) => q.isPending) ||
      // After a change of the tab, the placeholder has the rows of the other tab.
      (closed &&
        rest.isPlaceholderData &&
        (data.items.length === 0 || !!rest.data?.pages.some((p) => p.items.some((i) => OPEN_STATUSES.includes(i.status))))),
    isError: active.some((q) => q.isError),
    error: active.find((q) => q.error)?.error,
    refetch: () => void Promise.all(active.map((q) => q.refetch())),
    hasNextPage: rest.hasNextPage,
    isFetchingNextPage: rest.isFetchingNextPage,
    fetchNextPage: rest.fetchNextPage,
  };
}

export function useFeedback(id: number | null) {
  const api = useApi();
  const qc = useQueryClient();
  return useQuery({
    queryKey: keys.detail(id ?? -1),
    queryFn: () => api.getFeedback(id!),
    enabled: id !== null,
    // Paint instantly from the list row while the full record loads.
    placeholderData: () => (id === null ? undefined : summaryAsPlaceholder(qc, id)),
  });
}

function summaryAsPlaceholder(qc: QueryClient, id: number): Feedback | undefined {
  for (const [, data] of qc.getQueriesData<InfiniteData<ListResult>>({ queryKey: keys.lists })) {
    const s = data?.pages.flatMap((p) => p.items).find((i) => i.id === id);
    if (s) {
      return {
        ...s,
        message: s.preview,
        userId: null,
        metadata: [],
        messages: [],
        notes: [],
        // marks this as a placeholder for the detail view
        __placeholder: true,
      } as Feedback;
    }
  }
  return undefined;
}

export function isPlaceholder(f: Feedback | undefined): boolean {
  return !!f && "__placeholder" in f;
}

// ── Cache helpers ────────────────────────────────────────────────────

type ListSnapshot = Array<[readonly unknown[], InfiniteData<ListResult> | undefined]>;

function patchLists(qc: QueryClient, fn: (s: FeedbackSummary) => FeedbackSummary | null): ListSnapshot {
  const snapshot = qc.getQueriesData<InfiniteData<ListResult>>({ queryKey: keys.lists });
  qc.setQueriesData<InfiniteData<ListResult>>({ queryKey: keys.lists }, (data) => {
    if (!data) return data;
    return {
      ...data,
      pages: data.pages.map((p) => {
        const items = p.items.map(fn).filter((x): x is FeedbackSummary => x !== null);
        return { ...p, items, total: p.total - (p.items.length - items.length) };
      }),
    };
  });
  return snapshot;
}

function restoreLists(qc: QueryClient, snapshot: ListSnapshot) {
  for (const [key, data] of snapshot) qc.setQueryData(key, data);
}

function toSummaryPatch(f: Feedback): Partial<FeedbackSummary> {
  return {
    status: f.status,
    priority: f.priority,
    kind: f.kind,
    tags: f.tags,
    unread: f.unread,
    messageCount: f.messages.length,
    lastActivityAt: f.lastActivityAt,
    updatedAt: f.updatedAt,
  };
}

function writeDetail(qc: QueryClient, f: Feedback) {
  qc.setQueryData(keys.detail(f.id), f);
  patchLists(qc, (s) => (s.id === f.id ? { ...s, ...toSummaryPatch(f) } : s));
}

/** Counts (sidebar badges, overview) depend on almost every mutation. */
function invalidateCounts(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: keys.stats });
  void qc.invalidateQueries({ queryKey: keys.longestWaiting });
  void qc.invalidateQueries({ queryKey: keys.projects });
}

// ── Feedback mutations ───────────────────────────────────────────────

export function useMarkRead() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, read }: { id: number; read: boolean; silent?: boolean }) => api.markRead(id, read),
    onMutate: ({ id, read }) => {
      // No cancelQueries here: this fires right as the detail opens, and cancelling
      // its first fetch would strand the view on placeholder data.
      const prev = qc.getQueryData<Feedback>(keys.detail(id));
      if (prev && !isPlaceholder(prev)) qc.setQueryData(keys.detail(id), { ...prev, unread: !read });
      const lists = patchLists(qc, (s) => (s.id === id ? { ...s, unread: !read } : s));
      return { prev, lists };
    },
    onError: (_e, { id }, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.detail(id), ctx.prev);
      if (ctx?.lists) restoreLists(qc, ctx.lists);
    },
    onSettled: () => {
      // Mark lists stale without yanking rows out from under the cursor.
      void qc.invalidateQueries({ queryKey: keys.lists, refetchType: "none" });
      invalidateCounts(qc);
    },
  });
}

export function useUpdateFeedback() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: FeedbackPatch }) => api.updateFeedback(id, patch),
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: keys.detail(id) });
      const prev = qc.getQueryData<Feedback>(keys.detail(id));
      if (prev) qc.setQueryData(keys.detail(id), { ...prev, ...patch });
      const lists = patchLists(qc, (s) => (s.id === id ? { ...s, ...patch } : s));
      return { prev, lists };
    },
    onError: (_e, { id }, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.detail(id), ctx.prev);
      if (ctx?.lists) restoreLists(qc, ctx.lists);
    },
    onSuccess: (f) => writeDetail(qc, f),
    onSettled: (_d, _e, { patch }) => {
      void qc.invalidateQueries({
        queryKey: keys.lists,
        refetchType: patch.status || patch.tags ? "active" : "none",
      });
      invalidateCounts(qc);
    },
  });
}

export function useBulkUpdate() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, patch }: { ids: number[]; patch: BulkPatch }) => api.bulkUpdate(ids, patch),
    onMutate: async ({ ids, patch }) => {
      const set = new Set(ids);
      const lists = patchLists(qc, (s) =>
        set.has(s.id)
          ? {
              ...s,
              ...(patch.status ? { status: patch.status } : {}),
              ...(patch.read !== undefined ? { unread: !patch.read } : {}),
            }
          : s,
      );
      for (const id of ids) {
        const prev = qc.getQueryData<Feedback>(keys.detail(id));
        if (prev)
          qc.setQueryData(keys.detail(id), {
            ...prev,
            ...(patch.status ? { status: patch.status } : {}),
            ...(patch.read !== undefined ? { unread: !patch.read } : {}),
          });
      }
      return { lists };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.lists) restoreLists(qc, ctx.lists);
    },
    onSettled: (_d, _e, { ids, patch }) => {
      void qc.invalidateQueries({ queryKey: keys.lists, refetchType: patch.status ? "active" : "none" });
      for (const id of ids) void qc.invalidateQueries({ queryKey: keys.detail(id), refetchType: "none" });
      invalidateCounts(qc);
    },
  });
}

const WRITE_KEY = ["feedback", "write"] as const;

/** True while a reply or a note of this thread is on its way, from any composer. */
export function useIsWriting(id: number) {
  return useIsMutating({ mutationKey: WRITE_KEY, predicate: (m) => (m.state.variables as { id?: number })?.id === id }) > 0;
}

function useFeedbackWrite<V>(fn: (v: V) => Promise<Feedback>, silent = false) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: WRITE_KEY,
    mutationFn: fn,
    meta: silent ? { silent: true } : undefined,
    onSuccess: (f) => {
      writeDetail(qc, f);
      void qc.invalidateQueries({ queryKey: keys.lists, refetchType: "none" });
      invalidateCounts(qc);
    },
  });
}

export function useReply() {
  const api = useApi();
  // The composer shows the error.
  return useFeedbackWrite(({ id, body }: { id: number; body: string }) => api.reply(id, body), true);
}

export function useAddNote() {
  const api = useApi();
  // The composer shows the error.
  return useFeedbackWrite(({ id, body }: { id: number; body: string }) => api.addNote(id, body), true);
}

export function useDeleteNote() {
  const api = useApi();
  return useFeedbackWrite(({ id, noteId }: { id: number; noteId: number }) => api.deleteNote(id, noteId));
}

export function useDeleteFeedback() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.deleteFeedback(id),
    onSuccess: (_d, id) => {
      patchLists(qc, (s) => (s.id === id ? null : s));
      qc.removeQueries({ queryKey: keys.detail(id) });
      void qc.invalidateQueries({ queryKey: keys.lists });
      invalidateCounts(qc);
    },
  });
}

// ── Projects & admins ───────────────────────────────────────────────

function useProjectWrite<V>(fn: (v: V) => Promise<Project>, silent = false) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    meta: silent ? { silent: true } : undefined,
    onSuccess: (p) => {
      qc.setQueryData<Project[]>(keys.projects, (list) => {
        if (!list) return [p];
        return list.some((x) => x.id === p.id) ? list.map((x) => (x.id === p.id ? p : x)) : [...list, p];
      });
      void qc.invalidateQueries({ queryKey: keys.projects });
    },
  });
}

export function useCreateProject() {
  const api = useApi();
  // Errors are shown inline in the form, not as toasts.
  return useProjectWrite((input: CreateProjectInput) => api.createProject(input), true);
}

export function useUpdateProject() {
  const api = useApi();
  return useProjectWrite(({ id, input }: { id: string; input: UpdateProjectInput }) => api.updateProject(id, input), true);
}

export function useArchiveProject() {
  const api = useApi();
  return useProjectWrite(({ id, archived }: { id: string; archived: boolean }) => api.setProjectArchived(id, archived));
}

export function useRotateKey() {
  const api = useApi();
  return useProjectWrite((id: string) => api.rotateProjectKey(id));
}

export function useResetLimits() {
  const api = useApi();
  return useProjectWrite((id: string) => api.resetLimits(id));
}

export function useDeleteProject() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteProject(id),
    onSuccess: (_d, id) => {
      qc.setQueryData<Project[]>(keys.projects, (l) => l?.filter((p) => p.id !== id));
      void qc.invalidateQueries({ queryKey: ["feedback"] });
      invalidateCounts(qc);
    },
  });
}

export function useAddAdmin() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: string) => api.addAdmin(p),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.admins }),
  });
}

export function useRemoveAdmin() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: string) => api.removeAdmin(p),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.admins }),
  });
}

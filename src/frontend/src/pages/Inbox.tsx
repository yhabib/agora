import { ChevronDown, ListChecks, Mail, RefreshCw, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useNavigationType, useParams } from "react-router";
import { useFeedback, useInbox, useProjects, useStats } from "../api/queries";
import { OPEN_STATUSES, STATUSES, errorMessage, type Feedback, type FeedbackSummary, type Status } from "../api/types";
import { MobileBar } from "../components/AppShell";
import { STATUS_META, StatusIcon } from "../components/domain";
import { useTriage } from "../components/inbox/actions";
import { FilterChips, FilterMenu, SearchBox } from "../components/inbox/Filters";
import { FeedbackRow, RowSkeleton } from "../components/inbox/Row";
import { FirstStep } from "../components/inbox/FirstStep";
import { Summary } from "../components/inbox/Summary";
import { Button, EmptyState, IconButton, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, Segmented } from "../components/ui";
import { cn } from "../lib/cn";
import { LIST_ID, focusList } from "../lib/focus";
import { useHotkeys } from "../lib/hotkeys";
import { hasNarrowingFilters, toFilters, useInboxParams, type StatusFilter } from "../lib/inboxParams";
import { useDebounced, useMediaQuery } from "../lib/useDebounced";
import { FeedbackDetail } from "./FeedbackDetail";

export function InboxPage() {
  const { id: idParam } = useParams();
  const openId = idParam && /^\d+$/.test(idParam) ? Number(idParam) : null;
  const navigate = useNavigate();
  const [params, update] = useInboxParams();
  const desktop = useMediaQuery("(min-width: 768px)");
  const projects = useProjects();
  const projectList = useMemo(() => projects.data ?? [], [projects.data]);
  const projectById = useMemo(() => new Map(projectList.map((p) => [p.id, p])), [projectList]);
  const triage = useTriage();

  // ── Search (debounced into the URL) ────────────────────────────────
  const [q, setQ] = useState(params.q);
  const [lastUrlQ, setLastUrlQ] = useState(params.q);
  const navigationType = useNavigationType();
  if (params.q !== lastUrlQ) {
    setLastUrlQ(params.q);
    // Only this field replaces the text in the URL, and you can type more before the URL changes.
    if (navigationType !== "REPLACE") setQ(params.q);
  }
  const debouncedQ = useDebounced(q, 250);
  useEffect(() => {
    if (debouncedQ !== params.q) update({ q: debouncedQ }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);
  const searchRef = useRef<HTMLInputElement>(null);

  // ── Data ───────────────────────────────────────────────────────────
  const filters = useMemo(() => toFilters(params), [params]);
  const list = useInbox(filters, params.status);
  const { items } = list;
  const stats = useStats();
  // The first word of the name, unless two projects share it.
  const shortNames = useMemo(() => {
    const first = (name: string) => name.trim().split(/\s+/)[0];
    return new Map(
      projectList.map((p) => {
        const shared = projectList.some((o) => o.id !== p.id && first(o.name) === first(p.name));
        return [p.id, shared ? p.name : first(p.name)];
      }),
    );
  }, [projectList]);
  const knownTags = useMemo(() => {
    const s = new Set<string>();
    for (const i of items) i.tags.forEach((t) => s.add(t));
    if (params.tag) s.add(params.tag);
    return [...s].sort();
  }, [items, params.tag]);

  // ── Cursor & selection ─────────────────────────────────────────────
  const [cursorId, setCursorId] = useState<number | null>(openId);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const anchor = useRef<number | null>(null);
  const [lastOpen, setLastOpen] = useState(openId);
  if (openId !== lastOpen) {
    setLastOpen(openId);
    if (openId !== null) setCursorId(openId);
  }
  const cursorIndex = cursorId === null ? -1 : items.findIndex((i) => i.id === cursorId);

  // Clear selection when the filter set changes.
  const filterKey = JSON.stringify([params.status, filters]);
  const [lastFilterKey, setLastFilterKey] = useState(filterKey);
  if (filterKey !== lastFilterKey) {
    setLastFilterKey(filterKey);
    setSelected(new Set());
  }

  const listRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (cursorId === null) return;
    document.getElementById(`row-${cursorId}`)?.scrollIntoView({ block: "nearest" });
  }, [cursorId]);

  // The search of the window: a delayed call must not write the filters of an old render.
  const open = useCallback(
    (id: number | null, replace = false) => {
      navigate({ pathname: id === null ? "/" : `/inbox/${id}`, search: window.location.search }, { replace });
    },
    [navigate],
  );

  const toggle = useCallback(
    (id: number, shift: boolean) => {
      setSelected((prev) => {
        const next = new Set(prev);
        if (shift && anchor.current !== null) {
          const a = items.findIndex((i) => i.id === anchor.current);
          const b = items.findIndex((i) => i.id === id);
          if (a >= 0 && b >= 0) {
            const [lo, hi] = a < b ? [a, b] : [b, a];
            for (let i = lo; i <= hi; i++) next.add(items[i].id);
            return next;
          }
        }
        if (next.has(id)) next.delete(id);
        else next.add(id);
        anchor.current = id;
        return next;
      });
    },
    [items],
  );

  const onRowClick = useCallback(
    (id: number, e: React.MouseEvent) => {
      if (e.shiftKey || e.metaKey || e.ctrlKey) {
        toggle(id, e.shiftKey);
        return;
      }
      setCursorId(id);
      anchor.current = id;
      open(id);
    },
    [open, toggle],
  );

  const move = (delta: number) => {
    if (items.length === 0) return;
    const base = cursorIndex === -1 ? (delta > 0 ? -1 : items.length) : cursorIndex;
    const next = items[Math.max(0, Math.min(items.length - 1, base + delta))];
    setCursorId(next.id);
    // With a reading pane open, j/k flips through conversations directly.
    if (openId !== null && desktop) open(next.id, true);
    if (delta > 0 && base + delta >= items.length - 5 && list.hasNextPage && !list.isFetchingNextPage) {
      void list.fetchNextPage();
    }
  };

  /** "[" and "]": the previous and the next thread, when a thread is open. */
  const step = (delta: number) => {
    if (openId === null) return;
    const next = items[items.findIndex((i) => i.id === openId) + delta];
    if (next) open(next.id, true);
  };

  // A thread that left the list, for example a closed one, is still the target of the keys.
  const openDetail = useFeedback(openId).data;
  const target = (): { id: number; status: Status; unread: boolean } | undefined =>
    items.find((i) => i.id === (openId ?? cursorId)) ?? (openId !== null ? openDetail : undefined);

  /** After a triage action removes the open item from the view, advance to the neighbour. */
  const advanceFrom = (id: number) => {
    const idx = items.findIndex((i) => i.id === id);
    // A thread outside the list has no neighbour, so it stays open.
    if (idx < 0) return;
    const next = items[idx + 1] ?? items[idx - 1];
    // A delayed call must not move the user away from a thread they opened in the meantime.
    setCursorId((current) => (current === id ? (next?.id ?? null) : current));
    // The URL, not `openId`: a delayed call holds the `openId` of an old render.
    if (window.location.pathname === `/inbox/${id}`) open(next && desktop ? next.id : null, true);
  };

  /** After "Send and close": the next thread that needs you, or the list. */
  const openNextNeedsYou = (id: number) => {
    // You can move to another thread while the reply is on its way.
    if (window.location.pathname !== `/inbox/${id}`) return;
    const from = items.findIndex((i) => i.id === id);
    const next = [...items.slice(from + 1), ...items.slice(0, from + 1)].find((i) => i.unread && i.id !== id);
    setCursorId(next?.id ?? null);
    open(next?.id ?? null, true);
    focusList();
  };

  const selectedIds = [...selected];

  /** True if a status change takes the row out of the current view or out of "Needs you". */
  const leavesView = (s: Status) => params.status !== "all" && OPEN_STATUSES.includes(s) !== (params.status === "open");

  // A row fades before it leaves after a pointer action. Keyboard actions do not animate.
  const [leaving, setLeaving] = useState<Set<number>>(new Set());
  const fadeThen = (ids: number[], act: () => void) => {
    setLeaving((current) => new Set([...current, ...ids]));
    window.setTimeout(() => {
      act();
      setLeaving((current) => new Set([...current].filter((i) => !ids.includes(i))));
    }, 180);
  };
  const statusShortcut = (n: number) => () => {
    const s = STATUSES[n - 1];
    if (selectedIds.length) return triage.bulkSet(selectedIds, { status: s }, () => setSelected(new Set()));
    const t = target();
    if (!t) return;
    if (leavesView(s)) advanceFrom(t.id);
    triage.setStatus(t.id, s, t.status, t.unread);
  };

  /** "e": clear "needs you", then move to the next row. */
  const markHandled = () => {
    focusList();
    if (selectedIds.length) return triage.bulkSet(selectedIds, { read: true }, () => setSelected(new Set()));
    const t = target();
    if (!t) return;
    if (t.unread) triage.setRead(t.id, true);
    advanceFrom(t.id);
  };

  useHotkeys({
    j: () => move(1),
    k: () => move(-1),
    ArrowDown: () => move(1),
    ArrowUp: () => move(-1),
    "[": () => step(-1),
    "]": () => step(1),
    Enter: () => {
      if (cursorId !== null) open(cursorId);
    },
    o: () => {
      if (cursorId !== null) open(cursorId);
    },
    Escape: () => {
      if (selected.size) setSelected(new Set());
      else if (openId !== null) open(null);
    },
    x: () => {
      if (cursorId !== null) toggle(cursorId, false);
    },
    "/": () => searchRef.current?.focus(),
    e: markHandled,
    u: () => {
      if (selectedIds.length) return triage.bulkSet(selectedIds, { read: false }, () => setSelected(new Set()));
      const t = target();
      if (t && !t.unread) triage.setRead(t.id, false);
    },
    "1": statusShortcut(1),
    "2": statusShortcut(2),
    "3": statusShortcut(3),
    "4": statusShortcut(4),
    "5": statusShortcut(5),
  });

  // ── Infinite scroll ────────────────────────────────────────────────
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
      },
      { rootMargin: "240px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [list]);

  const showList = desktop || openId === null;
  const showDetail = desktop || openId !== null;
  const narrowed = hasNarrowingFilters(params);

  const onDeleted = (id: number) => advanceFrom(id);
  const neighbours = (id: number) => {
    const idx = items.findIndex((i) => i.id === id);
    return { prev: idx > 0 ? items[idx - 1].id : null, next: idx >= 0 && idx < items.length - 1 ? items[idx + 1].id : null };
  };

  const row = (item: FeedbackSummary) => (
    <FeedbackRow
      key={item.id}
      item={item}
      project={projectById.get(item.projectId)}
      projectName={params.project ? null : (shortNames.get(item.projectId) ?? item.projectId)}
      open={item.id === openId}
      cursor={item.id === cursorId}
      checked={selected.has(item.id)}
      selecting={selected.size > 0}
      leaving={leaving.has(item.id)}
      onOpen={onRowClick}
      onToggle={toggle}
    />
  );

  return (
    <div className="flex min-h-0 flex-1">
      {showList && (
        <section
          aria-label="Feedback list"
          className="relative flex min-h-0 w-full flex-col border-line bg-surface md:w-[352px] md:shrink-0 md:border-r"
        >
          <MobileBar title="Inbox" />
          <header className="shrink-0">
            <div className="flex items-center gap-2 px-3 pt-2.5">
              <h1 className="text-xl font-[650] tracking-[-0.02em] max-md:hidden">Inbox</h1>
              <Segmented<StatusFilter>
                plain
                label="Status"
                className="ml-auto max-md:mr-auto max-md:ml-0"
                value={params.status}
                onChange={(status) => update({ status })}
                options={[
                  { value: "open", label: "Open" },
                  { value: "closed", label: "Closed" },
                  { value: "all", label: "All" },
                ]}
              />
            </div>
            <div className="flex items-center gap-2 px-3 py-2.5">
              <SearchBox ref={searchRef} value={q} onChange={setQ} className="flex-1" />
              <FilterMenu params={params} update={update} projects={projectList} tags={knownTags} />
            </div>
            <FilterChips params={params} update={update} projects={projectList} />
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto border-t border-line">
            {list.isPending ? (
              <div aria-busy>
                {Array.from({ length: 8 }, (_, i) => (
                  <RowSkeleton key={i} />
                ))}
              </div>
            ) : list.isError && items.length === 0 ? (
              <EmptyState
                icon={<RefreshCw className="size-5" />}
                title="Couldn't load feedback"
                action={
                  <Button onClick={list.refetch}>
                    <RefreshCw className="size-3.5" /> Try again
                  </Button>
                }
              >
                {errorMessage(list.error)}
              </EmptyState>
            ) : items.length === 0 && narrowed && !list.hasNextPage ? (
              <EmptyState
                title="No result."
                action={
                  <Button
                    onClick={() => {
                      setQ("");
                      update({ project: null, kind: null, priority: null, tag: null, q: "" });
                    }}
                  >
                    Clear filters
                  </Button>
                }
              />
            ) : items.length === 0 && stats.data?.total === 0 ? (
              // On a wide screen, the thread area shows the next step.
              desktop || params.status !== "open" || !projects.data ? (
                <EmptyState title="No feedback here." />
              ) : (
                <FirstStep projects={projects.data} />
              )
            ) : (
              <>
                <div ref={listRef} id={LIST_ID}
                  role="listbox"
                  aria-label="Feedback"
                  aria-multiselectable
                  aria-activedescendant={cursorIndex >= 0 ? `row-${cursorId}` : undefined}
                  tabIndex={0}
                  onFocus={(e) => {
                    // Not after a click: the scroll to the first row would move the row under the pointer.
                    if (cursorIndex < 0 && items.length && e.target.matches(":focus-visible")) setCursorId(items[0].id);
                  }}
                  // The cursor row shows where the focus is.
                  className="pb-20 focus-visible:outline-none"
                >
                  {params.status === "open" ? (
                    <>
                      <Group label="Needs you" count={list.needsCount} signal>
                        {list.needs.length ? (
                          list.needs.map(row)
                        ) : (
                          <li role="presentation" className="px-3.5 py-3 text-sm text-fg-muted">
                            Nothing needs you.
                          </li>
                        )}
                      </Group>
                      {list.waiting.length > 0 && (
                        <Group label="Waiting" count={list.waitingCount} hint="no action needed">
                          {list.waiting.map(row)}
                        </Group>
                      )}
                    </>
                  ) : (
                    <ul role="presentation">{items.map(row)}</ul>
                  )}
                  {items.length === 0 && params.status === "closed" && !list.hasNextPage && (
                    <p className="px-3.5 py-3 text-sm text-fg-muted">No closed feedback.</p>
                  )}
                </div>
                <div ref={sentinel} className="-mt-20 flex h-20 items-start justify-center pt-3">
                  {list.hasNextPage && (
                    <Button size="sm" variant="ghost" loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
                      Load more
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>

          {selected.size > 0 && (
            <BulkBar
              count={selected.size}
              onClear={() => setSelected(new Set())}
              onSelectAll={() => setSelected(new Set(items.map((i) => i.id)))}
              allSelected={selected.size === items.length}
              onRead={(read) => {
                const act = () => triage.bulkSet(selectedIds, { read }, () => setSelected(new Set()));
                if (read && params.status === "open") fadeThen(selectedIds, act);
                else act();
              }}
              onStatus={(status) => {
                const act = () => triage.bulkSet(selectedIds, { status }, () => setSelected(new Set()));
                if (leavesView(status)) fadeThen(selectedIds, act);
                else act();
              }}
            />
          )}
        </section>
      )}

      {showDetail && (
        <section aria-label="Feedback detail" className="flex min-h-0 min-w-0 flex-1 flex-col bg-bg">
          {openId === null ? (
            <Summary projects={projects.data} />
          ) : (
            <FeedbackDetail
              key={openId}
              id={openId}
              projects={projectList}
              knownTags={knownTags}
              onClose={() => open(null)}
              onNavigate={(id) => open(id, true)}
              neighbours={neighbours(openId)}
              onDeleted={onDeleted}
              onSetRead={(id, read) => {
                if (read && params.status === "open") fadeThen([id], () => triage.setRead(id, true));
                else triage.setRead(id, read);
              }}
              onClosed={openNextNeedsYou}
              onStatusChange={(f: Feedback, status) => {
                const act = () => {
                  if (leavesView(status) && desktop) advanceFrom(f.id);
                  triage.setStatus(f.id, status, f.status, f.unread);
                };
                if (leavesView(status)) fadeThen([f.id], act);
                else act();
              }}
            />
          )}
        </section>
      )}
    </div>
  );
}

function BulkBar({
  count,
  onClear,
  onSelectAll,
  allSelected,
  onRead,
  onStatus,
}: {
  count: number;
  onClear: () => void;
  onSelectAll: () => void;
  allSelected: boolean;
  onRead: (read: boolean) => void;
  onStatus: (s: (typeof STATUSES)[number]) => void;
}) {
  return (
    <div className="anim-rise absolute inset-x-3 bottom-3 z-30 flex items-center gap-1 rounded-xl border border-line bg-surface p-1.5 pl-3 shadow-lg">
      <span className="mr-auto text-sm font-medium whitespace-nowrap tabular-nums">{count} selected</span>
      <Button size="sm" variant="ghost" onClick={() => onRead(true)}>
        Handled
      </Button>
      <Menu>
        <MenuTrigger asChild>
          <Button size="sm">
            More <ChevronDown className="size-3 opacity-60" />
          </Button>
        </MenuTrigger>
        <MenuContent align="end" side="top">
          <MenuItem icon={<Mail className="size-3.5" />} onSelect={() => onRead(false)} shortcut="U">
            Needs you
          </MenuItem>
          <MenuSeparator />
          {STATUSES.map((s) => (
            <MenuItem key={s} icon={<StatusIcon status={s} />} onSelect={() => onStatus(s)} shortcut={STATUS_META[s].key}>
              {STATUS_META[s].label}
            </MenuItem>
          ))}
          {!allSelected && (
            <>
              <MenuSeparator />
              <MenuItem icon={<ListChecks className="size-3.5" />} onSelect={onSelectAll}>
                Select all
              </MenuItem>
            </>
          )}
        </MenuContent>
      </Menu>
      <IconButton label="Clear selection" tooltip="Clear selection (Esc)" className="max-md:size-11" onClick={onClear}>
        <X className="size-4" />
      </IconButton>
    </div>
  );
}

function Group({
  label,
  count,
  hint,
  signal,
  children,
}: {
  label: string;
  count: number;
  hint?: string;
  signal?: boolean;
  children: ReactNode;
}) {
  return (
    <div role="group" aria-label={label} className="border-t border-line first:border-t-0">
      <div
        aria-hidden
        className={cn(
          "sticky top-0 z-20 flex h-8 items-center gap-2 bg-surface px-3 text-xs font-semibold",
          signal ? "text-signal-text" : "text-fg-muted",
        )}
      >
        {label}
        <span className={cn("font-medium tabular-nums", !signal && "text-fg-subtle")}>{count}</span>
        {hint && <span className="ml-auto font-normal text-fg-subtle">{hint}</span>}
      </div>
      <ul role="presentation">{children}</ul>
    </div>
  );
}

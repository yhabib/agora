import { ListFilter, Search, X } from "lucide-react";
import { forwardRef, useState, type ReactNode } from "react";
import { KINDS, PRIORITIES, type Project } from "../../api/types";
import { cn } from "../../lib/cn";
import { useHotkeys } from "../../lib/hotkeys";
import type { InboxParams } from "../../lib/inboxParams";
import {
  KIND_META,
  KindIcon,
  PRIORITY_META,
  PriorityIcon,
  ProjectDot,
} from "../domain";
import { Button, Kbd, Menu, MenuCheckItem, MenuContent, MenuLabel, MenuSeparator, MenuTrigger } from "../ui";

export const SearchBox = forwardRef<
  HTMLInputElement,
  { value: string; onChange: (v: string) => void; className?: string }
>(function SearchBox({ value, onChange, className }, ref) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-fg-subtle" />
      <input
        ref={ref}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            if (value) onChange("");
            else e.currentTarget.blur();
            e.preventDefault();
            e.stopPropagation();
          }
          if (e.key === "Enter" || e.key === "ArrowDown") e.currentTarget.blur();
        }}
        placeholder="Search"
        aria-label="Search feedback"
        className="peer h-8 w-full rounded-lg border border-control bg-surface pr-8 pl-8 text-sm text-fg placeholder:text-fg-subtle focus:border-fg max-md:h-11 max-md:text-[16px] [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="absolute top-1/2 right-1.5 flex size-5 -translate-y-1/2 items-center justify-center rounded text-fg-subtle max-md:after:absolute max-md:after:-inset-3 hover:bg-hover hover:text-fg"
        >
          <X className="size-3.5" />
        </button>
      ) : (
        <Kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 peer-focus:opacity-0 max-md:hidden">/</Kbd>
      )}
    </div>
  );
});

const SORTS = [
  { value: "activity", label: "Last activity" },
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
] as const;

type Update = (p: Partial<InboxParams>) => void;

/** One button for each filter and the sort order. */
export function FilterMenu({
  params,
  update,
  projects,
  tags,
}: {
  params: InboxParams;
  update: Update;
  projects: Project[];
  tags: string[];
}) {
  const [open, setOpen] = useState(false);
  useHotkeys({ f: () => setOpen(true) });

  return (
    <Menu open={open} onOpenChange={setOpen}>
      <MenuTrigger asChild>
        <Button variant="secondary">
          <ListFilter className="size-3.5 text-fg-muted" />
          Filter
        </Button>
      </MenuTrigger>
      <MenuContent align="end" className="w-56">
        <MenuLabel>Kind</MenuLabel>
        {KINDS.map((k) => (
          <MenuCheckItem
            key={k}
            checked={params.kind === k}
            onSelect={() => update({ kind: params.kind === k ? null : k })}
            icon={<KindIcon kind={k} />}
          >
            {KIND_META[k].label}
          </MenuCheckItem>
        ))}
        <MenuSeparator />
        <MenuLabel>Priority</MenuLabel>
        {PRIORITIES.map((p) => (
          <MenuCheckItem
            key={p}
            checked={params.priority === p}
            onSelect={() => update({ priority: params.priority === p ? null : p })}
            icon={<PriorityIcon priority={p} />}
          >
            {PRIORITY_META[p].label}
          </MenuCheckItem>
        ))}
        {projects.length > 0 && (
          <>
            <MenuSeparator />
            <MenuLabel>Project</MenuLabel>
            {projects.map((p) => (
              <MenuCheckItem
                key={p.id}
                checked={params.project === p.id}
                onSelect={() => update({ project: params.project === p.id ? null : p.id })}
                icon={<ProjectDot color={p.color} />}
              >
                {p.name}
                {p.archived && <span className="ml-1.5 text-xs text-fg-subtle">archived</span>}
              </MenuCheckItem>
            ))}
          </>
        )}
        {tags.length > 0 && (
          <>
            <MenuSeparator />
            <MenuLabel>Tag</MenuLabel>
            {tags.map((t) => (
              <MenuCheckItem key={t} checked={params.tag === t} onSelect={() => update({ tag: params.tag === t ? null : t })}>
                {t}
              </MenuCheckItem>
            ))}
          </>
        )}
        <MenuSeparator />
        <MenuLabel>Sort</MenuLabel>
        {SORTS.map((o) => (
          <MenuCheckItem key={o.value} checked={params.sort === o.value} onSelect={() => update({ sort: o.value })}>
            {o.label}
          </MenuCheckItem>
        ))}
      </MenuContent>
    </Menu>
  );
}

/** The active filters, each with a remove button. */
export function FilterChips({ params, update, projects }: { params: InboxParams; update: Update; projects: Project[] }) {
  const project = projects.find((p) => p.id === params.project);
  const chips: Array<{ key: "kind" | "priority" | "project" | "tag"; label: string; icon?: ReactNode }> = [];
  if (params.kind) chips.push({ key: "kind", label: KIND_META[params.kind].label, icon: <KindIcon kind={params.kind} /> });
  if (params.priority)
    chips.push({ key: "priority", label: PRIORITY_META[params.priority].label, icon: <PriorityIcon priority={params.priority} /> });
  if (params.project)
    chips.push({ key: "project", label: project?.name ?? params.project, icon: <ProjectDot color={project?.color} /> });
  if (params.tag) chips.push({ key: "tag", label: `#${params.tag}` });
  if (chips.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5 px-3 pb-2.5">
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          aria-label={`Remove filter ${c.label}`}
          onClick={() => update({ [c.key]: null })}
          className="press inline-flex h-7 max-w-full items-center gap-1.5 rounded-lg border border-line-strong px-2 text-sm font-medium text-fg hover:bg-hover max-md:h-11"
        >
          {c.icon}
          <span className="truncate">{c.label}</span>
          <X className="size-3 shrink-0 text-fg-subtle" />
        </button>
      ))}
    </div>
  );
}

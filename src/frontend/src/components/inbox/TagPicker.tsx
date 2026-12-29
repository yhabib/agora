import { Check, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "../../lib/cn";
import { Tag } from "../domain";
import { Popover, PopoverContent, PopoverTrigger } from "../ui";

const normalize = (t: string) => t.trim().toLowerCase().replace(/\s+/g, "-").slice(0, 32);

/** Combobox: toggle existing tags or create a new one. */
export function TagPicker({
  value,
  known,
  onChange,
}: {
  value: string[];
  known: string[];
  onChange: (tags: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);

  const options = useMemo(() => {
    const all = [...value, ...[...new Set(known)].filter((t) => !value.includes(t)).sort()];
    const nq = normalize(q);
    const filtered = nq ? all.filter((t) => t.includes(nq)) : all;
    const create = nq && !all.includes(nq) ? [{ create: true as const, tag: nq }] : [];
    return [...create, ...filtered.map((tag) => ({ create: false as const, tag }))];
  }, [known, value, q]);

  const toggle = (tag: string) => {
    onChange(value.includes(tag) ? value.filter((t) => t !== tag) : [...value, tag]);
    setQ("");
    setActive(0);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQ("");
      }}
    >
      <PopoverTrigger asChild>
        <button type="button" aria-label="Edit tags" className="press flex max-w-full flex-wrap items-center gap-1.5 rounded-lg max-md:min-h-11">
          {value.map((t) => (
            <Tag key={t} large>
              {t}
            </Tag>
          ))}
          <span className="inline-flex h-[26px] items-center gap-1 rounded-lg border border-dashed border-line-strong px-2 text-sm font-medium text-fg-muted hover:bg-hover">
            <Plus className="size-3.5" />
            {value.length === 0 && "Tag"}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-60 p-0">
        <div className="border-b border-line p-1.5">
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, options.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                const o = options[active];
                if (o) toggle(o.tag);
              } else if (e.key === "Backspace" && !q && value.length) {
                onChange(value.slice(0, -1));
              }
            }}
            placeholder="Search or create tag…"
            aria-label="Search or create tag"
            className="h-8 max-md:h-11 w-full rounded-md bg-transparent px-2 text-sm text-fg placeholder:text-fg-subtle focus-visible:outline-none"
          />
        </div>
        <ul role="listbox" aria-label="Tags" className="max-h-64 overflow-y-auto p-1">
          {options.length === 0 && <li className="px-2 py-2 text-sm text-fg-subtle">Type to create a tag</li>}
          {options.map((o, i) => {
            const on = value.includes(o.tag);
            return (
              <li
                key={(o.create ? "+" : "") + o.tag}
                role="option"
                aria-selected={on}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => toggle(o.tag)}
                className={cn(
                  "flex h-8 max-md:h-11 items-center gap-2 rounded-md px-2 text-sm",
                  i === active && "bg-hover",
                )}
              >
                {o.create ? (
                  <>
                    <Plus className="size-3.5 text-fg-muted" />
                    <span className="text-fg-muted">Create</span>
                    <Tag>{o.tag}</Tag>
                  </>
                ) : (
                  <>
                    <span
                      className={cn(
                        "flex size-4 items-center justify-center rounded border",
                        on ? "border-accent bg-accent text-accent-fg" : "border-line-strong",
                      )}
                    >
                      {on && <Check className="size-3" strokeWidth={3} />}
                    </span>
                    <span className="truncate">{o.tag}</span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

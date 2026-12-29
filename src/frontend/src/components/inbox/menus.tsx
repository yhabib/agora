import type { ReactNode } from "react";
import { KINDS, PRIORITIES, STATUSES, type Kind, type Priority, type Status } from "../../api/types";
import { cn } from "../../lib/cn";
import { KIND_META, KindIcon, PRIORITY_META, PriorityIcon, STATUS_META, StatusIcon } from "../domain";
import { Menu, MenuCheckItem, MenuContent, MenuTrigger } from "../ui";

/** Property chip of a thread: it opens a menu. */
export function PropertyButton({ children, className, ...rest }: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "press inline-flex h-[26px] items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2 text-sm font-medium text-fg transition-colors duration-100 hover:bg-surface-2 data-[state=open]:bg-surface-2 max-md:h-11",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function StatusMenu({
  value,
  onChange,
  trigger,
  align,
}: {
  value: Status | null;
  onChange: (s: Status) => void;
  trigger?: ReactNode;
  align?: "start" | "end";
}) {
  return (
    <Menu>
      <MenuTrigger asChild>
        {trigger ?? (
          <PropertyButton aria-label="Change status">
            {value && <StatusIcon status={value} className="text-fg" />}
            {value ? STATUS_META[value].label : "Status"}
          </PropertyButton>
        )}
      </MenuTrigger>
      <MenuContent align={align}>
        {STATUSES.map((s) => (
          <MenuCheckItem
            key={s}
            checked={value === s}
            onSelect={() => onChange(s)}
            icon={<StatusIcon status={s} />}
            shortcut={STATUS_META[s].key}
          >
            {STATUS_META[s].label}
          </MenuCheckItem>
        ))}
      </MenuContent>
    </Menu>
  );
}

export function PriorityMenu({ value, onChange }: { value: Priority | null; onChange: (p: Priority | null) => void }) {
  return (
    <Menu>
      <MenuTrigger asChild>
        <PropertyButton aria-label="Change priority">
          <PriorityIcon priority={value} />
          <span className={cn(!value && "text-fg-muted")}>{value ? PRIORITY_META[value].label : "No priority"}</span>
        </PropertyButton>
      </MenuTrigger>
      <MenuContent>
        <MenuCheckItem checked={value === null} onSelect={() => onChange(null)} icon={<PriorityIcon priority={null} />}>
          No priority
        </MenuCheckItem>
        {PRIORITIES.map((p) => (
          <MenuCheckItem key={p} checked={value === p} onSelect={() => onChange(p)} icon={<PriorityIcon priority={p} />}>
            {PRIORITY_META[p].label}
          </MenuCheckItem>
        ))}
      </MenuContent>
    </Menu>
  );
}

export function KindMenu({ value, onChange }: { value: Kind; onChange: (k: Kind) => void }) {
  return (
    <Menu>
      <MenuTrigger asChild>
        <PropertyButton aria-label="Change kind">
          <KindIcon kind={value} />
          {KIND_META[value].label}
        </PropertyButton>
      </MenuTrigger>
      <MenuContent>
        {KINDS.map((k) => (
          <MenuCheckItem key={k} checked={value === k} onSelect={() => onChange(k)} icon={<KindIcon kind={k} />}>
            {KIND_META[k].label}
          </MenuCheckItem>
        ))}
      </MenuContent>
    </Menu>
  );
}

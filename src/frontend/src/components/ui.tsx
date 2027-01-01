import * as RDialog from "@radix-ui/react-dialog";
import * as RMenu from "@radix-ui/react-dropdown-menu";
import * as RPopover from "@radix-ui/react-popover";
import * as RTooltip from "@radix-ui/react-tooltip";
import { Check, Copy, Loader2, X } from "lucide-react";
import {
  forwardRef,
  useLayoutEffect,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { useCopy } from "../lib/clipboard";
import { cn } from "../lib/cn";

// ── Button ──────────────────────────────────────────────────────────

type Variant = "primary" | "secondary" | "ghost" | "ghost-danger" | "danger" | "danger-ghost";
type Size = "xs" | "sm" | "md" | "field" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-accent-fg hover:bg-accent-hover disabled:opacity-50",
  secondary:
    "bg-surface text-fg border border-line-strong hover:bg-surface-2 disabled:opacity-50",
  ghost: "text-fg-muted hover:text-fg hover:bg-hover disabled:opacity-40",
  "ghost-danger": "text-fg-muted hover:text-danger hover:bg-hover disabled:opacity-40",
  danger: "bg-danger text-surface hover:bg-danger/90 disabled:opacity-50",
  "danger-ghost": "text-danger hover:bg-danger/10 disabled:opacity-40",
};
// 44 px on a phone, except for "xs".
const sizes: Record<Size, string> = {
  xs: "h-6 px-2 text-xs gap-1 rounded-md",
  sm: "h-7 max-md:h-11 px-2.5 text-sm gap-1.5 rounded-md",
  md: "h-8 max-md:h-11 px-3 text-sm gap-1.5 rounded-lg",
  // The height of an `Input`.
  field: "h-9 max-md:h-11 px-3 text-sm gap-1.5 rounded-lg",
  lg: "h-10 px-4 text-base gap-2 rounded-lg",
};

/** Button styles for non-button elements (e.g. external links). */
export function buttonClass(variant: Variant = "secondary", size: Size = "md", className?: string): string {
  return cn(
    "press inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap select-none transition-[background-color,border-color,color,opacity,transform] duration-150",
    variants[variant],
    sizes[size],
    className,
  );
}

/** Gives an "xs" icon button a hit area of 44 px on a phone. */
export const TOUCH_AREA = "relative max-md:after:absolute max-md:after:-inset-2.5";

const iconSizes: Record<Size, string> = {
  xs: "size-6 rounded-md",
  sm: "size-7 rounded-md",
  md: "size-8 rounded-lg",
  field: "size-9 rounded-lg",
  lg: "size-10 rounded-lg",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  /** Square, icon-only button. */
  icon?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", loading, icon, className, children, disabled, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        "press inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap select-none [&_svg]:shrink-0",
        "transition-[background-color,border-color,color,opacity,transform] duration-150",
        variants[variant],
        icon ? iconSizes[size] : sizes[size],
        className,
      )}
      {...rest}
    >
      {loading && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});

export const IconButton = forwardRef<HTMLButtonElement, ButtonProps & { label: string; tooltip?: ReactNode }>(
  function IconButton({ label, tooltip, size = "sm", variant = "ghost", className, ...rest }, ref) {
    const btn = <Button ref={ref} aria-label={label} variant={variant} size={size} icon className={className} {...rest} />;
    return tooltip === false ? btn : <Tooltip content={tooltip ?? label}>{btn}</Tooltip>;
  },
);

// ── Inputs ──────────────────────────────────────────────────────────

const inputBase =
  "rounded-lg border bg-surface text-fg placeholder:text-fg-subtle transition-colors duration-100 disabled:opacity-60";
const inputBorder = "border-control focus:border-fg";
const inputInvalid = "border-danger focus:border-danger";
const inputLooks = {
  text: "h-9 w-full text-base",
  code: "h-9 w-full font-mono text-sm",
  "code-small": "h-7 w-24 font-mono text-xs",
};

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; look?: keyof typeof inputLooks }>(
  function Input({ className, invalid, look = "text", ...rest }, ref) {
    return (
      <input
        ref={ref}
        className={cn(inputBase, "px-3 max-md:h-11", inputLooks[look], invalid ? inputInvalid : inputBorder, className)}
        {...rest}
      />
    );
  },
);

/** Textarea that grows with its content. */
export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & { minRows?: number; maxRows?: number; bare?: boolean; code?: boolean; invalid?: boolean }
>(function Textarea({ className, minRows = 2, maxRows = 14, bare, code, invalid, value, ...rest }, fwd) {
  const inner = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const lh = parseFloat(getComputedStyle(el).lineHeight) || 22;
    const pad = parseFloat(getComputedStyle(el).paddingTop) + parseFloat(getComputedStyle(el).paddingBottom);
    el.style.height = "auto";
    el.style.height = `${Math.min(Math.max(el.scrollHeight, minRows * lh + pad), maxRows * lh + pad)}px`;
  }, [value, minRows, maxRows]);
  return (
    <textarea
      ref={(el) => {
        inner.current = el;
        if (typeof fwd === "function") fwd(el);
        else if (fwd) fwd.current = el;
      }}
      value={value}
      rows={minRows}
      className={cn(
        bare ? "w-full resize-none bg-transparent text-base text-fg placeholder:text-fg-subtle focus-visible:outline-none" : cn(inputBase, invalid ? inputInvalid : inputBorder, "w-full resize-none px-3 py-2", code ? "font-mono text-sm" : "text-base"),
        className,
      )}
      {...rest}
    />
  );
});

export function Label({ children, htmlFor, hint }: { children: ReactNode; htmlFor?: string; hint?: ReactNode }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-2">
      <label htmlFor={htmlFor} className="text-sm font-medium text-fg">
        {children}
      </label>
      {hint && <span className="text-xs text-fg-subtle">{hint}</span>}
    </div>
  );
}

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-1.5 text-xs text-danger">
      {children}
    </p>
  );
}

// ── Small bits ──────────────────────────────────────────────────────

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return <kbd className={cn("kbd", className)}>{children}</kbd>;
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-4 animate-spin text-fg-subtle", className)} aria-label="Loading" />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} aria-hidden />;
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("rounded-xl border border-line bg-surface shadow-sm", className)}>{children}</div>;
}

export function CopyButton({
  text,
  label = "Copy",
  toastLabel,
  className,
  size = "xs",
}: {
  text: string;
  label?: string;
  toastLabel?: string;
  className?: string;
  size?: Size;
}) {
  const [copied, copy] = useCopy();
  return (
    <IconButton
      label={label}
      tooltip={copied ? "Copied!" : label}
      size={size}
      className={className}
      onClick={() => copy(text, toastLabel)}
    >
      {copied ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}
    </IconButton>
  );
}

// ── Tooltip ─────────────────────────────────────────────────────────

export function Tooltip({
  content,
  children,
  side = "top",
  shortcut,
}: {
  content: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  shortcut?: string;
}) {
  return (
    <RTooltip.Root>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content
          side={side}
          sideOffset={6}
          className="anim-pop z-50 flex items-center gap-2 rounded-md bg-neutral-900 px-2 py-1 text-xs font-medium text-white shadow-md dark:bg-neutral-100 dark:text-neutral-900"
        >
          {content}
          {shortcut && (
            <span className="flex gap-0.5">
              {shortcut.split(" ").map((k) => (
                <kbd
                  key={k}
                  className="rounded border border-white/20 px-1 text-[10px] leading-4 text-white/70 dark:border-black/15 dark:text-black/60"
                >
                  {k}
                </kbd>
              ))}
            </span>
          )}
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}

export const TooltipProvider = RTooltip.Provider;

// ── Dialog ──────────────────────────────────────────────────────────

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  width = "max-w-md",
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="anim-fade fixed inset-0 z-40 bg-black/30 backdrop-blur-[1px] dark:bg-black/60" />
        <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4">
          <RDialog.Content
            className={cn(
              "anim-dialog pointer-events-auto w-full rounded-2xl border border-line bg-surface shadow-lg",
              width,
            )}
          >
            <div className="flex items-start justify-between gap-4 px-5 pt-5">
              <div className="min-w-0">
                <RDialog.Title className="text-[15px] font-semibold text-fg">{title}</RDialog.Title>
                {description ? (
                  <RDialog.Description className="mt-1 text-sm text-fg-muted">{description}</RDialog.Description>
                ) : (
                  <RDialog.Description className="sr-only">{typeof title === "string" ? title : "Dialog"}</RDialog.Description>
                )}
              </div>
              <RDialog.Close asChild>
                <IconButton label="Close" tooltip={false} size="xs" className={`-mt-0.5 -mr-1 ${TOUCH_AREA}`}>
                  <X className="size-4" />
                </IconButton>
              </RDialog.Close>
            </div>
            {children && <div className="px-5 pt-4 pb-5">{children}</div>}
            {footer && (
              <div className={cn("flex justify-end gap-2 border-t border-line bg-surface-2/60 px-5 py-3 rounded-b-2xl", !children && "mt-5")}>
                {footer}
              </div>
            )}
          </RDialog.Content>
        </div>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  destructive,
  loading,
  onConfirm,
  children,
  confirmDisabled,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  children?: ReactNode;
  confirmDisabled?: boolean;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant={destructive ? "danger" : "primary"}
            loading={loading}
            disabled={confirmDisabled}
            onClick={onConfirm}
            autoFocus={!children}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}

// ── Menus & popovers ────────────────────────────────────────────────

export const Menu = RMenu.Root;
export const MenuTrigger = RMenu.Trigger;

export function MenuContent({
  children,
  align = "start",
  className,
  side,
  onCloseAutoFocus,
}: {
  children: ReactNode;
  align?: "start" | "end" | "center";
  className?: string;
  side?: "top" | "bottom";
  onCloseAutoFocus?: (e: Event) => void;
}) {
  return (
    <RMenu.Portal>
      <RMenu.Content
        align={align}
        side={side}
        sideOffset={4}
        collisionPadding={8}
        onCloseAutoFocus={onCloseAutoFocus}
        className={cn(
          "anim-pop z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-44 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lg",
          className,
        )}
      >
        {children}
      </RMenu.Content>
    </RMenu.Portal>
  );
}

const itemCls =
  "relative flex h-8 max-md:h-11 cursor-default items-center gap-2 rounded-md px-2 text-sm outline-none select-none data-[disabled]:opacity-40";
const itemPlain = "text-fg data-[highlighted]:bg-hover";

export function MenuItem({
  children,
  onSelect,
  shortcut,
  danger,
  disabled,
  icon,
}: {
  children: ReactNode;
  onSelect?: (e: Event) => void;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
}) {
  return (
    <RMenu.Item
      onSelect={onSelect}
      disabled={disabled}
      className={cn(itemCls, danger ? "text-danger data-[highlighted]:bg-danger/10" : itemPlain)}
    >
      {icon && <span className="flex size-4 items-center justify-center text-fg-muted">{icon}</span>}
      <span className="flex-1 truncate">{children}</span>
      {shortcut && <span className="text-xs text-fg-subtle">{shortcut}</span>}
    </RMenu.Item>
  );
}

export function MenuCheckItem({
  children,
  checked,
  onSelect,
  icon,
  shortcut,
}: {
  children: ReactNode;
  checked: boolean;
  onSelect: () => void;
  icon?: ReactNode;
  shortcut?: string;
}) {
  return (
    <RMenu.Item onSelect={onSelect} className={cn(itemCls, itemPlain)}>
      {icon && <span className="flex size-4 items-center justify-center">{icon}</span>}
      <span className="flex-1 truncate">{children}</span>
      {shortcut && <span className="text-xs text-fg-subtle">{shortcut}</span>}
      <Check className={cn("size-3.5 text-fg", !checked && "invisible")} />
    </RMenu.Item>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <RMenu.Label className="px-2 pt-1.5 pb-1 text-xs font-medium text-fg-subtle">{children}</RMenu.Label>;
}

export function MenuSeparator() {
  return <RMenu.Separator className="-mx-1 my-1 h-px bg-line" />;
}

export const Popover = RPopover.Root;
export const PopoverTrigger = RPopover.Trigger;
export const PopoverAnchor = RPopover.Anchor;

export function PopoverContent({
  children,
  className,
  align = "start",
}: {
  children: ReactNode;
  className?: string;
  align?: "start" | "end" | "center";
}) {
  return (
    <RPopover.Portal>
      <RPopover.Content
        align={align}
        sideOffset={4}
        collisionPadding={8}
        // The panel takes the focus, not its first control, which would show a tooltip.
        onOpenAutoFocus={(e) => {
          if ((e.currentTarget as HTMLElement).querySelector("input")) return;
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
        className={cn("anim-pop z-50 rounded-xl border border-line bg-surface shadow-lg", className)}
      >
        {children}
      </RPopover.Content>
    </RPopover.Portal>
  );
}

// ── Tabs ────────────────────────────────────────────────────────────

export function Tabs<T extends string>({
  value,
  onChange,
  tabs,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  tabs: Array<{ value: T; label: ReactNode }>;
  label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex gap-1 overflow-x-auto"
      onKeyDown={(e) => {
        const i = tabs.findIndex((t) => t.value === value);
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
          onChange(next.value);
          (e.currentTarget.querySelector(`[data-tab="${next.value}"]`) as HTMLElement | null)?.focus();
        }
      }}
    >
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            role="tab"
            type="button"
            data-tab={t.value}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.value)}
            className={cn(
              "h-7 shrink-0 rounded-md px-2.5 text-sm font-medium transition-colors duration-150",
              active ? "bg-surface text-fg shadow-sm ring-1 ring-line" : "text-fg-muted hover:text-fg",
            )}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

// ── Segmented control ───────────────────────────────────────────────

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  plain,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: ReactNode; icon?: ReactNode }>;
  label: string;
  /** No track: the active segment has the fill. */
  plain?: boolean;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex rounded-lg", plain ? "gap-0.5" : "bg-surface-2 p-0.5", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex h-7 max-md:h-11 max-md:min-w-11 items-center justify-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-[background-color,color,box-shadow] duration-150",
            o.value !== value ? "text-fg-muted hover:text-fg" : plain ? "bg-surface-2 text-fg" : "bg-surface text-fg shadow-sm",
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ── Empty / error states ────────────────────────────────────────────

export function EmptyState({
  icon,
  title,
  children,
  action,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("anim-rise flex flex-col items-center justify-center px-6 py-14 text-center", className)}>
      {icon && (
        <div className="mb-4 flex size-11 items-center justify-center rounded-xl border border-line bg-surface text-fg-muted shadow-sm">
          {icon}
        </div>
      )}
      <h3 className="text-[15px] font-semibold text-fg">{title}</h3>
      {children && <div className="mt-1 max-w-sm text-sm text-fg-muted">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}


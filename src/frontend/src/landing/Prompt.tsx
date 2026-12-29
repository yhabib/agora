import { useEffect, useRef, useState, type RefObject } from "react";
import { cn } from "../lib/cn";
import { Button } from "./controls";

/** Copies the text of `target`. If the browser refuses, it selects that text. */
export function CopyButton({
  target,
  label = "Copy",
  variant,
  className,
}: {
  target: RefObject<HTMLElement | null>;
  label?: string;
  variant?: "ink" | "secondary";
  className?: string;
}) {
  const timer = useRef<number | undefined>(undefined);
  const [result, setResult] = useState<"Copied" | "Selected" | null>(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const show = (next: "Copied" | "Selected") => {
    setResult(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setResult(null), 2000);
  };
  const copy = async () => {
    const element = target.current;
    if (!element) return;
    try {
      await navigator.clipboard.writeText(element.textContent);
      show("Copied");
    } catch {
      window.getSelection()?.selectAllChildren(element);
      show("Selected");
    }
  };

  return (
    <Button variant={variant} aria-live="polite" className={className} onClick={() => void copy()}>
      {result ?? label}
    </Button>
  );
}

/** A text for an agent, with its copy button at the bottom right corner. */
export function Brief({ label, text, scroll = false }: { label: string; text: string; scroll?: boolean }) {
  const pre = useRef<HTMLPreElement>(null);
  return (
    <div className="relative min-w-0 rounded-[8px] border border-line bg-surface-2">
      <pre
        ref={pre}
        tabIndex={0}
        aria-label={label}
        className={cn(
          "px-4 pt-3.5 font-mono text-[12px] leading-5 wrap-anywhere whitespace-pre-wrap md:text-[12.5px]",
          // The text scrolls above the button, so the button never covers a line.
          scroll ? "mb-13 h-[214px] overflow-y-auto max-md:mb-16 max-md:h-[194px]" : "pb-13.5 max-md:pb-16",
        )}
      >
        {text}
      </pre>
      <CopyButton target={pre} className="absolute right-2.5 bottom-2.5 min-w-[88px]" />
    </div>
  );
}

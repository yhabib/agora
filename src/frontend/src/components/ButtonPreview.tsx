import { useState } from "react";
import { INK, PROJECT_HEX, parseHex, textOn } from "../lib/color";
import { cn } from "../lib/cn";
import { MarkGlyph } from "./MarkGlyph";
import { Input, Segmented } from "./ui";

export type Shape = "round" | "soft" | "square";
/** The `radius` option of the web widget for each shape. "round" is its default, 10 px on the controls. */
export const RADIUS: Record<Shape, number | null> = { round: null, soft: 6, square: 2 };

const SHAPES: Array<{ value: Shape; label: string }> = [
  { value: "round", label: "Round" },
  { value: "soft", label: "Soft" },
  { value: "square", label: "Square" },
];

export function ButtonPreview({
  projectColor,
  color,
  shape,
  onColor,
  onShape,
}: {
  projectColor: string;
  color: string;
  shape: Shape;
  onColor: (hex: string) => void;
  onShape: (s: Shape) => void;
}) {
  const own = PROJECT_HEX[projectColor] ?? PROJECT_HEX.slate;
  const choices = [own, ...[INK, "#0F6B4F", "#BE185D", "#1D4ED8", "#6D28D9"].filter((c) => c !== own)].slice(0, 5);
  const radius = RADIUS[shape] ?? 10;
  // What you type, until it is a color.
  const [typed, setTyped] = useState<string | null>(null);

  return (
    <section aria-label="Entry point preview" className="rounded-xl border border-line bg-surface-2 p-4">
      <h2 className="text-sm font-semibold text-fg-muted">Entry point preview</h2>
      <div
        aria-hidden
        className="relative mt-3 h-44 overflow-hidden rounded-lg border border-line bg-surface bg-[repeating-linear-gradient(135deg,transparent_0_12px,var(--color-surface-2)_12px_24px)]"
      >
        <div className="absolute top-3 right-5 w-44 rounded-xl border border-line-strong bg-surface shadow-lg">
          <div className="space-y-2 p-2.5">
            <div className="grid h-5 grid-cols-4 gap-1 bg-surface-3 p-0.5" style={{ borderRadius: radius * 0.7 }}>
              <span className="bg-surface shadow-sm" style={{ borderRadius: radius * 0.5 }} />
            </div>
            <div className="h-11 border border-control p-2" style={{ borderRadius: radius }}>
              <span className="block h-1 w-20 rounded-full bg-line-strong" />
            </div>
          </div>
          <div className="flex justify-end border-t border-line p-2">
            <span
              className="flex h-8 items-center px-3.5 text-xs font-semibold"
              style={{ background: color, color: textOn(color), borderRadius: radius }}
            >
              Send
            </span>
          </div>
        </div>
        <span className="absolute top-[62%] right-0 h-4 w-2 -translate-y-1/2 rounded-l-[8px] bg-fg/50" />
      </div>
      <dl aria-hidden className="mt-3 grid grid-cols-3 text-center text-xs text-fg-muted [&_dt]:flex [&_dt]:h-12 [&_dt]:items-center [&_dt]:justify-center">
        <div>
          <dt>
            <span className="h-4 w-2 rounded-l-[8px] bg-fg/50" />
            <span className="h-10 w-px bg-line-strong" />
          </dt>
          <dd>At rest</dd>
        </div>
        <div>
          <dt>
            <span className="grid size-10 place-items-center rounded-full bg-surface text-fg shadow-lg ring-1 ring-line">
              <MarkGlyph className="size-5" />
            </span>
          </dt>
          <dd>On contact</dd>
        </div>
        <div>
          <dt>
            <span className="mr-1 size-3 rounded-full bg-[#c2410c]" />
            <span className="h-10 w-px bg-line-strong" />
          </dt>
          <dd>New reply</dd>
        </div>
      </dl>
      <div className="mt-3 flex flex-wrap items-center gap-1">
        {choices.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Color ${c}`}
            aria-pressed={c === color}
            onClick={() => {
              setTyped(null);
              onColor(c);
            }}
            className="flex size-7 items-center justify-center rounded-full max-md:size-11"
          >
            <span
              className={cn("size-4 rounded-full", c === color ? "ring-2 ring-fg ring-offset-2 ring-offset-surface-2" : "ring-1 ring-line-strong")}
              style={{ background: c }}
            />
          </button>
        ))}
        <Input
          aria-label="Hex color"
          value={typed ?? color}
          spellCheck={false}
          autoComplete="off"
          maxLength={7}
          look="code-small"
          className="ml-1"
          onChange={(e) => {
            setTyped(e.target.value);
            const hex = parseHex(e.target.value);
            // Three digits are complete only when you leave the field.
            if (hex && e.target.value.replace("#", "").length === 6) onColor(hex);
          }}
          onBlur={() => {
            const hex = typed === null ? null : parseHex(typed);
            if (hex) onColor(hex);
            setTyped(null);
          }}
        />
      </div>
      <div className="mt-3 flex items-center gap-2 text-sm text-fg-muted">
        Shape
        <Segmented label="Shape" value={shape} onChange={onShape} options={SHAPES} />
      </div>
    </section>
  );
}

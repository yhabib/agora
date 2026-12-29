import { light, readColor } from "./color.js";
import type { WidgetHost } from "./widget.js";

const DARK = `--surface-2:#1c1c20;--line:#26262c;--line-strong:#36363e;--control:#6a6a75;--subtle:#8b8b96;--danger:#ff6b5e;--ink-fg:#16161a;--thumb:#25252a;--dot:#ff8b3d`;

/** The tokens of the panel and the pill. The edge mark needs only the few in `widget.ts`. */
const THEME_STYLES = `
:host{--surface-2:#f1f1f3;--line:#e4e4e8;--line-strong:#d0d0d6;--control:#8e8e99;--subtle:#6b6b76;--danger:#c4281c;--ink-fg:#fff;--thumb:#fff;--dot:#c2410c;
--accent:var(--fg);--accent-fg:var(--ink-fg);--radius:999px;--control-radius:min(var(--radius),10px);--panel-radius:16px;--x:20px;--y:20px}
:host([data-theme=dark]){${DARK}}
`;

/** The color of the text on the accent. White if it has 4.5:1 contrast, else near black (black for mid grays). */
function textOn(accent: string): string | undefined {
  const color = readColor(accent);
  if (!color) return undefined;
  const l = light(color);
  if (1.05 / l >= 4.5) return "#fff";
  return l / light([17, 17, 17]) >= 4.5 ? "#111" : "#000";
}

/** Adds the tokens, and the accent, the radius and the offset of the host. */
export function applyTheme({ root, options, addStyles }: WidgetHost) {
  addStyles(THEME_STYLES);
  const { style } = root.host as HTMLElement;
  const { accentColor, radius, panelRadius, offset } = options;
  const px = (name: string, value: number | undefined) => value !== undefined && style.setProperty(name, `${value}px`);
  px("--radius", radius === "pill" ? undefined : radius);
  px("--panel-radius", panelRadius);
  px("--x", offset?.x);
  px("--y", offset?.y);
  if (!accentColor) return;
  style.setProperty("--accent", accentColor);
  // The browser resolves `var(--brand)`.
  style.color = accentColor;
  const text = textOn(getComputedStyle(root.host).color || accentColor) ?? textOn(accentColor);
  style.color = "";
  if (text) style.setProperty("--accent-fg", text);
}

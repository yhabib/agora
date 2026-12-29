/** Hex values of the project colors, for the widget in client apps. White text passes on each one. */
export const PROJECT_HEX: Record<string, string> = {
  slate: "#475569",
  red: "#B91C1C",
  orange: "#C2410C",
  amber: "#B45309",
  green: "#15803D",
  teal: "#0F766E",
  sky: "#0369A1",
  blue: "#1D4ED8",
  indigo: "#4338CA",
  violet: "#6D28D9",
  pink: "#BE185D",
};

export const INK = "#16161A";

/** `#RRGGBB` in upper case, or `null` if the text is not a hex color. */
export function parseHex(text: string): string | null {
  const hex = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(text.trim())?.[1];
  if (!hex) return null;
  const full = hex.length === 3 ? hex.replace(/./g, "$&$&") : hex;
  return `#${full.toUpperCase()}`;
}

/** The text color on the Send button: the same rule as the web widget. */
export function textOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
  if (1.05 / light >= 4.5) return "#FFFFFF";
  return light / 0.0556 >= 4.5 ? "#111111" : "#000000";
}

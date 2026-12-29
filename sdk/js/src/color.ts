/** Red, green and blue from 0 to 255, and the opacity from 0 to 1. */
export type Rgba = [number, number, number, number];

/** Reads a CSS color. `undefined` if the browser cannot read it. */
export function readColor(color: string): Rgba | undefined {
  if (/^rgba?\([\d., ]+\)$/.test(color)) {
    const [r = 0, g = 0, b = 0, a = 1] = color.match(/[\d.]+/g)!.map(Number);
    return [r, g, b, a];
  }
  // A canvas converts each CSS color syntax to sRGB.
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return undefined;
  // The sentinel stays if the canvas cannot read the color.
  ctx.fillStyle = "#010203";
  ctx.fillStyle = color;
  if (ctx.fillStyle === "#010203") return undefined;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return [r!, g!, b!, a! / 255];
}

/** The luminance of WCAG 2, plus 0.05. The contrast is the ratio of two of these. */
export function light(color: ArrayLike<number>): number {
  const [r, g, b] = [0, 1, 2].map((i) => {
    const v = color[i]! / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05;
}

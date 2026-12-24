/** Relative luminance of a #rrggbb color (WCAG 2). */
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const DARK = "#0f172a";

/** Dark or white text, whichever is easier to read on this background. */
export function textOn(hex: string) {
  const l = luminance(hex) + 0.05;
  return l / (luminance(DARK) + 0.05) > 1.05 / l ? DARK : "#ffffff";
}

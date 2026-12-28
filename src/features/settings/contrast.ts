// How well two colours can be told apart, as WCAG 2 measures it. No Next.js here, so it can be tested.

function luminance(color: string) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const isLight = (color: string) => luminance(color) > 0.179;

// From 1 (the same) to 21 (black on white). Text needs 4.5.
export function contrast(a: string, b: string) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

// Text on top of a colour that the owner chose.
export const textOn = (color: string) => (isLight(color) ? '#1b1d2e' : '#ffffff');

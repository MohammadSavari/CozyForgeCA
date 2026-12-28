
import { shop } from '@/features/settings/shop';

// The shop's colours, from the settings.
const light = (color: string) => {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179;
};

export async function GET() {
  const s = await shop();
  const css = `:root { --accent: ${s.accent}; --on-accent: ${light(s.accent) ? '#000000' : '#ffffff'}; --page: ${s.background}; --surface: ${s.surface}; --ink: ${s.ink}; --stage: ${s.stage}; --glow: ${s.glow}; --on-glow: ${light(s.glow) ? '#14110d' : '#ffffff'}; --on-stage: ${light(s.stage) ? '#1c1b1a' : '#f6f0e4'}; --bad: ${light(s.surface) ? '#b3261e' : '#ff9a90'}; color-scheme: ${light(s.surface) ? 'light' : 'dark'}; }`;
  return new Response(css, { headers: { 'Content-Type': 'text/css', 'Cache-Control': 'no-cache' } });
}

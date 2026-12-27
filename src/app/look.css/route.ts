import { shop } from '@/lib/session';

// The shop's colours, from the settings.
export async function GET() {
  const s = await shop();
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(s.accent.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const css = `:root { --accent: ${s.accent}; --on-accent: ${light > 0.179 ? '#000000' : '#ffffff'}; --page: ${s.background}; --surface: ${s.surface}; --ink: ${s.ink}; --stage: ${s.stage}; }`;
  return new Response(css, { headers: { 'Content-Type': 'text/css', 'Cache-Control': 'no-cache' } });
}

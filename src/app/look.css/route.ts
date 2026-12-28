import { isLight, textOn } from '@/features/settings/contrast';
import { shop } from '@/features/settings/shop';

// The shop's colours, from the settings.
export async function GET() {
  const s = await shop();
  const css = `:root { --accent: ${s.accent}; --on-accent: ${textOn(s.accent)}; --action: ${s.action}; --on-action: ${textOn(s.action)}; --page: ${s.background}; --surface: ${s.surface}; --ink: ${s.ink}; --stage: ${s.stage}; --glow: ${s.glow}; --on-glow: ${textOn(s.glow)}; --on-stage: ${isLight(s.stage) ? '#1b1d2e' : '#f8f2e6'}; --bad: ${isLight(s.surface) ? '#b3261e' : '#ff9a90'}; color-scheme: ${isLight(s.surface) ? 'light' : 'dark'}; }`;
  return new Response(css, { headers: { 'Content-Type': 'text/css', 'Cache-Control': 'no-cache' } });
}

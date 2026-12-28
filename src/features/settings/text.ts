// Puts values into a text: "Hi {name}". Unknown words in braces stay as they are.
export const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (all, key: string) => (Object.hasOwn(values, key) ? String(values[key]) : all));

// "Packed #6b3fa0" -> a name and a colour.
export function nameAndColor(line: string): { name: string; color: string } {
  const m = /^(.*?)\s*(#[0-9a-f]{6})?$/i.exec(line.trim());
  return { name: m?.[1] || line, color: m?.[2] ?? '#666666' };
}

import type { ReactNode } from 'react';

// The stand under a lamp, with a strip of light along the slot. Without a colour, it is the shop's light.
export function Stand({ color }: { color?: string }) {
  const id = `table${color?.slice(1) ?? ''}`;
  const lit = color ? { fill: color } : { className: 'lit-fill' };
  return (
    <svg className="stand" viewBox="0 0 300 26" aria-hidden="true">
      <defs><radialGradient id={id}>{[[0, 0.42], [1, 0]].map(([at, o]) => <stop key={at} offset={at} stopOpacity={o} {...(color ? { stopColor: color } : { className: 'lit-stop' })} />)}</radialGradient></defs>
      <ellipse className="stand-light" cx="150" cy="17" rx="178" ry="30" fill={`url(#${id})`} />
      <path d="M34 3h232l12 19a3 3 0 0 1-3 4H25a3 3 0 0 1-3-4Z" fill="#2b2a28" />
      <path d="M34 3h232l2.500 4h-237Z" fill="#454340" />
      <g className="stand-light"><rect x="44" y="1.500" width="212" height="2.500" rx="1.250" {...lit} /></g>
    </svg>
  );
}

// A picture of a lamp, standing. With "light", the reader can switch it off and on.
export const Lamp = ({ children, light, color }: { children: ReactNode; light?: string; color?: string }) => (
  <figure className="lamp">
    <div className="lamp-body">{children}<Stand color={color} /></div>
    {light && <figcaption><label className="switch"><input type="checkbox" role="switch" defaultChecked /> {light}</label></figcaption>}
  </figure>
);

// The lamp and a bank card (85.6 × 54 mm), at the same scale.
export function SizeDrawing({ width, height, card }: { width: number; height: number; card: string }) {
  const u = Math.max(width + 110, height) / 100; // one hundredth of the drawing
  const bottom = Math.max(height, 54);
  const [left, top, text] = [16 * u, 9 * u, 5 * u];
  const x = left + width + 10 * u;
  return (
    <svg className="size-drawing" viewBox={`0 0 ${x + 85.6 + 2 * u} ${top + bottom + 9 * u}`} role="img" aria-label={`${Math.round(width)} by ${Math.round(height)} mm, next to a ${card}`} fontSize={text} textAnchor="middle">
      <rect className="size-lamp" x={left} y={top + bottom - height} width={width} height={height} rx={u} strokeWidth={0.5 * u} />
      <path className="size-line" strokeWidth={0.4 * u} d={`M${left} ${top + bottom - height - 3 * u}h${width}m0 ${-u}v${2 * u}M${left} ${top + bottom - height - 4 * u}v${2 * u}M${left - 3 * u} ${top + bottom - height}v${height}m${-u} 0h${2 * u}M${left - 4 * u} ${top + bottom - height}h${2 * u}`} />
      <text x={left + width / 2} y={top + bottom - height - 4.5 * u}>{Math.round(width)} mm</text>
      <text transform={`translate(${left - 5 * u} ${top + bottom - height / 2}) rotate(-90)`}>{Math.round(height)} mm</text>
      <rect className="size-card" x={x} y={top + bottom - 54} width="85.6" height="54" rx="3.200" strokeWidth={0.4 * u} />
      <path className="size-stripe" d={`M${x} ${top + bottom - 46}h85.600v9h-85.600Z`} />
      <text className="size-note" x={x + 42.8} y={top + bottom + 6 * u}>{card}</text>
    </svg>
  );
}

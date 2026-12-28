// The shop's own mark: a laser head, its beam, and the point where it burns.
export function LaserMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M10 2h12v6l-4 5h-4l-4-5Z" fill="#f6f0e4" />
      <path d="M16 13v12" stroke="#ff4b3e" strokeWidth="2" />
      <path d="M9.500 18.500l3 3M22.500 18.500l-3 3M7 25h4M25 25h-4" stroke="#ffb45c" strokeWidth="1.800" strokeLinecap="round" />
      <circle cx="16" cy="25" r="2.600" fill="#ffe9c4" />
      <path d="M3 29.500h26" className="lit-line" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

const HEART = 'M160 178C112 146 96 122 96 98C96 78 110 66 127 66C141 66 153 74 160 88C167 74 179 66 193 66C210 66 224 78 224 98C224 122 208 146 160 178Z';

// The laser engraves a heart, then the lamp lights up. The movement is in globals.css.
export function LaserScene() {
  return (
    <svg className="scene" viewBox="0 0 320 262" role="img" aria-label="A laser engraves a heart into a lamp">
      <defs>
        <radialGradient id="glow"><stop offset="0" className="lit-stop" stopOpacity="0.450" /><stop offset="1" className="lit-stop" stopOpacity="0" /></radialGradient>
        <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff4b3e" stopOpacity="0" /><stop offset="1" stopColor="#ff4b3e" /></linearGradient>
      </defs>
      <ellipse className="scene-light" cx="160" cy="130" rx="158" ry="128" fill="url(#glow)" />
      <path d="M66 226V112a94 94 0 0 1 188 0v114Z" className="lit-fill lit-line" fillOpacity="0.060" strokeOpacity="0.550" strokeWidth="1.500" />
      <path className="scene-line lit-core" d={HEART} pathLength="1" fill="none" strokeWidth="5" strokeLinejoin="round" />
      <rect x="44" y="224" width="232" height="28" rx="8" fill="#2b2a28" />
      <rect className="scene-light lit-fill" x="62" y="224" width="196" height="3" rx="1.500" />
      <g className="scene-laser">
        <rect x="-1.500" y="-230" width="3" height="230" fill="url(#beam)" />
        <circle r="11" fill="#ffb45c" fillOpacity="0.300" />
        <path d="M-9 -9l4 4M9 -9l-4 4M-13 0h5M13 0h-5M-8 9l3-4M8 9l-3-4" stroke="#ffb45c" strokeWidth="1.800" strokeLinecap="round" />
        <circle r="3.500" fill="#fff6e6" />
      </g>
    </svg>
  );
}

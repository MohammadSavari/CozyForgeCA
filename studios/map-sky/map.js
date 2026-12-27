/* Street map with a heart pin: SVG in the same 90 x 90 drawing as the sky chart (no DOM), so renderPanel (engine.js) can place it on the sheet or disc.
   Data: osm.py. Everything is really cut at the ring and around the pin (no clip paths or white covers: the laser would not follow them). */
(function (root) {
'use strict';
const { sin, cos, min, max, hypot, floor, ceil, abs, sqrt, PI } = Math;
const R = 31.5, C = 45, INK = '"#000"', PIN = '"#0000ff"';      // INK becomes the map colour in renderPanel; PIN = the message colour
const ROAD_W = [1.05, 0.8, 0.58, 0.4, 0.18];
const f = v => Math.round((C + v) * 1000) / 1000;

function heart(size, cx, tipY) {                                  // polygon, `size` high, point at (cx, tipY)
  const p = [];
  for (let i = 0; i < 160; i++) { const t = i / 160 * 2 * PI, k = size / 28.92; p.push([cx + 16 * sin(t) ** 3 * k, tipY - (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t) + 17) * k]); }
  return p;
}
function emojiRings(d) {                                          // glyph path (absolute M L Q Z) -> polygons around the middle of its box, farthest point at 1
  if (memo[d]) return memo[d];
  const out = []; let r, x = 0, y = 0;
  for (const m of d.matchAll(/([MLQ])([^MLQZ]*)/g)) {
    const v = m[2].trim().split(/[\s,]+/).map(Number);
    if (m[1] === 'M') out.push(r = [[v[0], v[1]]]);
    else if (m[1] === 'L') r.push([v[0], v[1]]);
    else for (let i = 1; i <= 4; i++) { const t = i / 4, u = 1 - t; r.push([u * u * x + 2 * u * t * v[0] + t * t * v[2], u * u * y + 2 * u * t * v[1] + t * t * v[3]]); }
    [x, y] = v.slice(-2);
  }
  const all = out.flat(), X = all.map(p => p[0]), Y = all.map(p => p[1]), cx = (min(...X) + max(...X)) / 2, cy = (min(...Y) + max(...Y)) / 2, k = max(...all.map(p => hypot(p[0] - cx, p[1] - cy)));
  return (memo[d] = out.map(q => q.map(p => [(p[0] - cx) / k, (p[1] - cy) / k])));
}
const disk = (x, y, r) => Array.from({ length: 48 }, (_, i) => [x + r * cos(i * PI / 24), y + r * sin(i * PI / 24)]);
function pinShape(kind, h, emoji) {                               // rings; the point of the pin is the location (0, 0). emoji = glyph path, none = the drawn heart
  if (kind === 'emoji' && emoji) {                                // the emoji alone, standing on the place
    const e = emojiRings(emoji), X = e.flat().map(p => p[0]), Y = e.flat().map(p => p[1]), lo = max(...Y), k = h / max(lo - min(...Y), (max(...X) - min(...X)) / 1.15); return e.map(q => q.map(p => [p[0] * k, (p[1] - lo) * k]));
  }
  if (kind === 'heart2') return [heart(h, 0, 0), heart(0.42 * h, 0, -0.32 * h)];
  if (kind === 'heart' || kind === 'emoji') return [heart(h, 0, 0)];
  const r = 0.36 * h, d = h - r, a0 = Math.asin(r / d), p = [[0, 0]];         // round head, straight sides touching it
  for (let i = 0; i <= 120; i++) { const a = -a0 + (PI + 2 * a0) * i / 120; p.push([r * cos(a), -d - r * sin(a)]); }
  if (kind === 'classic') return [p, disk(0, -d, 0.52 * r)];
  return [p, ...(emoji ? emojiRings(emoji).map(q => q.map(v => [v[0] * 0.78 * r, v[1] * 0.78 * r - d])) : [heart(1.12 * r, 0, -d + 0.62 * r)])];
}
/* outline of the map: circle, square, rhombus or heart, at most 67 wide and high around (0, 0); inset = moved inwards by d */
const H = 33.5, RA = 29, RIN = RA * H / hypot(RA, H), HS = 67 / 32, HY = -2.54, FRAME = 1.3, memo = {};
const OY = { heart: 3 };                                          // the place sits a little lower in the heart, away from the notch
function inset(shape, d) {
  const id = shape + d.toFixed(3); if (memo[id]) return memo[id];
  let p = [];
  const poly = c => c.forEach((a, i) => { const b = c[(i + 1) % c.length]; for (let k = 0; k < 24; k++) p.push([a[0] + (b[0] - a[0]) * k / 24, a[1] + (b[1] - a[1]) * k / 24]); });
  if (shape === 'square') { const h = H - d; poly([[-h, -h], [h, -h], [h, h], [-h, h]]); }
  else if (shape === 'rhombus') { const s = 1 - d / RIN; poly([[0, -H * s], [RA * s, 0], [0, H * s], [-RA * s, 0]]); }
  else if (shape === 'heart') {
    const N = 360, at = t => [16 * sin(t) ** 3 * HS, (HY - (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t))) * HS], base = [];
    for (let i = 0; i < N; i++) base.push(at((i + 0.5) / N * 2 * PI));
    if (!d) p = base;
    else {
      const ny = at(0)[1]; for (let i = 0; i <= 12; i++) { const a = PI * (1 - i / 12); p.push([d * cos(a), ny + d * sin(a)]); }        // round the notch
      base.forEach((b, i) => { const t = (i + 0.5) / N * 2 * PI, u = at(t - 1e-4), v = at(t + 1e-4), l = hypot(v[0] - u[0], v[1] - u[1]); p.push([b[0] - (v[1] - u[1]) / l * d, b[1] + (v[0] - u[0]) / l * d]); });
      p = p.filter(v => inside(base, v[0], v[1]) && !near(base, v[0], v[1], d - 0.03));
    }
  } else for (let i = 0; i < 180; i++) p.push([(H - d) * sin(i * PI / 90), -(H - d) * cos(i * PI / 90)]);
  return (memo[id] = p);
}
function within(shape, x, y, d) {
  if (shape === 'square') return max(abs(x), abs(y)) <= H - d;
  if (shape === 'rhombus') return abs(x) / RA + abs(y) / H <= 1 - d / RIN;
  if (shape === 'heart') return inside(inset(shape, d), x, y);
  return hypot(x, y) <= H - d;
}
const farthest = shape => max(...inset(shape, FRAME).map(p => hypot(p[0], p[1] - (OY[shape] || 0))));        // from the place, in drawing units
const reach = shape => max(1, ceil(farthest(shape) / R / 1.03 * 20) / 20);                                    // for osm.py, x the chosen radius
function area(shape, radius, turn) {                              // the engraved area on the ground: [metres east, metres south]
  const a = -turn * PI / 180, q = R / radius, oy = OY[shape] || 0;
  return inset(shape, FRAME).map(([x, y]) => [(x * cos(a) - (y - oy) * sin(a)) / q, (x * sin(a) + (y - oy) * cos(a)) / q]);
}
const inside = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
function near(poly, x, y, g) {
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], dx = poly[i][0] - ax, dy = poly[i][1] - ay, t = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    if (hypot(x - ax - t * dx, y - ay - t * dy) < g) return true;
  }
  return false;
}

/* dashed way from one place to the other: an S curve with two loops, drawn left to right */
const WAY = [[82, 387], [170, 387], [255, 360], [255, 305], [255, 285], [245, 268], [230, 268], [212, 268], [205, 283], [218, 295], [230, 308], [250, 306], [270, 300], [305, 288], [312, 255], [318, 225],
  [325, 185], [355, 157], [395, 154], [425, 153], [443, 170], [443, 184], [443, 198], [428, 204], [412, 203], [390, 202], [378, 185], [382, 168], [390, 138], [430, 124], [480, 123], [520, 122], [560, 124], [590, 126]];
function way(a, b, other) {                                       // other = loops on the other side
  if (b[0] < a[0]) [a, b] = [b, a];
  const flip = (b[1] > a[1] ? -1 : 1) * (other ? -1 : 1), w = [508, -261 * flip], v = [b[0] - a[0], b[1] - a[1]], n = w[0] ** 2 + w[1] ** 2, m = [(v[0] * w[0] + v[1] * w[1]) / n, (v[1] * w[0] - v[0] * w[1]) / n];     // turn + scale
  const pts = [], put = (x, y) => { x -= 82; y = (y - 387) * flip; pts.push([a[0] + x * m[0] - y * m[1], a[1] + x * m[1] + y * m[0]]); };
  for (let i = 0; i + 3 < WAY.length; i += 3) for (let k = i ? 1 : 0; k <= 40; k++) { const t = k / 40, u = 1 - t, c = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3]; put(...[0, 1].map(j => c.reduce((s, e, g) => s + e * WAY[i + g][j], 0))); }
  return pts;
}
/* the line between the places. o = S.street.line = { kind: loops|loop|heart|wave|s|arc|straight|none, style: dash|dot|dashdot|solid|hearts, width (mm), mid: none|heart|plane, flip };
   -> { pts, st, mid: [x, y, direction, length in units], clear, midClear } (clear = free room on each side, in mm), k = mm per unit */
const LINE = { kind: 'loops', style: 'dash', width: 0.8, mid: 'none', flip: false };
const curve = (from, list) => { const p = [from]; list.forEach(([b, c, d]) => { const a = p[p.length - 1]; for (let i = 1; i <= 40; i++) { const t = i / 40, u = 1 - t; p.push([0, 1].map(j => u ** 3 * a[j] + 3 * u * u * t * b[j] + 3 * u * t * t * c[j] + t ** 3 * d[j])); } }); return p; };
function route(p1, p2, o, k, other) {
  const st = Object.assign({}, LINE, o), back = p2[0] < p1[0], [a, b] = back ? [p2, p1] : [p1, p2], v = [b[0] - a[0], b[1] - a[1]], L = hypot(v[0], v[1]) || 1e-6, g = other ? 1 : -1;
  const at = (x, y) => [a[0] + v[0] * x + v[1] * y * g, a[1] + v[1] * x - v[0] * y * g], bend = (...l) => curve(a, l.map(c => c.map(q => at(...q))));          // along the way, to its side (first choice = below)
  let pts;
  if (st.kind === 'none') return null;
  if (st.kind === 'loops') pts = way(a, b, other);
  else if (st.kind === 'loop') pts = bend([[0.2, 0.16], [0.45, 0.2], [0.56, 0.05]], [[0.62, -0.04], [0.58, -0.14], [0.5, -0.14]], [[0.42, -0.14], [0.38, -0.04], [0.44, 0.05]], [[0.55, 0.2], [0.8, 0.16], [1, 0]]);
  else if (st.kind === 's') pts = bend([[0.35, 0.3], [0.65, -0.3], [1, 0]]);
  else if (st.kind === 'arc') pts = bend([[0.25, 0.27], [0.75, 0.27], [1, 0]]);
  else if (st.kind === 'wave') pts = Array.from({ length: 161 }, (_, i) => at(i / 160, 0.065 * sin(i / 160 * 6 * PI)));
  else if (st.kind === 'heart') {                                  // one stroke that draws an upright heart half way
    const h = 0.24 * L, e = 0.13 * L, T = [a[0] + v[0] / 2, a[1] + v[1] / 2 + h / 2], q = (x, y) => [T[0] + x * h, T[1] + y * h];
    pts = curve(a, [[at(0.25, 0), [T[0] - e, T[1] + e], T], [q(0.3, -0.3), q(0.6, -0.48), q(0.6, -0.72)], [q(0.6, -0.9), q(0.46, -1), q(0.31, -1)], [q(0.16, -1), q(0.04, -0.9), q(0, -0.76)],
      [q(-0.04, -0.9), q(-0.16, -1), q(-0.31, -1)], [q(-0.46, -1), q(-0.6, -0.9), q(-0.6, -0.72)], [q(-0.6, -0.48), q(-0.3, -0.3), T], [[T[0] + e, T[1] + e], at(0.75, 0), b]]);
  } else pts = Array.from({ length: 41 }, (_, i) => at(i / 40, 0));
  const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const i = max(1, s.findIndex(x => x >= s[s.length - 1] / 2)), size = min(8, 0.3 * L * k), mid = st.mid !== 'none' && st.kind !== 'heart' && size >= 4 ? [...pts[i], Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]) + (back ? PI : 0), size / k] : null;
  return { pts, st, mid, clear: st.style === 'hearts' ? 2 * st.width + 0.9 : st.style === 'dot' ? 0.75 * st.width + 1.2 : st.width / 2 + 1.3, midClear: size / 2 + 1 };
}
const PLANE = [[1, 0], [0.86, 0.1], [0.38, 0.13], [-0.12, 0.85], [-0.34, 0.85], [-0.1, 0.13], [-0.6, 0.1], [-0.8, 0.36], [-0.97, 0.36], [-0.86, 0]];
function drawRoute(r, k, free) {                                  // free(x, y) = may be drawn there
  const { pts, st } = r, w = st.width / k, poly = p => 'M' + p.map(v => f(v[0]) + ' ' + f(v[1])).join('L') + 'Z'; let out = '', d = '', shapes = '', s = 0, open = false, next = 0; const put = [];
  let mid = '';
  if (r.mid) {
    const [x, y, a, n] = r.mid, p = st.mid === 'heart' ? heart(n * 0.8, x, y + n * 0.4) : [...PLANE, ...PLANE.slice(1, -1).reverse().map(v => [v[0], -v[1]])].map(v => [x + (v[0] * cos(a) - v[1] * sin(a)) * n / 2, y + (v[0] * sin(a) + v[1] * cos(a)) * n / 2]);
    if (p.every(v => free(v[0], v[1]))) mid = `<path d="${poly(p)}" fill=${PIN}/>`;
  }
  const ok = (x, y) => free(x, y) && !(mid && hypot(x - r.mid[0], y - r.mid[1]) < r.mid[3] / 2 + 0.7 / k + w / 2);
  const [all, on] = { dash: [5 * w, 2.75 * w], dashdot: [8 * w, 3.5 * w], solid: [1, 2], dot: [3 * w, 0], hearts: [5.4 * w, 0] }[st.style];
  const mark = (x, y) => {                                        // a dot or a small heart; not on top of an earlier one (loops)
    const h = 3.6 * w, own = st.style === 'hearts' ? heart(h, x, y + h / 2) : null, room = own ? 1.15 * h : 2.1 * w;
    if (put.some(v => hypot(v[0] - x, v[1] - y) < room) || !(own ? own.every(v => ok(v[0], v[1])) : ok(x, y))) return;
    put.push([x, y]); shapes += own ? `<path d="${poly(own)}" fill=${PIN}/>` : `<circle cx="${f(x)}" cy="${f(y)}" r="${(w * (st.style === 'dot' ? 0.75 : 0.6)).toFixed(3)}" fill=${PIN}/>`;
  };
  const first = st.style === 'dashdot' ? 5.75 * w : all; next = first;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]], len = hypot(b[0] - a[0], b[1] - a[1]), n = max(1, ceil(len / 0.1));
    for (let j = 0; j < n; j++) {
      const t = (j + 1) / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; s += len / n;
      if ((!on || st.style === 'dashdot') && s >= next) { mark(x, y); next += all; }
      if (on && s % all < on && ok(x, y)) { d += `${open ? 'L' : 'M'}${f(x)} ${f(y)}`; open = true; } else open = false;
    }
  }
  if (d) out = `<path d="${d}" fill="none" stroke=${PIN} stroke-width="${w.toFixed(3)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return out + shapes + mid;
}
/* two maps on one panel: place 1 at the bottom left, place 2 at the top right, as big as fits in the 67 x 67 box. s = their scale, a = how far from the middle */
function split(shape) {
  const p = inset(shape, 0).map(v => (v[0] - v[1]) / Math.SQRT2), L = 2 * H * Math.SQRT2, s = min(0.6, (L - 4) / (max(...p) - min(...p) + L)); return { s, a: H * (1 - s) };
}
function outline(shape, two) { const p = inset(shape, 0); if (!two) return p; const { s, a } = split(shape); return [...p.map(v => [v[0] * s - a, v[1] * s + a]), ...p.map(v => [v[0] * s + a, v[1] * s - a])]; }
const half = shape => ({ circle: 0.62, square: 0.62, heart: 0.46, rhombus: 0.42 })[shape];                    // part of the radius that both places may be away from the middle of one shared map

/* S.street.maps = [{ data, radius, pins: [{ x, y, kind, emoji }] }] (x, y = metres east and south of the middle of that map): one map with one or two pins, or two maps with one pin each */
function render(S) {
  const o = S.street, k = o.k || 1.6, maps = o.maps || [{ data: o.data, radius: o.radius, pins: [{ x: 0, y: 0, kind: o.pin, emoji: o.emoji }] }], shape = o.shape || 'circle';
  if (maps.length < 2) { const r = single(S, maps[0], k, null); return { svg: r.svg, info: { roads: r.shown, pin: r.size, scale: 1 } }; }
  const { s, a } = split(shape), oy = OY[shape] || 0, at = [[-a, a], [a, -a]], line = route([at[0][0], at[0][1] + oy * s], [at[1][0], at[1][1] + oy * s], o.line, k, !!(o.line && o.line.flip));
  const place = (p, i) => [(p[0] - at[i][0]) / s, (p[1] - at[i][1]) / s], turn = m => m.turn === undefined ? o.turn || 0 : m.turn, north = i => i || turn(maps[0]) !== turn(maps[1]) ? o.north : 'off';      // turned alike: one north mark is enough
  const r = maps.map((m, i) => single(Object.assign({}, S, { street: Object.assign({}, o, { north: north(i) }) }), m, k * s, line && Object.assign({}, line, { pts: line.pts.map(p => place(p, i)), mid: line.mid && place(line.mid, i) }), true));
  const free = (x, y) => r.every((m, i) => !m.solids.some(b => { const u = (x - at[i][0]) / s, v = (y - at[i][1]) / s; return inside(b, u, v) || near(b, u, v, 0.8 / k / s); }));
  return { svg: r.map((m, i) => `<g transform="translate(${(C + at[i][0] - C * s).toFixed(4)} ${(C + at[i][1] - C * s).toFixed(4)}) scale(${s.toFixed(5)})">${m.svg}</g>`).join('') + (line ? drawRoute(line, k, free) : ''),
    info: { roads: min(...r.map(m => m.shown)), pin: min(...r.map(m => m.size)) * s, scale: s } };
}
/* one map; k = mm per drawing unit; line = the way between two maps, in the units of this map (streets and frame stay clear of it); two = this is one of two maps */
function single(S, map, k, line, two) {
  const o = S.street, D = map.data, q = R / map.radius, out = [], thinnest = 0.16 / k;
  /* map frame (north up, place at 0, 0) -> drawing: turned clockwise by map.turn. Only the map turns: shape, pin and texts stay upright. */
  const shape = o.shape || 'circle', oy = OY[shape] || 0, ang = ((map.turn === undefined ? o.turn : map.turn) || 0) * PI / 180, ca = cos(ang), sa = sin(ang), far = farthest(shape), wide = far + 1;
  const turn = (x, y) => [x * ca - y * sa, x * sa + y * ca + oy], turned = l => { const r = []; for (let i = 0; i < l.length; i += 2) r.push(...turn(l[i], l[i + 1])); return r; };
  const gap = 0.9, fits = p => p.every(v => within(shape, v[0], v[1] + oy, FRAME + gap));
  // pins; with a way between two places each place is a dot and its pin floats just above it
  const linked = !!two || map.pins.length > 1, dot = linked ? 1.1 / k : 0, lift = linked ? dot + 0.7 / k : 0;
  const alone = p => p.kind === 'emoji' && !!p.emoji, solid = (p, r) => alone(p) ? r : r.slice(0, 1);      // solid = what the map keeps clear of
  const spots = map.pins.map(p => { const v = turn(p.x * q, p.y * q); return Object.assign({}, p, { at: v }); });
  const draw = (p, h) => p.kind === 'none' ? [] : pinShape(p.kind, h, p.emoji).map(r => r.map(v => [v[0] + p.at[0], v[1] + p.at[1] - lift]));
  const apart = h => { if (spots.length < 2) return true; const [a, b] = spots.map(p => solid(p, draw(p, h))); return !a.flat().some(v => b.some(q => inside(q, v[0], v[1]) || near(q, v[0], v[1], 1 / k))) && !b.flat().some(v => a.some(q => inside(q, v[0], v[1]))); };
  let size = o.pinSize; while (size > 4 && !(apart(size) && spots.every(p => fits(solid(p, draw(p, size)).flat().map(v => [v[0], v[1] - oy]))))) size -= 0.5;
  const pins = spots.map(p => ({ alone: alone(p), rings: draw(p, size), p })), solids = pins.flatMap(p => [...solid(p.p, p.rings), ...(dot ? [disk(p.p.at[0], p.p.at[1], dot)] : [])]);
  const boxes = solids.map(b => ({ b, x0: min(...b.map(v => v[0])), x1: max(...b.map(v => v[0])), y0: min(...b.map(v => v[1])), y1: max(...b.map(v => v[1])) }));
  const touches = (x, y, g) => boxes.some(e => x > e.x0 - g && x < e.x1 + g && y > e.y0 - g && y < e.y1 + g && (inside(e.b, x, y) || near(e.b, x, y, g)));
  // room for the dashed way: a raster of the places that must stay empty
  const lost = l => l.reduce((n, p, i) => n + (touches(p[0], p[1], 0.8 / k) || !within(shape, p[0], p[1], FRAME + 0.6) ? i < l.length / 6 || i > l.length * 5 / 6 ? 5 : 1 : 0), 0);      // hidden behind a pin or outside the frame; worst near the dots
  const ways = !two && spots.length > 1 ? [false, true].map(v => route(spots[0].at, spots[1].at, o.line, k, v)).filter(Boolean).sort((a, b) => lost(a.pts) - lost(b.pts)) : [];
  const way0 = line || ways[o.line && o.line.flip ? 1 : 0] || null, path = way0 && way0.pts, N = 1100, mask = path ? new Uint8Array(N * N) : null, cell = v => Math.round((v + 55) * 10);
  if (path) {
    const stamp = (x, y, c) => { for (let u = -c; u <= c; u++) for (let v = -c; v <= c; v++) if (u * u + v * v <= c * c && x + u >= 0 && x + u < N && y + v >= 0 && y + v < N) mask[(y + v) * N + x + u] = 1; };
    const c = ceil(10 * way0.clear / k);                          // cells of 0.1 unit
    if (way0.mid) stamp(cell(way0.mid[0]), cell(way0.mid[1]), ceil(10 * way0.midClear / k));
    path.forEach((p, i) => { if (!i) return; const a = path[i - 1], n = ceil(hypot(p[0] - a[0], p[1] - a[1]) / 0.3) || 1;
      for (let j = 0; j <= n; j++) { const x = cell(a[0] + (p[0] - a[0]) * j / n), y = cell(a[1] + (p[1] - a[1]) * j / n); stamp(x, y, c); } });
  }
  const kept = (x, y) => { if (!mask) return false; const u = cell(x), v = cell(y); return u >= 0 && v >= 0 && u < N && v < N && mask[v * N + u] === 1; };
  const ms = max(1, 2.8 / (2.1 * k));                             // the N is at least 2.8 mm high
  let mark = null; const MR = 3.5 * ms;                                // north mark: near the edge, at a fixed place (o.north = degrees clockwise from the top; only the arrow turns) or where north is ('follow'); beside it when the pin is in the way
  const at0 = o.north === 'follow' ? ang : o.north * PI / 180;
  if (o.north !== 'off') for (let i = 0; i < 36 && !mark; i++) {
    const a = at0 + (i % 2 ? 1 : -1) * ceil(i / 2) * PI / 18; let r = 60; const x = () => r * sin(a), y = () => oy - r * cos(a);
    while (r > 0 && !within(shape, x(), y(), FRAME + MR + 0.3)) r -= 0.25;
    if (r > 8 && !touches(x(), y(), MR + 1) && !disk(x(), y(), MR).concat(disk(x(), y(), MR / 2)).some(v => kept(v[0], v[1]))) mark = [x(), y()];
  }
  const end = D.edge ? D.edge * q : 1e9;                          // where the world ends (globe)
  const shows = (x, y, edge) => within(shape, x, y, edge) && hypot(x, y - oy) < end && !(mark && hypot(x - mark[0], y - mark[1]) < MR) && !kept(x, y) && !touches(x, y, gap);

  // polyline (drawing units) -> path data of the visible parts; `w` = stroke width, so that round ends stay inside the frame
  function clip(pts, w) {
    const edge = FRAME + w / 2, out2 = far + abs(oy); let d = '', on = false;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const ax = pts[i], ay = pts[i + 1], bx2 = pts[i + 2], by2 = pts[i + 3], dx = bx2 - ax, dy = by2 - ay, len = hypot(dx, dy);
      if (!len) continue;
      const mt = max(0, min(1, -(ax * dx + ay * dy) / (len * len)));
      if (hypot(ax + mt * dx, ay + mt * dy) > out2) { on = false; continue; }            // passes outside the frame
      const at = t => shows(ax + dx * t, ay + dy * t, edge), n = ceil(len / 0.3);
      let prev = at(0), pt = 0;
      if (prev && !on) d += `M${f(ax)} ${f(ay)}`;
      for (let k = 1; k <= n; k++) {
        const t = k / n, v = at(t);
        if (v !== prev) {
          let lo = pt, hi = t; for (let b = 0; b < 12; b++) { const m = (lo + hi) / 2; if (at(m) === prev) lo = m; else hi = m; }
          const m = prev ? lo : hi; d += `${prev ? 'L' : 'M'}${f(ax + dx * m)} ${f(ay + dy * m)}`;
        }
        prev = v; pt = t;
      }
      if (prev) d += `L${f(bx2)} ${f(by2)}`;
      on = prev;
    }
    return d;
  }
  const scale = l => l.map(v => v * q);
  const stroke = (d, w, extra) => { if (d) out.push(`<path d="${d}" fill="none" stroke=${INK} stroke-width="${max(w, thinnest).toFixed(3)}" stroke-linecap="round" stroke-linejoin="round"${extra || ''}/>`); };

  /* areas: [from, to] stretches of the horizontal line y that lie inside */
  const crossings = (l, y, res) => { for (let i = 0; i + 3 < l.length; i += 2) { const y0 = l[i + 1], y1 = l[i + 3]; if (y0 > y !== y1 > y) res.push([l[i] + (l[i + 2] - l[i]) * (y - y0) / (y1 - y0), y1 < y0]); } };
  const oddSpans = (area, y) => { const c = []; area.forEach(l => crossings(l, y, c)); c.sort((a, b) => a[0] - b[0]); const s = []; for (let i = 0; i + 1 < c.length; i += 2) s.push([c[i][0], c[i + 1][0]]); if (c.length % 2) s.push([c[c.length - 1][0], 99]); return s; };
  const coast = D.coast.map(scale), water = D.water.map(a => a.map(scale));
  function seaSpans(y) {                                          // sea on the right of the coastline: heading north (y falls) = sea to the east
    if (!coast.length) return [];
    const c = []; coast.forEach(l => crossings(l, y, c)); c.sort((a, b) => a[0] - b[0]);
    if (!c.length) {                                              // this line meets no coast: look at the nearest piece of coast
      let best = 1e9, sea = false;
      for (const l of coast) for (let i = 0; i + 3 < l.length; i += 2) {
        const dx = l[i + 2] - l[i], dy = l[i + 3] - l[i + 1], t = max(0, min(1, (-l[i] * dx + (y - l[i + 1]) * dy) / (dx * dx + dy * dy || 1))), e = hypot(l[i] + t * dx, l[i + 1] + t * dy - y);
        const side = dx * (y - l[i + 1]) + dy * l[i]; if (e < best - 1e-9 && side) { best = e; sea = side > 0; }
      }
      return sea ? [[-99, 99]] : [];
    }
    const s = c[0][1] ? [] : [[-99, c[0][0]]];
    c.forEach((p, i) => { if (p[1]) s.push([p[0], i + 1 < c.length ? c[i + 1][0] : 99]); });
    return s;
  }
  function merge(s) { s.sort((a, b) => a[0] - b[0]); const r = []; for (const p of s) if (r.length && p[0] <= r[r.length - 1][1] + 0.02) r[r.length - 1][1] = max(r[r.length - 1][1], p[1]); else r.push(p.slice()); return r; }
  const land = D.world ? D.land.map(a => a.map(scale)) : null;    // world map: the sea is whatever is not land
  function notLand(y) { const r = []; let x = -99; for (const s of merge(land.flatMap(a => oddSpans(a, y)))) { if (s[0] > x + 0.05) r.push([x, s[0]]); x = max(x, s[1]); } if (x < 99) r.push([x, 99]); return r; }
  const waterAt = y => merge([...(land ? notLand(y) : seaSpans(y)), ...water.flatMap(a => oddSpans(a, y))]);
  const isWater = (x, y) => waterAt(y).some(s => x > s[0] && x < s[1]);

  if (o.parks) {
    const parks = D.parks.map(a => a.map(scale)), step = 1.15; let dots = '';
    for (let j = ceil(-wide / step); j * step < wide; j++) {
      const y = j * step + 0.013, sp = merge(parks.flatMap(a => oddSpans(a, y))), wet = sp.length ? waterAt(y) : [];
      for (const s of sp) for (let i = ceil(max(s[0], -wide) / step); i * step < min(s[1], wide); i++) {
        const x = (i + (j & 1) / 2) * step; const v = turn(x, y); if (x < s[1] && shows(v[0], v[1], FRAME + 0.5) && !wet.some(w => x > w[0] && x < w[1])) dots += `<circle cx="${f(v[0])}" cy="${f(v[1])}" r="0.13"/>`;
      }
    }
    if (dots) out.push(`<g fill=${INK}>${dots}</g>`);
  }
  if (o.water !== 'none') {
    const w = 0.16;
    if (o.water === 'lines') {
      let d = ''; const step = 0.85;
      for (let y = -wide + 0.4137; y < wide; y += step) for (const s of waterAt(y)) { const a = max(s[0], -wide), b = min(s[1], wide); if (b - a > 0.3) d += clip(turned([a, y, b, y]), w); }
      stroke(d, w);
    }
    // shore: borders shared by two neighbouring water areas (a river mapped in pieces) are not shore
    const key = (l, i) => { const a = l[i] + ',' + l[i + 1], b = l[i + 2] + ',' + l[i + 3]; return a < b ? a + ' ' + b : b + ' ' + a; }, seen = new Map();
    const lines = [...water.flat(), ...coast]; lines.forEach(l => { for (let i = 0; i + 3 < l.length; i += 2) { const k = key(l, i); seen.set(k, (seen.get(k) || 0) + 1); } });
    let d = '';
    for (const l of lines) { let cur = []; for (let i = 0; i + 3 < l.length; i += 2) { if (seen.get(key(l, i)) > 1) { d += clip(turned(cur), 0.2); cur = []; } else { if (!cur.length) cur.push(l[i], l[i + 1]); cur.push(l[i + 2], l[i + 3]); } } d += clip(turned(cur), 0.2); }
    for (const l of D.rivers.map(scale)) { let cur = []; for (let i = 0; i + 3 < l.length; i += 2) { const mx = (l[i] + l[i + 2]) / 2, my = (l[i + 1] + l[i + 3]) / 2; if (hypot(mx, my) > wide + 5 || isWater(mx, my)) { d += clip(turned(cur), 0.2); cur = []; } else { if (!cur.length) cur.push(l[i], l[i + 1]); cur.push(l[i + 2], l[i + 3]); } } d += clip(turned(cur), 0.2); }
    stroke(d, 0.2);
  }
  if (land) {
    if (o.water !== 'none') stroke(D.states.map(l => clip(turned(scale(l)), 0.16)).join(''), 0.16, ' stroke-dasharray="0.25 0.8"');
    stroke(D.borders.map(l => clip(turned(scale(l)), 0.16)).join(''), 0.16, ' stroke-dasharray="0.9 0.6"'); stroke(D.shore.map(l => clip(turned(scale(l)), 0.28)).join(''), 0.28);
  }
  if (end < 1e9) stroke(clip(Array.from({ length: 361 }, (_, i) => [(end - 0.15) * cos(i * PI / 180), oy + (end - 0.15) * sin(i * PI / 180)]).flat(), 0.3), 0.3);
  if (o.rail) stroke(D.rail.map(l => clip(turned(scale(l)), 0.2)).join(''), 0.2, ' stroke-dasharray="0.9 0.7"');
  const thin = map.radius > 15000 ? 0.5 : map.radius > 2500 ? 0.75 : 1;                        // wide map: streets lie closer together
  let shown = 0;
  for (let c = 4; c >= 0; c--) {
    if (c === 4 && !o.small) continue;
    const w = ROAD_W[c] * (c === 4 ? 1 : thin) * o.width, roads = D.roads.filter(r => r[0] === c); shown += roads.length;
    stroke(roads.map(r => clip(turned(scale(r[1])), w)).join(''), w);
  }
  const closed = p => 'M' + p.map(v => f(v[0]) + ' ' + f(v[1])).join('L') + 'Z';
  if (S.layers.ring && mask) for (const [d, w] of [[FRAME, 0.4], [0, 0.2]]) {                  // frame, open where the way crosses it
    const p = inset(shape, d); let g = '', on = false;
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], n = ceil(hypot(b[0] - a[0], b[1] - a[1]) / 0.2) || 1; for (let j = 0; j <= n; j++) { const x = a[0] + (b[0] - a[0]) * j / n, y = a[1] + (b[1] - a[1]) * j / n; if (kept(x, y)) on = false; else { if (!on || !j || j === n) g += `${on ? 'L' : 'M'}${f(x)} ${f(y)}`; else if (kept(a[0] + (b[0] - a[0]) * (j + 1) / n, a[1] + (b[1] - a[1]) * (j + 1) / n)) g += `L${f(x)} ${f(y)}`; on = true; } } }
    stroke(g, w);
  } else if (S.layers.ring && shape !== 'circle') for (const [d, w] of [[FRAME, 0.4], [0, 0.2]]) out.push(`<path d="${closed(inset(shape, d))}" fill="none" stroke=${INK} stroke-width="${w}"/>`);
  else if (S.layers.ring) out.push(`<circle cx="${C}" cy="${C}" r="${R + 0.7}" fill="none" stroke=${INK} stroke-width="0.4"/><circle cx="${C}" cy="${C}" r="${R + 2}" fill="none" stroke=${INK} stroke-width="0.2"/>`);
  if (mark) {                                                     // upright N, arrow head beside it pointing north
    const [x, y] = mark, at = (r, s) => [x + (r * sa + s * ca) * ms, y + (s * sa - r * ca) * ms], n = [[-0.8, 1.05], [-0.8, -1.05], [-0.35, -1.05], [0.38, 0.25], [0.38, -1.05], [0.8, -1.05], [0.8, 1.05], [0.35, 1.05], [-0.38, -0.25], [-0.38, 1.05]];
    out.push(`<path d="${closed(n.map(v => [x + v[0] * ms, y + v[1] * ms]))}${closed([at(3.3, 0), at(1.7, 1.15), at(2.05, 0), at(1.7, -1.15)])}" fill=${INK}/>`);
  }
  if (path && !line) out.push(drawRoute(way0, k, (x, y) => within(shape, x, y, FRAME + 0.6) && !(mark && hypot(x - mark[0], y - mark[1]) < MR) && !touches(x, y, 0.8 / k)));
  for (const p of pins) {
    if (dot) out.push(`<circle cx="${f(p.p.at[0])}" cy="${f(p.p.at[1])}" r="${dot.toFixed(3)}" fill=${PIN}/>`);
    if (p.rings.length) out.push(`<path d="${p.rings.map(closed).join('')}" fill-rule="${p.alone ? 'nonzero' : 'evenodd'}" fill=${PIN}/>`);
  }
  return { svg: out.join(''), shown: land ? 1 : shown, solids, size: pins.some(p => p.rings.length) ? size : 0 };
}
const symbol = (d, x, y, r) => emojiRings(d).map(q => 'M' + q.map(p => (x + p[0] * r).toFixed(2) + ' ' + (y + p[1] * r).toFixed(2)).join('L') + 'Z').join('');
const API = { symbol, render, reach, area, outline, half };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.StreetMap = API;
})(typeof window !== 'undefined' ? window : globalThis);

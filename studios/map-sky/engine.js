/* Sky Chart Studio engine: astronomy + SVG renderer (no DOM). */
(function (root) {
'use strict';
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const { sin, cos, atan2, asin, acos, sqrt, hypot, tan, abs, floor, ceil, min, max } = Math;
const f2 = v => Math.round(v * 100) / 100;
const f3 = v => Math.round(v * 1000) / 1000;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- time ---------- */
function utcMs(y, mo, d, h, mi) {
  const dt = new Date(0); dt.setUTCFullYear(y, mo - 1, d); dt.setUTCHours(h, mi, 0, 0); return dt.getTime();
}
function jdFromMs(ms) { return ms / 86400000 + 2440587.5; }
function tzOffsetMin(tz, y, mo, d, h, mi) {
  const wantLocal = utcMs(y, mo, d, h, mi);
  try {
    const fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', era: 'short' });
    let guess = wantLocal;
    for (let k = 0; k < 3; k++) {
      const p = {}; fmt.formatToParts(new Date(guess)).forEach(o => p[o.type] = o.value);
      let yy = +p.year; if (p.era && /^B/.test(p.era)) yy = 1 - yy;
      const loc = utcMs(yy, +p.month, +p.day, +p.hour % 24, +p.minute);
      const off = (loc - guess) / 60000;
      guess = wantLocal - off * 60000;
    }
    const p = {}; fmt.formatToParts(new Date(guess)).forEach(o => p[o.type] = o.value);
    let yy = +p.year; if (p.era && /^B/.test(p.era)) yy = 1 - yy;
    return (utcMs(yy, +p.month, +p.day, +p.hour % 24, +p.minute) - guess) / 60000;
  } catch (e) { return -new Date(wantLocal).getTimezoneOffset(); }
}
function gmstDeg(jd) {
  const T = (jd - 2451545) / 36525;
  const g = 280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * T * T - T * T * T / 38710000;
  return ((g % 360) + 360) % 360;
}
function precMatrix(jd) {
  const T = (jd - 2451545) / 36525, as = D2R / 3600;
  const ze = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) * as;
  const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) * as;
  const th = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) * as;
  const cze = cos(ze), sze = sin(ze), cz = cos(z), sz = sin(z), ct = cos(th), st = sin(th);
  return [
    [cze * ct * cz - sze * sz, -sze * ct * cz - cze * sz, -st * cz],
    [cze * ct * sz + sze * cz, -sze * ct * sz + cze * cz, -st * sz],
    [cze * st, -sze * st, ct]];
}
const vec = (ra, dec) => { const a = ra * D2R, d = dec * D2R; return [cos(d) * cos(a), cos(d) * sin(a), sin(d)]; };
const mulv = (M, v) => [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
const mulTv = (M, v) => [M[0][0] * v[0] + M[1][0] * v[1] + M[2][0] * v[2], M[0][1] * v[0] + M[1][1] * v[1] + M[2][1] * v[2], M[0][2] * v[0] + M[1][2] * v[1] + M[2][2] * v[2]];

/* ---------- solar system (Schlyter low-precision elements, ~1-2 arcmin) ---------- */
function kepler(M, e) { let E = M + e * sin(M) * (1 + e * cos(M)); for (let i = 0; i < 10; i++) { const dE = (E - e * sin(E) - M) / (1 - e * cos(E)); E -= dE; if (abs(dE) < 1e-10) break; } return E; }
function orbit(N, i, w, a, e, M) {
  N *= D2R; i *= D2R; w *= D2R; M *= D2R;
  const E = kepler(M, e), xv = a * (cos(E) - e), yv = a * sqrt(1 - e * e) * sin(E);
  const v = atan2(yv, xv), r = hypot(xv, yv), vw = v + w;
  return { x: r * (cos(N) * cos(vw) - sin(N) * sin(vw) * cos(i)), y: r * (sin(N) * cos(vw) + cos(N) * sin(vw) * cos(i)), z: r * sin(vw) * sin(i), r };
}
const EL = {
  mercury: d => [48.3313 + 3.24587e-5 * d, 7.0047 + 5.0e-8 * d, 29.1241 + 1.01444e-5 * d, 0.387098, 0.205635 + 5.59e-10 * d, 168.6562 + 4.0923344368 * d],
  venus: d => [76.6799 + 2.46590e-5 * d, 3.3946 + 2.75e-8 * d, 54.8910 + 1.38374e-5 * d, 0.723330, 0.006773 - 1.302e-9 * d, 48.0052 + 1.6021302244 * d],
  mars: d => [49.5574 + 2.11081e-5 * d, 1.8497 - 1.78e-8 * d, 286.5016 + 2.92961e-5 * d, 1.523688, 0.093405 + 2.516e-9 * d, 18.6021 + 0.5240207766 * d],
  jupiter: d => [100.4542 + 2.76854e-5 * d, 1.3030 - 1.557e-7 * d, 273.8777 + 1.64505e-5 * d, 5.20256, 0.048498 + 4.469e-9 * d, 19.8950 + 0.0830853001 * d],
  saturn: d => [113.6634 + 2.38980e-5 * d, 2.4886 - 1.081e-7 * d, 339.3939 + 2.97661e-5 * d, 9.55475, 0.055546 - 9.499e-9 * d, 316.9670 + 0.0334442282 * d]
};
function eclToEq(x, y, z, ecl) { const ye = y * cos(ecl) - z * sin(ecl), ze = y * sin(ecl) + z * cos(ecl); return [x, ye, ze]; }
function bodiesAt(jd) {
  const d = jd - 2451543.5, ecl = (23.4393 - 3.563e-7 * d) * D2R;
  const wS = 282.9404 + 4.70935e-5 * d, eS = 0.016709 - 1.151e-9 * d, MS = 356.0470 + 0.9856002585 * d;
  const sun = orbit(0, 0, wS, 1, eS, MS);
  const out = [];
  const sv = eclToEq(sun.x, sun.y, 0, ecl); const sunVec = norm(sv);
  out.push({ id: 'sun', name: 'Sun', v: sunVec, dist: sun.r });
  // Moon
  {
    const N = 125.1228 - 0.0529538083 * d, w = 318.0634 + 0.1643573223 * d, M = 115.3654 + 13.0649929509 * d;
    const m = orbit(N, 5.1454, w, 60.2666, 0.0549, M);
    let lon = atan2(m.y, m.x) * R2D, lat = atan2(m.z, hypot(m.x, m.y)) * R2D, r = m.r;
    const Mm = M, Ms = MS, Lm = N + w + M, Ls = wS + MS, D = Lm - Ls, F = Lm - N, s = a => sin(a * D2R), c = a => cos(a * D2R);
    lon += -1.274 * s(Mm - 2 * D) + 0.658 * s(2 * D) - 0.186 * s(Ms) - 0.059 * s(2 * Mm - 2 * D) - 0.057 * s(Mm - 2 * D + Ms) + 0.053 * s(Mm + 2 * D) + 0.046 * s(2 * D - Ms) + 0.041 * s(Mm - Ms) - 0.035 * s(D) - 0.031 * s(Mm + Ms) - 0.015 * s(2 * F - 2 * D) + 0.011 * s(Mm - 4 * D);
    lat += -0.173 * s(F - 2 * D) - 0.055 * s(Mm - F - 2 * D) - 0.046 * s(Mm + F - 2 * D) + 0.033 * s(F + 2 * D) + 0.017 * s(2 * Mm + F);
    r += -0.58 * c(Mm - 2 * D) - 0.46 * c(2 * D);
    const lo = lon * D2R, la = lat * D2R;
    const e = eclToEq(r * cos(la) * cos(lo), r * cos(la) * sin(lo), r * sin(la), ecl);
    const mv = norm(e);
    const k = (1 - (mv[0] * sunVec[0] + mv[1] * sunVec[1] + mv[2] * sunVec[2])) / 2;
    out.push({ id: 'moon', name: 'Moon', v: mv, geo: e, dist: r, illum: k });
  }
  const Mj = 19.8950 + 0.0830853001 * d, Msat = 316.9670 + 0.0334442282 * d;
  for (const id of ['mercury', 'venus', 'mars', 'jupiter', 'saturn']) {
    const el = EL[id](d), p = orbit(...el);
    let lon = atan2(p.y, p.x) * R2D, lat = atan2(p.z, hypot(p.x, p.y)) * R2D, r = p.r;
    const s = a => sin(a * D2R), c = a => cos(a * D2R);
    if (id === 'jupiter') {
      lon += -0.332 * s(2 * Mj - 5 * Msat - 67.6) - 0.056 * s(2 * Mj - 2 * Msat + 21) + 0.042 * s(3 * Mj - 5 * Msat + 21) - 0.036 * s(Mj - 2 * Msat) + 0.022 * c(Mj - Msat) + 0.023 * s(2 * Mj - 3 * Msat + 52) - 0.016 * s(Mj - 5 * Msat - 69);
    } else if (id === 'saturn') {
      lon += 0.812 * s(2 * Mj - 5 * Msat - 67.6) - 0.229 * c(2 * Mj - 4 * Msat - 2) + 0.119 * s(Mj - 2 * Msat - 3) + 0.046 * s(2 * Mj - 6 * Msat - 69) + 0.014 * s(Mj - 3 * Msat + 32);
      lat += -0.020 * c(2 * Mj - 4 * Msat - 2) + 0.018 * s(2 * Mj - 6 * Msat - 49);
    }
    const lo = lon * D2R, la = lat * D2R;
    const xh = r * cos(la) * cos(lo), yh = r * cos(la) * sin(lo), zh = r * sin(la);
    const e = eclToEq(xh + sun.x, yh + sun.y, zh, ecl);
    out.push({ id, name: id[0].toUpperCase() + id.slice(1), v: norm(e), dist: hypot(...e) });
  }
  return out;
}
function norm(v) { const n = hypot(v[0], v[1], v[2]); return [v[0] / n, v[1] / n, v[2] / n]; }

/* ---------- themes ---------- */
const BVSTOPS = [[-0.33, [155, 176, 255]], [0, [202, 216, 255]], [0.3, [248, 247, 255]], [0.6, [255, 241, 223]], [1.0, [255, 216, 168]], [1.4, [255, 184, 122]], [1.9, [255, 150, 90]]];
function bvColor(bv) {
  if (bv <= BVSTOPS[0][0]) bv = BVSTOPS[0][0];
  for (let i = 1; i < BVSTOPS.length; i++) if (bv <= BVSTOPS[i][0]) {
    const [b0, c0] = BVSTOPS[i - 1], [b1, c1] = BVSTOPS[i], t = (bv - b0) / (b1 - b0);
    return 'rgb(' + c0.map((v, k) => Math.round((v + (c1[k] - v) * t) * 0.65 + 255 * 0.35)).join(',') + ')';
  }
  return 'rgb(255,150,90)';
}
const THEMES = {
  classic: {
    label: 'Classic atlas', F: 43, outer: '#e6d7b3', disc: '#f4e9cd', star: '#2c1d0e', starShape: 'star', starScale: 1.2, minDia: 0.3,
    line: '#8c3a1c', lineW: 0.16, lineOp: 0.9, names: '#6b2a12', nameFont: "Georgia,'Palatino Linotype','Times New Roman',serif", nameStyle: 'italic', conSize: 1.9, conCaps: false,
    starNameColor: '#3d2a14', grid: '#a58a5a', gridW: 0.07, radec: '#b08a58', ecl: '#8c3a1c', equ: '#8c3a1c', bounds: '#b59a68', ring: '#2c1d0e', ringW: 0.45, text: '#2c1d0e',
    mw: '#8f6f3a', mwDot: 0.16, mwMul: 1.0, bodyColors: false, ticks: true,
    poleLine: '#8c3a1c',
    defaults: { stars: 1, lines: 1, conNames: 1, starNames: 1, altaz: 0, radec: 0, ecliptic: 1, equator: 0, bounds: 0, mw: 1, bodies: 1, ring: 1, caption: 1, pole: 0 }
  },
  technical: {
    label: 'Technical chart', F: 43, outer: '#051528', disc: '#0a2342', star: '#e8f3ff', starShape: 'dot', starScale: 1.0, minDia: 0.25,
    line: '#6fb7ff', lineW: 0.13, lineOp: 0.95, names: '#8fc5ff', nameFont: "'SF Mono',Menlo,Consolas,'Courier New',monospace", nameStyle: 'normal', conSize: 1.3, conCaps: true,
    starNameColor: '#d6e8fb', grid: '#2f6ea8', gridW: 0.08, radec: '#b58a2e', ecl: '#4fcf8a', equ: '#e0605f', bounds: '#4a6a93', ring: '#bcd8f5', ringW: 0.35, text: '#bcd8f5',
    mw: '#7fb0e0', mwDot: 0.12, mwMul: 0.6, bodyColors: false, ticks: true,
    poleLine: '#7fb3e6',
    defaults: { stars: 1, lines: 1, conNames: 1, starNames: 1, altaz: 1, radec: 1, ecliptic: 1, equator: 1, bounds: 1, mw: 0, bodies: 1, ring: 1, caption: 1, pole: 0, zenith: 1 }
  },
  night: {
    label: 'Night sky', F: 43, outer: '#02030a', disc: 'url(#nightdisc)', star: '#fff', starShape: 'glow', starScale: 1.0, minDia: 0.28,
    line: '#5f78a8', lineW: 0.12, lineOp: 0.6, names: '#8ea2c8', nameFont: "system-ui,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif", nameStyle: 'normal', conSize: 1.5, conCaps: true,
    starNameColor: '#b7c4de', grid: '#7088b0', gridW: 0.07, radec: '#7088b0', ecl: '#e6b84f', equ: '#c97a7a', bounds: '#55698f', ring: '#8ea2c8', ringW: 0.3, text: '#aebbd6',
    mw: '#cfd8f0', mwDot: 0.5, mwMul: 1.8, bodyColors: true, glowMW: true, ticks: false,
    poleLine: '#a9bde8',
    defaults: { stars: 1, lines: 1, conNames: 0, starNames: 0, altaz: 0, radec: 0, ecliptic: 0, equator: 0, bounds: 0, mw: 1, bodies: 1, ring: 1, caption: 1, pole: 0 }
  },
  minimal: {
    label: 'Minimal', F: 43, outer: '#ffffff', disc: '#ffffff', star: '#111', starShape: 'dot', starScale: 1.0, minDia: 0.3,
    line: '#444', lineW: 0.13, lineOp: 1, names: '#444', nameFont: "system-ui,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif", nameStyle: 'normal', conSize: 1.4, conCaps: true,
    starNameColor: '#222', grid: '#bbb', gridW: 0.06, radec: '#bbb', ecl: '#999', equ: '#999', bounds: '#ccc', ring: '#111', ringW: 0.3, text: '#111',
    mw: '#666', mwDot: 0.1, mwMul: 0.8, bodyColors: false, ticks: false,
    poleLine: '#777',
    defaults: { stars: 1, lines: 1, conNames: 0, starNames: 0, altaz: 0, radec: 0, ecliptic: 0, equator: 0, bounds: 0, mw: 0, bodies: 1, ring: 1, caption: 1, pole: 0 }
  },
  laser: {
    label: 'Laser engrave', F: 40, outer: null, disc: null, star: '#000', starShape: 'dot', starScale: 1.0, minDia: 0.22,
    line: '#000', lineW: 0.12, lineOp: 1, names: '#000', nameFont: 'Arial,Helvetica,sans-serif', nameStyle: 'normal', conSize: 1.3, conCaps: true,
    starNameColor: '#000', grid: '#000', gridW: 0.06, radec: '#000', ecl: '#000', equ: '#000', bounds: '#000', ring: '#000', ringW: 0.4, text: '#000',
    mw: '#000', mwDot: 0.09, mwMul: 1.0, bodyColors: false, ticks: false, laser: true,
    poleLine: '#000',
    defaults: { stars: 1, lines: 1, conNames: 0, starNames: 0, altaz: 1, radec: 0, ecliptic: 0, equator: 0, bounds: 0, mw: 1, bodies: 1, ring: 1, caption: 1, pole: 0 }
  }
};

/* ---------- data helpers ---------- */
let MWGRID = null;
function mwGrid(SKY) {
  if (MWGRID) return MWGRID;
  const g = new Uint8Array(360 * 180); let k = 0;
  for (let i = 0; i < SKY.mw.length; i += 2) { const v = SKY.mw[i], n = SKY.mw[i + 1]; g.fill(v, k, k + n); k += n; }
  return (MWGRID = g);
}
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- render ---------- */
function render(S, SKY) {
  const th = THEMES[S.theme] || THEMES.night, L = S.layers, exp = !!S.forExport;
  const ls = S.labelScale || 1;                        // size of the names and N E S W on the map
  const F = th.F, R = F - 8.5, C = 45, polar = S.mode === 'polar';
  const lat = max(-89.9, min(89.9, S.lat)), phi = lat * D2R, sphi = sin(phi), cphi = cos(phi);
  const lst = ((gmstDeg(S.jd) + S.lon) % 360 + 360) % 360, LR = lst * D2R, sL = sin(LR), cL = cos(LR);
  const P = precMatrix(S.jd), south = lat < 0;
  const Lim = polar ? S.limit : 90;
  const proj = S.proj || 'stereo';
  const rho = z => proj === 'equidistant' ? R * z / Lim : proj === 'equalarea' ? R * sin(z * D2R / 2) / sin(Lim * D2R / 2) : R * tan(z * D2R / 2) / tan(Lim * D2R / 2);
  const rhoInv = r => proj === 'equidistant' ? r * Lim / R : proj === 'equalarea' ? 2 * asin(min(1, r / R * sin(Lim * D2R / 2))) * R2D : 2 * Math.atan(r / R * tan(Lim * D2R / 2)) * R2D;
  // date-equatorial vector -> {x,y,z}
  function toXY(v) {
    const A = v[0] * cL + v[1] * sL, B = v[0] * sL - v[1] * cL, Z = v[2];
    if (!polar) {
      const sa = Z * sphi + A * cphi, alt = asin(max(-1, min(1, sa))), az = atan2(-B, cphi * Z - sphi * A), z = 90 - alt * R2D, r = rho(z);
      return { x: -r * sin(az), y: -r * cos(az), z, alt: alt * R2D, az: ((az * R2D) % 360 + 360) % 360 };
    }
    const colat = acos(max(-1, min(1, south ? -Z : Z))) * R2D, H = atan2(B, A), r = rho(colat);
    return { x: r * sin(H), y: south ? -r * cos(H) : r * cos(H), z: colat };
  }
  const toDate = v2000 => mulv(P, v2000);
  const xyJ = (ra, dec) => toXY(toDate(vec(ra, dec)));
  // inverse for Milky Way
  function inverse(x, y) {
    const r = hypot(x, y), z = rhoInv(r); let d, H;
    if (!polar) {
      const alt = (90 - z) * D2R, az = atan2(-x, -y), sd = sin(alt) * sphi + cos(alt) * cphi * cos(az); d = asin(max(-1, min(1, sd)));
      const cd = cos(d); H = atan2(-sin(az) * cos(alt) / cd, (sin(alt) - sd * sphi) / (cd * cphi));
    } else { H = south ? atan2(x, -y) : atan2(x, y); d = (south ? z - 90 : 90 - z) * D2R; }
    const ra = LR - H, v = mulTv(P, [cos(d) * cos(ra), cos(d) * sin(ra), sin(d)]);
    return [((atan2(v[1], v[0]) * R2D) + 360) % 360, asin(max(-1, min(1, v[2]))) * R2D];
  }
  const out = [];
  const push = s => out.push(s);
  const SZ = F * 2 + 0, W = 90;
  const phys = S.diameter ? S.diameter * 90 / 80 : 90;   // physical size in mm (laser)
  const widthAttr = th.laser ? `${f2(phys)}mm" height="${f2(phys)}mm` : '100%" height="100%';
  const mirror = th.laser && S.mirror;
  push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 90 90" width="${widthAttr}" preserveAspectRatio="xMidYMid meet" font-family="${esc(th.nameFont)}">`);
  push(`<defs><clipPath id="clipmap"><circle cx="${C}" cy="${C}" r="${R + 0.02}"/></clipPath>`);
  if (th.glowMW) push(`<filter id="blur" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="0.8"/></filter>`);
  if (th.starShape === 'glow') push(`<filter id="sglow" x="-300%" y="-300%" width="700%" height="700%"><feGaussianBlur stdDeviation="0.35"/></filter>`);
  if (S.theme === 'night') push(`<radialGradient id="nightdisc" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#0d1530"/><stop offset="0.75" stop-color="#060a1a"/><stop offset="1" stop-color="#03050e"/></radialGradient>`);
  push(`</defs>`);
  if (mirror) push(`<g transform="translate(90,0) scale(-1,1)">`);
  if (th.outer && !th.laser) push(`<rect width="90" height="90" fill="${th.outer}"/>`);
  if (th.disc) push(`<circle cx="${C}" cy="${C}" r="${F}" fill="${th.disc}"/>`);
  if (S.theme === 'classic') push(`<circle cx="${C}" cy="${C}" r="${F - 0.3}" fill="none" stroke="${th.ring}" stroke-width="0.5"/><circle cx="${C}" cy="${C}" r="${F - 1.0}" fill="none" stroke="${th.ring}" stroke-width="0.15"/>`);
  if (S.theme === 'technical') push(`<circle cx="${C}" cy="${C}" r="${F - 0.3}" fill="none" stroke="${th.ring}" stroke-width="0.25" opacity="0.6"/>`);
  const X = v => f2(C + v);
  const occupied = [];
  function place(x, y, text, size, anchor) {
    const w = text.length * size * 0.56, h = size * 1.05;
    const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x, r = [x0, y - h * 0.8, x0 + w, y + h * 0.25];
    if (hypot(r[0], y) > R - 0.6 || hypot(r[2], y) > R - 0.6 || hypot(x, y) > R - 0.5) return false;
    for (const o of occupied) if (r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1]) return false;
    occupied.push(r); return true;
  }

  push(`<g clip-path="url(#clipmap)">`);
  /* Milky Way */
  if (L.mw) {
    const g = mwGrid(SKY), rnd = mulberry(12345), N = Math.round(70000 * (R / 35) * (R / 35) * (S.mwDensity || 1));
    const PR = [0, 0.11, 0.17, 0.25, 0.35, 0.46].map(p => p * th.mwMul);
    const rr = th.mwDot, pts = [];
    for (let i = 0; i < N; i++) {
      const rad = R * sqrt(rnd()), a = rnd() * 6.2831853, x = rad * cos(a), y = rad * sin(a);
      const [ra, de] = inverse(x, y), lon = ra > 180 ? ra - 360 : ra, li = min(359, floor(lon + 180)), la = min(179, floor(de + 90)), lv = g[la * 360 + li];
      if (lv && rnd() < PR[lv]) pts.push(`<circle cx="${X(x)}" cy="${X(y)}" r="${rr}"/>`);
    }
    push(`<g fill="${th.mw}"${th.glowMW ? ' filter="url(#blur)" opacity="0.26"' : th.laser ? '' : ' opacity="' + (S.theme === 'classic' ? 0.4 : 0.55) + '"'}>${pts.join('')}</g>`);
  }
  /* polyline helpers */
  const sampleStep = 2.5;
  function runsFor(pairs, mode) {
    // pairs: flat [ra,dec,...] J2000. returns array of runs of [x,y]
    const runs = []; let cur = null;
    const visAt = v => toXY(toDate(v));
    let prevV = null, prevP = null, prevVis = false;
    for (let i = 0; i < pairs.length; i += 2) {
      const ra = pairs[i], dec = pairs[i + 1], v = vec(ra, dec);
      if (prevV && mode === 'lin' && abs(ra - pairs[i - 2]) > 180) { if (cur) runs.push(cur); cur = null; prevV = null; }
      if (prevV) {
        const a0 = prevV, a1 = v, ang = acos(max(-1, min(1, a0[0] * a1[0] + a0[1] * a1[1] + a0[2] * a1[2]))) * R2D, n = max(1, ceil(ang / sampleStep));
        const ra0 = pairs[i - 2], de0 = pairs[i - 1];
        const at = t => mode === 'lin' ? vec(ra0 + (ra - ra0) * t, de0 + (dec - de0) * t) : slerp(a0, a1, t, ang);
        let lastVis = prevVis, lastP = prevP, lastT = 0;
        for (let k = 1; k <= n; k++) {
          const t = k / n, p = visAt(at(t)), vis = p.z <= Lim;
          if (vis !== lastVis) {
            let lo = lastT, hi = t;
            for (let b = 0; b < 14; b++) { const mid = (lo + hi) / 2, pm = visAt(at(mid)); if ((pm.z <= Lim) === lastVis) lo = mid; else hi = mid; }
            const pe = visAt(at(lastVis ? lo : hi));
            if (lastVis) { cur && cur.push([pe.x, pe.y]); if (cur) { runs.push(cur); cur = null; } }
            else { cur = [[pe.x, pe.y]]; }
          }
          if (vis) { if (!cur) cur = []; cur.push([p.x, p.y]); }
          lastVis = vis; lastP = p; lastT = t;
        }
        prevVis = lastVis; prevP = lastP;
      } else { const p = visAt(v); prevVis = p.z <= Lim; prevP = p; if (prevVis) cur = [[p.x, p.y]]; }
      prevV = v;
    }
    if (cur) runs.push(cur);
    return runs;
  }
  function slerp(a, b, t, ang) { if (ang < 1e-6) return a; const A = ang * D2R, s = sin(A), w0 = sin((1 - t) * A) / s, w1 = sin(t * A) / s; return [a[0] * w0 + b[0] * w1, a[1] * w0 + b[1] * w1, a[2] * w0 + b[2] * w1]; }
  const pathD = runs => runs.filter(r => r.length > 1).map(r => 'M' + r.map(p => X(p[0]) + ' ' + X(p[1])).join('L')).join('');
  /* grids */
  const gridLayers = [];
  if (L.radec) {
    let d = '';
    for (let ra = 0; ra < 360; ra += 15) { const pts = []; for (let de = -90; de <= 90; de += 3) pts.push(ra, de); d += pathD(runsFor(pts, 'lin')); }
    for (let de = -80; de <= 80; de += 10) { if (!de) continue; const pts = []; for (let ra = 0; ra <= 360; ra += 3) pts.push(ra, de); d += pathD(runsFor(pts, 'lin')); }
    push(`<path d="${d}" fill="none" stroke="${th.radec}" stroke-width="${th.gridW}" stroke-dasharray="0.7 0.5"/>`);
  }
  if (L.altaz && !polar) {
    let d = '';
    for (let alt = 15; alt < 90; alt += 15) { const r = rho(90 - alt); d += `M${X(r)} ${X(0)}A${f2(r)} ${f2(r)} 0 1 0 ${X(-r)} ${X(0)}A${f2(r)} ${f2(r)} 0 1 0 ${X(r)} ${X(0)}`; }
    for (let az = 0; az < 360; az += 15) { const a = az * D2R; d += `M${X(0)} ${X(0)}L${X(-R * sin(a))} ${X(-R * cos(a))}`; }
    push(`<path d="${d}" fill="none" stroke="${th.grid}" stroke-width="${th.gridW}"/>`);
    if (S.theme === 'technical') {
      let t = ''; for (let alt = 15; alt < 90; alt += 15) { const r = rho(90 - alt); t += `<text x="${X(0.5)}" y="${X(-r - 0.3)}" font-size="1.1" fill="${th.text}" opacity="0.85">${alt}°</text>`; }
      push(t);
    }
  }
  if (L.ecliptic) {
    const e = 23.4392911 * D2R, pts = []; for (let l = 0; l <= 360; l += 2) { const a = l * D2R, x = cos(a), y = sin(a) * cos(e), z = sin(a) * sin(e); pts.push(((atan2(y, x) * R2D) + 360) % 360, asin(z) * R2D); }
    push(`<path d="${pathD(runsFor(pts, 'lin'))}" fill="none" stroke="${th.ecl}" stroke-width="${th.lineW * 1.2}" stroke-dasharray="1.6 0.8"/>`);
  }
  if (L.equator) {
    const pts = []; for (let ra = 0; ra <= 360; ra += 2) pts.push(ra, 0);
    push(`<path d="${pathD(runsFor(pts, 'lin'))}" fill="none" stroke="${th.equ}" stroke-width="${th.lineW}" stroke-dasharray="0.5 0.9"/>`);
  }
  if (L.bounds) {
    let d = ''; for (const b of SKY.b) d += pathD(runsFor(b.map((v, i) => i % 2 ? v : (v + 360) % 360), 'lin'));
    push(`<path d="${d}" fill="none" stroke="${th.bounds}" stroke-width="${th.gridW * 1.3}" stroke-dasharray="1.2 0.6"/>`);
  }
  /* constellation lines */
  if (L.lines) {
    let d = ''; for (const k in SKY.l) for (const ln of SKY.l[k]) d += pathD(runsFor(ln, 'gc'));
    push(`<path d="${d}" fill="none" stroke="${th.line}" stroke-opacity="${th.lineOp}" stroke-width="${th.lineW}" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  /* stars */
  const maglim = S.maglim == null ? 6 : S.maglim, st = SKY.s, starPos = [];
  if (L.stars) {
    const parts = [], sizeOf = m => max(th.minDia, (0.22 + 0.19 * pow(6.3 - m, 1.15) * 0.55) * th.starScale + (th.starShape === 'star' ? 0.05 : 0)) * (R / 35 > 1 ? 1 : 1);
    function pow(a, b) { return Math.pow(a, b); }
    const glowParts = [];
    for (let i = st.length / 4 - 1; i >= 0; i--) {
      const m = st[i * 4 + 2]; if (m > maglim) continue;
      const p = xyJ(st[i * 4], st[i * 4 + 1]); if (p.z > Lim) continue;
      const dia = sizeOf(m), x = X(p.x), y = X(p.y);
      starPos[i] = [p.x, p.y, dia];
      const fill = S.theme === 'night' ? bvColor(st[i * 4 + 3]) : th.star;
      if (th.starShape === 'star' && dia > 1.2) {
        const rr = dia * 0.95, q = rr * 0.22; parts.push(`<path d="M${x} ${f2(y - rr)}L${f2(+x + q)} ${f2(+y - q)}L${f2(+x + rr)} ${y}L${f2(+x + q)} ${f2(+y + q)}L${x} ${f2(+y + rr)}L${f2(+x - q)} ${f2(+y + q)}L${f2(+x - rr)} ${y}L${f2(+x - q)} ${f2(+y - q)}Z" fill="${fill}"/>`);
      } else parts.push(`<circle cx="${x}" cy="${y}" r="${f3(dia / 2)}" fill="${fill}"/>`);
      if (th.starShape === 'glow' && dia > 0.9) glowParts.push(`<circle cx="${x}" cy="${y}" r="${f3(dia * 0.95)}" fill="${fill}" opacity="0.55"/>`);
    }
    if (glowParts.length) push(`<g filter="url(#sglow)">${glowParts.join('')}</g>`);
    push(`<g>${parts.join('')}</g>`);
  }
  /* Polaris / celestial pole: rays and rings plus a highlighted pole star */
  const poleLabels = [];
  if (L.pole) {
    const sg = south ? -1 : 1; let d = '';
    for (let ra = 0; ra < 360; ra += 15) { const pts = []; for (let de = 90; de >= -90; de -= 3) pts.push(ra, sg * de); d += pathD(runsFor(pts, 'lin')); }
    for (let de = 80; de >= -80; de -= 10) { const pts = []; for (let ra = 0; ra <= 360; ra += 2) pts.push(ra, sg * de); d += pathD(runsFor(pts, 'lin')); }
    push(`<path d="${d}" fill="none" stroke="${th.poleLine}" stroke-width="${f3(th.gridW * 1.4)}" stroke-opacity="${S.theme === 'night' ? 0.6 : 0.85}"/>`);
    const pp = toXY(toDate([0, 0, sg]));
    if (pp.z <= Lim) {
      const target = south ? [317.2, -88.96] : [37.95, 89.26]; let bi = -1, bd = 1e9;
      for (let i = 0; i < st.length / 4; i++) { const dd = abs(st[i * 4] - target[0]) * 0.02 + abs(st[i * 4 + 1] - target[1]); if (dd < bd && st[i * 4 + 2] < 6) { bd = dd; bi = i; } }
      const pc = S.theme === 'night' ? '#fff6d8' : th.star, px = X(pp.x), py = X(pp.y);
      if (!south && bi >= 0) {
        const q = xyJ(st[bi * 4], st[bi * 4 + 1]), x = X(q.x), y = X(q.y), rr = 2.6, k = 0.7;
        let sp = ''; for (let a = 0; a < 8; a++) { const ang = a * Math.PI / 4, len = a % 2 ? rr * 0.6 : rr; sp += `M${x} ${y}L${f2(+x + len * cos(ang))} ${f2(+y + len * sin(ang))}`; }
        push(`<path d="${sp}" stroke="${pc}" stroke-width="0.22" stroke-linecap="round" fill="none"/><circle cx="${x}" cy="${y}" r="1.45" fill="none" stroke="${pc}" stroke-width="0.2"/><circle cx="${x}" cy="${y}" r="0.75" fill="${pc}"/>`);
        poleLabels.push([q.x, q.y, 'Polaris · North Star']);
        if (hypot(q.x - pp.x, q.y - pp.y) > 0.4) push(`<path d="M${f2(+px - 0.7)} ${py}H${f2(+px + 0.7)}M${px} ${f2(+py - 0.7)}V${f2(+py + 0.7)}" stroke="${pc}" stroke-width="0.12"/>`);
      } else {
        push(`<path d="M${f2(+px - 1.4)} ${py}H${f2(+px + 1.4)}M${px} ${f2(+py - 1.4)}V${f2(+py + 1.4)}" stroke="${pc}" stroke-width="0.2"/><circle cx="${px}" cy="${py}" r="1.1" fill="none" stroke="${pc}" stroke-width="0.2"/>`);
        poleLabels.push([pp.x, pp.y, south ? 'South celestial pole' : 'North celestial pole']);
      }
    }
  }
  /* bodies */
  const infoBodies = [];
  const obs = [cphi * cL, cphi * sL, sphi];
  const bodies = bodiesAt(S.jd), sunB = bodies[0];
  let bodySvg = '', bodyLabels = [];
  if (L.bodies || true) {
    const sunXY = toXY(sunB.v);
    for (const b of bodies) {
      let v = b.v;
      if (b.id === 'moon') { const g = b.geo, t = [g[0] - obs[0], g[1] - obs[1], g[2] - obs[2]]; v = norm(t); }
      const p = toXY(v);
      let altDeg = p.alt; if (polar) { const A = v[0] * cL + v[1] * sL; altDeg = asin(max(-1, min(1, v[2] * sphi + A * cphi))) * R2D; }
      infoBodies.push({ id: b.id, name: b.name, alt: altDeg, illum: b.illum });
      if (!L.bodies || p.z > Lim - (polar ? 0 : 1.5) || b.id === 'sun' && altDeg < -1 && !polar) continue;
      if (polar && b.id === 'sun' && false) continue;
      if (b.id === 'sun' && altDeg < 0) continue;
      const cx = X(p.x), cy = X(p.y), col = th.bodyColors ? ({ sun: '#ffd45e', moon: '#f4f1e4', mercury: '#c9c4bd', venus: '#fff6d6', mars: '#ff8c69', jupiter: '#ffe2b5', saturn: '#f0dca0' })[b.id] : th.star;
      const rad = ({ sun: 2.0, moon: 1.7, mercury: 0.7, venus: 1.1, mars: 0.9, jupiter: 1.1, saturn: 0.95 })[b.id];
      if (b.id === 'moon') {
        const k = b.illum, sp = toXY(sunB.v), ang = atan2(sp.y - p.y, sp.x - p.x) * R2D, rx = abs(2 * k - 1) * rad;
        const lit = k > 0.985 ? `<circle r="${rad}" fill="${col}"/>` : k < 0.015 ? '' : `<path d="M0 ${-rad}A${rad} ${rad} 0 0 1 0 ${rad}A${f2(rx)} ${rad} 0 0 ${k > 0.5 ? 1 : 0} 0 ${-rad}Z" fill="${col}"/>`;
        bodySvg += `<g transform="translate(${cx} ${cy}) rotate(${f2(ang)})"><circle r="${rad}" fill="${th.bodyColors ? 'rgba(255,255,255,0.12)' : (th.disc && !th.laser ? th.disc : '#fff')}" stroke="${col}" stroke-width="0.22"/>${lit}</g>`;
      } else if (b.id === 'sun') {
        bodySvg += `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="${col}"/><circle cx="${cx}" cy="${cy}" r="${rad + 0.8}" fill="none" stroke="${col}" stroke-width="0.2"/>`;
      } else {
        bodySvg += `<circle cx="${cx}" cy="${cy}" r="${rad + 0.55}" fill="none" stroke="${col}" stroke-width="0.22"/><circle cx="${cx}" cy="${cy}" r="${f2(rad * 0.55)}" fill="${col}"/>`;
      }
      bodyLabels.push([p.x, p.y, b.name, rad, col]);
      occupied.push([p.x - rad - 0.8, p.y - rad - 0.8, p.x + rad + 0.8, p.y + rad + 0.8]);
    }
    if (bodySvg) push(`<g>${bodySvg}</g>`);
  }
  /* labels */
  let lab = '';
  for (const [x, y, text] of poleLabels) {
    const size = 1.6 * ls, right = hypot(x + 2.8 + text.length * size * 0.56, y) < R - 0.6, tx = right ? x + 2.8 : x - 2.8;
    occupied.push(right ? [tx, y - size * 0.8, tx + text.length * size * 0.56, y + size * 0.3] : [tx - text.length * size * 0.56, y - size * 0.8, tx, y + size * 0.3]);
    lab += `<text x="${X(tx)}" y="${X(y + 0.55)}" font-size="${size}" font-weight="600"${right ? '' : ' text-anchor="end"'} fill="${th.text}"${S.theme === 'classic' ? ' font-style="italic"' : ''}>${esc(text)}</text>`;
  }
  const fontC = th.nameFont, ital = th.nameStyle === 'italic' ? ' font-style="italic"' : '';
  if (L.starNames) {
    const ids = Object.keys(SKY.n).map(Number).sort((a, b) => st[a * 4 + 2] - st[b * 4 + 2]);
    const snm = S.starNameMag == null ? (S.theme === 'technical' ? 3.2 : 2.5) : S.starNameMag;
    for (const i of ids) {
      if (st[i * 4 + 2] > snm) continue;
      const sp = starPos[i]; if (!sp) continue;
      const size = 1.25 * ls, text = SKY.n[i];
      const x = sp[0] + sp[2] / 2 + 0.5, y = sp[1] + 0.4;
      if (place(x, y, text, size, 'start')) lab += `<text x="${X(x)}" y="${X(y)}" font-size="${size}" fill="${th.starNameColor}"${ital}>${esc(text)}</text>`;
    }
  }
  for (const [x, y, name, rad, col] of bodyLabels) {
    const size = 1.45 * ls;
    const w = name.length * size * 0.56, right = hypot(x + rad + 1.1 + w, y) < R - 0.6;
    lab += right ? `<text x="${X(x + rad + 1.1)}" y="${X(y + 0.5)}" font-size="${size}" fill="${th.bodyColors ? col : th.text}"${ital}>${esc(name)}</text>`
      : `<text x="${X(x - rad - 1.1)}" y="${X(y + 0.5)}" font-size="${size}" text-anchor="end" fill="${th.bodyColors ? col : th.text}"${ital}>${esc(name)}</text>`;
  }
  if (L.conNames) {
    const sz = th.conSize * ls;
    for (const c of SKY.c) {
      const p = xyJ(c[2], c[3]); if (p.z > Lim - 4) continue;
      let text = th.conCaps ? (S.theme === 'technical' ? c[0] : c[1].toUpperCase()) : c[1];
      if (place(p.x, p.y, text, sz, 'middle')) lab += `<text x="${X(p.x)}" y="${X(p.y)}" font-size="${sz}" text-anchor="middle" fill="${th.names}" letter-spacing="${th.conCaps && S.theme !== 'technical' ? 0.15 : 0.05}"${ital} opacity="0.95">${esc(text)}</text>`;
    }
  }
  if (lab) push(`<g>${lab}</g>`);
  if (S.theme === 'technical' && L.zenith && !polar) push(`<path d="M${X(-1.2)} ${X(0)}H${X(1.2)}M${X(0)} ${X(-1.2)}V${X(1.2)}" stroke="${th.text}" stroke-width="0.12"/><circle cx="${X(0)}" cy="${X(0)}" r="0.9" fill="none" stroke="${th.text}" stroke-width="0.1"/>`);
  push(`</g>`);
  /* ring, ticks, labels */
  if (L.ring) {
    const r1 = R + 0.7, r2 = R + 2.0;
    push(`<circle cx="${C}" cy="${C}" r="${r1}" fill="none" stroke="${th.ring}" stroke-width="${th.ringW}"/>`);
    push(`<circle cx="${C}" cy="${C}" r="${r2}" fill="none" stroke="${th.ring}" stroke-width="${f2(th.ringW * 0.5)}"/>`);
    // angular positions of marks around the ring (screen angle: 0 = up, clockwise)
    function pos(rr, ang) { return [C + rr * sin(ang), C - rr * cos(ang)]; }
    // local: az measured N->E, E at left: screen angle (clockwise from up) = -az. polar north: x=r sin H, y(down)=r cos H -> angle from up clockwise = pi - H ; south: y=-r cos H -> angle = H
    const angOf = v => !polar ? -v * D2R : (south ? (lst - v) * D2R : Math.PI - (lst - v) * D2R);
    if (th.ticks || polar) {
      let d = '', step = polar ? 15 / 3 : 5;
      for (let v = 0; v < 360; v += step) { const a = angOf(v), major = polar ? (v % 15 === 0) : (v % 15 === 0), ra = major ? r1 : r1 + (r2 - r1) * 0.45, p0 = pos(ra, a), p1 = pos(r2 - 0.0, a); d += `M${f2(p0[0])} ${f2(p0[1])}L${f2(p1[0])} ${f2(p1[1])}`; }
      push(`<path d="${d}" stroke="${th.ring}" stroke-width="0.12" fill="none"/>`);
    }
    let tx = '';
    const cardR = R + 2.6 + 1.3 * ls, cs = f2(2.6 * ls);
    if (!polar) {
      for (const [lab2, az] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) { const p = pos(cardR, angOf(az)); tx += `<text x="${f2(p[0])}" y="${f2(p[1] + cs * 0.35)}" font-size="${cs}" text-anchor="middle" fill="${th.text}" font-weight="600"${ital}>${lab2}</text>`; }
      if (S.theme === 'technical') for (let az = 30; az < 360; az += 30) { if (az % 90 === 0) continue; const p = pos(cardR, angOf(az)); tx += `<text x="${f2(p[0])}" y="${f2(p[1] + 0.5)}" font-size="1.4" text-anchor="middle" fill="${th.text}">${az}°</text>`; }
    } else {
      const step = S.theme === 'technical' ? 1 : 3;
      for (let h = 0; h < 24; h += step) { const p = pos(cardR - 0.3, angOf(h * 15)); tx += `<text x="${f2(p[0])}" y="${f2(p[1] + 0.55)}" font-size="${f2(1.7 * ls)}" text-anchor="middle" fill="${th.text}">${h}ʰ</text>`; }
    }
    push(`<g>${tx}</g>`);
  }
  /* caption */
  if (L.caption && S.caption) {
    const rb = F - 1.0, fs = th.laser && !S.panel ? 1.7 : 1.9, emo = th.laser && S.emoji || null,
      chars = Array.from(capital(S, th.laser ? cleanEmoji(S.caption) : String(S.caption))).filter(ch => !th.laser || !isEmoji(ch) || emo && emo[ch]);
    const cw = ch => emo && isEmoji(ch) ? fs * emo[ch][1] + 0.25 : fs * (/[IJ.,:;·'!|\s]/.test(ch) ? 0.34 : /[MW@]/.test(ch) ? 0.88 : /[0-9]/.test(ch) ? 0.6 : 0.7) + 0.25;
    const total = chars.reduce((s, ch) => s + cw(ch), 0), maxA = 150 * D2R;
    let acc = -total / 2, g = '';
    for (const ch of chars) {
      const w = cw(ch), mid = acc + w / 2; acc += w;
      if (ch === ' ') continue;
      const th2 = Math.PI / 2 - mid / rb, px = C + rb * cos(th2), py = C + rb * sin(th2), rot = th2 * R2D - 90;
      if (emo && isEmoji(ch)) g += `<path transform="translate(${f2(px)} ${f2(py)}) rotate(${f2(rot)}) scale(${fs}) translate(${f3(-emo[ch][1] / 2)} 0)" d="${emo[ch][0]}"/>`;
      else g += `<text transform="translate(${f2(px)} ${f2(py)}) rotate(${f2(rot)})" font-size="${fs}" text-anchor="middle">${esc(ch)}</text>`;
    }
    push(`<g fill="${th.text}"${ital}>${g}</g>`);
  }
  if (th.laser && S.cut !== false) push(`<circle cx="${C}" cy="${C}" r="${F}" fill="none" stroke="#f00" stroke-width="${exp ? 0.01 : 0.12}"/>`);
  if (mirror) push(`</g>`);
  push(`</svg>`);
  return { svg: out.join(''), info: { lst: lst / 15, bodies: infoBodies, stars: Object.keys(starPos).length } };
}

/* ---------- rectangular acrylic panel (laser) ----------
   S.panel = { w, h, map, margin, cut, finished, title, line2, font, measure(text, font) -> width in em }
   Colours follow tools/lasercolors.py: green = sky, blue = message, red = cut. No black (Epilog cannot colour-map it).
   Without the cut the page is exactly the sheet; with it the page is 5 mm larger on every side.
   S.panel.disc = { d, tab, tabW, tabH, pos }: a round disc of diameter d instead, with a tab for the LED stand (disc bottom = top of the stand).
   pos = { title, line2, caption }: 'top' / 'bottom' = curved along the edge, 'ring' = the same at angle ang[key] (degrees clockwise from the top), 'below' = straight under the map, 'neck' = on a taller neck between
   disc and stand; caption (place and date) also 'off'. The map stays in the centre of the disc and
   gets as big as the texts allow.
   S.panel.move = { map, title, line2, caption }: mm moved up (+) or down (-). Straight texts and the map only: a curved text stays on its edge, and
   curved place/date goes with the map. Nothing leaves the acrylic; on a disc the map gets smaller to make room.
   info.moves = { key: { by, up, down } }: what was really moved, and how much further it could go; info.boxes = { key: [top, bottom, half width] } in mm; info.touching = [[text, other], ...].
   S.street = { data, radius, ... }: a street map (map.js) takes the place of the sky chart. */
/* Emojis are engraved as single-colour shapes. S.emoji = { char: [path, advance] } in em units, y down (fonts/make_emoji.py). */
const EMO_RE = /[\u2190-\u2BFF]|(?![0-9#*\u00A9\u00AE\u2122])\p{Extended_Pictographic}/u;
const capital = (S, t) => S.capitals === false ? t : t.toUpperCase();      // place text: capitals unless switched off
const cleanEmoji = t => String(t).replace(/[\uFE0E\uFE0F\u200D\u{1F3FB}-\u{1F3FF}]/gu, '');      // variation selectors, joiners, skin tones
const isEmoji = ch => EMO_RE.test(ch);
function textRuns(t, map) {                            // 'Sara ❤ Adam' -> [{t:'Sara '},{e:'❤'},{t:' Adam'}]; emojis without a shape are dropped
  const out = [];
  for (const ch of Array.from(cleanEmoji(t))) {
    if (isEmoji(ch)) { if (map && map[ch]) out.push({ e: ch }); }
    else if (out.length && out[out.length - 1].t != null) out[out.length - 1].t += ch; else out.push({ t: ch });
  }
  return out;
}
const PANEL = { sky: '#00ff00', text: '#0000ff', cut: '#ff0000', minStroke: 0.16, hairline: 0.0254 };
function discOutline(d, tab) {                         // path in page mm, disc centre at (d/2, d/2)
  const R = d / 2, X = v => f3(R + v);
  if (!tab) return `M${X(-R)} ${X(0)}A${R} ${R} 0 1 1 ${X(R)} ${X(0)}A${R} ${R} 0 1 1 ${X(-R)} ${X(0)}Z`;
  const a = tab.w / 2, B = R + tab.h, f = 2, c = 1, yc = sqrt((R + f) ** 2 - (a + f) ** 2), q = R / (R + f), tx = (a + f) * q, ty = yc * q;   // f = fillet where the tab meets the disc, c = tab corner
  return `M${X(c - a)} ${X(B)}A${c} ${c} 0 0 1 ${X(-a)} ${X(B - c)}V${X(yc)}A${f} ${f} 0 0 0 ${X(-tx)} ${X(ty)}A${R} ${R} 0 1 1 ${X(tx)} ${X(ty)}A${f} ${f} 0 0 0 ${X(a)} ${X(yc)}V${X(B - c)}A${c} ${c} 0 0 1 ${X(a - c)} ${X(B)}Z`;
}
/* S.panel.least = { font: smallest readable size in mm } (font_limits.py): texts below it are enlarged as far as there is room; info.small = what is still too small */
function renderPanel(S, SKY) {
  const p = S.panel; if (!p.least) return drawPanel(S, SKY);
  const f = { title: p.font, line2: p.font2 || p.font, caption: p.capFont || 'Lato' }, k = { title: p.size || 1, line2: p.size2 || p.size || 1, caption: p.capSize || 1 }, least = key => p.least[f[key]] || 4;
  const sized = dry => Object.assign({}, S, { panel: Object.assign({}, p, { size: k.title, size2: k.line2, capSize: k.caption, dry }) });
  for (let i = 0; i < 6; i++) {                          // a bigger text makes the map smaller, and the caption depends on the map: a few rounds
    const t = drawPanel(sized(true), SKY).info.text, low = Object.keys(t).filter(key => k[key] && t[key] < least(key) - 0.01);
    if (!low.length) break; low.forEach(key => { k[key] = min(12, k[key] * least(key) / t[key] * 1.002); });
  }
  const r = drawPanel(sized(false), SKY), t = r.info.text;
  r.info.small = Object.keys(k).filter(key => t[key] && t[key] < least(key) - 0.05).map(key => ({ key, size: t[key], least: least(key) }));
  return r;
}
function drawPanel(S, SKY) {
  const disc = S.panel.disc, tab = disc && disc.tab ? { w: max(10, min(disc.tabW, disc.d * 0.85)), h: max(3, disc.tabH) } : null;
  const p = disc ? Object.assign({}, S.panel, { w: disc.d, h: disc.d + (tab ? tab.h : 0), map: disc.d, margin: 0 }) : S.panel;
  const W = p.w, m = p.margin == null ? 10 : p.margin; let H = p.h;
  const across = W - 2 * max(m, min(11.5, 0.0767 * W));  // room for a straight line: a wooden stand covers the sides of the sheet, so 10 mm stay free, and script letters reach 1.5 mm further
  // place and date: curved around the map as in the other styles, but drawn here so that its font and size can be chosen
  const joined = t => /[\u0590-\u08FF\u0900-\u0DFF\uFB1D-\uFDFF\uFE70-\uFEFC]/.test(t);        // scripts whose letters join cannot be bent
  const capT = S.layers.caption && S.caption ? capital(S, cleanEmoji(S.caption)) : '', capF = p.capFont || 'Lato', labF = p.labFont || 'Lato', lab = p.labSize || 1;
  // street map in another shape than a circle: its outline, and place/date as a normal line (straight or along the edge of the disc)
  const SM = S.street && (root.StreetMap || require('./map.js')), form = S.street && (S.street.shape && S.street.shape !== 'circle' || (S.street.maps || []).length > 1) ? SM.outline(S.street.shape, (S.street.maps || []).length > 1) : null;
  const wanted = [[p.title, 12, p.font, p.size || 1, 'title'], [p.line2, 6, p.font2 || p.font, p.size2 || p.size || 1, 'line2'], [!disc && (form || joined(capT)) ? capT : '', 4, capF, p.capSize || 1, 'caption', PANEL.sky]].filter(t => t[0]);
  const room = wanted.length ? 8 + wanted.reduce((s, t) => s + t[1] * 1.45, 0) : 0;
  const D = disc ? disc.d : max(20, min(p.map || W, W - 2 * m, H - 2 * m - room));
  let k = 1, skyY = m + D / 2;                         // disc: always its centre
  const measureText = p.measure || (t => t.length * 0.62), emo = S.emoji || {};
  const widths = (t, f) => textRuns(t, emo).map(r => Object.assign(r, { w: r.e ? emo[r.e][1] : measureText(r.t, f) }));
  const measure = (t, f) => widths(t, f).reduce((s, r) => s + r.w, 0);
  let txt = '', moved = [];
  const moves = {}, boxes = {}, EDGE = 3;              // never closer to the edge of the acrylic than this, unless it already was
  const shift = (key, y0, y1, half) => {               // -> mm to add to y
    const up = max(0, y0 - EDGE), down = max(0, (disc ? disc.d : H) - EDGE - y1), dy = max(-up, min(down, -(+(p.move || {})[key] || 0)));
    moves[key] = { by: -dy || 0, up: up + dy, down: down - dy }; boxes[key] = [y0 + dy, y1 + dy, half]; return dy;
  };
  const shiftLine = (q, base) => base + shift(q.key, base - 0.8 * q.size, base + 0.28 * q.size, measure(q.t, q.f) * q.size / 2);
  const layers = Object.assign({}, S.layers, { caption: 0 }), text = {};      // text = {title, line2, caption, labels}: final sizes in mm
  const glyph = (e, tf, size, c) => `<path transform="${tf} scale(${f3(size)})" d="${emo[e][0]}" fill="${c || PANEL.text}"/>`;
  const attrs = q => `font-size="${f2(q.size)}" font-family="${esc(q.f)}" fill="${q.c || PANEL.text}"`;
  function straight(q, base) {                         // one centred line
    const rs = widths(q.t, q.f), letter = q.t.match(/\p{L}/u), rtl = !!letter && /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/.test(letter[0]);
    if (rtl) rs.reverse();                             // Persian, Arabic, Hebrew: the first word goes on the right
    let x = W / 2 - rs.reduce((s, r) => s + r.w, 0) * q.size / 2;
    for (const r of rs) {
      if (r.e) txt += glyph(r.e, `translate(${f2(x)} ${f2(base)})`, q.size, q.c);
      else if (r.t.trim()) {                           // outer spaces collapse in SVG, so the ones on the left are added to x instead
        const lead = r.t.length - (rtl ? r.t.trimEnd() : r.t.trimStart()).length;
        txt += `<text x="${f2(x + (lead ? measureText(' '.repeat(lead), q.f) * q.size : 0))}" y="${f2(base)}" ${attrs(q)}>${esc(r.t.trim())}</text>`;
      }
      x += r.w * q.size;
    }
  }
  function arc(q, cx, cy, rad, top) {                  // one line around (cx, cy), baseline radius rad; letters one by one, kerning kept
    const mid = (q.a == null ? (top ? 0 : 180) : q.a) * D2R;      // middle of the line, clockwise from the top; top = letters stand outwards
    const sp = q.sp || 0;                              // extra space per letter
    let x = -(measure(q.t, q.f) * q.size + sp * Array.from(q.t).length) / 2;
    const put = (w, draw) => {
      const a = (x + w * q.size / 2) / rad, t = top ? mid + a : mid - a, px = cx + rad * sin(t), py = cy - rad * cos(t);
      draw(`translate(${f2(px)} ${f2(py)}) rotate(${f2((top ? t : t - Math.PI) * R2D)})`, w); x += w * q.size + sp;
    };
    for (const r of widths(q.t, q.f)) {
      if (r.e) { put(r.w, (tf, w) => { txt += glyph(r.e, `${tf} translate(${f2(-w * q.size / 2)} 0)`, q.size, q.c); }); continue; }
      const ch = Array.from(r.t); let done = 0;
      ch.forEach((c, i) => {
        const to = measureText(ch.slice(0, i + 1).join(''), r.f || q.f);
        put(to - done, (tf, w) => { if (c.trim()) txt += `<text transform="${tf}" x="${f2(-w * q.size / 2)}" ${attrs(q)}>${esc(c)}</text>`; }); done = to;
      });
    }
  }
  const row = ([t, size, font, scale, key, c], width) => { const f = font || 'Crimson Text'; return { t, f, c, key, size: min(size * scale, width / max(0.1, measure(t, f))) }; };
  // curved place/date, in drawing units: baseline radii cB (bottom) / cT (top), outer radii oB / oT; uc = outside of the N E S W letters
  const capW = measure(capT, capF) * 1.9 + 0.25 * Array.from(capT).length, cs = min(p.capSize || 1, 105 / max(1, capW)), uc = S.street ? 33.7 : 35.9 + 1.3 * lab;      // the street map has no letters
  const cIn = S.street ? 34.9 : 37.6 + 1.3 * (lab - 1), cB = cIn + 1.37 * cs, oB = cB + 0.72 * cs, cT = cIn + 0.1, oT = cT + 1.8 * cs;
  const curveCap = (cy, top) => { const q = { t: capT, f: capF, c: PANEL.sky, size: 1.9 * cs * k, sp: 0.25 * cs * k }; arc(q, W / 2, cy, (top ? cT : cB) * k, top); text.caption = q.size; };
  if (!disc) {
    const curved = capT && !form && !joined(capT); k = D / 2 / (curved ? oB + 0.3 : uc + 0.8);
    const top = m + D, free = H - m - top, rows = wanted.map(q => row(q, across));
    const grow = min(1.5, 0.75 * free / max(1, wanted.reduce((s, q) => s + q[1] * 1.45, 0)));       // fill the space under the map
    if (grow > 1) rows.forEach(q => { q.size = min(q.size * grow, across / max(0.1, measure(q.t, q.f))); });
    const fit = min(1, (free - 4) / max(1, rows.reduce((s, q) => s + q.size * 1.45, 0)));      // never taller than the space under the map
    rows.forEach(q => { q.size *= fit; });
    if (!rows.length) skyY = H / 2;                    // no message: map in the middle
    let y = top + max(0, (free - rows.reduce((s, q) => s + q.size * 1.45, 0)) / 2);
    skyY += shift('map', skyY - D / 2, skyY + D / 2, D / 2);
    for (const q of rows) { straight(q, shiftLine(q, y + q.size * 1.05)); y += q.size * 1.45; text[q.key] = q.size; }
    if (curved) curveCap(skyY, false);
  } else {
    const R = disc.d / 2, edge = max(2, 0.035 * R), pos = Object.assign({ title: 'top', line2: 'bottom', caption: 'bottom' }, disc.pos), at = { top: [], bottom: [], ring: [], below: [], neck: [] };
    const onEdge = w => w === 'top' || w === 'bottom' || w === 'ring', angle = key => (((disc.ang || {})[key] || 0) % 360 + 360) % 360;
    const where = (key, t) => {                        // joined scripts cannot be split into letters for an arc; no neck without a tab
      const w = pos[key], bad = onEdge(w) && joined(t) ? 'joined' : w === 'neck' && !tab ? 'notab' : '';
      if (bad) moved.push({ key, why: bad }); return bad ? 'below' : w;
    };
    const add = (key, t, arcSize, size, font, scale) => { const w = where(key, t), f = font || 'Crimson Text'; at[w].push({ t, f, key, a: w === 'ring' ? angle(key) : undefined, size: (onEdge(w) ? arcSize : size) * R * scale }); };
    if (p.title) add('title', p.title, 0.13, 0.17, p.font, p.size || 1);
    if (p.line2) add('line2', p.line2, 0.075, 0.09, p.font2 || p.font, p.size2 || p.size || 1);
    let cap = capT && pos.caption !== 'off' ? where('caption', S.caption) : 'off';
    if (cap === 'below' || cap === 'neck') { at[cap].push({ t: capT, f: capF, c: PANEL.sky, key: 'caption', size: 0.055 * R * (p.capSize || 1) }); cap = 'off'; }
    if ((form || cap === 'ring') && cap !== 'off') { const q = { a: cap === 'ring' ? angle('caption') : undefined, t: capT, f: capF, c: PANEL.sky, key: 'caption', size: 0.055 * R * (p.capSize || 1) }; if (cap === 'ring') at.ring.push(q); else if (cap === 'top') at.top.push(q); else at.bottom.unshift(q); cap = 'off'; }
    const shrink = (q, width) => { q.size = min(q.size, width / max(0.1, measure(q.t, q.f))); };
    // curved lines from the edge inwards: top reads outside-in, bottom inside-out
    let rt = R - edge, rb = R - edge, span = 0, spanT = 0;   // widest half angle of the bottom / top lines
    const gap = 0.02 * R;
    for (const q of at.top) { shrink(q, 0.8 * R * 2.6); const base = rt - 0.8 * q.size; arc(q, R, R, base, true); rt = base - 0.3 * q.size - gap; spanT = max(spanT, measure(q.t, q.f) * q.size / 2 / base); }
    for (const q of at.bottom.slice().reverse()) { shrink(q, 0.8 * R * 2.6); const base = rb - 0.25 * q.size; arc(q, R, R, base, false); rb = base - 0.8 * q.size - gap; span = max(span, measure(q.t, q.f) * q.size / 2 / base); }
    if (at.top.length) rt -= 0.015 * R; if (at.bottom.length) rb -= 0.015 * R;
    // texts at a chosen angle: as far out as possible, further in where another text is already there. bands = occupied parts of the edge
    const bands = [], apart = (a, b) => abs(((a - b) * R2D % 360 + 540) % 360 - 180) * D2R;
    if (at.top.length) bands.push({ a: 0, half: spanT, rin: rt }); if (at.bottom.length) bands.push({ a: Math.PI, half: span, rin: rb });
    const taken = bands.length;                        // the top and bottom lines have their own checks below
    for (const q of at.ring) {
      shrink(q, 0.8 * R * 2.6); const a = q.a * D2R, up = cos(a) > -0.001; let out = R - edge, half = 0, base = 0;
      for (let i = 0; i <= bands.length; i++) {        // moving in makes the line wider, so look again
        base = out - (up ? 0.8 : 0.25) * q.size; half = measure(q.t, q.f) * q.size / 2 / base + 0.05;
        const hit = bands.filter(b => apart(a, b.a) < half + b.half && b.rin < out); if (!hit.length) break; out = min(...hit.map(b => b.rin));
      }
      arc(q, R, R, base, up); bands.push({ a, half, rin: base - (up ? 0.3 : 0.8) * q.size - 0.035 * R });
    }
    const rings = bands.slice(taken);
    const ut = form ? -min(...form.map(v => v[1])) : cap === 'top' ? oT : uc, ub = form ? max(...form.map(v => v[1])) : cap === 'bottom' ? oB : uc;                // map size in drawing units, up and down from its centre
    const capHalf = cap === 'off' ? 0 : min(1.4, capW * cs / 2 / 38);
    // does the map (scale q, centre d below the disc centre) stay clear of the edge and of the curved lines?
    const clear = (q, d, below) => {
      for (const b of rings) {                         // the map is centred, so its size in a direction is simply its radius there
        if (form) { if (form.some(v => hypot(v[0], v[1]) * q > b.rin && apart(atan2(v[0], -v[1]), b.a) < b.half)) return false; }
        else if (max(uc, cap === 'top' && apart(0, b.a) < b.half + capHalf ? oT : 0, cap === 'bottom' && apart(Math.PI, b.a) < b.half + capHalf ? oB : 0) * q > b.rin) return false;
      }
      if (form) return form.every(v => {
        const x = v[0] * q, y = v[1] * q + d, r = hypot(x, y), a = atan2(abs(x), y);      // a = angle from straight down
        return r <= (Math.PI - a < spanT + 0.05 ? min(rt, R - edge) : a < span + 0.05 && !below ? min(rb, R - edge) : R - edge);
      });
      if (ut * q - d > rt || !below && ub * q + d > rb || hypot(uc * q, d) > R - edge) return false;
      const reach = (u, a, s) => { const w = (u * q) ** 2 - (d * sin(a)) ** 2; return w < 0 ? 0 : s * d * cos(a) + sqrt(w); };     // map edge seen from the disc centre
      for (let a = 0; a <= 1.4; a += 0.05) {
        if (reach(cap === 'top' && a < capHalf ? oT : 34, a, -1) > (a < spanT + 0.05 ? rt : R - edge)) return false;
        if (reach(cap === 'bottom' && a < capHalf ? oB : 34, a, 1) > (a < span + 0.05 && !below ? rb : R - edge)) return false;
      }
      return true;
    };
    const height = rows => rows.reduce((s, q) => s + q.size * 1.3, 0);
    const dMap = shift('map', EDGE + 0.4 * R, 2 * R - EDGE - 0.4 * R, 0); skyY = R + dMap;      // at most 60 % of the way to the edge
    if (at.below.length) {
      at.below.forEach(q => shrink(q, 2 * (R - edge)));
      const lift = at.bottom.length && cos(span) > 0.8;  // straight text goes above the raised ends of a short curved line; under a long one it is narrowed instead
      const y0 = R - rt; let y1 = at.bottom.length ? R + rb * (lift ? cos(span) : 1) : (tab ? 1.97 : 1.91) * R; const fit = min(1, 0.5 * R / height(at.below));
      at.below.forEach(q => { q.size *= fit; });
      const hits = () => {                             // do the straight lines, with the last one ending at y1, touch a text on the edge?
        let y = y1; for (const q of at.below.slice().reverse()) {
          const w = measure(q.t, q.f) * q.size / 2 + 0.02 * R; for (let i = -10; i <= 10; i++) { const x = w * i / 10, a = atan2(x, R - y); if (rings.some(b => hypot(x, y - R) > b.rin && apart(a, b.a) < b.half)) return true; }
          y -= q.size * 1.3;
        }
        return false;
      };
      while (y1 > 1.3 * R && hits()) y1 -= 0.01 * R;
      k = max(0.2, min((skyY - y0) / ut, (y1 - skyY - 0.03 * R - height(at.below)) / ub));
      while (k > 0.2 && !clear(k, dMap, true)) k *= 0.99;
      const r1 = at.bottom.length && !lift ? rb : R - edge; let y = skyY + ub * k + 0.03 * R; y += max(0, (y1 - y - height(at.below)) / 2);
      for (const q of at.below) {
        const dy = shiftLine(q, y + q.size) - y - q.size, low = max(y + dy + q.size * 1.2 - R, R - y - dy - q.size * 0.2), half = sqrt(max(0, r1 * r1 - max(0, low) ** 2));
        shrink(q, 2 * max(half, tab && !at.bottom.length && !dy ? tab.w / 2 - edge : 0)); boxes[q.key][2] = measure(q.t, q.f) * q.size / 2; straight(q, y + dy + q.size); y += q.size * 1.3;
      }
    } else {                                           // the biggest map that fits
      let hi = R / 30; k = 0; for (let i = 0; i < 16; i++) { const q = (k + hi) / 2; if (clear(q, dMap)) k = q; else hi = q; }
    }
    if (at.neck.length) {
      let y = 2 * R;
      for (const q of at.neck) { shrink(q, tab.w - 8); straight(q, y + q.size); y += q.size * 1.35; }
      tab.h += y - 2 * R + 2; H += y - 2 * R + 2;
    }
    for (const w in at) for (const q of at[w]) text[q.key] = q.size;
    if (cap === 'top' || cap === 'bottom') curveCap(skyY, cap === 'top');
  }
  if (p.dry) return { info: { text } };                  // only the text sizes were asked for
  if (disc) { const r = (form ? 33.5 : uc) * k; boxes.map = [skyY - r, skyY + r, r]; }
  // which texts lie on another one or on the map
  const touching = [], lines = Object.keys(boxes).filter(key => key !== 'map');
  const rims = !form ? null : (S.street.maps || []).length > 1 ? [form.slice(0, form.length / 2), form.slice(form.length / 2)] : [form];
  const within = (x, y, poly) => { let odd = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [c, d] = poly[j]; if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) odd = !odd; } return odd; };
  lines.forEach((key, i) => {
    const [y0, y1, half] = boxes[key];
    for (const other of lines.slice(i + 1)) if (min(y1, boxes[other][1]) - max(y0, boxes[other][0]) > 0.5) touching.push([key, other]);
    for (let n = 0; n < 63; n++) {                     // points all over the text
      const x = half * (n % 21 / 10 - 1), y = y0 + (y1 - y0) * Math.floor(n / 21) / 2 - skyY;
      if (rims ? rims.some(r => within(x / k, y / k, r)) : hypot(x, y) < boxes.map[2] - 0.5) { touching.push([key, 'map']); break; }
    }
  });
  if (S.street) S = Object.assign({}, S, { street: Object.assign({}, S.street, { k }) });
  const r = S.street ? SM.render(S) : render(Object.assign({}, S, { theme: 'laser', cut: false, mirror: false, layers, labelScale: lab }), SKY);
  const sky = r.svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '').replace(/<defs>.*?<\/defs>/, '')
    .replace(/ clip-path="[^"]*"/g, '').replace(/ (stroke-)?opacity="[^"]*"/g, '')
    .replace(/"#000"/g, '"' + PANEL.sky + '"')
    .replace(/stroke-width="([^"]*)"/g, (_, v) => `stroke-width="${f3(max(+v, PANEL.minStroke / k))}"`);
  const pad = p.cut ? 5 : 0, PW = W + 2 * pad, PH = f2(H + 2 * pad);
  let art = `<g id="SKY" font-family="${esc(labF)}" transform="translate(${f2(W / 2 - 45 * k)} ${f2(skyY - 45 * k)}) scale(${k.toFixed(5)})">${sky}</g><g id="MESSAGE">${txt}</g>`;
  if (S.mirror) art = `<g transform="translate(${W} 0) scale(-1 1)">${art}</g>`;
  let bg = '';
  const outline = a => disc ? `<path d="${discOutline(disc.d, tab)}" ${a}/>` : `<rect width="${W}" height="${H}" ${a}/>`;
  if (p.finished && !S.forExport) {
    // the page sets the colour of the light
    art = art.split(PANEL.sky).join('currentColor').split(PANEL.text).join('currentColor').split('"#fff"').join('"#14110d"');
    bg = outline(disc ? 'fill="#14110d" stroke="currentColor" stroke-opacity="0.35" stroke-width="0.4"' : 'fill="#14110d"');
  }
  const cut = p.cut ? `<g id="CUT">${outline(`fill="none" stroke="${PANEL.cut}" stroke-width="${S.forExport ? PANEL.hairline : 0.4}"`)}</g>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${PW} ${PH}" width="${PW}mm" height="${PH}mm">${bg}${art}${cut}</svg>`;
  return { svg, info: Object.assign({}, r.info, { map: D, tab, width: W, height: f2(H), moved, moves, boxes, touching, ring: 67 * k, text: S.street ? text : Object.assign(text, { labels: 2.6 * lab * k }) }) };
}

const API = { render, renderPanel, isEmoji, cleanEmoji, THEMES, jdFromMs, utcMs, tzOffsetMin, gmstDeg, bodiesAt, precMatrix, _internals: { vec, mulv } };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Sky = API;
})(typeof window !== 'undefined' ? window : globalThis);

#!/usr/bin/env python3
"""
add_cut_and_tab.py - add a laser CUT outline (and, when needed, a mounting TAB) to any engraving SVG.

Input : an SVG whose filled <path>s are the engraving (strokes are ignored).
Output: <name>_panel.svg in millimetres with two layers
          ENGRAVE  your artwork, black fill (raster-engrave)
          CUT      black hairline 0.001 in, 100% opacity (CEED wiki "vector cut") around the whole artwork,
                   offset outward, optionally with a tab that drops into the lamp stand's slot

Defaults: 72 mm wide x 24 mm deep tab, 1 mm cut offset, 2 mm fillets where the tab meets the panel.
Set --tab-w / --tab-h to fit the slot of the stand you actually use (measure its slot length and depth;
keep the tab a few mm shorter than the slot and no deeper than it).

Output goes to <repo>/output/ unless --outdir or -o is given.

Examples
  python add_cut_and_tab.py art.svg                      # cut outline + tab  -> output/art_panel.svg (+ .pdf)
  python add_cut_and_tab.py art.svg --no-tab             # cut outline only
  python add_cut_and_tab.py art.svg --tab-h 8            # shallower tab (mm below the artwork's lowest point)
  python add_cut_and_tab.py art.svg --tab-at center      # tab under the middle of the artwork (default: lowest point)
  python add_cut_and_tab.py art.svg --tab-at 60          # tab centred 60 mm from the artwork's left edge
  python add_cut_and_tab.py art.svg --width 150          # scale the artwork to 150 mm wide
  python add_cut_and_tab.py a.svg b.svg folder/ --outdir out/     # batch: files and/or folders
  python add_cut_and_tab.py art.svg --sheet 200 --keep-colors     # engrave a whole 200 x 200 mm sheet, tab cut saved
                                                                  # separately (art_tabcut.svg/.pdf) to run later

Size: --width wins; else --scale (mm per SVG unit); else the SVG's own mm/cm/in size; else 0.169 mm/unit.
Requires: numpy, opencv-python, contourpy, and img2svg.py in the same folder.
"""
import argparse, math, os, re, shutil, subprocess, sys
import xml.etree.ElementTree as ET
import numpy as np
import cv2

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from img2svg import trace_field, fmt
import lasercolors

HAIR = 0.0254   # 0.001 in


# ------------------------------------------------------------------ svg parsing
NUM = r'[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?'


def mat_mul(a, b):
    return (a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3],
            a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5])


def parse_transform(s):
    m = (1, 0, 0, 1, 0, 0)
    for name, args in re.findall(r'(\w+)\s*\(([^)]*)\)', s or ''):
        v = [float(x) for x in re.findall(NUM, args)]
        if name == 'matrix' and len(v) == 6:
            t = tuple(v)
        elif name == 'translate':
            t = (1, 0, 0, 1, v[0], v[1] if len(v) > 1 else 0)
        elif name == 'scale':
            t = (v[0], 0, 0, v[1] if len(v) > 1 else v[0], 0, 0)
        elif name == 'rotate':
            a = math.radians(v[0]); c, s_ = math.cos(a), math.sin(a)
            t = (c, s_, -s_, c, 0, 0)
            if len(v) == 3:
                t = mat_mul(mat_mul((1, 0, 0, 1, v[1], v[2]), t), (1, 0, 0, 1, -v[1], -v[2]))
        else:
            continue
        m = mat_mul(m, t)
    return m


def parse_path(d):
    """SVG path data -> subpaths [(start, [segments], closed)] in absolute coords.
    segment = ('L', p) | ('C', c1, c2, p) | ('Q', c, p)"""
    tok = re.findall(r'[MmLlHhVvCcSsQqTtZz]|' + NUM, d)
    subs, sub = [], None
    cur = start = (0.0, 0.0)
    lastc = None
    cmd, i, n = None, 0, len(tok)
    need = {'M': 2, 'L': 2, 'H': 1, 'V': 1, 'C': 6, 'S': 4, 'Q': 4, 'T': 2}
    while i < n:
        t = tok[i]
        if t[0].isalpha():
            cmd = t; i += 1
            if cmd in 'Zz':
                if sub is not None:
                    sub[2] = True
                    subs.append(tuple(sub)); sub = None
                cur = start; lastc = None
                continue
        elif cmd is None:
            raise ValueError('path data does not start with a command')
        up, rel = cmd.upper(), cmd.islower()
        k = need[up]
        v = [float(x) for x in tok[i:i + k]]; i += k
        ox, oy = cur if rel else (0.0, 0.0)
        if up == 'M':
            if sub is not None:
                subs.append(tuple(sub))
            cur = start = (v[0] + ox, v[1] + oy)
            sub = [start, [], False]
            cmd = 'l' if rel else 'L'            # implicit lineto for extra pairs
            lastc = None
            continue
        if sub is None:
            sub = [cur, [], False]
        if up == 'L':
            p = (v[0] + ox, v[1] + oy); sub[1].append(('L', p)); cur = p; lastc = None
        elif up == 'H':
            p = (v[0] + (cur[0] if rel else 0), cur[1]); sub[1].append(('L', p)); cur = p; lastc = None
        elif up == 'V':
            p = (cur[0], v[0] + (cur[1] if rel else 0)); sub[1].append(('L', p)); cur = p; lastc = None
        elif up == 'C':
            c1, c2, p = (v[0] + ox, v[1] + oy), (v[2] + ox, v[3] + oy), (v[4] + ox, v[5] + oy)
            sub[1].append(('C', c1, c2, p)); cur = p; lastc = ('C', c2)
        elif up == 'S':
            c1 = (2 * cur[0] - lastc[1][0], 2 * cur[1] - lastc[1][1]) if lastc and lastc[0] == 'C' else cur
            c2, p = (v[0] + ox, v[1] + oy), (v[2] + ox, v[3] + oy)
            sub[1].append(('C', c1, c2, p)); cur = p; lastc = ('C', c2)
        elif up == 'Q':
            c, p = (v[0] + ox, v[1] + oy), (v[2] + ox, v[3] + oy)
            sub[1].append(('Q', c, p)); cur = p; lastc = ('Q', c)
        elif up == 'T':
            c = (2 * cur[0] - lastc[1][0], 2 * cur[1] - lastc[1][1]) if lastc and lastc[0] == 'Q' else cur
            p = (v[0] + ox, v[1] + oy)
            sub[1].append(('Q', c, p)); cur = p; lastc = ('Q', c)
    if sub is not None:
        subs.append(tuple(sub))
    return subs


def apply(m, p):
    return (m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5])


def transform_sub(sub, m):
    st, segs, closed = sub
    out = []
    for s in segs:
        out.append((s[0],) + tuple(apply(m, q) for q in s[1:]))
    return (apply(m, st), out, closed)


def read_art(path):
    """all filled <path>s of the SVG -> (subpaths in the SVG's user units, (layer id, fill colour) of each).
    The layer is the id of the top-level <g> a path sits in (None for paths outside any group);
    the colour is its #rrggbb fill (black when none/unparsable)."""
    root = ET.parse(path).getroot()
    subs, tags = [], []

    def walk(el, m, layer=None):
        tag = el.tag.split('}')[-1]
        m = mat_mul(m, parse_transform(el.get('transform')))
        if tag == 'path' and el.get('d'):
            style = (el.get('style') or '') + ';fill:' + (el.get('fill') or '')
            fill = re.findall(r'fill:\s*([^;]*)', style)
            fill = [f.strip() for f in fill if f.strip()]
            if not (fill and fill[0] == 'none'):
                col = fill[0].lower() if fill else '#000000'
                if re.fullmatch(r'#[0-9a-f]{3}', col):
                    col = '#' + ''.join(c * 2 for c in col[1:])
                if not re.fullmatch(r'#[0-9a-f]{6}', col):
                    col = '#000000'
                for sp in parse_path(el.get('d')):
                    subs.append(transform_sub(sp, m)); tags.append((layer, col))
        for ch in el:
            t = ch.tag.split('}')[-1]
            if t not in ('defs', 'metadata', 'namedview'):
                walk(ch, m, (ch.get('id') if el is root and t == 'g' else None) or layer)

    walk(root, (1, 0, 0, 1, 0, 0))
    return subs, tags


# ------------------------------------------------------------------ rasterising (even-odd via XOR)
def flatten(sub, k):
    """polyline of a subpath, coordinates scaled by k"""
    st, segs, _ = sub
    pts = [st]
    cur = st
    for s in segs:
        if s[0] == 'L':
            pts.append(s[1]); cur = s[1]
        elif s[0] == 'C':
            c1, c2, p = s[1], s[2], s[3]
            n = max(4, int(k * (abs(c1[0]-cur[0]) + abs(c1[1]-cur[1]) + abs(c2[0]-c1[0]) + abs(c2[1]-c1[1]) +
                              abs(p[0]-c2[0]) + abs(p[1]-c2[1])) / 2))
            for j in range(1, n + 1):
                t = j / n; mt = 1 - t
                pts.append((mt**3*cur[0] + 3*mt*mt*t*c1[0] + 3*mt*t*t*c2[0] + t**3*p[0],
                            mt**3*cur[1] + 3*mt*mt*t*c1[1] + 3*mt*t*t*c2[1] + t**3*p[1]))
            cur = p
        else:
            c, p = s[1], s[2]
            n = max(4, int(k * (abs(c[0]-cur[0]) + abs(c[1]-cur[1]) + abs(p[0]-c[0]) + abs(p[1]-c[1]))))
            for j in range(1, n + 1):
                t = j / n; mt = 1 - t
                pts.append((mt*mt*cur[0] + 2*mt*t*c[0] + t*t*p[0], mt*mt*cur[1] + 2*mt*t*c[1] + t*t*p[1]))
            cur = p
    return np.array(pts) * k


def rasterise(subs, w, h, k):
    """even-odd fill of all subpaths at k px per unit -> bool mask (h*k, w*k)"""
    H, W = int(math.ceil(h * k)), int(math.ceil(w * k))
    mask = np.zeros((H, W), np.uint8)
    SH = 4
    for sub in subs:
        pl = flatten(sub, k)
        x0, y0 = np.floor(pl.min(0)).astype(int) - 1
        x1, y1 = np.ceil(pl.max(0)).astype(int) + 2
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W), min(y1, H)
        if x1 <= x0 or y1 <= y0:
            continue
        roi = np.zeros((y1 - y0, x1 - x0), np.uint8)
        q = np.round((pl - [x0, y0]) * (1 << SH)).astype(np.int32)
        cv2.fillPoly(roi, [q], 1, lineType=cv2.LINE_8, shift=SH)
        mask[y0:y1, x0:x1] ^= roi
    return mask.astype(bool)


def disk(r):
    r = max(int(round(r)), 1)
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))


def silhouette(ink, R):
    """filled outer silhouette of the line-art, dilated by R px: closes gaps up to 2R (e.g. a dotted rim),
    fills the inside, and ignores separate stray marks (keeps the largest connected piece)"""
    dil = cv2.dilate(ink.astype(np.uint8), disk(R))
    nlab, lab, stats, _ = cv2.connectedComponentsWithStats(dil, connectivity=8)
    main = lab == (1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA])))
    nl2, lab2 = cv2.connectedComponents((~main).astype(np.uint8), connectivity=4)
    return ~(lab2 == lab2[0, 0])


# ------------------------------------------------------------------ main
UNIT_MM = {'mm': 1.0, 'cm': 10.0, 'in': 25.4, 'pt': 25.4 / 72, 'pc': 25.4 / 6}
DEFAULT_SCALE = 0.169          # mm per SVG unit when the file carries no physical size
DEFAULT_OUTDIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'output')


def native_scale(root, vbw):
    """mm per user unit if the SVG declares a physical width (mm/cm/in/pt), else None"""
    m = re.match(r'\s*(' + NUM + r')\s*([a-z%]*)\s*$', root.get('width') or '')
    if m and m.group(2) in UNIT_MM and vbw:
        return float(m.group(1)) * UNIT_MM[m.group(2)] / vbw
    return None


def make_panel(src, out, a):
    root = ET.parse(src).getroot()
    vb = [float(x) for x in re.findall(NUM, root.get('viewBox') or '')]
    if len(vb) != 4:
        vb = [0, 0, float(re.findall(NUM, root.get('width'))[0]), float(re.findall(NUM, root.get('height'))[0])]
    VW, VH = vb[2], vb[3]
    subs, tags = read_art(src)
    if not subs:
        raise SystemExit(f'{src}: no filled paths found')
    print(f'{src}: {len(subs)} engraving outlines')

    K = 2.0                                           # raster px per user unit
    P = 300                                           # raster padding (px) so offsets never touch the edge
    ink = rasterise(subs, VW, VH, K)
    ys, xs = np.where(ink)
    art_w_units = (xs.max() - xs.min()) / K
    if a.width:
        scale = a.width / art_w_units
    elif a.scale:
        scale = a.scale
    else:
        scale = native_scale(root, VW) or DEFAULT_SCALE
    s2 = scale / K                                           # mm per raster px
    N = int(round(a.tab_w / s2)); N += N % 2                  # tab width in px (even)
    if a.tab:
        s2 = a.tab_w / N                                     # make the tab exactly tab_w wide
        scale = s2 * K
    print(f'  scale {scale:.4f} mm/unit -> artwork {art_w_units * scale:.1f} mm wide')

    ink = cv2.copyMakeBorder(ink.astype(np.uint8), P, P, P, P, cv2.BORDER_CONSTANT, value=0).astype(bool)
    off_px = a.offset / s2
    R = int(round(max(a.close / s2, off_px + 6)))             # closing radius (default 2 mm; bridges dotted rims, gaps up to 2x)
    sil = silhouette(ink, R)
    if a.hull:                                        # --hull: rounded convex envelope of ALL the art (scattered stars, moon ... stay inside)
        pts = cv2.findNonZero(ink.astype(np.uint8))
        hm = np.zeros(ink.shape, np.uint8)
        cv2.fillConvexPoly(hm, cv2.convexHull(pts), 1)
        sil = cv2.dilate(hm, disk(R)).astype(bool)

    if a.fill_base:                                   # --fill-base H: square off the pedestal - fill the lowest H mm as a rectangle between the outermost art
        ys_, xs_ = np.where(ink)
        yb = int(ys_.max()); yt = max(int(yb - a.fill_base / s2), 0)
        cols = np.where(ink[yt:yb + 1].any(axis=0))[0]
        sil = sil.copy()
        sil[max(yt - R, 0):yb + R + 1, cols.min() - R:cols.max() + R + 1] = True
        print(f'  base filled: lowest {a.fill_base:g} mm squared off, {(cols.max() - cols.min() + 1) * s2:.1f} mm wide')

    # drop stray marks that fall outside the artwork silhouette
    kept, ktags = [], []
    for sp, tg in zip(subs, tags):
        ix, iy = int(round(sp[0][0] * K)) + P, int(round(sp[0][1] * K)) + P
        if a.square is not None or (0 <= iy < sil.shape[0] and 0 <= ix < sil.shape[1] and sil[iy, ix]):
            kept.append(sp); ktags.append(tg)
    if len(kept) != len(subs):
        print(f'  dropped {len(subs) - len(kept)} stray outlines outside the artwork')
    subs, tags = kept, ktags

    # cut shape = silhouette (already R px outside the art) pulled back to the requested offset
    cut = cv2.erode(sil.astype(np.uint8), disk(R - off_px))
    if a.hull and a.hull_round > 0:                   # round the corners of the hull
        cut = cv2.morphologyEx(cut, cv2.MORPH_OPEN, disk(a.hull_round / s2))
    if a.smooth_cut > 0 and a.square is None:         # --smooth-cut R: no spikes or slivers narrower than 2R in the cut (they glow unevenly and are fragile)
        cut = cv2.morphologyEx(cut, cv2.MORPH_OPEN, disk(a.smooth_cut / s2))
        cut = cv2.morphologyEx(cut, cv2.MORPH_CLOSE, disk(a.smooth_cut / s2))
    cut = cut.astype(np.float32)
    if a.square is not None:                          # --square: a square frame centred on the artwork replaces the silhouette
        ys, xs = np.where(ink)
        bw, bh = (xs.max() + 1 - xs.min()) * s2, (ys.max() + 1 - ys.min()) * s2
        side = a.square if a.square > 0 else max(bw, bh) + 2 * a.square_pad
        if side < max(bw, bh) + 2 * a.offset:
            raise SystemExit(f'{src}: --square {side:.0f} mm is smaller than the artwork ({bw:.0f} x {bh:.0f} mm)')
        sp_ = side / s2
        cx, cy = (xs.min() + xs.max() + 1) / 2, (ys.min() + ys.max() + 1) / 2
        x0s, y0s = int(round(cx - sp_ / 2)), int(round(cy - sp_ / 2))
        x1s, y1s = x0s + int(round(sp_)), y0s + int(round(sp_))
        if min(x0s, y0s) < 0 or x1s > cut.shape[1] or y1s > cut.shape[0]:
            raise SystemExit(f'{src}: square frame too large for the working canvas - use a smaller --square')
        cut = np.zeros_like(cut)
        r = max(int(round(a.square_radius / s2)), 1)
        if a.square_radius > 0:
            sq = np.zeros((y1s - y0s + 2 * r, x1s - x0s + 2 * r), np.uint8)
            sq[r:-r, r:-r] = 1
            sq = cv2.morphologyEx(sq, cv2.MORPH_OPEN, disk(r))[r:-r, r:-r]       # rounds the four corners
            cut[y0s:y1s, x0s:x1s] = sq
        else:
            cut[y0s:y1s, x0s:x1s] = 1
        print(f'  square frame {side:.1f} x {side:.1f} mm (artwork {bw:.1f} x {bh:.1f} mm), corner radius {a.square_radius:g} mm')
    field = cut
    tab_note = 'no tab'
    if a.tab:
        rows = cut > 0.5
        ys, xs = np.where(rows)
        y_bot = ys.max()
        if a.tab_at == 'lowest':
            x_c = xs[ys >= y_bot - 1].mean()                  # lowest point (centre line of a round artwork)
        elif a.tab_at == 'center':
            x_c = (xs.min() + xs.max()) / 2
        else:
            x_c = xs.min() + float(a.tab_at) / s2
        x0 = int(round(x_c - N / 2)); x1 = x0 + N
        Hc, Wc = cut.shape
        if x0 < 0 or x1 > Wc or not rows[:, x0:x1].any(axis=0).all():
            raise SystemExit(f'{src}: the tab at x={x_c * s2:.1f} mm would hang off the artwork - use --tab-at')
        col_bot = Hc - 1 - np.argmax(rows[::-1, x0:x1], axis=0)   # lowest cut row in every tab column
        min_bot = int(col_bot.min())
        H_full = a.tab_h / s2
        y_tab_bot = y_bot + 1 + H_full                        # exact (fractional) bottom edge
        field = np.zeros((Hc + int(math.ceil(H_full)) + 40, Wc), np.float32)
        field[:Hc] = cut
        for y in range(max(min_bot - 60, 0), field.shape[0]):
            cov = min(max(y_tab_bot - y, 0.0), 1.0)           # fractional coverage on the last row
            if cov > 0:
                field[y, x0:x1] = np.maximum(field[y, x0:x1], cov)
        if a.fillet > 0:                                      # round the concave corners where tab meets panel
            r = a.fillet / s2
            roi = (slice(max(int(min_bot - 2 * r - 20), 0), int(y_bot + 12)),
                   slice(max(x0 - int(2 * r) - 8, 0), min(x1 + int(2 * r) + 8, Wc)))
            sub = field[roi]
            pad = int(r) + 4
            padded = cv2.copyMakeBorder((sub > 0.5).astype(np.uint8), pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=0)
            closed = cv2.morphologyEx(padded, cv2.MORPH_CLOSE, disk(r))[pad:-pad, pad:-pad]
            field[roi] = np.maximum(sub, closed.astype(np.float32))
        tab_note = f'tab {a.tab_w:g} x {a.tab_h:g} mm, centred {(x_c - xs.min()) * s2:.1f} mm from the cut outline left edge'
    field = cv2.GaussianBlur(field, (0, 0), 1.2)

    ys, xs = np.where(field > 0.5)
    xmin, ymin, xmax, ymax = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    tox, toy = a.margin - xmin * s2, a.margin - ymin * s2          # padded-raster px -> page mm (cut trace)
    ox, oy = a.margin + (P - xmin) * s2, a.margin + (P - ymin) * s2   # artwork units*scale -> page mm (engraving)
    Wmm = (xmax - xmin) * s2 + 2 * a.margin
    Hmm = (ymax - ymin) * s2 + 2 * a.margin

    parts, _ = trace_field(field, smooth_px=4.0, min_area=2000, corner_deg=50, precision=0.4,
                           edge_blur=0.3, sc=s2, ox=tox, oy=toy)
    if len(parts) != 1:
        raise SystemExit(f'{src}: expected one cut outline, got {len(parts)}')
    print(f'  cut outline {Wmm - 2 * a.margin:.1f} x {Hmm - 2 * a.margin:.1f} mm, {tab_note}')
    print_fits(Wmm, Hmm)

    eng, named = engrave_layers(subs, tags, (scale, 0, 0, scale, ox, oy), a)
    cut = layer('CUT', f'<path fill="none" stroke="{a.cut_color}" stroke-width="{HAIR}" stroke-opacity="1" d="{parts[0]}"/>', named)
    write_svg(out, Wmm, Hmm, f'{os.path.splitext(os.path.basename(src))[0]} - cut + engrave', eng + cut, a.mirror)


# ------------------------------------------------------------------ shared output helpers
# build volumes (mm, X x Y): CEED wiki Mini 24 = 610x305, Helix = 610x457, Zing = 730x562; Fusion Pro 24 (the Makerspace FP24) = Epilog spec 610x610
BEDS = {'Mini 24 (50 W)': (610, 305), 'Helix (60 W)': (610, 457), 'Zing (40 W)': (730, 562), 'Fusion Pro 24 (80 W CO2)': (610, 610)}


def print_fits(Wmm, Hmm):
    fits = [n for n, (bx, by) in BEDS.items() if Wmm <= bx and Hmm <= by]
    print(f'  page {Wmm:.1f} x {Hmm:.1f} mm fits: ' + (', '.join(fits) if fits else 'NONE of the Makerspace lasers - reduce --width'))


def layer(i, body, ink_layer, hidden=False, label=None):
    at = f' inkscape:groupmode="layer" inkscape:label="{label or i}"' if ink_layer else ''
    return f'  <g id="{i}"{at}{" style=\"display:none\"" if hidden else ""}>\n    {body}\n  </g>\n'


def engrave_layers(subs, tags, mtx, a):
    """engraving subpaths -> (layer groups svg text in mm, named). Keeps the artwork's top-level groups as layers;
    --keep-colors keeps each fill colour (checked against the cut colour), otherwise every fill becomes --color."""
    layers = {}                                       # layer id -> {fill colour -> path strings}, in order of first appearance
    for sp, (lay, col) in zip(subs, tags):
        d = layers.setdefault(lay or 'ENGRAVE', {}).setdefault(col if a.keep_colors else a.color, [])
        st, segs, _c = transform_sub(sp, mtx)
        s = [f'M{fmt(st[0])} {fmt(st[1])}']
        for seg in segs:
            if seg[0] == 'L':
                s.append(f'L{fmt(seg[1][0])} {fmt(seg[1][1])}')
            else:
                s.append(seg[0] + ' '.join(f'{fmt(q[0])} {fmt(q[1])}' for q in seg[1:]))
        s.append('Z')
        d.append(''.join(s))
    if a.keep_colors:                                 # colour-mapped job: no pure black, no shared colours, cut colour != engraving colours
        used = [c for lay_cols in layers.values() for c in lay_cols]
        lasercolors.check(sorted(set(used)) if a.share_colors else used, a.cut_color)   # --share-colors: layers may reuse a colour on purpose
    named = list(layers) != ['ENGRAVE']              # source had named groups (e.g. FACE, NAME): keep them as layers
    eng = ''.join(layer(i, '\n    '.join(f'<path fill="{col}" fill-rule="evenodd" stroke="none" d="{" ".join(dd)}"/>'
                                         for col, dd in cols.items()), named)
                  for i, cols in layers.items())
    for i, cols in layers.items():
        print(f'  layer {i}: ' + ', '.join(f'{col} x{len(dd)}' for col, dd in cols.items()))
    return eng, named


def write_svg(out, Wmm, Hmm, title, body, mirror):
    """--mirror: flip the whole job left-right so it can be engraved on the BACK of the acrylic
    (Epilog manual: remove the back film, keep the front film, mirror the artwork)"""
    mir_open = f'  <g id="MIRRORED" transform="translate({Wmm:.3f},0) scale(-1,1)">\n' if mirror else ''
    mir_close = '  </g>\n' if mirror else ''
    svg = (f'<?xml version="1.0" encoding="UTF-8"?>\n'
           f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="{Wmm:.3f}mm" height="{Hmm:.3f}mm" '
           f'viewBox="0 0 {Wmm:.3f} {Hmm:.3f}">\n'
           f'  <title>{title}{" (mirrored)" if mirror else ""}</title>\n'
           f'  <!-- ENGRAVE: filled shapes -> raster.  CUT: hairline 0.001 in, 100% opacity -> vector cut (added last). Units: mm. -->\n'
           f'{mir_open}{body}{mir_close}'
           f'</svg>\n')
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    with open(out, 'w', encoding='utf-8') as fh:
        fh.write(svg)
    print(f'  wrote {out} ({len(svg) // 1024} KB)')


# ------------------------------------------------------------------ --sheet: engrave a whole stock sheet, tab cut kept for later
SHEET_OVERCUT = 3.0     # mm the tab cut runs past the sheet's bottom/right edge (the waste corners must come free)


def tab_notch_paths(W, H, tab_w, tab_h, x_c, fillet):
    """two open cuts that turn the bottom strip (height tab_h) of a W x H sheet into a tab of width tab_w centred at x_c:
    each runs from the sheet's side edge along the shoulder, rounds the concave corner (fillet) and goes down past the bottom edge.
    Quarter circles as cubics (k = 0.5523) so every SVG reader parses them."""
    y = H - tab_h
    r = min(fillet, tab_h / 2, max(x_c - tab_w / 2, 0.1) / 2)
    k = 0.5523 * r
    xl, xr = x_c - tab_w / 2, x_c + tab_w / 2
    left = (f'M0 {y:.3f}L{xl - r:.3f} {y:.3f}C{xl - r + k:.3f} {y:.3f} {xl:.3f} {y + r - k:.3f} {xl:.3f} {y + r:.3f}'
            f'L{xl:.3f} {H + SHEET_OVERCUT:.3f}')
    right = (f'M{W + SHEET_OVERCUT:.3f} {y:.3f}L{xr + r:.3f} {y:.3f}C{xr + r - k:.3f} {y:.3f} {xr:.3f} {y + r - k:.3f} {xr:.3f} {y + r:.3f}'
             f'L{xr:.3f} {H + SHEET_OVERCUT:.3f}')
    return [left, right]


def make_sheet(src, out, a):
    """--sheet W[xH]: the page IS the stock sheet. The artwork is fitted inside it (margins all round, the bottom --tab-h strip kept
    blank for the stand tab) and nothing is cut in this job. The tab cut goes to <name>_tabcut.svg/.pdf (same page origin) so it can
    be run later with the sheet in the same place; it is also in the panel SVG as a hidden CUT layer for reference and the colour map."""
    m = re.fullmatch(r'\s*(' + NUM + r')\s*(?:[xX*]\s*(' + NUM + r'))?\s*', a.sheet)
    if not m:
        raise SystemExit('--sheet takes W or WxH in mm, e.g. 200 or 200x200')
    W = float(m.group(1)); H = float(m.group(2) or m.group(1))
    root = ET.parse(src).getroot()
    vb = [float(x) for x in re.findall(NUM, root.get('viewBox') or '')]
    if len(vb) != 4:
        vb = [0, 0, float(re.findall(NUM, root.get('width'))[0]), float(re.findall(NUM, root.get('height'))[0])]
    subs, tags = read_art(src)
    if not subs:
        raise SystemExit(f'{src}: no filled paths found')
    print(f'{src}: {len(subs)} engraving outlines')
    K = 2.0
    ink = rasterise(subs, vb[2], vb[3], K)
    ys, xs = np.where(ink)
    bx0, by0, bw, bh = xs.min() / K, ys.min() / K, (xs.max() + 1 - xs.min()) / K, (ys.max() + 1 - ys.min()) / K
    bottom = H - (a.tab_h + a.tab_gap if a.tab else a.margin)     # lowest y the artwork may reach
    zw, zh = W - 2 * a.margin, bottom - a.margin
    if zw <= 0 or zh <= 0:
        raise SystemExit(f'--sheet {W:g}x{H:g}: no room left for the artwork after the margins and the tab strip')
    scale = a.width / bw if a.width else (a.scale or min(zw / bw, zh / bh))
    aw, ah = bw * scale, bh * scale
    if aw > zw + 1e-6 or ah > zh + 1e-6:
        raise SystemExit(f'{src}: artwork {aw:.1f} x {ah:.1f} mm does not fit the {zw:.1f} x {zh:.1f} mm area of the sheet - lower --width')
    ox = a.margin + (zw - aw) / 2 - bx0 * scale                     # centred in the free area
    oy = a.margin + (zh - ah) / 2 - by0 * scale
    print(f'  sheet {W:g} x {H:g} mm, artwork {aw:.1f} x {ah:.1f} mm ({scale:.4f} mm/unit), '
          f'x {ox + bx0 * scale:.1f}..{ox + bx0 * scale + aw:.1f}, y {oy + by0 * scale:.1f}..{oy + by0 * scale + ah:.1f} mm')
    print_fits(W, H)
    eng, named = engrave_layers(subs, tags, (scale, 0, 0, scale, ox, oy), a)
    nm = os.path.splitext(os.path.basename(src))[0]
    body = eng
    if a.tab:
        if a.tab_at in ('center', 'lowest'):
            x_c = W / 2
        else:
            x_c = float(a.tab_at)
        if a.mirror:
            x_c = W - x_c                                           # the tab file is not wrapped in the mirror group
        if x_c - a.tab_w / 2 < 1 or x_c + a.tab_w / 2 > W - 1:
            raise SystemExit(f'--tab-w {a.tab_w:g} at {x_c:.1f} mm does not fit the {W:g} mm sheet')
        cuts = tab_notch_paths(W, H, a.tab_w, a.tab_h, x_c, a.fillet)
        cut_body = '\n    '.join(f'<path fill="none" stroke="{a.cut_color}" stroke-width="{HAIR}" stroke-opacity="1" d="{d}"/>' for d in cuts)
        if a.mirror:                                                # undo the mirror group for the hidden reference copy
            cut_body = f'<g transform="translate({W:.3f},0) scale(-1,1)">{cut_body}</g>'
        body += layer('CUT', cut_body, True, hidden=True, label='CUT (tab, run later: *_tabcut.pdf)')
        print(f'  tab {a.tab_w:g} x {a.tab_h:g} mm centred {x_c:.1f} mm from the left edge: NOT cut in this job (hidden CUT layer)')
    write_svg(out, W, H, f'{nm} - engrave on a {W:g} x {H:g} mm sheet', body, a.mirror)
    if a.tab:
        tout = re.sub(r'_panel(_mirror)?\.svg$', r'_tabcut.svg', out)
        if tout == out:
            tout = os.path.splitext(out)[0] + '_tabcut.svg'
        tw, th = W + SHEET_OVERCUT, H + SHEET_OVERCUT
        cut_body = '\n    '.join(f'<path fill="none" stroke="{a.cut_color}" stroke-width="{HAIR}" stroke-opacity="1" d="{d}"/>' for d in cuts)
        svg = (f'<?xml version="1.0" encoding="UTF-8"?>\n'
               f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="{tw:.3f}mm" height="{th:.3f}mm" '
               f'viewBox="0 0 {tw:.3f} {th:.3f}">\n'
               f'  <title>{nm} - tab cut only ({a.tab_w:g} x {a.tab_h:g} mm tab) for the {W:g} x {H:g} mm sheet</title>\n'
               f'  <!-- Same top-left origin as the engraving job: leave the sheet where it was (or put it back against the rulers). '
               f'The page is {SHEET_OVERCUT:g} mm larger than the sheet so the cuts run past its bottom/right edge. -->\n'
               + layer('CUT', cut_body, True) + '</svg>\n')
        with open(tout, 'w', encoding='utf-8') as fh:
            fh.write(svg)
        print(f'  wrote {tout} (tab cut, page {tw:g} x {th:g} mm)')
        if a.pdf:
            export_pdf(tout, os.path.splitext(tout)[0] + '.pdf')


def export_pdf(svg, pdf):
    """Epilog workflow (uOttawa wiki): save as PDF at actual size. Page = SVG size in mm, strokes kept at 0.001 in."""
    ink = shutil.which('inkscape')
    if not ink and os.path.exists('C:/Program Files/Inkscape/bin/inkscape.exe'):
        ink = 'C:/Program Files/Inkscape/bin/inkscape.exe'
    if not ink:
        print('  (PDF skipped: Inkscape not found - open the SVG in Inkscape and Save As PDF)')
        return False
    subprocess.run([ink, svg, '--export-type=pdf', f'--export-filename={pdf}', '--export-area-page'],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = os.path.exists(pdf)
    print(f'  wrote {pdf}' if ok else '  PDF export failed')
    return ok


def gather(inputs):
    files = []
    for i in inputs:
        if os.path.isdir(i):
            files += sorted(os.path.join(i, f) for f in os.listdir(i)
                            if f.lower().endswith('.svg') and not f.lower().endswith(('_panel.svg', '_panel_mirror.svg')))
        elif os.path.isfile(i):
            files.append(i)
        else:
            print(f'skip (not found): {i}', file=sys.stderr)
    return files


def main():
    ap = argparse.ArgumentParser(description='Add a laser CUT outline and (optionally) a mounting TAB to engraving SVGs.')
    ap.add_argument('inputs', nargs='+', help='SVG files and/or folders')
    ap.add_argument('-o', '--output', help='output file (single input only; default <input>_panel.svg)')
    ap.add_argument('--outdir', default=DEFAULT_OUTDIR, help='output folder [<repo>/output]')
    ap.add_argument('--no-tab', dest='tab', action='store_false', help='cut outline only, no tab')
    ap.add_argument('--tab-w', type=float, default=72.0, help="tab width, mm - match your stand's slot length [72]")
    ap.add_argument('--tab-h', type=float, default=24.0, help="tab depth below the artwork's lowest point, mm - match your stand's slot depth [24]")
    ap.add_argument('--tab-at', default='lowest', help="tab position: 'lowest' point, 'center', or mm from the artwork's left edge [lowest]")
    ap.add_argument('--square', type=float, nargs='?', const=0.0, default=None, metavar='MM',
                    help='square cut frame centred on the artwork instead of the silhouette; optional side in mm (default: fit the artwork + --square-pad)')
    ap.add_argument('--square-pad', type=float, default=8.0, help='--square: clear space between the artwork and the frame on its longer side, mm [8]')
    ap.add_argument('--square-radius', type=float, default=3.0, help='--square: corner radius, mm (0 = sharp) [3]')
    ap.add_argument('--sheet', metavar='W[xH]', help='engrave a whole stock sheet (mm, e.g. 200 or 200x200): the page is the sheet, the artwork is fitted '
                                                    'inside the margins above a blank --tab-h strip, NOTHING is cut; the tab cut goes to <name>_tabcut.svg/.pdf '
                                                    'to run later (--no-tab: no strip, no tab file). --width/--scale override the fit')
    ap.add_argument('--tab-gap', type=float, default=4.0, help='--sheet: clear space between the artwork and the tab strip, mm [4]')
    ap.add_argument('--keep-colors', action='store_true', help="keep each path's own fill colour (for Epilog colour mapping) instead of forcing --color")
    ap.add_argument('--smooth-cut', type=float, default=0.0, metavar='MM',
                    help='smooth the cut outline: spikes / slivers / notches narrower than 2x MM are removed (open + close) [0 = off]')
    ap.add_argument('--fill-base', type=float, default=0.0, metavar='MM',
                    help='square off a pedestal that has no bottom line: fill the lowest MM of the artwork as a rectangle between its outermost lines, '
                         'so the cut runs straight down both sides and the lettering inside is never cut round [0 = off]')
    ap.add_argument('--hull', action='store_true', help='cut a rounded convex envelope around ALL the artwork instead of following its contour '
                                                        '(for scattered art: stars, moon, separate figures)')
    ap.add_argument('--hull-round', type=float, default=12.0, help='--hull: corner radius of the envelope, mm [12]')
    ap.add_argument('--share-colors', action='store_true', help='with --keep-colors: allow two layers to use the same colour (= the same laser setting, '
                                                                'e.g. a depth map whose NAME reuses a face setting)')
    ap.add_argument('--close', type=float, default=2.0, help='gap-closing radius, mm: separate pieces closer than 2x this join one cut outline [2]')
    ap.add_argument('--fillet', type=float, default=2.0, help='radius of the concave corners where tab meets panel, mm [2]')
    ap.add_argument('--offset', type=float, default=1.0, help='cut line distance outside the artwork, mm [1]')
    ap.add_argument('--margin', type=float, default=5.0, help='blank margin around the cut line on the page, mm [5]')
    ap.add_argument('--width', type=float, help='overall artwork width in mm (overrides --scale)')
    ap.add_argument('--scale', type=float, help='mm per SVG unit (default: SVG physical size, else 0.169)')
    ap.add_argument('--mirror', action='store_true', help='mirror left-right for engraving on the back of the acrylic (writes *_panel_mirror.*)')
    ap.add_argument('--no-pdf', dest='pdf', action='store_false', help='do not also write the actual-size PDF the laser PC needs')
    ap.add_argument('--color', default='#000000', help='engrave fill colour (keep black for the laser)')
    ap.add_argument('--cut-color', help='cut hairline colour. Default: solid black (the CEED wiki rule) for a plain one-colour job, but with --keep-colors '
                                        '(Epilog colour mapping, where pure black cannot be mapped) red #ff0000, which must differ from every engraving colour')
    a = ap.parse_args()
    a.cut_color = (a.cut_color or (lasercolors.CUT_COLOR if a.keep_colors else '#000000')).lower()
    if a.tab_at not in ('lowest', 'center'):
        try:
            float(a.tab_at)
        except ValueError:
            ap.error("--tab-at must be 'lowest', 'center' or a number of mm")
    files = gather(a.inputs)
    if not files:
        sys.exit('no input SVGs found')
    if a.output and len(files) > 1:
        ap.error('-o works with a single input; use --outdir for batches')
    for f in files:
        base = os.path.splitext(os.path.basename(f))[0] + ('_panel_mirror.svg' if a.mirror else '_panel.svg')
        out = a.output or os.path.join(a.outdir, base)
        (make_sheet if a.sheet else make_panel)(f, out, a)
        if a.pdf:
            export_pdf(out, os.path.splitext(out)[0] + '.pdf')


if __name__ == '__main__':
    main()

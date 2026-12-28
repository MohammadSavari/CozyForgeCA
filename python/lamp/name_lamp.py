"""name_lamp.py - personalised "cloud + moon + stars + NAME" edge-lit panel, generated from scratch (no photo, no artwork SVG).

Writes a laser-ready, colour-mapped panel in the same format as add_cut_and_tab.py --keep-colors:
    NAMES   layer  blue   (#0000ff, full power: the lettering is the brightest thing on the lamp)
    ENGRAVE layer  green  (#00ff00, one step weaker: crescent moon, stars, dots)
    CUT   layer  red    (#ff0000, 0.001 in hairline, last): cloud outline with the mounting tab at the bottom
Page = panel size in mm (actual-size PDF through Inkscape), cut line 5 mm inside the page edge. Run colormap_pdf.py on the result for the
speed/power table. --mirror = engrave from the back of the acrylic.

The name is converted to outlines with fontTools, so any .ttf/.otf works (--font path, or one of the short names from --list-fonts).
Licence note: the Windows fonts are fine for a prototype, but for lamps you SELL use a font whose licence allows outlined/embedded use
(e.g. an OFL font from Google Fonts: Pacifico, Dancing Script, Lobster ...) and pass its file with --font.

    python tools/name_lamp.py --name Thomas
    python tools/name_lamp.py --name "Emma Rose" --font segoe-script-bold --seed 7 --width 140
    python tools/name_lamp.py --name Leo --font C:/fonts/Pacifico-Regular.ttf --no-moon --stars 30
"""
import argparse, json, math, os, random, re, sys

import cv2
import numpy as np
from contourpy import contour_generator
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lasercolors
from add_cut_and_tab import export_pdf, layer, write_svg, print_fits, HAIR   # same writers as the panel tool

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WINFONTS = 'C:/Windows/Fonts/'
FONTS = {                       # short name -> file in C:\Windows\Fonts
    'segoe-script': 'segoesc.ttf', 'segoe-script-bold': 'segoescb.ttf', 'segoe-print-bold': 'segoeprb.ttf',
    'freestyle': 'FREESCPT.TTF', 'french-script': 'FRSCRIPT.TTF', 'brush': 'BRUSHSCI.TTF', 'script-bold': 'SCRIPTBL.TTF',
    'lucida-handwriting': 'LHANDW.TTF', 'ink-free': 'Inkfree.ttf', 'mistral': 'MISTRAL.TTF', 'vivaldi': 'VIVALDII.TTF',
    'corsiva': 'MTCORSVA.TTF', 'edwardian': 'ITCEDSCR.TTF', 'gabriola': 'Gabriola.ttf', 'comic-bold': 'comicbd.ttf',
    'bradley': 'BRADHITC.TTF', 'kunstler': 'KUNSTLER.TTF', 'palatino-italic': 'palai.ttf', 'palatino': 'pala.ttf',
}

# ---- cloud, designed on a 150 x 90 mm body (scaled by --width); circles (cx, cy, r) + a rounded base (x0, y0, x1, y1, radius)
CLOUD_W, CLOUD_H = 150.0, 90.0
BUMPS = [(26, 66, 24), (58, 40, 28), (96, 34, 30), (124, 64, 26)]     # round lobes: both bottom corners + the bumps on top
BASE = (26, 58, 124, 90, 0)                                           # flat bottom between the two corner lobes
PPM = 20                        # raster px per mm for the outline (contour is sub-pixel smoothed, error << 0.05 mm)


# ------------------------------------------------------------------ text -> outline
def find_font(f):
    if os.path.isfile(f):
        return f
    p = WINFONTS + FONTS.get(f.lower(), f)
    if os.path.isfile(p):
        return p
    raise SystemExit(f'font {f!r} not found - give a .ttf/.otf path or one of: {", ".join(FONTS)}')


def text_outline(font_path, text, max_w, max_h):
    """-> (callable(x_centre, y_centre) -> svg path d, (w, h) mm, scale). The text is fitted into max_w x max_h mm."""
    font = TTFont(font_path, fontNumber=0)
    gs, cmap, upem = font.getGlyphSet(), font.getBestCmap(), font['head'].unitsPerEm
    rec, x = [], 0
    for ch in text:
        g = cmap.get(ord(ch))
        if g is None:
            print(f'  (font has no glyph for {ch!r}, skipped)')
            continue
        p = RecordingPen()
        gs[g].draw(p)
        rec.append((p, x))
        x += gs[g].width
    if not rec:
        raise SystemExit('nothing to draw: the font has none of the characters of --name')
    bp = BoundsPen(gs)                                                     # bounds in font units (y up)
    for p, dx in rec:
        p.replay(TransformPen(bp, (1, 0, 0, 1, dx, 0)))
    x0, y0, x1, y1 = bp.bounds
    s = min(max_w / (x1 - x0), max_h / (y1 - y0))                          # mm per font unit
    w, h = (x1 - x0) * s, (y1 - y0) * s

    def at(cx, cy, angle=0.0):
        """outline centred on (cx, cy); angle in degrees, clockwise on screen (negative = rising to the right)"""
        pen = SVGPathPen(gs, ntos=lambda v: f'{v:.3f}'.rstrip('0').rstrip('.'))
        ox, oy = cx - w / 2 - x0 * s, cy + h / 2 + y0 * s                  # y flipped: SVG y goes down
        t = math.radians(angle)
        rot = (math.cos(t), math.sin(t), -math.sin(t), math.cos(t),
               cx - cx * math.cos(t) + cy * math.sin(t), cy - cx * math.sin(t) - cy * math.cos(t))
        out = TransformPen(pen, rot) if angle else pen
        for p, dx in rec:
            p.replay(TransformPen(out, (s, 0, 0, -s, ox + dx * s, oy)))
        return pen.getCommands()
    print(f'  name: {w:.1f} x {h:.1f} mm ({upem} units/em, {s * upem:.1f} mm em)')
    return at, (w, h), s


# ------------------------------------------------------------------ shapes
def star_path(cx, cy, R, rot=0.0, ratio=0.5, soft=0.2):
    """five-point star with softly rounded corners (quadratic corners), outer radius R"""
    v = [(cx + (R if i % 2 == 0 else R * ratio) * math.sin(rot + i * math.pi / 5),
          cy - (R if i % 2 == 0 else R * ratio) * math.cos(rot + i * math.pi / 5)) for i in range(10)]
    d = []
    for i, (px, py) in enumerate(v):
        a, b = v[i - 1], v[(i + 1) % 10]
        s0 = (px + soft * (a[0] - px), py + soft * (a[1] - py))
        s1 = (px + soft * (b[0] - px), py + soft * (b[1] - py))
        d.append(('M' if i == 0 else 'L') + f'{s0[0]:.3f} {s0[1]:.3f}Q{px:.3f} {py:.3f} {s1[0]:.3f} {s1[1]:.3f}')
    return ''.join(d) + 'Z'


def path_points(d):
    """the points of a path of absolute M L H V Q C Z, control points included"""
    pts, x, y = [], 0.0, 0.0
    for c, args in re.findall(r'([MLHVQCZ])([^MLHVQCZ]*)', d):
        v = [float(n) for n in re.findall(r'-?\d*\.?\d+', args)]
        if c in 'HV':
            for n in v:
                x, y = (n, y) if c == 'H' else (x, n)
                pts.append((x, y))
        elif v:
            pts += zip(v[::2], v[1::2])
            x, y = pts[-1]
    return np.array(pts)


def dot_path(cx, cy, r):
    return (f'M{cx - r:.3f} {cy:.3f}A{r:.3f} {r:.3f} 0 1 0 {cx + r:.3f} {cy:.3f}A{r:.3f} {r:.3f} 0 1 0 {cx - r:.3f} {cy:.3f}Z')


def crescent_path(cx, cy, r1, r2, off, ang):
    """circle (cx,cy,r1) minus circle r2 whose centre is shifted by `off` mm towards angle `ang` (rad, SVG y down); polyline, 1 deg steps"""
    c2 = (cx + off * math.cos(ang), cy + off * math.sin(ang))
    d = math.hypot(c2[0] - cx, c2[1] - cy)
    a = (r1 * r1 - r2 * r2 + d * d) / (2 * d)                              # distance from c1 to the chord along the centre line
    h = math.sqrt(max(r1 * r1 - a * a, 0))
    base = math.atan2(c2[1] - cy, c2[0] - cx)
    t1 = math.acos(a / r1)                                                 # half-angle of the part of circle 1 that lies inside circle 2
    pts = []
    n1 = 360
    for i in range(n1 + 1):                                                # outer arc: the long way round, away from circle 2
        t = base + t1 + (2 * math.pi - 2 * t1) * i / n1
        pts.append((cx + r1 * math.cos(t), cy + r1 * math.sin(t)))
    p_end, p_start = pts[-1], pts[0]
    b2 = math.atan2(p_end[1] - c2[1], p_end[0] - c2[0])                    # inner arc: circle 2 from the last point back to the first, inside circle 1
    e2 = math.atan2(p_start[1] - c2[1], p_start[0] - c2[0])
    da = (e2 - b2) % (2 * math.pi)
    if math.cos(b2 + da / 2 - (base + math.pi)) < 0:                       # take the arc that faces circle 1's centre
        da -= 2 * math.pi
    n2 = 240
    for i in range(1, n2):
        t = b2 + da * i / n2
        pts.append((c2[0] + r2 * math.cos(t), c2[1] + r2 * math.sin(t)))
    return 'M' + 'L'.join(f'{x:.3f} {y:.3f}' for x, y in pts) + 'Z'


# ------------------------------------------------------------------ cloud outline (raster union of circles, closed for the fillets, traced sub-pixel)
def cloud_mask(s, W, H, tab, tab_w, tab_h, fillet, off):
    """mask of the whole cut shape (cloud + tab) on a (W x H mm) page, art origin at `off` mm; returns uint8 mask"""
    m = np.zeros((int(round(H * PPM)), int(round(W * PPM))), np.uint8)
    P = lambda v: int(round((v * s + off) * PPM))
    for cx, cy, r in BUMPS:
        cv2.circle(m, (P(cx), P(cy)), int(round(r * s * PPM)), 255, -1, cv2.LINE_AA)
    x0, y0, x1, y1, rad = BASE
    rr = int(round(rad * s * PPM))
    X0, Y0, X1, Y1 = P(x0), P(y0), P(x1), P(y1)
    cv2.rectangle(m, (X0 + rr, Y0), (X1 - rr, Y1), 255, -1)
    cv2.rectangle(m, (X0, Y0), (X1, Y1 - rr), 255, -1)
    for cx, cy in ((X0 + rr, Y1 - rr), (X1 - rr, Y1 - rr)):
        cv2.circle(m, (cx, cy), rr, 255, -1, cv2.LINE_AA)
    if tab:
        xc = P(CLOUD_W / 2)
        cv2.rectangle(m, (xc - int(tab_w / 2 * PPM), Y1 - int(3 * PPM)), (xc + int(tab_w / 2 * PPM), Y1 + int(tab_h * PPM)), 255, -1)
    k = int(round(fillet * PPM))
    m = (m > 127).astype(np.uint8) * 255
    if k > 0:                                                              # closing = round every concave corner (cusps between bubbles, tab shoulders)
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * k + 1, 2 * k + 1)))
    return m


def trace(mask):
    z = cv2.GaussianBlur(mask.astype(np.float32) / 255, (0, 0), 1.5)
    lines = contour_generator(z=z).lines(0.5)
    ln = max(lines, key=len)
    pts = ((ln + 0.5) / PPM).astype(np.float32)
    ap = cv2.approxPolyDP(pts.reshape(-1, 1, 2), 0.01, True).reshape(-1, 2)   # 0.01 mm tolerance
    return 'M' + 'L'.join(f'{x:.3f} {y:.3f}' for x, y in ap) + 'Z', len(ap)


# ------------------------------------------------------------------ star scatter
def scatter(rng, mask, s, off, avoid, counts, edge_gap, body_bottom):
    """positions for stars/dots: inside the cloud (>= edge_gap mm from the cut), outside every `avoid` circle (x, y, r) of the page, no overlaps.
    counts = how many large, middle, small stars and dots -> [(kind 0..3, x, y, r)]"""
    dist = cv2.distanceTransform((mask > 127).astype(np.uint8), cv2.DIST_L2, 5) / PPM
    sizes = [(3.6 * s, 4.4 * s), (2.3 * s, 3.0 * s), (1.4 * s, 1.9 * s), (0.7 * s, 1.0 * s)]
    placed, items = [], []
    for kind, ((r0, r1), n) in enumerate(zip(sizes, counts)):
        for _ in range(n):
            for _try in range(600):
                r = rng.uniform(r0, r1)
                x, y = rng.uniform(0, mask.shape[1] / PPM), rng.uniform(0, body_bottom)
                if dist[min(int(y * PPM), mask.shape[0] - 1), min(int(x * PPM), mask.shape[1] - 1)] < edge_gap + r:
                    continue
                gap = 2.5 * s
                if any(math.hypot(x - ax, y - ay) < ar + r + gap for ax, ay, ar in avoid + placed):
                    continue
                placed.append((x, y, r))
                items.append((kind, x, y, r))
                break
    return items


def touching(items, drawn, s):
    """whether stars lie on one of the `drawn` paths or on each other"""
    if any(math.hypot(a[1] - b[1], a[2] - b[2]) < a[3] + b[3] for i, a in enumerate(items) for b in items[:i]):
        return True
    for d in drawn:
        for part in d.split('M')[1:]:
            shape = path_points('M' + part).astype(np.float32).reshape(-1, 1, 2)
            if any(cv2.pointPolygonTest(shape, (x, y), True) > -(r + 0.3 * s) for _, x, y, r in items):
                return True
    return False


# ------------------------------------------------------------------ main
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--name', help='the name on the lamp')
    ap.add_argument('--font', default='segoe-script-bold', help='font file (.ttf/.otf) or a short name from --list-fonts [segoe-script-bold]')
    ap.add_argument('--list-fonts', action='store_true', help='show the short font names and exit')
    ap.add_argument('--width', type=float, default=150.0, help='cloud width in mm (the tab is extra, below) [150]')
    ap.add_argument('--name-width', type=float, default=0.5, help='max name width as a fraction of the cloud width [0.5]')
    ap.add_argument('--name-height', type=float, default=0.30, help='max name height as a fraction of the cloud body height [0.30]')
    ap.add_argument('--name-at', default='86,62', help="name centre in the 150 x 90 design grid, 'x,y' [86,62]")
    ap.add_argument('--no-moon', dest='moon', action='store_false')
    ap.add_argument('--moon-at', default='29,60', help="moon centre in the 150 x 90 design grid [29,60]")
    ap.add_argument('--moon-r', type=float, default=13.0, help='moon radius in the design grid [13]')
    ap.add_argument('--stars', type=int, default=None, help='scale of the star field: number of large stars (default 4; mid/small/dots follow)')
    ap.add_argument('--counts', help='numbers of large, middle, small stars and dots, for example 4,8,12,14 (instead of --stars)')
    ap.add_argument('--sky', help='stars placed by hand: JSON list of [kind 0 large .. 3 dot, x, y, radius, turn in degrees] in the design grid; '
                                  '--counts then adds stars in free places or takes the last ones away')
    ap.add_argument('--seed', type=int, default=3, help='star layout seed: change it for another arrangement [3]')
    ap.add_argument('--edge-gap', type=float, default=5.0, help='min distance of stars from the cut line, mm [5]')
    ap.add_argument('--no-tab', dest='tab', action='store_false')
    ap.add_argument('--tab-w', type=float, default=72.0, help="tab width, mm - match the stand's slot [72]")
    ap.add_argument('--tab-h', type=float, default=24.0, help="tab depth, mm - match the stand's slot [24]")
    ap.add_argument('--fillet', type=float, default=2.0, help='radius of concave corners (between bumps, at the tab shoulders), mm [2]')
    ap.add_argument('--margin', type=float, default=5.0, help='blank page margin around the cut, mm [5]')
    ap.add_argument('--inside', action='store_true', help='stop when the name or the moon comes closer than 2 mm to the edge of the cloud')
    ap.add_argument('--mirror', action='store_true', help='mirror left-right for engraving on the back of the acrylic (writes *_panel_mirror.*)')
    ap.add_argument('--name-color', default=lasercolors.PALETTE[0][0], help='NAME layer colour [blue]')
    ap.add_argument('--sky-color', default=lasercolors.PALETTE[1][0], help='SKY layer colour (moon, stars) [green]')
    ap.add_argument('--outdir', default=os.path.join(REPO, 'output'))
    ap.add_argument('--no-pdf', dest='pdf', action='store_false')
    ap.add_argument('--no-preview', dest='preview', action='store_false', help='skip the glowing-lamp preview PNG')
    a = ap.parse_args()
    if a.list_fonts:
        for k, f in FONTS.items():
            print(f'{k:20s}{"" if os.path.isfile(WINFONTS + f) else "  (not installed)"}')
        return
    if not a.name:
        ap.error('--name is required')
    lasercolors.check([a.name_color, a.sky_color])

    s = a.width / CLOUD_W
    tab_h = a.tab_h if a.tab else 0
    bodyH = CLOUD_H * s
    W = a.width + 2 * a.margin
    H = bodyH + tab_h + 2 * a.margin
    off = a.margin
    print(f'{a.name!r}: cloud {a.width:g} x {bodyH:.0f} mm' + (f' + tab {a.tab_w:g} x {a.tab_h:g}' if a.tab else ''))

    mask = cloud_mask(s, W, H, a.tab, a.tab_w, a.tab_h, a.fillet, off)
    cut_d, npts = trace(mask)
    ys, xs = np.where(mask > 127)
    print(f'  cut outline: {npts} points, {(xs.max() - xs.min() + 1) / PPM:.1f} x {(ys.max() - ys.min() + 1) / PPM:.1f} mm')

    gx = lambda v: v * s + off                                              # design grid -> page mm
    # name
    nx, ny = (float(v) for v in a.name_at.split(','))
    at, (nw, nh), _ = text_outline(find_font(a.font), a.name, a.name_width * a.width, a.name_height * bodyH)
    name_d = at(gx(nx), gx(ny))
    # moon
    avoid, sky = [], []
    if a.moon:
        mx, my = (float(v) for v in a.moon_at.split(','))
        r1 = a.moon_r * s
        sky.append(crescent_path(gx(mx), gx(my), r1, r1 * 0.84, r1 * 0.42, math.radians(-35)))
        avoid.append((gx(mx), gx(my), r1))
    if a.inside:                                                           # they were moved: not over the edge, nor down into the tab
        dist = cv2.distanceTransform((mask > 127).astype(np.uint8), cv2.DIST_L2, 5) / PPM

        def fits(d, cx, cy, w, h):                                          # the drawn shape itself, because its box has empty corners
            pts = path_points(d)
            x = np.clip((pts[:, 0] * PPM).astype(int), 0, mask.shape[1] - 1)
            y = np.clip((pts[:, 1] * PPM).astype(int), 0, mask.shape[0] - 1)
            return cy - h / 2 >= off and cy + h / 2 <= off + bodyH and dist[y, x].min() >= 2
        if not fits(name_d, gx(nx), gx(ny), nw, nh):
            raise SystemExit('The name would leave the cloud there. Move it less, or make it smaller.')
        if a.moon and not fits(sky[0], gx(mx), gx(my), 2 * r1, 2 * r1):
            raise SystemExit('The moon would leave the cloud there. Move it less.')
    # avoid the lettering: a few circles along its length (a rounded band, not the whole bounding box)
    k = max(2, int(nw / (nh * 0.6)))
    for i in range(k + 1):
        avoid.append((gx(nx) - nw / 2 + nw * i / k, gx(ny), nh / 2 + 1.0 * s))
    rng = random.Random(a.seed)
    nb = a.stars if a.stars is not None else 4
    counts = [int(n) for n in a.counts.split(',')] if a.counts else [nb, int(nb * 2.2), int(nb * 3.2), int(nb * 3.5)]
    byhand = []                                                            # (kind, x, y, r, turn) in page mm
    if a.sky:
        left = counts[:]
        for kind, x, y, r, turn in json.loads(a.sky):
            if left[kind] > 0:
                left[kind] -= 1
                byhand.append((kind, gx(x), gx(y), r * s, turn))
        dist = cv2.distanceTransform((mask > 127).astype(np.uint8), cv2.DIST_L2, 5) / PPM
        for _, x, y, r, _ in byhand:
            px, py = int(x * PPM), int(y * PPM)
            if not (0 <= px < mask.shape[1] and 0 <= py < mask.shape[0]) or dist[py, px] < r + 1.4 * s or y > off + bodyH - 2.9 * s:
                raise SystemExit('A star would leave the cloud there. Move it inside.')
        counts = left
        avoid += [(x, y, r) for _, x, y, r, _ in byhand]
    added = scatter(rng, mask, s, off, avoid, counts, a.edge_gap, off + bodyH - 3 * s)
    items = byhand + [(*i, 0.0 if i[0] == 3 else rng.uniform(-18, 18)) for i in added]
    touches = touching([i[:4] for i in items], [name_d] + sky, s) if byhand else False
    for kind, x, y, r, turn in items:
        sky.append(dot_path(x, y, r) if kind == 3 else star_path(x, y, r, rot=math.radians(turn)))
    print(f'  sky: {"moon + " if a.moon else ""}{sum(1 for i in items if i[0] < 3)} stars + {sum(1 for i in items if i[0] == 3)} dots')

    cut_body = f'<path fill="none" stroke="{lasercolors.CUT_COLOR}" stroke-width="{HAIR}" stroke-opacity="1" d="{cut_d}"/>'
    body = (layer('NAMES', f'<path fill="{a.name_color}" fill-rule="nonzero" stroke="none" d="{name_d}"/>', True)
            + layer('ENGRAVE', ''.join(f'<path fill="{a.sky_color}" fill-rule="nonzero" stroke="none" d="{d}"/>' for d in sky), True)
            + layer('CUT', cut_body, True))
    slug = ''.join(c if c.isalnum() else '_' for c in a.name).strip('_') or 'name'
    out = os.path.join(a.outdir, f'cloud_{slug}_panel{"_mirror" if a.mirror else ""}.svg')
    write_svg(out, W, H, f'cloud lamp - {a.name}', body, a.mirror)
    print_fits(W, H)
    if a.pdf:
        export_pdf(out, os.path.splitext(out)[0] + '.pdf')
    if a.preview:
        pv_svg = os.path.splitext(out)[0] + '_preview.svg'
        pb = (f'<rect width="{W}" height="{H}" fill="#14110d"/>'
              f'<path d="{cut_d}" fill="#ffffff" fill-opacity="0.10" stroke="#ffe9b0" stroke-width="0.9"/>'
              f'<path fill="#fff1c8" d="{name_d}"/><path fill="#fff1c8" d="{" ".join(sky)}"/>')
        mir = f'<g transform="translate({W:.3f},0) scale(-1,1)">{pb}</g>' if a.mirror else pb
        with open(pv_svg, 'w', encoding='utf-8') as fh:
            fh.write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}mm" height="{H}mm" viewBox="0 0 {W} {H}">{mir}</svg>')
        png = os.path.splitext(pv_svg)[0][:-8] + '_preview.png'
        import shutil, subprocess
        ink = shutil.which('inkscape') or 'C:/Program Files/Inkscape/bin/inkscape.exe'
        subprocess.run([ink, pv_svg, '--export-type=png', f'--export-filename={png}', '--export-width=1600'],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        os.remove(pv_svg)
        print(f'  wrote {png}' if os.path.exists(png) else '  preview PNG failed')
    return {'stars': [[k, round((x - off) / s, 2), round((y - off) / s, 2), round(r / s, 2), round(t, 1)] for k, x, y, r, t in items], 'touching': touches}


if __name__ == '__main__':
    main()

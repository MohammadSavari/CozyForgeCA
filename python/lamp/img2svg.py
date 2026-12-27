#!/usr/bin/env python3
"""
img2svg.py - turn any logo / silhouette / engraving picture into a crisp, smooth SVG.

How it works: picture -> smooth "shape field" -> sub-pixel contour -> curvature-preserving
smoothing (real corners stay sharp) -> Schneider cubic-Bezier fit -> one compound SVG path.

Shape detection (automatic):
  * PNG/WebP with transparency  -> the alpha channel is the shape
  * everything else             -> dark pixels are the shape (Otsu threshold); use --light-shape to flip

Usage
  python img2svg.py logo.png                      # -> logo.svg next to the input
  python img2svg.py a.png b.jpg --outdir svg/     # several files
  python img2svg.py pictures/ --outdir svg/       # every image in a folder
  python img2svg.py logo.png --fill black         # laser-ready black fill
  python img2svg.py photo.jpg --light-shape       # light shape on dark background
  python img2svg.py logo.png --smooth 4           # smoother edges (default adapts to image size)
  python img2svg.py logo.png --min-area 40        # drop specks smaller than 40 px^2
  python img2svg.py logo.png --preview            # also write logo_preview.png on white

Requires: numpy, opencv-python, contourpy, pillow   (preview needs Inkscape on PATH, optional)
"""
import argparse, math, os, shutil, subprocess, sys
import numpy as np
import cv2
import contourpy
from PIL import Image, ImageOps

EXTS = {'.png', '.jpg', '.jpeg', '.webp', '.bmp', '.tif', '.tiff', '.gif'}


# ------------------------------------------------------------------ mask / field
def load_field(path, light_shape=False, threshold=None, denoise=0.6):
    """returns (field 0..1 float32 with the 0.5 contour = shape edge, shape colour (r,g,b))"""
    im = ImageOps.exif_transpose(Image.open(path))
    rgba = np.array(im.convert('RGBA'))
    alpha = rgba[..., 3]
    rgb = rgba[..., :3].astype(np.float32)
    if alpha.min() < 250 and (alpha < 250).mean() > 0.002:        # real transparency
        field = alpha.astype(np.float32) / 255.0
        core = alpha > 200
    else:                                                          # opaque raster: threshold luminance
        g = cv2.cvtColor(rgba[..., :3], cv2.COLOR_RGB2GRAY)
        if denoise > 0:
            g = cv2.GaussianBlur(g, (0, 0), denoise)
        t = threshold if threshold is not None else cv2.threshold(g, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[0]
        span = max(t, 255 - t, 1.0)
        d = (t - g.astype(np.float32)) if not light_shape else (g.astype(np.float32) - t)
        field = np.clip(0.5 + d / (2 * span) * 2.0, 0, 1)         # luminance == t  ->  0.5
        core = field > 0.9
    if core.sum() > 50:
        col = np.median(rgb[core], axis=0)
    else:
        col = np.array([0, 0, 0])
    return field, tuple(int(round(c)) for c in col)


# ------------------------------------------------------------------ geometry helpers
def poly_area(p):
    x, y = p[:, 0], p[:, 1]
    return 0.5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y)


def resample(p, step):
    q = np.vstack([p, p[:1]]) if np.linalg.norm(p[0] - p[-1]) > 1e-6 else p
    seg = np.linalg.norm(np.diff(q, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    n = max(int(s[-1] / step), 8)
    t = np.linspace(0, s[-1], n, endpoint=False)
    return np.stack([np.interp(t, s, q[:, 0]), np.interp(t, s, q[:, 1])], 1)


def unit(v):
    n = np.linalg.norm(v)
    return v / n if n > 1e-12 else v


def kernel(sig):
    m = int(3 * sig) + 1
    k = np.exp(-0.5 * (np.arange(-m, m + 1) / sig) ** 2)
    return k / k.sum(), m


def smooth_closed(p, sig):
    k, m = kernel(sig)
    n = len(p)
    reps = m // n + 1
    ext = np.tile(p, (2 * reps + 1, 1))
    c = reps * n
    pad = ext[c - m: c + n + m]
    return np.stack([np.convolve(pad[:, j], k, 'valid') for j in range(2)], 1)


def smooth_open(a, sig):
    """gaussian smoothing with odd reflection so the end points stay put"""
    k, m = kernel(sig)
    m = min(m, len(a) - 1)
    if m < 1:
        return a
    kk = np.exp(-0.5 * (np.arange(-m, m + 1) / sig) ** 2)
    kk /= kk.sum()
    left = 2 * a[0] - a[m:0:-1]
    right = 2 * a[-1] - a[-2:-m - 2:-1]
    pad = np.vstack([left, a, right])
    return np.stack([np.convolve(pad[:, j], kk, 'valid') for j in range(2)], 1)


def find_corners(p, win, thr_deg):
    n = len(p)
    ang = np.zeros(n)
    for i in range(n):
        a_, b_ = p[i] - p[(i - win) % n], p[(i + win) % n] - p[i]
        na, nb = np.linalg.norm(a_), np.linalg.norm(b_)
        if na > 1e-9 and nb > 1e-9:
            ang[i] = math.degrees(math.acos(np.clip(np.dot(a_, b_) / (na * nb), -1, 1)))
    out = []
    for i in range(n):
        if ang[i] >= thr_deg and ang[i] == max(ang[(i + j) % n] for j in range(-win, win + 1)):
            out.append(i)
    return out


# ------------------------------------------------------------------ Schneider bezier fit
def bez(c, t):
    mt = 1 - t
    return (mt**3)[:, None] * c[0] + (3 * mt**2 * t)[:, None] * c[1] + (3 * mt * t**2)[:, None] * c[2] + (t**3)[:, None] * c[3]


def bez1(c, t):
    mt = 1 - t
    return 3 * (mt**2)[:, None] * (c[1] - c[0]) + 6 * (mt * t)[:, None] * (c[2] - c[1]) + 3 * (t**2)[:, None] * (c[3] - c[2])


def bez2(c, t):
    mt = 1 - t
    return 6 * mt[:, None] * (c[2] - 2 * c[1] + c[0]) + 6 * t[:, None] * (c[3] - 2 * c[2] + c[1])


def chord(p):
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    return d / d[-1] if d[-1] > 0 else d


def gen_bezier(p, u, t1, t2):
    p0, p3 = p[0], p[-1]
    A1 = (3 * (1 - u) ** 2 * u)[:, None] * t1
    A2 = (3 * (1 - u) * u**2)[:, None] * t2
    C = np.array([[np.sum(A1 * A1), np.sum(A1 * A2)], [np.sum(A1 * A2), np.sum(A2 * A2)]])
    tmp = p - bez(np.array([p0, p0, p3, p3]), u)
    X = np.array([np.sum(A1 * tmp), np.sum(A2 * tmp)])
    det = C[0, 0] * C[1, 1] - C[0, 1] * C[1, 0]
    seg = np.linalg.norm(p3 - p0)
    if abs(det) > 1e-12:
        al = (X[0] * C[1, 1] - X[1] * C[0, 1]) / det
        ar = (C[0, 0] * X[1] - C[1, 0] * X[0]) / det
    else:
        al = ar = 0
    if al < 1e-6 * seg or ar < 1e-6 * seg:
        al = ar = seg / 3
    return np.array([p0, p0 + t1 * al, p3 + t2 * ar, p3])


def reparam(c, p, u):
    d, d1, d2 = bez(c, u) - p, bez1(c, u), bez2(c, u)
    den = np.sum(d1 * d1, axis=1) + np.sum(d * d2, axis=1)
    den = np.where(np.abs(den) < 1e-12, 1e-12, den)
    return np.clip(u - np.sum(d * d1, axis=1) / den, 0, 1)


def fit(p, t1, t2, err, out):
    if len(p) == 2:
        d = np.linalg.norm(p[1] - p[0]) / 3
        out.append(np.array([p[0], p[0] + t1 * d, p[1] + t2 * d, p[1]]))
        return
    u = chord(p)
    c = gen_bezier(p, u, t1, t2)
    for _ in range(6):
        e = np.sum((bez(c, u) - p) ** 2, axis=1)
        if e.max() < err * err:
            out.append(c)
            return
        if e.max() > (err * 6) ** 2:
            break
        u = reparam(c, p, u)
        c = gen_bezier(p, u, t1, t2)
    i = min(max(int(np.argmax(np.sum((bez(c, u) - p) ** 2, axis=1))), 1), len(p) - 2)
    tc = unit(p[i - 1] - p[i + 1])
    fit(p[: i + 1], t1, tc, err, out)
    fit(p[i:], -tc, t2, err, out)


def fit_open(p, err, t1=None, t2=None):
    k = min(4, len(p) - 1)
    t1 = unit(p[k] - p[0]) if t1 is None else t1
    t2 = unit(p[-1 - k] - p[-1]) if t2 is None else t2
    out = []
    fit(p, t1, t2, err, out)
    return out


def trace_loop(p, smooth_samples, err, corner_deg):
    n = len(p)
    light = smooth_closed(p, 1.5)
    corners = find_corners(light, 6, corner_deg)
    segs = []
    if not corners:
        q = smooth_closed(p, smooth_samples)
        i1 = len(q) // 2
        ta, tb = unit(q[1] - q[-1]), unit(q[i1 + 1] - q[i1 - 1])
        segs += fit_open(q[: i1 + 1], err, ta, -tb)
        segs += fit_open(np.vstack([q[i1:], q[:1]]), err, tb, -ta)
    else:
        for k, s0 in enumerate(corners):
            e0 = corners[(k + 1) % len(corners)]
            idx = list(range(s0, e0 + 1)) if e0 > s0 else list(range(s0, n)) + list(range(0, e0 + 1))
            if len(idx) >= 3:
                segs += fit_open(smooth_open(light[idx], smooth_samples), err)
    return segs


# ------------------------------------------------------------------ main conversion
def fmt(v):
    s = f'{v:.2f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def trace_field(field, smooth_px=None, min_area=None, corner_deg=58, precision=0.55, edge_blur=0.55,
                sc=1.0, ox=0.0, oy=0.0):
    """shape field (0..1, edge at 0.5) -> list of closed SVG sub-path strings.
    Output coords = source_px * sc + (ox, oy)  (use sc = mm/px to get millimetres)."""
    h0, w0 = field.shape
    scale = max(h0, w0) / 768.0                      # 768 px is what the defaults were tuned on
    UP = int(np.clip(round(4000 / max(h0, w0)), 1, 4))   # supersampling factor
    smooth_px = smooth_px if smooth_px is not None else float(np.clip(2.5 * scale, 1.0, 8.0))
    min_a = min_area if min_area is not None else 14.0 * scale * scale
    PAD = 6

    f = np.pad(field, PAD)
    H, W = f.shape
    big = cv2.resize(f, (W * UP, H * UP), interpolation=cv2.INTER_CUBIC)
    big = np.clip(cv2.GaussianBlur(big, (0, 0), edge_blur * UP), 0, 1)
    loops = contourpy.contour_generator(z=big, line_type=contourpy.LineType.Separate).lines(0.5)

    to_src = lambda q: (q + 0.5) / UP - PAD
    to_out = lambda q: to_src(q) * sc + np.array([ox, oy])
    step = 0.5 * UP                                   # 0.5 source px between samples
    smooth_samples = max(smooth_px / 0.5, 1.5)
    err = precision * UP

    parts = []
    for L in loops:
        if len(L) < 6:
            continue
        L = np.asarray(L, dtype=np.float64)
        if abs(poly_area(to_src(L))) < min_a:
            continue
        segs = trace_loop(resample(L, step), smooth_samples, err, corner_deg)
        if not segs:
            continue
        s0 = to_out(segs[0][0])
        d = [f'M{fmt(s0[0])} {fmt(s0[1])}']
        for c in segs:
            c1, c2, c3 = to_out(c[1]), to_out(c[2]), to_out(c[3])
            d.append(f'C{fmt(c1[0])} {fmt(c1[1])} {fmt(c2[0])} {fmt(c2[1])} {fmt(c3[0])} {fmt(c3[1])}')
        d.append('Z')
        parts.append(''.join(d))
    return parts, len(loops)


def convert(src, dst, fill='auto', smooth=None, min_area=None, light_shape=False,
            threshold=None, corner_deg=58, precision=0.55, denoise=0.6, edge_blur=0.55, quiet=False):
    field, auto_rgb = load_field(src, light_shape, threshold, denoise)
    h0, w0 = field.shape
    parts, nloops = trace_field(field, smooth, min_area, corner_deg, precision, edge_blur)
    kept = len(parts)
    loops = range(nloops)

    colour = '#%02x%02x%02x' % auto_rgb if fill == 'auto' else fill
    name = os.path.splitext(os.path.basename(src))[0]
    svg = (f'<?xml version="1.0" encoding="UTF-8"?>\n'
           f'<svg xmlns="http://www.w3.org/2000/svg" width="{w0}" height="{h0}" viewBox="0 0 {w0} {h0}">\n'
           f'  <title>{name}</title>\n'
           f'  <path fill="{colour}" fill-rule="evenodd" d="{" ".join(parts)}"/>\n</svg>\n')
    os.makedirs(os.path.dirname(os.path.abspath(dst)), exist_ok=True)
    with open(dst, 'w', encoding='utf-8') as fh:
        fh.write(svg)
    if not quiet:
        print(f'{src} -> {dst}  ({kept}/{len(loops)} outlines, {len(svg)//1024} KB, fill {colour})')
    return dst


def preview(svg, png_path, width=1200):
    ink = shutil.which('inkscape') or (r'C:\Program Files\Inkscape\bin\inkscape.exe' if os.path.exists(r'C:\Program Files\Inkscape\bin\inkscape.exe') else None)
    if not ink:
        print('  (preview skipped: Inkscape not found)')
        return
    subprocess.run([ink, svg, '--export-type=png', f'--export-filename={png_path}', f'--export-width={width}',
                    '--export-background=white', '--export-background-opacity=1'],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f'  preview: {png_path}')


def gather(inputs):
    files = []
    for i in inputs:
        if os.path.isdir(i):
            files += sorted(os.path.join(i, f) for f in os.listdir(i) if os.path.splitext(f)[1].lower() in EXTS)
        elif os.path.isfile(i):
            files.append(i)
        else:
            print(f'skip (not found): {i}', file=sys.stderr)
    return files


def main():
    ap = argparse.ArgumentParser(description='Convert pictures to crisp smooth SVG outlines.')
    ap.add_argument('inputs', nargs='+', help='image files and/or folders')
    ap.add_argument('--outdir', help='output folder (default: next to each input)')
    ap.add_argument('--fill', default='auto', help="fill colour: 'auto' (sampled from the picture), 'black', '#22cc66', ...")
    ap.add_argument('--smooth', type=float, help='edge smoothing in source px (default adapts to image size)')
    ap.add_argument('--min-area', type=float, help='drop outlines smaller than this many px^2 (specks)')
    ap.add_argument('--light-shape', action='store_true', help='shape is lighter than its background (opaque images)')
    ap.add_argument('--threshold', type=float, help='luminance threshold 0-255 for opaque images (default: Otsu)')
    ap.add_argument('--corner', type=float, default=58, help='turning angle (deg) that counts as a sharp corner')
    ap.add_argument('--precision', type=float, default=0.55, help='curve-fit tolerance in source px (lower = more nodes)')
    ap.add_argument('--denoise', type=float, default=0.6, help='pre-blur (px) for opaque images; 0 keeps hairlines/dots')
    ap.add_argument('--edge-blur', type=float, default=0.55, help='supersample blur in source px; lower keeps tiny gaps (0.25-0.55)')
    ap.add_argument('--preview', action='store_true', help='also write <name>_preview.png (needs Inkscape)')
    a = ap.parse_args()

    files = gather(a.inputs)
    if not files:
        sys.exit('no input images found')
    for f in files:
        base = os.path.splitext(os.path.basename(f))[0] + '.svg'
        out = os.path.join(a.outdir, base) if a.outdir else os.path.join(os.path.dirname(os.path.abspath(f)), base)
        convert(f, out, a.fill, a.smooth, a.min_area, a.light_shape, a.threshold, a.corner, a.precision, a.denoise, a.edge_blur)
        if a.preview:
            preview(out, os.path.splitext(out)[0] + '_preview.png')


if __name__ == '__main__':
    main()

"""font_limits.py - smallest size at which each font can be engraved and read -> studios/map-sky/font_limits.json

    python fonts/font_limits.py      (after changing fonts.json; needs numpy, scipy, pillow)

Size = CSS/SVG font size in mm. Three limits, the largest one counts:
  stroke  the thinnest part that holds a letter together must be at least MIN_LINE wide
  gap     the smallest opening (inside e, a, 8, or between dot and stem) must be at least MIN_GAP wide
  eye     capital letters at least MIN_CAP high
MIN_LINE 0.15 mm: the smallest dots on the FP24 acrylic strip (500 DPI, 2026-11-20) came out separate, down to the slowest setting; also Epilog's minimum
for an engraved line. MIN_GAP 0.20 mm: not measured, 4 laser dots, because engraving spreads and closes openings before lines get lost.
MIN_CAP 2.8 mm = 16 arc minutes at 60 cm (common minimum for comfortable reading).
No TEXT has been engraved to check this yet. Per font the 10 % worst letters are ignored (one odd letter should not decide).
"""
import json, os
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd

HERE = os.path.dirname(os.path.abspath(__file__))
MIN_LINE, MIN_GAP, MIN_CAP, EM = 0.15, 0.20, 2.8, 450
PAD = int(0.12 * EM)
CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789&'
EIGHT = np.ones((3, 3))


def font_files():
    with open(os.path.join(HERE, 'fonts.json'), encoding='utf-8') as f:
        return {name: os.path.join(HERE, file) for group in json.load(f).values() for name, file in group.items()}


def parts(mask, structure=None):
    """number of pieces that matter (tiny crumbs do not count)"""
    lab, n = nd.label(mask, structure)
    return int((np.bincount(lab.ravel())[1:] > 0.0002 * EM * EM).sum()) if n else 0


def first_change(shape, structure, top):
    """width (em) at which thinning `shape` changes its number of pieces: its narrowest connection, or a piece that disappears"""
    d, n0 = nd.distance_transform_edt(shape), parts(shape, structure)
    for w in np.geomspace(0.006, top, 45):                    # 8 % steps
        if parts(d > w * EM / 2, structure) != n0:
            return w
    return top


def measure(job):
    name, path = job
    font = ImageFont.truetype(path, EM)
    strokes, gaps = [], []
    for ch in CHARS:
        im = Image.new('L', (int(EM * 2.4), int(EM * 2.6)))
        ImageDraw.Draw(im).text((EM * 0.7, EM * 0.7), ch, fill=255, font=font)
        box = im.getbbox()
        ink = np.asarray(im.crop((box[0] - PAD, box[1] - PAD, box[2] + PAD, box[3] + PAD))) > 127
        r = 0.014 * EM                                             # fill small nicks: rough-edged fonts (Papyrus) are not thin there
        solid = nd.distance_transform_edt(nd.distance_transform_edt(~ink) < r) > r - 0.5
        strokes.append(first_change(solid | ink, EIGHT, 0.2))
        gaps.append(first_change(~ink, None, 0.2) if parts(~ink) > 1 else 0.2)
        if ch in 'ij':
            lab, n = nd.label(ink, EIGHT)
            if n > 1:
                gaps[-1] = min(gaps[-1], nd.distance_transform_edt(lab != 1)[lab == 2].min() / EM)
    b = font.getbbox('H')
    s, g, cap = np.percentile(strokes, 10), np.percentile(gaps, 10), (b[3] - b[1]) / EM
    need = {'stroke': MIN_LINE / s, 'gap': MIN_GAP / g, 'eye': MIN_CAP / cap}
    return name, {'min': float(np.ceil(max(need.values()) * 10) / 10), 'why': max(need, key=need.get), 'stroke': round(float(s), 3), 'gap': round(float(g), 3), 'cap': round(float(cap), 3)}


if __name__ == '__main__':
    with ProcessPoolExecutor(4) as ex:
        res = dict(ex.map(measure, font_files().items()))
    for n, r in sorted(res.items(), key=lambda kv: kv[1]['min']):
        print(f"{n:20s} {r['min']:5.1f} mm  ({r['why']:6s}) stroke {r['stroke']:.3f}  gap {r['gap']:.3f}  capital {r['cap']:.2f} em")
    with open(os.path.join(HERE, '..', 'studios', 'map-sky', 'font_limits.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(res, f, indent=1)

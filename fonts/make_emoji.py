"""make_emoji.py - studios/map-sky/emoji.json: {emoji: [SVG path, advance]} in em units, y down, from open-licence Noto fonts.

    pip install fonttools skia-pathops
    python fonts/make_emoji.py <folder with NotoEmoji[wght].ttf (as NotoEmoji-var.ttf) and NotoSansSymbols2-Regular.ttf (as sym2.ttf)>

Only needed to change the emoji set. Bold weight, because thin lines get lost when engraved. Overlapping parts are joined,
because the pin draws the shapes with holes (even-odd).
"""
import json, os, sys
import pathops
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

HERE = os.path.dirname(os.path.abspath(__file__))
EXTRA = (0x203C, 0x2049, 0x3030, 0x303D, 0x3297, 0x3299)
wanted = lambda c: 0x2190 <= c <= 0x2BFF or 0x1F000 <= c <= 0x1FAFF or c in EXTRA


def shapes(font, out):
    gs, em = font.getGlyphSet(), font['head'].unitsPerEm
    for cp, name in font.getBestCmap().items():
        if not wanted(cp) or chr(cp) in out:
            continue
        path = pathops.Path()
        gs[name].draw(path.getPen(glyphSet=gs))
        path.simplify(fix_winding=True, keep_starting_points=False)
        box = BoundsPen(None)
        path.draw(box)
        if not box.bounds:
            continue
        # every shape sits on the same height as a capital letter: 0.95 em high at most
        x0, y0, x1, y1 = box.bounds
        k = min(1 / em, 0.95 / (y1 - y0), 1.1 / (x1 - x0))
        pen = SVGPathPen(None, ntos=lambda v: f'{v:.3f}')
        path.draw(TransformPen(pen, (k, 0, 0, -k, (0.05 - x0 * k), (y1 + y0) / 2 * k - 0.35)))
        out[chr(cp)] = [spaced(pen.getCommands()), round((x1 - x0) * k + 0.1, 4)]


def spaced(d):
    """only M L Q Z with every point written out, as map.js reads them"""
    import re
    x = y = 0.0
    out = []
    for c, nums in re.findall(r'([MLHVQCZ])([^MLHVQCZ]*)', d):
        n = [float(v) for v in re.findall(r'-?\d+\.?\d*', nums)]
        if c == 'H':
            c, n = 'L', [n[0], y]
        elif c == 'V':
            c, n = 'L', [x, n[0]]
        if c == 'C':
            raise ValueError('cubic curve')
        step = {'M': 2, 'L': 2, 'Q': 4, 'Z': 0}[c]
        if not step:
            out.append('Z')
            continue
        for i in range(0, len(n), step):
            p = n[i:i + step]
            out.append(c + ' '.join(f'{v:.3f}' for v in p))
            x, y = p[-2:]
    return ''.join(out)


if __name__ == '__main__':
    src = sys.argv[1]
    out = {}
    shapes(instancer.instantiateVariableFont(TTFont(os.path.join(src, 'NotoEmoji-var.ttf')), {'wght': 700}), out)
    shapes(TTFont(os.path.join(src, 'sym2.ttf')), out)
    lato = {}
    shapes(TTFont(os.path.join(HERE, 'Lato-Regular.ttf')), lato)
    if '∞' in lato:
        out['∞'] = lato['∞']
    dest = os.path.join(HERE, '..', 'studios', 'map-sky', 'emoji.json')
    with open(dest, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print(len(out), 'shapes,', os.path.getsize(dest) // 1024, 'KB', '∞' in out)

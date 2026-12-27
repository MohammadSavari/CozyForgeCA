"""laser.py - panel SVG from a design page -> SVG with shapes only, actual-size PDF and the picture for the customer.

Text and engraving strokes become filled shapes through Inkscape. The cut stays a red hairline of 0.0254 mm (0.001 in), and nothing is
black, because the Epilog driver cannot colour-map black. Every rule is checked afterwards: a wrong file must never reach the laser.
"""
import json, os, re, shutil, subprocess, tempfile
import xml.etree.ElementTree as ET
import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, '..', 'fonts')
INK = shutil.which('inkscape') or 'C:/Program Files/Inkscape/bin/inkscape.exe'
CUT, HAIR = '#ff0000', '0.0254'
WHITE = ('#ffffff', '#fff', 'white')
SVG = '{http://www.w3.org/2000/svg}'
ALLOWED = {'svg', 'g', 'path', 'circle', 'rect', 'text', 'title', 'tspan', 'defs', 'metadata', 'namedview'}


class Problem(Exception):
    """something the owner can change; the message is shown"""


def font_files():
    with open(os.path.join(FONTS, 'fonts.json'), encoding='utf-8') as f:
        return {name: os.path.join(FONTS, file) for group in json.load(f).values() for name, file in group.items()}


def ink(tmp, *args):
    # a profile of its own, whose "fonts" folder holds exactly the fonts of this site
    profile = os.path.join(tmp, 'profile')
    if not os.path.exists(profile):
        os.makedirs(os.path.join(profile, 'fonts'))
        for path in font_files().values():
            shutil.copy(path, os.path.join(profile, 'fonts'))
    env = dict(os.environ, INKSCAPE_PROFILE_DIR=profile, SELF_CALL='1')
    r = subprocess.run([INK, *args], capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=240, env=env)
    if r.returncode:
        raise RuntimeError('Inkscape failed: ' + r.stderr[-300:])


def local(tag):
    return tag.split('}')[-1] if isinstance(tag, str) else ''


def check_input(svg):
    if '<!DOCTYPE' in svg or '<!ENTITY' in svg:
        raise Problem('This SVG is not from a design page.')
    root = ET.fromstring(svg.encode('utf-8'))
    fonts, cache = font_files(), {}

    def walk(el, family):
        name = local(el.tag)
        if name not in ALLOWED or any(local(k).startswith('on') or local(k) == 'href' for k in el.attrib):
            raise Problem(f'The design contains something that cannot be engraved ({name}).')
        family = el.get('font-family', family)
        text = (el.text or '') if name in ('text', 'tspan') else ''
        text += ''.join(c.tail or '' for c in el) if name == 'text' else ''
        if text.strip():
            first = family.split(',')[0].strip('\'" ')
            if first not in fonts:
                raise Problem(f'The font "{first}" is not one of the fonts of this site.')
            chars = cache.setdefault(first, set(TTFont(fonts[first], lazy=True).getBestCmap()))
            lost = sorted({c for c in text if ord(c) not in chars and not c.isspace() and c not in '\u200c\u200d\u200e\u200f'})
            if lost:
                raise Problem(f'The font {first} has no {" ".join(lost)}. Choose another font or change the text.')
        for c in el:
            walk(c, family)
    walk(root, '')
    return root


def size_mm(root):
    m = [re.fullmatch(r'([\d.]+)mm', root.get(k, '')) for k in ('width', 'height')]
    box = [float(v) for v in root.get('viewBox', '').replace(',', ' ').split()]
    if not all(m) or len(box) != 4:
        raise Problem('The design has no size in millimetres.')
    w, h = (float(x.group(1)) for x in m)
    if abs(w - box[2]) > 0.02 or abs(h - box[3]) > 0.02 or not (10 <= w <= 700 and 10 <= h <= 700):
        raise Problem('The size must be from 10 to 700 mm, and one unit must be one millimetre.')
    return w, h


def to_shapes(svg, tmp):
    src, mid = os.path.join(tmp, 'in.svg'), os.path.join(tmp, 'shapes.svg')
    # mark the engraving strokes (everything stroked except the red cut) so that only they become shapes
    marked = re.sub(r'<(path|circle)(?=[^>]*\sstroke="(?!#ff0000|none))', r'<\1 class="engrave"', svg)
    with open(src, 'w', encoding='utf-8') as f:
        f.write(marked)
    todo = []
    if 'class="engrave"' in marked:
        todo += ['select-by-selector:.engrave', 'object-stroke-to-path', 'select-clear']
    if '<text' in marked:
        todo += ['select-by-element:text', 'object-to-path', 'select-clear']
    ink(tmp, src, '--actions=' + ';'.join(todo + ['export-plain-svg', f'export-filename:{mid}', 'export-do']))
    with open(mid, encoding='utf-8') as f:
        done = f.read()
    check_output(done, svg.count(f'stroke="{CUT}"'))
    return done, mid


def style_of(el):
    out = dict(v.split(':', 1) for v in el.get('style', '').replace(' ', '').split(';') if ':' in v)
    for k in ('fill', 'stroke', 'stroke-width'):
        if k in el.attrib:
            out.setdefault(k, el.get(k))
    return out


def check_output(done, cuts):
    """shapes are filled and never black, the only lines are the red hairlines"""
    if '<text' in done:
        raise RuntimeError('some text was not converted to shapes')
    found = 0

    def walk(el, style):
        nonlocal found
        style = {**style, **style_of(el)}
        if local(el.tag) in ('path', 'circle', 'rect', 'ellipse', 'line', 'polyline', 'polygon'):
            fill, stroke = style.get('fill', '#000000').lower(), style.get('stroke', 'none').lower()
            if stroke != 'none':
                if stroke != CUT or abs(float(style.get('stroke-width', '1').replace('px', '')) - float(HAIR)) > 1e-6 or fill != 'none':
                    raise RuntimeError('a line was converted wrongly')
                found += 1
            elif fill in ('#000000', '#000', 'black', CUT, 'red'):
                raise RuntimeError(f'an engraved shape has the colour {fill}')
        for c in el:
            walk(c, style)
    walk(ET.fromstring(done.encode('utf-8')), {})
    if found != cuts:
        raise RuntimeError(f'{found} cut lines instead of {cuts}')


def recolour(done, engraved, cut, cut_width):
    """the same drawing with one colour for everything engraved and another for the cut. White stays clear on the laser (such as the dark
    part of the Moon) and hides what is under it, so it becomes black here"""
    root = ET.fromstring(done.encode('utf-8'))
    ET.register_namespace('', SVG[1:-1])

    def walk(el, style):
        style = {**style, **style_of(el)}
        if local(el.tag) in ('path', 'circle', 'rect', 'ellipse', 'polygon'):
            keep = style.get('fill-rule')
            is_cut = style.get('stroke', 'none').lower() == CUT
            fill = 'none' if is_cut else 'none' if style.get('fill') == 'none' or engraved == 'none' else '#000000' if style.get('fill', '').lower() in WHITE else engraved
            el.attrib.pop('class', None)
            el.set('style', (f'fill:none;stroke:{cut};stroke-width:{cut_width}' if is_cut else f'fill:{fill};stroke:none') + (f';fill-rule:{keep}' if keep else ''))
            for k in ('fill', 'stroke', 'stroke-width'):
                el.attrib.pop(k, None)
        for c in el:
            walk(c, style)
    walk(root, {})
    return ET.tostring(root, encoding='unicode')


def hex_rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float32) / 255


def picture(done, w, h, tmp, out, glow='#ffcf94', back='#14110d', mirrored=False):
    """what the customer sees: the engraving glowing in the dark, the edge of the acrylic faintly lit"""
    px = 1800 / max(w, h)
    size = f'--export-width={round(w * px)}', f'--export-height={round(h * px)}'
    layers = []
    for name, args in (('lit', ('#ffffff', 'none', 0)), ('edge', ('none', '#ffffff', 0.7))):
        src, png = os.path.join(tmp, name + '.svg'), os.path.join(tmp, name + '.png')
        with open(src, 'w', encoding='utf-8') as f:
            f.write(recolour(done, *args))
        ink(tmp, src, '--export-type=png', f'--export-filename={png}', '--export-area-page', *size)
        layer = Image.open(png).convert('RGBA')
        layers.append(Image.alpha_composite(Image.new('RGBA', layer.size, '#000000'), layer).convert('L'))
    lit, edge = layers
    if not edge.getbbox():                                         # a sheet that is not cut: its own border is the edge
        a = np.zeros((edge.height, edge.width), np.uint8)
        t = max(2, round(0.5 * px))
        a[:t], a[-t:], a[:, :t], a[:, -t:] = 255, 255, 255, 255
        edge = Image.fromarray(a)
    f = lambda im: np.asarray(im, dtype=np.float32) / 255
    near, far = f(lit.filter(ImageFilter.GaussianBlur(0.7 * px))), f(lit.filter(ImageFilter.GaussianBlur(3 * px)))
    core, rim = f(lit), f(edge)
    colour, ground = hex_rgb(glow), hex_rgb(back)
    light = np.clip(0.35 * near + 0.30 * far + 0.30 * rim, 0, 1)[..., None]
    img = ground * (1 - light) + colour * light
    white = 0.55 * colour + 0.45                                   # the engraving itself is nearly white, tinted by the light
    img = img * (1 - core[..., None]) + white * core[..., None]
    result = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))
    if mirrored:                                                   # engraved on the back: from the front it reads the right way round
        result = result.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    result.save(out, optimize=True)


def make(svg, folder, glow, back, mirrored):
    root = check_input(svg)
    w, h = size_mm(root)
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        done, mid = to_shapes(svg, tmp)
        shutil.copyfile(mid, os.path.join(folder, 'design.svg'))
        ink(tmp, mid, '--export-type=pdf', f'--export-filename={os.path.join(folder, "design.pdf")}', '--export-area-page')
        picture(done, w, h, tmp, os.path.join(folder, 'preview.png'), glow, back, mirrored)
    return {'pageWidth': w, 'pageHeight': h}

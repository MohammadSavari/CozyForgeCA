"""lasercolors.py - the colour palette for Epilog colour-mapped jobs (shared by photo2layers, add_cut_and_tab, colormap_pdf).

The Epilog driver (Properties > Color Mapping) maps every RGB colour to its own raster/vector settings, with these rules
(Epilog Dashboard "Using color mapping" and the Pikes Peak Library District driver guide):
  - pure black (0,0,0) can NOT be mapped: black lines/fills fall back to the General-tab settings  -> never used here
  - the match is exact, no tolerance (254,0,0 is a different colour than 255,0,0)
  - colours that are not mapped use the General-tab settings                                       -> set General power to 0 %
  - with six or fewer colours, use values that are only 0 or 255 (hence the first six below)
Nothing else is documented as reserved (white is invisible on the acrylic job, so it is not used either).

Engraving colours are listed in power order: PALETTE[0] is the colour for the solid name (full power), then the face tone bands
from the darkest to the lightest. The cut gets its own colour that is never an engraving colour.
"""

CUT_COLOR = '#ff0000'                                       # vector cut hairline (0.001 in) - red, mapped to Vector

# (hex, name) darkest/highest power first
PALETTE = [
    ('#0000ff', 'blue'),
    ('#00ff00', 'green'),
    ('#ff00ff', 'magenta'),
    ('#00ffff', 'cyan'),
    ('#ffff00', 'yellow'),
    ('#ff8000', 'orange'),       # from here on the values are 0/128/255: still exact, just not the "0 or 255 only" set
    ('#8000ff', 'violet'),
    ('#00ff80', 'spring green'),
    ('#0080ff', 'azure'),        # 9th/10th colour: only the 10-cell power/speed test strip (test_palette.py) needs them
    ('#80ff00', 'chartreuse'),
]

RESERVED = {'#000000': 'pure black cannot be colour-mapped (falls back to the General tab)'}


def colors(n):
    """n distinct mappable colours: PALETTE first, then the other 0/128/255 combinations (never black, white or the cut colour).
    Only test strips need more than PALETTE; every extra colour must be mapped by hand in the driver."""
    out = [h for h, _ in PALETTE]
    for r in (0, 128, 255):
        for g in (0, 128, 255):
            for b in (0, 128, 255):
                h = f'#{r:02x}{g:02x}{b:02x}'
                if h not in out and h not in RESERVED and h != '#ffffff' and not (g == 0 and b < r):   # no white, no reds/rose (look like the cut)
                    out.append(h)
    if n > len(out):
        raise SystemExit(f'only {len(out)} mappable colours available, {n} asked')
    return out[:n]


def name_of(hex_):
    for h, n in PALETTE:
        if h == hex_.lower():
            return n
    return {CUT_COLOR: 'red'}.get(hex_.lower(), '')


def rank_of(hex_):
    """position in PALETTE (0 = highest power); unknown colours sort after the palette"""
    h = hex_.lower()
    for i, (p, _) in enumerate(PALETTE):
        if p == h:
            return i
    return len(PALETTE)


def check(colors, cut=CUT_COLOR):
    """raise if a colour would break the colour map: black, duplicates, or an engraving colour equal to the cut colour"""
    cs = [c.lower() for c in colors]
    for c in cs + [cut.lower()]:
        if c in RESERVED:
            raise SystemExit(f'{c}: {RESERVED[c]}')
    if len(set(cs)) != len(cs):
        raise SystemExit('two layers share a colour - every colour is mapped to one setting, so they must differ')
    if cut.lower() in cs:
        raise SystemExit(f'the cut colour {cut} is also used for engraving - they must differ')

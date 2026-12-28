"""osm.py - streets, water, parks and railways around one point, from OpenStreetMap (Overpass API). Standard library only.

fetch(lat, lon, radius_m, reach) -> {roads: [[class 0..4, line], ...], water: [[line, ...], ...], parks: same, coast: [line], rivers: [line], rail: [line]}
reach: how far the corners of the map shape stick out, x radius (1 = circle). A line is a flat list x0, y0, x1, y1, ... in metres from the point, x east, y SOUTH (as in SVG). An area is all the border lines of one feature
(outer and inner, not joined): inside = odd number of border crossings. Coastlines keep their direction: the sea is on the right.
Wide maps (two far places on one map): from 15 km fewer roads and only big waters, in the chosen projection (see projection()); from 40 km
no OpenStreetMap water but land + shore + borders + lakes of world.json (Natural Earth, make_world.py), motorways up to 250 km.
Answers are kept in the computer's temporary folder. Map data (c) OpenStreetMap contributors, ODbL.
"""
import json, math, os, tempfile, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(tempfile.gettempdir(), 'osm_cache')            # may hold a customer's address: never kept with the site
SERVERS = ('https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter')
CLASS = {'motorway': 0, 'trunk': 0, 'primary': 1, 'secondary': 2, 'tertiary': 3, 'residential': 4, 'unclassified': 4, 'living_street': 4, 'pedestrian': 4}
MAX_RADIUS = 30000000
FLAT, WORLD, ROADS = 15000, 40000, 250000                          # m: limits of the map kinds above


def query(lat, lon, r, box_r):
    dlat = box_r / 111320
    dlon = dlat / max(0.05, math.cos(math.radians(lat)))
    box = f'({lat - dlat:.6f},{lon - dlon:.6f},{lat + dlat:.6f},{lon + dlon:.6f})'
    top = 4 if r <= 4000 else 3 if r <= 9000 else 2 if r <= FLAT else 1 if r <= 25000 else 0                  # small streets would merge into a solid patch on a wide map
    roads = '|'.join(k for k, v in CLASS.items() if v <= top)
    areas = lambda *tags: '(' + ''.join(f'{kind}[{t}]{box};' for t in tags for kind in ('way', 'relation')) + ');out geom;'
    if r > WORLD:
        return f'[out:json][timeout:60];way["highway"="motorway"]{box};out geom;'
    if r > FLAT:
        return (f'[out:json][timeout:60];way["highway"~"^({roads})$"]{box};out geom;relation["natural"="water"]{box};out geom;'
                f'way["natural"="coastline"]{box};out geom;')
    return (f'[out:json][timeout:60];way["highway"~"^({roads})(_link)?$"]["area"!="yes"]{box};out geom;'
            + areas('"natural"="water"', '"waterway"="riverbank"')
            + (areas('"leisure"="park"', '"landuse"="forest"', '"natural"="wood"') if r <= 9000 else '')
            + f'(way["natural"="coastline"]{box};way["waterway"~"^(river|canal)$"]["tunnel"!~"."]{box};'
              f'way["railway"~"^(rail|light_rail)$"]["service"!~"."]["tunnel"!~"."]{box};);out geom;')


def download(q):
    why, start = '', time.time()
    for i, url in enumerate(SERVERS * 2):                           # the free servers are often busy for a moment: ask each twice
        if i >= len(SERVERS):
            if time.time() - start > 60:
                break
            time.sleep(3)
        try:
            req = urllib.request.Request(url, urllib.parse.urlencode({'data': q}).encode(), {'User-Agent': 'street-map-engraver/1.0'})
            with urllib.request.urlopen(req, timeout=75) as f:
                d = json.load(f)
            if 'error' in d.get('remark', ''):                       # ran out of time or memory: the answer is incomplete
                raise RuntimeError(d['remark'][:120])
            return d['elements']
        except Exception as e:
            why = str(e)
    raise RuntimeError(f'the OpenStreetMap servers did not answer ({why}). Try again in a minute')


def fetch(lat, lon, r, reach=1, kind='equidistant'):
    lat, lon, r = round(float(lat), 5), round(float(lon), 5), int(r)
    reach = round(min(1.5, max(1, float(reach))), 2)
    if not (abs(lat) <= (90 if r > WORLD else 85) and abs(lon) <= 180 and 200 <= r <= MAX_RADIUS):
        raise ValueError('the place or the map radius is out of range')
    if kind not in ('equidistant', 'globe', 'equalarea', 'stereographic', 'mercator'):
        raise ValueError('unknown projection')
    path = os.path.join(CACHE, f'{lat}_{lon}_{r}' + (f'x{reach}' if reach > 1 else '') + (f'_{kind}' if r > WORLD or r > FLAT and kind != 'equidistant' else '') + '.json')
    if os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    box_r = r * reach * 1.03
    out = build(download(query(lat, lon, r, box_r)) if r <= ROADS else [], lat, lon, box_r, projection(lat, lon, kind if r > FLAT else None))
    if r > WORLD:
        out.update(world(lat, lon, box_r, kind))
    os.makedirs(CACHE, exist_ok=True)
    with open(f'{path}.{os.getpid()}.tmp', 'w', encoding='utf-8') as f:
        json.dump(out, f, separators=(',', ':'))
    os.replace(f'{path}.{os.getpid()}.tmp', path)
    try:
        for old in sorted(os.scandir(CACHE), key=lambda f: f.stat().st_mtime)[:-300]:    # keep the newest 300 answers
            os.remove(old.path)
    except OSError:
        pass                                                        # another job was tidying up too
    return out


EARTH = 6371000
EDGE = {'globe': EARTH, 'equidistant': math.pi * EARTH, 'equalarea': 2 * EARTH}        # m: where the world ends on the map (stereographic, mercator: never)


def projection(lat, lon, kind=None):
    """(lat, lon) -> metres east, south of the middle, true to scale in the middle. None = flat (streets), equidistant = true distance and direction from
    the middle, globe = seen from space (the far side ends up just outside the edge), equalarea, stereographic, mercator. Same in studios/map-sky/studio.js (fromMiddle)."""
    if not kind:
        ky = 111320
        kx = ky * math.cos(math.radians(lat))
        return lambda a, o: (((o - lon + 180) % 360 - 180) * kx, (lat - a) * ky)
    s0, c0 = math.sin(math.radians(lat)), math.cos(math.radians(lat))
    if kind == 'mercator':
        up = lambda a: math.asinh(math.tan(math.radians(max(-89.9, min(89.9, a)))))
        return lambda a, o: (math.radians(o - lon) * EARTH * c0, (up(lat) - up(a)) * EARTH * c0)          # not wrapped: see world()
    far = {'equidistant': lambda c: c, 'equalarea': lambda c: 2 * math.sin(c / 2), 'stereographic': lambda c: min(9, 2 * math.tan(min(c, 3.1) / 2)),
           'globe': lambda c: math.sin(c) if c < math.pi / 2 else 1.02}[kind]

    def project(a, o):
        a, o = math.radians(a), math.radians(o - lon)
        s, c, co = math.sin(a), math.cos(a), math.cos(o)
        x, y, z = c * math.sin(o), c0 * s - s0 * c * co, s0 * s + c0 * c * co
        h = math.hypot(x, y)
        k = EARTH * far(math.atan2(h, z)) / h if h > 1e-12 else 0
        return x * k, -y * k
    return project


def inside(rings, x, y):
    c = False
    for r in rings:
        for i in range(0, len(r), 2):
            x0, y0, x1, y1 = r[i - 2], r[i - 1], r[i], r[i + 1]
            if (y0 > y) != (y1 > y) and x < x0 + (x1 - x0) * (y - y0) / (y1 - y0):
                c = not c
    return c


def world(lat, lon, r, kind='equidistant'):
    """land and lakes = areas (as water in build), shore, borders, states = lines"""
    with open(os.path.join(HERE, 'world.json'), encoding='utf-8') as f:
        w = json.load(f)
    to, far, flat = projection(lat, lon, kind), 1e8, kind == 'mercator'
    outer = {'globe': 1.0}.get(kind, 1.5) * EARTH
    anti = ((lon + 360) % 360 - 180) * 100, -lat * 100                # the opposite side of the globe

    def line(p):
        out = []
        for i in range(0, len(p), 2):
            if i and max(abs(p[i] - p[i - 2]), abs(p[i + 1] - p[i - 1])) > 200:      # long straight edges curve on this map
                n = int(max(abs(p[i] - p[i - 2]), abs(p[i + 1] - p[i - 1])) / 100)
                out += [v for j in range(1, n) for v in to((p[i - 1] + (p[i + 1] - p[i - 1]) * j / n) / 100, (p[i - 2] + (p[i] - p[i - 2]) * j / n) / 100)]
            out += to(p[i + 1] / 100, p[i] / 100)
        if flat:
            return [round(v) for v in out]
        res = out[:2]                                                # far from the middle go round it, not straight across the map
        for i in range(2, len(out), 2):
            x0, y0, x1, y1 = out[i - 2:i + 2]
            d0, d1 = math.hypot(x0, y0), math.hypot(x1, y1)
            if d0 > outer and d1 > outer:
                a0 = math.atan2(y0, x0)
                da = (math.atan2(y1, x1) - a0 + math.pi) % (2 * math.pi) - math.pi
                n = int(abs(da) / 0.1) + 1
                for j in range(1, n):
                    d = d0 + (d1 - d0) * j / n
                    res += [d * math.cos(a0 + da * j / n), d * math.sin(a0 + da * j / n)]
            res += [x1, y1]
        return [round(v) for v in res]

    def copies(q):                                                   # mercator: the world repeats to the left and right
        w = 2 * math.pi * EARTH * math.cos(math.radians(lat))
        return [c for c in ([round(v + n * w) if i % 2 == 0 else v for i, v in enumerate(q)] for n in (-1, 0, 1)) if min(c[::2]) < r and max(c[::2]) > -r] if flat else [q]

    def areas(features):
        res = []
        for rings in features:
            a = []
            for p in rings:
                q = line(p + p[:2])
                if max(q[::2]) - min(q[::2]) > 0.012 * r or max(q[1::2]) - min(q[1::2]) > 0.012 * r:      # specks cannot be engraved
                    a.append(q)
            if a and not flat and inside(rings, *anti):                          # it covers the opposite side, so on the map it lies OUTSIDE its border
                a.append([-far, -far, far, -far, far, far, -far, far, -far, -far])
            if a and flat:
                for n in (-1, 0, 1):
                    dx = n * 2 * math.pi * EARTH * math.cos(math.radians(lat))
                    if any(min(q[::2]) + dx < r and max(q[::2]) + dx > -r for q in a):
                        res.append([[round(v + dx) if i % 2 == 0 else v for i, v in enumerate(q)] for q in a])
            elif a:
                res.append(a)
        return res

    land = areas(w['land'])
    count, edges = {}, []
    for rings in w['land']:
        for p in rings:
            q = p + p[:2]
            for i in range(0, len(q) - 2, 2):
                a, b = (q[i], q[i + 1]), (q[i + 2], q[i + 3])
                if a == b or a[1] <= -8950 and b[1] <= -8950 or abs(a[0]) >= 17999 and abs(b[0]) >= 17999:      # seam of the flat world map, not a coast
                    edges.append(None)
                    continue
                k = (a, b) if a < b else (b, a)
                count[k] = count.get(k, 0) + 1
                edges.append((k, a, b))
            edges.append(None)
    shore, borders = [], []
    for want, res in ((1, shore), (2, borders)):
        cur, done = [], set()
        for e in edges + [None]:
            if e and (count[e[0]] == 1) == (want == 1) and e[0] not in done:
                done.add(e[0])
                cur = cur or [*e[1]]
                cur += e[2]
            elif cur:
                res.append(cur)
                cur = []

    def close(ls, least):
        out = []
        for q in (c for p in ls for c in copies(line(p))):
            if any(math.hypot(q[i], q[i + 1]) < r * 1.1 for i in range(0, len(q), 2)) and (len(q) > 8 or not least) and (not least or max(q[::2]) - min(q[::2]) > least or max(q[1::2]) - min(q[1::2]) > least):
                out.append(q)
        return out
    return {'world': 1, 'edge': EDGE.get(kind, 0), 'land': land, 'water': areas(w['lakes']), 'shore': close(shore, 0.012 * r), 'borders': close(borders, 0), 'states': close([s for s in w['states']], 0) if r < 4e6 else []}


def build(elements, lat, lon, r, project):

    def line(geometry):
        return [tuple(round(v, 1) for v in project(g['lat'], g['lon'])) for g in geometry or [] if g]

    def runs(pts, area=False):
        """the parts that matter: near the map or, for an area, also everything to its left (needed to count border crossings)"""
        res, cur = [], []
        for a, b in zip(pts, pts[1:]):
            keep = min(a[1], b[1]) <= r and max(a[1], b[1]) >= -r and min(a[0], b[0]) <= r and (area or max(a[0], b[0]) >= -r)
            if keep:
                cur = cur or [*a]
                cur += b
            elif cur:
                res.append(cur)
                cur = []
        return res + [cur] if cur else res

    out = {'roads': [], 'water': [], 'parks': [], 'coast': [], 'rivers': [], 'rail': []}
    for e in elements:
        t = e.get('tags', {})
        if t.get('highway'):
            if t.get('tunnel', 'no') != 'no':
                continue
            kind, link = t['highway'].replace('_link', ''), t['highway'].endswith('_link')
            out['roads'] += [[min(4, CLASS[kind] + 2 * link), s] for s in runs(line(e.get('geometry')))]
        elif t.get('natural') == 'coastline':
            out['coast'] += runs(line(e['geometry']), True)
        elif t.get('railway'):
            out['rail'] += runs(line(e['geometry']))
        elif t.get('waterway') in ('river', 'canal') and e['type'] == 'way' and t.get('natural') != 'water':
            out['rivers'] += runs(line(e['geometry']))
        else:
            ways = [m.get('geometry') for m in e.get('members', []) if m['type'] == 'way' and m.get('role') in ('outer', 'inner', '')] if e['type'] == 'relation' else [e.get('geometry')]
            area = [s for w in ways for s in runs(line(w), True)]
            if area:
                out['water' if t.get('natural') == 'water' or t.get('waterway') else 'parks'].append(area)
    return out

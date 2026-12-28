"""run.py - the jobs the website asks for. One job per start: python run.py <job>, JSON in on stdin, JSON out on stdout.

A message in {"problem": ...} is for the owner to read; anything else that goes wrong ends with an error.
"""
import contextlib, json, os, re, sys, urllib.error, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


def maplink(d):
    """full Google Maps address of a short share link (maps.app.goo.gl/...). Only Google hosts are contacted."""
    url = str(d['url'])
    opener = urllib.request.build_opener(NoRedirect)
    for _ in range(6):
        u = urllib.parse.urlsplit(url)
        host = (u.hostname or '').lower()
        if u.scheme != 'https' or u.port or not re.fullmatch(r'(maps\.app\.goo\.gl|goo\.gl|((www|maps|consent)\.)?google\.(com|ca|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2}))', host):
            return {'problem': 'That is not a Google Maps link.'}
        if host.startswith('consent.'):
            url = urllib.parse.parse_qs(u.query).get('continue', [''])[0]
            continue
        if not host.endswith('goo.gl'):
            return {'url': url}
        try:
            with opener.open(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=10):
                return {'problem': 'The link did not lead to a place.'}
        except urllib.error.HTTPError as e:
            if e.code not in (301, 302, 303, 307, 308) or not e.headers.get('Location'):
                return {'problem': f'Google answered {e.code}.'}
            url = urllib.parse.urljoin(url, e.headers['Location'])
    return {'problem': 'The link did not lead to a place.'}


def streets(d):
    import osm
    try:
        return osm.fetch(d['lat'], d['lon'], d['radius'], d.get('reach', 1), d.get('projection') or 'equidistant')
    except (RuntimeError, ValueError) as e:
        return {'problem': str(e)[:300]}


def laser(d):
    import laser as job
    try:
        return job.make(d['svg'], d['folder'], d['glow'], d['back'], d['mirrored'])
    except job.Problem as e:
        return {'problem': str(e)}


def lamp(d):
    """cloud lamp with a name: python/lamp/name_lamp.py, a copy of the tool used on the computer"""
    import tempfile
    from xml.sax.saxutils import escape
    sys.path.insert(0, os.path.join(HERE, 'lamp'))
    import laser as job
    import name_lamp
    fonts = job.font_files()
    name = str(d['name']).strip()
    if d['font'] not in fonts:
        return {'problem': 'Choose one of the fonts.'}
    from fontTools.ttLib import TTFont
    known = TTFont(fonts[d['font']], lazy=True).getBestCmap()
    lost = sorted({c for c in name if ord(c) not in known})
    if not name or lost:
        return {'problem': f'The font {d["font"]} has no {" ".join(lost)}.' if lost else 'Enter a name.'}
    if re.search(r'[\u0590-\u08ff]', name):
        return {'problem': 'Joined scripts such as Arabic and Persian are not possible on this lamp yet.'}
    number = lambda key, lo, hi: min(hi, max(lo, float(d[key])))
    # Numbers of large, middle, small stars and dots. "sky": the stars that the owner placed by hand, or nothing.
    counts = [int(number(key, 0, most)) for key, most in (('stars', 20), ('mid', 40), ('small', 60), ('dots', 60))]
    sky = json.loads(d.get('sky') or '[]')
    if not isinstance(sky, list) or len(sky) > 180 or not all(
            isinstance(i, list) and len(i) == 5 and all(type(v) in (int, float) and abs(v) < 1000 for v in i) and i[0] in (0, 1, 2, 3) and 0.3 <= i[3] <= 8 for i in sky):
        return {'problem': 'The places of the stars could not be read. Press "New arrangement".'}
    write = name_lamp.write_svg
    name_lamp.write_svg = lambda out, w, h, title, body, mirror: write(out, w, h, escape(title), body, mirror)
    with tempfile.TemporaryDirectory() as tmp:
        argv = ['name_lamp', f'--name={name}', '--font', fonts[d['font']], '--width', str(number('width', 60, 400)), '--seed', str(int(number('seed', 0, 99999))),
                '--counts', ','.join(map(str, counts)), '--name-width', str(number('nameWidth', 0.2, 0.75)), '--name-height', str(number('nameHeight', 0.1, 0.5)),
                '--tab-w', str(number('tabw', 10, 300)), '--tab-h', str(number('tabh', 3, 60)), '--no-pdf', '--no-preview', '--outdir', tmp]
        up = {k: min(60, max(-60, float(d.get(k) or 0))) * 150 / number('width', 60, 400) for k in ('nameUp', 'moonUp')}      # mm -> design grid
        if any(up.values()):
            argv += ['--name-at', f'86,{62 - up["nameUp"]:.3f}', '--moon-at', f'29,{60 - up["moonUp"]:.3f}', '--inside']
        argv += ['--sky', json.dumps([[int(i[0]), *i[1:]] for i in sky])] if sky else []
        argv += [] if d['moon'] else ['--no-moon']
        argv += [] if d['tab'] else ['--no-tab']
        argv += ['--mirror'] if d['mirror'] else []
        sys.argv = argv
        with contextlib.redirect_stdout(sys.stderr):
            try:
                made = name_lamp.main()
            except SystemExit as e:
                if e.code:
                    return {'problem': str(e.code)}
        file = next(f for f in os.listdir(tmp) if f.endswith('.svg'))
        with open(os.path.join(tmp, file), encoding='utf-8') as f:
            return {'svg': f.read(), **made}


if __name__ == '__main__':
    sys.path.insert(0, HERE)
    jobs = {'streets': streets, 'maplink': maplink, 'laser': laser, 'lamp': lamp}
    result = jobs[sys.argv[1]](json.loads(sys.stdin.buffer.read().decode('utf-8')))
    sys.stdout.buffer.write(json.dumps(result, separators=(',', ':')).encode('utf-8'))

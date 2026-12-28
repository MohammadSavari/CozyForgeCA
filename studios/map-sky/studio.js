(function () {
  const $ = id => document.getElementById(id);
  let SKY = null;
  const MONTHS = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  const STYLE_HINT = {
    classic: 'Parchment tones, Latin constellation names, named stars, ecliptic and a degree scale.',
    technical: 'Blueprint look: altitude/azimuth and RA/Dec grids, constellation borders, ecliptic, equator, star names.',
    night: 'Dark sky with star colours and glow, plus the soft glow of the Milky Way.',
    minimal: 'Clean black on white lines and dots, easy to print.',
    laser: 'Laser artwork in millimetres: a rectangular sheet or a round disc. See Laser settings.'
  };
  let P = [{}], act = 0;                               // the places {lat, lon, name, edited}; the place boxes show P[act]
  let zone = null, nameEdited = false;                  // zone = {tz, km, label}: time zone of the nearest city

  /* ---------- init UI ---------- */
  let CITY = [];                                        // [name, region, country, lat, lon, zone, search key]
  const fold = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });
  const country = cc => { try { return countryNames.of(cc) || cc; } catch (e) { return cc; } };
  async function loadCities() {
    try {
      const j = await (await fetch('cities.json')).json();
      CITY = j.c.map(c => [c[0], c[1], country(c[2]), c[3], c[4], j.tz[c[5]]]);
    } catch (e) { CITY = SKY.cities.map(c => [c[0], '', '', c[1], c[2], c[3]]); }     // small built-in list
    CITY.forEach(c => c.push(fold(c[0]), fold(c[0] + ' ' + c[1] + ' ' + c[2])));
  }
  const label = c => [c[0], c[1] !== c[0] ? c[1] : '', c[2]].filter(Boolean).join(', ');
  function searchCity(q) {                              // CITY is sorted by size, so the biggest match comes first
    const w = fold(q); if (!w) return [];
    const words = w.split(' '), exact = [], starts = [], rest = [];
    for (const c of CITY) {
      if (c[6] === w) exact.push(c);
      else if (c[6].startsWith(w)) { if (starts.length < 12) starts.push(c); }
      else if (rest.length < 12 && c[6].startsWith(words[0]) && words.every(x => (' ' + c[7]).includes(' ' + x))) rest.push(c);
    }
    return [...exact, ...starts, ...rest].slice(0, 12);
  }
  function findZone() {
    const lat = +$('lat').value, lon = +$('lon').value, r = Math.PI / 180, k = Math.cos(lat * r); let best = null, bd = 9;
    const v = [k * Math.cos(lon * r), k * Math.sin(lon * r), Math.sin(lat * r)];
    for (const c of CITY) {
      if (Math.abs(c[3] - lat) * r > bd) continue;
      const q = Math.cos(c[3] * r), d = Math.hypot(q * Math.cos(c[4] * r) - v[0], q * Math.sin(c[4] * r) - v[1], Math.sin(c[3] * r) - v[2]);
      if (d < bd) { bd = d; best = c; }
    }
    zone = best && { tz: best[5], km: bd * 6371, label: label(best) };
    $('near').textContent = zone ? (zone.km < 1 ? 'At ' : Math.round(zone.km) + ' km from ') + zone.label + '. Time zone: ' + zone.tz.replace(/_/g, ' ') + (zone.km > 100 ? ' (far from any city: check it, or set the UTC offset yourself)' : '') : '';
  }
  function setPlace(lat, lon, name, picked) {                   // name '' = unknown: never keep the name of a different city
    if (lat != null) { $('lat').value = (+lat).toFixed(5).replace(/0$/, ''); $('lon').value = (+lon).toFixed(5).replace(/0$/, ''); }
    if (!nameEdited) $('pname').value = name || '';
    findZone(); showPin(!picked); schedule();
  }
  const okLL = (a, b) => isFinite(a) && isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : null;
  function parsePlace(t) {                              // Google Maps address, decimal pair or 45°25'17.4"N 75°41'49.9"W -> {ll, name}
    t = t.trim(); let u = t; try { u = decodeURIComponent(t); } catch (e) { /* keep as typed */ }
    if (/^https?:/i.test(t)) {
      const nm = u.match(/\/place\/([^/@]+)/), name = nm && !/^[-\d.,\s+°'"NSEW]+$/.test(nm[1]) ? nm[1].replace(/\+/g, ' ').split(',')[0].trim() : '';
      const pin = [...u.matchAll(/!3d(-?[\d.]+)!4d(-?[\d.]+)/g)].pop() || u.match(/[?&](?:q|query|ll|center|destination)=(?:loc:)?\s*(-?\d+(?:\.\d+)?),[\s+]*(-?\d+(?:\.\d+)?)/)
        || u.match(/\/(?:place|search)\/(-?\d+\.\d+),[\s+]*(-?\d+\.\d+)/) || u.match(/@(-?[\d.]+),(-?[\d.]+)/);
      return pin ? { ll: okLL(+pin[1], +pin[2]), name } : { ll: null, name };
    }
    const dms = [...t.matchAll(/(\d+(?:\.\d+)?)\s*°\s*(?:(\d+(?:\.\d+)?)\s*['′’]\s*)?(?:(\d+(?:\.\d+)?)\s*["″”]\s*)?([NSEW])/gi)];
    if (dms.length === 2) {
      const val = m => (+m[1] + (+m[2] || 0) / 60 + (+m[3] || 0) / 3600) * (/[SW]/i.test(m[4]) ? -1 : 1), a = dms.find(m => /[NS]/i.test(m[4])), b = dms.find(m => /[EW]/i.test(m[4]));
      return { ll: a && b ? okLL(val(a), val(b)) : null, name: '' };
    }
    const d = t.match(/^\(?\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*\)?$/);
    return { ll: d ? okLL(+d[1], +d[2]) : null, name: '' };
  }
  let gmapRun = 0;
  async function readGmap() {
    const run = ++gmapRun, msg = $('gmapMsg'); let t = $('gmap').value.trim(); if (!t) { msg.textContent = ''; return; }
    if (/^https:\/\/(maps\.app\.goo\.gl|goo\.gl)\//i.test(t)) {
      msg.textContent = 'Opening the link…';
      try {
        const r = await fetch('/api/studio/maplink', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: t }) }), j = await r.json();
        if (run !== gmapRun) return; if (!r.ok) throw new Error(j.error); t = j.url;
      } catch (e) { if (run === gmapRun) msg.textContent = 'Could not open that short link. Copy the coordinates from Google Maps instead.'; return; }
    }
    const p = parsePlace(t);
    if (!p.ll) { msg.textContent = 'No coordinates found in that. In Google Maps, right-click the spot, click the coordinates to copy them, and paste them here.'; return; }
    $('place').value = ''; setPlace(p.ll[0], p.ll[1], p.name); msg.textContent = 'Location set to ' + p.ll[0].toFixed(5) + ', ' + p.ll[1].toFixed(5) + '.';
  }
  /* map to look around and place the pin (Leaflet + OpenStreetMap tiles) */
  let PICK = null;
  function startPick() {
    if (!window.L) { $('pick').textContent = 'The map needs an internet connection. Refresh the page to try again.'; return; }
    const ll = [+$('lat').value, +$('lon').value], map = L.map('pick', { worldCopyJump: true }).setView(ll, 14);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(map);
    const icon = i => L.divIcon({ className: 'heartpin', iconSize: [34, 48], iconAnchor: [17, 48], html: '<svg viewBox="0 0 34 48" width="34" height="48"><path d="M17 48C14 38 1 28 1 17a16 16 0 0 1 32 0C33 28 20 38 17 48Z" fill="#e5304f" stroke="#fff"/>' + (pinShapeOf(i) ? '<path d="' + StreetMap.symbol(pinShapeOf(i), 17, 17, 11.5) + '" fill="#fff"/>' : '<path d="M17 26C9 20 8 16 9.500 12.800c1.700-3.200 6-2.800 7.500.6 1.500-3.400 5.800-3.800 7.500-.6C26 16 25 20 17 26Z" fill="#fff"/>') + '</svg>' });
    const mk = i => L.marker(ll, { icon: icon(i), draggable: true, title: 'Drag me' }), rg = () => L.polygon([ll], { color: '#e5304f', weight: 2, fillOpacity: 0.06, interactive: false });
    PICK = { map, pins: [mk(0).addTo(map), mk(1)], rings: [rg(), rg()], icon };
    const put = p => { p = p.wrap(); $('place').value = ''; $('gmap').value = ''; $('gmapMsg').textContent = ''; setPlace(p.lat, p.lng, '', true); };
    map.on('click', e => put(e.latlng));
    PICK.pins.forEach((pin, i) => {
      pin.on('dragstart', () => goPlace(i, false)); pin.on('click', () => goPlace(i, false)); pin.on('dragend', () => put(pin.getLatLng()));
      pin.on('drag', () => { const p = pin.getLatLng().wrap(); $('lat').value = p.lat.toFixed(5); $('lon').value = p.lng.toFixed(5); showPin(false, i); });
    });
  }
  function pinIcon() {
    [['pinEmoBtn', '☺ Pin emoji: '], ['pinEmoBtn2', '☺ Pin emoji of place 2: ']].forEach(([id, t], i) => { $(id).textContent = t + pinEmo[i] + '  Change…'; });
    if (PICK) PICK.pins.forEach((m, i) => m.setIcon(PICK.icon(i)));
  }
  const engraved = m => { const ky = 111320, kx = ky * Math.cos(m.lat * Math.PI / 180); return StreetMap.area(mapShape(), m.radius, m.turn).map(([x, y]) => [m.lat - y / ky, m.lon + x / kx]); };
  function showPin(move, dragged) {                     // move = also bring the active place (and its engraved area) into view
    if (!PICK || !okLL(+$('lat').value, +$('lon').value) || Math.abs(+$('lat').value) > 85) return;
    const maps = plan().maps, two = isMap() && P.length > 1;
    PICK.pins.forEach((m, i) => { if (i && !two) { m.remove(); return; } if (i !== dragged) m.setLatLng([P[i].lat, P[i].lon]); m.addTo(PICK.map); });
    PICK.rings.forEach((g, i) => { if (isMap() && maps[i] && maps[i].radius < 1e6) g.setLatLngs(engraved(maps[i])).addTo(PICK.map); else g.remove(); });
    if (move) { if (isMap() && maps[0].radius >= 1e6) PICK.map.fitBounds(P.map(p => [p.lat, p.lon]), { padding: [40, 40] }); else if (isMap()) PICK.map.fitBounds(PICK.rings[maps.length > 1 ? act : 0].getBounds()); else PICK.map.setView([P[act].lat, P[act].lon]); }
  }
  const TURN = ['mturn', 'mturn1'], turnOf = i => { const v = +$('mdeg' + i).value || 0; return Math.round((Math.abs(v) <= 180 ? v : ((v + 180) % 360 + 360) % 360 - 180) * 10) / 10; };        // degrees clockwise, one decimal; the box counts, the slider follows
  /* two places: the boxes above belong to the active one */
  function keep() { P[act] = { lat: +$('lat').value, lon: +$('lon').value, name: $('pname').value.trim(), edited: nameEdited }; }
  function goPlace(i, move) {
    if (i !== act) {
      keep(); act = i; const p = P[i]; $('lat').value = p.lat; $('lon').value = p.lon; $('pname').value = p.name; nameEdited = p.edited;
      $('place').value = ''; $('gmap').value = ''; $('gmapMsg').textContent = ''; hits = []; listCities(); findZone();
    }
    tabs(); if (move) showPin(true); schedule();
  }
  function tabs() {
    const two = P.length > 1; $('tab1').textContent = two ? 'Place 2' : '+ Add a second place'; $('drop2').classList.toggle('hide', !two); $('twoOpts').classList.toggle('hide', !two);
    [0, 1].forEach(i => { $('tab' + i).style.borderColor = two && act === i ? 'var(--acc)' : ''; $('tab' + i).setAttribute('aria-pressed', two && act === i); });
    $('tabMsg').textContent = two ? 'You are setting place ' + (act + 1) + ': the search, link, map click and name below belong to it.' : '';
  }
  function plan() { const p = places(); p.maps.forEach((m, i) => { m.turn = turnOf(i); }); return p; }
  const metres = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h))); };
  const PROJ = { equidistant: 'azimuthal equidistant', globe: 'orthographic (globe)', mercator: 'Mercator', equalarea: 'Lambert azimuthal equal-area', stereographic: 'stereographic' };
  const merc = a => Math.asinh(Math.tan(a * Math.PI / 180)), rho = { equidistant: c => c, globe: c => c < Math.PI / 2 ? Math.sin(c) : 1, equalarea: c => 2 * Math.sin(c / 2), stereographic: c => 2 * Math.tan(Math.min(c, 3.1) / 2) };
  function fromMiddle(lat, lon, p, kind) {              // metres east / south of the middle (same as projection() in osm.py)
    if (kind === 'mercator') { const q = 6371000 * Math.cos(lat * Math.PI / 180); return { x: (((p.lon - lon + 540) % 360) - 180) * Math.PI / 180 * q, y: (merc(lat) - merc(p.lat)) * q }; }
    const r = Math.PI / 180, o = (p.lon - lon) * r, s0 = Math.sin(lat * r), c0 = Math.cos(lat * r), s = Math.sin(p.lat * r), c = Math.cos(p.lat * r), x = c * Math.sin(o), y = c0 * s - s0 * c * Math.cos(o), h = Math.hypot(x, y), k = h > 1e-12 ? 6371000 * rho[kind](Math.atan2(h, s0 * s + c0 * c * Math.cos(o))) / h : 0;
    return { x: x * k, y: -y * k };
  }
  /* which maps are engraved: [{lat, lon, radius, pins: [{x, y} metres east / south of its middle]}] */
  function places() {
    keep(); const radius = +$('mrad').value;
    if (!isMap() || P.length < 2) return { maps: [{ lat: P[0].lat, lon: P[0].lon, radius, pins: [{ x: 0, y: 0 }] }], m: 0 };
    const [a, b] = P, m = metres(a, b), ky = 111320, dl = ((b.lon - a.lon + 540) % 360) - 180, dx = dl * ky * Math.cos((a.lat + b.lat) / 2 * Math.PI / 180), dy = (a.lat - b.lat) * ky;
    const fit = Math.max(radius, m / 2 / StreetMap.half(mapShape())), step = 10 ** Math.floor(Math.log10(fit)) / 20, way = $('mtwo').value, one = way === 'one' || way === 'auto' && Math.ceil(fit / step) * step <= 4000, zoom = 100 / +$('mzoom').value, tidy = v => { const s = 10 ** Math.floor(Math.log10(v)) / 20; return Math.ceil(v / s - 1e-9) * s; }, need = tidy(fit * zoom);
    if (one && need > 15000) {                           // wide map in the chosen projection (osm.py), its middle half way between the places
      const kind = $('mproj').value, r = Math.PI / 180, v = p => [Math.cos(p.lat * r) * Math.cos(p.lon * r), Math.cos(p.lat * r) * Math.sin(p.lon * r), Math.sin(p.lat * r)], A = v(a), B = v(b); let c = A.map((x, i) => x + B[i]);
      if (Math.hypot(...c) < 0.02) c = [-A[1], A[0], 0.01];       // opposite sides of the globe: any middle will do
      const n = Math.hypot(...c), flat = kind === 'mercator', lat = +(flat ? Math.atan(Math.sinh((merc(a.lat) + merc(b.lat)) / 2)) / r : Math.asin(c[2] / n) / r).toFixed(5), lon = +(flat ? ((a.lon + dl / 2 + 540) % 360) - 180 : Math.atan2(c[1], c[0]) / r).toFixed(5);
      const pins = [a, b].map(p => fromMiddle(lat, lon, p, kind)), far = Math.max(...pins.map(p => Math.hypot(p.x, p.y))) / StreetMap.half(mapShape()), whole = kind === 'globe' && m > 3e6, fits = whole ? Math.max(6.5e6, far / 1.25) : Math.max(radius, far);        // far apart on the globe: show all of it
      const most = Math.max(fits, { equidistant: 2.1e7, globe: 1.1e7, equalarea: 1.35e7, stereographic: 2.8e7, mercator: 2e7 * Math.cos(lat * r) }[kind]);      // zoomed out no further than the whole world
      return { maps: [{ lat, lon, radius: Math.max(15050, Math.min(3e7, tidy(Math.max(far / 1.3, Math.min(most, fits * zoom))))), projection: kind, pins }], m };
    }
    if (one) return { maps: [{ lat: (a.lat + b.lat) / 2, lon: a.lon + dl / 2, radius: need, pins: [{ x: -dx / 2, y: -dy / 2 }, { x: dx / 2, y: dy / 2 }] }], m };
    return { maps: P.map(p => ({ lat: p.lat, lon: p.lon, radius, pins: [{ x: 0, y: 0 }] })), m };
  }
  let hits = [], hit = -1;
  function listCities() {
    const box = $('cityList'); box.innerHTML = '';
    hits.forEach((c, i) => {
      const b = document.createElement('button'), s = document.createElement('small'); b.type = 'button'; b.setAttribute('role', 'option'); b.className = i === hit ? 'on' : '';
      b.textContent = c[0] + ' '; s.textContent = label(c).slice(c[0].length + 2); b.appendChild(s); b.onmousedown = e => { e.preventDefault(); pickCity(c); }; box.appendChild(b);
    });
    box.classList.toggle('hide', !hits.length); $('place').setAttribute('aria-expanded', !!hits.length);
  }
  function pickCity(c) { $('place').value = label(c); $('gmap').value = ''; $('gmapMsg').textContent = ''; hits = []; listCities(); setPlace(c[3], c[4], c[0]); }
  /* the fonts of this site: fonts/fonts.json, { group: { name: file } } */
  let FONTS = {};
  const FONT = 'Crimson Text';
  const EMOJI = {
    'Love': '❤♡💕💖💗💘💝💞💓💔💋💌💍💏💑💐',
    'Sky': '★☆✦✧✨🌟💫🛸🌠☀🌙🌛🌕🌍🌎🌌🚀🔭☁⚡❄🌈',
    'Celebrate': '🎂🎉🎊🎁🎈🎄🎓🏆👑🍾🥂🍷☕🎵🎶🎸',
    'Nature': '🌹🌸🌺🌻🌷🍀🍁🌿🌲🌴🌊🔥🦋🐾🐱🐶🐻🐼🦊🐦🐢🐬🐝',
    'People & places': '😀😊😍😘😎😂🥰🥳🤩🤗😇👶👪👫👣🙏👍✌🏠⛪🗼✈🚗🚲⛵⚓⛰📍📷♾☮☯∞'
  };
  let emoji = null, emojiReady = null, emoTarget = 'ptitle', pinEmo = ['❤', '❤'], pinNo = 0;                    // pinNo = the pin the keyboard writes to
  const pinShapeOf = i => pinEmo[i] !== '❤' && emoji && emoji[pinEmo[i]] ? emoji[pinEmo[i]][0] : null;      // null = the drawn heart
  const forPin = () => $('emoBox').parentNode === $('pinEmoSlot');
  const EMO_FIELDS = ['ptitle', 'pline2', 'caption'];
  function showEmoji(group) {
    $('emoTabs').innerHTML = ''; $('emoKeys').innerHTML = '';
    for (const g in EMOJI) { const b = document.createElement('button'); b.type = 'button'; b.textContent = g; b.className = g === group ? 'on' : ''; b.onclick = () => showEmoji(g); $('emoTabs').appendChild(b); }
    for (const ch of Array.from(EMOJI[group])) {
      if (!emoji[ch]) continue;
      const [d, w] = emoji[ch], b = document.createElement('button'); b.type = 'button'; b.title = ch; b.setAttribute('aria-label', ch);
      b.innerHTML = '<svg viewBox="' + (w / 2 - 0.65) + ' -1 1.3 1.3"><path d="' + d + '"/></svg>';
      b.onmousedown = e => e.preventDefault();          // keep the cursor in the text box
      b.onclick = () => {
        if (forPin()) { pinEmo[pinNo] = ch; pinIcon(); schedule(); return; }
        const f = $(emoTarget), a = f.selectionStart == null ? f.value.length : f.selectionStart, z = f.selectionEnd == null ? a : f.selectionEnd;
        if (f.maxLength > 0 && f.value.length - (z - a) + ch.length > f.maxLength) return;
        f.setRangeText(ch, a, z, 'end'); f.dispatchEvent(new Event('input'));
      };
      $('emoKeys').appendChild(b);
    }
  }
  async function loadEmoji() {
    try { const r = await fetch('emoji.json'), j = await r.json(); if (!r.ok) throw new Error(j.error); emoji = j; schedule(); }
    catch (e) { emoji = null; }
  }
  function loadFonts() {
    const list = Object.entries(FONTS).map(([g, fs]) => '<optgroup label="' + g.replace('&', '&amp;') + '">' + Object.keys(fs).map(f => '<option value="' + f + '" style="font-family:\'' + f + '\';font-size:18px">' + f + '</option>').join('') + '</optgroup>').join('');
    $('pfont').innerHTML = list; $('pfont').value = FONT;
    $('pfont2').innerHTML = '<option value="">Same as message</option>' + list;
    $('fontReset').onclick = () => { $('pfont').value = FONT; $('pfont2').value = ''; ['psize', 'psize2'].forEach(id => { $(id).value = 100; }); schedule(); };
  }
  const mapShape = () => document.querySelector('input[name=mshape]:checked').value;
  let LEAST = {};                                        // font -> { min: smallest readable size in mm, why } (font_limits.py)
  const least = f => (LEAST[f] || { min: 4 }).min;
  const isMap = () => $('art-map').checked;
  /* streets around the place, from the server. STREETS always belongs to one place and radius: an old map is never shown for a new place */
  let STREETS = {}, mapWant = '', mapTimer = null;     // 'lat,lon,radius,reach' -> streets
  const mapKey = m => [m.lat.toFixed(5), m.lon.toFixed(5), m.radius, StreetMap.reach(mapShape()), m.projection || ''].join(',');
  function streets(maps) {                              // null = still loading
    const keys = maps.map(mapKey); if (keys.every(k => STREETS[k])) return keys.map(k => STREETS[k]);
    const want = keys.join('|'); if (mapWant !== want) { mapWant = want; clearTimeout(mapTimer); mapTimer = setTimeout(() => loadStreets(want), 500); }
    return null;
  }
  async function loadStreets(want) {
    try {
      for (const key of want.split('|')) {
        if (STREETS[key]) continue; const [lat, lon, radius, reach] = key.split(',').map(Number), projection = key.split(',')[4] || undefined;
        const r = await fetch('/api/studio/streets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lat, lon, radius, reach, projection }) });
        if (!(r.headers.get('content-type') || '').includes('json')) throw new Error('please sign in again');
        const j = await r.json(); if (!r.ok) throw new Error(j.error); STREETS[key] = j; if (want !== mapWant) return;
      }
      mapWant = ''; mapProblem = ''; draw();
    } catch (e) {
      if (want !== mapWant) return; mapWant = '';         // the next change tries again
      if (!isMap()) return; mapProblem = e.message;
      $('chart').innerHTML = '<div id="loading"></div>'; $('loading').textContent = 'No map: ' + (e instanceof TypeError ? 'the site could not be reached' : e.message) + '. ';
      const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Try again'; b.onclick = draw; $('loading').appendChild(b);
    }
  }
  const isPanel = () => document.querySelector('input[name=style]:checked').value === 'laser';
  const ctx = document.createElement('canvas').getContext('2d');
  const measure = (t, font) => { ctx.font = '100px "' + font + '"'; return ctx.measureText(t).width / 100; };
  const render = S => S.panel ? Sky.renderPanel(S, SKY) : Sky.render(S, SKY);
  function applyStyleDefaults() {
    const name = document.querySelector('input[name=style]:checked').value, th = Sky.THEMES[name];
    document.querySelectorAll('[data-l]').forEach(cb => cb.checked = !!th.defaults[cb.dataset.l]);
    $('styleHint').textContent = STYLE_HINT[name];
    $('laserBox').classList.toggle('hide', name !== 'laser');
    $('chart').classList.toggle('light', name === 'laser');
    if (isPanel()) { document.querySelector('[data-l=altaz]').checked = false; }
    $('maglim').value = isPanel() ? 5 : 6; $('maglimv').textContent = (+$('maglim').value).toFixed(1);   // fewer faint stars = clearer engraving
    if (name === 'laser') $('laserBox').open = true;
    $('snm').value = name === 'technical' ? 3.2 : 2.5; $('snmv').textContent = $('snm').value;
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function offsetStr(min) { const s = min < 0 ? '-' : '+', a = Math.abs(min), h = Math.floor(a / 60), m = a % 60; return 'UTC' + s + h + (m ? ':' + pad(m) : ''); }
  // Persian and Arabic letters are only in Amiri. Said here, so that the picture and the laser file use the same font.
  const fontFor = (id, font) => /[\u0600-\u06ff\u0750-\u077f]/.test($(id).value + (id === 'caption' ? $('pname').value : '')) ? 'Amiri' : font;
  function readState() {
    const [y, mo, d] = ($('date').value || '1999-08-29').split('-').map(Number);
    const [hh, mi] = ($('time').value || '22:00').split(':').map(Number);
    const lat = +$('lat').value, lon = +$('lon').value;
    let offMin, tzNote;
    if ($('tzmode').value === 'auto' && zone) {
      offMin = Sky.tzOffsetMin(zone.tz, y, mo, d, hh, mi); tzNote = zone.tz.replace(/_/g, ' ') + ' → ' + offsetStr(offMin);
    } else if ($('tzmode').value === 'auto') {
      offMin = -new Date(Sky.utcMs(y, mo, d, hh, mi)).getTimezoneOffset();
      tzNote = 'Time zone unknown: using this computer\'s zone, ' + offsetStr(offMin) + '. Switch to manual to set it.';
    } else { offMin = Math.round(+$('tzoff').value * 60); tzNote = 'Manual ' + offsetStr(offMin); }
    $('tzinfo').textContent = tzNote;
    const jd = Sky.jdFromMs(Sky.utcMs(y, mo, d, hh, mi) - offMin * 60000);
    const disc = $('shape').value === 'disc', layers = {}; document.querySelectorAll('[data-l]').forEach(cb => layers[cb.dataset.l] = cb.checked);
    const place = $('pname').value.trim(), fl = Math.abs(lat).toFixed(2) + '°' + (lat >= 0 ? 'N' : 'S'), fo = Math.abs(lon).toFixed(2) + '°' + (lon >= 0 ? 'E' : 'W');
    const auto = (place ? place + ' · ' : '') + fl + ' ' + fo + ' · ' + d + ' ' + MONTHS[mo - 1] + ' ' + y + ' · ' + pad(hh) + ':' + pad(mi) + ' ' + offsetStr(offMin);
    const date = d + ' ' + MONTHS[mo - 1] + ' ' + y, todo = isMap() ? plan() : null, got = todo && streets(todo.maps), street = todo ? { data: got, two: P.length > 1, km: todo.m / 1000,
      maps: todo.maps.map((m, i) => Object.assign({}, m, { data: got && got[i], pins: m.pins.map((p, j) => { const n = todo.maps.length > 1 ? i : j; return Object.assign({ kind: $(n ? 'mpin2' : 'mpin').value, emoji: pinShapeOf(n) }, p); }) })), shape: mapShape(), turn: todo.maps[0].turn, line: { kind: $('mlk').value, style: $('mls').value, width: +$('mlw').value, mid: $('mlm').value, flip: $('mlf').checked }, north: isNaN($('mnorth').value) ? $('mnorth').value : +$('mnorth').value, radius: todo.maps[0].radius, water: $('mwater').value, pin: $('mpin').value, pinSize: +$('mpins').value,
      width: +$('mwidth').value / 100, small: $('msmall').checked, parks: $('mparks').checked, rail: $('mrail').checked } : null;
    let autoMap = (place ? place + ' · ' : '') + fl + ' ' + fo + ($('mdate').checked ? ' · ' + date : '');
    if (street && P.length > 1) {                       // two places: names (or coordinates) and the distance
      const ll = p => Math.abs(p.lat).toFixed(2) + '°' + (p.lat >= 0 ? 'N' : 'S') + ' ' + Math.abs(p.lon).toFixed(2) + '°' + (p.lon >= 0 ? 'E' : 'W'), km = street.km;
      autoMap = P.map(p => p.name || ll(p)).join(' – ') + ($('mkm').checked ? ' · ' + (km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString('en-US')) + ' km' : '') + ($('mdate').checked ? ' · ' + date : '');
    }
    return {
      street, capitals: $('pcaps').checked,
      theme: document.querySelector('input[name=style]:checked').value, lat, lon, jd, mode: $('mode').value, proj: $('proj').value, limit: +$('limit').value,
      layers, maglim: +$('maglim').value, starNameMag: +$('snm').value, caption: $('caption').value.trim() || (street ? autoMap : auto),
      diameter: +$('diam').value || 140, mirror: $('mirror').checked,
      emoji,
      panel: isPanel() ? { w: Math.max(50, +$('pw').value || 150), h: Math.max(50, +$('ph').value || 200), map: +$('pmap').value || 138, margin: 6, cut: disc || $('pcut').checked,
        disc: disc ? { d: Math.max(30, +$('diam').value || 140), tab: $('tab').checked, tabW: +$('tabw').value || 70, tabH: +$('tabh').value || 16, pos: { title: $('dpos1').value, line2: $('dpos2').value, caption: $('dpos3').value }, ang: { title: +$('dang1').value, line2: +$('dang2').value, caption: +$('dang3').value } } : null,
        move: Object.fromEntries(Object.entries(PARTS).map(([key, id]) => [key, +$(id).value || 0])),
        finished: $('pfinished').checked, title: $('ptitle').value.trim(), line2: $('pline2').value.trim(), font: fontFor('ptitle', $('pfont').value), font2: fontFor('pline2', $('pfont2').value || $('pfont').value), capFont: fontFor('caption', 'Lato'), size: +$('psize').value / 100, size2: +$('psize2').value / 100, measure, least: $('readable').checked ? Object.fromEntries(Object.keys(LEAST).map(f => [f, least(f)])) : null } : null
    };
  }
  /* ---------- moving parts up and down ---------- */
  const PARTS = { map: 'mvmap', title: 'mv1', line2: 'mv2', caption: 'mv3' };
  const partName = key => ({ map: isMap() ? 'Map' : 'Sky', title: 'Message', line2: 'Second line', caption: 'Place & date' })[key];
  let layout = null;                                   // moves, boxes and touching of the last drawing
  function moveRows() {
    const row = (name, id) => '<div class="move" id="' + id + 'w"><b></b><button type="button" class="sec" data-by="1" aria-label="' + name + ': up">▲</button><button type="button" class="sec" data-by="-1" aria-label="' + name + ': down">▼</button>'
      + (id === 'mvall' ? '' : '<input type="number" id="' + id + '" step="0.5" value="0" aria-label="' + name + ': millimetres up"><span>mm</span>') + '</div>';
    $('moveRows').innerHTML = row('Everything', 'mvall') + Object.entries(PARTS).map(([key, id]) => row(partName(key), id)).join('');
    $('mvallw').querySelector('b').textContent = 'Everything';
    $('mvallw').querySelectorAll('button').forEach(b => { b.onclick = () => {
      if (!layout) return; const all = Object.keys(layout.moves), up = +b.dataset.by > 0;
      const by = Math.min(1, ...all.map(key => layout.moves[key][up ? 'up' : 'down']));                  // together, so all stop when the first one is at the edge
      all.forEach(key => { $(PARTS[key]).value = +(+$(PARTS[key]).value + (up ? by : -by)).toFixed(1); }); draw();
    }; });
    for (const id of Object.values(PARTS)) {
      $(id).addEventListener('input', schedule); $(id).addEventListener('change', () => { draw(); showMoves(true); });
      $(id + 'w').querySelectorAll('button').forEach(b => { b.onclick = () => { $(id).value = +(+$(id).value + +b.dataset.by).toFixed(1); draw(); showMoves(true); }; });
    }
    $('moveReset').onclick = () => { for (const id of Object.values(PARTS)) $(id).value = 0; draw(); };
    // dragging in the picture: the text under the mouse, or else the map
    let drag = null;
    $('chart').addEventListener('pointerdown', e => {
      const svg = $('chart').querySelector('svg'); if (e.pointerType === 'touch' || e.button || !svg || !layout || !isPanel()) return;      // a finger scrolls the page
      const m = svg.getScreenCTM(), y = (e.clientY - m.f) / m.d, off = Math.abs((e.clientX - m.e) / m.a - layout.width / 2);
      const hit = Object.keys(layout.boxes).filter(key => y > layout.boxes[key][0] - 1 && y < layout.boxes[key][1] + 1 && off < layout.boxes[key][2] + 2);
      const key = hit.find(k => k !== 'map') || hit[0]; if (!key) return;
      e.preventDefault(); drag = { key, y: e.clientY, mm: 1 / m.d, from: layout.moves[key].by }; $('chart').setPointerCapture(e.pointerId);
    });
    $('chart').addEventListener('pointermove', e => { if (drag) { $(PARTS[drag.key]).value = Math.round((drag.from - (e.clientY - drag.y) * drag.mm) * 2) / 2; schedule(); } });
    for (const end of ['pointerup', 'pointercancel']) $('chart').addEventListener(end, () => { if (!drag) return; drag = null; draw(); showMoves(true); });
  }
  const touchText = () => layout ? layout.touching.map(([a, b]) => partName(a) + ' and ' + partName(b).toLowerCase()).join(', ') : '';
  // "fix": the numbers become what was really possible
  function showMoves(fix) {
    if (!layout) return;
    for (const [key, id] of Object.entries(PARTS)) {
      const m = layout.moves[key]; $(id + 'w').classList.toggle('hide', !m); $(id + 'w').querySelector('b').textContent = partName(key);
      if (m && fix) $(id).value = +m.by.toFixed(1);
    }
    $('mvallw').classList.toggle('hide', $('shape').value === 'disc');
    $('moveMsg').textContent = (touchText() ? 'On top of each other: ' + touchText() + '. ' : '')
      + ($('shape').value === 'disc' ? 'On a disc, the picture gets smaller when it is moved, and curved texts stay on the edge.' : 'Leave room at the bottom for the part that goes into the stand.');
    $('moveMsg').style.color = touchText() ? 'var(--acc2)' : '';
  }
  let timer = null, waitingForMap = false, mapProblem = '';
  function schedule() { clearTimeout(timer); timer = setTimeout(draw, 70); }
  function draw() {
    layout = null;                                     // until there is a drawing: a map may still be loading
    if (!SKY) return;
    const S = readState();
    if (!isFinite(S.lat) || !isFinite(S.lon) || !isFinite(S.jd)) { $('info').textContent = 'Enter a valid latitude, longitude, date and time.'; return; }
    const waiting = !!S.street && !S.street.data; waitingForMap = waiting;
    if (waiting) { $('info').textContent = ''; $('chart').innerHTML = '<div id="loading">Loading the streets from OpenStreetMap…</div>'; return; }
    $('limitWrap').classList.toggle('hide', S.mode !== 'polar');
    const r = render(S);
    layout = S.panel ? { moves: r.info.moves, boxes: r.info.boxes, touching: r.info.touching, width: r.info.width } : null; showMoves(false); $('chart').classList.toggle('canDrag', !!layout);
    const bad = S.theme === 'laser' ? [...new Set(EMO_FIELDS.flatMap(id => Array.from(Sky.cleanEmoji($(id).value)).filter(ch => Sky.isEmoji(ch) && !(emoji && emoji[ch]))))] : [];
    $('emoWarn').textContent = bad.length ? 'No engraving shape for ' + bad.join(' ') + ', so it is left out. Pick one from the emoji keyboard.' : '';
    $('chart').classList.toggle('panel', !!S.panel);
    if (S.panel) [['psize', 'title'], ['psize2', 'line2']].forEach(([id, key]) => { const mm = r.info.text[key]; $(id + 'v').textContent = $(id).value + '%' + (mm ? ' · ' + mm.toFixed(1) + ' mm' : ''); });
    if (S.panel) {
      const f = { title: S.panel.font, line2: S.panel.font2, caption: 'Lato' }, nm = { title: 'Message', line2: 'Second line', caption: 'Place text' }, t = r.info.text;
      const low = Object.keys(nm).filter(key => t[key] && t[key] < least(f[key]) - 0.05).map(key => nm[key] + ' ' + t[key].toFixed(1) + ' mm (needs ' + least(f[key]).toFixed(1) + ')');
      $('readMsg').textContent = 'Smallest readable size: ' + f.title + ' ' + least(f.title).toFixed(1) + ' mm' + (f.line2 !== f.title ? ', ' + f.line2 + ' ' + least(f.line2).toFixed(1) + ' mm' : '') + ', place text 4.0 mm.'
        + (low.length ? ' Too small now: ' + low.join(', ') + '. ' + (S.panel.least ? 'There is no room to enlarge: shorten the text, move it or choose a bolder font.' : 'Tick the box above.') : '');
      $('readMsg').style.color = low.length ? 'var(--acc2)' : '';
    }
    ['pfont', 'pfont2'].forEach(id => { $(id).style.fontFamily = $(id).value ? "'" + $(id).value + "'" : ''; });
    const disc = $('shape').value === 'disc';
['panelOpts', 'pcutL'].forEach(id => $(id).classList.toggle('hide', disc)); $('discOpts').classList.toggle('hide', !disc);
    [1, 2, 3].forEach(i => { const a = +$('dang' + i).value; $('dang' + i + 'w').classList.toggle('hide', !disc || $('dpos' + i).value !== 'ring'); $('dang' + i + 'v').textContent = a + '° (' + (Math.round(a / 30) % 12 || 12) + " o'clock)"; });
    if (disc && S.panel) $('discInfo').textContent = 'Cut size ' + r.info.width + ' x ' + r.info.height + ' mm.' + (r.info.tab ? ' The tab is ' + (+r.info.tab.w.toFixed(1)) + ' mm wide' + (r.info.tab.w < +$('tabw').value ? ' (reduced: the disc is too small for more)' : '') + '; check it against your stand slot.' : '')
      + (r.info.moved.some(m => m.why === 'notab') ? ' The neck needs the tab, so that text is below the map.' : '') + (r.info.moved.some(m => m.why === 'joined') ? ' Joined letters (Persian, Arabic) cannot be bent, so that text is below the map.' : '')
;
    $('chart').innerHTML = r.svg;
    const uses = ['mpin', 'mpin2'].map((id, i) => ['pin', 'emoji'].includes($(id).value) && (!i || P.length > 1));
    $('pinEmoRow').classList.toggle('hide', !uses.some(Boolean)); $('pinEmoBtn').classList.toggle('hide', !uses[0]); $('pinEmoBtn2').classList.toggle('hide', !uses[1]); $('pinEmo0').classList.toggle('hide', !uses.some((u, i) => u && pinEmo[i] !== '❤'));
    $('mwidthv').textContent = $('mwidth').value + '%';
    if (S.street) {
      const k = r.info.ring / 67; $('mpinsv').textContent = (r.info.pin * k).toFixed(0) + ' mm' + (r.info.pin && r.info.pin < +$('mpins').value ? ' (largest that fits)' : '');
      const pair = S.street.maps.length > 1; $('mturnRow1').classList.toggle('hide', !pair); const pr = S.street.maps[0].projection; $('mproj').disabled = !pr; $('mprojMsg').textContent = pr ? '' : 'For wide maps: two places far apart on the same map. A map of a town looks the same in every projection.';
      $('mzoomRow').classList.toggle('hide', pair || !S.street.two); $('mzoomv').textContent = $('mzoom').value + '%';
      S.street.maps.forEach((m, i) => { $('mturnv' + i).textContent = m.turn ? Math.abs(m.turn) + '° ' + (m.turn > 0 ? 'clockwise' : 'counter-clockwise') : 'North up'; $('mturnl' + i).textContent = pair ? 'Turn map ' + (i + 1) + (P[i].name ? ' (' + P[i].name + ')' : '') : 'Turn the map'; });
      $('mlwv').textContent = (+$('mlw').value).toFixed(1) + ' mm'; ['mls', 'mlm', 'mlw', 'mlf'].forEach(id => { $(id).disabled = $('mlk').value === 'none'; }); if ($('mlk').value === 'heart') $('mlm').disabled = true;
      const z = r.info.scale, n = S.street.maps.length;
      $('twoMsg').textContent = S.street.radius > 40000 && n < 2 ? 'Too wide for streets, so this map shows coasts, borders' + (S.street.radius <= 250000 ? ', lakes and motorways.' : ' and lakes.') : n > 1 ? 'Two maps at the same scale. The line between them is decoration, not the real route.' : S.street.two ? 'One map, ' + (S.street.radius / 1000) + ' km around the middle, so that both pins fit.' : '';
      $('info').textContent = (n > 1 ? 'Two maps, each ' : 'Map ') + (r.info.ring * z).toFixed(0) + ' mm across. 1 mm = ' + (v => v < 1000 ? v.toFixed(0) + ' m. ' : (v / 1000).toFixed(v < 1e4 ? 1 : 0) + ' km. ')(S.street.radius / 31.5 / k / z) + (r.info.roads ? '' : 'No streets here: try a larger area or tick Small streets. ') + (n < 2 && S.street.radius > 250000 ? 'Map data: Natural Earth (public domain).' : 'Map data © OpenStreetMap contributors.') + (S.street.maps[0].projection ? ' Projection: ' + PROJ[S.street.maps[0].projection] + (S.street.radius > 250000 ? ', scale true in the middle.' : '.') : '');
      $('status').textContent = ''; return;
    }
    const b = r.info.bodies, by = id => b.find(x => x.id === id), sun = by('sun'), moon = by('moon');
    const f = v => Math.abs(v).toFixed(1) + '°';
    let t = '<b>Local sidereal time</b> ' + Math.floor(r.info.lst) + 'h ' + pad(Math.floor((r.info.lst % 1) * 60)) + 'm · ';
    t += sun.alt > 0 ? '<b>Sun is up</b> (' + f(sun.alt) + ' above the horizon), so this sky is not really visible. ' : sun.alt > -18 ? 'Sun is ' + f(sun.alt) + ' below the horizon (twilight). ' : 'Sun is ' + f(sun.alt) + ' below the horizon (night). ';
    t += 'Moon ' + Math.round(moon.illum * 100) + '% lit, ' + (moon.alt > 0 ? f(moon.alt) + ' above the horizon. ' : 'below the horizon. ');
    const up = b.filter(x => !['sun', 'moon'].includes(x.id) && x.alt > 0).map(x => x.name + ' (' + f(x.alt) + ')');
    t += up.length ? 'Planets up: ' + up.join(', ') + '.' : 'No bright planets above the horizon.';
    $('info').innerHTML = t;
    $('status').textContent = '';
  }

  /* ---------- used by the site (see studios/README.md) ---------- */
  const fields = () => [...document.querySelectorAll('#controls input, #controls select')].filter(e => !['place', 'gmap'].includes(e.id));
  const keyOf = e => e.type === 'radio' ? 'radio:' + e.name : e.dataset.l ? 'layer:' + e.dataset.l : e.id;
  function getState() {
    keep(); const v = {};
    for (const e of fields()) { if (e.type === 'radio') { if (e.checked) v[keyOf(e)] = e.value; } else v[keyOf(e)] = e.type === 'checkbox' ? e.checked : e.value; }
    return { v: 1, values: v, places: P.map(p => ({ ...p })), act, pinEmo: [...pinEmo] };
  }
  function setValues(v) {
    for (const e of fields()) { const k = keyOf(e); if (!(k in v)) continue; if (e.type === 'radio') e.checked = e.value === v[k]; else if (e.type === 'checkbox') e.checked = !!v[k]; else e.value = v[k]; }
  }
  function refresh() {
    document.body.classList.toggle('map', isMap()); $('laserBox').classList.toggle('hide', !isPanel()); $('chart').classList.toggle('light', isPanel());
    $('tzoff').disabled = $('tzmode').value === 'auto'; $('maglimv').textContent = (+$('maglim').value).toFixed(1); $('snmv').textContent = (+$('snm').value).toFixed(1);
    findZone(); tabs(); pinIcon(); showPin(true); schedule();
  }
  function setState(s) {
    setValues({ ...Object.fromEntries(Object.values(PARTS).map(id => [id, 0])), ...s.values }); P = s.places.map(p => ({ ...p })); act = Math.min(s.act, P.length - 1); pinEmo = [...s.pinEmo];
    const p = P[act]; $('lat').value = p.lat; $('lon').value = p.lon; $('pname').value = p.name; nameEdited = p.edited; $('place').value = ''; $('gmap').value = '';
    refresh();
  }
  /* the look of an example, with the texts, places, dates and sizes that are here already */
  const OWN = ['ptitle', 'pline2', 'caption', 'date', 'time', 'tzmode', 'tzoff', 'pw', 'ph', 'pmap', 'diam', 'tabw', 'tabh', 'pcut', 'mirror'];
  let lent = [];                                       // places that came with an example
  const isLent = p => lent.some(q => q.lat === p.lat && q.lon === p.lon);
  let lentTexts = {};                                  // the message and second line that came with an example
  const TEXTS = ['ptitle', 'pline2'], isLentText = k => !!lentTexts[k] && $(k).value === lentTexts[k];
  function useStyle(s, wishes) {
    const now = getState();
    for (const k of TEXTS) if (isLentText(k)) now.values[k] = '';
    // Without any text, the lettering of the example could not be seen.
    lentTexts = TEXTS.some(k => now.values[k].trim()) ? {} : Object.fromEntries(TEXTS.map(k => [k, s.values[k]]));
    Object.assign(now.values, lentTexts);
    now.places = now.places.filter(p => !isLent(p));
    const kept = Object.fromEntries((wishes.font ? [...OWN, 'pfont'] : OWN).map(k => [k, now.values[k]]));
    const more = s.places.slice(now.places.length);
    lent = more;
    setState({ ...s, values: { ...s.values, ...kept }, places: [...now.places, ...more], act: more.length ? 1 : 0 });
    return [TEXTS.some(isLentText) ? 'The message and second line are from the example. Write your own under “Shape and texts”.' : '',
      more.length ? 'This example has two places. Set place 2 now: it still shows ' + more[0].name + '.' : ''].filter(Boolean).join(' ');
  }
  /* a new design: the starting options of the lamp type, then what the customer wrote */
  async function begin(options, wishes) {
    const has = f => Object.values(FONTS).some(g => f in g);
    for (const [k, value] of Object.entries(options)) if ($(k) && (k !== 'pfont' || has(value))) $(k).value = value;
    const font = Object.values(FONTS).flatMap(g => Object.keys(g)).find(f => f.toLowerCase() === (wishes.font || '').toLowerCase()); if (font) $('pfont').value = font;
    const title = wishes.message || wishes.name; if (title) $('ptitle').value = title.slice(0, 60);
    const second = wishes.second || (wishes.message && wishes.name); if (second) $('pline2').value = second.slice(0, 90);
    if (wishes.date) $('date').value = wishes.date; if (wishes.time) $('time').value = wishes.time;
    if (wishes.place) {
      if (/^https?:|\d.*[,;\s].*\d/i.test(wishes.place) && (parsePlace(wishes.place).ll || /^https?:/i.test(wishes.place))) { $('gmap').value = wishes.place; await readGmap(); }
      else { const c = searchCity(wishes.place)[0] || searchCity(wishes.place.split(',')[0])[0]; if (c) pickCity(c); else $('gmapMsg').textContent = 'The place "' + wishes.place + '" was not found. Set it yourself.'; }
    }
    refresh();
  }
  async function exportDesign() {
    await fontsReady; clearTimeout(timer); mapProblem = ''; draw();
    for (const end = Date.now() + 150000; waitingForMap;) {
      if (mapProblem) throw new Error('No map: ' + mapProblem);
      if (Date.now() > end) throw new Error('The map took too long. Try again.');
      await new Promise(r => setTimeout(r, 200));
    }
    const S = readState(); if (!S.panel) throw new Error('Only the laser style can be saved.');
    S.forExport = true; const r = render(S), low = $('readMsg').textContent.match(/Too small now: [^.]*(?:\.\d[^.]*)*/);
    return { svg: '<?xml version="1.0" encoding="UTF-8"?>\n' + r.svg, mirrored: S.mirror, widthMm: S.panel.disc ? r.info.width : S.panel.w, heightMm: S.panel.disc ? r.info.height : S.panel.h,
      texts: [S.panel.title, S.panel.line2, S.layers.caption && !(S.panel.disc && S.panel.disc.pos.caption === 'off') ? S.caption : ''].filter(Boolean), warning: [TEXTS.some(isLentText) ? 'The lamp still has words from the example: ' + TEXTS.filter(isLentText).map(k => '“' + lentTexts[k] + '”').join(' and ') + '.' : '',
        P.some(isLent) ? 'Place 2 is still the one from the example.' : '', touchText() ? 'On top of each other: ' + touchText() + '.' : '', $('emoWarn').textContent, low ? low[0] + '.' : ''].filter(Boolean).join(' ') };
  }

  /* ---------- wiring ---------- */
  function setNow() {
    const now = new Date(), tz = zone && zone.tz;
    if (tz) {
      const p = {}; new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(now).forEach(o => p[o.type] = o.value);
      $('date').value = p.year + '-' + p.month + '-' + p.day; $('time').value = p.hour + ':' + p.minute;
    } else { $('date').value = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()); $('time').value = pad(now.getHours()) + ':' + pad(now.getMinutes()); }
  }
  function wire() {
    moveRows();
    $('place').addEventListener('input', () => { hits = searchCity($('place').value); hit = hits.length ? 0 : -1; listCities(); });
    $('place').addEventListener('focus', () => $('place').select());
    $('place').addEventListener('blur', () => { hits = []; listCities(); });
    $('place').addEventListener('keydown', e => {
      if (!hits.length) return;
      if (e.key === 'Enter') { e.preventDefault(); pickCity(hits[Math.max(0, hit)]); }
      else if (e.key === 'Escape') { hits = []; listCities(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hit = (hit + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; listCities(); }
    });
    $('gmap').addEventListener('input', readGmap);
    ['lat', 'lon'].forEach(id => $(id).addEventListener('input', () => { $('place').value = ''; $('gmap').value = ''; $('gmapMsg').textContent = ''; setPlace(null, null, ''); }));
    $('pname').addEventListener('input', () => { nameEdited = !!$('pname').value.trim(); schedule(); });
    $('pickBack').onclick = () => showPin(true); $('mrad').addEventListener('input', () => showPin(true));  
    document.querySelectorAll('input[name=mshape]').forEach(r => r.addEventListener('change', () => { showPin(true); schedule(); }));
    const zoom = v => { $('mzoom').value = v; $('mzoomv').textContent = $('mzoom').value + '%'; showPin(true); schedule(); };
    $('mzoom').addEventListener('input', () => { $('mzoomv').textContent = $('mzoom').value + '%'; }); $('mzoom').addEventListener('change', () => zoom($('mzoom').value));      // the map is fetched when the slider is let go
    $('mzoomOut').onclick = () => zoom(+$('mzoom').value - 10); $('mzoomIn').onclick = () => zoom(+$('mzoom').value + 10);
    TURN.forEach((id, i) => {
      const set = v => { $('mdeg' + i).value = v; $(id).value = v; showPin(false); schedule(); };
      $(id).addEventListener('input', () => set($(id).value)); $('mnup' + i).onclick = () => set(0);
      $('mdeg' + i).addEventListener('input', () => { $(id).value = turnOf(i); showPin(false); schedule(); }); $('mdeg' + i).addEventListener('change', () => set(turnOf(i)));
    });
    $('mapOpen').onclick = () => window.open('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent($('place').value.trim() || $('lat').value + ',' + $('lon').value), '_blank', 'noopener');
    ['date', 'time', 'tzoff', 'caption', 'diam', 'tab', 'tabw', 'tabh', 'dpos1', 'dpos2', 'dpos3', 'dang1', 'dang2', 'dang3', 'limit', 'proj', 'mirror', 'pw', 'ph', 'pmap', 'ptitle', 'pline2', 'pfont', 'pfont2', 'psize', 'psize2', 'pcut', 'pfinished', 'readable', 'pcaps'].forEach(id => $(id).addEventListener('input', schedule));
    $('tzmode').addEventListener('change', () => { $('tzoff').disabled = $('tzmode').value === 'auto'; schedule(); });
    $('mode').addEventListener('change', () => { if ($('mode').value === 'polar' && $('proj').value === 'stereo') $('proj').value = 'equidistant'; if ($('mode').value === 'local' && $('proj').value === 'equidistant') $('proj').value = 'stereo'; schedule(); });
    $('maglim').addEventListener('input', () => { $('maglimv').textContent = (+$('maglim').value).toFixed(1); schedule(); });
    $('snm').addEventListener('input', () => { $('snmv').textContent = (+$('snm').value).toFixed(1); schedule(); });
    document.querySelectorAll('[data-l]').forEach(cb => cb.addEventListener('change', schedule));
    document.querySelectorAll('input[name=style]').forEach(r => r.addEventListener('change', () => { applyStyleDefaults(); schedule(); }));
    ['mrad', 'mnorth', 'mwater', 'mpin', 'mpins', 'mwidth', 'msmall', 'mparks', 'mrail', 'mdate'].forEach(id => $(id).addEventListener('input', schedule));
    document.querySelectorAll('input[name=art]').forEach(r => r.addEventListener('change', () => {
      document.body.classList.toggle('map', isMap()); if (isMap() && !isPanel()) { $('st-laser').checked = true; applyStyleDefaults(); } mapWant = ''; if (!isMap()) goPlace(0, false); showPin(true); schedule();
    }));
    EMO_FIELDS.forEach(id => $(id).addEventListener('focus', () => { emoTarget = id; }));
    // one keyboard, shown under the button that opened it: for the texts or for the pin
    const keyboard = async (slot, msg) => {
      if (!emoji) { msg.textContent = 'Loading emojis…'; await emojiReady; msg.textContent = ''; }
      if (!emoji) { msg.textContent = 'Emojis could not be loaded. Refresh this page.'; return; }
      const box = $('emoBox'), open = box.classList.contains('hide') || box.parentNode !== slot; slot.appendChild(box); box.classList.toggle('hide', !open);
      $('emoBtn').setAttribute('aria-expanded', open && !forPin());
      $('emoWhere').textContent = forPin() ? 'Click one to put it in the pin.' : 'Goes into the text box you clicked last.'; if (open) showEmoji(Object.keys(EMOJI)[0]);
    };
    $('emoBtn').onclick = () => keyboard($('emoSlot'), $('emoWarn')); [['pinEmoBtn', 0], ['pinEmoBtn2', 1]].forEach(([id, i]) => { $(id).onclick = () => { if (pinNo !== i && forPin()) $('emoBox').classList.add('hide'); pinNo = i; keyboard($('pinEmoSlot'), $('pinEmoMsg')); }; });
    $('tab0').onclick = () => goPlace(0, true);
    $('tab1').onclick = () => {
      if (P.length < 2) {                              // starts a little away from place 1, ready to be moved
        keep(); const d = +$('mrad').value * 0.8 / 111320; P.push({ lat: +(P[0].lat + d * 0.5).toFixed(5), lon: +(P[0].lon + d / Math.cos(P[0].lat * Math.PI / 180)).toFixed(5), name: '', edited: false });
        if ($('mpin').value === 'pin' && pinEmo[0] === '❤') $('mpin').value = 'classic';
      }
      goPlace(1, true);
    };
    $('drop2').onclick = () => { goPlace(0, false); P.length = 1; if ($('mpin').value === 'classic') $('mpin').value = 'pin'; tabs(); showPin(true); schedule(); };
    ['mproj', 'mpin2', 'mtwo', 'mkm', 'mlk', 'mls', 'mlm', 'mlw', 'mlf'].forEach(id => $(id).addEventListener('input', () => { showPin(false); schedule(); }));
    $('pinEmo0').onclick = () => { pinEmo = ['❤', '❤']; pinIcon(); schedule(); };
    $('shape').addEventListener('change', () => { applyStyleDefaults(); schedule(); });
    $('now').onclick = () => { setNow(); schedule(); };
  }
  let fontsReady = Promise.resolve();
  async function start() {
    FONTS = await (await fetch('/studio/fonts/fonts.json')).json();
    fontsReady = Promise.all(Object.values(FONTS).flatMap(g => Object.keys(g)).map(f => document.fonts.load('20px "' + f + '"', f === 'Amiri' ? 'Aس' : 'A')));
    await Promise.all([loadCities(), fontsReady]); loadFonts(); try { LEAST = await (await fetch('font_limits.json')).json(); } catch (e) { /* 4 mm for all */ }
    $(new URLSearchParams(location.search).get('art') === 'sky' ? 'art-sky' : 'art-map').checked = true; document.body.classList.toggle('map', isMap());
    $('place').value = 'CN Tower, Toronto'; $('lat').value = 43.6426; $('lon').value = -79.3871; $('pname').value = 'CN Tower, Toronto'; findZone();
    $('date').value = new Date().toISOString().slice(0, 10); $('time').value = '22:00'; $('tzoff').disabled = true;
    applyStyleDefaults(); keep(); startPick(); pinIcon(); wire(); tabs(); emojiReady = loadEmoji(); await emojiReady;
  }
  const ready = fetch('sky.json').then(r => r.json()).then(j => { SKY = j; return start(); });
  ready.catch(e => { $('chart').innerHTML = '<div id="loading"></div>'; $('loading').textContent = 'The design page could not be loaded. ' + e; });
  // the engraving is nearly white, tinted by the light, as in the customer's picture
  const setLight = color => { $('chart').style.color = 'color-mix(in srgb, ' + color + ' 55%, white)'; };
  window.Studio = { ready, begin, setLight, getState, setState, useStyle, exportDesign, scene: readState };      // scene: what the engine draws from, for studios/make-live.mts
})();

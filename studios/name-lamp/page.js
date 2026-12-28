// The cloud is designed 150 units wide. A star is [kind, x, y, radius, turn] in those units.
const COUNTS = ['stars', 'mid', 'small', 'dots'], KINDS = ['large star', 'middle star', 'small star', 'dot'], RADIUS = [4, 2.6, 1.7, 0.85];
const EDGE = 2, BOTTOM = 90, MARGIN = 5; // how close to the cut a star may come; where the cloud ends above the tab; mm around the drawing
const TAB = 0.85; // the widest tab, as a part of the cloud; the same as for a round map
const tabWidth = v => Math.min(Number(v.tabw), Math.floor(v.width * TAB * 2) / 2);
const el = id => document.getElementById(id);
let stars = [], chosen = -1, svg = null, handles = [], undo = [], dragging = false;

const page = simplePage({
  own: ['name', 'width', 'tab', 'tabw', 'tabh', 'mirror'],
  wishes: w => (w.name || w.message ? { name: (w.name || w.message).slice(0, 40), ...(w.font && { font: w.font }) } : {}),
  // Designs of before the four numbers had one, and the others followed from it.
  upgrade: v => (v.stars === undefined || v.mid !== undefined ? v : { ...v, mid: Math.floor(v.stars * 2.2), small: Math.floor(v.stars * 3.2), dots: Math.floor(v.stars * 3.5) }),
  async draw(v) {
    const body = { ...v, tabw: tabWidth(v), ...Object.fromEntries(COUNTS.map(k => [k, v[k] || 0])), nameWidth: v.nameWidth / 100, nameHeight: v.nameHeight / 100 };
    const response = await fetch('/api/studio/lamp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const answer = await response.json();
    if (!response.ok) throw new Error(answer.error);
    const asked = COUNTS.reduce((sum, k) => sum + Number(body[k]), 0);
    return {
      svg: answer.svg, texts: [v.name.trim()], mirrored: v.mirror, stars: answer.stars, byHand: v.sky !== '',
      ...(answer.touching && { warning: 'Some stars touch the name, the moon or each other. Move them, or press “New arrangement”.' }),
      ...(answer.stars.length < asked && { note: `There is room for ${answer.stars.length} of the ${asked} stars and dots.` }),
    };
  },
  shown(picture, design) {
    svg = picture;
    showCut(design);
    stars = design.stars;
    if (design.byHand) page.set({ sky: JSON.stringify(stars) }); // the numbers may have added or removed some
    // The stars are the last shapes of their layer. Each gets a larger, invisible circle to take hold of.
    const cut = cutLine();
    const shapes = [...svg.querySelectorAll('path')].filter(p => p !== cut).slice(1).slice(-stars.length || Infinity);
    handles = stars.map((star, i) => {
      const h = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      h.setAttribute('class', 'handle');
      h.setAttribute('tabindex', '0');
      h.setAttribute('role', 'button');
      h.setAttribute('aria-label', `${KINDS[star[0]]} ${i + 1}`);
      h.setAttribute('cx', MARGIN + star[1] * scale());
      h.setAttribute('cy', MARGIN + star[2] * scale());
      h.setAttribute('r', (star[3] + 1.2) * scale());
      cut.parentNode.append(h);
      h.addEventListener('pointerdown', event => take(event, i));
      h.addEventListener('focus', () => choose(i));
      h.addEventListener('keydown', event => key(event, i));
      return { h, shape: shapes[i], from: star.slice(1, 3) };
    });
    svg.addEventListener('dblclick', add);
    const focused = refocus;
    refocus = false;
    choose(chosen);
    if (focused) handles[chosen]?.h.focus();
  },
});
function showCut({ widthMm, heightMm }) {
  const v = page.values(), wide = tabWidth(v);
  for (const name of ['tabw', 'tabh']) document.querySelector(`[name=${name}]`).disabled = !v.tab;
  el('cutInfo').textContent = `Cut size ${widthMm.toFixed(0)} × ${heightMm.toFixed(0)} mm.` + (v.tab
    ? ` The tab is ${wide} mm wide${wide < Number(v.tabw) ? ' (reduced: the cloud is too small for more)' : ''} and ${v.tabh} mm deep; check it against the slot of your stand.`
    : ' Without a tab, the lamp does not fit into a stand with a slot.');
}
let refocus = false; // after a move with the keyboard, the new picture keeps the star in focus

const ready = () => svg && !el('picture').classList.contains('drawing');
const cutLine = () => svg.querySelector('[stroke="#8a93a8"]');
const scale = () => Number(page.values().width) / 150;

function choose(i) {
  chosen = i < stars.length ? i : -1;
  handles.forEach(({ h }, n) => h.classList.toggle('on', n === chosen));
  el('one').hidden = el('delete').disabled = chosen < 0;
  for (const b of el('one').children) b.classList.toggle('on', chosen >= 0 && Number(b.dataset.kind) === stars[chosen][0]);
}

// Keeps what was there for Undo, then stores the stars as placed by hand.
const parts = () => Object.fromEntries([...COUNTS, 'seed', 'sky'].map(k => [k, page.values()[k]]));
function remember() { undo.push(parts()); if (undo.length > 50) undo.shift(); el('undo').disabled = false; }
function store(next) {
  page.hold();
  remember();
  stars = next;
  page.set({ sky: stars.length ? JSON.stringify(stars) : '', ...Object.fromEntries(COUNTS.map((k, kind) => [k, stars.filter(s => s[0] === kind).length])) });
  page.later(150, true);
}

function fits(x, y, r) {
  if (y + r > BOTTOM - EDGE) return false;
  const cut = cutLine(), p = svg.createSVGPoint();
  for (let a = 0; a < 24; a++) {
    p.x = MARGIN + (x + (r + EDGE) * Math.cos(a * Math.PI / 12)) * scale();
    p.y = MARGIN + (y + (r + EDGE) * Math.sin(a * Math.PI / 12)) * scale();
    if (!cut.isPointInFill(p)) return false;
  }
  return true;
}

function place(event) { // where the pointer is, in units of the cloud; also right when mirrored
  const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(cutLine().getScreenCTM().inverse());
  return [(p.x - MARGIN) / scale(), (p.y - MARGIN) / scale()];
}
const round = v => Math.round(v * 100) / 100;

function moveTo(i, x, y) {
  if (!fits(x, y, stars[i][3])) return false;
  const { h, shape, from } = handles[i];
  const move = `translate(${(x - from[0]) * scale()} ${(y - from[1]) * scale()})`;
  h.setAttribute('transform', move);
  shape.setAttribute('transform', move);
  return true;
}

function take(event, i) {
  if (!ready() || dragging || event.button) return;
  event.preventDefault();
  dragging = true;
  choose(i);
  const { h } = handles[i], start = place(event);
  let at = null;
  h.setPointerCapture(event.pointerId);
  const move = e => {
    const p = place(e), x = stars[i][1] + p[0] - start[0], y = stars[i][2] + p[1] - start[1];
    if (!at && Math.hypot(p[0] - start[0], p[1] - start[1]) < 0.5) return; // a click
    if (!at) page.hold(); // a drawing on its way would replace the picture under the pointer
    at ??= [stars[i][1], stars[i][2]];
    // As far as it can go towards the pointer.
    for (let part = 1; part > 0.02; part *= 0.8) {
      const to = [round(at[0] + (x - at[0]) * part), round(at[1] + (y - at[1]) * part)];
      if (moveTo(i, ...to)) { at = to; break; }
    }
  };
  const end = () => {
    for (const [name, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) h.removeEventListener(name, f);
    dragging = false;
    if (at) store(stars.map((s, n) => (n === i ? [s[0], ...at, s[3], s[4]] : s)));
  };
  for (const [name, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) h.addEventListener(name, f);
}

function key(event, i) {
  if (!ready() || dragging) return;
  if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); remove(i); return; }
  const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  if (!by) return;
  event.preventDefault();
  const s = stars[i], x = round(s[1] + (page.values().mirror ? -by[0] : by[0])), y = round(s[2] + by[1]);
  if (!moveTo(i, x, y)) return;
  store(stars.map((o, n) => (n === i ? [s[0], x, y, s[3], s[4]] : o)));
  refocus = true;
}

function remove(i) {
  if (!ready() || i < 0) return;
  for (const part of [handles[i].h, handles[i].shape]) part.remove();
  chosen = -1;
  handles.splice(i, 1);
  store(stars.filter((_, n) => n !== i));
  choose(-1);
}

function add(event) {
  if (!ready() || event.target.classList.contains('handle')) return;
  const [x, y] = place(event).map(round);
  const kind = 1, full = stars.filter(s => s[0] === kind).length >= 40;
  if (full || !fits(x, y, RADIUS[kind])) { el('said').textContent = full ? 'There are 40 middle stars already.' : 'A star does not fit there.'; return; }
  chosen = stars.length;
  store([...stars, [kind, x, y, RADIUS[kind], 0]]);
}

el('one').addEventListener('click', event => {
  const kind = Number(event.target.dataset.kind), s = stars[chosen];
  if (!ready() || !s || !event.target.dataset.kind || kind === s[0]) return;
  if (RADIUS[kind] > s[3] && !fits(s[1], s[2], RADIUS[kind])) { el('said').textContent = 'That size does not fit there. Move the star away from the edge first.'; return; }
  store(stars.map((o, n) => (n === chosen ? [kind, s[1], s[2], RADIUS[kind], s[4]] : o)));
});
el('delete').addEventListener('click', () => remove(chosen));
el('undo').addEventListener('click', () => {
  page.set(undo.pop());
  el('undo').disabled = !undo.length;
  chosen = -1;
  page.later(0, true);
});
el('again').addEventListener('click', () => {
  remember();
  chosen = -1;
  page.set({ seed: Math.floor(Math.random() * 100000), sky: '' });
  page.later(0);
});
// Another arrangement number means other places.
document.querySelector('[name=seed]').addEventListener('input', () => page.set({ sky: '' }));

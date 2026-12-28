/* For simple design pages. Every field of the form with a name is saved and opened again by itself.

   simplePage({ draw(values) -> { svg, texts } or a promise of it (also widthMm and heightMm if the cut line does not show the size), wishes(wishes) -> { field: value } })
   shown(svg, design): called when a new drawing is on the page. upgrade(state): adds what a state saved by an older page lacks.
   Returns { values, set, later, hold } for pages where parts can be moved in the picture: change fields with set, then later(ms, true) draws without
   hiding the picture; hold() drops a drawing that is on its way.
   "own" lists the fields that an example never replaces: names, sizes.
   The page needs <div id="picture">, <form id="form"> and <p id="said">. */
function simplePage({ draw, wishes, own = [], shown: after = () => {}, upgrade = v => v }) {
  const form = document.getElementById('form'), said = document.getElementById('said'), picture = document.getElementById('picture');
  const fields = () => [...form.elements].filter(e => e.name);
  const values = () => Object.fromEntries(fields().map(e => [e.name, e.type === 'checkbox' ? e.checked : e.value]));
  const starts = {};                                   // of fields that a design saved earlier does not have
  for (const e of fields()) starts[e.name] = e.type === 'checkbox' ? e.checked : e.value;
  const set = v => { for (const e of fields()) if (e.name in v) { if (e.type === 'checkbox') e.checked = !!v[e.name]; else e.value = v[e.name]; } };
  let run = 0, timer = null;

  async function show(quiet = false) {
    const mine = ++run;
    if (!quiet) {
      said.textContent = 'Drawing…';
      picture.classList.add('drawing'); // the picture on the screen is an old one now
    }
    try {
      const design = await draw(values());
      if (mine !== run) return null; // something changed meanwhile
      // Shown as in the dark: everything engraved is light, the cut is a thin line.
      const svg = new DOMParser().parseFromString(design.svg, 'image/svg+xml').documentElement;
      for (const e of svg.querySelectorAll('*')) {
        if (e.getAttribute('stroke') === '#ff0000') { e.setAttribute('stroke', '#8a93a8'); e.setAttribute('stroke-width', '0.4'); }
        else if (e.hasAttribute('fill') && e.getAttribute('fill') !== 'none') e.setAttribute('fill', 'currentColor');
        if (e.hasAttribute('stroke') && !['none', '#8a93a8'].includes(e.getAttribute('stroke'))) e.setAttribute('stroke', 'currentColor');
      }
      const shown = document.importNode(svg, true), cuts = [...shown.querySelectorAll('[stroke="#8a93a8"]')];
      picture.replaceChildren(shown);
      said.textContent = design.warning ?? design.note ?? '';
      if (!design.widthMm) { // the real size: from the cut line, whose units are millimetres
        const boxes = cuts.map(e => { const b = e.getBBox(); return [b.x, b.y, b.x + b.width, b.y + b.height]; });
        const edge = (i, pick) => pick(...boxes.map(b => b[i]));
        design.widthMm = edge(2, Math.max) - edge(0, Math.min);
        design.heightMm = edge(3, Math.max) - edge(1, Math.min);
      }
      after(shown, design);
      return design;
    } catch (error) {
      if (mine === run) said.textContent = error.message;
      throw error;
    } finally {
      if (mine === run) picture.classList.remove('drawing');
    }
  }
  const later = (ms = 400, quiet = false) => { clearTimeout(timer); timer = setTimeout(() => show(quiet).catch(() => {}), ms); };
  const hold = () => { clearTimeout(timer); run++; };
  form.addEventListener('input', () => later());
  form.addEventListener('submit', e => e.preventDefault());

  const ready = (async () => {
    const list = form.querySelector('select[data-fonts]');
    if (list) {
      const fonts = await (await fetch('/studio/fonts/fonts.json')).json();
      const start = list.dataset.fonts;
      for (const [group, names] of Object.entries(fonts)) {
        const g = document.createElement('optgroup');
        g.label = group;
        for (const name of Object.keys(names)) g.append(new Option(name, name, name === start, name === start));
        list.append(g);
      }
    }
  })();

  window.Studio = {
    ready,
    async begin(options, wished) {
      const v = { ...options, ...wishes(wished) }, list = form.querySelector('select[data-fonts]');
      if (list && v.font && ![...list.options].some(o => o.value === v.font)) delete v.font;
      set(v);
      later();
    },
    getState: values,
    // The engraving is nearly white, tinted by the light, as in the customer's picture.
    setLight(color) { picture.style.color = `color-mix(in srgb, ${color} 55%, white)`; },
    setState(v) { set({ ...starts, ...upgrade(v) }); later(); },
    // The look of an example. The fields in "own", such as the name, stay as they are.
    useStyle(v, wished) {
      const now = values(), keep = wished.font ? [...own, 'font'] : own;
      set({ ...starts, ...upgrade(v), ...Object.fromEntries(keep.map(k => [k, now[k]])) });
      later(0);
      return '';
    },
    async exportDesign() {
      clearTimeout(timer);
      const design = await show();
      if (!design) throw new Error('The design was still changing. Try again.');
      return design;
    },
  };
  return { values, set, later, hold };
}

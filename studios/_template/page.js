simplePage({
  // Fields that an example never replaces
  own: ['text', 'width', 'height'],

  // What the customer wrote ({ name, place, date, time, message, second, font }) -> your fields
  wishes: w => ({ ...((w.message || w.name) && { text: w.message || w.name }), ...(w.font && { font: w.font }) }),

  // Your fields -> the drawing. One unit is one millimetre.
  // Engraving: filled shapes, lines and text in any colour except black and red. Each colour gets its own laser setting.
  // Cut: fill="none" stroke="#ff0000" stroke-width="0.0254".
  draw(v) {
    const w = +v.width, h = +v.height, text = v.text.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w + 10}mm" height="${h + 10}mm" viewBox="0 0 ${w + 10} ${h + 10}">
      <text x="${w / 2 + 5}" y="${h / 2 + 5}" font-family="${v.font}" font-size="${h / 4}" text-anchor="middle" fill="#0000ff">${text}</text>
      <rect x="5" y="5" width="${w}" height="${h}" rx="4" fill="none" stroke="#ff0000" stroke-width="0.0254"/>
    </svg>`;
    return { svg, texts: [v.text] };
  },
});

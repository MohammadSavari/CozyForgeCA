simplePage({
  own: ['name', 'width', 'tabw', 'tabh', 'mirror'],
  wishes: w => (w.name || w.message ? { name: (w.name || w.message).slice(0, 40), ...(w.font && { font: w.font }) } : {}),
  async draw(v) {
    const body = { ...v, nameWidth: v.nameWidth / 100, nameHeight: v.nameHeight / 100 };
    const response = await fetch('/api/studio/lamp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const answer = await response.json();
    if (!response.ok) throw new Error(answer.error);
    return { svg: answer.svg, texts: [v.name.trim()], mirrored: v.mirror };
  },
});

(() => {
  const item = document.querySelector('#market-item');
  const status = document.querySelector('#market-status');
  const chart = document.querySelector('#market-chart');
  const ns = 'http://www.w3.org/2000/svg';
  const fmt = new Intl.NumberFormat('en-US');
  let history = {};
  let preview = false;

  function node(parent, tag, attributes, text) {
    const element = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    if (text !== undefined) element.textContent = text;
    parent.append(element);
    return element;
  }

  function draw() {
    chart.replaceChildren();
    const rows = history[item.value];
    const points = Array.isArray(rows) ? rows.filter(p => p && /^\d{4}-\d{2}-\d{2}$/.test(p.date)
      && Number.isFinite(Date.parse(p.date)) && Number.isSafeInteger(p.stock) && p.stock >= 0)
      .sort((a, b) => a.date.localeCompare(b.date)) : [];
    if (!points.length) {
      status.textContent = 'No daily stock snapshots for this item yet.';
      return;
    }
    const day = 86400000;
    const last = Date.parse(points.at(-1).date);
    const first = last - 13 * day;
    const recent = points.filter(p => Date.parse(p.date) >= first);
    const max = Math.max(1, ...recent.map(p => p.stock));
    status.textContent = (preview ? 'Preview · Sample data · ' : '') + 'Latest snapshot: '
      + fmt.format(recent.at(-1).stock) + ' items on ' + recent.at(-1).date;
    const svg = node(chart, 'svg', { viewBox: '0 0 640 140', role: 'img',
      'aria-label': item.selectedOptions[0].textContent + ' daily stock trend' });
    for (const fraction of [0, 0.5, 1]) {
      const y = 112 - fraction * 94;
      node(svg, 'line', { x1: 56, x2: 626, y1: y, y2: y, stroke: 'var(--line)' });
      node(svg, 'text', { x: 50, y: y + 4, fill: 'var(--muted)', 'text-anchor': 'end', 'font-size': 11 }, fmt.format(Math.round(max * fraction)));
    }
    let previous = null;
    for (const point of recent) {
      const time = Date.parse(point.date);
      const x = 56 + (time - first) / (13 * day) * 570;
      const y = 112 - point.stock / max * 94;
      if (previous && time - previous.time === day) node(svg, 'line', { x1: previous.x, y1: previous.y, x2: x, y2: y, stroke: 'var(--cyan)', 'stroke-width': 2 });
      const dot = node(svg, 'circle', { cx: x, cy: y, r: 4, fill: 'var(--cyan)' });
      node(dot, 'title', {}, point.date + ' · ' + fmt.format(point.stock) + ' items');
      previous = { x, y, time };
    }
    node(svg, 'text', { x: 56, y: 132, fill: 'var(--muted)', 'font-size': 11 }, new Date(first).toISOString().slice(0, 10));
    node(svg, 'text', { x: 626, y: 132, fill: 'var(--muted)', 'font-size': 11, 'text-anchor': 'end' }, recent.at(-1).date);
  }

  item.addEventListener('change', draw);
  async function load() {
    try {
      let response = await fetch('/shops/market-history.json', { cache: 'no-store' });
      preview = response.status === 404;
      if (preview) response = await fetch('/shops/market-preview.json');
      if (!response.ok) throw new Error('Market history unavailable');
      history = (await response.json()).series ?? {};
      draw();
    } catch {
      history = {};
      chart.replaceChildren();
      status.textContent = 'Market history is temporarily unavailable.';
    }
  }
  load();
})();

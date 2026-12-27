// График мощности за сутки: выше нуля заряд, ниже — разряд.
const HOUR = 3600000;
const signedWatts = p => `${Math.round(p) > 0 ? '+' : Math.round(p) < 0 ? '−' : ''}${Math.abs(Math.round(p))} Вт`;

function energy(points) {
  let charged = 0, used = 0;
  for (let k = 1; k < points.length; k++) {
    if (points[k].p === null) continue;
    const wh = points[k].p * (points[k].t - points[k - 1].t) / HOUR;
    if (wh > 0) charged += wh; else used -= wh;
  }
  return { charged, used };
}

function hourlyTable(points) {
  const hours = new Map();
  for (const { t, p } of points) {
    const key = Math.floor(t / HOUR) * HOUR;
    hours.set(key, [...(hours.get(key) || []), ...(p === null ? [] : [p])]);
  }
  const rows = [...hours].reverse().map(([t, list]) =>
    `<tr><td>${clock(t)}</td><td>${list.length ? signedWatts(list.reduce((a, b) => a + b, 0) / list.length) : 'нет данных'}</td></tr>`).join('');
  return `<details><summary>Показать таблицей</summary><div class="scroll"><table><tr><th>Час</th><th>Средняя мощность</th></tr>${rows}</table></div></details>`;
}

function statsView(points) {
  const { charged, used } = energy(points);
  return `<h2>Мощность за сутки</h2>
    <div class="legend"><span style="--c:var(--plot-charge)">Заряд</span><span style="--c:var(--plot-discharge)">Разряд</span></div>
    <div class="plot"></div>
    ${row('Получено за сутки', num(charged / 1000, 2) + ' кВт·ч')}${row('Отдано за сутки', num(used / 1000, 2) + ' кВт·ч')}
    ${hourlyTable(points)}`;
}

function drawChart(box, points) {
  const W = box.clientWidth, H = 240, L = 52, R = 10, T = 12, B = 28;
  if (!W) return;
  const top = Math.max(100, Math.ceil(Math.max(...points.map(q => Math.abs(q.p))) / 250) * 250);
  const t0 = points[0].t, t1 = points.at(-1).t;
  const x = t => L + (t - t0) / (t1 - t0) * (W - L - R);
  const y = p => T + (top - p) / (2 * top) * (H - T - B);
  // Непрерывные участки: там, где данных не было, на графике пропуск.
  const runs = points.reduce((list, q) => {
    if (q.p === null) list.push([]); else list.at(-1).push(q);
    return list;
  }, [[]]).filter(run => run.length);
  const line = (run, clip) => 'M' + run.map(q => `${x(q.t).toFixed(1)} ${y(clip(q.p)).toFixed(1)}`).join('L') + (run.length === 1 ? 'h1' : '');
  const area = (clip, color) => runs.map(run => `<path fill="${color}" fill-opacity=".3" d="${line(run, clip)}V${y(0)}H${x(run[0].t)}Z"/><path fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" d="${line(run, clip)}"/>`).join('');
  const grid = [top, top / 2, 0, -top / 2, -top].map(w =>
    `<path stroke-width="${w ? 1 : 2.5}" stroke="${w ? '#213c4c' : '#5d7c8d'}" d="M${L} ${y(w)}H${W - R}"/><text x="${L - 8}" y="${y(w)}" dy=".35em" text-anchor="end">${w < 0 ? '−' : ''}${Math.abs(w)}</text>`).join('');
  const every = W < 500 ? 6 : 3;
  const ticks = points.filter(q => { const d = new Date(q.t); return !d.getMinutes() && d.getHours() % every === 0 && x(q.t) > L + 16 && x(q.t) < W - 24; })
    .map(q => `<text x="${x(q.t)}" y="${H - 6}" text-anchor="middle">${clock(q.t)}</text>`).join('');
  box.innerHTML = `<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Мощность за сутки в ваттах, выше нуля заряд, ниже разряд">
    ${area(p => Math.max(0, p), 'var(--plot-charge)')}${area(p => Math.min(0, p), 'var(--plot-discharge)')}${grid}${ticks}
    <g class="cursor" visibility="hidden"><path stroke="#a5bccb" d="M0 ${T}V${H - B}"/><circle r="5" fill="#f5faff" stroke="#0c2030" stroke-width="2"/></g></svg><div class="tip" hidden></div>`;

  const cursor = box.querySelector('.cursor'), tip = box.querySelector('.tip');
  box.onpointermove = box.onpointerdown = e => {
    const px = e.clientX - box.getBoundingClientRect().left;
    const k = Math.round((px - L) / (W - L - R) * (points.length - 1));
    const q = points[Math.max(0, Math.min(points.length - 1, k))];
    cursor.setAttribute('visibility', 'visible');
    cursor.setAttribute('transform', `translate(${x(q.t)} 0)`);
    cursor.querySelector('circle').setAttribute('cy', y(q.p ?? 0));
    tip.hidden = false;
    tip.textContent = `${clock(q.t)} · ${q.p === null ? 'нет данных' : signedWatts(q.p)}`;
    tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, x(q.t) - tip.offsetWidth / 2)) + 'px';
  };
  box.onpointerleave = () => { tip.hidden = true; cursor.setAttribute('visibility', 'hidden'); };
}

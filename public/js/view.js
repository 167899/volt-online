// Чистые функции: снимок показаний → разметка.
const num = (v, n = 1) => v.toFixed(n).replace('.', ',').replace('-', '−');
const duration = h => `${Math.floor(h)} ч ${String(Math.floor(h * 60) % 60).padStart(2, '0')} мин`;
const clock = t => new Date(t).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
const temp = t => t < -50 || t > 160 ? '—' : `${num(t)} °C`; // вне пределов — датчика нет
// «в 16:27», а если не сегодня — «26.12 в 16:27».
const moment = t => (new Date(t).toDateString() === new Date().toDateString() ? '' : new Date(t).toLocaleDateString('ru', { day: '2-digit', month: '2-digit' }) + ' ') + 'в ' + clock(t);
const row = (name, value) => `<div class="row"><span>${name}</span><b>${value}</b></div>`;
const onOff = x => x ? 'включён' : 'выключен';

// Биты ошибок JK BMS, названия те же, что в Volt.
const BMS_FAULTS = ['Сопротивление проводов', 'Перегрев MOSFET', 'Проверьте число ячеек', '', 'Батарея полностью заряжена', 'Перенапряжение батареи', 'Превышен ток заряда', 'КЗ при заряде', 'Перегрев при заряде', 'Холодно для заряда', 'Нет связи с сопроцессором', 'Низкое напряжение ячейки', 'Низкое напряжение батареи', 'Превышен ток разряда', 'КЗ при разряде', 'Перегрев при разряде', 'Сбой MOSFET заряда', 'Сбой MOSFET разряда', 'GPS отключён', 'Смените пароль настроек', 'Разряд не включился', 'Перегрев батареи', 'Сбой термодатчика', 'Сбой модуля PL', 'Защита от КЗ не сброшена', 'Ток разряда выше порога II', 'Ток разряда выше порога III', 'Холодно для разряда', 'Блокировка GPS'];
const FULL_BIT = 4; // «полностью заряжена» — не ошибка
function faults(mask) {
  const list = [];
  for (let bit = 0; bit < 32; bit++)
    if (bit !== FULL_BIT && (mask >>> bit & 1)) list.push(BMS_FAULTS[bit] || `Неизвестный сигнал №${bit}`);
  return list;
}

// Тот же значок Check Engine, что в Volt.
const ENGINE_LAMP = '<svg class="lamp" viewBox="0 0 64 46" fill="none" stroke="currentColor" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 4H37M28 4V11M3 17V35M3 26H10M10 17H16L21 11H40L45 17H50V23H54L58 17H61V37H58L54 31H50V37L45 42H24L17 35H10Z"/></svg>';

const ICONS = {
  charge: 'M10 3V11M22 3V11M5 11H27V15A11 11 0 0 1 5 15ZM16 26V30',
  discharge: 'M19 2L5 18H15L12 30L27 13H17Z',
  idle: 'M11 7V25M21 7V25',
};
const FLOWS = {
  charge: { title: 'Заряд', tone: 'var(--charge)', eta: 'До полного заряда' },
  discharge: { title: 'Разряд', tone: 'var(--discharge)', eta: 'До полного разряда' },
  idle: { title: 'Покой', tone: 'var(--muted)', eta: '' },
};
const flowOf = d => Math.abs(d.i) < .1 ? 'idle' : d.i > 0 ? 'charge' : 'discharge';
const socTone = s => s < 10 ? 'var(--danger)' : s < 20 ? 'var(--discharge)' : 'var(--charge)';

const isFilling = d => flowOf(d) === 'charge' && d.s < 100;

// Экран перерисовывается каждые 2 секунды. Сдвиг по часам не даёт анимациям начинаться заново.
const FILL_MS = 2400, FLOW_MS = 650;
const phase = period => `-${Date.now() % period}ms`;

// Откуда и куда идёт перелив. Как в Volt: оценка по напряжениям, сама BMS номера групп не сообщает.
function balanceRoute(d) {
  const from = d.c.indexOf(Math.max(...d.c)), to = d.c.indexOf(Math.min(...d.c));
  const unique = i => d.c.indexOf(d.c[i]) === d.c.lastIndexOf(d.c[i]);
  return d.bal && d.ba && from !== to && unique(from) && unique(to) ? { from, to } : null;
}

const INVERTER_MAX = 1300;
function inverterView(watts) {
  if (watts === null) return row('Инвертор', 'нет нагрузки');
  const state = watts > 1100 ? 'Инвертор: перегруз' : watts > 900 ? 'Инвертор: высокая нагрузка' : 'Инвертор';
  const hidden = Math.max(0, 100 - watts / INVERTER_MAX * 100);
  return row(state, `≈ ${watts} Вт`) +
    `<div class="track"><i style="clip-path:inset(0 ${hidden}% 0 0)"></i></div>
     <div class="scale"><span style="left:0">0</span><span style="left:69.2%">900</span><span style="left:84.6%">1100</span><span style="left:100%">1300</span></div>`;
}

function homeView(d) {
  const kind = flowOf(d), flow = FLOWS[kind];
  const hours = kind === 'idle' ? 0 : (kind === 'charge' ? d.cap - d.left : d.left) / Math.abs(d.i);
  const eta = d.s === 100 && kind !== 'discharge' ? '<small>Полностью заряжена</small>'
    : kind === 'idle' ? '' : `<small>${flow.eta}</small><span class="eta">≈ ${duration(hours)}</span>`;
  return `<div class="ring ${isFilling(d) ? 'filling' : ''}" style="--pct:${d.s}%;--tone:${socTone(d.s)};--phase:${phase(FILL_MS)}">
      <b>${d.s}%</b>${eta}</div>
    <div class="flow" style="--tone:${flow.tone}">
      <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[kind]}"/></svg>
      <span>${flow.title}</span><strong>${Math.round(Math.abs(d.v * d.i))} Вт</strong></div>
    ${row('Остаток ёмкости', `${num(d.left)} из ${num(d.cap, d.cap % 1 ? 1 : 0)}&nbsp;А·ч`)}
    ${row('Напряжение', num(d.v) + ' В')}${row('Ток', num(d.i) + ' А')}${row('Температура батареи', temp(d.temp[0]))}
    ${row('Вентилятор', fanState(d.fan))}
    ${inverterView(d.acWatts)}`;
}

// Значок вентилятора из Volt.
const FAN_ICON = '<svg viewBox="0 0 36 36" fill="currentColor" aria-hidden="true"><circle cx="18" cy="18" r="3"/>' +
  [0, 90, 180, 270].map(a => `<path transform="rotate(${a} 18 18)" d="M15 15C8 6 19 0 25 4Q29 8 23 10Q19 11 19 14Z"/>`).join('') + '</svg>';
const fanState = fan => !fan ? 'не подключён' : fan.on ? 'работает' : 'выключен';

// Линия перелива над группами: из отдающей в принимающую.
function transferView(route, count) {
  if (!route) return '<div class="transfer"></div>';
  const x = i => (i + .5) / count * 100;
  return `<div class="transfer" style="--phase:${phase(FLOW_MS)}">
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path d="M${x(route.from)} 30V4H${x(route.to)}V24" vector-effect="non-scaling-stroke"/></svg>
    <i style="left:${x(route.to)}%"></i></div>`;
}

function batteryView(d) {
  const spread = Math.max(...d.c) - Math.min(...d.c);
  const route = balanceRoute(d);
  const role = i => i === route?.from ? 'gives' : i === route?.to ? 'takes' : '';
  const banks = d.c.map((mv, i) => `<div class="${role(i)}">
    <div class="jar"><i></i><b>${d.s}%</b></div><small>Группа ${i + 1}</small><b class="v">${num(mv / 1000, 3)} В</b><small>${num(d.r[i])} мОм</small></div>`).join('');
  return `<h2>Батарея</h2>${transferView(route, d.c.length)}
    <div class="banks ${isFilling(d) ? 'filling' : ''}" style="--soc:${d.s}%;--phase:${phase(FILL_MS)}">${banks}</div>
    <p class="route">${route ? `Группа ${route.from + 1} отдаёт → ${route.to + 1} принимает` : ''}</p>
    ${row('Разброс напряжений', spread + ' мВ')}
    ${row('Балансировка', d.bal ? 'включена, ' + num(Math.abs(d.ba), 2) + ' А' : 'выключена')}
    ${row('Ячейки, датчики 1 и 2', `${temp(d.temp[0])} и ${temp(d.temp[1])}`)}
    ${row('Температура BMS', temp(d.temp[2]))}
    ${row('MOS заряда', onOff(d.chg))}${row('MOS разряда', onOff(d.dis))}
    ${row('Циклы', d.cycles)}
    ${row('Ошибки', faults(d.err).join(', ') || 'нет')}`;
}

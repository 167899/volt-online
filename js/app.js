const $ = id => document.getElementById(id);
const REFRESH_MS = 3000;
const HISTORY_MS = 5 * 60000;
const STALE_MS = 30000; // столько без новых данных считаем потерей связи
const TABS = [
  ['home', 'Главная', 'M3 10L12 3 21 10V21H15V14H9V21H3Z'],
  ['battery', 'Батарея', 'M2 6H20V18H2ZM22 10V14M6 10V14M10 10V14M14 10V14'],
  ['stats', 'Статистика', 'M3 21V14H7V21ZM10 21V9H14V21ZM17 21V3H21V21Z'],
];
let points = [];
let historyAt = 0;
let shown = null; // последние полученные показания
let timer = 0;

function openTab(id) {
  for (const [name] of TABS) $(name).classList.toggle('open', name === id);
  for (const b of $('tabs').children)
    b.dataset.tab === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  scrollTo(0, 0);
  redrawChart();
}

function redrawChart() {
  const box = document.querySelector('.plot');
  if (box) drawChart(box, points);
}

function setText(el, text, prefix = '') {
  el.hidden = !text;
  if (el.textContent !== text) el.innerHTML = text && `${prefix}<span>${text}</span>`;
}

function lostMessage(offline) {
  if (offline) return 'Сайт не отвечает. Проверьте интернет на этом устройстве.';
  return `Последние данные получены ${moment(shown.at)}. Проверьте, что Mac включён, не спит и Volt подключён к батарее.`;
}

function showLink(lost, offline) {
  $('station').classList.toggle('stale', lost);
  $('link').classList.toggle('lost', lost);
  $('link').innerHTML = `<span>${lost ? 'Нет связи' : 'На связи'}</span>`;
  setText($('alert'), lost ? lostMessage(offline) : '');
}

// В шапке мало места: первая ошибка и число остальных. Полный список — в разделе «Батарея».
function showFault(d) {
  const [first = '', ...rest] = faults(d.err);
  setText($('fault'), first + (rest.length ? ` +${rest.length}` : ''), ENGINE_LAMP);
}

function show(offline) {
  if (!shown) {
    $('home').innerHTML = $('battery').innerHTML = `<p class="empty">${offline ? lostMessage(true) : 'Станция ещё не прислала ни одного показания.'}</p>`;
    $('link').textContent = '';
    return;
  }
  const lost = offline || Date.now() - shown.at > STALE_MS;
  showLink(lost, offline);
  showFault(shown);
  $('home').innerHTML = homeView(shown);
  $('battery').innerHTML = batteryView(shown);
  $('cooling').hidden = lost || !shown.fan?.on;
}

async function refreshHistory() {
  if (Date.now() - historyAt < HISTORY_MS) return;
  points = await source.history();
  historyAt = Date.now();
  const open = $('stats').querySelector('details')?.open;
  $('stats').innerHTML = statsView(points);
  if (open) $('stats').querySelector('details').open = true;
  redrawChart();
}

async function refresh() {
  clearTimeout(timer);
  let offline = false;
  try {
    shown = await source.snapshot();
    openStation();
    await refreshHistory();
  } catch (e) {
    if (e instanceof source.NeedLogin) return openLogin();
    offline = true;
    openStation();
  }
  show(offline);
  clearTimeout(timer);
  if (!document.hidden) timer = setTimeout(refresh, REFRESH_MS);
}

function openLogin() {
  $('station').hidden = true;
  $('login').hidden = false;
  $('password').focus();
}

function openStation() {
  if (!$('station').hidden) return;
  $('login').hidden = true;
  $('station').hidden = false;
  openTab('home');
}

$('cooling').innerHTML = FAN_ICON;
$('tabs').innerHTML = TABS.map(([id, title, path]) =>
  `<button data-tab="${id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>${title}</button>`).join('');
$('tabs').onclick = e => { const b = e.target.closest('button'); if (b) openTab(b.dataset.tab); };
$('login').onsubmit = async e => {
  e.preventDefault();
  const error = await source.login($('password').value).catch(() => 'Нет соединения с сайтом.');
  $('loginError').textContent = error;
  if (error) return;
  $('password').value = '';
  refresh();
};
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('login').hidden) refresh(); });
addEventListener('resize', redrawChart);
refresh();

// Макет: придуманные показания вместо сервера. На хостинг не выкладывается.
// Запуск: php -S 127.0.0.1:4195 -t public dev/router.php
const source = (() => {
  const CAPACITY = 144;
  const SCENARIOS = {
    discharge: { title: 'Разряд', ac: 300, watts: -330, err: 0 },
    charge: { title: 'Заряд', ac: null, watts: 500, err: 0 },
    balance: { title: 'Балансировка', ac: null, watts: 69, err: 0 },
    idle: { title: 'Покой', ac: null, watts: 0, err: 0 },
    fault: { title: 'Ошибка BMS', ac: 1180, watts: -1297, err: 1 << 1 },
    lost: { title: 'Нет связи', ac: 300, watts: -330, err: 0 },
  };
  // Балансировка в макете: перелив 3 → 2, затем 1 → 4, как в демо Volt.
  const TRANSFERS = [
    { c: [3462, 3430, 3482, 3455], bal: 1, ba: .92 },
    { c: [3500, 3489, 3491, 3474], bal: 1, ba: .78 },
  ];
  const REST = { c: [3301, 3298, 3302, 3299], bal: 0, ba: 0 };
  let scenario = 'discharge';
  let lostSince = 0;
  let fanConnected = false; // датчик и вентилятор будут на ESP32, её пока нет

  // null — вентилятор не подключён. Включается сам по нагреву, сайт только показывает.
  const FAN_ON_TEMP = 45; // порог для макета, настоящий зададим в ESP32
  const fan = temp => fanConnected ? { on: temp >= FAN_ON_TEMP } : null;

  function snapshot() {
    const { ac, watts, err } = SCENARIOS[scenario];
    const now = Date.now();
    const wave = watts ? Math.sin(now / 2600) * 5 : 0;
    const balancing = scenario === 'balance';
    const cells = balancing ? TRANSFERS[Math.floor(now / 6500) % 2] : REST;
    const volts = cells.c.reduce((a, b) => a + b) / 1000;
    const soc = balancing ? 90 : 78;
    const bmsTemp = err ? 92 : 31;
    return {
      at: scenario === 'lost' ? lostSince : now,
      v: volts, i: (watts + wave) / volts, s: soc,
      cap: CAPACITY, left: CAPACITY * soc / 100,
      ...cells, r: [.4, .5, .4, .5],
      temp: [26, 25, bmsTemp], cycles: 18,
      err, chg: 1, dis: 1,
      acWatts: ac, fan: fan(bmsTemp),
    };
  }

  // Мощность за сутки, точка каждые 5 минут: + заряд, − разряд.
  function history() {
    const step = 5 * 60000, end = Math.floor(Date.now() / step) * step;
    return Array.from({ length: 289 }, (_, k) => {
      const t = end - (288 - k) * step, date = new Date(t);
      const h = date.getHours() + date.getMinutes() / 60;
      const ripple = Math.sin(k * 1.7) * 14 + Math.sin(k * .41) * 22;
      const p = h >= 1 && h < 4 ? 480 + ripple / 3
        : h >= 7 && h < 9 ? -210 + ripple
        : h >= 12 && h < 14 ? 360 + ripple
        : h >= 17 && h < 22 ? -310 + ripple * 2
        : 0;
      return { t, p };
    });
  }

  function choose(name) {
    scenario = name;
    lostSince = name === 'lost' ? Date.now() - 12 * 60000 : 0;
  }

  function strip() {
    const box = document.createElement('div');
    box.className = 'mock';
    const render = () => {
      box.innerHTML = '<span>Макет, данные придуманы</span><div>' + Object.entries(SCENARIOS).map(([id, s]) =>
        `<button data-id="${id}" aria-pressed="${id === scenario}">${s.title}</button>`).join('') +
        `</div><button id="esp" aria-pressed="${fanConnected}">ESP32 подключена</button>`;
    };
    box.onclick = e => {
      if (e.target.id === 'esp') fanConnected = !fanConnected;
      else if (e.target.dataset.id) choose(e.target.dataset.id);
      else return;
      render();
      refresh();
    };
    render();
    document.getElementById('station').prepend(box);
  }
  addEventListener('DOMContentLoaded', strip);

  return {
    NeedLogin: class extends Error {},
    login: async () => '',
    snapshot: async () => snapshot(),
    history: async () => history(),
  };
})();

// Источник данных: сервер. Макет (dev/demo-source.js) подставляет свой с теми же методами.
const source = (() => {
  class NeedLogin extends Error {}

  async function call(action, options) {
    const response = await fetch(`api.php?do=${action}`, { ...options, signal: AbortSignal.timeout(10000) });
    if (response.status === 401) throw new NeedLogin();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }

  return {
    NeedLogin,

    /** Текст ошибки или пустая строка, если вход удался. */
    async login(password) {
      const response = await fetch('api.php?do=login', { method: 'POST', body: JSON.stringify({ password }) });
      if (response.ok) return '';
      return { 401: 'Неверный пароль', 429: 'Слишком много попыток. Попробуйте через 15 минут.' }[response.status]
        || 'Сервер не отвечает. Попробуйте позже.';
    },

    /** Последние показания или null, если станция ещё ничего не присылала. */
    async snapshot() {
      const { station } = await call('state');
      return station && { ...station, at: Date.now() - station.ageMs };
    },

    async history() { return (await call('history')).points; },
  };
})();

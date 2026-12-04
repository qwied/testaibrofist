// ============ СЕЗОННЫЕ СОБЫТИЯ: ОХОТА ЗА ЯЙЦАМИ ============
/* Идея из messages.txt («Add easter eggs on events (christmas, valentines
   day, easter and more)» + «add a christmas map for christmas»): в дни
   праздников на картах прячутся декоративные яйца. Игрок находит яйцо
   касанием — сервер начисляет монеты. Позиции яиц считает сам клиент из
   seed (карта + день), поэтому комнатам и синхронизации они не нужны:
   у каждого они на своих местах, а сервер считает только сколько найдено.

   Окна событий (по месяцу и дню, год не важен):
   - winterfest: 1 декабря — 7 января (зимние яйца со снежинкой)
   - valentine:  10–16 февраля (яйца-сердечки)
   - easter:     2–19 апреля (пасхальные яйца)
   Между окнами события нет: /event/info отдаёт event: null, клиент
   ничего не рисует. */
'use strict';

const EVENTS = [
  { id: 'winterfest', name: 'Winterfest', from: [12, 1],  to: [1, 7],  color: '#38bdf8' },
  { id: 'valentine',  name: 'Valentine',  from: [2, 10],  to: [2, 16], color: '#f472b6' },
  { id: 'easter',     name: 'Easter',     from: [4, 2],   to: [4, 19], color: '#fbbf24' }
];

const EGG_LIMIT = 5;        // яиц в сутки на игрока
const COINS_PER_EGG = 2;    // монет за яйцо

function dayKey(ms) {
  const d = new Date(ms === undefined ? Date.now() : ms);
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}

function mdOf(d) { return [d.getMonth() + 1, d.getDate()]; }
function mdNum(p) { return p[0] * 100 + p[1]; }

/* Событие «сейчас»? Окно может переходить через новый год (winterfest). */
function nowEvent(ms) {
  const d = new Date(ms === undefined ? Date.now() : ms);
  const v = mdNum(mdOf(d));
  for (let i = 0; i < EVENTS.length; i++) {
    const e = EVENTS[i], a = mdNum(e.from), b = mdNum(e.to);
    const inside = a <= b ? (v >= a && v <= b) : (v >= a || v <= b); // a > b — окно через Новый год
    if (inside) return e;
  }
  return null;
}

/* До конца события (для обратного отсчёта на баннере). */
function msLeftEvent(ev, ms) {
  const d = new Date(ms === undefined ? Date.now() : ms);
  if (ev.id === 'winterfest') {
    // окно через Новый год: до 7 января следующего/текущего года
    let end = new Date(d.getFullYear() + 1, 0, 8).getTime();
    if (d.getMonth() === 0) end = new Date(d.getFullYear(), 0, 8).getTime();
    return Math.max(0, end - d.getTime());
  }
  const [em, ed] = ev.to;
  const end = new Date(d.getFullYear(), em - 1, ed + 1).getTime();
  return Math.max(0, end - d.getTime());
}

function register(app, acc) {
  const { currentUser, save } = acc;

  function eggState(u, ev) {
    const day = dayKey();
    const found = u && u.eggDay === day ? (u.eggCount || 0) : 0;
    return {
      event: ev ? { id: ev.id, name: ev.name, color: ev.color } : null,
      msLeft: ev ? msLeftEvent(ev) : 0,
      day: day,
      found: found,
      limit: EGG_LIMIT,
      coinsPerEgg: COINS_PER_EGG,
      total: u ? (u.eggTotal || 0) : 0,
      signed: !!u
    };
  }

  app.get('/event/info', (req, res) => {
    const u = currentUser(req);
    res.json(eggState(u, nowEvent()));
  });

  /* Клиент нашёл яйцо: { day: 'YYYY-M-D', n: номер яйца 0..N }. Сервер
     верит только своему счётчику за день: перевысить лимит нельзя,
     «найти» яйцо в день, когда события нет, — тоже. */
  app.post('/event/egg/take', (req, res) => {
    const u = currentUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const ev = nowEvent();
    if (!ev) return res.json({ status: 'error', message: 'No event now' });
    const day = dayKey();
    if (String(req.body && req.body.day || '') !== day) {
      return res.json({ status: 'error', message: 'Stale day' });
    }
    if (u.eggDay !== day) { u.eggDay = day; u.eggCount = 0; }
    if ((u.eggCount || 0) >= EGG_LIMIT) {
      return res.json({ status: 'error', message: 'All eggs found today', found: u.eggCount, limit: EGG_LIMIT });
    }
    u.eggCount = (u.eggCount || 0) + 1;
    u.eggTotal = (u.eggTotal || 0) + 1;
    let credited = 0;
    if (acc.creditCoins) credited = acc.creditCoins(u.name, COINS_PER_EGG);
    else { u.coins = (u.coins || 0) + COINS_PER_EGG; credited = COINS_PER_EGG; }
    save();
    res.json({
      status: 'success', coins: credited, eggs: u.coins,
      found: u.eggCount, limit: EGG_LIMIT, total: u.eggTotal
    });
  });
}

module.exports = { register, EVENTS, EGG_LIMIT, COINS_PER_EGG, nowEvent, dayKey, msLeftEvent };

// ============ ULTRA BRO: страница поддержки ============
/* Фото-идея IMG_3193: карточка подписки «ULTRA BRO» на чёрном фоне —
   красный заголовок, список привилегий, цена и большая кнопка JOIN.
   IMG_3195: раздел «Supporters» в нижнем меню сайта.
   Подписка здесь БЕЗ настоящих платежей: кнопка JOIN активирует статус
   ULTRA BRO у аккаунта (демо-режим сайта) — владелец позже подключит
   оплату, маршрут уже готов. Привилегии из карточки:
   - ULTRA BRO badge on profile  — бейдж в профиле (users.html)
   - Listed on supporters page   — имя в списке этой страницы
   - Early access of AIBROFIST 2 — метка раннего доступа
   - Custom chat color           — цветные реплики в чате (уже в игре)
   Модуль регистрируется так же, как остальные (register(app, acc)), —
   в песочнице offlineServer.js поднимает те же маршруты без сервера. */
'use strict';

const TIER = 'ultra';

function register(app, acc) {
  const { currentUser, save } = acc;

  function list(db) {
    return Object.values(db.users)
      .filter(u => u.supporter && u.supporter.tier === TIER)
      .sort((a, b) => (b.supporter.since || 0) - (a.supporter.since || 0))
      .slice(0, 200)
      .map(u => ({ name: u.name, since: u.supporter.since || 0, tier: u.supporter.tier }));
  }

  app.get('/supporters/list', (req, res) => {
    const db = acc.getDb();
    const me = currentUser(req);
    res.json({
      supporters: list(db),
      ultra: !!(me && me.supporter && me.supporter.tier === TIER) ?
        { active: true, since: me.supporter.since } : { active: false, since: 0 }
    });
  });

  app.post('/supporters/join', (req, res) => {
    const u = currentUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    if (u.supporter && u.supporter.tier === TIER) {
      return res.json({ status: 'success', already: true, since: u.supporter.since });
    }
    u.supporter = { since: Date.now(), tier: TIER };
    save();
    res.json({ status: 'success', since: u.supporter.since });
  });

  app.post('/supporters/leave', (req, res) => {
    const u = currentUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    if (u.supporter) { delete u.supporter; save(); }
    res.json({ status: 'success' });
  });
}

module.exports = { register, TIER, reload: () => {} };

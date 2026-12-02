// ============ ДОСТИЖЕНИЯ ============
/* Идея «Achievements system» из messages.txt: список вех, которые
   открываются сами по данным аккаунта (победы, очки, карты, монеты,
   друзья, косметика, стаж). Каждое достижение — разовая награда
   монетами. Открываются лениво, при первом запросе списка — тем же
   приёмом, что и ежедневные квесты: без таймеров и фоновых задач.

   /achievements        — свои (с прогрессом «до», где это возможно)
   /achievements?name=  — список игрока (открытые достижения видны всем) */
'use strict';

/* test(u) — достигнута ли веха. u — запись аккаунта.
   prog(u) — сколько уже сделано из need (для полоски прогресса). */
const ACHS = [
  { id: 'first_win',  reward: 5,  title: 'First victory',
    desc: 'Finish a race or survive a round of Hide and Seek',
    test: u => (u.score || 0) + (u.hsScore || 0) >= 1 },
  { id: 'marksman',   reward: 10, title: 'Marksman',
    desc: 'Reach 500 race points',
    test: u => (u.score || 0) >= 500, prog: u => [u.score || 0, 500] },
  { id: 'hunter',     reward: 10, title: 'Hunter',
    desc: 'Reach 300 Hide and Seek points',
    test: u => (u.hsScore || 0) >= 300, prog: u => [u.hsScore || 0, 300] },
  { id: 'rich',       reward: 15, title: 'Rich Bro',
    desc: 'Save up 1000 coins',
    test: u => (u.coins || 0) >= 1000, prog: u => [u.coins || 0, 1000] },
  { id: 'creator',    reward: 10, title: 'Map creator',
    desc: 'Publish your first map',
    test: u => (u.mapCount || 0) >= 1 },
  { id: 'prolific',   reward: 15, title: 'Prolific author',
    desc: 'Publish 5 maps',
    test: u => (u.mapCount || 0) >= 5, prog: u => [u.mapCount || 0, 5] },
  { id: 'streak7',    reward: 20, title: 'Week streak',
    desc: 'Finish the map of the day 7 days in a row',
    test: u => (u.dailyStreak || 0) >= 7, prog: u => [u.dailyStreak || 0, 7] },
  { id: 'sociable',   reward: 5,  title: 'Sociable',
    desc: 'Add 5 friends',
    test: u => Array.isArray(u.friends) && u.friends.length >= 5,
    prog: u => [Array.isArray(u.friends) ? u.friends.length : 0, 5] },
  { id: 'storyteller', reward: 5, title: 'Storyteller',
    desc: 'Write 40+ characters in your About me',
    test: u => String(u.about || '').length >= 40 },
  { id: 'collector',  reward: 15, title: 'Collector',
    desc: 'Own 5 cosmetic items',
    test: u => Array.isArray(u.cosmOwned) && u.cosmOwned.length >= 5,
    prog: u => [Array.isArray(u.cosmOwned) ? u.cosmOwned.length : 0, 5] },
  { id: 'stylish',    reward: 5,  title: 'Stylish',
    desc: 'Unlock site themes',
    test: u => !!u.themeUnlocked },
  { id: 'veteran',    reward: 20, title: 'Veteran',
    desc: 'Play for a year since signing up',
    test: u => u.joined && Date.now() - u.joined >= 365 * 864e5 }
];

function register(app, acc) {
  const { currentUser, save } = acc;
  const userOf = name => acc.getDb().users[acc.key(name)];

  // ленивое открытие: проверяем вехи, выдаём разовые награды
  function sync(u) {
    let changed = false;
    if (!u.ach || typeof u.ach !== 'object') u.ach = {};
    for (const a of ACHS) {
      if (u.ach[a.id]) continue;
      let hit = false;
      try { hit = !!a.test(u); } catch (e) { hit = false; }
      if (hit) {
        u.ach[a.id] = Date.now();
        u.coins = (u.coins || 0) + a.reward;
        if (acc.logCoins) acc.logCoins(u.name, a.reward);
        changed = true;
      }
    }
    if (changed) save();
    return changed;
  }

  function listFor(u, withProgress) {
    const done = (u.ach && typeof u.ach === 'object') ? u.ach : {};
    return ACHS.map(a => {
      const row = { id: a.id, title: a.title, desc: a.desc, reward: a.reward, done: !!done[a.id], at: done[a.id] || 0 };
      if (withProgress && !row.done && a.prog) {
        try {
          const p = a.prog(u);
          row.prog = Math.max(0, Math.min(1, (Number(p[0]) || 0) / (Number(p[1]) || 1)));
        } catch (e) {}
      }
      return row;
    });
  }

  app.get('/achievements', (req, res) => {
    const me = currentUser(req);
    const name = String(req.query.name || '').trim();
    if (name) {
      const u = userOf(name);
      if (!u) return res.json({ status: 'error', message: 'No such player' });
      sync(u);
      return res.json({ status: 'success', list: listFor(u, false), coins: (u.ach && Object.keys(u.ach).length) || 0 });
    }
    if (!me) return res.json({ status: 'error', message: 'Sign in first' });
    sync(me);
    res.json({ status: 'success', list: listFor(me, true), coins: Object.keys(me.ach).length });
  });
}

module.exports = { register, ACHS, reload: () => {} };

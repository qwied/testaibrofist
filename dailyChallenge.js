/* Ежедневный челлендж (идея #391 из messages.txt: «Daily challenge for
   special rewards»). Раз в сутки у всех игроков одна и та же задача — она
   выбирается детерминированно из даты, поэтому сервер после рестарта
   продолжает считать ту же задачу. Выполнение считается автоматически из
   тех же событий, что и монеты: монеты (coinsAwarded → hsCreditAndNotify),
   финиш гонки (raceFinish), спасение в прятках (hsAwardRoundEnd), поимка
   искателем (hsCatch), разные карты (hsStartRound + raceFinish).
   Награда особая — крупнее обычного дневного круга.

   Прогресс лежит на аккаунте: u.challenge = { date, coins, raceFinish,
   hsSurvive, hsCatch, maps: [..] }. Date смена — всё обнуляется. */
'use strict';

const REWARDS = { coins: 100, raceFinish: 150, hsSurvive: 150, hsCatch: 150, maps: 120 };

/* Пул задач: kind — счётчик в u.challenge, goal — сколько нужно,
   title/desc — ключи i18n и запасной текст. */
const POOL = [
  { kind: 'coins',      goal: 25, title: 'chalCoinsTitle', titleT: 'Pocket full of coins',      desc: 'Collect 25 coins today',        descT: 'Collect 25 coins today' },
  { kind: 'raceFinish', goal: 2,  title: 'chalRaceTitle',  titleT: 'Racing day',                desc: 'Finish 2 race runs today',      descT: 'Finish 2 race runs today' },
  { kind: 'hsSurvive',  goal: 2,  title: 'chalSurvTitle',  titleT: 'Untouchable',               desc: 'Survive 2 rounds as a hider',   descT: 'Survive 2 rounds as a hider' },
  { kind: 'hsCatch',    goal: 3,  title: 'chalCatchTitle', titleT: 'Gotcha, gotcha, gotcha',    desc: 'Catch 3 players as a seeker',   descT: 'Catch 3 players as a seeker' },
  { kind: 'maps',       goal: 3,  title: 'chalMapsTitle',  titleT: 'Map tourist',               desc: 'Play 3 different maps today',   descT: 'Play 3 different maps today' }
];

function dayKey(now) {
  const d = new Date(now || Date.now());
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
}

/* Детерминированный выбор задачи по дате: хэш строки даты % размер пула.
   Один и тот же день — одна и та же задача на всех и после рестарта. */
function pickOfDay(now) {
  const s = String(dayKey(now));
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return POOL[h % POOL.length];
}

function stateOf(u, now) {
  if (!u) return null;
  const today = dayKey(now);
  if (!u.challenge || typeof u.challenge !== 'object' || u.challenge.date !== today) {
    u.challenge = { date: today, coins: 0, raceFinish: 0, hsSurvive: 0, hsCatch: 0, maps: [] };
  }
  return u.challenge;
}

function progOf(ch, kind) {
  if (kind === 'maps') return Array.isArray(ch.maps) ? Math.min(ch.maps.length, 99) : 0;
  return Math.min(Number(ch[kind]) || 0, 9999);
}

/* Публичный снимок для клиента: задача дня, прогресс, награда, забрана ли. */
function snapshot(u, now) {
  const pick = pickOfDay(now);
  const ch = stateOf(u, now);
  const prog = ch ? progOf(ch, pick.kind) : 0;
  return {
    date: dayKey(now),
    kind: pick.kind,
    goal: pick.goal,
    title: pick.titleT,
    desc: pick.descT,
    reward: REWARDS[pick.kind],
    prog: prog,
    done: prog >= pick.goal,
    claimed: !!(ch && ch.claimed)
  };
}

/* +1 или +n к счётчику вида kind. kind='map' — отдельный путь: имя карты
   в списке дня (одна и та же карта считается один раз). */
function bump(u, kind, n, mapKey) {
  const ch = stateOf(u);
  if (!ch) return;
  if (kind === 'maps') {
    if (!Array.isArray(ch.maps)) ch.maps = [];
    if (mapKey && ch.maps.indexOf(mapKey) === -1 && ch.maps.length < 50) ch.maps.push(mapKey);
    return;
  }
  ch[kind] = (Number(ch[kind]) || 0) + (n || 1);
}

function register(app, acc) {
  const userOf = name => acc.getDb().users[acc.key(name)];
  const NOW = () => Date.now();

  app.get('/daily/challenge', (req, res) => {
    const u = acc.currentUser(req);
    res.json(Object.assign({ status: 'success', signed: !!u }, snapshot(u, NOW())));
  });

  app.post('/daily/challenge/claim', (req, res) => {
    const u = acc.currentUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const pick = pickOfDay(NOW());
    const ch = stateOf(u, NOW());
    if (ch.claimed) return res.json({ status: 'error', message: 'Already claimed today' });
    if (progOf(ch, pick.kind) < pick.goal) return res.json({ status: 'error', message: 'Challenge is not finished yet' });
    ch.claimed = true;
    const reward = REWARDS[pick.kind];
    u.coins = (u.coins || 0) + reward;
    acc.save();
    if (acc.logCoins) acc.logCoins(u.name, reward, 'dailyChallenge');
    res.json({ status: 'success', reward: reward, coins: u.coins, kind: pick.kind });
  });
}

module.exports = { register, snapshot, bump, pickOfDay, dayKey, POOL, REWARDS };

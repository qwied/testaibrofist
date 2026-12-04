// ============ ARCADE: МИНИ-ИГРЫ ============
/* Отдельная страница с мини-играми (идеи из messages.txt: «Tetris mode»,
   «3-in-a-row match-3», «Solo clicker», «Bomberman mode», «Maze mode»,
   «Secret Rooms and Droppers», «Floor-is-lava parkour» и «Официальный
   турнир»). Клиент рисует игры на canvas (arcade.js), сюда приходит
   только готовый счёт — по одной схеме с dailyRewards.js: монеты
   начисляет сервер, клиент лишь показывает анимацию.

   Монеты: за очки (score / per) с дневным потолком на игру, чтобы
   фарmination был бессмысленным, а за турнир — плоская награда за
   победу. Рекорды хранятся на аккаунте (arcadeBest), дневные
   начисления — рядом (arcadeToday) и обнуляются лениво, тем же
   приёмом, что и questDay в quests.js: без таймеров, при первом
   обращении после смены суток. */
'use strict';

/* per  — сколько очков дают одну монету (больше очков — больше монет, до cap)
   cap  — монет максимум за сутки с одной игры
   max  — правдоподобный потолок счёта: прислать больше нельзя (мусор/взлом) */
const GAMES = {
  tetris:  { per: 40, cap: 15, max: 200000 },
  match3:  { per: 30, cap: 15, max: 9999 },
  clicker: { per: 2,  cap: 10, max: 500 },
  bomber:  { per: 50, cap: 15, max: 9999 },
  maze:    { per: 20, cap: 15, max: 9999 },
  dropper: { per: 5,  cap: 15, max: 5000 },
  lava:    { per: 5,  cap: 15, max: 5000 },
  tourney: { per: 0,  cap: 25, max: 3 },  // не очки: 1 — победа в турнире
  /* Гаунтлет (идея «challenges mode ... there'll be a winner or 3 places»):
     не очки, а место на подиуме: 1/2/3 — золото/серебро/бронза. */
  gauntlet: { per: 0, cap: 20, max: 3 }
};

const DAY = 24 * 60 * 60 * 1000;

function dayKey(ms) {
  const d = new Date(ms === undefined ? Date.now() : ms);
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}

function register(app, acc) {
  const { currentUser, save } = acc;

  // ленивый сброс дневных начислений — как questDay в quests.js
  function fresh(u) {
    const key = dayKey();
    if (u.arcadeDay !== key) {
      u.arcadeDay = key;
      u.arcadeToday = {};
    }
    return u.arcadeToday || (u.arcadeToday = {});
  }

  function msLeft() {
    const d = new Date();
    const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    return Math.max(0, midnight - Date.now());
  }

  app.get('/arcade/status', (req, res) => {
    const u = currentUser(req);
    if (!u) return res.json({ guest: true, best: {}, today: {}, msLeft: msLeft() });
    res.json({
      guest: false,
      best: u.arcadeBest || {},
      today: fresh(u),
      limits: GAMES,
      msLeft: msLeft()
    });
  });

  app.post('/arcade/score', (req, res) => {
    const u = currentUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const game = String(req.body && req.body.game || '');
    const g = GAMES[game];
    if (!g) return res.json({ status: 'error', message: 'Unknown game' });
    const score = Math.floor(Number(req.body && req.body.score));
    if (!isFinite(score) || score < 0 || score > g.max) {
      return res.json({ status: 'error', message: 'Bad score' });
    }

    const best = u.arcadeBest || (u.arcadeBest = {});
    let isRecord = score > (best[game] || 0);
    if (game === 'gauntlet') {
      // у гаунтлета «лучше» = ниже место: рекорд — новое лучшее место на подиуме
      isRecord = score >= 1 && (best[game] === undefined || score < best[game]);
    }
    if (isRecord) best[game] = score;

    const today = fresh(u);
    let coins = 0;
    if (game === 'tourney') {
      // победа в турнире — плоская награда раз в сутки, очки тут только 0/1
      if (score >= 1) coins = Math.max(0, g.cap - (today.tourney || 0));
    } else if (game === 'gauntlet') {
      // подиум гаунтлета: место = очки (1..3), награда плоская по месту, раз в сутки
      const podium = { 1: 20, 2: 12, 3: 8 };
      coins = Math.max(0, Math.min(podium[score] || 0, g.cap - (today.gauntlet || 0)));
    } else {
      coins = Math.min(g.cap, Math.floor(score / g.per)) - (today[game] || 0);
      if (coins < 0) coins = 0;
    }
    today[game] = (today[game] || 0) + coins;
    if (coins > 0) {
      u.coins = (u.coins || 0) + coins;
      if (acc.logCoins) acc.logCoins(u.name, coins);
    }
    save();
    res.json({ status: 'success', coins, record: isRecord, best: best[game], coinsLeft: Math.max(0, g.cap - (today[game] || 0)) });
  });
}

module.exports = { register, GAMES, dayKey, reload: () => {} };

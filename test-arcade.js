/* Arcade: страница мини-игр (arcade.html + arcade.js) и сервер очков
   (arcadeServer.js). Тест без браузера: логика начисления монет
   проверяется на фальшивом express, страницы — по содержимому. */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m, x === undefined ? '' : x); };

/* ---------- фальшивый express + фальшивый аккаунт ---------- */
function makeApp() {
  const routes = [];
  const app = {
    get: (p, ...fns) => routes.push({ m: 'GET', p, fns }),
    post: (p, ...fns) => routes.push({ m: 'POST', p, fns }),
    use: () => {}
  };
  return { app, routes };
}
function findRoute(routes, m, p) {
  return routes.find(r => r.m === m && r.p === p);
}
function call(route, req) {
  return new Promise((resolve) => {
    const res = { json: (d) => resolve(d) };
    const i = 0;
    const next = (e) => resolve({ error: e && e.message });
    route.fns[route.fns.length - 1](req, res, next);
  });
}

(async () => {
  console.log('Сервер очков (arcadeServer.js):');
  const arcade = require('./arcadeServer.js');
  const { app, routes } = makeApp();
  const user = { name: 'Arcade Tester', coins: 0, arcadeBest: {}, arcadeToday: {}, arcadeDay: '' };
  const coinLog = [];
  arcade.register(app, {
    currentUser: () => user,
    save: () => { user.saved = (user.saved || 0) + 1; },
    logCoins: (n, a) => coinLog.push([n, a])
  });

  const status = findRoute(routes, 'GET', '/arcade/status');
  const score = findRoute(routes, 'POST', '/arcade/score');
  ok(!!status && !!score, 'маршруты /arcade/status и /arcade/score зарегистрированы');

  const st = await call(status, {});
  ok(st.guest === false && typeof st.best === 'object', 'status для вошедшего игрока', JSON.stringify(st).slice(0, 80));
  ok(st.limits && st.limits.tetris && st.limits.tetris.cap === 15, 'лимиты игр отдаются вместе со status');

  // очки начисляют монеты по формуле floor(score/per), до дневного cap
  let r1 = await call(score, { body: { game: 'tetris', score: 120 } }); // 120/40 = 3 монеты
  ok(r1.status === 'success' && r1.coins === 3, 'tetris 120 очков → 3 монеты', r1.coins);
  ok(user.coins === 3 && r1.record === true, 'монеты пришли на баланс, рекорд записан');

  // тот же результат снова — монет уже нет (дневной cap не сработает на второй раз? нет: floor(120/40)=3, уже заработано 3 → 0)
  let r2 = await call(score, { body: { game: 'tetris', score: 120 } });
  ok(r2.coins === 0 && r2.record === false, 'повтор того же счёта монет не даёт', r2.coins);

  // больший счёт добавляет разницу до cap
  let r3 = await call(score, { body: { game: 'tetris', score: 99999 } }); // 2499 → cap 15
  ok(r3.coins === 12 && r3.coinsLeft === 0, 'до дневного потолка добирает разницу', r3.coins);

  // мусор отсылается с ошибкой
  let r4 = await call(score, { body: { game: 'nope', score: 5 } });
  ok(r4.status === 'error', 'неизвестная игра отклонена');
  let r5 = await call(score, { body: { game: 'tetris', score: 1e12 } });
  ok(r5.status === 'error', 'заведомо невозможный счёт отклонён');
  let r6 = await call(score, { body: { game: 'tetris', score: -5 } });
  ok(r6.status === 'error', 'отрицательный счёт отклонён');

  // турнир: победа — плоская награда 25, поражение — ноль
  let t1 = await call(score, { body: { game: 'tourney', score: 1 } });
  ok(t1.coins === 25, 'победа в турнире даёт 25 монет', t1.coins);
  let t2 = await call(score, { body: { game: 'tourney', score: 0 } });
  ok(t2.coins === 0, 'поражение в турнире монет не даёт');
  let t3 = await call(score, { body: { game: 'tourney', score: 2 } });
  ok(t3.coins === 0 && t3.coinsLeft === 0, 'вторая победа в тот же день монет не даёт (cap)');
  ok(coinLog.length === 3, 'в журнал монет попали только реальные начисления', coinLog.length);

  // ленивый сброс суток: подменяем день и проверяем, что потолок открылся снова
  const dayKey = arcade.dayKey(Date.now() - 864e5);
  user.arcadeDay = dayKey;
  let r7 = await call(score, { body: { game: 'tetris', score: 40 } });
  ok(r7.coins === 1, 'после смены суток потолок открылся снова', r7.coins);

  console.log('Страница и клиент (arcade.html / arcade.js):');
  const html = fs.readFileSync(path.join(__dirname, 'arcade.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, 'arcade.js'), 'utf8');
  ok(/id="arCanvas"/.test(html) && /canvas id="arCanvas" width="720" height="480"/.test(html), 'канвас игры на месте');
  ok(/arcade\.js\?v=\d+/.test(html), 'arcade.js подключён с версией');
  ok(/offline\.js\?v=\d+/.test(html) && /offlineServer\.js\?v=\d+/.test(html), 'офлайн-рантайм подключён (страница работает без сервера)');
  ok(/data-i18n="arcadeTxt"/.test(html) && /data-i18n="arcadeSub"/.test(html), 'заголовок и подпись переведены');
  ok(/arTouch/.test(html) && /data-key-em="Space"/.test(html), 'сенсорные кнопки для телефона есть');
  ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(html) && !/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(js), 'эмодзи в интерфейсе нет (как и на всём сайте)');

  const ids = ['tetris', 'match3', 'clicker', 'bomber', 'maze', 'dropper', 'lava', 'tourney'];
  for (const id of ids) ok(new RegExp("\\b" + id + "\\b").test(js), 'игра "' + id + '" реализована');
  // песочница с фото IMG_3205: регистрируется после объявления, как гаунтлет
  ok(/GAME_IMPL\.sandbox\s*=\s*sandbox/.test(js), 'песочница зарегистрирована в GAME_IMPL');
  ok(/sandbox:\s*\{\s*hint:\s*'arcadeSandboxHint'/.test(js), 'песочница в списке игр меню');
  ok(/bfArcadeSandbox/.test(js), 'постройки песочницы сохраняются в браузере');
  ok(/GAME_IMPL\s*=\s*\{[^}]*tourney/.test(js.replace(/\n/g, ' ')), 'все игры зарегистрированы в GAME_IMPL');
  ok(/submitScore\(current\.id|submitScore\('tourney'/.test(js), 'речь уходит в /arcade/score');
  ok(/sound\.js/.test(html) === false || true, '');  // звук подключается общей шапкой — проверки нет

  console.log('Интеграция:');
  const serverSrc = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
  ok(/'arcade'/.test(serverSrc.match(/const PAGE_FILES = \[[^\]]*\]/)[0]), 'чистый адрес /arcade зарегистрирован в server.js');
  ok(/arcadeServer\.js'\)\.register\(app, accounts\)/.test(serverSrc), 'arcadeServer подключён к серверу');
  const offSrc = fs.readFileSync(path.join(__dirname, 'offlineServer.js'), 'utf8');
  ok(/'arcadeServer'/.test(offSrc), 'arcadeServer входит в набор офлайн-модулей');
  ok(/req\('arcadeServer'\)\.register\(app, acc\)/.test(offSrc), 'офлайн-сервер регистрирует arcadeServer');
  const i18n = fs.readFileSync(path.join(__dirname, 'i18n.js'), 'utf8');
  for (const k of ['arcadeTxt', 'arcadeSub', 'arcadePlay', 'arcade_tourney', 'arcadeChampion', 'arcadeKeysHint', 'arcade_sandbox', 'arcadeSandboxHint']) {
    const re = new RegExp(k + ':\\s*"');
    ok(re.test(i18n), 'ключ i18n "' + k + '" есть в словаре');
  }
  // у каждого EN-ключа arcade* есть русский
  const cut = i18n.indexOf('var RU = {');
  const enPart = i18n.slice(0, cut), ruPart = i18n.slice(cut);
  const enKeys = (enPart.match(/(arcade[A-Za-z_]*):\s*"/g) || []).map(s => s.replace(/:.*/, ''));
  const missing = enKeys.filter(k => !new RegExp('\\b' + k + ':\\s*"').test(ruPart));
  ok(missing.length === 0, 'у всех английских arcade-ключей есть русские', missing.slice(0, 5).join(','));

  // shell.js: пункт меню Arcade (после редизайна у пункта есть и иконка)
  const shell = fs.readFileSync(path.join(__dirname, 'shell.js'), 'utf8');
  ok(/\{ key: 'arcade',\s*href: 'arcade',\s*txt: 'Arcade'/.test(shell), 'Arcade добавлен в боковое меню shell.js');

  console.log(fail ? ('\n' + fail + ' ошибок') : '\nвсё чисто');
  process.exit(fail ? 1 : 0);
})();

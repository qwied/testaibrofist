/* Волна 2 идей из messages.txt: достижения (achievements.js), жалобы на
   игроков (reports.js + кнопки в профиле и в списке игроков), цензура
   мата (profanity.js + настройки), мастер тем (theme/colors), точный
   тик 120 Гц и категории магазина косметики. Тест без браузера. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m, x === undefined ? '' : x); };

function makeApp() {
  const routes = [];
  const app = { get: (p, ...fns) => routes.push({ m: 'GET', p, fns }), post: (p, ...fns) => routes.push({ m: 'POST', p, fns }), use: () => {} };
  return { app, routes };
}
const find = (routes, m, p) => routes.find(r => r.m === m && r.p === p);
const call = (route, req) => new Promise((resolve) => route.fns[route.fns.length - 1](req, { json: resolve }, () => resolve({ error: 'next' })));

(async () => {
  console.log('Достижения (achievements.js):');
  {
    const ach = require('./achievements.js');
    const { app, routes } = makeApp();
    const users = { 'tester': { name: 'Tester', coins: 0, score: 600, hsScore: 0, joined: Date.now() - 400 * 864e5 } };
    const log = [];
    ach.register(app, {
      getDb: () => ({ users }),
      key: n => String(n).toLowerCase(),
      currentUser: () => users['tester'],
      save: () => {},
      logCoins: (n, a) => log.push([n, a])
    });
    const GET = find(routes, 'GET', '/achievements');
    const r1 = await call(GET, { query: {} });
    ok(r1.status === 'success', 'свой список достижений отдаётся');
    const firstWin = r1.list.find(a => a.id === 'first_win');
    const marksman = r1.list.find(a => a.id === 'marksman');
    const veteran = r1.list.find(a => a.id === 'veteran');
    ok(firstWin && firstWin.done, '«Первая победа» открылась по очкам');
    ok(marksman && marksman.done, '«Меткий» открылся на 600 очках');
    ok(veteran && veteran.done, '«Ветеран» открылся по стажу');
    ok(users['tester'].coins === 5 + 10 + 20, 'разовые награды начислены (5+10+20)', users['tester'].coins);
    ok(log.length === 3, 'начисления попали в журнал монет', log.length);
    const r2 = await call(GET, { query: {} });
    ok(r2.list.find(a => a.id === 'first_win').done && r2.list.every(a => !a.prog || !a.done), 'повторный запрос не начисляет повторно');
    const rich = r2.list.find(a => a.id === 'rich');
    ok(rich && !rich.done && rich.prog > 0 && rich.prog < 1, 'у незакрытых есть прогресс 0..1', rich && rich.prog);
    const r3 = await call(GET, { query: { name: 'Tester' } });
    ok(r3.status === 'success' && r3.list.length === ach.ACHS.length, 'список другого игрока по ?name= работает');
    const r4 = await call(GET, { query: { name: 'Ghost404' } });
    ok(r4.status === 'error', 'несуществующий игрок даёт ошибку');
    ok(ach.ACHS.every(a => a.title && a.desc && a.reward >= 1), 'у всех достижений есть название, описание и награда');
  }

  console.log('Жалобы (reports.js):');
  {
    const rep = require('./reports.js');
    const { app, routes } = makeApp();
    const owner = { name: 'OwnerGuy', owner: true };
    rep.register(app, {
      currentUser: () => owner,
      isOwner: u => !!(u && u.owner),
      save: () => {}
    });
    const POST = find(routes, 'POST', '/report');
    const LIST = find(routes, 'GET', '/owner/reports');
    const CLOSE = find(routes, 'POST', '/owner/reports/close');
    const bad = await call(POST, { body: { name: 'Cheater', reason: 'nonsense' } });
    ok(bad.status === 'error', 'неизвестная причина отклоняется');
    const self = await call(POST, { body: { name: 'ownerGuy', reason: 'cheating' } });
    ok(self.status === 'error', 'на себя пожаловаться нельзя');
    const good = await call(POST, { body: { name: 'Cheater', reason: 'cheating', text: 'flies through walls' } });
    ok(good.status === 'success', 'жалоба принимается');
    const spam = await call(POST, { body: { name: 'Cheater', reason: 'abuse' } });
    ok(spam.status === 'error', 'вторую жалобу за 5 минут не даёт (антиспам)');
    const list = await call(LIST, {});
    ok(list.status === 'success' && list.list.length === 1, 'владелец видит жалобу');
    ok(list.list[0].name === 'Cheater' && list.list[0].from === 'OwnerGuy', 'в жалобе есть кто и на кого');
    const closed = await call(CLOSE, { body: { at: list.list[0].at } });
    ok(closed.status === 'success' && closed.closed === 1, 'жалоба закрывается');
    const after = await call(LIST, {});
    ok(after.list.length === 0, 'разобранные жалобы исчезают из списка');
  }

  console.log('Цензура мата (profanity.js):');
  {
    const sandbox = { window: {}, localStorage: { getItem: () => null, setItem: () => {} } };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'profanity.js'), 'utf8'), sandbox, { timeout: 3000 });
    const P = sandbox.window.BFProfanity;
    ok(!!P, 'profanity.js создаёт window.BFProfanity');
    ok(P.on() === true, 'по умолчанию включена');
    const c1 = P.clean('what the fuck, dude');
    ok(c1.indexOf('***') !== -1 && c1.indexOf('fuck') === -1, 'мат заменён звёздочками', c1);
    const c2 = P.clean('Скажи это суке немедленно!');
    ok(c2.indexOf('*') !== -1, 'русский мат тоже цензурируется', c2);
    const c3 = P.clean('hello world, this is nice');
    ok(c3 === 'hello world, this is nice', 'чистая речь не портится');
    sandbox.localStorage.getItem = () => '0';
    ok(P.clean('fuck') === 'fuck', 'выключенная цензура ничего не меняет');
    sandbox.localStorage.getItem = () => '1';
    ok(P.clean('fuck') !== 'fuck', 'включается обратно');
  }

  console.log('Мастер тем (themes.js + theme.js):');
  {
    const themes = require('./themes.js');
    const { app, routes } = makeApp();
    const user = { name: 'Stylist', coins: 500, themeUnlocked: true, themeMode: 'light' };
    themes.register(app, {
      currentUser: () => user,
      save: () => {}
    });
    const GET = find(routes, 'GET', '/theme/get');
    const POSTC = find(routes, 'POST', '/theme/colors');
    const r0 = await call(GET, {});
    ok(Array.isArray(r0.colors) && r0.colors.length === 0, 'colors в /theme/get — пусто по умолчанию');
    const bad = await call(POSTC, { body: { colors: ['red', 'javascript:alert(1)'] } });
    ok(bad.status === 'error', 'не-HEX цвета отклоняются');
    const good = await call(POSTC, { body: { colors: ['#ff8800', '#22cc88', '#3366ff'] } });
    ok(good.status === 'success' && good.colors.length === 3, '3 HEX-цвета сохраняются');
    ok(user.themeColors.length === 3 && user.themeColors[0] === '#ff8800', 'цвета легли на аккаунт');
    const r1 = await call(GET, {});
    ok(r1.colors.length === 3, '/theme/get отдаёт сохранённые цвета');
    const many = await call(POSTC, { body: { colors: ['#111111', '#222222', '#333333', '#444444', '#555555'] } });
    ok(many.status === 'success' && many.colors.length === 4, 'больше четырёх цветов обрезается до четырёх');
    const none = await call(POSTC, { body: { colors: [] } });
    ok(none.status === 'error', 'пустой список отклоняется');

    // клиентская часть: apply() с цветами строит CSS-палитру
    const ctx = {
      window: { dispatchEvent: () => {}, addEventListener: () => {} },
      document: { documentElement: { getAttribute: () => null, dataset: {} }, head: { appendChild: () => {} }, createElement: () => ({ style: {} }) },
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      fetch: () => Promise.reject(new Error('offline')),
      CustomEvent: function () {},
      performance: { now: () => 0 }
    };
    ctx.window = ctx;   // theme.js пишет window.BFTheme
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'theme.js'), 'utf8'), ctx, { timeout: 5000 });
    ok(typeof ctx.BFTheme.setColors === 'function', 'theme.js даёт BFTheme.setColors');
    ok(typeof ctx.BFTheme.apply === 'function', 'BFTheme.apply на месте');
    const css = ctx.BFTheme.css(ctx.BFTheme.palette(['#ff8800']), 'light');
    ok(css.indexOf('--blue:#') !== -1 && css.indexOf('html{background') !== -1, 'палитра собирается в CSS с переменными');
    const dark = ctx.BFTheme.css(ctx.BFTheme.palette(['#ff8800']), 'dark');
    ok(dark.indexOf('#16181d') !== -1, 'тёмная тема монохромная');
  }

  console.log('Страницы и настройки:');
  {
    const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
    const game = read('game.html');
    const gamejs = read('game.js');
    const account = read('account.js');
    const users = read('users.html');
    const avatar = read('avatar.html');
    const ownerjs = read('owner.js');
    const shell = read('shell.js');

    ok(/profanity\.js\?v=\d+/.test(game), 'game.html подключает profanity.js');
    ok(/BFProfanity\.clean/.test(gamejs), 'game.js чистит реплики через BFProfanity');
    ok(/data-pa="report"/.test(gamejs) && /reportGo/.test(gamejs), 'в списке игроков есть кнопка жалобы с причинами');
    ok(/TICK_MS/.test(game) && /bfTickRate/.test(game), 'game.html читает настройку точного тика');
    ok(/while\(acc >= TICK_MS && g < TICK_MAX\)/.test(game), 'цикл физики использует точный тик');
    ok(/bfCensorRow/.test(account) && /bfTickRow/.test(account), 'в настройках есть цензура и точный тик');
    ok(/bfColorsGo/.test(account) && /setColors/.test(account), 'в настройках есть мастер цветов темы');
    ok(/upReport/.test(users) && /upAch/.test(users), 'в профиле есть жалоба и достижения');
    ok(/data-filter/.test(avatar) && /cosmFilter/.test(avatar), 'в магазине есть категории');
    ok(/owPlayerRepList/.test(ownerjs) && /owner\/reports/.test(ownerjs), 'в панели владельца есть жалобы на игроков');
    ok(!/[\u{1F300}-\u{1FAFF}]/u.test(read('arcade.html')), 'эмодзи на новых страницах нет');

    // версии: изменённые файлы подняты на ВСЕХ страницах
    const versions = {};
    for (const f of fs.readdirSync(__dirname).filter(f => f.endsWith('.html'))) {
      const src = read(f);
      for (const m of src.matchAll(/(account|theme|owner|game|lobbyChat|shell|i18n)\.js\?v=(\d+)/g)) {
        versions[m[1]] = versions[m[1]] || new Set();
        versions[m[1]].add(m[2]);
      }
    }
    for (const k of Object.keys(versions)) {
      ok(versions[k].size === 1, 'версия ' + k + '.js одинакова на всех страницах', [...versions[k]].join(','));
    }
  }

  console.log(fail ? ('\n' + fail + ' ошибок') : '\nвсё чисто');
  process.exit(fail ? 1 : 0);
})();

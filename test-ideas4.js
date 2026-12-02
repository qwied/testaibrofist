/* Четвёртая волна идей из messages.txt — дизайн-ревизия + добор идей.
   Проверяются:
     1. Vote-kick — голосование за изгнание (#979): сервер + клиент
     2. Эмодзи вместо текстовых смайлов в репликах (#991)
     3. Кликабельные ники в таблице лидеров (#1950)
     4. Вставка HEX/RGB в пипетки цвета (#1793/#1950)
     5. Редизайн: оранжевый акцент темы, иконки в меню, приветственный
        блок и все разделы на главной (#266 «menu redesign», #304)
     6. /stats отдаётся сервером (страница больше не 404)
     7. Русские переводы у всех новых ключей
   Сетевая часть — на живом сервере (PORT из env, по умолчанию 3210);
   файловая и клиентская — по содержимому файлов, без браузера. */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m, x === undefined ? '' : x); };
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

function get(port, p, cb) {
  http.get({ host: '127.0.0.1', port: port, path: p }, res => {
    let b = '';
    res.on('data', d => { b += d; });
    res.on('end', () => cb(res.statusCode, b));
  }).on('error', () => cb(0, ''));
}

(async () => {
  console.log('1. Vote-kick (#979):');
  {
    const srv = read('server.js');
    ok(/socket\.on\('voteKick'/.test(srv), 'сервер принимает голос voteKick');
    ok(/const kickVotes = new Map\(\)/.test(srv), 'состояние голосований общее на все соединения (модуль уровня)');
    ok(kickVotesLevel(srv), 'kickVotes объявлен вне io.on(connection) — голоса не дробятся по сокетам');
    ok(/emit\('voteKickTally'/.test(srv) && /emit\('kicked'/.test(srv), 'сервер сообщает счёт комнате и отключает цель (kicked)');
    ok(/Math\.floor\(\(set\.size - 1\) \/ 2\) \+ 1/.test(srv), 'порог — строго больше половины комнаты без цели');
    ok(/kickVotes\.forEach\(\(v, r\) => \{[\s\S]*?v\.votes\.delete\(socket\.id\)/.test(srv), 'при выходе голосовавшего или цели голосование снимается');
    const g = read('game.js');
    ok(/data-pa="vkick"/.test(g), 'в списке игроков есть кнопка «Изгнать»');
    ok(/socket\.emit\('voteKick'/.test(g), 'кнопка отправляет голос на сервер');
    ok(/socket\.on\('voteKickTally'/.test(g) && /socket\.on\('kicked'/.test(g), 'клиент показывает счёт и баннер изгнания');
  }

  console.log('2. Эмодзи-смайлы в репликах (#991):');
  {
    const g = read('game.js');
    ok(/var EMOTES = \[/.test(g) && /function emojify\(/.test(g), 'конвертер смайлов объявлен в game.js');
    ok(/text = emojify\(text\)/.test(g), 'speak() прогоняет реплику через конвертер');
    const emojify = loadEmojify();
    ok(emojify('hi :)') === 'hi 🙂', '«:)» превращается в эмодзи', emojify('hi :)'));
    ok(emojify(':D') === '😄', '«:D» -> 😄', emojify(':D'));
    ok(emojify('<3') === '❤️', '«<3» -> ❤️', emojify('<3'));
    ok(emojify('ссылка http://example.com на месте') === 'ссылка http://example.com на месте', 'URL не ломается');
    ok(emojify('встреча в 22:30') === 'встреча в 22:30', 'время «22:30» не трогается');
    ok(emojify('word:)') === 'word:)', '«word:)» без пробела не конвертится');
  }

  console.log('3. Кликабельные ники в лидерборде (#1950):');
  {
    const lb = read('leaderboard.html');
    ok(/<a class="lbName" href="users\?name='/.test(lb), 'имя в таблице — ссылка на профиль');
    ok(/encodeURIComponent\(u2\.name\)/.test(lb), 'имя кодируется в URL');
  }

  console.log('4. HEX/RGB в пипетку цвета (#1793/#1950):');
  {
    const ed = read('editor.html'), av = read('avatar.html');
    ok(/parseColor/.test(ed) && /addEventListener\('paste'/.test(ed), 'в редакторе работает вставка цвета');
    ok(/parseColor/.test(av) && /addEventListener\('paste'/.test(av), 'на странице аватара тоже');
    ok(/rgba\?\\\(/.test(ed) || /rgba\?\(/.test(ed), 'понимает и rgb()/rgba(), и #hex');
  }

  console.log('5. Редизайн (#266 меню, #304 разделы):');
  {
    const th = read('theme.js'), ui = read('ui.css'), sh = read('shell.js'), idx = read('index.html');
    ok(/BASE = \['#f4511e'\]/.test(th), 'акцент темы по умолчанию — брендовый оранжевый');
    ok(/accent: '#ff9155'/.test(th), 'в тёмной теме акцент тоже тёплый');
    ok(/--blue:#f4511e/.test(ui), 'ui.css держит тот же акцент до загрузки темы');
    ok(/--grad: linear-gradient/.test(ui), 'в токенах есть градиент акцента');
    ok(/ICONS\.trophy/.test(sh) && /ICONS\.gear/.test(sh), 'у пунктов меню есть иконки');
    ok(/key: 'servers'/.test(sh), 'Servers в боковом меню');
    ok(/heroTitle/.test(idx) && /heroLive/.test(idx), 'на главной приветственный блок со счётчиком онлайна');
    ok(/secTile.*arcade/.test(idx) && /secTile.*clans/.test(idx), 'на главной плитки всех разделов');
    ok(/cardLabel/.test(idx), 'карточки режимов с цветными подписями');
    ok(/\/api\/online/.test(idx), 'счётчик берёт данные с /api/online');
    ok(/cardOnline/.test(idx), 'на карточках режимов живой бейдж «N играют» (#1107)');
    const av = read('avatar.html');
    ok(/avCosmSearch/.test(av) && /cosmQuery/.test(av), 'в магазине косметики поиск по названию (#869)');
    const i18 = read('i18n.js');
    ok(/cosmSearchPh:\s*"Search/.test(i18) && /cosmSearchPh:\s*"Найти/.test(i18), 'подсказка поиска переведена (EN+RU)');
  }

  console.log('6. /stats и страницы:');
  {
    const srv = read('server.js');
    ok(/app\.get\('\/stats'/.test(srv), 'маршрут /stats добавлен серверу');
    const PORT = Number(process.env.PORT) || 3210;
    const code = await new Promise(r => get(PORT, '/stats', c => r(c)));
    ok(code === 200, '/stats отвечает 200', code);
    for (const p of ['/', '/game', '/editor', '/arcade', '/servers', '/leaderboard']) {
      const c = await new Promise(r => get(PORT, p, x => r(x)));
      ok(c === 200, p + ' отвечает 200', c);
    }
  }

  console.log('7. Переводы:');
  {
    const i18 = read('i18n.js');
    const enPart = i18.slice(0, i18.indexOf('var RU'));
    const ruPart = i18.slice(i18.indexOf('var RU'));
    const keys = ['heroTitle', 'heroSub', 'heroOnline', 'exploreAll', 'plVkick', 'vkSent', 'vkTooSmall', 'vkTally', 'vkKicked', 'kickedYou', 'kickedYou2', 'servers', 'stats'];
    const miss = keys.filter(k => !(new RegExp('\\b' + k + ':\\s*"').test(enPart) && new RegExp('\\b' + k + ':\\s*"').test(ruPart)));
    ok(miss.length === 0, 'у всех новых ключей есть английские и русские', miss.join(','));
  }

  console.log('\n' + (fail ? fail + ' ОШИБ' : 'ВСЁ ЧИСТО — волна 4 зелёная'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(1); });

/* --- помощники --- */

// kickVotes должен быть объявлен ДО io.on('connection'), а не внутри него
function kickVotesLevel(src) {
  const conn = src.indexOf("io.on('connection'");
  const decl = src.indexOf('const kickVotes = new Map()');
  return decl !== -1 && conn !== -1 && decl < conn;
}

// извлекаем EMOTES+emojify из game.js и исполняем отдельно от браузера
function loadEmojify() {
  const g = read('game.js');
  const a = g.indexOf('var EMOTES = [');
  const b = g.indexOf('function emojify(', a);
  const end = g.indexOf('\n  }', b);
  if (a === -1 || b === -1 || end === -1) return null;
  const body = g.slice(a, end + 4);
  const fn = new Function(body + '\nreturn emojify;');
  return fn();
}

/* Четвёртая волна идей из messages.txt — дизайн-ревизия + добор идей.
   Проверяются:
     1. Vote-kick — голосование за изгнание (#979): сервер + клиент
     2. Реплики без эмодзи — смайлы остаются текстом, иконки — SVG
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

  console.log('2. Реплики без эмодзи (просьба игрока — эмодзи убраны из игры):');
  {
    const g = read('game.js');
    ok(!/function emojify\(/.test(g) && !/var EMOTES = \[/.test(g), 'эмодзи-конвертер из game.js удалён');
    ok(!/text = emojify\(text\)/.test(g), 'speak() больше не прогоняет реплику через конвертер');
    ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{1F900}-\u{1F9FF}]/u.test(g), 'в game.js не осталось эмодзи-глифов');
    ok(/gEmoteBar/.test(g) && /em\.t/.test(g), 'быстрые эмоции — SVG-иконки, реплика уходит текстом');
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
    ok(/BASE = \['#000000'\]/.test(th), 'акцент темы по умолчанию — строгий чёрный, как в редакторе');
    ok(/accent: '#e7eaf0'/.test(th), 'в тёмной теме акцент — почти белый (монохром)');
    ok(/--blue:#000000/.test(ui), 'ui.css держит тот же акцент до загрузки темы (строгий чёрный)');
    ok(/--grad:#000000/.test(ui), 'в токенах акцент — сплошной цвет без градиента');
    ok(!/ICONS\./.test(sh), 'пункты меню — чистый текст без иконок, как в оригинале');
    ok(/key: 'servers'/.test(sh), 'Servers в меню сайта');
    ok(/bfTopItem/.test(sh) && /bfMenuBtn/.test(sh) && /bfMenuOverlay/.test(sh) && /bfMenuCross/.test(sh), 'шапка как на оригинале: текстовые пункты и «Menu» — модальное окно с крестиком');
    ok(/href: 'arcade'/.test(sh) && /href: 'clans'/.test(sh), 'все разделы — в выпадающем Menu (№304)');
    ok(/cardLabel/.test(idx), 'карточки режимов с подписями');
    ok(/class="card" data-mode="adventure"/.test(idx) && /class="card" data-mode="party"/.test(idx), 'на главной 8 карточек режимов в одном стиле');
    ok(!/menuHero|secGrid|eventBar|weekTop|homeNav|spArea/.test(idx), 'на главной больше ничего лишнего — чистый лист как на оригинале');
    const raceHtml = read('race.html');
    ok(/api\/online/.test(raceHtml), 'счётчик онлайна живёт на страницах режимов, а не засоряет главную');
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


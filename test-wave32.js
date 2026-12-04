/* Волна 32 — «время стоит считать»: доращиваем профиль и точность редактора.
   Идеи из messages.txt:
     1. ashh #15 «Add visibility for how many hours you play the game so it
        shows on your profile, eg Bro played 1488 hours» — часы в игре
        копятся сервером (раз в 10 минут + при отключении) и видны в профиле;
     2. GreenMatter «сделать для всех игроков статистику кто за сколько
        прошёл карту… в профиле видеть статистику времени прохождения для
        каждой карты» — топ-10 карты приходит финишеру в панель спидрана
        (raceRecords), а вкладка «Рекорды» профиля собирает все карты, где
        игрок стоит в таблице; Maps Browser открывает карту по ссылке;
     3. Gamer999 #10 «Изменение цифры по стрелкам» — у числовых полей
        редактора стрелки вверх/вниз (SVG, шаг 1 / Shift 10 / Alt 0.1);
     4. «убери все эмодзи с игры» — кнопки репутации в профиле теперь SVG,
        по продакшен-файлам больше не гуляют эмодзи-глифы.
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
  console.log('1. Часы в игре (ashh #15):');
  {
    const acc = read('accounts.js');
    ok(/function addPlayed\(name, ms\)/.test(acc), 'accounts.js: есть addPlayed(name, ms)');
    ok(/u\.playedMs = \(u\.playedMs \|\| 0\) \+ n/.test(acc), 'addPlayed копит u.playedMs');
    ok(/n > 20 \* 60 \* 60 \* 1000/.test(acc), 'кап начисления 20 часов за раз (сбойный таймер не подарок)');
    ok(/, addPlayed, NICK_CHANGE_PRICE \}/.test(acc), 'addPlayed экспортируется');
    ok(/played: u\.playedMs \|\| 0/.test(acc), '/getCoins отдаёт played');
    const srv = read('server.js');
    ok(/acct: account \|\| null,\n\s*playT: Date\.now\(\)/.test(srv), 'игрок запоминает аккаунт и метку playT');
    ok(/10 \* 60 \* 1000\)\.unref\(\)/.test(srv) && /accountsRef\.addPlayed\(p\.acct, ms\)/.test(srv), 'свип раз в 10 минут списывает время вошедшим');
    ok(/accountsRef\.addPlayed\(account, playedLeft\)/.test(srv), 'остаток сессии списывается при disconnect');
    const users = read('users.html');
    ok(/playedTxt/.test(users) && /playedLbl/.test(users), 'профиль: строка «В игре» с форматированием');
    ok(/s\.played > 0 \? '<div class="upMeta">' \+ T\('playedLbl'/.test(users), 'строка видна только когда есть что показывать');
  }

  console.log('2. Рекорды карт в профиле и на финише (GreenMatter):');
  {
    const maps = read('maps.js');
    ok(/app\.get\('\/getPlayerRecords'/.test(maps), 'maps.js: endpoint /getPlayerRecords');
    ok(/list\.sort\(\(a, b\) => a\.ms - b\.ms\)/.test(maps), 'рекорды игрока отсортированы по времени');
    ok(/list\.slice\(0, 50\)/.test(maps), 'выдача ограничена 50 картами');
    const srv = read('server.js');
    ok(/emit\('raceRecords', \{ key: rs\.key, top: top10,/.test(srv), 'сервер шлёт raceRecords (топ-10 + личный рекорд) финишеру');
    ok(/accountsRef\.key\(r\.name\) === accountsRef\.key\(account\)/.test(srv), 'личный рекорд ищется без учёта регистра');
    const g = read('game.js');
    ok(/socket\.on\('raceRecords', function \(d\)/.test(g), 'клиент принимает raceRecords');
    ok(/var lastRaceRecords = null/.test(g), 'принятые рекорды хранятся для панели');
    ok(/lastRaceRecords\.key === recKey/.test(g), 'панель сверяет ключ карты перед показом');
    ok(/srMapRec/.test(g) && /srYourBest/.test(g), 'в панели есть строки «Рекорд карты» и «Твой лучший»');
    const users = read('users.html');
    ok(/data-tab="records"/.test(users) && /drawRecords/.test(users), 'профиль: вкладка «Рекорды» и отрисовка');
    ok(/getPlayerRecords\?name=/.test(users), 'вкладка берёт данные с /getPlayerRecords');
    const mb = read('mapsBrowser.html');
    ok(/function prefillFromUrl/.test(mb), 'Maps Browser: предзаполнение фильтров из ссылки');
    ok(/q\.get\('author'\)/.test(mb) && /q\.get\('mapName'\)/.test(mb), 'понимает ?author=..&mapName=..');
    ok(/prefillFromUrl\(\); load\(\)/.test(mb), 'предзаполнение выполняется перед первой загрузкой');
  }

  console.log('3. Стрелки у числовых полей редактора (Gamer999 #10):');
  {
    const ed = read('editor.html');
    ok(/\.numSpin\{/.test(ed), 'CSS: кнопки-стрелки .numSpin стилизованы');
    ok(/stepTo\(c \+ dir \* st\)/.test(ed), 'шаг применяется к значению поля');
    ok(/e\.shiftKey \? 10 : \(e\.altKey \? 0\.1 : 1\)/.test(ed), 'Shift — 10, Alt — 0.1, обычный клик — 1');
    ok(/Math\.max\(-100000, Math\.min\(100000, n\)\)/.test(ed), 'значение держится в границах карты (±100000)');
    ok(/Math\.round\(n \* 100\) \/ 100/.test(ed), 'хвост 199.98… округляется до двух знаков');
    ok(/viewBox="0 0 24 24"[\s\S]{0,220}?<path d="M6 15l6-6 6 6"/.test(ed), 'стрелка вверх — SVG, не эмодзи');
    ok(/setInterval\(fire, 80\)/.test(ed) && /setInterval\(fire, 40\)/.test(ed), 'удержание стрелки повторяет шаг с разгоном');
    ok(/addEventListener\("wheel"[\s\S]{0,500}?passive: false/.test(ed), 'колесо над полем тоже шагает');
  }

  console.log('4. Эмодзи вычищены из интерфейса:');
  {
    const users = read('users.html');
    ok(!/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]|\\uD83D\\uDC4D|\\uD83D\\uDC4E/u.test(users), 'в users.html нет эмодзи-глифов (👍👎 заменены SVG)');
    ok(/REP_UP[\s\S]*<path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11/.test(users), 'кнопка «+1» репутации — линейная SVG-иконка');
    ok(/REP_DN[\s\S]*<path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5/.test(users), 'кнопка «-1» репутации — линейная SVG-иконка');
    // продакшен-страницы без эмодзи (sound.js не трогаем по запрету владельца)
    const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2B00}-\u{2BFF}]/u;
    const pages = ['index.html', 'game.html', 'game.js', 'editor.html', 'users.html', 'mapsBrowser.html',
                   'arcade.html', 'leaderboard.html', 'servers.html', 'quests.html', 'daily.html', 'shell.js', 'topnav.js'];
    let dirty = pages.filter(f => { try { return EMOJI.test(fs.readFileSync(path.join(__dirname, f), 'utf8')); } catch (e) { return true; } });
    ok(dirty.length === 0, 'в продакшен-страницах и скриптах нет эмодзи-глифов', dirty.join(', ') || '');
    const coin = read('coin.js');
    ok(/replace\(\/🪙\/g, svg\(size\)\)/.test(coin), 'coin.js по-прежнему превращает старый эмодзи монеты в SVG (конвертер, не украшение)');
  }

  console.log('5. Переводы:');
  {
    const i18n = read('i18n.js');
    for (const k of ['playedLbl', 'playedH', 'playedMin', 'recTab', 'recEmpty', 'srMapRec', 'srYourBest']) {
      const n = (i18n.match(new RegExp('(?<!\\w)' + k + ':", "([^"]*)"|"?' + k + ':\\s*"', 'g')) || []).length;
      const cnt = (i18n.match(new RegExp('(^|[\\s,])' + k + ':', 'gm')) || []).length;
      ok(cnt >= 2, 'ключ ' + k + ' есть в EN и RU', cnt);
    }
  }

  console.log('6. Живой сервер:');
  {
    const PORT = Number(process.env.PORT) || 3210;
    const code = await new Promise(r => get(PORT, '/getPlayerRecords?name=zzz-nobody', c => r(c)));
    ok(code === 200, '/getPlayerRecords отвечает 200', code);
    const body = await new Promise(r => get(PORT, '/getPlayerRecords?name=zzz-nobody', (c, b) => r(b)));
    ok(/"list":\[\]/.test(body), 'нет игрока — пустой список', body.slice(0, 40));
    const coins = await new Promise(r => get(PORT, '/getCoins?name=zzz-nobody', (c, b) => r(b)));
    ok(/"played":0/.test(coins), '/getCoins содержит played', coins.slice(0, 80));
    const stat = await new Promise(r => get(PORT, '/stats', c => r(c)));
    ok(stat === 200, '/stats отвечает 200', stat);
  }

  console.log(fail === 0 ? '\nВСЁ ЧИСТО — волна 32 зелёная' : '\nПРОБЛЕМЫ: ' + fail);
  process.exit(fail === 0 ? 0 : 1);
})();

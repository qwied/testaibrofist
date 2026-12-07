/* «Private lobby» (фото-идея IMG_3186): проверяем связку всех слоёв —
   сервер держит ready и рассылает playersList, клиент рисует панель и
   шлёт lobbyReady, песочница отвечает тем же событием, разметка и
   переводы на месте. Сырые проверки по содержимому файлов — как в
   соседних test-*-raw.js. */
'use strict';
const fs = require('fs');
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');

let fail = 0;
function ok(label, cond) {
  console.log((cond ? '✓ ' : '✗ ') + label);
  if (!cond) fail++;
}

const srv = read('server.js');
const cli = read('game.js');
const off = read('offline.js');
const ghtml = read('game.html');
const i18n = read('i18n.js');

// сервер: обработчик готовности хранит флаг на игроке и рассылает список
ok('server: socket.on("lobbyReady") обработчик есть', srv.includes("socket.on('lobbyReady'"));
ok('server: ready сохраняется на объекте игрока', /p\.ready = !!\(d && d\.ready\)/.test(srv));
ok('server: playersList перерассылается после готовности', /lobbyReady[\s\S]{0,600}emit\('playersList'/.test(srv));
ok('server: у нового игрока ready по умолчанию false', /ready: false\s+\/\/ «Private lobby»/.test(srv));

// клиент: панель лобби, синхронизация и кнопка
ok('client: playersList читает готовность', /o\.ready = !!p\.ready/.test(cli));
ok('client: своя готовность берётся из списка', /myReady = !!p\.ready/.test(cli));
ok('client: lobbySync есть', /function lobbySync\(/.test(cli));
ok('client: панель видна только в приватных/story-комнатах', /isPrivateRoomName\(ROOM\)|STORY \|\| isPrivateRoomName/.test(cli));
ok('client: кнопка READY шлёт lobbyReady', /emit\('lobbyReady', \{ ready: myReady \}\)/.test(cli));
ok('client: счётчик N/M ready рисуется', /\+ '\/' \+ total \+ ' ready'/.test(cli));
ok('client: строка карты в лобби', /plobbyMapLbl/.test(cli));

// разметка и стили
ok('game.html: панель #plobby в разметке', ghtml.includes('id="plobby"'));
ok('game.html: кнопка готовности в разметке', ghtml.includes('id="plobbyReadyBtn"'));
ok('game.html: стили панели есть', /#plobby\{display:none/.test(ghtml));

// песочница: тот же контракт без сервера
ok('offline: lobbyReady обрабатывается', off.includes("ev === 'lobbyReady'"));
ok('offline: возвращает playersList с готовностью', /lobbyReady[\s\S]{0,420}fire\('playersList'/.test(off));

// переводы на двух языках
ok('i18n: plobbyTitle в EN и RU', (i18n.match(/plobbyTitle: /g) || []).length >= 2);
ok('i18n: plobbyReadyTag в EN и RU', (i18n.match(/plobbyReadyTag: /g) || []).length >= 2);
ok('i18n: plobbyMapLbl в EN и RU', (i18n.match(/plobbyMapLbl: /g) || []).length >= 2);

// без emoji: галочка готовности — текст, а не значок
ok('кнопка и метка готовности — текст без emoji', !/READY[\s\S]{0,40}[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(ghtml));

console.log(fail ? ('ПРОВАЛЕНО: ' + fail) : 'PRIVATE LOBBY: ВСЕ ПРОВЕРКИ ЗЕЛЁНЫЕ');
process.exit(fail ? 1 : 0);

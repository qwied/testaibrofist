/* Волна 41 — «Join» в профиле (идея из messages.txt: «Add a button "Join" to
   friends profile because it will be easier to join your friend»):
   сервер отдаёт /roomOfPlayer?name=... — открытую комнату игрока (режим и
   имя), профиль рисует кнопку Join, ведущую в game?mode=..&room=.., как Join
   в списке комнат. Проверяются:
     1. Сервер: /roomOfPlayer отвечает статусом none/error (комнат нет —
        multiplayer-сокеты в тесте не поднимаем), схема ответа совпадает
        с клиентом (status/mode/room)
     2. Профиль: кнопка #upJoin с подписью joinBtn, запрос /roomOfPlayer,
        переход game?mode=&room=
     3. i18n: joinBtn в EN и RU; версия i18n поднята
     4. server.js и users.html парсятся */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

let pass = 0, fail = 0;
const ok = (m, c, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m, x === undefined ? '' : x); };
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

const PORT = 3741;
const BASE = 'http://127.0.0.1:' + PORT;

function wait(ms) { return new Promise(r => setTimeout(r, ms)); }

(async () => {
  const users = read('users.html'), i18n = read('i18n.js'), server = read('server.js');
  const ruAt = i18n.indexOf('var RU = {');

  console.log('1. Сервер /roomOfPlayer:');
  {
    ok('эндпоинт /roomOfPlayer есть', server.includes("app.get('/roomOfPlayer'"));
    ok('только публичные режимы (как /api/online)', /roomOfPlayer[\s\S]{0,700}PUBLIC_MODES\.indexOf\(mode\)/.test(server));
    ok('приватные комнаты и дуэли скрыты', /roomOfPlayer[\s\S]{0,700}isPrivateRoom\(roomName\) \|\| isDuelRoom\(key\) \|\| isTrialsRoom\(key\)/.test(server));

    const child = spawn('node', ['server.js'], { env: Object.assign({}, process.env, { PORT: String(PORT) }), stdio: 'ignore' });
    let up = false;
    for (let i = 0; i < 40 && !up; i++) {
      await wait(250);
      try { const r = await fetch(BASE + '/'); up = r.ok; } catch (e) {}
    }
    try {
      const none = await fetch(BASE + '/roomOfPlayer?name=Nobody-Here').then(r => r.json());
      ok('нет игрока — статус none', none && none.status === 'none');
      const err = await fetch(BASE + '/roomOfPlayer').then(r => r.json());
      ok('без имени — ошибка', err && err.status === 'error');
      const smoke = await fetch(BASE + '/getRoomList?mode=race');
      ok('сервер жив, соседние эндпоинты не сломаны', smoke.ok);
    } catch (e) {
      ok('эндпоинт отвечает', false, e.message);
    }
    child.kill();
    await wait(300);
  }

  console.log('2. Кнопка Join в профиле (users.html):');
  {
    ok('кнопка #upJoin с подписью joinBtn', users.includes("'<button id=\"upJoin\" style=\"display:none\">' + T('joinBtn', 'Join') + '</button>'"));
    ok('профиль спрашивает /roomOfPlayer', users.includes("get('/roomOfPlayer?name=' + encodeURIComponent(who))"));
    ok('переход в комнату как из списка комнат', users.includes("location.href = 'game?mode=' + encodeURIComponent(rd.mode) + '&room=' + encodeURIComponent(rd.room)"));
    ok('кнопка скрыта, пока игрок вне комнат', users.includes('style="display:none"'));
  }

  console.log('3. i18n и версия:');
  {
    ok('joinBtn в EN и RU', i18n.includes('joinBtn: "Join"') && i18n.indexOf('joinBtn: "В игру"', ruAt) !== -1);
    const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.html'));
    const vers = new Set();
    let n = 0;
    for (const f of files) { const m = read(f).match(/i18n\.js\?v=(\d+)/); if (m) { vers.add(m[1]); n++; } }
    ok('все страницы на одной версии i18n.js', vers.size === 1 && n >= 20, 'v=' + [...vers].join(','));
    ok('версия поднята (не 251)', vers.size === 1 && +[...vers][0] > 251);
  }

  console.log('4. Файлы парсятся:');
  {
    const m = users.match(/<script[^>]*>([\s\S]*?)<\/script>/g) || [];
    const bad = [];
    for (const s of m) {
      const body = s.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '');
      if (!body.trim()) continue;
      try { new Function(body); } catch (e) { bad.push(e.message.slice(0, 90)); }
    }
    ok('users.html inline JS', bad.length === 0, bad.join('; '));
    try { new Function(server.replace(/^[\s\S]*?const express = require\('express'\);/, 'const express = 0;')); ok('server.js — грубый парс', true); }
    catch (e) {
      // require/шаблоны могут мешать: проверяем через node --check
      const { execSync } = require('child_process');
      try { execSync('node --check server.js', { cwd: __dirname, stdio: 'pipe' }); ok('server.js — node --check', true); }
      catch (e2) { ok('server.js — node --check', false, String(e2.stderr).slice(0, 90)); }
    }
  }

  console.log('');
  console.log('Итого: ' + pass + ' ok, ' + fail + ' fail');
  if (fail) process.exit(1);
})();

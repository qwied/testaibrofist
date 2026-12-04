/* Волна 34 — «текстуры» редактора (идеи «Create an option to combine multiple
   shapes into a single shape» 05.12.2022 и «save a group as a single texture
   with no properties except z-index and x/y axis» 27.06.2023 — на скринах
   IMG_3249 два блока, соединённые в один) + столкновения между игроками
   в комнате пряток (идея GreenMatter 01.10.2025 «Add collision between
   players in the sandbox to build a tower») + защита от «NaN» над головой
   (скрин IMG_3244).
   Проверяются:
     1. Редактор: stamp в PAINT, flattenStamps, mergeable/STAMP_NO,
        mergeSel/splitStamp/removeSelMulti, Shift+клик и Ctrl-рамка в down(),
        сдвиг детей при перетаскивании и стрелках, инспектор текстуры,
        Ctrl+G, play()/stop() разворачивают и возвращают текстуры,
        счётчик объектов stat() считает детей
     2. game.html: flattenStamps + разворот в loadMap, roomCollide,
        условие (raceCollide || roomCollide), GAME.roomCollide
     3. game.js: drawTag чистит «NaN»/«undefined», hsHost включает
        GAME.roomCollide, панель хоста: чекбокс collide и отправка поля
     4. server.js: hsCfgClean collide, cleanName режет «NaN»/«undefined»
     5. maps.js: превью разворачивает stamp, лимиты считают детей
        (живая проверка через harness: пачка stamp-«обходов» лимита бьётся)
     6. Переводы новых строк EN+RU
     7. Все inline-скрипты editor.html и game.html парсятся
     8. Живой сервер: карта со stamp публикуется, /getMapData отдаёт её
   Сетевая часть — на живом сервере (PORT из env, по умолчанию 3210). */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');

/* публикации теста идут в живую data/ (maps.js читает DATA_DIR из __dirname),
   поэтому тестовые карты сразу удаляем обратной стороной uploadMap —
   заодно проверяем removeMap на карте с текстурой */

let pass = 0, fail = 0;
const ok = (m, c, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m, x === undefined ? '' : x); };
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

function get(port, p, cb) {
  http.get({ host: '127.0.0.1', port: port, path: p }, res => {
    let b = '';
    res.on('data', d => { b += d; });
    res.on('end', () => cb(res.statusCode, b));
  }).on('error', () => cb(0, ''));
}
function scriptsParse(file) {
  const t = read(file);
  const m = t.match(/<script[^>]*>([\s\S]*?)<\/script>/g) || [];
  const bad = [];
  for (const s of m) {
    const body = s.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '');
    if (!body.trim()) continue;
    try { new Function(body); } catch (e) { bad.push(e.message.slice(0, 90)); }
  }
  return bad;
}
function harness(mod, userName) {
  const routes = {};
  const app = { get: (p, h) => routes['GET ' + p] = h, post: (p, h) => routes['POST ' + p] = h };
  const user = { name: userName || 'tester', coins: 0 };
  const acc = { currentUser: () => user, save: () => {}, isOwner: () => false, isOwnerName: () => false };
  const m = require(mod);
  if (m.register.length >= 3) m.register(app, () => user, acc); else m.register(app, acc);
  const call = (k, body) => new Promise(r => {
    const h = routes[k];
    if (!h) return r({ status: 'error', message: 'нет маршрута ' + k });
    h({ body: body || {}, query: {}, headers: {}, path: '/' },
      { json: d => r(d), status: () => ({ send: () => r({}) }), send: () => r({}) });
  });
  return { call, user };
}

(async () => {
  console.log('1. Редактор (editor.html):');
  {
    const ed = read('editor.html');
    ok('PAINT.stamp рисует детей', ed.includes('stamp: function(o){') && ed.includes('PAINT[sc.type] || PAINT.rect'));
    ok('flattenStamps разворачивает stamp', ed.includes('function flattenStamps(list){') && ed.includes("o.type === \"stamp\""));
    ok('STAMP_NO и mergeable', ed.includes('var STAMP_NO = { spawn:1, zombie:1, seekerSpot:1, spyFlag:1, crystal:1 };') && ed.includes('function mergeable(o)'));
    ok('mergeSel склеивает выделение', ed.includes('function mergeSel(){') && ed.includes('type: "stamp"'));
    ok('splitStamp расклеивает', ed.includes('function splitStamp(){') && ed.includes('objects.splice.apply'));
    ok('removeSelMulti удаляет группу', ed.includes('function removeSelMulti(){'));
    ok('Shift+клик в мультивыбор', ed.includes('if(shift && !alt){') && ed.includes('selMulti.indexOf(h)'));
    ok('Ctrl-рамка начинается в down()', ed.includes('if(mod){ marquee = {x0:x, y0:y, x1:x, y1:y};') && ed.includes('drag = {m:"marquee"}'));
    ok('рамка завершается в up() и выбирает пачкой', ed.includes('if(drag && drag.m === "marquee")'));
    ok('дети едут с текстурой (drag и стрелки)', ed.includes('if(sel && sel.type === "stamp") stampShift(sel, nx - sel.x, ny - sel.y);') && ed.includes('if(sel.type === "stamp") stampShift(sel, st *'));
    ok('текстура без ручек размера и без W/H в инспекторе', ed.includes('&& o.type !== "stamp"){') && ed.includes('sel.type !== "cannon"\n     && sel.type !== "stamp"'));
    ok('инспектор текстуры: «Фигур внутри» и «Расклеить»', ed.includes('stampInside') && ed.includes('splitStamp);'));
    ok('мультипанель: «В текстуру» и «Удалить»', ed.includes('btnMerge') && ed.includes('removeSelMulti, false'));
    ok('Ctrl+G склеивает, Ctrl+Shift+G расклеивает', ed.includes('if(mod && e.code === "KeyG")'));
    ok('play() разворачивает текстуры, stop() возвращает', ed.includes('playObjs = objects;') && ed.includes('objects = flattenStamps(objects);') && ed.includes('if(playObjs){ objects = playObjs;'));
    ok('stat() считает детей текстур', ed.includes('1 + so2.children.length : 1'));
    ok('дубликат текстуры получает своих детей', ed.includes('c.children = cc;'));
  }

  console.log('2. game.html:');
  {
    const g = read('game.html');
    ok('flattenStamps есть', g.includes('function flattenStamps(list){'));
    ok('loadMap разворачивает текстуры', g.includes('objects = flattenStamps(objects);'));
    ok('roomCollide объявлен', g.includes('var roomCollide = false;'));
    ok('гонка или комната включают столкновения', g.includes('if((raceCollide || roomCollide) && typeof BRIDGE !== "undefined"'));
    ok('GAME.roomCollide доступен game.js', g.includes('roomCollide: false,'));
  }

  console.log('3. game.js:');
  {
    const gj = read('game.js');
    ok('drawTag чистит NaN/undefined имена', gj.includes('name === "NaN" || name === "undefined" || name === "null"') && gj.includes('name = "Bro"'));
    ok('hsHost включает GAME.roomCollide', gj.includes('GAME.roomCollide = !!(d.cfg && d.cfg.collide)'));
    ok('панель хоста: чекбокс столкновений', gj.includes('hcCol') && gj.includes('hostCollideL'));
    ok('сохранение отправляет collide', gj.includes('collide: !!$(\'hcCol\').checked'));
    ok('текст настроек показывает «Столкновения вкл»', gj.includes("TR('hostCollide'"));
  }

  console.log('4. server.js:');
  {
    const sv = read('server.js');
    ok('hsCfgClean принимает collide', sv.includes('collide: !!(d && d.collide)'));
    ok('cleanName режет NaN/undefined/null', sv.includes('/^(nan|undefined|null)$/i'));
  }

  console.log('5. maps.js — лимиты и превью:');
  {
    const mj = read('maps.js');
    ok('превью разворачивает stamp', mj.includes("o.type === 'stamp' && Array.isArray(o.children)"));
    ok('лимит считает детей текстур', mj.includes("const effList = [];") && mj.includes('effCount > OBJ_LIMIT'));
    const H = harness('./maps.js');
    const stamp = { type: 'stamp', x: 0, y: 0, w: 50, h: 50, children: [] };
    for (let i = 0; i < 2050; i++) stamp.children.push({ type: 'rect', x: i, y: 0, w: 1, h: 1 });
    let r = await H.call('POST /uploadMap', { mapName: 'stampwall', mapType: 'hideAndSeek',
      mapData: JSON.stringify({ objects: [{ type: 'spawn', x: 0, y: 0, w: 20, h: 60 }, stamp] }) });
    ok('лимит ловит 2000+ фигур внутри одной текстуры', r.status === 'error', (r.message || '').slice(0, 60));
    const small = { type: 'stamp', x: 0, y: 0, w: 50, h: 50, children: [
      { type: 'rect', x: 0, y: 0, w: 20, h: 20, fill: '#123456' },
      { type: 'circle', x: 25, y: 5, w: 15, h: 15 }] };
    const body = [{ type: 'spawn', x: 0, y: 0, w: 20, h: 60 }, small];
    for (let i = 0; i < 100; i++) body.push({ type: 'rect', x: 40 + i * 24, y: 300, w: 24, h: 20 });
    r = await H.call('POST /uploadMap', { mapName: 'stampok', mapType: 'hideAndSeek',
      mapData: JSON.stringify({ objects: body }) });
    ok('карта с маленькой текстурой публикуется (эфф. объектов выше минимума)', r.status === 'success', r.message);
    r = await H.call('POST /removeMap', { mapName: 'stampok' });
    ok('тестовая карта удалена (не остаётся в data/)', r.status !== 'error', r.message);
  }

  console.log('6. Переводы (i18n.js):');
  {
    const i18n = read('i18n.js');
    const keys = ['multiTitle', 'multiHint', 'btnMerge', 'btnSplit', 'stampInside', 'stampHint',
                  'btnMultiDel', 'btnMultiClear', 'multiWarn', 'mergeFewTitle', 'mergeFewBody',
                  'hostCollide', 'hostCollideL'];
    let en = 0, ru = 0;
    const ruAt = i18n.indexOf('var RU = {');
    keys.forEach(k => {
      if (i18n.indexOf(k + ':') !== -1 && i18n.indexOf(k + ':') < ruAt) en++;
      if (i18n.indexOf(k + ':', ruAt) !== -1) ru++;
    });
    ok('все новые ключи в EN', en === keys.length, en + '/' + keys.length);
    ok('все новые ключи в RU', ru === keys.length, ru + '/' + keys.length);
  }

  console.log('7. Inline-скрипты парсятся:');
  {
    const bad1 = scriptsParse('editor.html');
    ok('editor.html', bad1.length === 0, bad1.join('; '));
    const bad2 = scriptsParse('game.html');
    ok('game.html', bad2.length === 0, bad2.join('; '));
  }

  console.log('8. Живой сервер:');
  await new Promise(res => {
    const PORT = Number(process.env.PORT) || 3210;
    get(PORT, '/getMapData?author=qwied&mapName=' + encodeURIComponent('Stamp demo'), (c, b) => {
      if (c !== 200) { ok('карта «Stamp demo» отдаётся (опубликована владельцем)', false, c); res(); return; }
      // /getMapData отдаёт mapData строкой, обёрнутой в JSON ещё раз — раскрываем
      let d = null; try { d = JSON.parse(b); } catch (e) {}
      if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) {} }
      const hasStamp = d && d.objects && d.objects.some(o => o.type === 'stamp' && Array.isArray(o.children));
      ok('getMapData отдаёт stamp с children', hasStamp, d && d.objects ? d.objects.map(o => o.type).join(',') : String(d).slice(0, 60));
      res();
    });
  });

  console.log('');
  console.log('Итого: ' + pass + ' ok, ' + fail + ' fail');
  if (fail) process.exit(1);
})();

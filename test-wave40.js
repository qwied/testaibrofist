/* Волна 40 — карта Towerfall и фиксация объектов (идеи из messages.txt:
   «Make and add new Hide and Seek collab map "Towerfall", based on Minecraft
   Murder Mystery map "Towerfall", but 2d» и «Ability to lock widgets in place
   when map making»). Проверяются:
     1. Towerfall: builtin-карта существует, корректный JSON, registered в
        maps.js, есть спавны и минимум 2 укрытия (hideSpot), есть вода
     2. Фиксация: закреплённый объект не тянется мышью, не двигается
        стрелками, не удаляется (одиночно и в пачке), есть галочка
        «Зафиксировать» и замок на холсте, i18n EN/RU
     3. Версия i18n поднята (кеш)
     4. Inline-скрипт editor.html парсится */
'use strict';
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
const ok = (m, c, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m, x === undefined ? '' : x); };
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

(async () => {
  const ed = read('editor.html'), i18n = read('i18n.js'), mapsJs = read('maps.js');
  const ruAt = i18n.indexOf('var RU = {');

  console.log('1. Карта Towerfall:');
  {
    ok('файл builtinMaps/towerfall.json существует', fs.existsSync(path.join(__dirname, 'builtinMaps', 'towerfall.json')));
    let d = null;
    try { d = JSON.parse(read('builtinMaps/towerfall.json')); } catch (e) {}
    ok('JSON корректный, режим hideAndSeek', !!d && d.mode === 'hideAndSeek');
    const objs = d && d.objects || [];
    ok('есть спавн', objs.filter(o => o.type === 'spawn').length >= 1);
    ok('укрытий не меньше двух (hsMapOk в server.js)', objs.filter(o => o.hideSpot === true).length >= 2, objs.filter(o => o.hideSpot === true).length + ' hideSpot');
    ok('есть вода (бассейн в центре)', objs.filter(o => o.type === 'water').length >= 1);
    ok('пять башен', objs.filter(o => o.type === 'rect' && o.w === 80 && o.h >= 400).length === 5);
    ok('карта вписана в лимит объектов', objs.length <= 2000, objs.length + ' объектов');
    ok('зарегистрирована в BUILTIN (maps.js)', mapsJs.includes("{ file: 'towerfall.json', mapName: 'Towerfall'"));
  }

  console.log('2. Фиксация объектов в редакторе:');
  {
    ok('галочка «Зафиксировать» в инспекторе', ed.includes('chk(TR("chkLock","Зафиксировать"), !!sel.locked,') && ed.includes('if(v) sel.locked = true; else delete sel.locked;'));
    ok('закреплённый не тянется мышью', ed.includes('if(!h.locked) drag = {m:"move", ox:x, oy:y, o:{x:h.x,y:h.y}};'));
    ok('не двигается стрелками', ed.includes('if(sel && /^Arrow/.test(e.code) && !sel.locked){'));
    ok('не удаляется одиночно (подсказка)', ed.includes('if(sel.locked){\n    showMsg(TR("lockDelTitle"'));
    ok('пачка удаляется с пропуском закреплённых', ed.includes('var kept = selMulti.filter(function(o){ return o.locked; });'));
    ok('замок рисуется на холсте', ed.includes('if(!playing && ro.locked) lockMark(ro);') && ed.includes('function lockMark(o){'));
    ok('замок не рисуется в игре', ed.includes('рисуется только в редакторе, в игре его нет'));
    ok('chkLock в EN и RU', i18n.includes('chkLock: "Lock in place"') && i18n.indexOf('chkLock: "Зафиксировать"', ruAt) !== -1);
    ok('lockDelTitle в EN и RU', i18n.includes('lockDelTitle: "Object is locked"') && i18n.indexOf('lockDelTitle: "Объект зафиксирован"', ruAt) !== -1);
  }

  console.log('3. Версия i18n (кеш):');
  {
    const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.html'));
    const vers = new Set();
    let n = 0;
    for (const f of files) { const m = read(f).match(/i18n\.js\?v=(\d+)/); if (m) { vers.add(m[1]); n++; } }
    ok('все страницы на одной версии i18n.js', vers.size === 1 && n >= 20, 'v=' + [...vers].join(','));
    ok('версия поднята (не 250)', vers.size === 1 && +[...vers][0] > 250);
  }

  console.log('4. Inline-скрипты парсятся:');
  {
    const t = ed;
    const m = t.match(/<script[^>]*>([\s\S]*?)<\/script>/g) || [];
    const bad = [];
    for (const s of m) {
      const body = s.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '');
      if (!body.trim()) continue;
      try { new Function(body); } catch (e) { bad.push(e.message.slice(0, 90)); }
    }
    ok('editor.html', bad.length === 0, bad.join('; '));
  }

  console.log('');
  console.log('Итого: ' + pass + ' ok, ' + fail + ' fail');
  if (fail) process.exit(1);
})();

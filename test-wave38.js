/* Волна 38 — слой (z-index) и выход из раунда (идеи с фото: панель свойств
   объекта с полем z-index; диалог «Leave this page?» при выходе из игры).
   Проверяются:
     1. Слой: paintFrame в game.html и editor.html рисует объекты в порядке z
        (стабильная сортировка по (+o.z||0)), карты без слоя выглядят как раньше
     2. Инспектор редактора: поле «Слой (z-index)» (lblZ) у любой фигуры,
        i18n EN/RU, слой попадает в mapData (clean() не режет z)
     3. Выход во время раунда: beforeunload в game.html спрашивает подтверждение
        только когда playing; в редакторе прежняя защита не тронута
     4. Inline-скрипты editor.html и game.html парсятся */
'use strict';
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
const ok = (m, c, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m, x === undefined ? '' : x); };
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

(async () => {
  const ed = read('editor.html'), g = read('game.html'), i18n = read('i18n.js');
  const ruAt = i18n.indexOf('var RU = {');

  console.log('1. Слой (z-index) в отрисовке:');
  {
    const sortRe = /var pz = objects\.slice\(\);\s*\n\s*pz\.sort\(function\(a, b\)\{ return \(\+a\.z \|\| 0\) - \(\+b\.z \|\| 0\); \}\);/;
    ok('paintFrame сортирует по z в игре', sortRe.test(g));
    ok('paintFrame сортирует по z в редакторе', sortRe.test(ed));
    ok('цикл отрисовки идёт по pz, не по objects', /for\(var ri=0; ri<pz\.length; ri\+\+\)\{\s*\n\s*var ro = pz\[ri\]/.test(g) && /for\(var ri=0; ri<pz\.length; ri\+\+\)\{\s*\n\s*var ro = pz\[ri\]/.test(ed));
    // стабильность: сортировка только по z, без вторичных ключей — внутри слоя прежний порядок
    ok('сортировка только по z (внутри слоя прежний порядок)', (g.match(/pz\.sort\(function\(a, b\)\{ return \(\+a\.z \|\| 0\) - \(\+b\.z \|\| 0\); \}\);/) || []).length === 1);
  }

  console.log('2. Инспектор и i18n:');
  {
    ok('поле «Слой (z-index)» в инспекторе редактора', ed.includes('num(TR("lblZ","Слой (z-index)"), sel.z || 0,') && ed.includes('sel.z = Math.max(-99, Math.min(99, v))'));
    ok('0 убирает свойство слоя (карта остаётся чистой)', ed.includes('if(v) sel.z = Math.max(-99, Math.min(99, v)); else delete sel.z;'));
    ok('lblZ в EN и RU', i18n.includes('lblZ: "Layer (z-index)"') && i18n.indexOf('lblZ: "Слой (z-index)"', ruAt) !== -1);
    // clean() сохраняет z — не начинается с подчёркивания
    ok('слой пишется в mapData (clean() не фильтрует z)', /for\(var k in o\) if\(k\[0\] !== "_"\) c\[k\] = o\[k\];/.test(ed));
  }

  console.log('3. Выход во время раунда:');
  {
    const m = g.match(/addEventListener\("beforeunload", function\(e\)\{\s*\n([\s\S]*?)\n\}\);/);
    ok('beforeunload есть в game.html', !!m);
    ok('спрашивает только во время раунда (playing)', !!m && /!playing\) return;/.test(m[1]));
    ok('preventDefault + returnValue (стандартный диалог)', !!m && m[1].includes('e.preventDefault(); e.returnValue = "";'));
    const med = ed.match(/addEventListener\("beforeunload", function\(e\)\{\s*\n([\s\S]*?)\n\}\);/);
    ok('редактор: прежняя защита несохранённой карты на месте', !!med && med[1].includes('edDirty'));
  }

  console.log('4. Inline-скрипты парсятся:');
  {
    for (const f of ['editor.html', 'game.html']) {
      const t = read(f);
      const m = t.match(/<script[^>]*>([\s\S]*?)<\/script>/g) || [];
      const bad = [];
      for (const s of m) {
        const body = s.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '');
        if (!body.trim()) continue;
        try { new Function(body); } catch (e) { bad.push(e.message.slice(0, 90)); }
      }
      ok(f, bad.length === 0, bad.join('; '));
    }
  }

  console.log('5. Версия i18n поднята (кеш):');
  {
    const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.html'));
    const vers = {};
    for (const f of files) {
      const m = read(f).match(/i18n\.js\?v=(\d+)/);
      if (m) vers[f] = m[1];
    }
    const uniq = [...new Set(Object.values(vers))];
    ok('все страницы подключают одну и ту же версию i18n.js', uniq.length === 1 && Object.keys(vers).length >= 20, 'v=' + uniq.join(','));
    ok('версия поднята (не 249)', uniq.length === 1 && +uniq[0] > 249);
  }

  console.log('');
  console.log('Итого: ' + pass + ' ok, ' + fail + ' fail');
  if (fail) process.exit(1);
})();

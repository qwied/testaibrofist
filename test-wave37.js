/* Волна 37 — ускорители (идея Gamer999 03.07.2025 «Object behavior,
   accelerators that can be rotated, grid, …»): у любой фигуры может быть
   свойство accel — сила толчка в направлении её поворота. Твёрдая фигура
   работает как конвейер (толкает стоящего сверху), проходимая — как
   вентиляторная зона. В редакторе поле «Ускоритель» у твёрдых фигур,
   стрелки-шевроны показывают направление (поворачиваются вместе с фигурой).
   Проверяются:
     1. Физика (harness, game.html): конвейер ускоряет бегущего по нему,
        конвейер против хода замедляет, проходимая зона толкает в полёте,
        поворот 90° толкает вверх
     2. Редактор (editor.html): та же физика в тест-плее, поле «Ускоритель»,
        accelMarks-шевроны
     3. i18n: lblAccel в EN и RU
     4. Inline-скрипты editor.html и game.html парсятся
     5. Свойство сохраняется в mapData (clean() не режет accel —
        не начинается с подчёркивания) */
'use strict';
const fs = require('fs');
const path = require('path');
const { makeEngine, obj } = require('./harness.js');

let pass = 0, fail = 0;
const ok = (m, c, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m, x === undefined ? '' : x); };
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

const TEMPO = +((read('game.html').match(/var TEMPO = ([\d.]+);/) || [0, 1])[1]);
const GY = 520;

function topSpeed(target, extra) {
  const ground = obj('rect', -600, GY, 4000, 80, extra && extra.ground || {});
  const E = makeEngine(target);
  E.setObjects(extra && extra.more ? [ground].concat(extra.more) : [ground]);
  E.setSpawn(120, GY - 80);
  E.startRun();
  for (let i = 0; i < 6; i++) E.step();
  E.keys().r = true;
  let top = 0;
  for (let i = 0; i < 90; i++) { E.step(); const p = E.pl(); if (Math.abs(p.vx) > top) top = Math.abs(p.vx); }
  return top;
}

(async () => {
  console.log('1. Физика ускорителя (game.html):');
  {
    const base = topSpeed('game.html');
    const withBelt = topSpeed('game.html', { ground: { accel: 2 } });
    ok('конвейер под ногами ускоряет бег', withBelt > base + 0.5 * TEMPO, base.toFixed(2) + ' -> ' + withBelt.toFixed(2));
    const against = topSpeed('game.html', { ground: { accel: -2 } });
    ok('конвейер против хода замедляет', against < base - 0.3 * TEMPO, base.toFixed(2) + ' -> ' + against.toFixed(2));

    // проходимая зона-вентилятор: игрок в прыжке пролетает сквозь неё и разгоняется
    const fan = obj('rect', 200, GY - 220, 400, 120, { accel: 3, ghost: true });
    const E = makeEngine('game.html');
    E.setObjects([obj('rect', -600, GY, 4000, 80), fan]);
    E.setSpawn(60, GY - 80);
    E.startRun();
    for (let i = 0; i < 6; i++) E.step();
    E.keys().r = true; E.keys().u = true;      // бежим и прыгаем в зону
    for (let i = 0; i < 30; i++) E.step();
    E.keys().u = false;
    let maxVx = 0;
    for (let i = 0; i < 40; i++) { E.step(); const p = E.pl(); if (p.vx > maxVx) maxVx = p.vx; }
    ok('вентиляторная зона толкает в полёте', maxVx > 8 * TEMPO, maxVx.toFixed(2));

    // поворот 90°: твёрдый вертикальный ускоритель — трамплин, подбрасывает стоящего сверху
    const lift = obj('rect', 100, GY - 80, 300, 80, { accel: 12, rot: 270 });
    const E2 = makeEngine('game.html');
    E2.setObjects([obj('rect', -600, GY, 4000, 80)]);
    E2.setSpawn(120, GY - 140);
    E2.startRun();
    for (let i = 0; i < 6; i++) E2.step();
    E2.setObjects([obj('rect', -600, GY, 4000, 80), lift]);
    E2.pl().x = 200; E2.pl().y = GY - 140;      // ставим игрока на крышку трамплина
    let rose = false, minVY = 0;
    for (let i = 0; i < 12; i++) { E2.step(); const p = E2.pl(); if (p.vy < minVY) minVY = p.vy; if (p.y < GY - 155) rose = true; }
    ok('повёрнутый на 90° ускоритель подбрасывает стоящего', rose && minVY < -4 * TEMPO, 'minY-vy ' + minVY.toFixed(2));
  }

  console.log('2. Тест-плей редактора (editor.html):');
  {
    const belt = topSpeed('editor.html', { ground: { accel: 2 } });
    const base = topSpeed('editor.html');
    ok('та же физика в редакторе', belt > base + 0.5 * TEMPO, base.toFixed(2) + ' -> ' + belt.toFixed(2));
  }

  console.log('3. Редактор и i18n:');
  {
    const ed = read('editor.html'), g = read('game.html'), i18n = read('i18n.js');
    const ruAt = i18n.indexOf('var RU = {');
    ok('accelMarks в редакторе и в игре', ed.includes('function accelMarks(o){') && g.includes('function accelMarks(o){'));
    ok('шевроны рисуются у фигур с accel', ed.includes('if(o.accel) accelMarks(o);') && g.includes('if(o.accel) accelMarks(o);'));
    ok('поле «Ускоритель» в инспекторе', ed.includes('lblAccel') && ed.includes('sel.accel = v ? Math.max(-40, Math.min(40, +v)) : undefined;'));
    ok('физика accel в обоих движках', ed.includes('if(!acO.accel || frz) continue;') && g.includes('if(!acO.accel || frz) continue;'));
    ok('цикл ускорителя после формулы бега (бег не стирает толчок)', ed.indexOf('if(zoneW && !grabbing) pl.x += zoneW') < ed.indexOf('for(var ai=0;ai<near.length;ai++)') && g.indexOf('if(zoneW && !grabbing) pl.x += zoneW') < g.indexOf('for(var ai=0;ai<near.length;ai++)'));
    ok('lblAccel в EN и RU', i18n.indexOf('lblAccel: "Accelerator"') !== -1 && i18n.indexOf('lblAccel: "Ускоритель"', ruAt) !== -1);
    // clean() сохраняет все ключи без подчёркивания — accel попадает в mapData
    ok('свойство пишется в mapData (clean() не фильтрует accel)', /for\(var k in o\) if\(k\[0\] !== "_"\) c\[k\] = o\[k\];/.test(ed));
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

  console.log('');
  console.log('Итого: ' + pass + ' ok, ' + fail + ' fail');
  if (fail) process.exit(1);
})();

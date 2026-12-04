/* Волна 39 — вода (идеи «New widget Liquid that allows players swim» и
   «Add air mechanic (you can drown in water but slowly)»):
   вода больше не выбрасывается из карт — в ней плавание (гравитация втрое
   слабее, движение вязкое, кнопка прыжка плывёт вверх), а под поверхностью
   расходуется воздух: кончился — смерть. У поверхности и на суше воздух
   возвращается. Проверяются:
     1. Физика (harness, game.html): падение в воде медленное, плыть вверх
        можно, в глубокой воде игрок захлёбывается (die), в мелкой — дышит
     2. Та же физика в тест-плее редактора (editor.html)
     3. Отрисовка воды (PAINT.water) в обоих движках, полоска воздуха над головой
     4. Вода больше не выбрасывается из карт, «liquid» из старых экспортов
        превращается в воду
     5. Inline-скрипты editor.html и game.html парсятся */
'use strict';
const fs = require('fs');
const path = require('path');
const { makeEngine, obj } = require('./harness.js');

let pass = 0, fail = 0;
const ok = (m, c, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m, x === undefined ? '' : x); };
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

const TEMPO = +((read('game.html').match(/var TEMPO = ([\d.]+);/) || [0, 1])[1]);
const GY = 520;

(async () => {
  console.log('1. Физика воды (game.html):');
  {
    // глубокий бассейн: поверхность на GY-400, дно — земля на GY
    const deep = () => [obj('rect', -600, GY, 2000, 80), obj('water', 0, GY - 400, 800, 400)];
    // падение в воде медленное: капаем с поверхности, меряем максимум |vy|
    const E = makeEngine('game.html');
    E.setObjects(deep());
    E.setSpawn(100, GY - 460);
    E.startRun();
    let maxVy = 0;
    for (let i = 0; i < 120; i++) { E.step(); const p = E.pl(); if (p.vy > maxVy) maxVy = p.vy; }
    ok('падение в воде медленное (кап меньше предала суши)', maxVy > 0.5 && maxVy <= 2.6 * TEMPO + 0.15, 'maxVy ' + maxVy.toFixed(2) + ' при шапке ' + (2.6 * TEMPO).toFixed(2));

    // плыть вверх: держим прыжок в толще воды — игрок поднимается
    const E2 = makeEngine('game.html');
    E2.setObjects(deep());
    E2.setSpawn(100, GY - 460);
    E2.startRun();
    for (let i = 0; i < 50; i++) E2.step();
    E2.pl().x = 100; E2.pl().y = GY - 200; E2.pl().vy = 0;
    E2.keys().u = true;
    let rose = 0;
    for (let i = 0; i < 40; i++) { E2.step(); const p = E2.pl(); if (p.vy < 0) rose += -p.vy; }
    E2.keys().u = false;
    ok('кнопка прыжка плывёт вверх', rose > 30, 'подъём ' + rose.toFixed(0) + 'px за 40 тиков');

    // захлёбывается: в глубокой воде без выныривания воздух кончается — смерть
    const E3 = makeEngine('game.html');
    E3.setMode('race');   // в прятках смерти нет вовсе (die -> onHazard), проверяем в гонке
    E3.setObjects(deep());
    E3.setSpawn(100, GY - 460);
    E3.startRun();
    let deadAt = -1;
    for (let i = 0; i < 800; i++) { E3.step(); if (E3.pl().dead) { deadAt = i; break; } }
    ok('под водой воздух кончается и игрок умирает', deadAt > 0 && deadAt < 700, 'умер на тике ' + deadAt + ' (запас ' + Math.round(600 / TEMPO) + ' тиков)');

    // мелкая вода: голова над поверхностью — дышит сколько угодно
    const E4 = makeEngine('game.html');
    E4.setMode('race');
    E4.setObjects([obj('rect', -600, GY, 2000, 80), obj('water', 0, GY - 50, 800, 50)]);
    E4.setSpawn(100, GY - 140);
    E4.startRun();
    let alive = true;
    for (let i = 0; i < 800; i++) { E4.step(); if (E4.pl().dead) { alive = false; break; } }
    ok('в мелкой воде голова над поверхностью — можно стоять долго', alive);
  }

  console.log('2. Тест-плей редактора (editor.html):');
  {
    const E = makeEngine('editor.html');
    E.setObjects([obj('rect', -600, GY, 2000, 80), obj('water', 0, GY - 400, 800, 400)]);
    E.setSpawn(100, GY - 460);
    E.startRun();
    for (let i = 0; i < 50; i++) E.step();
    E.pl().x = 100; E.pl().y = GY - 200; E.pl().vy = 0;
    E.keys().u = true;
    let rose = 0;
    for (let i = 0; i < 40; i++) { E.step(); const p = E.pl(); if (p.vy < 0) rose += -p.vy; }
    E.keys().u = false;
    ok('та же вода в тест-плее редактора', rose > 30, 'подъём ' + rose.toFixed(0) + 'px');
    let deadAt = -1;
    const E2 = makeEngine('editor.html');
    E2.setMode('race');
    E2.setObjects([obj('rect', -600, GY, 2000, 80), obj('water', 0, GY - 400, 800, 400)]);
    E2.setSpawn(100, GY - 460);
    E2.startRun();
    for (let i = 0; i < 800; i++) { E2.step(); if (E2.pl().dead) { deadAt = i; break; } }
    ok('захлёбывается и в редакторе', deadAt > 0 && deadAt < 700, 'умер на тике ' + deadAt);
  }

  console.log('3. Отрисовка и вода в картах:');
  {
    const ed = read('editor.html'), g = read('game.html');
    ok('PAINT.water есть в игре и редакторе', g.includes('water: function(o){') && ed.includes('water: function(o){'));
    ok('полоска воздуха над головой', g.includes('if(pl.water < WATER_MAX){') && g.includes('ak < 0.25 ? "#ef4444" : "#38bdf8"'));
    ok('инструмент «Вода» на палитре редактора', ed.includes('"water","teleport"'));
    ok('вода больше не выбрасывается из карт', !/filter\(function\(o\)\{ return o\.type !== "water"/.test(ed) && !/filter\(function\(o\)\{ return o\.type !== "water"/.test(g));
    ok('старая «liquid» становится водой при загрузке',
      (ed.match(/if\(o\.type === "liquid"\)\{ o\.type = "water"; \}/g) || []).length >= 2 &&
      (g.match(/if\(o\.type === "liquid"\)\{ o\.type = "water"; \}/g) || []).length >= 2);
    ok('воздух восстанавливается после смерти (respawn)', g.includes('pl.water = WATER_MAX;   // после смерти') && ed.includes('pl.water = WATER_MAX;   // после смерти'));
    ok('WATER_MAX в обоих движках', g.includes('var WATER_MAX = 600;') && ed.includes('var WATER_MAX = 600;'));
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

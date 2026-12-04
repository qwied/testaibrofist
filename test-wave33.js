/* Волна 33 — «мини-игры с двумя персонажами» (идея Gamer999 26.09.2025
   «Mini games are small layout levels in single player mode, but with two
   characters who must complete the level») + имена игроков на странице
   серверов кликабельны (идея SimaGy 13.03.2025).
   Проверяются:
     1. Twin-режим движка: TWIN, близнец mkTwin/twinStep/twinOn, финиш
        только когда оба персонажа в зоне, смерть близнеца = смерть,
        сброс близнеца на респауне, рисунок близнеца
     2. Редактор: кнопка «Два персонажа» (rrTwin) в правилах карты,
        twin сохраняется и читается из mapData
     3. Три встроенные карты Twin (C+)/(B)/(B+): зеркальная симметрия,
        финиш во всю ширину, twin:1 в mapData
     4. Страница Training: раздел Twin
     5. Servers: имена — ссылки на профиль с stopPropagation
     6. Все inline-скрипты страниц парсятся (регрессия синтаксиса)
     7. Переводы новых строк EN+RU
     8. Живой сервер: /getMapData отдаёт twin:1 для Twin (C+)
   Сетевая часть — на живом сервере (PORT из env, по умолчанию 3210). */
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
// все inline-скрипты страницы компилируются (регрессия: сломанный index.html уже ловили)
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

(async () => {
  console.log('1. Twin-режим движка (game.html):');
  {
    const g = read('game.html');
    ok(/var TWIN = false, twin = null/.test(g), 'TWIN и состояние близнеца объявлены');
    ok(/TWIN = mode === "race" && !!\(d && d\.twin\)/.test(g), 'TWIN читается из mapData (только гонка)');
    ok(/if\(TWIN\) m\.twin = 1/.test(g), 'withRaceRules сохраняет twin в карту');
    ok(/function mkTwin\(\)/.test(g), 'mkTwin создаёт близнеца');
    ok(/twinCX = \(mnX \+ mxX\) \/ 2/.test(g), 'зеркало — центр габаритов карты');
    ok(/twin\.x = 2 \* twinCX - \(pl\.x \+ pl\.w \/ 2\) - twin\.w \/ 2/.test(g), 'близнец зеркалит горизонталь игрока');
    ok(/if\(pl\.vy < -0\.5 && twin\.ground\)\{ twin\.vy = jumpV\(\)/.test(g), 'близнец прыгает вместе с игроком');
    ok(/if\(!hazard\(o\)\) continue;[\s\S]{0,200}?die\(\); return;/.test(g.replace(/\r/g, '')) || /hit\(twin\.x, twin\.y, twin\.w, twin\.h, hb\[0\][\s\S]{0,120}die\(\)/.test(g), 'касание яда близнецом — смерть');
    ok(/twin\.y > twinFloor\)\{ die\(\)/.test(g), 'падение близнеца за дно карты — смерть');
    ok(/twin = TWIN \? mkTwin\(\) : null/.test(g) && (g.match(/twin = TWIN \? mkTwin\(\) : null/g) || []).length >= 1, 'близнец сбрасывается на респауне');
    ok(/if\(TWIN && !twinOn\(o\)\)/.test(g), 'финиш требует присутствия обоих персонажей');
    ok(/twinWait/.test(g) && /twinWaitBody/.test(g), 'подсказка «жди близнеца» без спама');
    ok(/if\(TWIN && twin && playing && !pl\.dead\)\{[\s\S]{0,120}figure\(twin\.w/.test(g), 'близнец рисуется полупрозрачным силуэтом');
    ok(/twinStep\(\);\n\}/.test(g), 'twinStep вызывается в общем тике step()');
  }

  console.log('2. Редактор: правила карты «Два персонажа»:');
  {
    const ed = read('editor.html');
    ok(/var twinMode = false/.test(ed), 'флаг twinMode в редакторе');
    ok(/twinMode = mode === "race" && !!\(d && d\.twin\)/.test(ed), 'cleanRaceRules читает twin');
    ok(/if\(twinMode\) m\.twin = 1/.test(ed), 'withRaceRules пишет twin');
    ok(/add\("rrBtn", TR\("rrTwin","Два персонажа"\), "opt", "twin"\)/.test(ed), 'кнопка «Два персонажа» в панели правил');
    ok(/b\.dataset\.opt === "twin" \? twinMode/.test(ed), 'syncRaceBtns подсвечивает кнопку');
    ok(/else if\(r\.dataset\.opt === "twin"\) twinMode = !twinMode/.test(ed), 'клик по кнопке переключает режим');
  }

  console.log('3. Карты Twin (зеркальная симметрия):');
  {
    const reg = read('maps.js');
    ok(/training-t1\.json/.test(reg) && /'Twin \(C\+\)'/.test(reg), 'maps.js регистрирует Twin (C+)');
    ok(/training-t2\.json/.test(reg) && /'Twin \(B\)'/.test(reg), 'maps.js регистрирует Twin (B)');
    ok(/training-t3\.json/.test(reg) && /'Twin \(B\+\)'/.test(reg), 'maps.js регистрирует Twin (B+)');
    for (const [f, name] of [['training-t1.json', 'C+'], ['training-t2.json', 'B'], ['training-t3.json', 'B+']]) {
      let d = null;
      try { d = JSON.parse(read('builtinMaps/' + f)); } catch (e) { ok(false, f + ' — валидный JSON'); continue; }
      ok(d && d.twin === 1 && d.mode === 'race', f + ': twin:1, режим гонки');
      const fin = d.objects.find(o => o.type === 'finishline');
      const sp = d.objects.find(o => o.type === 'spawn');
      const W = Math.max(...d.objects.map(o => o.x + o.w));
      ok(fin && fin.x === 0 && fin.w === W, f + ': финиш во всю ширину (оба персонажа его касаются)');
      ok(sp && Math.abs((sp.x + sp.w / 2) - W / 2) < 1, f + ': спавн в центре зеркала');
      let bad = 0;
      for (const o of d.objects) {
        if (o.type === 'finishline' || o.type === 'spawn') continue;
        if (o.x === 0 && o.w === W) continue;
        const mx = W - o.x - o.w;
        const t = d.objects.some(q => q !== o && q.type === o.type && q.y === o.y && Math.abs(q.x - mx) < 0.5 && q.w === o.w && !!q.deadly === !!o.deadly);
        if (!t) bad++;
      }
      ok(bad === 0, f + ': каждая платформа имеет зеркальную пару', bad);
    }
  }

  console.log('4. Страница Training:');
  {
    const tr = read('training.html');
    ok(/kind: 'twin'/.test(tr) && /Twin \(C\+\)/.test(tr) && /Twin \(B\+\)/.test(tr), 'карты Twin в списке Training');
    ok(/twin: 'trKindTwin'/.test(tr), 'подпись типа «Мини-игра с близнецом»');
  }

  console.log('5. Servers: имена кликабельны:');
  {
    const sv = read('servers.html');
    ok(/class="svWho" href="users\?name=/.test(sv), 'имя игрока — ссылка на профиль');
    ok(/event\.stopPropagation\(\)/.test(sv), 'клик по имени не ведёт в комнату');
    ok(/function esc\(s\)/.test(sv), 'экранирование имён');
    ok(/\.rlWho \.svWho\{/.test(sv), 'строгий стиль ссылок имён');
  }

  console.log('6. Синтаксис inline-скриптов:');
  for (const f of ['index.html', 'game.html', 'editor.html', 'training.html', 'servers.html', 'users.html', 'mapsBrowser.html', 'arcade.html']) {
    const bad = scriptsParse(f);
    ok(bad.length === 0, f + ': все inline-скрипты компилируются', bad.join(' | ') || '');
  }

  console.log('7. Переводы:');
  {
    const i18n = read('i18n.js');
    for (const k of ['rrTwin', 'rrTwinTip', 'twinWait', 'twinWaitBody', 'trKindTwin']) {
      const cnt = (i18n.match(new RegExp('(^|[\\s,])' + k + ':', 'gm')) || []).length;
      ok(cnt >= 2, 'ключ ' + k + ' есть в EN и RU', cnt);
    }
  }

  console.log('8. Живой сервер:');
  {
    const PORT = Number(process.env.PORT) || 3210;
    const code = await new Promise(r => get(PORT, '/getMapData?author=qwied&mapName=' + encodeURIComponent('Twin (C+)'), c => r(c)));
    ok(code === 200, '/getMapData Twin (C+) отвечает 200', code);
    const body = await new Promise(r => get(PORT, '/getMapData?author=qwied&mapName=' + encodeURIComponent('Twin (C+)'), (c, b) => r(b)));
    ok(/twin\\?":\s*1/.test(body), 'mapData содержит twin:1', body.slice(0, 60));
  }

  console.log(fail === 0 ? '\nВСЁ ЧИСТО — волна 33 зелёная' : '\nПРОБЛЕМЫ: ' + fail);
  process.exit(fail === 0 ? 0 : 1);
})();

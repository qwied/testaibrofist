/* Превью карт в Maps Browser: /getMapsForList отдаёт компактную геометрию
   (previewOf в maps.js, mapPreview в offline.js), карточка рисует силуэт карты
   на canvas (mapsBrowser.html). Свой сервер: 3481. Запуск:
   PW=<путь к playwright> node test-map-preview.js  */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require(process.env.PW || '/home/z/.npm-global/lib/node_modules/playwright');
const ROOT = __dirname;
const PORT = 3481, BASE = 'http://127.0.0.1:' + PORT;
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (x === undefined ? '' : '  ' + String(x).slice(0, 220))); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await f(); if (v) return v; await sleep(80); } return null; };

const PREV_KEYS = ['t', 'x', 'y', 'w', 'h', 'f', 'k', 's', 'm', 'r', 'o', 'a', 'l'];

const objs = [
  { type: 'rect', x: 0, y: 700, w: 2200, h: 60, fill: '#1e293b' },
  { type: 'rect', x: 300, y: 620, w: 200, h: 24, fill: '#475569', tex: 'brick' },
  { type: 'rect', x: 600, y: 560, w: 160, h: 24, fill: '#0ea5e9', rotation: 15 },
  { type: 'rect', x: 850, y: 520, w: 120, h: 24, fill: '#22c55e', opacity: 0.5, radius: 8 },
  { type: 'circle', x: 1050, y: 500, w: 60, h: 60, fill: '#e2a600' },
  { type: 'triangle', x: 1200, y: 560, w: 90, h: 80, fill: '#7c3aed' },
  { type: 'triangle', x: 1350, y: 540, w: 90, h: 90, shape: 'rhombus', fill: '#0ea5e9' },
  { type: 'triangle', x: 1500, y: 520, w: 90, h: 90, shape: 'star5', fill: '#facc15', flip: true },
  { type: 'spawn', x: 80, y: 560, w: 30, h: 100, fill: '#000000' },
  { type: 'checkpoint', x: 1000, y: 596, w: 40, h: 104 },
  { type: 'teleport', x: 1700, y: 640, w: 40, h: 40, fill: '#8b5cf6' },
  { type: 'coin', x: 650, y: 500, w: 36, h: 36 },
  { type: 'finishline', x: 2050, y: 574, w: 52, h: 126 },
  { type: 'text', x: 200, y: 300, w: 300, h: 50, text: 'PREVIEW TEST', fill: '#0f172a' }
];
const mkMap = (name, mapData, extra) => Object.assign({
  // дата на пару минут впереди builtin-карт (они сируются датой старта сервера),
  // иначе при sortBy=date часть тестовых карт уезжает на страницу 2
  mapName: name, mapType: 'race', author: 'PrevMaker', date: Date.now() + 120000, created: Date.now(),
  rating: 0, votes: {}, boostLikes: 0, boostDislikes: 0, inGameModes: ['race'], mapData
}, extra || {});
const many = [];
for (let i = 0; i < 500; i++) many.push({ type: 'rect', x: 100 + (i % 50) * 60, y: 500 + Math.floor(i / 50) * 40, w: 40, h: 20, fill: '#334155' });

const MAPS = [
  mkMap('Preview Shapes', JSON.stringify({ mode: 'race', gravity: 9, bg: '#101820', objects: objs })),
  mkMap('Broken Data', '{oops no json here'),
  mkMap('Empty Map', JSON.stringify({ mode: 'race', objects: [] })),
  mkMap('Huge Map', JSON.stringify({ mode: 'race', objects: many }))
];

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-preview-'));
  fs.cpSync(ROOT, tmp, { recursive: true, filter: x => {
    const r = path.relative(ROOT, x);
    return !(/^(node_modules|data|\.git)(\/|$)/.test(r) || /^(dbg_|shot_)/.test(r));
  } });
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(tmp, 'node_modules'));
  fs.mkdirSync(path.join(tmp, 'data'));
  fs.writeFileSync(path.join(tmp, 'data', 'maps.json'), JSON.stringify(MAPS));
  const proc = spawn('node', ['server.js'], { cwd: tmp, stdio: 'ignore', env: { ...process.env, PORT: String(PORT), PASSWORD_AUTH: '1' } });
  try {
  const req = (u, body) => fetch(BASE + u, body ? { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body).toString() } : undefined)
    .then(r => r.json()).catch(() => null);

  console.log('Сервер и API:');
  ok(!!await until(async () => { const d = await req('/getMapsForList?mapType=race'); return d && d.maps; }, 15000), 'сервер поднялся, список отдаётся');

  const list = (await req('/getMapsForList?mapType=race')) || {};
  const byName = {}; (list.maps || []).forEach(m => { byName[m.mapName] = m; });
  ok(['Preview Shapes', 'Broken Data', 'Empty Map', 'Huge Map'].every(n => byName[n]), 'все 4 тестовые карты в списке (плюс builtin)', Object.keys(byName).length);

  const p1 = byName['Preview Shapes'] && byName['Preview Shapes'].preview;
  ok(!!p1 && Array.isArray(p1.objs) && p1.objs.length === objs.length, 'у карты есть preview со всеми объектами', p1 && p1.objs && p1.objs.length);
  ok(p1 && p1.bg === '#101820', 'фон карты доехал в preview.bg', p1 && p1.bg);
  const badKeys = p1 ? p1.objs.filter(o => Object.keys(o).some(k => PREV_KEYS.indexOf(k) === -1)) : [{ x: 1 }];
  ok(badKeys.length === 0, 'только короткие ключи ' + PREV_KEYS.join(','), JSON.stringify(badKeys[0] || null));
  const tex = p1 && p1.objs.filter(o => o.k === 'brick');
  ok(tex && tex.length === 1, 'текстура блока — коротким ключом k', JSON.stringify(tex && tex[0]));
  ok(!!(p1 && p1.objs.filter(o => o.r === 15).length), 'поворот — коротким ключом r');
  ok(!!(p1 && p1.objs.filter(o => o.o === 0.5).length), 'прозрачность — коротким ключом o');
  ok(!!(p1 && p1.objs.filter(o => o.s === 'rhombus' && o.t === 'triangle').length), 'форма фигуры — коротким ключом s');
  ok(!!(p1 && p1.objs.filter(o => o.s === 'star5' && o.m === 1).length), 'зеркало фигуры — коротким ключом m');
  ok(!!(p1 && p1.objs.filter(o => o.t === 'finishline').length) && !!(p1.objs.filter(o => o.t === 'spawn').length), 'spawn и финиш на месте');
  ok(!('text' in (p1 && p1.objs.filter(o => o.t === 'text')[0] || {})), 'текстовое содержимое в превью не утекает');

  const huge = byName['Huge Map'] && byName['Huge Map'].preview;
  ok(huge && huge.objs.length === 400, 'объектов в превью не больше 400', huge && huge.objs.length);
  ok(byName['Broken Data'] && byName['Broken Data'].preview === null, 'битая mapData — preview: null, список не падает');
  const empty = byName['Empty Map'] && byName['Empty Map'].preview;
  ok(empty && Array.isArray(empty.objs) && empty.objs.length === 0, 'пустая карта — пустой objs');

  console.log('Страница Maps Browser:');
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  const errs = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    p.on('pageerror', e => errs.push(e.message.slice(0, 200)));
    await p.goto(BASE + '/mapsBrowser');
    const rowsOk = !!await until(() => p.evaluate(() =>
      ['Preview Shapes', 'Broken Data', 'Empty Map', 'Huge Map'].every(n => document.querySelector('.mbRow[data-map="' + n + '"]'))), 10000);
    ok(rowsOk, '4 тестовые карточки отрисовались');
    const stat = await p.evaluate(() => {
      const darkOf = r => {
        const c = r.querySelector('canvas.mbPrev');
        if (!c) return -1;
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let dark = 0;
        for (let i = 0; i < d.length; i += 40) if (d[i] < 100) dark++;
        return dark;
      };
      const info = {};
      ['Preview Shapes', 'Huge Map', 'Broken Data', 'Empty Map'].forEach(n => {
        const r = document.querySelector('.mbRow[data-map="' + n + '"]');
        info[n] = r ? { hasCanvas: !!r.querySelector('canvas.mbPrev'), dark: darkOf(r) } : null;
      });
      return info;
    });
    ok(stat['Preview Shapes'] && stat['Preview Shapes'].hasCanvas, 'у карты с геометрией есть canvas');
    ok(stat['Huge Map'] && stat['Huge Map'].hasCanvas, 'у большой карты есть canvas');
    ok(stat['Broken Data'] && !stat['Broken Data'].hasCanvas, 'у карты с битой mapData canvas нет');
    ok(stat['Empty Map'] && !stat['Empty Map'].hasCanvas, 'у пустой карты canvas нет');
    ok(stat['Preview Shapes'].dark > 50, 'превью «Preview Shapes» нарисовано (тёмные пиксели)', stat['Preview Shapes'].dark);
    ok(stat['Huge Map'].dark > 50, 'превью «Huge Map» нарисовано', stat['Huge Map'].dark);
    // фон карты: у «Preview Shapes» фон #101820 — верхний левый пиксель тёмно-синий, не светло-серый
    const bgPx = await p.evaluate(() => {
      const r = Array.from(document.querySelectorAll('#mbList .mbRow')).filter(x => x.dataset.map === 'Preview Shapes')[0];
      const d = r.querySelector('canvas.mbPrev').getContext('2d').getImageData(3, 3, 1, 1).data;
      return [d[0], d[1], d[2]];
    });
    ok(bgPx[0] === 16 && bgPx[1] === 24 && bgPx[2] === 32, 'фон превью — цвет карты (#101820)', JSON.stringify(bgPx));
    ok(!errs.length, 'без ошибок на странице', errs.join(' | '));
  } catch (e) { fail++; console.log('  ✗ тест упал: ' + (e && e.stack || e)); }
  await b.close();
  } finally {
    try { proc.kill(); } catch (e) {}
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  }
  console.log(`\n${pass} ok, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();

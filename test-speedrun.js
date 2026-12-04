/* Speedrun (idea from the "SPEEDRUN ANALYSIS" screenshot):
   CJ = corner jump, EJ = edge jump boosts in the physics, a tag above the
   player, and the three-route analysis panel on the finish.
   File-level checks, no browser needed. */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  \u2713 ' : '  \u2717 ') + m, x === undefined ? '' : x); };

const gh = fs.readFileSync(path.join(__dirname, 'game.html'), 'utf8');
const gj = fs.readFileSync(path.join(__dirname, 'game.js'), 'utf8');
const i18 = fs.readFileSync(path.join(__dirname, 'i18n.js'), 'utf8');

console.log('1. Corner jump (CJ):');
ok(/var cj = !pl\.ground && pl\.wall !== 0 && \(\(pl\.wall === 1 && keys\.l\) \|\| \(pl\.wall === -1 && keys\.r\)\);/.test(gh),
  'CJ = jump pressed into the wall you touch');
ok(/pl\.vx \+= dirIn \* 1\.1; pl\._cjAt = Date\.now\(\);/.test(gh), 'CJ boosts up and into the wall, flashes the tag');

console.log('2. Edge jump (EJ):');
ok(/var ej = !pl\.ground && !cj && coy > COYOTE - 4;/.test(gh), 'EJ = jump in the first frames of the coyote window');
ok(/pl\.vx \+= dirIn \* 0\.9; pl\._ejAt = Date\.now\(\);/.test(gh), 'EJ boosts forward along the run');
ok(/cj \? 1\.12 : ej \? 1\.06 : 1/.test(gh), 'CJ/EJ multipliers are small and honest (1.12 / 1.06)');

console.log('3. Tags above the player:');
ok(/function drawJumpTag/.test(gh) && /TR_TAG\('cjTag'/.test(gh), 'tag painter with translated text');
ok(/cjTag: "G1 Corner jump", ejTag: "E1 Edge jump"/.test(i18), 'EN tag labels (G1/E1 as on the routes photo)');
ok(/cjTag: "G1 Corner jump", ejTag: "E1 Edge jump"/.test(i18.split('var RU = {')[1] || ''), 'tag labels translated in RU table too');

console.log('4. Speedrun analysis panel:');
ok(/function speedrunPanel/.test(gj) && /speedrunPanel\(\);/.test(gj), 'panel shown once per finish (checkRaceFinish)');
ok(/srTitle/.test(gj) && /srFastest/.test(gj) && /srOptimal/.test(gj) && /srAlt/.test(gj),
  'three routes: fastest, optimal, alternative');
ok(/ghostPbStart/.test(gj), 'personal best captured at run start, before the new record overwrites it');
ok(/bfGhost:' \+ key/.test(gj) || /'bfGhost:' \+ key/.test(gj), 'PB source is the saved best run (ghost)');
ok(/srOptHint/.test(i18) && /srAltHint/.test(i18), 'hint texts translated');

console.log('5. Training page mentions the mechanics:');
const tr = fs.readFileSync(path.join(__dirname, 'training.html'), 'utf8');
ok(/corner jump/i.test(tr) && /edge jump/i.test(tr), 'Training tips explain CJ and EJ');


console.log('6. Panel logic runs with a stub DOM:');
{
  // extract speedrunPanel source and run it against a stub DOM
  const gjs = fs.readFileSync(path.join(__dirname, 'game.js'), 'utf8');
  const a = gjs.indexOf('var srPanel = null, srPanelT = null;');
  const b = gjs.indexOf('function speedrunPanel()');
  const src = gjs.slice(a, gjs.indexOf('\n  }\n', b) + 5);
  const run = (timeMs, pb) => {
    const made = [];
    const documentStub = { createElement: () => ({ style: {}, innerHTML: '' }), body: { appendChild: c => made.push(c) } };
    const f = new Function('currentMap', 'GAME', 'ghostPbStart', 'MODE', 'TR', 'esc', 'document', 'clearTimeout', 'setTimeout',
      src + '\nspeedrunPanel();');
    f({ author: 'qwied', mapName: 'Training (C)' }, { timeMs: timeMs }, pb, 'race',
      (k, d) => d, s => String(s), documentStub, () => {}, () => 1);
    return made;
  };
  const made = run(12345, 15000);
  ok(made.length === 1 && made[0].innerHTML.indexOf('SPEEDRUN ANALYSIS') !== -1 && made[0].innerHTML.indexOf('12.35 s') !== -1
     && made[0].innerHTML.indexOf('NEW BEST') !== -1, 'run faster than PB: shows the time and NEW BEST');
  const made2 = run(9000, 15000);
  ok(made2.length === 1 && made2[0].innerHTML.indexOf('NEW BEST') !== -1, 'new best is flagged when the run beats the PB');
  const made3 = run(15000, 15000);
  ok(made3.length === 1 && made3[0].innerHTML.indexOf('14.55 s') !== -1, 'optimal target is 3% off the PB');
}

console.log(fail ? `\nПРОВАЛЕНО: ${fail}` : '\nСПИДРАН ЗЕЛЁНЫЙ');
process.exit(fail ? 1 : 0);

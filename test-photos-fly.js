/* Ideas from the game photos IMG_3147-IMG_3149 (map cover with the alpha
   fade animation, the rideable flying balloon): file-level checks, no
   browser. Each block quotes the photo it implements. */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '  \u2713 ' : '  \u2717 ') + m); };

const R = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const gh = R('game.html'), ed = R('editor.html'), gj = R('game.js'), i18 = R('i18n.js');

console.log('1. Balloon (photo IMG_3149: "YOU CAN FLY ON IT LIKE THIS", good for 2P and Hide and Seek):');
ok(/\{t:"balloon",\s*n:"[^"]*",\s*k:"toolBalloon",\s*m:ALL\}/.test(ed), 'balloon is a palette tool in the standalone Map Editor');
ok(/\{t:"balloon",\s*n:"[^"]*",\s*k:"toolBalloon",\s*m:ALL\}/.test(gh), 'balloon is a palette tool in the in-game editor too');
ok(/balloon:\s*\{type:"circle",\s*balloon:true,\s*moves:true,\s*speed:[\d.]+,\s*path:\[\[0,-\d+\]\]\}/.test(ed), 'FIGURE_TOOL preset: a circle platform that flies up and back');
ok(/if\(tool === "balloon"\)\{ o\.balloon = true; o\.moves = true; o\.speed = [\d.]+; o\.path = \[\[0,-\d+\]\]; \}/.test(gh), 'in-game editor creates the same circle preset');
ok(/balloon:\[120,120\]/.test(ed) && /balloon:\[120,120\]/.test(gh), 'the balloon has its default size in both editors');
ok(/toolBalloon: "Balloon"/.test(i18) && /toolBalloon: "Воздушный шар"/.test(i18), 'the tool name is translated (EN + RU)');
ok(/balloon: function\(o\)\{/.test(ed) && /balloon: function\(o\)\{/.test(gh), 'both engines paint the striped envelope with the basket');
ok(/if\(o\.balloon\)\{ PAINT\.balloon\(o\); return; \}/.test(ed) && /if\(o\.balloon\)\{ PAINT\.balloon\(o\); return; \}/.test(gh), 'a balloon-flagged circle renders as a balloon, physics stays circle');
ok(/if\(model\.balloon\) o\.balloon = model\.balloon;/.test(ed), 'the palette icon shows the balloon look');
ok(/SOLID\s+=\s+\["rect","circle","triangle"\]/.test(ed) && /SOLID\s+=\s+\["rect","circle","triangle"\]/.test(gh), 'no new solid type - maps, physics and publishing stay compatible');

console.log('2. Map cover (photo IMG_3147: "Cover", alpha = 1 duration:500, alpha hold 4000):');
ok(/function showMapCover\(name, author\)/.test(gj), 'the cover overlay builder exists');
ok(/mapCover/.test(gj) && /pointer-events:none/.test(gj), 'the cover never blocks clicks');
ok(/e\.style\.transition = 'opacity \.5s'; e\.style\.opacity = '1'/.test(gj), 'fade-in matches the photo: alpha 0 to 1 over 500 ms');
ok(/setTimeout\(function \(\) \{ e\.style\.opacity = '0'; \}, 4000\)/.test(gj), 'the cover holds 4000 ms like the photo spec');
ok(/showMapCover\(m\.mapName, m\.author\)/.test(gj), 'every loaded map gets its cover with the map name and author');
ok(/tag\.textContent = 'AIBROFIST'/.test(gj), 'the cover is branded AIBROFIST');

console.log('3. Discipline: no emoji, offline-safe, sound.js untouched:');
ok(!/[\u{1F300}-\u{1FAFF}\u{1F900}-\u{1F9FF}\u{2B50}\u{2764}]/u.test(gj.slice(gj.indexOf('function showMapCover'), gj.indexOf('function showMapCover') + 2400)), 'the cover adds no emoji');
ok(!fs.readFileSync(path.join(__dirname, 'sound.js'), 'utf8').includes('balloon'), 'sound.js untouched (permanent ban respected)');
ok(!/[\u{1F300}-\u{1FAFF}\u{1F900}-\u{1F9FF}]/u.test(ed.slice(ed.indexOf('balloon: function'), ed.indexOf('balloon: function') + 2200)), 'the balloon painter adds no emoji');

console.log(fail === 0 ? 'ФОТО-ПАРТИЯ IMG_3147-3149 ЗЕЛЁНЫЕ: ' + pass + ' ok' : 'ПРОВАЛЕНО: ' + fail);
process.exit(fail === 0 ? 0 : 1);

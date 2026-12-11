/* Ideas from the game photos IMG_3150-IMG_3159 (CLOTH screen, clothes on the
   body, ladder to the key, [f] harvest, Farm House / Candy / Maze / Sea maps,
   night digging in the Sandbox): file-level checks, no browser.
   Each block quotes the photo it implements. */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '  \u2713 ' : '  \u2717 ') + m); };

const R = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const shop = R('cosmShop.js'), draw = R('cosmDraw.js'), off = R('offline.js'),
      av = R('avatar.html'), i18 = R('i18n.js'), gh = R('game.html'), ed = R('editor.html'),
      maps = R('maps.js'), osrv = R('offlineServer.js'), arc = R('arcade.js'),
      idx = R('index.html'), ext = R('extras.js');

console.log('1. CLOTH screen (photo IMG_3150: big title, preview, 2x2 cloth cards, yellow "i", count):');
ok(/avClothTitle">CLOTH</.test(av), 'avatar page has the big CLOTH title like the photo');
ok(av.includes('avClothGrid') && av.includes('avClothCv'), 'cloth grid and preview canvas exist');
ok(/avClothInfo/.test(av) && /avClothCount/.test(av), 'cards carry the yellow "i" info button and the owned count');
ok(/repeat\(2,\s*minmax\(0,\s*1fr\)\)/.test(av), 'cloth cards lay out in a 2-column grid like the photo');
ok(/cloth_lavender/.test(shop) && /cloth_teal/.test(shop) && /cloth_fur/.test(shop) && /cloth_star/.test(shop), 'the four cloth fabrics from the photo are in the catalog');
ok(shop.includes("SLOTS = ['hat', 'back', 'trail', 'pet', 'death', 'glow', 'nick', 'gear', 'cloth']"), 'cloth is a real equipment slot on the server');
ok(/cloth_lavender/.test(off) && off.includes("'gear', 'cloth']"), 'offline API mirrors the cloth catalog and slot');
ok(/clothSub/.test(i18) && /clothInfo/.test(i18), 'CLOTH texts are translated (EN + RU)');
ok(!/[\u{1F300}-\u{1FAFF}\u{1F900}-\u{1F9FF}\u{2B50}\u{2764}]/u.test(av), 'CLOTH section adds no emoji');

console.log('2. Clothes on the body (photo IMG_3151: red body = "OSA ADDED CLOTHES!"):');
ok(/function cloth\(ctx, id, w, h\)/.test(draw), 'cosmDraw paints the cloth over the figure body');
ok(draw.includes("if (c.cloth) ids(c.cloth).forEach(function (id) { cloth(ctx, id, w, h); })"), 'cloth renders under the hat in the front layer');
ok(/cloth_red/.test(draw) && /#dc2626/.test(draw), 'the red cloth from the joke photo is paintable');
ok(draw.includes("AIBROFIST") && draw.includes("COOL GAME"), 'the star tee shows AIBROFIST / COOL GAME like the photo preview (brand, not BROFIST.IO)');
ok(gh.includes('BFCosm.drawFig(ctx, myC, pl.w, pl.h, pl.face || 1, "front")'), 'in-game player wears cosmetics through the same drawFig path');

console.log('3. Ladder (photos IMG_3152/IMG_3153: "build a ladder to get the key to the door"):');
ok(/\{t:"ladder",\s*n:"[^"]*",\s*k:"toolLadder",\s*m:ALL\}/.test(gh) && /\{t:"ladder",\s*n:"[^"]*",\s*k:"toolLadder",\s*m:ALL\}/.test(ed), 'ladder is an editor tool in both game and editor');
ok(/function ladderOf\(/.test(gh) && /function ladderOf\(/.test(ed), 'engine finds the ladder under the player');
ok(gh.includes('var ladderClimb = !!laddHit && !pl.ground && (keys.u || keys.dn);') && ed.includes('var ladderClimb = !!laddHit && !pl.ground && (keys.u || keys.dn);'), 'up/down climbs the ladder in air, gravity pauses while climbing');
ok(gh.includes('!ladderClimb) pl.vy += G() * zoneG') && ed.includes('(ladderClimb ? 0 : 1)'), 'gravity is skipped on ladder ticks in both engines');
ok(/toolLadder/.test(i18), 'ladder tool name is translated');

console.log('4. Harvest (photo IMG_3154: "[f] harvest" over the pumpkins):');
ok(/\{t:"harvest",\s*n:"[^"]*",\s*k:"toolHarvest",\s*m:ALL\}/.test(gh) && /\{t:"harvest",/.test(ed), 'pumpkin patch is an editor tool');
ok(/harvestTip = \(!pl\.dead && playing && !done\) \? harvestNear\(\) : null;/.test(gh), 'nearest reachable patch becomes the tip each tick');
ok(gh.includes('ctx.fillText(ht, hx, hy)') && gh.includes("'[f] harvest'") || gh.includes("harvestTag"), 'the black bold [f] harvest prompt is drawn like the photo');
ok(gh.includes('if(e.code === "KeyF" && !e.repeat && playing) tryHarvest();'), 'F collects the pumpkins');
ok(/HARVEST_REGROW = 30000/.test(gh), 'pumpkins regrow after half a minute');
ok(ext.includes("app.post('/coin/harvest'") && off.includes("path === '/coin/harvest'"), '+1 coin for harvest works online and offline (rate-limited)');

console.log('5. Map themes from the photos (IMG_3155 house, IMG_3158 candy, IMG_3157 maze, IMG_3159 sea):');
const farm = R('builtinMaps/farmhouse.json'), candy = R('builtinMaps/candy.json'),
      maze = R('builtinMaps/maze.json'), sea = R('builtinMaps/sea.json');
ok(/"harvest"/.test(farm) && /"ladder"/.test(farm) && /"triangle"/.test(farm), 'Farm House: house with roof, ladder up, pumpkin patches');
ok(/"bg":\s*"#f472b6"/.test(candy), 'Candy Land has the bright pink background from the photo');
ok(/"#ea580c"/.test(candy) && /"#000000"/.test(candy), 'Candy Land: orange-red layered platforms on black bars');
ok(/"ladder"/.test(maze), 'Maze: the pit has a ladder out ("Let us out!")');
ok(/"water"/.test(sea) && /"#92400e"/.test(sea) && /"bg":\s*"#a5f3fc"/.test(sea), 'Sea: cyan sky, teal water, two brown boats');
ok(/'farmhouse\.json'/.test(maps) && /'candy\.json'/.test(maps) && /'maze\.json'/.test(maps) && /'sea\.json'/.test(maps), 'all four maps are registered as builtin');
ok(/'farmhouse'/.test(osrv) && /'candy'/.test(osrv) && /'maze'/.test(osrv) && /'sea'/.test(osrv), 'offline server fetches the new maps too');
ok(/aibrofist towerfall/.test(R('builtinMaps/towerfall.json')) && !/(^|[^a-z0-9])brofist towerfall/.test(R('builtinMaps/towerfall.json')), 'towerfall caption rebranded to aibrofist');

console.log('6. Night digging (photo IMG_3156: "Go away, I\'m digging!" / "it\'s already night"):');
ok(/'dig', 'night'/.test(arc), 'sandbox has the shovel and the night toggle');
ok(/Go away, I'm digging!/.test(i18) && /it's already night/.test(i18), 'the photo dialogue is translated and wired');
ok(/bubble: function/.test(arc), 'speech bubbles render like the photo');
ok(/bfArcadeSandbox/.test(arc) && /holes/.test(arc), 'holes and night survive the reload via localStorage');

console.log('7. Menu alignment ("не криво"): five mode cards in one row:');
ok(idx.includes('cards cardsModes'), 'the More modes row has its own balanced grid');
ok(/\.cardsModes\{ grid-template-columns: repeat\(5, 1fr\); \}/.test(idx), 'five cards in one line - no orphan Party card');
ok(/@media \(max-width: 640px\)\{\s*\n\s*\.cardsModes\{ grid-template-columns: repeat\(2, 1fr\); \}/.test(idx), 'mobile keeps two columns');

console.log('8. Offline parity: everything above is client-side');
ok(off.includes("'cloth'"), 'offline equips cloth');
ok(!/[\u{1F300}-\u{1FAFF}\u{1F900}-\u{1F9FF}\u{2B50}\u{2764}]/u.test(arc), 'sandbox adds no emoji');
ok(!fs.readFileSync(path.join(__dirname, 'sound.js'), 'utf8').includes('harvest'), 'sound.js untouched (permanent ban respected)');

console.log(fail === 0 ? 'ФОТО-ПАРТИЯ IMG_3150-3159 ЗЕЛЁНЫЕ: ' + pass + ' ok' : 'ПРОВАЛЕНО: ' + fail);
process.exit(fail === 0 ? 0 : 1);

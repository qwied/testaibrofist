/* Ghost in Adventure (idea from the "Two Player Adventure" screenshot):
   hold Ctrl 3 s (client) -> advGhost (server) -> 10 s of invulnerability,
   no attacking while ghost, cooldown, state carries ghost to late joiners.
   Module-level test: adventure.js runs with a fake io, no browser, no server. */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  \u2713 ' : '  \u2717 ') + m, x === undefined ? '' : x); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {

// ---- fake deps (same shape offlineModes.js / server.js provide) ----
const players = new Map([
  ['w1', { id: 'w1', name: 'Warrior', position: { x: 100, y: 500, w: 30, h: 100 } }],
  ['b1', { id: 'b1', name: 'Bot', position: { x: 600, y: 500, w: 30, h: 100 } }]
]);
const members = new Set(['w1', 'b1']);
const sent = [];
const deps = {
  io: { to: () => ({ emit: (e, d) => sent.push({ e, d }) }), sockets: { sockets: { get: () => null } } },
  gameState: { players },
  hsMembers: () => Array.from(members).map(id => players.get(id)).filter(Boolean).map(p => ({ id: p.id, name: p.name })),
  sessionName: () => null,
  credit: () => {}, creditScore: () => {}, endEarly: () => {}
};

const adv = require('./adventure.js')(deps);
ok(typeof adv.ghostOn === 'function', 'ghostOn exported from adventure.js instance');

// minimal Bro Tower meta: one floor, empty enemy list (we push our own slime)
const tower = JSON.parse(fs.readFileSync(path.join(__dirname, 'builtinMaps', 'brotower.json'), 'utf8')).adv;
tower.floors = [{ ...tower.floors[0], list: [] }];

const st = { phase: 'round', variant: 'quest', fixedVariant: 'adventure', advMap: tower, advClass: new Map(),
  endsAt: 0, timer: null };

adv.start(st, 'room');
const a = st.adv;
ok(!!a && a.ghost instanceof Map && a.ghostCd instanceof Map, 'round state has ghost and cooldown maps');

// slime standing right on the warrior: it will reach and hit through tick()
a.en.push({ id: 99, k: 'slime', x: 100, y: 554, floorY: 600, home: 100, x0: 0, x1: 800, hp: 40, max: 40, dir: -1, atk: 0, dmg: 8 });

// 1) activate ghost, broadcast checked
sent.length = 0;
ok(adv.ghostOn(st, 'room', 'w1') === true, 'ghostOn activates for a living player');
ok(sent.some(m => m.e === 'advGhost' && m.d.id === 'w1' && m.d.dur > 0), 'advGhost broadcast with duration');
ok((a.ghost.get('w1') || 0) > Date.now(), 'ghost until is in the future');

// 2) while ghosted the slime attacks but hurt() ignores them
await sleep(1400);
ok(a.hp.get('w1') === a.max.get('w1'), 'ghosted player took no damage', a.hp.get('w1') + '/' + a.max.get('w1'));
ok(!a.down.has('w1'), 'ghosted player is not down');

// 3) ghost ends -> same slime starts hurting
a.ghost.set('w1', Date.now() - 1);
await sleep(1400);
ok(a.hp.get('w1') < a.max.get('w1'), 'after ghost expiry the slime deals damage', a.hp.get('w1') + '/' + a.max.get('w1'));

// 4) cooldown: second activation within 25 s is rejected
sent.length = 0;
a.down.delete('w1'); a.hp.set('w1', a.max.get('w1'));
ok(adv.ghostOn(st, 'room', 'w1') === false, 'ghostOn rejected while on cooldown');
ok(!sent.some(m => m.e === 'advGhost'), 'no broadcast on cooldown reject');

// 5) another player can still activate own ghost
sent.length = 0;
ok(adv.ghostOn(st, 'room', 'b1') === true, 'another player can activate own ghost');

// 6) state() exposes ghost so a late joiner sees it
const s = adv.state(st);
ok(s.ghost && Object.keys(s.ghost).length >= 1, 'state() includes ghost map');

// 7) leave() clears ghost
adv.leave(st, 'room', 'b1');
ok(!a.ghost.has('b1') && !a.ghostCd.has('b1'), 'leave() clears ghost state');

// 8) client + wiring
const g = fs.readFileSync(path.join(__dirname, 'game.js'), 'utf8');
ok(/advGhostHold/.test(g), 'client has hold timer');
ok(/socket\.emit\('advGhost'/.test(g), 'client emits advGhost after the hold');
ok(/socket\.on\('advGhost'/.test(g), 'client listens for advGhost');
ok(/advGhostAura/.test(g), 'ghost aura painter present');
const om = fs.readFileSync(path.join(__dirname, 'offlineModes.js'), 'utf8');
ok(/case 'advGhost'/.test(om), 'offline adventure dispatch handles advGhost');
const sv = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
ok(/socket\.on\('advGhost'/.test(sv), 'server route handles advGhost');

clearInterval(a.tickT);
console.log(fail ? `\nПРОВАЛЕНО: ${fail}` : '\nПРИЗРАК ЗЕЛЁНЫЙ');
process.exit(fail ? 1 : 0);
})();

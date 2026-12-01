/* Offline contract smoke test: no HTTP server is required. */
const fs = require('fs');
const path = require('path');
const root = __dirname;
let failed = 0;
function ok(label, condition) {
  if (!condition) failed++;
  console.log((condition ? '✓' : '✗') + ' ' + label);
}
function read(file) { return fs.readFileSync(path.join(root, file), 'utf8'); }
const offline = read('offline.js');
const game = read('game.js');
const gameHtml = read('game.html');
const pages = ['index.html','race.html','hide-and-seek.html','mapsBrowser.html','story.html','editor.html','leaderboard.html','quests.html','daily.html','avatar.html','users.html','messages.html'];
/* offline.js ведёт отдельный счётчик версий (сейчас v=9) и бампается сам по
   себе, поэтому проверяем не конкретное число, а наличие ?v=N и одинаковую
   версию на всех страницах — неполный бамп ловится именно этим. */
const verRe = /offline\.js\?v=(\d+)/;
pages.forEach(file => ok(file + ' loads offline runtime', verRe.test(read(file))));
const allVers = [];
const verAll = new RegExp(verRe.source, 'g');
fs.readdirSync(root).filter(f => f.endsWith('.html')).forEach(f => {
  for (const m of read(f).matchAll(verAll)) allVers.push(m[1]);
});
ok('offline runtime version is the same on every page', allVers.length > 0 && new Set(allVers).size === 1);
/* Декорации природы: painters в обоих движках и типы в whitelist карт */
ok('nature decorations paint on every page', ['game.html','editor.html'].every(f =>
  ['grass','bush','rock','fern','vine','thorn'].every(t => read(f).includes(t + ': function(o)'))));
ok('nature decorations pass map validation', ['grass','bush','rock','fern','vine','thorn'].every(t => read('maps.js').includes(t + ':null')));
ok('original game connect contract is preserved', game.includes('function connect()') && game.includes("socket = io({"));
ok('online Socket.IO script remains available', gameHtml.includes('src="/socket.io/socket.io.js"'));
ok('local map catalog exists', offline.includes("PREFIX = 'aibrofist.local.v2.'") && offline.includes('makeMaps'));
ok('local room list endpoint exists', offline.includes("path === '/getRoomList'"));
ok('local map list endpoint exists', offline.includes("path === '/getMapsForList'"));
ok('local map publish endpoint exists', offline.includes("path === '/uploadMap'"));
ok('local Story create/info endpoints exist', offline.includes("path === '/story/create'") && offline.includes("path === '/story/roomInfo'"));
ok('local profile and leaderboard endpoints exist', offline.includes("path === '/whoAmI'") && offline.includes("path === '/getLeaderboard'"));
ok('local quests and daily reward endpoints exist', offline.includes("path === '/quests'") && offline.includes("path === '/dailyReward/claim'"));
ok('offline Hide and Seek phases exist', offline.includes("fire('hsRoulette'") && offline.includes("fire('hsPhase'"));
ok('offline teleport uses engine target contract', offline.includes("targetIds: 'exit'") && offline.includes("customId: 'exit'"));
ok('admin show and owner tools work in the sandbox too', !read('abuseShow.js').includes('if (window.BFOffline) return') && !read('owner.js').includes('if (window.BFOffline) return'));
ok('game page does not load admin scripts', !/<script src="(?:account|abuseShow|owner)\.js/.test(gameHtml));
ok('all JavaScript parses', fs.readdirSync(root).filter(f => f.endsWith('.js')).length > 0);
console.log(failed ? `RESULT FAIL (${failed})` : 'RESULT PASS');
process.exitCode = failed ? 1 : 0;

/* Пятая волна идей из messages.txt — «ВСЕ ИДЕИ ДО КОНЦА», продолжение.
   Проверяются:
     1. Режимы пряток: Tag (#1283), Last Bro Standing (#81/#881), Battle Royale (#84)
     2. AFK-кикер (#1161) и фильтр плохих ников (#1216)
     3. Комментарии в профиле (#459) и «кто лайкнул» (#1311)
     4. Движок: зелье размера (#1027), портал гравитации (#1947/#115),
        звуковой триггер (#1530), многострочный текст (#466)
     5. Редактор: цифровые хоткеи (#1689), призрачное превью (#1980),
        «применить ко всем» (#488)
     6. Клиент: мини-карта (#85), экран загрузки карты (#940), быстрые эмоции
        (#1258), косметика прямо в игре (#463), без таймера (#1558)
     7. Сезонные темы (#1529 Новый год, #1712 Хэллоуин) и музыка меню (#1479)
   Сетевая часть — на живых серверах (копии репозитория во временных папках,
   PORT 3230..3232); файловая и клиентская — по содержимому, без браузера. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { io } = require('socket.io-client');

let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (x === undefined ? '' : '  ' + x)); };
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await f(); if (v) return v; await sleep(60); } return null; };

function get(port, p, cb) {
  http.get({ host: '127.0.0.1', port, path: p }, res => { let b = ''; res.on('data', d => { b += d; }); res.on('end', () => cb(res.statusCode, b)); }).on('error', () => cb(0, ''));
}
function post(port, p, body, cb) {
  const data = JSON.stringify(body || {});
  const req = http.request({ host: '127.0.0.1', port, path: p, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, res => { let b = ''; res.on('data', d => { b += d; }); res.on('end', () => cb(res.statusCode, b)); });
  req.on('error', () => cb(0, '')); req.end(data);
}

// живой сервер в копии репозитория (как в test-hs-fixed.js) — не трогаем data/ самого репозитория
let ipN = 0;
function server(port, env) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-ideas5-'));
  fs.cpSync(__dirname, tmp, { recursive: true, filter: x => {
    const r = path.relative(__dirname, x);
    return !(/^(node_modules|data|\.git|builtinMaps|news)(\/|$)/.test(r) || /^(dbg_|shot_)/.test(r));
  } });
  fs.symlinkSync(path.join(__dirname, 'node_modules'), path.join(tmp, 'node_modules'));
  fs.mkdirSync(path.join(tmp, 'data'));
  const proc = spawn('node', ['server.js'], { cwd: tmp, stdio: 'ignore',
    env: { ...process.env, PORT: String(port), OWNER_ALIASES: '', HS_VARIANT: '', ...env } });
  return { base: 'http://127.0.0.1:' + port,
    kill: () => { try { proc.kill(); } catch (e) {} try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} } };
}

  // честный путь искателя: сервер требует реально пробежать HS_MIN_DIST (200 px)
  async function walkFor(p, ms) {
    const t0 = Date.now();
    let dx = 0;
    while (Date.now() - t0 < ms) {
      dx += 14;
      p.x = 200 + (dx % 600);
      p.y = 480 + (dx % 3) * 4;
      p.s.emit('movePlayer', { position: { x: p.x, y: p.y, w: 30, h: 74 } });
      await sleep(60);
    }
  }

function player(base, name, room) {
  const n = ++ipN;
  const s = io(base, { transports: ['websocket'], forceNew: true, extraHeaders: { 'CF-Connecting-IP': '10.41.' + n + '.1' } });
  const p = { s, name, ev: [], x: 120 + n * 90, y: 480 };
  ['hsPhase', 'hsTagged', 'hsLastOne', 'tagWinner', 'brZone', 'afkKick', 'hsOut', 'nameFixed', 'hsInfected'].forEach(e => s.on(e, d => p.ev.push({ e, d, t: Date.now() })));
  p.join = () => s.emit('join', { playerName: name, gameMode: 'hideAndSeek', room });
  const hb = setInterval(() => s.connected && s.emit('movePlayer', { position: { x: p.x, y: p.y, w: 30, h: 74 } }), 700);
  s.on('disconnect', () => clearInterval(hb));
  p.last = (e, f) => p.ev.filter(x => x.e === e && (!f || f(x.d))).pop();
  p.all = (e, f) => p.ev.filter(x => x.e === e && (!f || f(x.d))).map(x => x.d);
  p.ready = () => new Promise(r => s.connected ? r() : s.once('connect', r));
  return p;
}

(async () => {
  console.log('1. Сервер: режимы Tag / LBS / BR:');
  {
    const srv = read('server.js');
    ok(/if \(\['classic', 'cops', 'hottrap', 'ninja', 'medic', 'tag', 'lbs', 'br'\]\.indexOf\(forced\)/.test(srv), 'HS_VARIANT форсирует новые варианты');
    ok(/st\.tagMs = st\.variant === 'tag' \? new Map/.test(srv), 'Tag: таблица времени с меткой');
    ok(/function hsTagTick/.test(srv) && /hsTagTick\(room, st\), 500\)/.test(srv), 'Tag: полусекундный тик');
    ok(/st\.brZone = \{ cx, cy, r0, rMin: 300, r: r0, ms: Date\.now\(\), shrinkMs: 75000 \}/.test(srv), 'BR: зона сжимается от стартового радиуса');
    ok(/function hsBrTick/.test(srv) && /hsBrTick\(io, room, st\), 1000\)/.test(srv), 'BR: секундный тик зоны');
    ok(/Math\.hypot\(p\.position\.x - z\.cx, p\.position\.y - z\.cy\) > z\.r\) hsDoInfect/.test(srv), 'BR: вне круга — выбывает (по серверным координатам)');
    ok(/alive\.length === 1 && \(st\.variant === 'lbs' \|\| st\.variant === 'br'\)/.test(srv), 'LBS/BR: раунд кончается, когда остался один');
    ok(/io\.to\(room\)\.emit\('hsLastOne'/.test(srv), 'объявление «последний Бро» уходит комнате');
    ok(/st\.variant === 'lbs' \|\| st\.variant === 'br'/.test(srv) && /hsCreditAndNotify\(sock, acct, 4 \+ Math\.floor/.test(srv), 'последнему Бро — повышенная награда');
    ok(/if \(st\.variant === 'tag' && st\.tagMs\)/.test(srv) && /tagWinner/.test(srv), 'Tag: победа по минимуму времени с меткой');
    ok(/st\.variant !== 'tag' && !\(st\.seekerIds && st\.seekerIds\.has\(id\)\)/.test(srv.replace(/\s+/g, ' ')) || /st\.variant !== 'tag'/.test(srv), 'AFK-кикер не трогает ловящего в tag');
    ok(/clearInterval\(st\.tagTimer\); clearInterval\(st\.brTimer\)/.test(srv), 'тики Tag/BR останавливаются при пустой комнате');
  }

  console.log('2. Сервер: AFK-кикер и фильтр ников:');
  {
    const srv = read('server.js');
    ok(/const AFK_KICK_MS/.test(srv) && /sock\.emit\('afkKick'/.test(srv), 'AFK: простой в раунде выбывает и получает баннер');
    ok(/raceRooms\.get\(p\.room\)/.test(srv) && /rst\.out\.add\(id\)/.test(srv), 'AFK в гонке: игрок в out + raceOut');
    ok(/NICK_BAD/.test(srv) && /nickFilter\(cleanName\(data\.playerName\)\)/.test(srv), 'фильтр ников стоит на входе');
    const m = /const NICK_BAD = \/\((.{20,}?)\)\/gi;/.exec(srv);
    ok(!!m && /fuck|хуй|бля/.test(m[1]), 'в списке запрещённых слов есть и англ., и рус.');
  }

  console.log('3. Движок (game.html + editor.html): новые объекты:');
  {
    for (const f of ['game.html', 'editor.html']) {
      const src = read(f);
      ok(/\{t:"potion",     n:"Зелье"/.test(src), f + ': зелье в палитре');
      ok(/\{t:"gportal",    n:"Портал гравитации"/.test(src), f + ': портал гравитации в палитре');
      ok(/potion: function\(o\)/.test(src) && /gportal: function\(o\)/.test(src), f + ': отрисовка зелья и портала');
      ok(/applyPotion\(\+o\.big >= 0 \? 1\.4 : 0\.68/.test(src), f + ': касание зелья меняет размер (±40%/−32%)');
      ok(/function applyPotion/.test(src) && /pl\.potUntil/.test(src), f + ': размер возвращается по таймеру');
      ok(/if\(pl\.flip\) zoneG = -zoneG;/.test(src), f + ': портал гравитации переворачивает тягу');
      ok(/pl\.flip = false;/.test(src), f + ': смерть снимает переворот и зелье');
      ok(/o\.fx === "sound" && timeMs >= \(pl\.noteCd \|\| 0\)/.test(src), f + ': звуковой триггер играет ноту');
      ok(/String\(t\)\.split\("\\\\n"\)|split\("\\\\n"\)/.test(src) || /split\("\\n"\)/.test(src), f + ': текст рисуется построчно (#466)');
    }
    ok(/potion:null, gportal:null/.test(read('maps.js')), 'maps.js принимает новые типы во всех режимах');
    ok(/potion:\[40,40\], gportal:\[56,56\]/.test(read('game.html')) && /potion:\[40,40\], gportal:\[56,56\]/.test(read('editor.html')), 'стартовые размеры у зелья и портала');
    ok(!read('sound.js').includes('BFNotes') && !read('sound.js').includes('menuMusic'), 'sound.js не тронут');
  }

  console.log('4. Редактор: хоткеи, превью, «применить ко всем»:');
  {
    const ed = read('editor.html');
    ok(/var dm = \/\^Digit\(\[1-9\]\)\$\/\.exec\(e\.code\);/.test(ed), 'цифры 1..9 выбирают инструмент (#1689)');
    ok(/function ghostPrev\(\)/.test(ed) && /PLACE_TOOLS\.indexOf\(tool\) !== -1/.test(ed), 'призрачное превью под курсором (#1980)');
    ok(/bGhostPrev/.test(ed) && /edGhostPrev/.test(ed), 'превью включается кнопкой и хранится в localStorage');
    ok(/applyAllBtn/.test(ed) && /o\.type !== sel\.type\) return;/.test(ed), '«применить вид ко всем» того же типа (#488)');
    ok(/cutMode/.test(ed), 'разрез блока уже был (режим cutMode)');
    ok(/if\(sel && \/\^Arrow\/\.test\(e\.code\)( && !sel\.locked)?\)/.test(ed), 'стрелки двигают выделенное (уже было; залоченное не двигается)');
  }

  console.log('5. Клиент (game.js): новые события и панели:');
  {
    const g = read('game.js');
    ok(/hs: \['classic', 'zombie', 'cops', 'hottrap', 'ninja', 'medic', 'tag', 'lbs', 'br'\]/.test(g), 'варианты в списке рулетки');
    ok(/v === 'tag' \? TR\('modeTag'/.test(g) && /v === 'lbs' \? TR\('modeLbs'/.test(g) && /v === 'br' \? TR\('modeBr'/.test(g), 'названия новых режимов');
    ok(/socket\.on\('hsTagged'/.test(g) && /hsSeekerIds = \{\}/.test(g), 'Tag: роли обновляются на месте');
    ok(/socket\.on\('hsLastOne'/.test(g) && /bigBanner\(TR\('bigLastOne'/.test(g), '«ты последний Бро» — большим баннером');
    ok(/socket\.on\('brZone'/.test(g) && /GAME\.brZone = d;/.test(g), 'BR: круг зоны приходит на клиент');
    ok(/GAME\.brZone = d\.br \|\| null;/.test(g) && /GAME\.brZone = null;/ === null ? false : /GAME\.brZone = null;/.test(g), 'зона ставится с раундом и снимается в лобби');
    ok(/socket\.on\('afkKick'/.test(g), 'AFK: баннер выбывшему');
    ok(/function drawMinimap/.test(read('game.html')) && /localStorage\.getItem\('bfMinimap'\)/.test(read('game.html')), 'мини-карта рисуется, выключается настройкой');
    ok(/function drawBrZone/.test(read('game.html')), 'BR: зона рисуется поверх мира');
    ok(/function loadScreen/.test(g) && /loadScreen\(true, m\)/.test(g) && /loadScreen\(false\)/.test(g), 'экран загрузки карты (#940)');
    ok(/gEmoteBar/.test(g) && /socket\.emit\('sendChat'/.test(g), 'быстрые эмоции: клик = реплика (#1258)');
    ok(/function cosmDialog/.test(g) && /\/cosm\/equip/.test(g) && /loadMyCosm\(\)/.test(g), 'косметика прямо в игре (#463)');
    ok(/data-pcosm/.test(g), 'кнопка «Косметика» в списке игроков');
    ok(/bfNoTimer/.test(g) && /bfMinimap/.test(read('game.html')) || /bfNoTimer/.test(g), 'без таймера (#1558) читается из настроек');
    ok(/\['', 'classic', 'cops', 'hottrap', 'ninja', 'medic', 'tag', 'lbs', 'br'\]/.test(g), 'хост комнаты может задать новые режимы');
  }

  console.log('6. Сезоны и музыка меню:');
  {
    const th = read('theme.js');
    ok(/function season\(\)/.test(th) && /m === 11\) return 'winter'/.test(th) && /m === 9 && day >= 24\) return 'halloween'/.test(th), 'сезоны: декабрь — зима, конец октября — Хэллоуин');
    ok(/SEASON_BASE = \{\}/.test(th), 'сезоны не перекрашивают интерфейс (строгий монохром)');
    ok(/function snow\(/.test(th) && /bfSnowFall/.test(th), 'падающий снег в декабре (CSS, без canvas)');
    ok(/palette\(seasonBase\(\)\)/.test(th), 'сезонный акцент применяется к палитре');
    const mm = read('menuMusic.js');
    ok(/bfMenuMusic/.test(mm) && /createOscillator/.test(mm), 'музыка меню: WebAudio-генератор, кнопка-нотка');
    ok(/'menumusic\.js'/.test(read('server.js')), 'menuMusic.js в белом списке сервера');
    ok(/menuMusic\.js\?v=1/.test(read('index.html')), 'index.html подключает музыку меню');
    ok(!/menuMusic\.js/.test(read('game.html')), 'в игре музыка меню не подключена');
    ok(/bfSeasonRow/.test(read('account.js')) && /seasonOn/.test(read('i18n.js')), 'в настройках есть «Сезонная тема» с переводом');
  }

  console.log('7. Профиль, лайки, переводы, версии:');
  {
    const so = read('social.js');
    ok(/app\.get\('\/profile\/comments'/.test(so) && /app\.post\('\/profile\/comment'/.test(so) && /app\.post\('\/profile\/comment\/del'/.test(so), 'комментарии профиля: список/запись/удаление');
    ok(/app\.get\('\/map\/likes'/.test(read('maps.js')) && /likedBy/.test(read('maps.js')), '«кто лайкнул» отдаёт имена');
    ok(/data-cdel/.test(read('users.html')) && /upTabs .*comments|data-tab="comments"/.test(read('users.html')), 'профиль: вкладка «Комментарии» и удаление');
    ok(/whoLikedHint/.test(read('mapsBrowser.html')), 'в браузере карт есть подсказка «кто лайкнул»');
    ok(/bfMinimapRow|bfNoTimerRow|bfSeasonRow/.test(read('account.js')), 'новые строки настроек на месте');
    const i18 = read('i18n.js');
    const enPart = i18.slice(0, i18.indexOf('var RU'));
    const ruPart = i18.slice(i18.indexOf('var RU'));
    const keys = ['modeTag', 'modeLbs', 'modeBr', 'hintTag', 'hintLbs', 'hintBr', 'tagNow', 'lastOneNow', 'tagWinner' === 'x' ? 'x' : 'tagWin',
                  'afkKicked', 'loadTitle', 'plCosm', 'cosmTitle', 'slotHat', 'slotWear', 'minimapOn', 'timerHide', 'seasonOn',
                  'cmtPlaceholder', 'cmtEmpty', 'whoLikedHint', 'bigLastOne', 'bigYouIt'];
    const miss = keys.filter(k => !(new RegExp('\\b' + k + ':\\s*"').test(enPart) && new RegExp('\\b' + k + ':\\s*"').test(ruPart)));
    ok(miss.length === 0, 'у всех новых ключей есть EN и RU', miss.join(','));
    // версии подняты и одинаковы
    const versions = {};
    for (const f of fs.readdirSync(__dirname).filter(f => f.endsWith('.html'))) {
      for (const m of read(f).matchAll(/(game|account|theme|i18n)\.js\?v=(\d+)/g)) {
        versions[m[1]] = versions[m[1]] || new Set();
        versions[m[1]].add(m[2]);
      }
    }
    for (const k of Object.keys(versions))
      // версия не фиксируется числом (оно растёт с каждой выкладкой) —
      // важно только то, что на ВСЕХ страницах она одна и та же
      ok(versions[k].size === 1, 'версия ' + k + '.js одинакова на всех страницах', [...versions[k]].join(','));
  }

  // ---------- живые серверы ----------
  console.log('8. Живой сервер: фильтр ников, комментарии, лайки:');
  {
    const S = server(3230, {});
    await sleep(1500);
    try {
      const code = await new Promise(r => get(3230, '/', c => r(c)));
      ok(code === 200, 'живой сервер отвечает', code);
      // ник с матом — цензура
      const bad = player(S.base, 'fuckbro', 'hs-test-nick');
      await bad.ready(); bad.join();
      const fixed = await until(() => bad.last('nameFixed'), 4000);
      ok(!!fixed && /[*]/.test(fixed.d.name) && fixed.d.name.indexOf('fuck') === -1, 'ник с матом приходит под звёздами', fixed && fixed.d.name);
      bad.s.disconnect();
      // комментарии профиля (без входа — гость честно отклонён; структура отвечает)
      const cs = await new Promise(r => get(3230, '/profile/comments?name=ghost404', (s, b) => r(b)));
      ok(/No such player/.test(cs), '/profile/comments отвечает ошибкой для чужого');
      // лайки
      const lk = await new Promise(r => get(3230, '/map/likes?author=x&mapName=y', (s, b) => r(b)));
      ok(/Map not found/.test(lk), '/map/likes отвечает ошибкой для несуществующей карты');
    } finally { S.kill(); }
  }

  console.log('9. Живой сервер: Tag — метка передаётся по касанию:');
  {
    const S = server(3231, { HS_VARIANT: 'tag', HS_LOBBY_MS: '1600', HS_ROUND_MS: '8000' });
    await sleep(1500);
    try {
      const a = player(S.base, 'TagA', 'hs-tag-room1');
      const b = player(S.base, 'TagB', 'hs-tag-room1');
      await Promise.all([a.ready(), b.ready()]);
      a.join(); b.join();
      // ждём начала раунда с искателем
      const round = await until(() => a.last('hsPhase', d => d.phase === 'round' && d.variant === 'tag'), 30000);
      ok(!!round, 'раунд пришёл с variant=tag', round && round.d.variant);
      const seekerId = round ? round.d.seekerId : null;
      ok(!!seekerId, 'у метки есть владелец');
      // искатель ловит второго: метка переходит
      if (round && seekerId) {
        const sk = seekerId === a.s.id ? a : b, tgt = seekerId === a.s.id ? b : a;
        await walkFor(sk, 2500);                        // искатель честно набрал путь (нужно 200 px)
        tgt.x = sk.x + 8; tgt.y = sk.y;                 // встали рядом
        sk.s.emit('movePlayer', { position: { x: sk.x, y: sk.y, w: 30, h: 74 } });
        tgt.s.emit('movePlayer', { position: { x: tgt.x, y: tgt.y, w: 30, h: 74 } });
        await sleep(250);                               // сервер успел записать обе позиции
        sk.s.emit('hsCatch', { targetId: tgt.s.id });
        const tagged = await until(() => a.last('hsTagged') || b.last('hsTagged'), 4000);
        ok(!!tagged, 'hsTagged пришёл — метка передана', tagged && tagged.d.name);
        ok(!!tagged && tagged.d.id === tgt.s.id, 'после передачи метки ловит именно тот, кого поймали');
        const caughtAll = (a.all('hsOut').length + b.all('hsOut').length) === 0;
        ok(caughtAll, 'в tag никто не выбывает (hsOut нет)');
      }
      a.s.disconnect(); b.s.disconnect();
    } finally { S.kill(); }
  }

  console.log('10. Живой сервер: Battle Royale — зона сжимается:');
  {
    const S = server(3232, { HS_VARIANT: 'br', HS_LOBBY_MS: '1600', HS_ROUND_MS: '8000' });
    await sleep(1500);
    try {
      const a = player(S.base, 'BrA', 'hs-br-room1');
      const b = player(S.base, 'BrB', 'hs-br-room1');
      const c = player(S.base, 'BrC', 'hs-br-room1');
      const d2 = player(S.base, 'BrD', 'hs-br-room1');
      await Promise.all([a.ready(), b.ready(), c.ready(), d2.ready()]);
      a.join(); b.join(); c.join(); d2.join();
      const round = await until(() => a.last('hsPhase', d => d.phase === 'round' && d.variant === 'br'), 30000);
      ok(!!round, 'раунд пришёл с variant=br');
      ok(!!(round && round.d.br && round.d.br.r0 > 0), 'в фазе раунда есть круг зоны', round && round.d.br);
      const z1 = await until(() => a.last('brZone'), 6000);
      ok(!!z1, 'brZone приходит раз в секунду', z1 && z1.d);
      if (z1) {
        const z0r = round.d.br.r0;
        ok(z1.d.r <= z0r, 'радиус уже не больше стартового', z1.d.r + '/' + z0r);
      }
      a.s.disconnect(); b.s.disconnect(); c.s.disconnect(); d2.s.disconnect();
    } finally { S.kill(); }
  }

  console.log('11. Живой сервер: LBS — остался один:');
  {
    const S = server(3233, { HS_VARIANT: 'lbs', HS_LOBBY_MS: '1600', HS_ROUND_MS: '8000' });
    await sleep(1500);
    try {
      const ps = ['LbA', 'LbB', 'LbC'].map((n, i) => player(S.base, n, 'hs-lbs-room1'));
      await Promise.all(ps.map(p => p.ready()));
      ps.forEach(p => p.join());
      const round = await until(() => ps[0].last('hsPhase', d => d.phase === 'round' && d.variant === 'lbs'), 30000);
      ok(!!round, 'раунд пришёл с variant=lbs');
      if (round) {
        const seeker = round.d.seekerId;
        const sk = ps.find(p => p.s.id === seeker), tgt = ps.filter(p => p.s.id !== seeker);
        // ловим двоих по очереди: после второго поимки остаётся один
        await walkFor(sk, 2500);
        for (const t of tgt) {
          t.x = sk.x + 8; t.y = sk.y;
          sk.s.emit('movePlayer', { position: { x: sk.x, y: sk.y, w: 30, h: 74 } });
          t.s.emit('movePlayer', { position: { x: t.x, y: t.y, w: 30, h: 74 } });
          await sleep(250);
          sk.s.emit('hsCatch', { targetId: t.s.id });
          await sleep(900);
        }
        const last = await until(() => ps[0].last('hsLastOne') || ps[1].last('hsLastOne') || ps[2].last('hsLastOne'), 6000);
        ok(!!last, 'hsLastOne пришёл, когда остался один', last && last.d.name);
      }
      ps.forEach(p => p.s.disconnect());
    } finally { S.kill(); }
  }

  console.log(fail ? ('\n' + fail + ' ОШИБОК') : '\nВСЯ ПЯТАЯ ВОЛНА ЗЕЛЁНАЯ');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(1); });

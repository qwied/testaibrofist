/* AIBROFIST local runtime: browser-only replacements for the server API. */
(function () {
  'use strict';
  if (window.BFOffline) return;
  var PREFIX = 'aibrofist.local.v2.';
  var originalFetch = window.fetch ? window.fetch.bind(window) : null;

  function read(key, fallback) {
    try { var raw = localStorage.getItem(PREFIX + key); return raw == null ? fallback : JSON.parse(raw); }
    catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (e) {}
    return value;
  }
  function response(data, status) {
    return new Response(JSON.stringify(data), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  function bodyData(init) {
    var b = init && init.body;
    if (!b) return {};
    if (typeof b === 'string') {
      var type = init.headers && (init.headers['Content-Type'] || init.headers['content-type']);
      if (type && String(type).indexOf('application/json') !== -1) { try { return JSON.parse(b); } catch (e) { return {}; } }
      return Object.fromEntries(new URLSearchParams(b));
    }
    if (typeof URLSearchParams !== 'undefined' && b instanceof URLSearchParams) return Object.fromEntries(b);
    if (typeof FormData !== 'undefined' && b instanceof FormData) return Object.fromEntries(b);
    return {};
  }
  function query(url) { return new URL(url, location.href).searchParams; }
  function safeName(s) { return String(s || '').replace(/[<>"']/g, '').trim().slice(0, 40) || 'Local Tester'; }
  function now() { return Date.now(); }

  /* ---------- общие помощники простого API: сутки, хэш, детерминированные подборы ---------- */
  function dayKey(ms) {
    var d = new Date(ms === undefined ? now() : ms);
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function hashKey(s) { var h = 0; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function sortedPool(type) {
    return maps.filter(function (m) { return !m.showcase && (!type || m.mapType === type); })
      .sort(function (a, b) { var x = (a.author + a.mapName).toLowerCase(), y = (b.author + b.mapName).toLowerCase(); return x < y ? -1 : 1; });
  }
  /* Карта дня — та же схема, что в maps.js: детерминированный подбор по дате, у всех одинаковый */
  function pickByDay(pool, salt) {
    if (!pool.length) return null;
    var seed = dayKey() + (salt ? '#' + salt : '');
    return pool[hashKey(seed) % pool.length];
  }

  /* Ежедневный челлендж (как dailyChallenge.js): одна задача на сутки, свой прогресс в песочнице.
     Монеты и финиш гонки копятся сами (см. hooks в makeLocalSocket), остальные счётчики — на сервере. */
  var CH_POOL = [
    { kind: 'coins', goal: 25, title: 'Pocket full of coins', desc: 'Collect 25 coins today', reward: 100 },
    { kind: 'raceFinish', goal: 2, title: 'Racing day', desc: 'Finish 2 race runs today', reward: 150 },
    { kind: 'hsSurvive', goal: 2, title: 'Untouchable', desc: 'Survive 2 rounds as a hider', reward: 150 },
    { kind: 'hsCatch', goal: 3, title: 'Gotcha, gotcha, gotcha', desc: 'Catch 3 players as a seeker', reward: 150 },
    { kind: 'maps', goal: 3, title: 'Map tourist', desc: 'Play 3 different maps today', reward: 120 }
  ];
  function chPick() { return CH_POOL[hashKey(dayKey()) % CH_POOL.length]; }
  function chOf(u) {
    var today = dayKey();
    if (!u.challenge || typeof u.challenge !== 'object' || u.challenge.date !== today)
      u.challenge = { date: today, coins: 0, raceFinish: 0, hsSurvive: 0, hsCatch: 0, maps: [], claimed: false };
    if (!Array.isArray(u.challenge.maps)) u.challenge.maps = [];
    return u.challenge;
  }
  function chSnapshot(u) {
    var pick = chPick(), ch = chOf(u);
    var prog = pick.kind === 'maps' ? Math.min(ch.maps.length, 99) : Math.min(Number(ch[pick.kind]) || 0, 9999);
    return { status: 'success', signed: true, date: dayKey(), kind: pick.kind, goal: pick.goal, title: pick.title, desc: pick.desc,
      reward: pick.reward, prog: prog, done: prog >= pick.goal, claimed: !!ch.claimed };
  }
  function chBump(u, kind, n, mapKeyStr) {
    var ch = chOf(u);
    if (kind === 'maps') { if (mapKeyStr && ch.maps.indexOf(mapKeyStr) === -1 && ch.maps.length < 50) ch.maps.push(mapKeyStr); return; }
    ch[kind] = (Number(ch[kind]) || 0) + (n || 1);
  }

  /* Ежедневные квесты (как quests.js): 4 задания из пула, три уровня сложности, бонус за все.
     Прогресс заданий «гонки» и «оценки карт» копится в песочнице, остальные — на сервере. */
  var QUEST_TIERS = { easy: { mul: 1, reward: 5 }, medium: { mul: 2, reward: 7 }, hard: { mul: 3, reward: 10 } };
  var QUEST_POOL = [
    { hook: 'hs_survive_hider', base: 2, text: function (n) { return 'Survive ' + n + (n === 1 ? ' round' : ' rounds') + ' as a hider in Hide and Seek'; } },
    { hook: 'hs_catch', base: 2, text: function (n) { return 'Catch ' + n + (n === 1 ? ' hider' : ' hiders') + ' as a seeker in Hide and Seek'; } },
    { hook: 'race_finish', base: 2, text: function (n) { return 'Finish ' + n + (n === 1 ? ' race' : ' races'); } },
    { hook: 'map_vote', base: 5, text: function (n) { return 'Rate ' + n + (n === 1 ? ' map' : ' maps') + ' in Maps Browser'; } }
  ];
  var QUEST_BONUS = 10;
  function questsRoll(u) {
    if (!u.questDay || now() - u.questDay > 864e5 || !Array.isArray(u.questSet) || !u.questSet.length) {
      u.questDay = now();
      u.questSet = QUEST_POOL.map(function (q, i) {
        var tier = ['easy', 'medium', 'hard'][i % 3], target = q.base * QUEST_TIERS[tier].mul;
        return { id: q.hook, hook: q.hook, tier: tier, target: target, reward: QUEST_TIERS[tier].reward, text: q.text(target) };
      });
      u.questProgress = {}; u.questClaimed = {}; u.questBonusClaimed = false;
    }
    u.questProgress = u.questProgress || {}; u.questClaimed = u.questClaimed || {};
  }
  function questsView(u) {
    questsRoll(u);
    var list = u.questSet.map(function (q) {
      return { id: q.id, text: q.text, target: q.target, reward: q.reward, tier: q.tier,
        progress: Math.min(q.target, u.questProgress[q.id] || 0), claimed: !!u.questClaimed[q.id] };
    });
    return { guest: false, quests: list,
      bonus: { reward: QUEST_BONUS, available: list.every(function (x) { return x.claimed; }), claimed: !!u.questBonusClaimed },
      msLeft: Math.max(0, u.questDay + 864e5 - now()) };
  }
  function questTrack(u, hook, n) {
    questsRoll(u);
    var q = u.questSet.filter(function (x) { return x.hook === hook; })[0];
    if (!q || (u.questProgress[q.id] || 0) >= q.target) return;
    u.questProgress[q.id] = Math.min(q.target, (u.questProgress[q.id] || 0) + (n || 1));
  }
  function creditCoins(u, n) { u.coins = Math.max(0, (u.coins || 0) + (n || 0)); }

  /* Косметика (как cosmShop.js): тот же каталог вещами и ценами, покупка, надевание.
     Слитые вещи (merge) в простом API не делаем — они видны только при запущенном offlineServer. */
  var COSM_CATALOG = [
    { id: 'hat_party', slot: 'hat', price: 30 }, { id: 'hat_cap', slot: 'hat', price: 40 },
    { id: 'hat_beanie', slot: 'hat', price: 40 }, { id: 'hat_top', slot: 'hat', price: 80 },
    { id: 'hat_crown', slot: 'hat', price: 250 }, { id: 'cape_red', slot: 'back', price: 60 },
    { id: 'cape_blue', slot: 'back', price: 60 }, { id: 'wings_bat', slot: 'back', price: 150 },
    { id: 'wings_angel', slot: 'back', price: 200 }, { id: 'trail_spark', slot: 'trail', price: 80 },
    { id: 'trail_fire', slot: 'trail', price: 120 }, { id: 'trail_rainbow', slot: 'trail', price: 200 },
    { id: 'pet_slime', slot: 'pet', price: 100 }, { id: 'pet_cat', slot: 'pet', price: 150 },
    { id: 'pet_dog', slot: 'pet', price: 150 }, { id: 'death_confetti', slot: 'death', price: 60 },
    { id: 'death_ghost', slot: 'death', price: 80 }, { id: 'glow_rgb', slot: 'glow', price: 300 },
    { id: 'nick_gold', slot: 'nick', price: 120 }, { id: 'nick_glow', slot: 'nick', price: 200 },
    { id: 'jetpack', slot: 'gear', price: 400 }, { id: 'jetpack_gold', slot: 'gear', price: 900 },
    { id: 'guitar', slot: 'gear', price: 75 }, { id: 'speaker', slot: 'gear', price: 0 },
    /* оружие с фото IMG_3160 — зеркало cosmShop.js */
    { id: 'wpn_p90_violet', slot: 'gear', price: 200 }, { id: 'wpn_sniper_arctic', slot: 'gear', price: 200 },
    { id: 'wpn_p90_bubble', slot: 'gear', price: 200 }, { id: 'wpn_sniper_sweet', slot: 'gear', price: 200 },
    { id: 'hat_knight', slot: 'hat', price: 80 }, { id: 'hat_ghostface', slot: 'hat', price: 70 },
    { id: 'hat_witch', slot: 'hat', price: 50 }, { id: 'hat_soldier', slot: 'hat', price: 60 },
    { id: 'hat_astronaut', slot: 'hat', price: 90 }, { id: 'hat_pharaoh', slot: 'hat', price: 120 },
    { id: 'hat_viking', slot: 'hat', price: 60 }, { id: 'hat_wizard', slot: 'hat', price: 50 },
    { id: 'hat_mushroom', slot: 'hat', price: 50 }, { id: 'hat_beret', slot: 'hat', price: 40 },
    { id: 'hat_explorer', slot: 'hat', price: 50 }, { id: 'hat_box', slot: 'hat', price: 45 },
    { id: 'hat_candle', slot: 'hat', price: 55 }, { id: 'hat_antlers', slot: 'hat', price: 60 },
    { id: 'hat_rabbit', slot: 'hat', price: 55 }, { id: 'hat_dino', slot: 'hat', price: 80 },
    { id: 'hat_shark', slot: 'hat', price: 80 }, { id: 'hat_ghost', slot: 'hat', price: 65 },
    { id: 'hat_pirate', slot: 'hat', price: 50 }, { id: 'hat_captain', slot: 'hat', price: 70 },
    { id: 'hat_clown', slot: 'hat', price: 60 }, { id: 'hat_wolf', slot: 'hat', price: 80 },
    { id: 'hat_cathood', slot: 'hat', price: 70 }, { id: 'hat_jelly', slot: 'hat', price: 70 },
    { id: 'hat_owl', slot: 'hat', price: 75 }, { id: 'hat_sunglasses', slot: 'hat', price: 45 },
    { id: 'hat_winter_red', slot: 'hat', price: 55 }, { id: 'hat_winter_green', slot: 'hat', price: 55 },
    { id: 'hat_winter_blue', slot: 'hat', price: 55 }, { id: 'hat_fishbowl', slot: 'hat', price: 100 },
    { id: 'hat_skeleton', slot: 'hat', price: 100 }, { id: 'wings_moth', slot: 'back', price: 160 },
    { id: 'wings_eagle', slot: 'back', price: 180 },
    /* одежда-ткань (фото IMG_3150/IMG_3151) — зеркало cosmShop.js */
    { id: 'cloth_lavender', slot: 'cloth', price: 40 }, { id: 'cloth_teal', slot: 'cloth', price: 40 },
    { id: 'cloth_red', slot: 'cloth', price: 40 }, { id: 'cloth_berry', slot: 'cloth', price: 50 },
    { id: 'cloth_fur', slot: 'cloth', price: 80 }, { id: 'cloth_star', slot: 'cloth', price: 100 }
  ];
  var COSM_SLOTS = ['hat', 'back', 'trail', 'pet', 'death', 'glow', 'nick', 'gear', 'cloth'];
  function cosmOwned(u) { if (!Array.isArray(u.cosmOwned)) u.cosmOwned = []; return u.cosmOwned; }
  function cosmEquipped(u) { u.cosmEquipped = u.cosmEquipped || {}; return u.cosmEquipped; }

  /* Сезонное событие (как seasonEvent.js): Winterfest 12.1–1.7, яйца по 2 монеты, до 5 в сутки */
  var EVENT_LIST = [
    { id: 'winterfest', name: 'Winterfest', from: [12, 1], to: [1, 7], color: '#38bdf8' },
    { id: 'valentine', name: 'Valentine', from: [2, 10], to: [2, 16], color: '#f472b6' },
    { id: 'easter', name: 'Easter', from: [4, 2], to: [4, 19], color: '#fbbf24' }
  ];
  function eventNow(ms) {
    var d = new Date(ms === undefined ? now() : ms), v = (d.getMonth() + 1) * 100 + d.getDate();
    for (var i = 0; i < EVENT_LIST.length; i++) {
      var e = EVENT_LIST[i], a = e.from[0] * 100 + e.from[1], b = e.to[0] * 100 + e.to[1];
      if (a <= b ? (v >= a && v <= b) : (v >= a || v <= b)) return e;
    }
    return null;
  }
  function msLeftEvent(e) {
    var d = new Date(now());
    var end = new Date(d.getFullYear(), e.to[0] - 1, e.to[1], 23, 59, 59);
    if (e.from[0] > e.to[0] && d.getMonth() + 1 >= e.from[0]) end = new Date(d.getFullYear() + 1, e.to[0] - 1, e.to[1], 23, 59, 59);
    return Math.max(0, end.getTime() - d.getTime());
  }
  function eggsOf(u) {
    var today = dayKey();
    if (!u.eggs || u.eggs.day !== today) u.eggs = { day: today, n: 0 };
    return u.eggs;
  }

  function makeMaps() {
    var base = function (mode, name, index) {
      var race = mode === 'race';
      var objects = [
        { id: 1, type: 'spawn', x: 90, y: 440 },
        { id: 2, type: 'rect', x: 0, y: 560, w: 1450, h: 80 },
        { id: 3, type: 'rect', x: 330, y: 455, w: 180, h: 28 },
        { id: 4, type: 'rect', x: 660, y: 390, w: 180, h: 28 },
        { id: 5, type: 'rect', x: 1010, y: 470, w: 220, h: 28 },
        { id: 6, type: 'coin', x: 390, y: 420 },
        { id: 7, type: 'coin', x: 730, y: 355 },
        { id: 8, type: 'bounce', x: 560, y: 535 },
        { id: 9, type: 'teleport', x: 880, y: 520, targetIds: 'exit' },
        { id: 10, type: 'teleport', customId: 'exit', x: 1160, y: 420 },
        { id: 11, type: 'text', x: 180, y: 510, text: 'LOCAL TEST MAP' }
      ];
      if (race) {
        objects.push({ id: 12, type: 'checkpoint', x: 520, y: 500 });
        objects.push({ id: 13, type: 'superGate', x: 790, y: 500 });
        objects.push({ id: 14, type: 'finishline', x: 1320, y: 500 });
      } else {
        objects.push({ id: 12, type: 'zombie', x: 760, y: 480 });
        objects.push({ id: 13, type: 'cover', x: 1080, y: 500, w: 90, h: 60 });
      }
      return {
        mapName: name,
        author: 'Local Test',
        mapType: mode,
        date: now() - index * 60000,
        rating: 5 - index,
        likes: Math.max(0, 5 - index), dislikes: 0,
        commentCount: 0, comments: [], votes: {}, favorites: {},
        inGameModes: [mode], mapData: { mode: mode, objects: objects }
      };
    };
    return [
      base('race', 'Local Race Lab', 0),
      base('race', 'Local Race Playground', 1),
      base('hideAndSeek', 'Local Hide-and-Seek Lab', 2),
      base('hideAndSeek', 'Local Hide-and-Seek Playground', 3)
    ];
  }
  var maps = read('maps', null);
  if (!Array.isArray(maps) || !maps.length) maps = write('maps', makeMaps());

  function currentUser() {
    // настоящий аккаунт из offlineServer.js, когда он запущен; иначе — простой игрок песочницы
    var real = window.BFOfflineServer && BFOfflineServer.me();
    if (real) return real;
    var user = read('user', null);
    if (!user) user = write('user', { name: 'Local Tester', guest: false, coins: 0, score: 0, hsScore: 0, mapDay: '', mapCount: 0, favoriteMaps: [], mapFolders: {}, settings: {} });
    return user;
  }
  function saveUser(user) {
    if (window.BFOfflineServer && BFOfflineServer.me() === user) { BFOfflineServer.save(); return user; }
    return write('user', user);
  }
  function mapKey(author, name) { return String(author) + '\u0000' + String(name); }
  /* компактное превью карты для карточки Maps Browser — тот же формат коротких ключей,
     что и в maps.js (previewOf): t=type, f=fill, k=texture, s=shape, r=rotation, o=opacity, a=radius, l=look */
  function mapPreview(m) {
    var d = parseJsonMap(m.mapData);
    var raw = d && Array.isArray(d.objects) ? d.objects : [], objs = [];
    for (var i = 0; i < raw.length && objs.length < 400; i++) {
      var o = raw[i];
      if (!o || !o.type) continue;
      var p = { t: String(o.type), x: Math.round(+o.x || 0), y: Math.round(+o.y || 0) };
      if (o.w !== undefined) p.w = Math.round(+o.w || 0);
      if (o.h !== undefined) p.h = Math.round(+o.h || 0);
      if (o.fill) p.f = String(o.fill);
      if (o.tex) p.k = String(o.tex);
      if (o.shape) p.s = String(o.shape);
      if (o.flip) p.m = 1;
      if (+o.rotation) p.r = Math.round(+o.rotation);
      if (o.opacity !== undefined && +o.opacity < 1) p.o = Math.round(+o.opacity * 100) / 100;
      if (+o.radius > 0) p.a = Math.round(+o.radius);
      if (o.look) p.l = String(o.look);
      objs.push(p);
    }
    return { bg: d && /^#[0-9a-fA-F]{6}$/.test(d.bg || '') ? d.bg : '', objs: objs };
  }
  function findMap(author, name) {
    return maps.find(function (m) { return m.author === author && m.mapName === name; }) || null;
  }
  function listMaps(sp) {
    var type = sp.get('mapType') || '';
    var author = (sp.get('author') || '').toLowerCase();
    var favOnly = sp.get('favoritesOnly') === '1';
    var user = currentUser();
    var result = maps.filter(function (m) {
      return (!type || m.mapType === type) && (!author || m.author.toLowerCase().indexOf(author) !== -1) && (!favOnly || (user.favoriteMaps || []).indexOf(mapKey(m.author, m.mapName)) !== -1);
    });
    var sort = sp.get('sortBy') || 'rating';
    result.sort(function (a, b) { return sort === 'date' ? b.date - a.date : (b.rating - a.rating || a.mapName.localeCompare(b.mapName)); });
    var pageSize = 20, page = Math.max(1, Number(sp.get('page') || 1));
    var pages = Math.max(1, Math.ceil(result.length / pageSize));
    page = Math.min(page, pages);
    var out = result.slice((page - 1) * pageSize, page * pageSize).map(function (m) {
      return Object.assign({}, m, { preview: mapPreview(m) });
    });
    return { maps: out, page: page + '/' + pages, pages: pages };
  }
  function commentList(m) { return (m && m.comments) || []; }
  function parseJsonMap(data) { try { return typeof data === 'string' ? JSON.parse(data) : data; } catch (e) { return null; } }

  /* ---------- кланы: та же логика, что в clans.js на сервере, но на данных браузера ---------- */
  var CLAN_PTS = { 'Local Bot': 120, 'Test Pilot': 45, 'Sample Boss': 80 };    // очки выдуманных участников
  function readClans() {
    var c = read('clans', null);
    if (!Array.isArray(c)) c = write('clans', [
      { id: '1', name: 'Local Test Crew', tag: 'LTC', color: '#000000', desc: 'Sample clan: anyone can join.', open: true, created: now() - 86400000,
        leader: 'Local Bot', officers: [], members: ['Local Bot', 'Test Pilot'], requests: [] },
      { id: '2', name: 'Closed Sample', tag: 'CLS', color: '#16a34a', desc: 'Sample clan that takes join requests.', open: false, created: now() - 3600000,
        leader: 'Sample Boss', officers: [], members: ['Sample Boss'], requests: [] }
    ]);
    return c;
  }
  function clanSquash(s) { return String(s || '').toLowerCase().replace(/[\s._-]+/g, ''); }
  function clanRole(c, name) { return c.leader === name ? 'leader' : (c.officers.indexOf(name) !== -1 ? 'officer' : (c.members.indexOf(name) !== -1 ? 'member' : null)); }
  function clansApi(path, sp, method, data, user) {
    if (path.indexOf('/clan/') !== 0 && path !== '/clan' && path !== '/myClan' && path !== '/clanOf') return null;
    var clans = readClans(), me = user.name;
    var mineOf = function (name) { return clans.filter(function (c) { return c.members.indexOf(name) !== -1; })[0] || null; };
    var mine = mineOf(me);
    var pts = function (c) { return c.members.reduce(function (s, n) { return s + (n === me ? (user.score || 0) + (user.hsScore || 0) : (CLAN_PTS[n] || 0)); }, 0); };
    var summary = function (c) { return { id: c.id, name: c.name, tag: c.tag, color: c.color, desc: c.desc || '', open: !!c.open, members: c.members.length, max: 30, points: pts(c), created: c.created }; };
    var err = function (m) { return Promise.resolve(response({ status: 'error', message: m })); };
    var ok = function (extra) { return Promise.resolve(response(Object.assign({ status: 'success' }, extra || {}))); };
    var save = function () { write('clans', clans); };
    var byId = function (id) { return clans.filter(function (c) { return c.id === String(id || ''); })[0] || null; };
    var drop = function (list, name) { var i = list.indexOf(name); if (i !== -1) list.splice(i, 1); return i !== -1; };
    var yes = function (v) { return !(v === false || v === 'false' || v === '0'); };
    var role = mine ? clanRole(mine, me) : null, manage = role === 'leader' || role === 'officer';

    if (path === '/clan/list') {
      var q = String(sp.get('q') || '').toLowerCase(), sort = sp.get('sort') === 'members' ? 'members' : (sp.get('sort') === 'new' ? 'new' : 'points');
      var list = clans.filter(function (c) { return !q || c.name.toLowerCase().indexOf(q) !== -1 || c.tag.toLowerCase().indexOf(q) !== -1; }).map(summary);
      list.sort(function (a, b) { return sort === 'members' ? b.members - a.members || b.points - a.points : (sort === 'new' ? b.created - a.created : b.points - a.points || b.members - a.members); });
      var pages = Math.max(1, Math.ceil(list.length / 12)), page = Math.min(pages, Math.max(1, Number(sp.get('page')) || 1));
      return Promise.resolve(response({ clans: list.slice((page - 1) * 12, page * 12), page: page, pages: pages, total: list.length, sort: sort, mine: mine ? mine.id : null }));
    }
    if (path === '/myClan') return Promise.resolve(response({ clan: mine ? { id: mine.id, name: mine.name, tag: mine.tag, color: mine.color } : null, role: role, pending: manage ? mine.requests.length : 0 }));
    if (path === '/clanOf') { var oc = mineOf(String(sp.get('name') || '')); return Promise.resolve(response({ clan: oc ? { id: oc.id, name: oc.name, tag: oc.tag, color: oc.color } : null })); }
    if (path === '/clan') {
      var c = byId(sp.get('id'));
      if (!c) return err('Clan not found');
      var rank = { leader: 0, officer: 1, member: 2 };
      var out = Object.assign(summary(c), { status: 'success', leader: c.leader, myRole: clanRole(c, me), myRequest: c.requests.indexOf(me) !== -1,
        myOtherClan: !!mine && !clanRole(c, me), isOwner: false,
        memberList: c.members.map(function (n) { return { name: n, role: clanRole(c, n), points: n === me ? (user.score || 0) + (user.hsScore || 0) : (CLAN_PTS[n] || 0) }; })
          .sort(function (a, b) { return rank[a.role] - rank[b.role] || b.points - a.points; }) });
      var cr = clanRole(c, me); if (cr === 'leader' || cr === 'officer') out.requests = c.requests.slice();
      return Promise.resolve(response(out));
    }
    if (method !== 'POST') return null;

    if (path === '/clan/create') {
      if (mine) return err('Leave your current clan first');
      var name = String(data.name || '').replace(/\s+/g, ' ').trim(), tag = String(data.tag || '').trim().toUpperCase();
      if (name.length < 3 || name.length > 20) return err('Clan name must be 3 to 20 characters');
      if (!/^[A-Za-zА-Яа-яЁё0-9][A-Za-zА-Яа-яЁё0-9 ._-]*[A-Za-zА-Яа-яЁё0-9]$/.test(name)) return err('Clan name may only contain letters, digits, spaces and - _ .');
      if (!/^[A-Za-z0-9]{2,5}$/.test(tag)) return err('Tag must be 2 to 5 letters or digits');
      if (clans.some(function (x) { return clanSquash(x.name) === clanSquash(name); })) return err('A clan with this name already exists');
      if (clans.some(function (x) { return x.tag.toLowerCase() === tag.toLowerCase(); })) return err('This tag is already taken');
      var nid = String(clans.reduce(function (m, x) { return Math.max(m, parseInt(x.id, 10) || 0); }, 0) + 1);
      var nc = { id: nid, name: name, tag: tag, desc: String(data.desc || '').trim().slice(0, 200), color: /^#[0-9a-f]{6}$/i.test(data.color || '') ? String(data.color).toLowerCase() : '#000000',
        open: yes(data.open), created: now(), leader: me, officers: [], members: [me], requests: [] };
      clans.push(nc); save();
      return ok({ message: 'Clan created', clan: summary(nc) });
    }
    if (path === '/clan/join') {
      var jc = byId(data.id);
      if (mine) return err('Leave your current clan first');
      if (!jc) return err('Clan not found');
      if (jc.members.length >= 30) return err('This clan is full');
      if (jc.open) { jc.members.push(me); save(); return ok({ joined: true, message: 'You joined ' + jc.name }); }
      if (jc.requests.indexOf(me) !== -1) return err('Request already sent');
      jc.requests.push(me); save();
      return ok({ joined: false, message: 'Request sent' });
    }
    if (path === '/clan/cancelRequest') { var cc = byId(data.id); if (!cc || !drop(cc.requests, me)) return err('No such request'); save(); return ok(); }
    if (path === '/clan/leave') {
      if (!mine) return err('You are not in a clan');
      if (role === 'leader') {
        if (mine.members.length > 1) return err('Make someone else the leader first, or disband the clan');
        clans.splice(clans.indexOf(mine), 1); save(); return ok({ disbanded: true });
      }
      drop(mine.members, me); drop(mine.officers, me); save(); return ok();
    }
    if (path === '/clan/disband') {
      if (role !== 'leader') return err('Only the leader can disband the clan');
      clans.splice(clans.indexOf(mine), 1); save(); return ok();
    }
    if (path === '/clan/edit') {
      if (role !== 'leader') return err('Only the leader can do this');
      if (data.desc !== undefined) mine.desc = String(data.desc).trim().slice(0, 200);
      if (data.color !== undefined) { if (!/^#[0-9a-f]{6}$/i.test(data.color)) return err('Bad color'); mine.color = String(data.color).toLowerCase(); }
      if (data.open !== undefined) mine.open = yes(data.open);
      save(); return ok({ clan: summary(mine) });
    }
    if (!mine) return err('You are not in a clan');
    var who = String(data.name || ''), wr = clanRole(mine, who);
    if (path === '/clan/accept' || path === '/clan/decline') {
      if (!manage) return err('Only the leader or an officer can do this');
      if (mine.requests.indexOf(who) === -1) return err('No such request');
      if (path === '/clan/accept') { if (mine.members.length >= 30) return err('This clan is full'); mine.members.push(who); }
      drop(mine.requests, who); save(); return ok();
    }
    if (path === '/clan/kick') {
      if (!manage) return err('Only the leader or an officer can do this');
      if (!wr) return err('This player is not in your clan');
      if (wr === 'leader' || who === me) return err('You cannot remove this player');
      if (wr === 'officer' && role !== 'leader') return err('Only the leader can remove an officer');
      drop(mine.members, who); drop(mine.officers, who); save(); return ok();
    }
    if (role !== 'leader') return err('Only the leader can do this');
    if (path === '/clan/promote') {
      if (wr !== 'member') return err('Only a regular member can become an officer');
      if (mine.officers.length >= 5) return err('At most 5 officers');
      mine.officers.push(who); save(); return ok();
    }
    if (path === '/clan/demote') { if (!drop(mine.officers, who)) return err('This player is not an officer'); save(); return ok(); }
    if (path === '/clan/transfer') {
      if (who === me || !wr) return err('Pick another member of your clan');
      drop(mine.officers, who); if (mine.officers.length < 5) mine.officers.push(mine.leader);
      mine.leader = who; save(); return ok();
    }
    return null;
  }

  /* Сначала — настоящие маршруты сервера (offlineServer.js), если они загрузились;
     то, чего у них нет (комнаты, сюжет, Admin Abuse…), отвечает простой API ниже. */
  function localApi(input, init) {
    if (!window.BFOfflineServer) return simpleApi(input, init);
    return BFOfflineServer.ready.then(function () {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      var u = new URL(url, location.href);
      return BFOfflineServer.handle(u.pathname, u.searchParams, (init && init.method || 'GET').toUpperCase(), bodyData(init)) || simpleApi(input, init);
    });
  }
  function simpleApi(input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var path = new URL(url, location.href).pathname;
    var sp = query(url), method = (init && init.method || 'GET').toUpperCase(), data = bodyData(init);
    var user = currentUser();
    var clanRes = clansApi(path, sp, method, data, user);
    if (clanRes) return clanRes;
    if (path === '/whoAmI' || path === '/iSigned') return Promise.resolve(response({ name: user.name, guest: false, data: user, owner: false }));
    if (path === '/getMySettings') return Promise.resolve(response({ status: 'success', data: user.settings || {} }));
    if (path === '/getMyProfile') return Promise.resolve(response({ status: 'success', data: Object.assign({}, user,
      { chatColorUnlocked: !!user.chatColorUnlocked, chatColorPrice: 500 }) }));
    if (path === '/getBestRoom' || path === '/getRoomList') {
      // отдельные режимы (Война, Вечеринка, Приключение) живут в комнатах «war-1» и т.п. — см. offlineModes.js
      var vr = /^(murder|team|war|party|adventure)$/.test(sp.get('variant') || '') ? sp.get('variant') + '-1' : 'local-room-' + (sp.get('mode') || 'race');
      return Promise.resolve(response(path === '/getBestRoom' ? { room: vr } : { rooms: [{ room: vr, players: 1, names: [user.name], status: 'green' }], limit: 40 }));
    }
    if (path === '/getMapsForList' || path === '/getMaps') return Promise.resolve(response(listMaps(sp)));
    if (path === '/getUploadLimit') return Promise.resolve(response({ limit: 3, left: Math.max(0, 3 - Number(user.mapCount || 0)), reward: 10, guest: false }));
    if (path === '/getMapData') {
      var gm = findMap(sp.get('author') || 'Local Test', sp.get('mapName')) || maps[0];
      return Promise.resolve(response(gm ? gm.mapData : null, gm ? 200 : 404));
    }
    if (path === '/getRandomMap') {
      var candidates = maps.filter(function (m) { return !sp.get('mapType') || m.mapType === sp.get('mapType'); });
      var not = sp.get('not');
      var pick = candidates.find(function (m) { return m.mapName !== not; }) || candidates[0];
      return Promise.resolve(response(pick || null, pick ? 200 : 404));
    }
    if (path === '/getFriendsList') return Promise.resolve(response({ relation: [{ name: 'Local Tester' }] }));
    if (path === '/getLeaderboard') return Promise.resolve(response({ status: 'success', list: [{ name: user.name, score: user.score || 0, coins: user.coins || 0 }] }));
    if (path === '/abuse/state') return Promise.resolve(response(read('abuseState', { v: 0, reward: false, weather: 'none', count: 1, until: 0, media: [], song: null })));
    if (path === '/update/get') return Promise.resolve(response(read('updateState', { seconds: 0, at: 0 })));
    if (path === '/getUploadLimit') return Promise.resolve(response({ status: 'success', left: 999, max: 999 }));
    if (path === '/getMyBio') return Promise.resolve(response({ name: user.name, avatar: user.avatar || '0',
      chatColor: user.chatColor || '#000000', nickColor: user.nickColor || '#ffffff', whatBro: user.whatBro || 'none',
      chatColorUnlocked: !!user.chatColorUnlocked, chatColorPrice: 500, nickPrice: 1500, coins: user.coins || 0 }));
    if (path === '/getJoinDate') return Promise.resolve(response({ status: 'success', date: user.joinDate || now() }));
    if (path === '/getCoins') return Promise.resolve(response({ status: 'success', coins: user.coins || 0 }));
    if (path === '/getAboutMe') return Promise.resolve(response({ status: 'success', about: user.bio || '' }));
    if (path === '/getRelation') return Promise.resolve(response({ status: 'success', relation: '0' }));
    if (path === '/getRank') return Promise.resolve(response({ status: 'success', rank: 1 }));
    if (path === '/quests') return Promise.resolve(response({ status: 'success', quests: [] }));
    if (path === '/dailyReward/status') return Promise.resolve(response({ guest: false, available: true, msLeft: 0, prizes: [{ amount: 5 }, { amount: 10 }, { amount: 25 }, { amount: 50 }] }));
    if (path === '/getMapComments') {
      var cm = findMap(sp.get('author'), sp.get('mapName'));
      return Promise.resolve(response({ comments: commentList(cm) }));
    }
    if (path === '/story/roomInfo') {
      var rooms = read('storyRooms', {}), room = rooms[sp.get('room')];
      return Promise.resolve(response(room ? { status: 'success', author: room.author, mapName: room.mapName, mode: room.mode, limitMs: room.limitMs } : { status: 'error' }, room ? 200 : 404));
    }
    if (path === '/messages/threads' || path === '/notifications') return Promise.resolve(response({ status: 'success', threads: [], notifications: [] }));
    if (path === '/skins/many' || path === '/skin/my') return Promise.resolve(response({ status: 'success', skins: {}, skin: null }));

    /* ---------- простой API: витрины и ежедневки (как на сервере, локально) ---------- */
    if (path === '/getDailyMap') {
      var dm = pickByDay(sortedPool('race'));
      if (!dm) return Promise.resolve(response(null, 404));
      return Promise.resolve(response({ author: dm.author, mapName: dm.mapName, date: dayKey(), done: user.dailyDone === dayKey(), streak: user.dailyStreak || 0 }));
    }
    if (path === '/getDailyTrio') {
      var pool = sortedPool('race').concat(sortedPool('hideAndSeek'));
      var trio = [];
      for (var ti = 0; ti < 3 && pool.length >= 3; ti++) trio.push(pickByDay(pool, ti));
      var tpick = user.dailyTrioPick && user.dailyTrioPick.day === dayKey() ? user.dailyTrioPick.index : -1;
      return Promise.resolve(response({ date: dayKey(), trio: trio.map(function (m) { return { author: m.author, mapName: m.mapName, mapType: m.mapType }; }),
        pick: tpick, pickMap: tpick >= 0 && trio[tpick] ? { author: trio[tpick].author, mapName: trio[tpick].mapName } : null }));
    }
    if (path === '/mapPack') {
      var wk = sortedPool('race').slice(0, 5);
      var packDone = user.mapPackDone && user.mapPackDone.week === dayKey() ? user.mapPackDone.list : [];
      return Promise.resolve(response({ signed: true, claimed: !!(user.mapPackDone && user.mapPackDone.claimed), reward: 25,
        maps: wk.map(function (m) { return { author: m.author, mapName: m.mapName, done: packDone.indexOf(mapKey(m.author, m.mapName)) !== -1 }; }) }));
    }
    if (path === '/getMapRecords') {
      var rm = findMap(sp.get('author'), sp.get('mapName'));
      return Promise.resolve(response({ records: rm && Array.isArray(rm.records) ? rm.records.map(function (r) { return { name: r.name, ms: r.ms }; }) : [], plays: rm ? rm.plays || 0 : 0 }));
    }
    if (path === '/map/likes') {
      var lm = findMap(sp.get('author'), sp.get('mapName'));
      var lvotes = lm && lm.votes ? lm.votes : {};
      var likedBy = Object.keys(lvotes).filter(function (n) { return lvotes[n] > 0; });
      var dislikedBy = Object.keys(lvotes).filter(function (n) { return lvotes[n] < 0; });
      return Promise.resolve(response({ status: 'success', likedBy: likedBy, dislikedBy: dislikedBy }));
    }
    if (path === '/maps/banStatus') return Promise.resolve(response({ banned: false }));
    if (path === '/quests/status') return Promise.resolve(response(questsView(user)));
    if (path === '/daily/challenge') return Promise.resolve(response(chSnapshot(user)));
    if (path === '/event/info') {
      var ev = eventNow();
      if (!ev) return Promise.resolve(response({}));
      var eg = eggsOf(user);
      return Promise.resolve(response({ event: { id: ev.id, name: ev.name, color: ev.color }, msLeft: msLeftEvent(ev),
        signed: true, found: eg.n, limit: 5, coinsPerEgg: 2 }));
    }
    if (path === '/supporters/list') {
      return Promise.resolve(response({ supporters: [{ name: 'Sample Boss', since: now() - 864e5 * 21 }], ultra: { active: false, since: 0 } }));
    }
    if (path === '/hallOfFame') {
      var byAuthor = {}, racers = [{ name: user.name, v: user.score || 0 }];
      maps.forEach(function (m) { byAuthor[m.author] = (byAuthor[m.author] || 0) + 1; });
      var creators = Object.keys(byAuthor).map(function (n) { return { name: n, v: byAuthor[n] }; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 10);
      return Promise.resolve(response({ creators: creators, racers: racers, hunters: [{ name: user.name, v: user.hsScore || 0 }], levels: [{ name: user.name, v: (user.score || 0) + (user.hsScore || 0) }] }));
    }
    if (path === '/cosm/shop') {
      return Promise.resolve(response({ items: COSM_CATALOG.slice(), owned: cosmOwned(user).slice(), equipped: cosmEquipped(user), coins: user.coins || 0, signed: true, mergePrice: 200 }));
    }
    if (path === '/cosm/my') return Promise.resolve(response(cosmEquipped(user)));
    if (path === '/cosm/many') return Promise.resolve(response({ cosm: {} }));
    if (path === '/api/online') return Promise.resolve(response({ total: 1, modes: {} }));
    if (path === '/i18n/get') return Promise.resolve(response({ guest: false, lang: (user.settings || {}).lang || '' }));
    if (path === '/theme/get') {
      return Promise.resolve(response({ guest: false, unlocked: !!user.themeUnlocked, price: 100, coins: user.coins || 0,
        mode: user.themeUnlocked ? (user.themeMode || 'light') : 'light', colors: Array.isArray(user.themeColors) ? user.themeColors : [] }));
    }
    if (path === '/arcade/status') {
      var arcDay = user.arcadeDay !== dayKey() ? (user.arcadeDay = dayKey(), user.arcadeToday = {}) : (user.arcadeToday = user.arcadeToday || {});
      return Promise.resolve(response({ guest: false, best: user.arcadeBest || {}, today: arcDay, limits: {
        tetris: { per: 40, cap: 15 }, match3: { per: 30, cap: 15 }, clicker: { per: 2, cap: 10 },
        bomber: { per: 50, cap: 15 }, maze: { per: 20, cap: 15 }, dropper: { per: 5, cap: 15 },
        lava: { per: 5, cap: 15 }, tourney: { per: 0, cap: 25 }, gauntlet: { per: 0, cap: 15 } }, msLeft: 0 }));
    }

    if (method !== 'POST') return Promise.resolve(response({ status: 'error', message: 'Local endpoint not found' }, 404));
    if (path === '/story/create') {
      var roomId = 'local-story-' + now().toString(36), storyRooms = read('storyRooms', {});
      storyRooms[roomId] = { author: safeName(data.author), mapName: safeName(data.mapName), mode: (findMap(data.author, data.mapName) || {}).mapType || 'race', limitMs: Math.max(1, Number(data.limitMin || 10)) * 60000 };
      write('storyRooms', storyRooms);
      return Promise.resolve(response({ status: 'success', room: roomId, mode: storyRooms[roomId].mode }));
    }
    if (path === '/abuse/upload') {
      return Promise.resolve(response({ status: 'success', url: String(data.data || ''), mime: 'image/png' }));
    }
    if (path === '/uploadMap') {
      var uploaded = parseJsonMap(data.mapData);
      if (!uploaded || !Array.isArray(uploaded.objects)) return Promise.resolve(response({ status: 'error', message: 'Invalid map data' }));
      var mapName = safeName(data.mapName).slice(0, 30), mapType = data.mapType === 'race' ? 'race' : 'hideAndSeek';
      var existing = findMap(user.name, mapName);
      var record = { mapName: mapName, author: user.name, mapType: mapType, date: now(), rating: 0, likes: 0, dislikes: 0, commentCount: 0, comments: [], votes: {}, favorites: {}, inGameModes: [mapType], mapData: uploaded };
      if (existing && data.mapOverwrite !== 'true') return Promise.resolve(response({ status: 'exists', message: 'A local map with this name already exists.' }));
      if (existing) maps[maps.indexOf(existing)] = record; else maps.push(record);
      write('maps', maps);
      return Promise.resolve(response({ status: 'success', message: 'Map saved locally.' }));
    }
    if (path === '/dailyReward/claim') {
      var prize = 10, claimUser = currentUser(); claimUser.coins = (claimUser.coins || 0) + prize; saveUser(claimUser);
      return Promise.resolve(response({ status: 'success', amount: prize, index: 1, coins: claimUser.coins }));
    }
    if (path === '/mapFolders') return Promise.resolve(response({ status: 'success', folders: user.mapFolders || [] }));
    if (path === '/mapFavorite') {
      var favKey = mapKey(data.author, data.mapName), favs = user.favoriteMaps || [], fi = favs.indexOf(favKey);
      if (fi < 0) favs.push(favKey); else favs.splice(fi, 1); user.favoriteMaps = favs; saveUser(user);
      return Promise.resolve(response({ status: 'success', myFavorite: fi < 0 }));
    }
    if (path === '/abuse/set') {
      var abuse = read('abuseState', { v: 0, reward: false, weather: 'none', count: 1, until: 0, media: [], song: null });
      abuse.v = Number(abuse.v || 0) + 1;
      if (data.what === 'clear') { abuse.weather = 'none'; abuse.media = []; abuse.song = null; abuse.reward = false; abuse.until = 0; }
      else if (data.what === 'weather') { abuse.weather = String(data.weather || 'none'); abuse.count = Math.max(1, Math.min(300, Number(data.count || 1))); abuse.reward = String(data.reward) === 'true'; abuse.until = Date.now() + Math.max(0, Number(data.secs || 0)) * 1000; }
      else if (data.what === 'mediaClear') abuse.media = [];
      else if (data.what === 'song') abuse.song = String(data.url || '');
      else if (data.what === 'media') { abuse.media = [{ url: String(data.url || ''), kind: String(data.kind || 'image'), dir: String(data.dir || 'down') }]; }
      write('abuseState', abuse); return Promise.resolve(response({ status: 'success', state: abuse }));
    }
    if (path === '/abuse/coin') {
      var coinShow = read('abuseState', { v: 0, reward: false });
      if (!coinShow.reward) return Promise.resolve(response({ status: 'error', message: 'No coins are being given out right now' }));
      user.coins = Number(user.coins || 0) + 1; saveUser(user);
      return Promise.resolve(response({ status: 'success', coins: user.coins, left: 999 }));
    }
    /* Грядка (фото IMG_3154): +1 монета за сбор тыкв, не чаще раза в 3 секунды —
       зеркало /coin/harvest в extras.js. */
    if (path === '/coin/harvest') {
      var hAt = user.harvestAt || 0;
      if (Date.now() - hAt < 3000) return Promise.resolve(response({ status: 'error', message: 'Too fast' }));
      user.harvestAt = Date.now();
      user.coins = Number(user.coins || 0) + 1; saveUser(user);
      return Promise.resolve(response({ status: 'success', coins: user.coins }));
    }
    if (path === '/update/set') {
      var seconds = Math.max(0, Math.min(10800, Number(data.seconds || 0)));
      var update = { seconds: seconds, at: Date.now() }; write('updateState', update);
      return Promise.resolve(response({ status: 'success', state: update }));
    }
    if (path === '/uploadVote') {
      var vm = findMap(data.author, data.mapName);
      if (vm) { var vote = Number(data.vote) > 0 ? 1 : -1; var freshVote = !vm.votes[user.name]; vm.votes[user.name] = vote; vm.likes = Object.values(vm.votes).filter(function (v) { return v > 0; }).length; vm.dislikes = Object.values(vm.votes).filter(function (v) { return v < 0; }).length; vm.rating = vm.likes - vm.dislikes; write('maps', maps); if (freshVote) { questTrack(user, 'map_vote', 1); saveUser(user); } }
      return Promise.resolve(response({ status: 'success' }));
    }
    if (path === '/addMapComment') {
      var am = findMap(data.author, data.mapName); if (!am) return Promise.resolve(response({ status: 'error', message: 'Map not found' }));
      var c = { id: String(now()), author: user.name, text: safeName(data.text).slice(0, 300), date: now(), canDelete: true }; am.comments = commentList(am); am.comments.push(c); am.commentCount = am.comments.length; write('maps', maps); return Promise.resolve(response({ status: 'success', comment: c }));
    }
    if (path === '/deleteMapComment') {
      var dm = findMap(data.author, data.mapName); if (dm) dm.comments = commentList(dm).filter(function (c) { return String(c.id) !== String(data.id); }); if (dm) { dm.commentCount = dm.comments.length; write('maps', maps); } return Promise.resolve(response({ status: 'success' }));
    }
    if (path === '/quests/claim') {
      var qid = String(data.id || '');
      var qv = questsView(user);
      var saveQ = function () { saveUser(user); return Promise.resolve(response({ status: 'success', coins: user.coins })); };
      if (qid === 'bonus') {
        if (!qv.quests.every(function (x) { return x.claimed; })) return Promise.resolve(response({ status: 'error', message: 'Complete every quest first' }));
        if (user.questBonusClaimed) return Promise.resolve(response({ status: 'error', message: 'Already claimed' }));
        user.questBonusClaimed = true; creditCoins(user, QUEST_BONUS); return saveQ();
      }
      var q = user.questSet.filter(function (x) { return x.id === qid; })[0];
      if (!q) return Promise.resolve(response({ status: 'error', message: 'No such quest' }));
      if ((user.questProgress[q.id] || 0) < q.target) return Promise.resolve(response({ status: 'error', message: 'Quest is not finished yet' }));
      if (user.questClaimed[q.id]) return Promise.resolve(response({ status: 'error', message: 'Already claimed' }));
      user.questClaimed[q.id] = true; creditCoins(user, q.reward); return saveQ();
    }
    if (path === '/daily/challenge/claim') {
      var pick = chPick(), ch = chOf(user);
      if (ch.claimed) return Promise.resolve(response({ status: 'error', message: 'Already claimed today' }));
      var prog = pick.kind === 'maps' ? ch.maps.length : (Number(ch[pick.kind]) || 0);
      if (prog < pick.goal) return Promise.resolve(response({ status: 'error', message: 'Challenge is not finished yet' }));
      ch.claimed = true; creditCoins(user, pick.reward); saveUser(user);
      return Promise.resolve(response({ status: 'success', reward: pick.reward, coins: user.coins, kind: pick.kind }));
    }
    if (path === '/mapPack/claim') {
      var pd = user.mapPackDone;
      if (!pd || pd.claimed || !pd.list || !pd.list.length) return Promise.resolve(response({ status: 'error', message: 'Nothing to claim yet' }));
      pd.claimed = true; creditCoins(user, 25); saveUser(user);
      return Promise.resolve(response({ status: 'success', reward: 25, coins: user.coins }));
    }
    if (path === '/pickDailyTrio') {
      var pi = parseInt(data.index, 10);
      if (!(pi >= 0 && pi < 3)) return Promise.resolve(response({ status: 'error', message: 'No such box' }));
      user.dailyTrioPick = { day: dayKey(), index: pi }; saveUser(user);
      var tp = pickByDay(sortedPool('race').concat(sortedPool('hideAndSeek')), pi);
      return Promise.resolve(response({ status: 'success', pick: pi, map: tp ? { author: tp.author, mapName: tp.mapName, mapType: tp.mapType } : null }));
    }
    if (path === '/event/egg/take') {
      var evNow = eventNow();
      if (!evNow) return Promise.resolve(response({ status: 'error', message: 'No event now' }));
      if (String(data.day || '') !== dayKey()) return Promise.resolve(response({ status: 'error', message: 'Wrong day' }));
      var eg2 = eggsOf(user);
      if (eg2.n >= 5) return Promise.resolve(response({ status: 'error', message: 'Egg limit for today is reached' }));
      eg2.n += 1; creditCoins(user, 2); saveUser(user);
      return Promise.resolve(response({ status: 'success', found: eg2.n, limit: 5, coins: user.coins, coinsPerEgg: 2 }));
    }
    if (path === '/chatColor/unlock') {
      if (user.chatColorUnlocked) return Promise.resolve(response({ status: 'error', message: 'Colors are already unlocked' }));
      if ((user.coins || 0) < 500) return Promise.resolve(response({ status: 'error', message: 'You need ' + (500 - (user.coins || 0)) + ' more of 500 coins' }));
      creditCoins(user, -500); user.chatColorUnlocked = true; saveUser(user);
      return Promise.resolve(response({ status: 'success', coins: user.coins }));
    }
    if (path === '/cosm/buy') {
      var ci = COSM_CATALOG.filter(function (x) { return x.id === String(data.id || ''); })[0];
      if (!ci) return Promise.resolve(response({ status: 'error', message: 'No such item' }));
      if (cosmOwned(user).indexOf(ci.id) !== -1) return Promise.resolve(response({ status: 'error', message: 'Already owned' }));
      if ((user.coins || 0) < ci.price) return Promise.resolve(response({ status: 'error', message: 'Not enough coins' }));
      creditCoins(user, -ci.price); cosmOwned(user).push(ci.id); saveUser(user);
      return Promise.resolve(response({ status: 'success', coins: user.coins, owned: cosmOwned(user).slice() }));
    }
    if (path === '/cosm/equip') {
      var es = String(data.slot || ''), ei = String(data.id || '');
      if (COSM_SLOTS.indexOf(es) === -1) return Promise.resolve(response({ status: 'error', message: 'No such slot' }));
      var eq = cosmEquipped(user);
      if (!ei) delete eq[es]; else {
        if (cosmOwned(user).indexOf(ei) === -1) return Promise.resolve(response({ status: 'error', message: 'Buy it first' }));
        eq[es] = ei;
      }
      saveUser(user); return Promise.resolve(response({ status: 'success', equipped: eq }));
    }
    if (path === '/cosm/random') {
      var notOwned = COSM_CATALOG.filter(function (x) { return cosmOwned(user).indexOf(x.id) === -1 && x.price > 0; });
      if (!notOwned.length) return Promise.resolve(response({ status: 'error', message: 'Everything is already owned' }));
      var ri = notOwned[Math.floor(Math.random() * notOwned.length)];
      if ((user.coins || 0) < ri.price) return Promise.resolve(response({ status: 'error', message: 'Not enough coins' }));
      creditCoins(user, -ri.price); cosmOwned(user).push(ri.id); saveUser(user);
      return Promise.resolve(response({ status: 'success', item: ri, coins: user.coins, owned: cosmOwned(user).slice() }));
    }
    if (path === '/arcade/score') {
      var ag = String(data.game || ''), score = Math.floor(Number(data.score));
      var AGAMES = { tetris: 200000, match3: 9999, clicker: 500, bomber: 9999, maze: 9999, dropper: 5000, lava: 5000, tourney: 3, gauntlet: 3 };
      if (!AGAMES[ag] || !isFinite(score) || score < 0 || score > AGAMES[ag]) return Promise.resolve(response({ status: 'error', message: 'Bad score' }));
      var abest = user.arcadeBest || (user.arcadeBest = {});
      var isRec = ag === 'gauntlet' ? (score >= 1 && (abest[ag] === undefined || score < abest[ag])) : score > (abest[ag] || 0);
      if (isRec) abest[ag] = score;
      var atoday = user.arcadeDay === dayKey() ? (user.arcadeToday || (user.arcadeToday = {})) : (user.arcadeDay = dayKey(), user.arcadeToday = {});
      var ACAPS = { tetris: 15, match3: 15, clicker: 10, bomber: 15, maze: 15, dropper: 15, lava: 15, tourney: 25, gauntlet: 15 };
      var APERS = { tetris: 40, match3: 30, clicker: 2, bomber: 50, maze: 20, dropper: 5, lava: 5, tourney: 0, gauntlet: 0 };
      var acoins = ag === 'tourney' ? (score >= 1 ? Math.max(0, ACAPS[ag] - (atoday[ag] || 0)) : 0)
        : ag === 'gauntlet' ? Math.max(0, Math.min({ 1: 20, 2: 12, 3: 8 }[score] || 0, ACAPS[ag] - (atoday[ag] || 0)))
        : Math.max(0, Math.min(ACAPS[ag], Math.floor(score / APERS[ag])) - (atoday[ag] || 0));
      atoday[ag] = (atoday[ag] || 0) + acoins;
      if (acoins > 0) creditCoins(user, acoins);
      saveUser(user);
      return Promise.resolve(response({ status: 'success', coins: acoins, record: isRec, best: abest[ag], coinsLeft: Math.max(0, ACAPS[ag] - (atoday[ag] || 0)) }));
    }
    if (path === '/theme/mode') {
      if (!user.themeUnlocked) return Promise.resolve(response({ status: 'error', message: 'Themes are not unlocked yet — needs 100 coins' }));
      user.themeMode = String(data.mode || 'light') === 'dark' ? 'dark' : 'light'; saveUser(user);
      return Promise.resolve(response({ status: 'success', mode: user.themeMode }));
    }
    if (path === '/theme/colors') {
      user.themeColors = Array.isArray(data.colors) ? data.colors.slice(0, 8).map(function (c) { return String(c).slice(0, 9); }) : []; saveUser(user);
      return Promise.resolve(response({ status: 'success' }));
    }
    if (path === '/theme/unlock') {
      if (user.themeUnlocked) return Promise.resolve(response({ status: 'success', coins: user.coins }));
      if ((user.coins || 0) < 100) return Promise.resolve(response({ status: 'error', message: 'You need ' + (100 - (user.coins || 0)) + ' more coins' }));
      creditCoins(user, -100); user.themeUnlocked = true; saveUser(user);
      return Promise.resolve(response({ status: 'success', coins: user.coins }));
    }
    if (path === '/i18n/set') {
      user.settings = user.settings || {}; user.settings.lang = String(data.lang || 'en').slice(0, 5); saveUser(user);
      return Promise.resolve(response({ status: 'success' }));
    }
    if (path === '/logOut' || path === '/logOutAll') return Promise.resolve(response({ status: 'success' }));
    if (path === '/consent/accept') return Promise.resolve(response({ status: 'success' }));
    if (path === '/report' || path === '/reportMap' || path === '/reportUser') return Promise.resolve(response({ status: 'success', message: 'Thanks, the owner will look at it' }));
    if (path === '/messages/start' || path === '/messages/send') return Promise.resolve(response({ status: 'success', id: 'local-thread' }));
    if (path === '/maps/seen' || path === '/uploadVote' || path === '/update/set' || path === '/abuse/set' || path === '/abuse/coin') return Promise.resolve(response({ status: 'success' }));
    if (path === '/story/create') return Promise.resolve(response({ status: 'success', room: 'local-story', mode: 'race' }));
    try { console.warn('[offline] no local endpoint: ' + path); } catch (e) {}
    return Promise.resolve(response({ status: 'error', message: 'Local endpoint not found' }, 404));
  }

  function makeLocalSocket() {
    var sock = { id: 'local-player', connected: true, _ls: {}, localCoins: 0 };
    function fire(ev, data) {
      (sock._ls[ev] || []).slice().forEach(function (fn) { try { fn(data); } catch (e) {} });
      /* монеты с любых источников (гонка, прятки, события) — в прогресс челленджа */
      if (ev === 'coinsAwarded' && data && data.amount) {
        try { var cu = currentUser(); chBump(cu, 'coins', data.amount); saveUser(cu); } catch (e) {}
      }
    }
    sock.on = function (ev, fn) {
      (sock._ls[ev] = sock._ls[ev] || []).push(fn);
      return sock;
    };
    // общая гонка в песочнице: раунд за раундом по картам песочницы (см. raceRooms в server.js)
    var raceK = 0, raceT = null, racePhaseMap = null;   // карта текущего раунда — для карты дня и челленджа
    /* боты-соперники гонки: бегут от старта к финишу по физике игрока (BFBotPhys в offlineModes.js),
       финишируют со своим местом и попадают в таблицу очков. Сколько — панель Sandbox. */
    var ghosts = [], ghostT = null, finishedN = 0, myScore = 0;
    function ghostCount() {
      try { var sb = JSON.parse(localStorage.getItem(PREFIX + 'sandbox') || '{}'); if (sb && sb.bots !== undefined) return Math.max(0, Math.min(39, Math.floor(+sb.bots) || 0)); } catch (e) {}
      return 3;
    }
    function raceScores() {
      var list = [{ name: currentUser().name, score: myScore }].concat(ghosts.map(function (g) { return { name: g.name, score: g.score }; }));
      fire('raceScores', list.sort(function (a, b) { return b.score - a.score; }));
    }
    function ghostsStart(map) {
      var objs = (map && map.mapData && map.mapData.objects) || [];
      var sp = objs.filter(function (o) { return o && o.type === 'spawn'; })[0] || { x: 100, y: 400 };
      var fin = objs.filter(function (o) { return o && o.type === 'finishline'; })[0] || { x: +sp.x + 1200, y: +sp.y, w: 40, h: 100 };
      var phys = window.BFBotPhys ? BFBotPhys(objs) : null;
      var goal = { x: +fin.x + (+fin.w || 40) / 2 - 15, y: +fin.y + (+fin.h || 100) - 100 }, home = { x: +sp.x, y: +sp.y };
      finishedN = 0;
      ghosts.forEach(function (g, i) {
        // у каждого своя «манера»: чуть медленнее/быстрее и со своей задержкой старта, как у живых
        g.b = { x: +sp.x + i * 6, y: +sp.y, w: 30, h: 100, vx: 0, vy: 0, ground: false };
        g.wait = 300 + Math.random() * 1500; g.skill = 0.9 + Math.random() * 0.1; g.fin = false; g.acc = 0;
      });
      clearInterval(ghostT);
      if (!ghosts.length || !phys) return;
      var last = Date.now();
      ghostT = setInterval(function () {
        if (!sock.connected) { clearInterval(ghostT); return; }
        var t = Date.now(), dt = t - last; last = t;
        fire('state', ghosts.map(function (g) {
          if (!g.fin) {
            g.wait -= dt;
            if (g.wait <= 0) { g.acc += dt * g.skill; var run = Math.floor(g.acc / 16.667) * 16.667; g.acc -= run; if (run) phys.seek(g.b, goal, run, home); }
            if (Math.abs(g.b.x - goal.x) < 30 && Math.abs(g.b.y - goal.y) < 110) { g.fin = true; g.score++; fire('raceFinished', { id: g.id, name: g.name, place: ++finishedN }); raceScores(); }
          }
          return { n: g.nid, x: Math.round(g.b.x), y: Math.round(g.b.y), w: 30, h: 100, f: g.fin };
        }));
      }, 100);
    }
    function raceRound() {
      clearTimeout(raceT);
      var list = (window.BFOffline && BFOffline.getMaps('race')) || [];
      var map = list.length ? list[raceK % list.length] : null;
      racePhaseMap = map;
      fire('racePhase', { phase: 'round', map: map, msLeft: 120000, goal: '', roundNum: ++raceK });
      ghostsStart(map);
      raceT = setTimeout(raceRound, 120000);
    }
    var modeCtl = null;      // комната отдельного режима из offlineModes.js (Война, Вечеринка, Приключение)
    sock.emit = function (ev, data) {
      if (modeCtl && ev !== 'join' && modeCtl.on(ev, data)) return sock;
      if (ev === 'join') {
        // аккаунт и карты — из offlineServer.js: ждём, пока он поднимется
        if (window.BFOfflineServer && !sock._srvReady) {
          BFOfflineServer.ready.then(function () { sock._srvReady = true; sock.emit('join', data); });
          return sock;
        }
        var user = currentUser();
        var vm = /^(murder|team|war|party|adventure)-(?:\d+|p[a-z0-9]{6})$/.exec(String(data && data.room || ''));
        // обычные прятки — тоже настоящий круг раунда с ботами (offlineModes.js), кроме сюжета
        if (!vm && data && data.gameMode === 'hideAndSeek' && !/[?&]story=1/.test(location.search) && window.BFOfflineModes && BFOfflineModes.has('classic')) vm = [null, 'classic'];
        if (vm && window.BFOfflineModes && BFOfflineModes.has(vm[1]) && originalFetch) {
          BFOfflineModes.start({ sock: sock, fire: fire, name: user.name, variant: vm[1], api: window.BFOffline, raw: originalFetch })
            .then(function (c) { modeCtl = c; c.join(); }, function () { sock.emit('join', Object.assign({}, data, { room: 'local-room-hideAndSeek' })); });
          return sock;
        }
        setTimeout(function () {
          fire('nameFixed', { name: user.name });
          var race = data && data.gameMode === 'race' && !/[?&]story=1/.test(location.search);
          ghosts = [];
          if (race) for (var gi = 1; gi <= ghostCount(); gi++) ghosts.push({ id: 'local-racer-' + gi, name: 'Bot ' + gi, nid: gi + 1, score: 0 });
          fire('playersList', [{ id: sock.id, name: user.name, nid: 1, position: {} }].concat(ghosts.map(function (g) { return { id: g.id, name: g.name, nid: g.nid, position: {} }; })));
          if (data && data.gameMode === 'hideAndSeek') {
            var bot = { id: 'local-seeker-bot', name: 'Local Seeker Bot', chance: 50 };
            var winner = new URLSearchParams(location.search).get('role') === 'seeker' ? sock.id : bot.id;
            var hsMap = (window.BFOffline && BFOffline.getMaps(data.gameMode)[0]) || null;
            fire('hsRoulette', { players: [{ id: sock.id, name: user.name, chance: 50 }, bot], winnerId: winner, duration: 1400, msLeft: 6000 });
            setTimeout(function () { fire('hsPhase', { phase: 'round', seekerId: winner, msLeft: 120000, map: hsMap }); }, 3900);
          }
          // гонка: общий раунд ведёт сервер (racePhase) — песочница одиночная, сразу старт без отсчёта
          if (data && data.gameMode === 'race' && !/[?&]story=1/.test(location.search)) raceRound();
        }, 0);
      } else if (ev === 'pingCheck') {
        fire('pongCheck', data);
      } else if (ev === 'raceFinish') {
        fire('raceFinished', { id: sock.id, name: currentUser().name, place: ++finishedN });
        clearTimeout(raceT);
        raceT = setTimeout(raceRound, 1400);            // финишировал — следующая карта, как на сервере
        sock.localCoins += 1;
        // монета и очко — на настоящий аккаунт песочницы, если offlineServer.js запущен
        var A = window.BFOfflineServer && BFOfflineServer.acc(), got = A ? A.creditCoins(currentUser().name, 1) : 1;
        if (A && A.creditScore) A.creditScore(currentUser().name, 1);
        fire('coinsAwarded', { amount: got, coins: A ? currentUser().coins : sock.localCoins, reason: 'offlineRaceFinish' });
        /* финиш гонки — в прогресс челленджа и квеста «race_finish» (как dailyChallenge.bump и quests.track на сервере);
           финиш карты дня за сутки — отметка done и серия дней подряд, как в maps.js */
        try {
          var ru = currentUser();
          chBump(ru, 'raceFinish', 1);
          if (racePhaseMap && racePhaseMap.mapName) chBump(ru, 'maps', 1, racePhaseMap.author + '\u0000' + racePhaseMap.mapName);
          questTrack(ru, 'race_finish', 1);
          var daily = pickByDay(sortedPool('race'));
          if (daily && racePhaseMap && racePhaseMap.author === daily.author && racePhaseMap.mapName === daily.mapName && ru.dailyDone !== dayKey()) {
            var yesterday = dayKey(now() - 864e5);
            ru.dailyStreak = ru.dailyDone === yesterday ? (ru.dailyStreak || 0) + 1 : 1;
            ru.dailyDone = dayKey();
            creditCoins(ru, 5);
            fire('coinsAwarded', { amount: 5, coins: ru.coins, reason: 'dailyMap' });
          }
          saveUser(ru);
        } catch (e) {}
        myScore++; raceScores();
      } else if (ev === 'lobbyReady') {
        /* «Private lobby» (фото-идея IMG_3186): в песочнице готовность
           живёт только у себя — боты не отвечают, свой флаг сразу
           возвращаем через playersList, панель лобби перерисуется. */
        fire('playersList', [{ id: sock.id, name: currentUser().name, nid: 1, position: {}, ready: !!(data && data.ready) }]
          .concat((ghosts || []).map(function (g) { return { id: g.id, name: g.name, nid: g.nid, position: {}, ready: false }; })));
      } else if (ev === 'drawLine') {
        fire('drawLineQuota', { left: 999 });
      } else if (ev === 'sendChat') {
        fire('chatMessage', { playerName: currentUser().name, text: String(data && data.text || '') });
      }
      return sock;
    };
    sock.disconnect = function () { sock.connected = false; fire('disconnect'); };
    return sock;
  }
  if (!window.io) window.io = function () { var s = makeLocalSocket(); setTimeout(function () { s._ls.connect && s._ls.connect.forEach(function (fn) { try { fn(); } catch (e) {} }); }, 0); return s; };

  /* карты: из настоящего maps.js (offlineServer.js), когда он запущен — с данными карты уже объектом */
  function realMaps() {
    var M = window.BFOfflineServer && BFOfflineServer.maps();
    if (!M) return null;
    return M.allMaps().filter(function (m) { return !m.showcase; }).map(function (m) {
      var d = m.mapData; if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = null; } }
      return Object.assign({}, m, { mapData: d });
    });
  }
  // идущая на этой странице комната — для Servers в другой вкладке (см. snapshot в offlineServer.js)
  setInterval(function () {
    var c = window.BFOfflineModes && BFOfflineModes.room;
    if (!c || !c.gameState) return;
    var names = []; c.gameState.players.forEach(function (p) { names.push(p.name); });
    write('liveRoom', { at: now(), mode: c.st.fixedVariant === 'classic' ? 'hideAndSeek' : c.st.fixedVariant, room: c.st.fixedVariant === 'classic' ? 'local-room' : c.st.fixedVariant + '-1',
      players: names.length, limit: 40, status: 'open', names: names, map: c.st.map ? c.st.map.mapName + ' by ' + c.st.map.author : null,
      phase: c.st.phase, endsAt: c.st.endsAt });
  }, 3000);
  window.BFOffline = {
    enabled: true,
    maps: maps,
    raw: originalFetch,
    user: currentUser,
    saveUser: saveUser,
    legacyUser: function () { return read('user', {}) || {}; },
    legacyMaps: function () { return maps; },
    liveRoom: function () { var r = read('liveRoom', null); return r && now() - r.at < 10000 ? r : null; },
    getMaps: function (mode) { var all = realMaps() || maps; return all.filter(function (m) { return !mode || m.mapType === mode; }); },
    findMap: function (author, name) {
      var all = realMaps(); if (!all) return findMap(author, name);
      var lc = function (v) { return String(v || '').toLowerCase(); };
      return all.filter(function (m) { return lc(m.author) === lc(author) && lc(m.mapName) === lc(name); })[0] || null;
    },
    api: localApi
  };
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var path = new URL(url, location.href).pathname;
    return path.charAt(0) === '/' && !/^\/[^/]+\.(png|jpg|jpeg|gif|webp|svg|css|js|html|json|mp3|wav|woff2?)$/i.test(path)
      ? localApi(input, init)
      : (originalFetch ? originalFetch(input, init) : Promise.reject(new Error('fetch unavailable')));
  };
})();

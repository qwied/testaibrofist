// ============ КАРТЫ: публикация из редактора и Maps Browser ============
const fs = require('fs');
const path = require('path');
const { atomicWriteFileSync } = require('./fsAtomic.js');

const DATA_DIR = path.join(__dirname, 'data');
const MAPS_FILE = path.join(DATA_DIR, 'maps.json');

const MODES = ['hideAndSeek', 'race', 'murder', 'team', 'war', 'party', 'adventure'];
/* Отдельные режимы играются на механике пряток: карта Murder Mystery, Team Battle, War, Party или Adventure —
   это карта пряток со своим видом (mapType), её объекты — те же, что у пряток (см. wrongForMode). */
const FAMILY = { murder: 'hideAndSeek', team: 'hideAndSeek', war: 'hideAndSeek', party: 'hideAndSeek', adventure: 'hideAndSeek' };
function familyOf(t) { return FAMILY[t] || t; }
/* Владелец сайта — ОДИН список, accounts.js (OWNER_ALIASES). Раньше
   здесь был свой отдельный список с тем же умолчанием, но независимо
   пересчитанный — малейшее расхождение с accounts.js (например, после
   смены владельца только в одном месте) и /owner/removeMap начинал
   писать настоящему владельцу «Not available». accounts.js требуется
   раньше maps.js в server.js, так что к этому моменту он уже полностью
   загружен — циклической зависимости нет (сам accounts.js требует
   maps.js лениво, внутри функций, а не при загрузке модуля).
   в игровые режимы попадают только карты владельца сайта. */
const { OWNER_ALIASES } = require('./accounts.js');
const isOwnerName = n => OWNER_ALIASES.indexOf(String(n || '').toLowerCase()) !== -1;
/* Буквы медалей за время (см. rankForTime в ranks.js). ranks.js сам
   требует этот файл лениво, внутри build() — цикла загрузки здесь нет. */
const RANK_LETTERS = require('./ranks.js').RANK_ORDER;

const DAILY_LIMIT = 3;                 // сколько новых карт можно выложить за сутки
const REWARD      = 10;                // монет за каждую новую опубликованную карту
const COIN_LIMIT  = 3;                 // максимум монет в одной карте — защита от накрутки
const OBJ_LIMIT   = 2000;              // максимум объектов в карте, одинаково во всех режимах
const OBJ_MIN     = 100;               // минимум объектов для публикации — иначе награду накрутить проще, чем карту построить
const TEXT_MAX_RATIO = 0.3;
/* Бан Maps Browser за спам (фото IMG_3216): 21 день, порог — больше шести
   новых карт за час (обычная публикация в этот порог не попадает). */
const MAP_BAN_DAYS = 21;
const MAP_SPAM_HOURLY = 6;
/* Волна 23: категории карт, продвижение за монеты, монеты автору за лайки, недельная подборка. */
const CATEGORIES   = ['parkour', 'speedrun', 'minigame', 'puzzle', 'troll', 'layout', 'model'];
const PROMO_PRICE  = 50;               // монет за сутки продвижения карты
const PROMO_MS     = 24 * 60 * 60 * 1000;
const LIKE_COIN_DAY = 20;              // максимум монет автору за лайки в сутки
const PACK_SIZE    = 5, PACK_REWARD = 50;            // не больше 30% карты — текстовые объекты, остальное геометрия

// у каждого режима свой набор объектов; общие доступны везде
/* Платформа, ротатор, батут, яд и шипы стали свойствами обычных объектов,
   а дверь — воротами. Типы оставлены в списке, чтобы старые карты
   принимались: редактор превращает их в свойства при загрузке. */
const TOOL_MODES = {
  rect:null, circle:null, triangle:null, text:null, coin:null,
  gate:null, spawn:null, finishline:null,
  button:null, lever:null, water:null, laserFeed:null, laserReceiver:null,
  zombie:['hideAndSeek'],       // модификация Zombie Apocalypse — только прятки
  teleport:null,               // пара площадок — есть в обоих режимах, как кнопка/рычаг
  key:null, gravzone:null, trigger:null, zipline:null, heli:['hideAndSeek'],     // ключ к двери и зона гравитации/ветра (идеи игроков)
  star:null,                   // звезда для сбора (идея «Find all the stars»): в гонке без всех звёзд финиш закрыт
  cover:['hideAndSeek'],
  cannon:['hideAndSeek'],       // пушка «Пиратской войны» — стреляют из неё в режиме «Война»
  camera:['race'], spyFlag:['race'],   // «Шпион» в гонке: камеры и флаг, без которого финиш закрыт
  enemy:['adventure'], crystal:['adventure'],   // «Приключение» из Map Editor (см. fromObjects в adventure.js)
  checkpoint:['race'],
  grass:null, bush:null, rock:null, fern:null, vine:null, thorn:null,   // декорации природы — рисуются, физику не трогают
  hill:null, ring:null, arc:null,   // крупная природа: холм, травяное кольцо, травяная арка
  crusher:null, bridge:null,        // пресс (падает и давит) и верёвочный мост (провисает) — во всех режимах
  note:null,                        // нота-блок (идеи «Note blocks»): звучит при касании — во всех режимах
  potion:null, gportal:null,        // зелье размера (#1027) и портал гравитации (#1947) — во всех режимах
  // устаревшие типы — принимаем, но в палитре их больше нет
  poison:null, spike:null, bounce:null, platform:null, rotator:null,
  door:null, seeker:null, liquid:null, box:null, superGate:null
};
const TOOL_RU = {
  cover:'Cover', seeker:'Seeker', door:'Door', button:'Button',
  lever:'Lever', checkpoint:'Checkpoint', finishline:'Finish', water:'Water',
  teleport:'Teleport', star:'Star', zombie:'Zombie', liquid:'Liquid', superGate:'SUPER BRO gate',
  note:'Note'
};

// объекты карты (mapData — JSON из редактора)
function objectsOf(raw) {
  try {
    const m = JSON.parse(raw);
    const list = Array.isArray(m) ? m : (m && Array.isArray(m.objects) ? m.objects : []);
    return list.filter(o => o && typeof o.type === 'string');
  } catch (e) { return []; }
}

// какие объекты не подходят заявленному режиму
function wrongForMode(list, mode) {
  const bad = new Set();
  list.forEach(o => {
    // o.type — строка из присланного JSON; "constructor"/"toString" и т.п.
    // резолвятся через прототип в обычную функцию Object, а не в undefined,
    // и .indexOf на ней рвёт запрос — hasOwnProperty отсекает это заранее
    if (!Object.prototype.hasOwnProperty.call(TOOL_MODES, o.type)) return;
    const allowed = TOOL_MODES[o.type];
    if (allowed && allowed.indexOf(mode) === -1 && allowed.indexOf(familyOf(mode)) === -1) bad.add(o.type);
  });
  return Array.from(bad);
}

// сколько монет лежит в карте
function coinsInMap(raw) {
  return objectsOf(raw).filter(o => o.type === 'coin').length;
}

/* Медали за время на карте (см. rankForTime в ranks.js) — задаёт только
   владелец сайта, см. /owner/setMapRankTiers ниже. От клиента приходит
   {БУКВА: секунды}; пустая строка/0/мусор для буквы — порог для неё
   просто не задан, а не ошибка (поле в форме почистили). Неизвестная
   буква или не-объект — вот это уже ошибка формы, вся правка отклоняется. */
function parseLadder(obj) {
  if (obj === undefined || obj === null) return [];
  if (typeof obj !== 'object' || Array.isArray(obj)) return false;
  const out = [];
  for (const rank of Object.keys(obj)) {
    if (RANK_LETTERS.indexOf(rank) === -1) return false;
    const sec = Number(obj[rank]);
    if (!(sec > 0) || sec > 36000) continue;    // до 10 часов — больше заведомо опечатка, но не аварийная
    out.push({ rank, ms: Math.round(sec * 1000) });
  }
  return out;
}
// raw -> внутренний вид rankTiers карты (null — медали с карты сняты, false — вход не распознан)
function parseRankTiers(raw, mapType) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return false;
  if (mapType === 'race') {
    const race = parseLadder(raw.race);
    if (race === false) return false;
    return race.length ? { race } : null;
  }
  const hider = parseLadder(raw.hider);
  const seeker = parseLadder(raw.seeker);
  if (hider === false || seeker === false) return false;
  if (!hider.length && !seeker.length) return null;
  const out = {};
  if (hider.length) out.hider = hider;
  if (seeker.length) out.seeker = seeker;
  return out;
}

// медаль ТЕКУЩЕГО зрителя на этой карте — для карточки в Maps Browser
// (та же лестница, что и в общем ранге, см. medalAvgRace/medalAvgHs)
function medalOf(m, me) {
  if (!m.rankTiers || !me) return null;
  const mapKey = m.author + '|' + m.mapName;
  const rk = require('./ranks.js');
  if (m.mapType === 'race') {
    const ms = me.rcBest && me.rcBest[mapKey];
    if (!(ms > 0) || !Array.isArray(m.rankTiers.race)) return null;
    const r = rk.rankForTime(m.rankTiers.race, ms, 'min');
    return r ? { race: r } : null;
  }
  const e = me.hsMapBest && me.hsMapBest[mapKey];
  if (!e) return null;
  const out = {};
  if (Array.isArray(m.rankTiers.hider) && e.hiderMs > 0) {
    const r = rk.rankForTime(m.rankTiers.hider, e.hiderMs, 'max'); if (r) out.hider = r;
  }
  if (Array.isArray(m.rankTiers.seeker) && e.seekerMs > 0) {
    const r = rk.rankForTime(m.rankTiers.seeker, e.seekerMs, 'min'); if (r) out.seeker = r;
  }
  return Object.keys(out).length ? out : null;
}

// счётчики оценок: голоса игроков + ручная правка владельца
function tally(m) {
  const votes = Object.values(m.votes || {});
  // boost может быть отрицательным: так владелец способен выставить
  // итог меньше, чем реальных голосов. Ниже нуля не опускаемся.
  const likes = Math.max(0, votes.filter(v => v > 0).length + (m.boostLikes || 0));
  const dislikes = Math.max(0, votes.filter(v => v < 0).length + (m.boostDislikes || 0));
  return { likes, dislikes, rating: likes - dislikes };
}
function retally(m) {
  const t = tally(m);
  m.rating = t.rating;
  return t;
}

/* ---------- компактное превью карты для карточки в Maps Browser ----------
   Из mapData достаём только геометрию и цвет: короткие ключи
   (t=type, f=fill, k=texture, s=shape, r=rotation, o=opacity, a=radius, l=look),
   чтобы страница списка могла нарисовать миниатюру на canvas без полной mapData.
   Объектов берём не больше PREVIEW_OBJ_LIMIT — превью всё равно рисунок. */
const PREVIEW_OBJ_LIMIT = 400;
function previewOf(m) {
  let d = null;
  try { d = JSON.parse(m.mapData); } catch (e) { return null; }
  let raw = d && Array.isArray(d.objects) ? d.objects : [];
  /* «Текстуры» редактора (stamp с children) разворачиваются в фигуры:
     превью должно показывать карту так, как её увидят игроки (см.
     flattenStamps в game.html и mergeSel в editor.html). */
  const flat = [];
  for (let i = 0; i < raw.length; i++) {
    const o = raw[i];
    if (o && o.type === 'stamp' && Array.isArray(o.children)) { for (const ch of o.children) if (ch) flat.push(ch); }
    else flat.push(o);
  }
  raw = flat;
  const objs = [];
  for (let i = 0; i < raw.length && objs.length < PREVIEW_OBJ_LIMIT; i++) {
    const o = raw[i];
    if (!o || !o.type) continue;
    const p = { t: String(o.type), x: Math.round(+o.x || 0), y: Math.round(+o.y || 0) };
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

/* Сколько новых карт автор выложил за сутки.
   Считаем по счётчику в аккаунте, а не по списку карт: раньше можно
   было выложить карту, получить монеты, удалить её — и счётчик падал,
   так что и лимит, и награда обходились бесконечно. */
function publishedToday(u) {
  if (!u) return 0;
  if (!u.mapDay || Date.now() - u.mapDay > 864e5) return 0;
  return u.mapCount || 0;
}
function countPublish(u) {
  if (!u.mapDay || Date.now() - u.mapDay > 864e5) { u.mapDay = Date.now(); u.mapCount = 0; }
  u.mapCount = (u.mapCount || 0) + 1;
  /* Бан Maps Browser за спам картами (фото IMG_3216: «You have been banned
     from Maps Browser for 21 days for map spamming.»): больше шести НОВЫХ
     карт за час — все они удаляются, автор теряет доступ к Maps Browser
     на 21 день. Лимит не касается владельца сайта. */
  u.mapPubLog = (Array.isArray(u.mapPubLog) ? u.mapPubLog : []).filter(t => Date.now() - t < 3600000);
  u.mapPubLog.push(Date.now());
  if (u.mapPubLog.length > MAP_SPAM_HOURLY && !isOwnerName(u.name)) {
    u.mapBanUntil = Date.now() + MAP_BAN_DAYS * 864e5;
    u.mapBanReason = 'map spamming';
    u.mapPubLog = [];
    // спам-пачка удаляется: оставляем только карты до бана
    const cutoff = Date.now();
    for (let i = maps.length - 1; i >= 0; i--) {
      const m = maps[i];
      if (low(m.author) === low(u.name) && (m.created || m.date || 0) > cutoff - 3700000) maps.splice(i, 1);
    }
    save();
  }
}
function mapBanOf(u) {
  if (!u || !u.mapBanUntil || Date.now() >= u.mapBanUntil) return null;
  if (isOwnerName(u.name)) return null;
  return { until: u.mapBanUntil, days: Math.ceil((u.mapBanUntil - Date.now()) / 864e5), reason: u.mapBanReason || 'map spamming' };
}
function publishWait(u) {
  const left = (u.mapDay || Date.now()) + 864e5 - Date.now();
  return Math.max(0, left);
}

let maps = [];

function load() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(MAPS_FILE)) maps = JSON.parse(fs.readFileSync(MAPS_FILE, 'utf8'));
  } catch (e) { console.log('maps.json не прочитан, начинаю с нуля'); }
  if (!Array.isArray(maps)) maps = [];
  seedBuiltin();
}

/* Встроенные карты: лежат в репозитории (builtinMaps/) и при запуске сами
   появляются в каталоге от имени автора. showcase — витрина, а не уровень:
   в случайный подбор комнат такая карта не попадает (см. randomFor), её
   открывают из Maps Browser. play — уровень: он попадает в подбор карт своего
   типа, даже если автор не владелец сайта, а с only — только в комнаты этого
   режима (см. poolFor и hsMapOk в server.js). ver поднимаем, когда меняем саму
   карту, — тогда она обновится; свою карту с тем же именем автор не потеряет. */
const BUILTIN = [
  { file: 'serversinfo.json', mapName: 'ServersInfo', author: 'qwied', mapType: 'race', ver: 2 },
  // «Пиратская война» (см. war.js): два корабля с пушками над ядовитым морем
  { file: 'piratebay.json', mapName: 'Pirate Bay', author: 'qwied', mapType: 'hideAndSeek', ver: 3, play: true, only: 'war' },
  // гонка-«шпион»: камеры, лазеры, флаг в хранилище — финиш только с флагом (см. spyTick в game.html)
  { file: 'spybase.json', mapName: 'Spy Base', author: 'qwied', mapType: 'race', ver: 1, play: true },
  // «Find all the stars» (идея игроков с картинкой): звёзды по всей карте, финиш открывается только со всеми
  { file: 'starhunt.json', mapName: 'Find all the stars', author: 'qwied', mapType: 'race', ver: 1, play: true },
  // «Приключение» (см. adventure.js): башня в 5 этажей с боссом и оборона кристалла от волн врагов
  { file: 'brotower.json', mapName: 'Bro Tower', author: 'qwied', mapType: 'hideAndSeek', ver: 1, play: true, only: 'adventure' },
  { file: 'crystaldefense.json', mapName: 'Crystal Defense', author: 'qwied', mapType: 'hideAndSeek', ver: 1, play: true, only: 'adventure' },
  // общая арена отдельных режимов: без неё в пустой копии сайта Murder Mystery, Team Battle и «Вечеринка» стоят «No maps yet»
  { file: 'broarena.json', mapName: 'Bro Arena', author: 'qwied', mapType: 'hideAndSeek', ver: 1, play: true, only: ['murder', 'team', 'party'] },
  // «Towerfall» (идея из сообщений: коллаб-карта пряток по мотивах карты Towerfall из Minecraft Murder Mystery, в 2d):
  // пять башен с мостами и ящиками-укрытиями, в центре — бассейн с водой (в ней можно плыть, см. воду в step())
  // ver 2 — подпись карты теперь «aibrofist towerfall» (бренд, фото-период)
  { file: 'towerfall.json', mapName: 'Towerfall', author: 'qwied', mapType: 'hideAndSeek', ver: 2, play: true },
  // «Park» (фото IMG_3211): социальная карта-парк — фонтан, скамейки, деревья
  // и дорога с разметкой. Место, где игроки встречаются и гуляют между раундами.
  { file: 'park.json', mapName: 'Park', author: 'qwied', mapType: 'hideAndSeek', ver: 1, play: true },
  // «Farm House» (фото IMG_3155/IMG_3154): дом с крышей, лестница наверх и две
  // грядки с тыквами — собирай по F. Пруд с правого края (в нём можно плавать).
  { file: 'farmhouse.json', mapName: 'Farm House', author: 'qwied', mapType: 'hideAndSeek', ver: 1, play: true },
  // «Candy Land» (фото IMG_3158): розовое небо, чёрные полосы сверху и снизу,
  // слоёные оранжевые платформы — короткая гонка-конфета.
  { file: 'candy.json', mapName: 'Candy Land', author: 'qwied', mapType: 'race', ver: 1, play: true },
  // «Maze» (фото IMG_3157): зелёный лабиринт с ямой-ловушкой; из ямы ведёт
  // лестница — спор с фото «нужно построить лестницу» уже решён.
  { file: 'maze.json', mapName: 'Maze', author: 'qwied', mapType: 'hideAndSeek', ver: 1, play: true },
  // «Sea» (фото IMG_3159): бирюзовое небо, море по пояс экрана, две деревянные
  // лодки и причал с лестницей. В воде плавают, с лодки прыгают на соседнюю.
  { file: 'sea.json', mapName: 'Sea', author: 'qwied', mapType: 'hideAndSeek', ver: 1, play: true },
  // Training (страница /training с фото): 12 прогрессивных карт гонки — C → C+ → B → B+, по три в уровне
  { file: 'training-c1.json', mapName: 'Training (C)', author: 'qwied', mapType: 'race', ver: 1, play: true },
  { file: 'training-c2.json', mapName: 'Training (C) 2', author: 'qwied', mapType: 'race', ver: 1, play: true },
  { file: 'training-c3.json', mapName: 'Training (C) 3', author: 'qwied', mapType: 'race', ver: 1, play: true },
  { file: 'training-cp1.json', mapName: 'Training (C+)', author: 'qwied', mapType: 'race', ver: 1, play: true },
  { file: 'training-cp2.json', mapName: 'Training (C+) 2', author: 'qwied', mapType: 'race', ver: 1, play: true },
  { file: 'training-cp3.json', mapName: 'Training (C+) 3', author: 'qwied', mapType: 'race', ver: 1, play: true },
  { file: 'training-b1.json', mapName: 'Training (B)', author: 'qwied', mapType: 'race', ver: 1, play: true },
  { file: 'training-b2.json', mapName: 'Training (B) 2', author: 'qwied', mapType: 'race', ver: 1, play: true },
  { file: 'training-b3.json', mapName: 'Training (B) 3', author: 'qwied', mapType: 'race', ver: 1, play: true },
  { file: 'training-bp1.json', mapName: 'Training (B+)', author: 'qwied', mapType: 'race', ver: 1, play: true },
  { file: 'training-bp2.json', mapName: 'Training (B+) 2', author: 'qwied', mapType: 'race', ver: 1, play: true },
  { file: 'training-bp3.json', mapName: 'Training (B+) 3', author: 'qwied', mapType: 'race', ver: 1, play: true },
  // Мини-игры с двумя персонажами (идея Gamer999 «Mini games»): близнец зеркалит движения,
  // финиш только когда оба персонажа в зоне (см. TWIN в game.html)
  { file: 'training-t1.json', mapName: 'Twin (C+)', author: 'qwied', mapType: 'race', ver: 1, play: true },
  { file: 'training-t2.json', mapName: 'Twin (B)', author: 'qwied', mapType: 'race', ver: 1, play: true },
  { file: 'training-t3.json', mapName: 'Twin (B+)', author: 'qwied', mapType: 'race', ver: 1, play: true }
];
function seedBuiltin() {
  let changed = false;
  for (const b of BUILTIN) {
    let data;
    try { data = fs.readFileSync(path.join(__dirname, 'builtinMaps', b.file), 'utf8'); JSON.parse(data); }
    catch (e) { continue; }                              // файла нет (копия для тестов) — пропускаем
    // low() объявлена ниже, а load() зовётся раньше — сравниваем здесь же
    const lc = v => String(v || '').toLowerCase();
    const m = maps.find(x => lc(x.author) === lc(b.author) && lc(x.mapName) === lc(b.mapName));
    const kind = b.play ? { showcase: false, only: b.only } : { showcase: true };
    if (!m) {
      maps.push(Object.assign({ mapName: b.mapName, mapType: b.mapType, mapData: data, author: b.author,
                  date: Date.now(), created: Date.now(), rating: 0, votes: {}, boostLikes: 0, boostDislikes: 0,
                  inGameModes: [], builtinVer: b.ver }, kind));
      changed = true;
    } else if (m.builtinVer && m.builtinVer < b.ver) {
      Object.assign(m, { mapData: data, mapType: b.mapType, builtinVer: b.ver }, kind);
      changed = true;
    }
  }
  if (changed) save();
}
let timer = null;
function save() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      atomicWriteFileSync(MAPS_FILE, JSON.stringify(maps, null, 2));
    } catch (e) { console.log('не смог сохранить maps.json:', e.message); }
  }, 300);
}
load();

const low = s => String(s || '').toLowerCase();

/* Случайная карта режима. Вынесено из обработчика /getRandomMap, потому
   что теперь её зовёт и server.js: в прятках карту комнаты выбирает
   СЕРВЕР и рассылает всем, иначе каждый клиент дёргал /getRandomMap сам
   и игроки одной комнаты оказывались на разных картах — чужой персонаж
   при этом честно приходил с правильными координатами, но падал на
   другую геометрию и выглядел «парящим в воздухе». */
// без указания режима — любая карта, иначе — карты владельца
// плюс те, что он добавил кнопкой «Добавить в игру» в Maps Browser
/* pred — необязательный отбор карт (отдельные режимы пряток берут только подходящие, см.
   hsMapOk в server.js); если под него не подошла ни одна, берём весь пул режима — комната
   без карты хуже, чем карта без укрытий. */
/* Встроенный уровень своего режима (m.only, см. BUILTIN) попадает только туда, где pred его
   принял: в другие комнаты — нет, даже когда больше брать нечего. */
// все карты в игре этого вида — до отбора по pred и по m.only (см. poolFor)
function rawPool(t) {
  return !t
    ? maps.filter(m => !m.showcase)
    : maps.filter(m => {
        // владелец мог вручную добавить карту в конкретный режим — даже витрину
        if (Array.isArray(m.inGameModes) && m.inGameModes.indexOf(t) !== -1) return true;
        // встроенный уровень (см. BUILTIN) — в пуле своего режима, даже если автор не владелец
        return !m.showcase && (isOwnerName(m.author) || !!m.builtinVer) && m.mapType === t;
      });
}
/* t — вид карты или несколько видов сразу: комната отдельного режима сначала берёт свои карты
   (Map Editor → War и т.п.), а карты пряток — только если своих подходящих нет (см. hsPickMap в server.js). */
function poolFor(t, pred) {
  const kinds = Array.isArray(t) ? t : [t];
  if (kinds.length > 1) {
    const own = rawPool(kinds[0]).filter(m => {
      if (m.only && !(Array.isArray(m.inGameModes) && m.inGameModes.indexOf(kinds[0]) !== -1)) return false;
      try { return !pred || !!pred(m); } catch (e) { return false; }
    });
    if (own.length) return own;
  }
  const seen = new Set(), all = [];
  kinds.forEach(k => rawPool(k).forEach(m => { if (!seen.has(m)) { seen.add(m); all.push(m); } }));
  if (pred) {
    const ok = all.filter(m => { try { return !!pred(m); } catch (e) { return false; } });
    if (ok.length) return ok;
  }
  return all.filter(m => !m.only || (Array.isArray(m.inGameModes) && kinds.some(k => m.inGameModes.indexOf(k) !== -1)));
}

/* До n разных карт режима для голосования за следующую карту в прятках
   (см. hsOpenVote в server.js). Текущую карту предлагаем только тогда,
   когда без неё выбирать не из чего. */
function candidatesFor(mapType, not, n, pred) {
  const pool = poolFor(mapType, pred).slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const x = pool[i]; pool[i] = pool[j]; pool[j] = x;
  }
  const others = pool.filter(m => m.mapName !== not);
  const pick = others.slice(0, n);
  if (pick.length < Math.min(n, pool.length)) pool.forEach(m => { if (pick.length < n && pick.indexOf(m) === -1) pick.push(m); });
  return pick;
}

function randomFor(mapType, not, pred) {
  const pool = poolFor(mapType, pred);
  if (!pool.length) return null;
  let m = pool[Math.floor(Math.random() * pool.length)];
  // не повторяем ту же карту подряд, если есть выбор
  if (pool.length > 1 && not) {
    let guard = 0;
    while (m.mapName === not && guard++ < 8)
      m = pool[Math.floor(Math.random() * pool.length)];
  }
  return m;
}

// сохраняем ссылку на accounts.js, переданную в register(), — она же нужна
// вне обработчиков запросов, в renameAuthor() ниже (тот же приём, что
// accountsRef в server.js)
let accRef = null;

/* Ключ избранного/папки карты — "автор::карта" в нижнем регистре (см.
   favKey выше). Он ссылается на карту по имени АВТОРА, а не по её ID,
   поэтому при переименовании автора ключи у ВСЕХ, кто уже добавил его
   карту в избранное или разложил по папкам, тихо отвязываются от неё.
   Трогаем только те ключи, что действительно указывают на переименованные
   карты — свои избранные карты других авторов не задеть. */
function remapFavKey(k, fromKey, toKey, mapNamesKey) {
  const i = String(k).indexOf('::');
  if (i === -1) return k;
  const a = k.slice(0, i), mn = k.slice(i + 2);
  return (a === fromKey && mapNamesKey.indexOf(mn) !== -1) ? (toKey + '::' + mn) : k;
}

/* Игрок сменил ник (см. /changeNickname в accounts.js и /renameUser в
   extras.js) — карты остаются при нём, а не превращаются в чужие. Раньше
   их не удаляло, но и не находило под новым именем: m.author так и
   оставался старым, и для игрока это выглядело как пропажа. Переносим
   и подпись карты, и авторство её же комментариев, и — раз уж читаем всю
   базу — ключи избранного/папок у ДРУГИХ игроков, которые ссылались на
   эти карты по старому имени автора. */
function renameAuthor(oldName, newName) {
  const fromKey = low(oldName), toKey = low(newName);
  if (!fromKey || !toKey || fromKey === toKey) return;
  const mapNamesKey = [];
  maps.forEach(m => {
    if (low(m.author) !== fromKey) return;
    m.author = newName;
    mapNamesKey.push(low(m.mapName));
    if (Array.isArray(m.comments))
      m.comments.forEach(c => { if (low(c.author) === fromKey) c.author = newName; });
  });
  if (!mapNamesKey.length) return;
  save();
  if (!accRef) return;
  const db = accRef.getDb();
  Object.values(db.users).forEach(u => {
    if (Array.isArray(u.favoriteMaps))
      u.favoriteMaps = u.favoriteMaps.map(k => remapFavKey(k, fromKey, toKey, mapNamesKey));
    if (u.mapFolderOf && typeof u.mapFolderOf === 'object') {
      const next = {};
      Object.keys(u.mapFolderOf).forEach(k => { next[remapFavKey(k, fromKey, toKey, mapNamesKey)] = u.mapFolderOf[k]; });
      u.mapFolderOf = next;
    }
  });
  accRef.save();
}

function register(app, getUser, acc, cleanText) {
  accRef = acc;
  /* Награды за карты, опубликованные до того, как журнал монет стал их
     записывать, — в «Today/This Week» задним числом (см. backfillCoins).
     Витрины (builtinMaps) не публиковались и награды не давали. */
  if (acc && typeof acc.backfillCoins === 'function') {
    acc.backfillCoins(maps.filter(m => !m.showcase && m.created).map(m => {
      const u = acc.getDb().users[acc.key(m.author)];
      return u ? { name: u.name, amount: REWARD, at: m.created } : null;
    }).filter(Boolean));
  }
  // ---------- публикация карты из редактора ----------
  app.post('/uploadMap', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });

    /* Бан Maps Browser (фото IMG_3216): пока действует — публиковать нельзя */
    const ban = mapBanOf(u);
    if (ban) return res.json({
      status: 'error', banned: true,
      message: 'You have been banned from Maps Browser for ' + ban.days +
               ' days for ' + ban.reason + '.'
    });

    const mapName = String(req.body.mapName || '').trim();
    const mapType = String(req.body.mapType || 'hideAndSeek');
    const mapData = String(req.body.mapData || '');
    const overwrite = String(req.body.mapOverwrite || '') === 'true';

    if (mapName.length < 2 || mapName.length > 30)
      return res.json({ status: 'error', message: 'Map name: 2 to 30 characters' });
    if (MODES.indexOf(mapType) === -1)
      return res.json({ status: 'error', message: 'Unknown map mode' });
    if (!mapData)
      return res.json({ status: 'error', message: 'Map is empty' });

    const list = objectsOf(mapData);
    // objectsOf молча возвращает [] на любой мусор/битый JSON — без этой
    // проверки такой mapData спокойно проходил все лимиты (0 не больше
    // 2000, 0 монет не больше 3) и приносил полную награду ни за что
    if (!list.length)
      return res.json({ status: 'error', message: 'Map is corrupted or empty' });

    // objectsOf проверяет только o.type — числовые поля (x/y/w/h) из
    // чужого JSON долетали бы как есть. Клиентский loadMap() их уже
    // клэмпит защитно, но это единственная настоящая граница доверия:
    // без неё гигантское w/h всё равно попадёт на диск и до клэмпа
    // долетит buildGrid() у ЛЮБОГО, кто откроет карту до обновления
    // клиента — проще отказать сразу на публикации
    // маршрут лифта (o.path, до 16 точек — см. LIFT_MAX_PTS в редакторе)
    // проверяем по тем же границам, что и позицию самого объекта
    const badPath = o => o.path !== undefined && (!Array.isArray(o.path) || o.path.length > 16 ||
      o.path.some(p => !Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) ||
        Math.abs(p[0]) > 100000 || Math.abs(p[1]) > 100000));
    const badGeom = list.some(o =>
      !isFinite(o.x) || !isFinite(o.y) || !isFinite(o.w) || !isFinite(o.h) ||
      Math.abs(o.x) > 100000 || Math.abs(o.y) > 100000 ||
      o.w < 1 || o.w > 10000 || o.h < 1 || o.h > 10000 || badPath(o)
    );
    if (badGeom)
      return res.json({ status: 'error', message: 'Map is corrupted: an object has an invalid position or size' });

    /* «Текстуры» (stamp с children) считаются вместе со своими фигурами —
       иначе пачкой маленьких текстур можно обойти лимит карты
       (см. flattenStamps в game.html: движок играет по развёрнутым объектам). */
    const effList = [];
    for (const o of list) {
      if (o && o.type === 'stamp' && Array.isArray(o.children)) { for (const ch of o.children) if (ch) effList.push(ch); }
      else effList.push(o);
    }
    const effCount = effList.length;
    if (effCount > OBJ_LIMIT)
      return res.json({
        status: 'error',
        message: 'The map has ' + effCount + ' objects. No more than ' + OBJ_LIMIT + ' allowed.'
      });

    // за новую карту платим монетами — иначе публиковали бы карту из
    // одного объекта ради награды. Владельцу порог не мешает: его карты
    // для показов, не для заработка.
    if (effCount < OBJ_MIN && !isOwnerName(u.name))
      return res.json({
        status: 'error',
        message: 'The map has ' + effCount + ' objects. At least ' + OBJ_MIN +
                 ' are required to publish.'
      });

    // текстом легче всего накрутить число объектов, не строя саму карту —
    // ограничиваем его долю, а не количество, чтобы большие карты могли
    // позволить себе больше подписей
    const textCount = effList.filter(o => o.type === 'text').length;
    if (textCount > 0 && textCount > Math.floor(effCount * TEXT_MAX_RATIO) && !isOwnerName(u.name))
      return res.json({
        status: 'error',
        message: textCount + ' of ' + effCount + ' objects are text — more than ' +
                 Math.round(TEXT_MAX_RATIO * 100) + '% of the map. Add more actual geometry.'
      });

    const coins = effList.filter(o => o.type === 'coin').length;
    // владельцу лимит монет не мешает: его карты для показов
    if (coins > COIN_LIMIT && !isOwnerName(u.name))
      return res.json({
        status: 'error',
        message: 'The map has ' + coins + ' coins. No more than ' + COIN_LIMIT +
                 ' allowed — remove the extra ones and try again.'
      });

    const bad = wrongForMode(list, mapType);
    if (bad.length)
      return res.json({
        status: 'error',
        message: 'These objects don\'t work in the «' + mapType + '» mode: ' +
                 bad.map(t => TOOL_RU[t] || t).join(', ') + '. Remove them from the map.'
      });

    const i = maps.findIndex(m => low(m.author) === low(u.name) && low(m.mapName) === low(mapName));

    // лимит считаем только для новых карт — обновлять свои можно свободно
    if (i === -1) {
      const used = publishedToday(u);
      if (used >= DAILY_LIMIT) {
        const mins = Math.ceil(publishWait(u) / 60000);
        const h = Math.floor(mins / 60), mn = mins % 60;
        return res.json({
          status: 'error',
          message: 'Daily limit of ' + DAILY_LIMIT + ' maps reached. You can publish the next one in '
                   + (h > 0 ? h + 'h ' + mn + 'm' : mn + 'm') + '.'
        });
      }
    }

    if (i !== -1) {
      if (!overwrite)
        return res.json({ status: 'exists', message: 'A map with this name already exists. Overwrite it?' });
      maps[i].mapData = mapData;
      maps[i].mapType = mapType;
      maps[i].date = Date.now();
      save();
      return res.json({ status: 'success', message: 'Map updated' });
    }

    maps.push({
      mapName, mapType, mapData,
      author: u.name, date: Date.now(), created: Date.now(),
      rating: 0, votes: {}, boostLikes: 0, boostDislikes: 0, inGameModes: []
    });
    save();

    // за новую карту начисляем монеты; при обновлении старой — нет,
    // иначе можно было бы перезаливать одну и ту же карту без конца
    let balance = u.coins || 0;
    if (acc && typeof acc.save === 'function') {
      u.coins = balance = balance + REWARD;
      countPublish(u);
      acc.save();
      if (typeof acc.logCoins === 'function') acc.logCoins(u.name, REWARD);
    }

    const left = DAILY_LIMIT - publishedToday(u);
    res.json({
      status: 'success',
      reward: REWARD,
      coins: balance,
      left: Math.max(0, left),
      limit: DAILY_LIMIT,
      message: 'Map published. +' + REWARD + ' coins  ·  left today: ' +
               Math.max(0, left) + ' of ' + DAILY_LIMIT
    });
  });

  /* Статус бана Maps Browser (фото IMG_3216): Maps Browser показывает
     по нему диалог «You have been banned from Maps Browser for 21 days
     for map spamming.» с кнопкой-признанием. */
  app.get('/maps/banStatus', (req, res) => {
    const ban = mapBanOf(getUser(req));
    res.json({ banned: !!ban, days: ban ? ban.days : 0, reason: ban ? ban.reason : '', until: ban ? ban.until : 0 });
  });

  app.get('/getUploadLimit', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ limit: DAILY_LIMIT, left: DAILY_LIMIT, reward: REWARD, guest: true });
    res.json({
      limit: DAILY_LIMIT, reward: REWARD, guest: false,
      left: Math.max(0, DAILY_LIMIT - publishedToday(u))
    });
  });

  // "author::mapName" в нижнем регистре — тот же составной ключ, которым
  // карта адресуется везде (у карт нет отдельного числового id)
  const favKey = (author, mapName) => low(author) + '::' + low(mapName);

  // ---------- список карт для Maps Browser ----------
  function list(req, res) {
    const me = getUser(req);
    const myFavs = me && Array.isArray(me.favoriteMaps) ? me.favoriteMaps : [];
    const mapType = String(req.query.mapType || '');
    const author = low(req.query.author || '');
    // поиск по названию карты (просят с 2020 года): подстрока без учёта регистра
    const mapName = low(String(req.query.name || '').slice(0, 60));
    const sortBy = String(req.query.sortBy || 'date');
    const favoritesOnly = req.query.favoritesOnly === '1';
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const per = 10;

    /* ---------- «Мои карты» с папками (идея с фото: вкладки папок) ----------
       mine=1 — только свои карты; folderId: '' — все мои, 'none' — без папки
       (вкладка Unsorted), иначе — конкретная папка. */
    const mine = req.query.mine === '1' && !!me;
    const folderId = String(req.query.folderId || '');
    const myFolders = mine && Array.isArray(me.mapFolders) ? me.mapFolders : [];
    const myFolderOf = (mine && me.mapFolderOf) || {};
    /* ---------- Турнирные карты (вкладка Tournament maps с фото) ---------- */
    const tView = req.query.tournament === '1';
    // владелец видит и скрытые, и неодобренные номинации; автор — свою скрытую
    const ownerView = !!(me && isOwnerName(me.name));

    let out = maps.slice();
    if (mapType) out = out.filter(m => m.mapType === mapType);
    if (author) out = out.filter(m => low(m.author).indexOf(author) !== -1);
    if (mapName) out = out.filter(m => low(m.mapName).indexOf(mapName) !== -1);
    if (favoritesOnly) out = out.filter(m => myFavs.indexOf(favKey(m.author, m.mapName)) !== -1);
    const category = String(req.query.category || '');
    if (category) out = out.filter(m => m.category === category);
    if (mine) {
      out = out.filter(m => low(m.author) === low(me.name));
      if (folderId === 'none') out = out.filter(m => !myFolderOf[favKey(m.author, m.mapName)]);
      else if (folderId) out = out.filter(m => myFolderOf[favKey(m.author, m.mapName)] === folderId);
    }
    if (tView) out = out.filter(m => m.tournament === 'approved' ||
                                    (ownerView && m.tournament === 'pending'));
    /* Exclude (владелец): карта спрятана из общего каталога, но не удалена —
       владелец видит её с пометкой, автор — во вкладке «Мои карты». */
    out = out.filter(m => !m.excluded || ownerView ||
                          (me && low(m.author) === low(me.name)));
    /* «Вперемешку»: порядок задаёт seed клиента, чтобы страницы не повторяли друг друга */
    const seed = String(req.query.seed || '').slice(0, 20);
    const mix = m => { let h = 2166136261; const k = seed + '|' + low(m.author) + '|' + low(m.mapName);
      for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619) >>> 0; return h; };
    const promoted = m => (m.promotedUntil || 0) > Date.now();

    out.sort((a, b) => {
      if (sortBy === 'random') return mix(a) - mix(b);
      // продвинутые карты — первыми в списке «новые»
      if (sortBy === 'date' && promoted(a) !== promoted(b)) return promoted(a) ? -1 : 1;
      if (sortBy === 'popular') return ((b.plays || 0) - (a.plays || 0)) || (b.date - a.date);
      if (sortBy === 'hot') return (weekPlays(b) - weekPlays(a)) || (b.date - a.date);
      if (sortBy === 'rating') return (b.rating - a.rating) || (b.date - a.date);
      if (sortBy === 'dislikes') return (tally(b).dislikes - tally(a).dislikes) || (b.date - a.date);
      if (sortBy === 'oldest') return a.date - b.date;
      return b.date - a.date;
    });

    const pages = Math.max(1, Math.ceil(out.length / per));
    const curPage = Math.min(page, pages);
    const slice = out.slice((curPage - 1) * per, curPage * per).map(m => {
      const t = tally(m);
      return {
        mapName: m.mapName, rating: t.rating, likes: t.likes, dislikes: t.dislikes,
        author: m.author, date: m.date, mapType: m.mapType,
        myVote: me ? ((m.votes || {})[low(me.name)] || 0) : 0,
        myFavorite: myFavs.indexOf(favKey(m.author, m.mapName)) !== -1,
        inGameModes: Array.isArray(m.inGameModes) ? m.inGameModes : [],
        commentCount: Array.isArray(m.comments) ? m.comments.length : 0,
        rankTiers: m.rankTiers || null,
        myMedal: medalOf(m, me),
        plays: m.plays || 0,
        category: m.category || '',
        promoted: promoted(m),
        copyable: (function () { try { return !!JSON.parse(m.mapData).copyable; } catch (e) { return false; } })(),
        preview: previewOf(m),
        record: Array.isArray(m.records) && m.records[0] ? { name: m.records[0].name, ms: m.records[0].ms } : null,
        /* состояние для управления картами: папка, скрытие, турнир (идеи с фото) */
        excluded: !!m.excluded,
        tournament: m.tournament || '',
        folderId: me ? (me.mapFolderOf || {})[favKey(m.author, m.mapName)] || '' : ''
      };
    });

    res.json({ page: String(curPage) + '/' + pages,
               pages, count: out.length, maps: slice,
               /* папки отдаём вместе со списком: вкладка «Мои карты»
                  перерисовывается тем же запросом (см. mapsBrowser.html) */
               myFolders: myFolders });
  }
  app.get('/getMaps', list);
  app.get('/getMapsForList', list);

  // ---------- категория карты (ставит автор) ----------
  app.post('/setMapCategory', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const m = find(req.body.author, req.body.mapName);
    if (!m) return res.json({ status: 'error', message: 'Map not found' });
    if (low(m.author) !== low(u.name) && !isOwnerName(u.name))
      return res.json({ status: 'error', message: 'Only the author can change this' });
    const c = String(req.body.category || '');
    if (c && CATEGORIES.indexOf(c) === -1) return res.json({ status: 'error', message: 'Unknown category' });
    if (c) m.category = c; else delete m.category;
    save();
    res.json({ status: 'success', category: m.category || '' });
  });

  // ---------- продвижение карты за монеты: сутки первой в «новых» ----------
  app.post('/promoteMap', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const m = find(req.body.author, req.body.mapName);
    if (!m) return res.json({ status: 'error', message: 'Map not found' });
    if (low(m.author) !== low(u.name)) return res.json({ status: 'error', message: 'You can only promote your own maps' });
    if ((u.coins || 0) < PROMO_PRICE) return res.json({ status: 'error', message: 'You need ' + (PROMO_PRICE - (u.coins || 0)) + ' more coins' });
    u.coins -= PROMO_PRICE;
    m.promotedUntil = Math.max(Date.now(), m.promotedUntil || 0) + PROMO_MS;
    save();
    if (acc && typeof acc.save === 'function') acc.save();
    res.json({ status: 'success', coins: u.coins, until: m.promotedUntil });
  });

  // ---------- подборка недели: 5 гоночных карт, за все — награда ----------
  function weekKey(t) {
    const d = new Date(t || Date.now()); const wd = (d.getUTCDay() + 6) % 7;
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - wd)).toISOString().slice(0, 10);
  }
  function weekPack() {
    const pool = rawPool('race').filter(m => !m.showcase)
      .sort((a, b) => low(a.author + a.mapName) < low(b.author + b.mapName) ? -1 : 1);
    const wk = weekKey(), out = [];
    let h = 0;
    for (let i = 0; i < wk.length; i++) h = (h * 31 + wk.charCodeAt(i)) >>> 0;
    while (pool.length && out.length < PACK_SIZE) {
      h = (Math.imul(h, 1103515245) + 12345) >>> 0;
      out.push(pool.splice(h % pool.length, 1)[0]);
    }
    return out;
  }
  function packState(u) {
    const list = weekPack().map(m => ({ author: m.author, mapName: m.mapName,
      done: !!(u && u.rcBest && u.rcBest[m.author + '|' + m.mapName] > 0) }));
    return { week: weekKey(), maps: list, reward: PACK_REWARD,
             claimed: !!(u && u.packWeek === weekKey()), signed: !!u };
  }
  app.get('/mapPack', (req, res) => res.json(packState(getUser(req))));
  app.post('/mapPack/claim', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const st = packState(u);
    if (st.claimed) return res.json({ status: 'error', message: 'Already claimed this week' });
    if (!st.maps.length || st.maps.some(x => !x.done)) return res.json({ status: 'error', message: 'Finish every map of the pack first' });
    u.packWeek = st.week;
    u.coins = (u.coins || 0) + PACK_REWARD;
    if (acc && typeof acc.save === 'function') acc.save();
    if (acc && typeof acc.logCoins === 'function') acc.logCoins(u.name, PACK_REWARD);
    res.json({ status: 'success', coins: u.coins, reward: PACK_REWARD });
  });

  // ---------- подписка на автора карт ----------
  app.get('/follow/state', (req, res) => {
    const u = getUser(req);
    res.json({ on: !!(u && Array.isArray(u.follows) && u.follows.some(n => low(n) === low(req.query.name))) });
  });
  app.post('/follow', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const name = String(req.body.name || '').trim().slice(0, 40);
    if (!name || low(name) === low(u.name)) return res.json({ status: 'error', message: 'Bad name' });
    if (!Array.isArray(u.follows)) u.follows = [];
    u.follows = u.follows.filter(n => low(n) !== low(name));
    const on = req.body.on === '1';
    if (on) { if (u.follows.length >= 200) return res.json({ status: 'error', message: 'Too many' }); u.follows.push(name); }
    if (!u.mapsSeenAt) u.mapsSeenAt = Date.now();
    acc.save();
    res.json({ status: 'success', on });
  });
  /* ---------- жалоба на карту (идея «report map»): владелец видит список в своей панели ---------- */
  app.post('/reportMap', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const m = find(req.body.author, req.body.mapName);
    if (!m) return res.json({ status: 'error', message: 'No such map' });
    if (!Array.isArray(m.reports)) m.reports = [];
    if (m.reports.some(r => low(r.by) === low(u.name))) return res.json({ status: 'success', message: 'Already reported' });
    m.reports.push({ by: u.name, why: cleanText(req.body.why, 200) || '', at: Date.now() });
    if (m.reports.length > 50) m.reports = m.reports.slice(-50);
    save();
    res.json({ status: 'success', message: 'Thanks, the owner will look at it' });
  });
  app.get('/owner/mapReports', (req, res) => {
    if (!acc.isOwner(getUser(req))) return res.json([]);
    res.json(maps.filter(m => Array.isArray(m.reports) && m.reports.length)
      .map(m => ({ author: m.author, mapName: m.mapName, reports: m.reports })));
  });

  // ---------- рекорды карты и карта дня ----------
  app.get('/getMapRecords', (req, res) => {
    const m = find(req.query.author, req.query.mapName);
    res.json({ records: m && Array.isArray(m.records) ? m.records.map(r => ({ name: r.name, ms: r.ms })) : [], plays: m ? m.plays || 0 : 0 });
  });
  /* Рекорды одного игрока на все его карты (идея GreenMatter: «в профиле
     видеть статистику времени прохождения для каждой карты»): сканируем
     топ-10 каждой карты на упоминание ника — список в памяти, так что это
     дёшево. Отдаём по возрастанию времени (лучшие — сверху). */
  app.get('/getPlayerRecords', (req, res) => {
    const who = low(req.query.name);
    if (!who) return res.json({ list: [] });
    const list = [];
    for (const m of allMaps()) {
      if (!Array.isArray(m.records)) continue;
      const r = m.records.find(x => low(x.name) === who);
      if (r) list.push({ author: m.author, mapName: m.mapName, ms: r.ms, at: r.at || 0, place: m.records.indexOf(r) + 1 });
    }
    list.sort((a, b) => a.ms - b.ms);
    res.json({ list: list.slice(0, 50) });
  });
  app.get('/getDailyMap', (req, res) => {
    const m = dailyMap();
    const u = getUser(req);
    res.json(m ? { author: m.author, mapName: m.mapName, date: dayKey(), done: !!(u && u.dailyDone === dayKey()), streak: u ? u.dailyStreak || 0 : 0 } : null);
  });

  // ---------- «Daily map»: три коробки с вопросом (фото-идея IMG_3189) ----------
  // GET — сегодняшняя тройка и, если игрок уже выбирал, его коробка.
  // POST — выбор коробки: номер запоминается на сутки, коробка открывается.
  app.get('/getDailyTrio', (req, res) => {
    const u = getUser(req);
    const day = dayKey();
    const trio = dailyTrio().map(m => ({ author: m.author, mapName: m.mapName, mapType: m.mapType }));
    const pick = u && u.dailyTrioPick && u.dailyTrioPick.day === day ? u.dailyTrioPick.index : -1;
    res.json({ date: day, trio: trio, pick: pick, pickMap: (pick >= 0 && trio[pick]) ? trio[pick] : null });
  });
  app.post('/pickDailyTrio', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const day = dayKey();
    const trio = dailyTrio();
    const i = parseInt(req.body.index, 10);
    if (!(i >= 0 && i < Math.min(3, trio.length))) return res.json({ status: 'error', message: 'No such box' });
    u.dailyTrioPick = { day: day, index: i };
    if (acc && typeof acc.save === 'function') acc.save();
    const m = trio[i];
    res.json({ status: 'success', pick: i, map: m ? { author: m.author, mapName: m.mapName, mapType: m.mapType } : null });
  });

  // ---------- данные карты ----------
  app.get('/getMapData', (req, res) => {
    const m = maps.find(x => low(x.author) === low(req.query.author) &&
                             low(x.mapName) === low(req.query.mapName));
    res.json(m ? m.mapData : '');
  });

  // ---------- случайная карта режима ----------
  app.get('/getRandomMap', (req, res) => {
    const m = randomFor(req.query.mapType, req.query.not);
    if (!m) return res.json(null);
    res.json({ mapName: m.mapName, author: m.author, mapType: m.mapType, mapData: m.mapData });
  });

  // ---------- оценка ----------
  app.post('/uploadVote', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const m = maps.find(x => low(x.author) === low(req.body.author) &&
                             low(x.mapName) === low(req.body.mapName));
    if (!m) return res.json({ status: 'error', message: 'Map not found' });
    if (low(m.author) === low(u.name))
      return res.json({ status: 'error', message: 'You can\'t vote on your own map' });
    // мусор в запросе не должен молча превращаться в дизлайк
    const raw = parseInt(req.body.vote, 10);
    if (!(raw === 1 || raw === -1))
      return res.json({ status: 'error', message: 'Unknown vote value' });
    const v = raw;
    m.votes = m.votes || {};
    /* Квест «оцени 10 карт» засчитываем только за ПЕРВУЮ оценку карты.
       Раньше засчитывалась любая смена мнения, а лайк/дизлайк на одной и
       той же карте меняются как угодно часто — весь квест закрывался
       десятью кликами по одной кнопке, не открыв ни одной карты. */
    const fresh = m.votes[low(u.name)] === undefined;
    // повторный клик по той же кнопке снимает оценку
    if (m.votes[low(u.name)] === v) delete m.votes[low(u.name)];
    else {
      m.votes[low(u.name)] = v;
      if (fresh) require('./quests.js').track(u.name, 'map_vote');
      // монета автору за первый лайк каждого игрока (не больше LIKE_COIN_DAY в сутки)
      if (v === 1 && !m.showcase && !(m.likeCoined || {})[low(u.name)] && acc && typeof acc.getDb === 'function') {
        m.likeCoined = m.likeCoined || {}; m.likeCoined[low(u.name)] = 1;
        const au = acc.getDb().users[acc.key(m.author)];
        if (au) {
          const d = dayKey();
          if (au.likeCoinDay !== d) { au.likeCoinDay = d; au.likeCoinN = 0; }
          if (au.likeCoinN < LIKE_COIN_DAY) {
            au.likeCoinN++; au.coins = (au.coins || 0) + 1;
            acc.save(); if (typeof acc.logCoins === 'function') acc.logCoins(au.name, 1);
          }
        }
      }
    }
    const t = retally(m);
    save();
    res.json({ status: 'success', rating: t.rating, likes: t.likes, dislikes: t.dislikes,
               myVote: m.votes[low(u.name)] || 0 });
  });

  // ---------- кто лайкнул карту (#1311) ----------
  app.get('/map/likes', (req, res) => {
    const m = maps.find(x => low(x.author) === low(req.query.author) &&
                             low(x.mapName) === low(req.query.mapName));
    if (!m) return res.json({ status: 'error', message: 'Map not found' });
    const votes = m.votes || {};
    const likedBy = Object.keys(votes).filter(k => votes[k] > 0).slice(0, 100);
    const dislikedBy = Object.keys(votes).filter(k => votes[k] < 0).slice(0, 100);
    res.json({ status: 'success', likedBy, dislikedBy, likes: likedBy.length, dislikes: dislikedBy.length });
  });

  // ---------- комментарии под картой ----------
  const COMMENT_MAX = 300;
  const COMMENT_COOLDOWN_MS = 8000;   // не чаще раза в 8 секунд с одного аккаунта
  const COMMENTS_PER_MAP_CAP = 200;   // старые обрезаем, чтобы maps.json не пух
  const lastCommentAt = {};           // login (lower-case) -> timestamp, только в памяти

  function findMap(author, mapName) {
    return maps.find(x => low(x.author) === low(author) && low(x.mapName) === low(mapName));
  }
  function canModerateComment(u, m, c) {
    return low(u.name) === low(c.author) || low(u.name) === low(m.author) || isOwnerName(u.name);
  }

  app.get('/getMapComments', (req, res) => {
    const m = findMap(req.query.author, req.query.mapName);
    if (!m) return res.json({ comments: [] });
    const u = getUser(req);
    const list = (m.comments || []).map(c => ({
      id: c.id, author: c.author, text: c.text, date: c.date,
      canDelete: !!u && canModerateComment(u, m, c)
    }));
    res.json({ comments: list });
  });

  app.post('/addMapComment', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const m = findMap(req.body.author, req.body.mapName);
    if (!m) return res.json({ status: 'error', message: 'Map not found' });
    const text = cleanText(req.body.text, COMMENT_MAX).trim();
    if (!text) return res.json({ status: 'error', message: 'Comment is empty' });
    const key = low(u.name);
    const now = Date.now();
    if (lastCommentAt[key] && now - lastCommentAt[key] < COMMENT_COOLDOWN_MS)
      return res.json({ status: 'error', message: 'Slow down a bit before commenting again' });
    lastCommentAt[key] = now;
    if (!Array.isArray(m.comments)) m.comments = [];
    const comment = { id: now + '_' + Math.random().toString(36).slice(2, 8), author: u.name, text, date: now };
    m.comments.push(comment);
    if (m.comments.length > COMMENTS_PER_MAP_CAP) m.comments.splice(0, m.comments.length - COMMENTS_PER_MAP_CAP);
    save();
    res.json({ status: 'success', comment: { id: comment.id, author: comment.author, text: comment.text, date: comment.date, canDelete: true } });
  });

  app.post('/deleteMapComment', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const m = findMap(req.body.author, req.body.mapName);
    if (!m || !Array.isArray(m.comments)) return res.json({ status: 'error', message: 'Not found' });
    const i = m.comments.findIndex(c => c.id === req.body.id);
    if (i === -1) return res.json({ status: 'error', message: 'Not found' });
    if (!canModerateComment(u, m, m.comments[i])) return res.json({ status: 'error', message: 'Not allowed' });
    m.comments.splice(i, 1);
    save();
    res.json({ status: 'success' });
  });

  /* Избранное — личный список игрока, а не свойство карты (в отличие от
     оценок): держим его на аккаунте (u.favoriteMaps), как friends/incoming/
     outgoing в accounts.js, а не на самой карте — так «мои избранные»
     не требует сканировать все карты в поиске своего имени. */
  app.post('/mapFavorite', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const m = maps.find(x => low(x.author) === low(req.body.author) &&
                             low(x.mapName) === low(req.body.mapName));
    if (!m) return res.json({ status: 'error', message: 'Map not found' });
    const key = favKey(m.author, m.mapName);
    u.favoriteMaps = Array.isArray(u.favoriteMaps) ? u.favoriteMaps : [];
    const i = u.favoriteMaps.indexOf(key);
    if (i !== -1) u.favoriteMaps.splice(i, 1);
    else u.favoriteMaps.push(key);
    if (acc && typeof acc.save === 'function') acc.save();
    res.json({ status: 'success', myFavorite: i === -1 });
  });

  /* Папки для своих карт — только у автора, живут на его же аккаунте,
     тем же приёмом, что и избранное: u.mapFolders — список {id,name,color},
     u.mapFolderOf — favKey карты -> id папки. Смотреть чужие папки
     (вкладка «Карты» в профиле) может кто угодно, редактировать — только
     сам владелец профиля (через getUser(req), не через ?name=). */
  const HEX_COLOR = /^#[0-9a-f]{6}$/i;
  function findAccount(name) {
    if (!acc || typeof acc.getDb !== 'function' || typeof acc.key !== 'function') return null;
    return acc.getDb().users[acc.key(name)] || null;
  }

  app.get('/mapFolders', (req, res) => {
    const u = findAccount(req.query.name);
    const folders = (u && Array.isArray(u.mapFolders)) ? u.mapFolders : [];
    const of = (u && u.mapFolderOf) || {};
    res.json({ folders, mapFolderOf: of });
  });

  app.post('/mapFolders/create', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const name = String(req.body.name || '').trim().slice(0, 30);
    if (!name) return res.json({ status: 'error', message: 'Name required' });
    const color = HEX_COLOR.test(req.body.color) ? req.body.color : '#000000';
    u.mapFolders = Array.isArray(u.mapFolders) ? u.mapFolders : [];
    if (u.mapFolders.length >= 30) return res.json({ status: 'error', message: 'Too many folders' });
    const id = String(u.mapFolders.reduce((mx, f) => Math.max(mx, parseInt(f.id, 10) || 0), 0) + 1);
    const folder = { id, name, color };
    u.mapFolders.push(folder);
    if (acc && typeof acc.save === 'function') acc.save();
    res.json({ status: 'success', folder });
  });

  app.post('/mapFolders/edit', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const id = String(req.body.id || '');
    const f = (Array.isArray(u.mapFolders) ? u.mapFolders : []).find(x => x.id === id);
    if (!f) return res.json({ status: 'error', message: 'Folder not found' });
    if (req.body.name !== undefined) {
      const name = String(req.body.name || '').trim().slice(0, 30);
      if (!name) return res.json({ status: 'error', message: 'Name required' });
      f.name = name;
    }
    if (req.body.color !== undefined) {
      if (!HEX_COLOR.test(req.body.color)) return res.json({ status: 'error', message: 'Bad color' });
      f.color = req.body.color;
    }
    if (acc && typeof acc.save === 'function') acc.save();
    res.json({ status: 'success', folder: f });
  });

  app.post('/mapFolders/delete', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const id = String(req.body.id || '');
    u.mapFolders = (Array.isArray(u.mapFolders) ? u.mapFolders : []).filter(f => f.id !== id);
    // карты из удалённой папки не трогаем — становятся «без папки»
    const of = u.mapFolderOf || {};
    Object.keys(of).forEach(k => { if (of[k] === id) delete of[k]; });
    u.mapFolderOf = of;
    if (acc && typeof acc.save === 'function') acc.save();
    res.json({ status: 'success' });
  });

  // пустой/отсутствующий folderId — убрать карту из любой папки
  app.post('/mapFolders/assign', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const m = maps.find(x => low(x.author) === low(u.name) && low(x.mapName) === low(req.body.mapName));
    if (!m) return res.json({ status: 'error', message: 'Map not found' });
    const key = favKey(m.author, m.mapName);
    const folderId = String(req.body.folderId || '');
    u.mapFolderOf = u.mapFolderOf || {};
    if (folderId) {
      const exists = (Array.isArray(u.mapFolders) ? u.mapFolders : []).some(f => f.id === folderId);
      if (!exists) return res.json({ status: 'error', message: 'Folder not found' });
      u.mapFolderOf[key] = folderId;
    } else {
      delete u.mapFolderOf[key];
    }
    if (acc && typeof acc.save === 'function') acc.save();
    res.json({ status: 'success' });
  });

  // ---------- Exclude (идея с фото: кнопка Exclude рядом с Remove) ----------
  /* Владелец прячет карту из общего каталога, НЕ удаляя её: автор видит свою
     карту с пометкой «Hidden» и может исправить и перезалить, а владелец в
     любой момент вернуть её кнопкой Restore. */
  app.post('/maps/exclude', (req, res) => {
    const u = getUser(req);
    if (!u || !isOwnerName(u.name))
      return res.json({ status: 'error', message: 'Not available' });
    const m = find(req.body.author, req.body.mapName);
    if (!m) return res.json({ status: 'error', message: 'Map not found' });
    const on = req.body.on === '1' || req.body.on === 'true';
    if (on) m.excluded = true; else delete m.excluded;
    save();
    res.json({ status: 'success', excluded: !!m.excluded });
  });

  // ---------- Турнирные карты (вкладка «Tournament maps» с галочкой и крестиком, с фото) ----------
  /* Игрок номинирует СВОЮ карту: она попадает в очередь на рассмотрение
     (tournament: 'pending'). Владелец в Maps Browser на вкладке Tournament
     видит очередь и решает: галочка — одобрить (карта получает трофей и видна
     всем во вкладке Tournament), крестик — отклонить (метка снимается). */
  app.post('/maps/tournament/nominate', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const m = find(u.name, req.body.mapName);
    if (!m) return res.json({ status: 'error', message: 'Map not found' });
    if (m.tournament) return res.json({ status: 'success', tournament: m.tournament });
    m.tournament = 'pending';
    save();
    res.json({ status: 'success', tournament: 'pending' });
  });

  // автор снимает свою ещё не одобренную номинацию
  app.post('/maps/tournament/withdraw', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const m = find(u.name, req.body.mapName);
    if (!m) return res.json({ status: 'error', message: 'Map not found' });
    if (m.tournament === 'approved')
      return res.json({ status: 'error', message: 'Approved by the owner — ask them to remove it' });
    delete m.tournament;
    save();
    res.json({ status: 'success' });
  });

  // решение владельца: ok=1 — одобрить, иначе — отклонить/убрать из турнира
  app.post('/maps/tournament/review', (req, res) => {
    const u = getUser(req);
    if (!u || !isOwnerName(u.name))
      return res.json({ status: 'error', message: 'Not available' });
    const m = find(req.body.author, req.body.mapName);
    if (!m) return res.json({ status: 'error', message: 'Map not found' });
    const ok = req.body.ok === '1' || req.body.ok === 'true';
    if (ok) m.tournament = 'approved'; else delete m.tournament;
    save();
    res.json({ status: 'success', tournament: m.tournament || '' });
  });

  // ---------- удаление ----------
  function remove(author, mapName) {
    const i = maps.findIndex(x => low(x.author) === low(author) && low(x.mapName) === low(mapName));
    if (i === -1) return false;
    maps.splice(i, 1);
    save();
    return true;
  }
  // свою карту удаляет автор (вкладка «Карты» в профиле),
  // чужую — только владелец сайта
  function canDelete(u, author) {
    if (!u) return false;
    if (low(u.name) === low(author)) return true;
    return isOwnerName(u.name);
  }

  app.post('/removeMap', (req, res) => {
    const u = getUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const author = String(req.body.author || u.name);
    if (!canDelete(u, author))
      return res.json({ status: 'error', message: 'You can only delete your own maps' });
    res.json({ status: remove(author, req.body.mapName) ? 'success' : 'error' });
  });

  app.post('/map/disable', (req, res) => {
    const u = getUser(req);
    if (!canDelete(u, req.body.author_name))
      return res.json({ status: 'error', message: 'You can only delete your own maps' });
    res.json({ status: remove(req.body.author_name, req.body.map_name) ? 'success' : 'error' });
  });

  // отдельный вход для владельца: удалить любую карту из Maps Browser
  app.post('/owner/removeMap', (req, res) => {
    const u = getUser(req);
    if (!u || !isOwnerName(u.name))
      return res.json({ status: 'error', message: 'Not available' });
    const author = String(req.body.author || '').trim();
    const mapName = String(req.body.mapName || '').trim();
    if (!remove(author, mapName))
      return res.json({ status: 'error', message: 'Map not found' });
    res.json({ status: 'success', message: '«' + mapName + '» deleted' });
  });

  // текущие пороги карты — подгрузить форму в owner.js перед правкой
  app.get('/owner/getMapRankTiers', (req, res) => {
    const u = getUser(req);
    if (!u || !isOwnerName(u.name))
      return res.json({ status: 'error', message: 'Not available' });
    const m = maps.find(x => low(x.author) === low(req.query.author) && low(x.mapName) === low(req.query.mapName));
    if (!m) return res.json({ status: 'error', message: 'Map not found' });
    res.json({ status: 'success', mapType: m.mapType, rankTiers: m.rankTiers || null });
  });

  /* Медали за время на карте (см. ranks.js — это добавка к общей формуле
     ранга, не отдельный ранг). Задаёт ТОЛЬКО владелец сайта, своей
     панелью в Maps Browser (см. owner.js): лестница порогов "буква ->
     время в мс", своя для Race (finishMs) и своя для каждой роли в
     Hide and Seek (hider — дольше лучше, seeker — быстрее лучше). Пустой
     объект/null тиров для режима карты снимает медали с этой карты. */
  app.post('/owner/setMapRankTiers', (req, res) => {
    const u = getUser(req);
    if (!u || !isOwnerName(u.name))
      return res.json({ status: 'error', message: 'Not available' });
    const author = String(req.body.author || '').trim();
    const mapName = String(req.body.mapName || '').trim();
    const m = maps.find(x => low(x.author) === low(author) && low(x.mapName) === low(mapName));
    if (!m) return res.json({ status: 'error', message: 'Map not found' });

    let raw;
    try { raw = JSON.parse(String(req.body.tiers || 'null')); }
    catch (e) { return res.json({ status: 'error', message: 'Bad tiers JSON' }); }
    const parsed = parseRankTiers(raw, m.mapType);
    if (parsed === false)
      return res.json({ status: 'error', message: 'Bad tiers: use rank letters S/A+/A/B+/B/C+/C and times in seconds' });

    m.rankTiers = parsed;   // null — медали с карты снова сняты
    save();
    res.json({ status: 'success', rankTiers: m.rankTiers });
  });

  // ---------- карты игрока (вкладка Maps в профиле) ----------
  app.get('/userMaps', (req, res) => {
    const mine = maps.filter(m => low(m.author) === low(req.query.name));
    const owner = findAccount(req.query.name);
    const folderOf = (owner && owner.mapFolderOf) || {};
    res.json({ count: mine.length, maps: mine.map(m => {
      const t = tally(m);
      return { mapName: m.mapName, mapType: m.mapType, rating: t.rating,
               likes: t.likes, dislikes: t.dislikes, date: m.date, inGame: !!m.inGame,
               folderId: folderOf[favKey(m.author, m.mapName)] || '' };
    }) });
  });
}

// ---------- доступ для инструментов владельца ----------
/* ---------- счётчик игр, рекорды и карта дня (идеи игроков) ----------
   plays — сколько раундов сыграно на карте всего; playDays — по дням за последние 2 недели
   (для сортировки «Горячие»); records — 10 лучших времён гонки, по одному на игрока. */
const dayKey = t => new Date(t || Date.now()).toISOString().slice(0, 10);
function countPlay(author, mapName) {
  const m = find(author, mapName);
  if (!m) return;
  m.plays = (m.plays || 0) + 1;
  const d = dayKey();
  if (!m.playDays || typeof m.playDays !== 'object') m.playDays = {};
  m.playDays[d] = (m.playDays[d] || 0) + 1;
  const keep = dayKey(Date.now() - 14 * 864e5);
  Object.keys(m.playDays).forEach(k => { if (k < keep) delete m.playDays[k]; });
  save();
}
function weekPlays(m) {
  if (!m.playDays) return 0;
  const from = dayKey(Date.now() - 7 * 864e5);
  let n = 0;
  Object.keys(m.playDays).forEach(k => { if (k >= from) n += m.playDays[k] || 0; });
  return n;
}
/* Адаптивная сложность гонки (идея игроков): сколько стартовало и дошло до финиша на карте —
   по этой доле подбираем следующую карту полегче или посложнее (см. raceStartLobby). */
function raceStat(author, mapName, starts, fins) {
  const m = find(author, mapName);
  if (!m || !(starts > 0)) return;
  m.raceStarts = (m.raceStarts || 0) + starts;
  m.raceFins = (m.raceFins || 0) + Math.min(starts, fins || 0);
  save();
}
function finishRate(m) { return m && m.raceStarts >= 3 ? (m.raceFins || 0) / m.raceStarts : null; }
function addRecord(author, mapName, name, ms) {
  const m = find(author, mapName);
  if (!m || !(ms > 0) || !name) return null;
  const list = Array.isArray(m.records) ? m.records : [];
  const i = list.findIndex(r => low(r.name) === low(name));
  if (i !== -1 && list[i].ms <= ms) return null;
  if (i !== -1) list.splice(i, 1);
  list.push({ name: String(name), ms: Math.round(ms), at: Date.now() });
  list.sort((a, b) => a.ms - b.ms);
  m.records = list.slice(0, 10);
  save();
  const place = m.records.findIndex(r => low(r.name) === low(name));
  return place === -1 ? null : place + 1;
}
/* Карта дня — одна гоночная карта на сутки для всех: из карт гонки в игре, по дате. Играется
   в своей комнате race:daily (см. raceStartLobby в server.js); первый финиш за день — бонус. */
function dailyMap(t) {
  const pool = rawPool('race').filter(m => !m.showcase).sort((a, b) => low(a.author + a.mapName) < low(b.author + b.mapName) ? -1 : 1);
  if (!pool.length) return null;
  const d = dayKey(t);
  let h = 0;
  for (let i = 0; i < d.length; i++) h = (h * 31 + d.charCodeAt(i)) >>> 0;
  return pool[h % pool.length];
}
function find(author, mapName) {
  return maps.find(x => low(x.author) === low(author) && low(x.mapName) === low(mapName));
}
/* Тройка «Daily map» (фото-идея IMG_3189: три коробки «?» и кнопка
   «Take your pick!»): три РАЗНЫЕ карты на сутки, одинаковые для всех.
   Выбор детерминированный, по дате, — как у карты дня выше, поэтому
   игроки в песочнице и на сервере видят одну и ту же тройку. */
function dailyTrio(t) {
  const pool = maps.filter(m => !m.showcase && (m.mapType === 'race' || m.mapType === 'hideAndSeek'))
    .sort((a, b) => (low(a.author + a.mapName) < low(b.author + b.mapName) ? -1 : 1));
  if (pool.length < 3) return [];
  const s = dayKey(t);
  const used = {};
  const out = [];
  for (let i = 0; i < 3; i++) {
    let h = 7;
    const seed = s + '#' + i;
    for (let j = 0; j < seed.length; j++) h = (h * 31 + seed.charCodeAt(j)) >>> 0;
    let idx = h % pool.length, tries = 0;
    while (used[idx] && tries < pool.length) { idx = (idx + 1) % pool.length; tries++; }
    used[idx] = 1;
    out.push(pool[idx]);
  }
  return out;
}
// копия списка карт — для ranks.js (см. build(): только оттуда и собираются
// rankTiers всех карт сразу, по одному циклу на пересчёт, а не по карте)
function allMaps() {
  return maps.slice();
}
/* Владелец задаёт ИТОГОВОЕ число лайков и дизлайков, а не прибавку.
   Считаем, сколько живых голосов уже есть, и подгоняем поправку так,
   чтобы на карточке вышло ровно запрошенное. Новые голоса игроков
   после этого продолжают учитываться поверх. */
function setBoost(author, mapName, likes, dislikes) {
  const m = find(author, mapName);
  if (!m) return null;

  const votes = Object.values(m.votes || {});
  const realUp = votes.filter(v => v > 0).length;
  const realDown = votes.filter(v => v < 0).length;

  if (likes !== null && likes !== undefined && likes !== '')
    m.boostLikes = Math.max(0, parseInt(likes) || 0) - realUp;
  if (dislikes !== null && dislikes !== undefined && dislikes !== '')
    m.boostDislikes = Math.max(0, parseInt(dislikes) || 0) - realDown;

  const t = retally(m);
  save();
  return t;
}
// добавить/убрать карту в конкретном игровом режиме
function setInGame(author, mapName, mode, on) {
  const m = find(author, mapName);
  if (!m) return null;
  if (MODES.indexOf(mode) === -1) return { bad: true };

  m.inGameModes = Array.isArray(m.inGameModes) ? m.inGameModes : [];
  const i = m.inGameModes.indexOf(mode);
  if (on && i === -1) m.inGameModes.push(mode);
  if (!on && i !== -1) m.inGameModes.splice(i, 1);
  save();
  return {
    modes: m.inGameModes.slice(), mode, on: !!on,
    mapName: m.mapName, author: m.author, mapType: m.mapType
  };
}
function inGameList() {
  return maps.filter(m => Array.isArray(m.inGameModes) && m.inGameModes.length)
             .map(m => ({ mapName: m.mapName, author: m.author,
                          mapType: m.mapType, modes: m.inGameModes.slice() }));
}

/* Карты друзей, опубликованные после того, как игрок в последний раз
   открывал Maps Browser (см. notifications.js). Метка времени лежит на
   аккаунте, а не список «прочитанных карт»: карты только добавляются,
   поэтому одного числа хватает, и оно не растёт с ростом каталога. */
function newFromFriends(user) {
  const out = { count: 0, authors: [], newest: 0 };
  const follows = user && Array.isArray(user.follows) ? user.follows : [];
  if (!user || ((!Array.isArray(user.friends) || !user.friends.length) && !follows.length)) return out;
  const since = Number(user.mapsSeenAt) || 0;
  // ни разу не открывал Maps Browser — не заваливаем его всем каталогом
  if (!since) return out;
  // друзья и авторы, на которых подписан (см. /follow) — новые карты обоих приходят в шапку
  const friends = new Set((Array.isArray(user.friends) ? user.friends : []).map(low).concat(follows.map(low)));
  for (const m of maps) {
    if (!(m.date > since) || !friends.has(low(m.author))) continue;
    out.count++;
    if (out.authors.indexOf(m.author) === -1) out.authors.push(m.author);
    if (m.date > out.newest) out.newest = m.date;
  }
  return out;
}

module.exports = { raceStat, finishRate, CATEGORIES, PROMO_PRICE, countPlay, addRecord, dailyMap, dailyTrio, dayKey, register, reload: load, MODES, FAMILY, familyOf, COIN_LIMIT, OBJ_LIMIT, OBJ_MIN, TEXT_MAX_RATIO, REWARD, TOOL_MODES, find, allMaps, setBoost, setInGame, inGameList, tally, newFromFriends, randomFor, candidatesFor, renameAuthor };

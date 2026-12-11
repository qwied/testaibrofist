// ====== Новости, монеты, таблица лидеров и инструменты владельца ======
const fs = require('fs');
const path = require('path');
const { atomicWriteFileSync } = require('./fsAtomic.js');

const DATA_DIR = path.join(__dirname, 'data');
const LOGS_FILE = path.join(DATA_DIR, 'logs.json');
const IMG_DIR = path.join(DATA_DIR, 'logimg');
const GEO_FILE = path.join(DATA_DIR, 'geoStats.json');

/* Картинки новостей.
   Файл лежит на диске, в logs.json попадает только адрес и размеры —
   так лента остаётся лёгкой, а браузер заранее знает пропорции и не
   дёргает вёрстку, пока картинка грузится. */
const IMG_MAX_BYTES = 12 * 1024 * 1024;   // 12 МБ на картинку
const IMG_PER_LOG = 8;                    // столько картинок на одну новость
const IMG_URL = '/logimg/';

// тип берём из самих байтов: расширение и заголовок клиента могут врать
const SIGNS = [
  { ext: 'png',  mime: 'image/png',  test: b => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47 },
  { ext: 'jpg',  mime: 'image/jpeg', test: b => b.length > 3 && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF },
  { ext: 'gif',  mime: 'image/gif',  test: b => b.slice(0, 6).toString('latin1').indexOf('GIF8') === 0 },
  { ext: 'webp', mime: 'image/webp', test: b => b.length > 12 && b.slice(0, 4).toString('latin1') === 'RIFF' && b.slice(8, 12).toString('latin1') === 'WEBP' },
  { ext: 'bmp',  mime: 'image/bmp',  test: b => b.length > 2 && b[0] === 0x42 && b[1] === 0x4D },
  { ext: 'avif', mime: 'image/avif', test: b => b.length > 12 && b.slice(4, 8).toString('latin1') === 'ftyp' && /avif|avis/.test(b.slice(8, 12).toString('latin1')) },
  { ext: 'svg',  mime: 'image/svg+xml', test: b => /^\s*(<\?xml[\s\S]{0,200}?)?<svg[\s>]/i.test(b.slice(0, 400).toString('utf8')) }
];

function sniff(buf) {
  for (let i = 0; i < SIGNS.length; i++) if (SIGNS[i].test(buf)) return SIGNS[i];
  return null;
}

// "data:image/png;base64,...." -> буфер
function decodeImage(raw) {
  const m = /^data:([\w/+.-]+);base64,([\s\S]+)$/.exec(String(raw || '').trim());
  if (!m) return { bad: 'File cannot be read' };
  let buf;
  try { buf = Buffer.from(m[2], 'base64'); }
  catch (e) { return { bad: 'File cannot be read' }; }
  if (!buf.length) return { bad: 'File is empty' };
  if (buf.length > IMG_MAX_BYTES)
    return { bad: 'Image is larger than ' + Math.round(IMG_MAX_BYTES / 1048576) + ' MB' };
  const s = sniff(buf);
  if (!s) return { bad: 'This is not an image' };
  return { buf, ext: s.ext, mime: s.mime };
}

// только собственные файлы: чужой адрес в ленту не попадёт
const IMG_NAME = /^[a-z0-9]{6,40}\.(png|jpg|gif|webp|bmp|avif|svg)$/;
function imgFile(url) {
  const u = String(url || '').trim();
  if (u.indexOf(IMG_URL) !== 0) return null;
  const name = u.slice(IMG_URL.length);
  if (!IMG_NAME.test(name)) return null;
  return { name, file: path.join(IMG_DIR, name) };
}

function saveImage(buf, ext) {
  const name = Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + '.' + ext;
  fs.mkdirSync(IMG_DIR, { recursive: true });
  atomicWriteFileSync(path.join(IMG_DIR, name), buf);
  return IMG_URL + name;
}

let logs = [];

/* Временная диагностика (не постоянная аналитика): откуда реально заходят
   игроки, чтобы один раз выбрать датацентр под реальный пинг, а не
   наугад. Храним ТОЛЬКО счётчик подключений по странам — ни IP, ни
   что-либо привязанное к игроку: страну определяет Cloudflare на границе
   и кладёт в заголовок cf-ipcountry, сырой адрес сюда вообще не доходит
   (тот же принцип, что у хеша IP в accounts.js — адрес не нужен, нужен
   только агрегат). Без Cloudflare перед сервером заголовка не будет —
   тогда все подключения падают в "XX", и это само по себе ответ: страну
   придётся смотреть по-другому. */
let geoStats = { since: Date.now(), byCountry: {} };

// адреса всех картинок, на которые ссылается лента
function usedImages() {
  const set = new Set();
  logs.forEach(l => (l.images || []).forEach(i => set.add(i.u)));
  return set;
}

/* Уборка. Картинка живёт, пока на неё ссылается новость. Всё, что
   загрузили и не опубликовали (владелец передумал, закрыл вкладку),
   удаляем через два часа — иначе диск копит мусор. */
function sweepImages() {
  let used;
  try { used = usedImages(); } catch (e) { return; }
  let names = [];
  try { names = fs.readdirSync(IMG_DIR); } catch (e) { return; }   // папки ещё нет — уборка не нужна
  const now = Date.now();
  names.forEach(n => {
    if (used.has(IMG_URL + n)) return;
    const f = path.join(IMG_DIR, n);
    try {
      if (now - fs.statSync(f).mtimeMs > 2 * 60 * 60 * 1000) fs.unlinkSync(f);
    } catch (e) { /* уже удалили — не страшно */ }
  });
}

/* Номер новости. Раньше это было просто Date.now(): две записи, созданные
   в одну миллисекунду, получали одинаковый номер — и «Удалить» стирало
   не ту. Теперь номер всегда больше предыдущего. */
function nextId() {
  let id = Date.now();
  logs.forEach(l => { if (l.id >= id) id = l.id + 1; });
  return id;
}

// ширина и высота из заголовка файла (PNG, GIF, JPEG); не узнали — 0
function imageSize(buf, ext) {
  try {
    if (ext === 'png') return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
    if (ext === 'gif') return { w: buf.readUInt16LE(6), h: buf.readUInt16LE(8) };
    if (ext === 'jpg') {
      for (let i = 2; i + 9 < buf.length;) {
        if (buf[i] !== 0xFF) break;
        const m = buf[i + 1];
        if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC)
          return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
        i += 2 + buf.readUInt16BE(i + 2);
      }
    }
  } catch (e) { /* битый заголовок — просто без размеров */ }
  return { w: 0, h: 0 };
}

/* Новость из updates.json (см. updatesFeed.js): тот же вид, что у /addLog,
   только без перевода — записи там уже по-английски. src — метка
   источника: по ней та же запись второй раз в ленту не попадёт.
   files — картинки новости (файлы сайта): копируем их в data/logimg, как
   загруженные владельцем, — дальше лента работает с ними как обычно. */
function addAutoLog(src, title, text, date, files) {
  if (logs.some(l => l.src === src)) return null;
  const images = [];
  (files || []).slice(0, IMG_PER_LOG).forEach(f => {
    try {
      const buf = fs.readFileSync(f);
      const s = sniff(buf);
      if (!s || s.ext === 'svg' || buf.length > IMG_MAX_BYTES) return;
      const size = imageSize(buf, s.ext);
      images.push({ u: saveImage(buf, s.ext), w: size.w, h: size.h });
    } catch (e) { /* файла нет — новость выйдет без этой картинки */ }
  });
  const entry = {
    id: nextId(), title: String(title || '').slice(0, 120),
    text: String(text || '').slice(0, 4000), images, date: date || Date.now(), src
  };
  logs.push(entry);
  save();
  return entry;
}

/* Новость из updates.json поправили уже после выхода (см. updatesFeed.js) —
   та же правка в ленте; logChanged('edit') повторит её и в Discord.
   Текст не менялся или новости в ленте нет — ничего не делаем (null). */
function editAutoLog(src, title, text) {
  const l = logs.find(x => x.src === src);
  const t = String(title || '').slice(0, 120), x = String(text || '').slice(0, 4000);
  if (!l || (l.title === t && l.text === x)) return null;
  l.title = t;
  l.text = x;
  delete l.i18n;                                      // старый перевод к новому тексту не подходит
  save();
  logChanged('edit', l);
  return l;
}

/* Подписка на изменения ленты, которые владелец делает в игре (добавил,
   исправил, удалил запись), — по ней бот повторяет их в Discord
   (см. updatesFeed.js). Добавление и правку сообщаем уже после перевода на
   английский, чтобы в Discord ушёл готовый текст. */
const logWatchers = [];
function onLogChange(fn) { logWatchers.push(fn); }
function logChanged(type, entry) {
  logWatchers.forEach(fn => { try { fn(type, entry); } catch (e) { /* подписчик не должен ронять ленту */ } });
}

/* Убрать из ленты все новости из updates.json (метка src «upd:…»): они
   выходят в Logs только вместе с постом бота в Discord, а пока бота нет,
   лента от них должна быть пустой (см. updatesFeed.js). */
function removeAutoLogs() {
  const before = logs.length;
  logs = logs.filter(l => !(typeof l.src === 'string' && l.src.indexOf('upd:') === 0));
  if (logs.length !== before) save();
  return before - logs.length;
}

/* Новость убрали из updates.json — убираем её и из ленты, вместе с её
   картинками (если их не держит другая запись). См. updatesFeed.js. */
function removeAutoLog(src) {
  const i = logs.findIndex(l => l.src === src);
  if (i === -1) return false;
  const gone = logs.splice(i, 1)[0];
  save();
  dropImages(gone.images);
  return true;
}
// метки новостей из updates.json, которые сейчас лежат в ленте
const autoLogSources = () => logs.filter(l => typeof l.src === 'string' && l.src.indexOf('upd:') === 0).map(l => l.src);

function dropImages(list) {
  const used = usedImages();
  (list || []).forEach(i => {
    if (used.has(i.u)) return;                 // ту же картинку держит другая новость
    const f = imgFile(i.u);
    if (!f) return;
    try { fs.unlinkSync(f.file); } catch (e) { /* уже нет */ }
  });
}

function load() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(LOGS_FILE)) logs = JSON.parse(fs.readFileSync(LOGS_FILE, 'utf8'));
  } catch (e) { console.log('logs.json не прочитан'); }
  if (!Array.isArray(logs)) logs = [];
  try {
    if (fs.existsSync(GEO_FILE)) geoStats = JSON.parse(fs.readFileSync(GEO_FILE, 'utf8'));
  } catch (e) { console.log('geoStats.json не прочитан'); }
  if (!geoStats || typeof geoStats.byCountry !== 'object') geoStats = { since: Date.now(), byCountry: {} };
  /* Старые новости писались без картинок. Приводим все записи к одному
     виду сразу при чтении: дальше по коду `l.images` — всегда массив. */
  logs.forEach(l => {
    if (!Array.isArray(l.images)) l.images = [];
    l.images = l.images
      .map(i => (i && typeof i === 'object') ? i : { u: i })
      .filter(i => imgFile(i.u))
      .map(i => ({ u: i.u, w: parseInt(i.w, 10) || 0, h: parseInt(i.h, 10) || 0 }))
      .slice(0, IMG_PER_LOG);
  });
}
/* Сайт теперь только на английском: перевод новостей — не на все языки,
   а всегда в английский, каким бы языком владелец ни написал текст.
   Сервис бесплатный и без ключа (MyMemory Translated), поэтому запрос
   режем на короткие куски — так надёжнее укладываемся в его лимит на
   один запрос и меньше шансов получить обрезанный ответ. */
const MM_CHUNK = 450;

function detectLang(text) { return /[Ѐ-ӿ]/.test(text) ? 'ru' : 'en'; }

function splitChunks(text) {
  if (text.length <= MM_CHUNK) return [text];
  const sentences = text.match(/[^.!?\n]+[.!?]*\s*/g) || [text];
  const chunks = [];
  let cur = '';
  sentences.forEach(sent => {
    if (sent.length > MM_CHUNK) {
      if (cur) { chunks.push(cur); cur = ''; }
      let piece = '';
      sent.split(' ').forEach(w => {
        if ((piece + ' ' + w).length > MM_CHUNK && piece) { chunks.push(piece); piece = ''; }
        piece += (piece ? ' ' : '') + w;
      });
      if (piece) chunks.push(piece);
    } else if ((cur + sent).length > MM_CHUNK) {
      if (cur) chunks.push(cur);
      cur = sent;
    } else cur += sent;
  });
  if (cur) chunks.push(cur);
  return chunks;
}

async function mmTranslate(text, sourceLang, targetLang) {
  if (!text || !text.trim()) return text;
  const url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text) +
              '&langpair=' + sourceLang + '|' + targetLang;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    const j = await r.json();
    const out = String((j && j.responseData && j.responseData.translatedText) || '').trim();
    if (!out || /MYMEMORY WARNING/i.test(out)) return null;
    return out;
  } catch (e) { return null; }
  finally { clearTimeout(timer); }
}

// длинный текст — по абзацам, каждый абзац при необходимости ещё режем на части
async function translateLong(text, sourceLang, targetLang) {
  if (!text) return '';
  const paragraphs = text.split('\n');
  const outParas = [];
  for (const para of paragraphs) {
    if (!para.trim()) { outParas.push(para); continue; }
    const pieces = [];
    for (const chunk of splitChunks(para)) {
      const out = await mmTranslate(chunk, sourceLang, targetLang);
      pieces.push(out === null ? chunk : out);   // не перевелось — оставляем оригинал куска
    }
    outParas.push(pieces.join(' '));
  }
  return outParas.join('\n');
}

/* Заголовок и текст новости -> тот же текст, но по-английски. Если уже
   написано по-английски, перевод не запускаем вовсе. Сеть недоступна или
   сервис не ответил — отдаём исходный текст, а не пустоту: запись всё
   равно останется читаемой, просто на языке автора. */
async function translateToEnglish(title, text) {
  const source = detectLang(title + ' ' + text);
  if (source === 'en') return { title, text };
  const [tTitle, tText] = await Promise.all([
    translateLong(title, source, 'en'),
    translateLong(text, source, 'en')
  ]);
  return { title: tTitle || title, text: tText || text };
}

/* Одноразовая миграция: раньше новость хранила перевод на все 10 языков
   в l.i18n и показывалась на языке читателя. Теперь сайт только
   английский — оставляем от каждой записи один текст. Уже посчитанный
   английский перевод (l.i18n.en) используем как есть, без повторного
   обращения к переводчику; если его почему-то нет — переводим заново. */
async function migrateLogsToEnglish() {
  let changed = false;
  for (const l of logs) {
    if (l.i18n) {
      const cached = l.i18n.en;
      if (cached && (cached.title || cached.text)) {
        l.title = cached.title || l.title;
        l.text = cached.text || l.text;
      } else {
        const r = await translateToEnglish(l.title, l.text);
        l.title = r.title; l.text = r.text;
      }
      delete l.i18n;
      changed = true;
      continue;
    }
    if (detectLang(l.title + ' ' + l.text) !== 'en') {
      const r = await translateToEnglish(l.title, l.text);
      l.title = r.title; l.text = r.text;
      changed = true;
    }
  }
  if (changed) save();
}

let t = null;
function save() {
  clearTimeout(t);
  t = setTimeout(() => {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      atomicWriteFileSync(LOGS_FILE, JSON.stringify(logs, null, 2));
    } catch (e) { console.log('не смог сохранить logs.json:', e.message); }
  }, 300);
}

let geoT = null;
function saveGeo() {
  clearTimeout(geoT);
  geoT = setTimeout(() => {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      atomicWriteFileSync(GEO_FILE, JSON.stringify(geoStats, null, 2));
    } catch (e) { console.log('не смог сохранить geoStats.json:', e.message); }
  }, 2000);   // подключений может быть много разом — пишем на диск реже, чем logs
}
// вызывается из server.js при каждом новом socket.io-подключении
function recordGeoHit(country) {
  const c = (String(country || '').toUpperCase().match(/^[A-Z]{2}$/) || ['XX'])[0];
  geoStats.byCountry[c] = (geoStats.byCountry[c] || 0) + 1;
  saveGeo();
}

load();
migrateLogsToEnglish().catch(() => {});
sweepImages();
setInterval(sweepImages, 30 * 60 * 1000).unref();

function register(app, acc) {
  const { currentUser, isOwner, getDb, save: saveUsers, newSession, verifyPassword, key, checkName,
          sumLog, getCoinLog, getScoreLog, getHsLog, paginate } = acc;

  const ownerOnly = (req, res) => {
    const u = currentUser(req);
    if (!isOwner(u)) { res.json({ status: 'error', message: 'Not available' }); return null; }
    return u;
  };

  /* ---------- Грядка: +1 монета за сбор тыкв (фото IMG_3154) ----------
     Клиент честно говорит «собрал», но не решает, сколько дать: ровно +1,
     не чаще раза в 3 секунды на игрока (грядка отрастает 30 секунд, но
     их на карте может быть много). Мелкая награда — как монетный дождь,
     только по нажатию F рядом с грядкой. */
  const harvestAt = {};      // имя -> время последнего сбора
  app.post('/coin/harvest', (req, res) => {
    const u = currentUser(req);
    if (!u) return res.json({ status: 'error', message: 'Account required' });
    const k = key(u.name), now = Date.now();
    if (now - (harvestAt[k] || 0) < 3000)
      return res.json({ status: 'error', message: 'Too fast' });
    harvestAt[k] = now;
    u.coins = (u.coins || 0) + 1;
    if (typeof acc.save === 'function') acc.save();
    if (typeof acc.logCoins === 'function') acc.logCoins(u.name, 1);
    res.json({ status: 'success', coins: u.coins });
  });

  // ---------- новости ----------
  app.get('/getLogs', (req, res) => {
    const u = currentUser(req);
    res.json({ owner: isOwner(u), logs: logs.slice().sort((a, b) => b.date - a.date).slice(0, 100) });
  });

  /* Временная диагностика для выбора датацентра (см. recordGeoHit выше) —
     только счётчик подключений по странам, владельцу. Снять, когда
     решение по хостингу принято — постоянно собирать это не нужно. */
  app.get('/geoStats', (req, res) => {
    if (!ownerOnly(req, res)) return;
    const total = Object.values(geoStats.byCountry).reduce((a, b) => a + b, 0);
    res.json({ since: geoStats.since, total, byCountry: geoStats.byCountry });
  });

  /* Картинка уходит на сервер отдельно от текста: в новость попадает
     только короткий адрес. Так /addLog остаётся маленьким запросом,
     а одна тяжёлая картинка не роняет всю публикацию. */
  app.post('/log/upload', (req, res) => {
    if (!ownerOnly(req, res)) return;
    const d = decodeImage(req.body.data);
    if (d.bad) return res.json({ status: 'error', message: d.bad });
    let url;
    try { url = saveImage(d.buf, d.ext); }
    catch (e) { return res.json({ status: 'error', message: 'Failed to save: ' + e.message }); }
    res.json({
      status: 'success', url, mime: d.mime,
      w: Math.max(0, Math.min(20000, parseInt(req.body.w, 10) || 0)),
      h: Math.max(0, Math.min(20000, parseInt(req.body.h, 10) || 0))
    });
  });

  // адреса картинок из тела запроса -> проверенный список для ленты
  function takeImages(raw) {
    let arr = raw;
    if (typeof raw === 'string') {
      try { arr = JSON.parse(raw); } catch (e) { arr = []; }
    }
    if (!Array.isArray(arr)) return [];
    return arr
      .map(i => (i && typeof i === 'object') ? i : { u: i })
      .map(i => ({
        u: String(i.u || '').trim(),
        w: Math.max(0, Math.min(20000, parseInt(i.w, 10) || 0)),
        h: Math.max(0, Math.min(20000, parseInt(i.h, 10) || 0))
      }))
      // адрес должен быть нашим и файл должен существовать: битых
      // картинок в ленте не будет никогда
      .filter(i => { const f = imgFile(i.u); return f && fs.existsSync(f.file); })
      .slice(0, IMG_PER_LOG);
  }

  app.post('/addLog', (req, res) => {
    if (!ownerOnly(req, res)) return;
    const title = String(req.body.title || '').trim().slice(0, 120);
    const text = String(req.body.text || '').trim().slice(0, 4000);
    const images = takeImages(req.body.images);
    if (!title && !text && !images.length)
      return res.json({ status: 'error', message: 'Entry is empty' });
    const entry = { id: nextId(), title, text, images, date: Date.now() };
    logs.push(entry);
    save();
    res.json({ status: 'success', images: images.length });
    // перевод на английский — уже после ответа, чтобы публикация не ждала сеть
    translateToEnglish(title, text).then(r => { entry.title = r.title; entry.text = r.text; save(); })
      .catch(() => {}).then(() => logChanged('add', entry));
  });

  /* Правка уже выложенной новости: можно дописать текст и добавить или
     убрать картинки, не удаляя запись и не теряя дату. */
  app.post('/editLog', (req, res) => {
    if (!ownerOnly(req, res)) return;
    const l = logs.find(x => x.id === parseInt(req.body.id, 10));
    if (!l) return res.json({ status: 'error', message: 'News entry not found' });
    const title = String(req.body.title || '').trim().slice(0, 120);
    const text = String(req.body.text || '').trim().slice(0, 4000);
    const images = takeImages(req.body.images);
    if (!title && !text && !images.length)
      return res.json({ status: 'error', message: 'Entry is empty' });
    const was = l.images || [];
    l.title = title; l.text = text; l.images = images;
    save();
    dropImages(was.filter(i => !images.some(n => n.u === i.u)));   // отцепленные файлы убираем
    res.json({ status: 'success' });
    translateToEnglish(title, text).then(r => { l.title = r.title; l.text = r.text; save(); })
      .catch(() => {}).then(() => logChanged('edit', l));
  });

  app.post('/deleteLog', (req, res) => {
    if (!ownerOnly(req, res)) return;
    const id = parseInt(req.body.id);
    const i = logs.findIndex(l => l.id === id);
    if (i > -1) {
      const entry = logs[i];
      const gone = entry.images || [];
      logs.splice(i, 1);
      save();
      dropImages(gone);      // файлы удалённой новости на диске не остаются
      logChanged('delete', entry);
    }
    res.json({ status: 'success' });
  });

  /* /addCoins убран: клиент сам присылал число монет за игру, и это можно
     было просто подделать (нет проверки, что забег или поимка вообще
     были). Монеты за Race и Hide and Seek теперь считает и начисляет
     сам сервер — см. accounts.creditCoins() и обработчики raceFinish /
     hsCatch / конец раунда в server.js. */

  // ---------- таблица лидеров ----------
  // metric: coins | score (Race) | hs (Hide and Seek).
  // period: day | week | all (по умолчанию).
  // day/week — скользящее окно по журналу (coinLog/scoreLog/hsLog), как и
  // раньше у «лучшие сегодня/за неделю»; all — постоянный счёт на аккаунте
  // (u.coins/u.score/u.hsScore), он никогда не обрезается журналом.
  const METRICS = {
    coins: { log: getCoinLog, field: 'coins' },
    score: { log: getScoreLog, field: 'score' },
    hs: { log: getHsLog, field: 'hsScore' }
  };
  app.get('/getLeaderboard', (req, res) => {
    const db = getDb();
    const metric = Object.prototype.hasOwnProperty.call(METRICS, req.query.metric)
      ? req.query.metric : 'coins';
    const m = METRICS[metric];
    /* Ранг рядом с именем в таблице: для режимных метрик — ранг того же
       режима, для монет никакого (монеты про навык ничего не говорят). */
    const rankMode = metric === 'hs' ? 'hs' : metric === 'score' ? 'race' : null;
    // сортировка по рангу просят только у режимных метрик — у монет
    // ранга нет вовсе, незачем даже проверять query для них
    const sortByRank = !!rankMode && req.query.sort === 'rank';

    let list;
    if (sortByRank) {
      /* Ранг — не накопительный счётчик (см. ranks.js), а текущая оценка
         навыка, и периода у него нет: "ранг за эту неделю" не существует,
         поэтому period здесь не смотрим вовсе — список всегда один и тот
         же, пока ранги не пересчитаются (кэш ranks.js на минуту). Берём
         амаунтом именно внутреннюю 0..100 оценку ranks.js, а не очки/score
         — иначе более скилловый, но менее играющий новичок оказался бы
         выше по рангу, но с меньшим "amount", чем у строки под ним. */
      const rk = require('./ranks.js');
      const RANK_SORT = rk.RANK_ORDER.concat('Declassified');   // индекс — место; меньше — лучше
      list = Object.values(db.users).map(u => {
        const r = rk.forName(db, u.name)[rankMode];
        if (!r) return null;
        return { name: u.name, amount: r.score, _ri: RANK_SORT.indexOf(r.rank) };
      }).filter(Boolean).sort((a, b) => a._ri - b._ri || b.amount - a.amount || a.name.localeCompare(b.name));
    } else {
      const period = req.query.period === 'day' ? 'day' : req.query.period === 'week' ? 'week' : 'all';
      const windowMs = period === 'day' ? 24 * 60 * 60 * 1000 : period === 'week' ? 7 * 24 * 60 * 60 * 1000 : 0;
      list = windowMs
        ? sumLog(m.log(), windowMs)
        : Object.values(db.users)
            .map(u => ({ name: u.name, amount: u[m.field] || 0 }))
            .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
    }

    const page = paginate(list, req.query.page);
    const me = currentUser(req);
    let myPlace = 0, myAmount = 0;
    if (me) {
      const idx = list.findIndex(u => key(u.name) === key(me.name));
      myPlace = idx + 1;
      myAmount = idx !== -1 ? list[idx].amount : 0;
    }
    let ranks = null;
    if (rankMode) {
      const rk = require('./ranks.js');
      ranks = {};
      page.slice.forEach((row) => {
        const r = rk.forName(db, row.name)[rankMode];
        if (r) ranks[row.name] = r.rank;
      });
    }
    res.json({
      top: page.slice, page: page.label, metric: metric,
      period: sortByRank ? null : (req.query.period === 'day' ? 'day' : req.query.period === 'week' ? 'week' : 'all'),
      sort: sortByRank ? 'rank' : 'amount',
      ranks: ranks,
      me: me ? { name: me.name, amount: myAmount, place: myPlace } : null
    });
  });

  // ---------- смена ника: только владелец ----------
  app.post('/renameUser', (req, res) => {
    if (!ownerOnly(req, res)) return;
    const db = getDb();
    const from = String(req.body.from || '').trim();
    const to = String(req.body.to || '').trim();
    const err = checkName(to);
    if (err) return res.json({ status: 'error', message: err });
    const u = db.users[key(from)];
    if (!u) return res.json({ status: 'error', message: 'Player «' + from + '» not found' });
    if (db.users[key(to)] && key(to) !== key(from))
      return res.json({ status: 'error', message: 'Username «' + to + '» is already taken' });

    const old = u.name;
    u.name = to;
    if (key(to) !== key(from)) {
      delete db.users[key(from)];
      db.users[key(to)] = u;
    }
    // чиним связи в друзьях
    const fix = list => (list || []).map(n => (key(n) === key(old) ? to : n));
    Object.values(db.users).forEach(x => {
      x.friends = fix(x.friends); x.incoming = fix(x.incoming); x.outgoing = fix(x.outgoing);
    });
    Object.keys(db.sessions).forEach(sid => {
      const s = db.sessions[sid];
      const n = typeof s === 'string' ? s : (s && s.name);
      if (key(n) !== key(old)) return;
      if (typeof s === 'string') db.sessions[sid] = to;
      else s.name = to;
    });
    saveUsers();
    // владелец переименовал игрока — карты того тоже переезжают на новое имя (см. maps.renameAuthor)
    mapsApi.renameAuthor(old, to);
    require('./clans.js').renameMember(old, to);
    res.json({ status: 'success', message: '«' + old + '» is now «' + to + '»' });
  });

  // ---------- монеты в любой профиль (только владелец) ----------
  app.post('/owner/giveCoins', (req, res) => {
    if (!ownerOnly(req, res)) return;
    const db = getDb();
    const name = String(req.body.name || '').trim();
    const target = db.users[key(name)];
    if (!target) return res.json({ status: 'error', message: 'Player «' + name + '» not found' });

    const raw = String(req.body.coins || '').trim();
    const n = parseInt(raw, 10);
    if (!isFinite(n) || isNaN(n))
      return res.json({ status: 'error', message: 'Enter a number' });

    const mode = String(req.body.mode || 'add');   // add | set
    const before = target.coins || 0;
    if (mode === 'set') target.coins = Math.max(0, n);
    else target.coins = Math.max(0, (target.coins || 0) + n);

    saveUsers();
    // выданное владельцем — тоже заработок за сегодня/неделю (списание — нет)
    if (typeof acc.logCoins === 'function') acc.logCoins(target.name, target.coins - before);
    res.json({
      status: 'success',
      coins: target.coins,
      message: '«' + target.name + '» now has ' + target.coins + ' coins'
    });
  });

  // ---------- дата регистрации любого профиля (только владелец) ----------
  app.post('/owner/setJoinDate', (req, res) => {
    if (!ownerOnly(req, res)) return;
    const db = getDb();
    const name = String(req.body.name || '').trim();
    const target = db.users[key(name)];
    if (!target) return res.json({ status: 'error', message: 'Player «' + name + '» not found' });

    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(req.body.date || '').trim());
    if (!m) return res.json({ status: 'error', message: 'Use YYYY-MM-DD' });
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    const dt = new Date(Date.UTC(y, mo - 1, d));
    // Date() перекатывает несуществующий день в следующий месяц (30
    // февраля станет 2 марта) вместо ошибки — сверяем компоненты обратно,
    // чтобы поймать именно такую дату, а не молча её принять
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d)
      return res.json({ status: 'error', message: 'That date does not exist' });

    target.joined = dt.getTime();
    saveUsers();
    res.json({ status: 'success', message: '«' + target.name + '» now joined ' + req.body.date });
  });

  // ---------- накрутка лайков и дизлайков (только владелец) ----------
  const mapsApi = require('./maps.js');

  app.post('/owner/setVotes', (req, res) => {
    if (!ownerOnly(req, res)) return;
    const author = String(req.body.author || '').trim();
    const mapName = String(req.body.mapName || '').trim();
    const likes = req.body.likes === undefined || req.body.likes === '' ? null : req.body.likes;
    const dislikes = req.body.dislikes === undefined || req.body.dislikes === '' ? null : req.body.dislikes;

    const t = mapsApi.setBoost(author, mapName, likes, dislikes);
    if (!t) return res.json({ status: 'error', message: 'Map not found' });
    res.json({ status: 'success', likes: t.likes, dislikes: t.dislikes, rating: t.rating });
  });

  /* ---------- ручной ранг поверх автоматического (только владелец) ----------
     Автоматический ранг (см. ranks.js) честно считает по реальной игре, но
     ему неоткуда взяться у совсем нового профиля или у особого случая,
     который формула не предусмотрела, — это не поломка, а заданный порог
     (см. RACE_MIN_FIN/HS_MIN_ROUNDS). Здесь владелец может поставить свою
     букву вручную, поверх вычисленной: target.rankOverride хранит её
     отдельно от игровой статистики, build() в ranks.js подставляет её
     вместо расчётной, если она есть (см. тот же файл). Пустой rank —
     снять ручную букву и вернуться к автоматической. */
  app.post('/owner/setRank', (req, res) => {
    if (!ownerOnly(req, res)) return;
    const db = getDb();
    const name = String(req.body.name || '').trim();
    const target = db.users[key(name)];
    if (!target) return res.json({ status: 'error', message: 'Player «' + name + '» not found' });

    const mode = String(req.body.mode || '').trim();
    if (mode !== 'race' && mode !== 'hs')
      return res.json({ status: 'error', message: 'mode must be "race" or "hs"' });

    const rk = require('./ranks.js');
    const rank = String(req.body.rank || '').trim();
    const validRanks = rk.BANDS.map(b => b.rank).concat('Declassified');
    if (rank && validRanks.indexOf(rank) === -1)
      return res.json({ status: 'error', message: 'Unknown rank. Use one of: ' + validRanks.join(', ') + ' (or leave empty to clear)' });

    if (!target.rankOverride) target.rankOverride = {};
    if (rank) target.rankOverride[mode] = rank;
    else delete target.rankOverride[mode];
    if (!Object.keys(target.rankOverride).length) delete target.rankOverride;

    saveUsers();
    rk.invalidate();
    res.json({
      status: 'success',
      message: rank
        ? '«' + target.name + '» ' + mode + ' rank set to ' + rank
        : '«' + target.name + '» ' + mode + ' rank override cleared (back to automatic)'
    });
  });

  // ---------- добавить карту в игровые режимы (только владелец) ----------
  app.post('/owner/mapInGame', (req, res) => {
    if (!ownerOnly(req, res)) return;
    const author = String(req.body.author || '').trim();
    const mapName = String(req.body.mapName || '').trim();
    const mode = String(req.body.mode || '').trim();
    const on = String(req.body.on || 'true') === 'true';

    const r = mapsApi.setInGame(author, mapName, mode, on);
    if (!r) return res.json({ status: 'error', message: 'Map not found' });
    if (r.bad) return res.json({ status: 'error', message: 'Unknown mode: ' + mode });

    res.json({
      status: 'success', modes: r.modes,
      message: r.on
        ? '«' + r.mapName + '» added to ' + mode + ' mode'
        : '«' + r.mapName + '» removed from ' + mode + ' mode'
    });
  });

  app.get('/owner/inGame', (req, res) => {
    const u = currentUser(req);
    if (!isOwner(u)) return res.json({ status: 'error', maps: [] });
    res.json({ status: 'success', maps: mapsApi.inGameList() });
  });

  // ---------- связанные аккаунты владельца ----------
  app.get('/owner/accounts', (req, res) => {
    const u = currentUser(req);
    if (!isOwner(u)) return res.json({ status: 'error' });
    const db = getDb();
    const linked = (u.linked || []).map(n => {
      const x = db.users[key(n)];
      return x ? { name: x.name, coins: x.coins || 0 } : null;
    }).filter(Boolean);
    res.json({ status: 'success', linked });
  });

  app.post('/owner/link', (req, res) => {
    const u = ownerOnly(req, res); if (!u) return;
    const db = getDb();
    const name = String(req.body.name || '').trim();
    const pass = String(req.body.password || '');
    const target = db.users[key(name)];
    if (!target) return res.json({ status: 'error', message: 'Account not found' });
    if (!verifyPassword(pass, target.salt, target.hash))
      return res.json({ status: 'error', message: 'Wrong password for this account' });
    u.linked = u.linked || [];
    if (!u.linked.some(n => key(n) === key(target.name))) u.linked.push(target.name);
    saveUsers();
    res.json({ status: 'success', message: '«' + target.name + '» linked' });
  });

  app.post('/owner/unlink', (req, res) => {
    const u = ownerOnly(req, res); if (!u) return;
    u.linked = (u.linked || []).filter(n => key(n) !== key(String(req.body.name || '')));
    saveUsers();
    res.json({ status: 'success' });
  });

  app.post('/owner/switch', (req, res) => {
    const u = ownerOnly(req, res); if (!u) return;
    const db = getDb();
    const name = String(req.body.name || '').trim();
    if (!(u.linked || []).some(n => key(n) === key(name)))
      return res.json({ status: 'error', message: 'This account is not linked' });
    const target = db.users[key(name)];
    if (!target) return res.json({ status: 'error', message: 'Account not found' });
    newSession(res, target.name, req);
    res.json({ status: 'success', message: 'Signed in as ' + target.name });
  });
}

module.exports = { register, reload: load, IMG_DIR, recordGeoHit, addAutoLog, removeAutoLogs, onLogChange, editAutoLog, removeAutoLog, autoLogSources };

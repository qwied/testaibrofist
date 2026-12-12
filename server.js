const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
app.disable('x-powered-by');
const server = http.createServer(app);
/* TCP_NODELAY: каждый пакет уходит в сеть сразу, без копейки «на отправку
   пачкой». Для игры, где каждое сообщение — позиция на 30 кадров в секунду,
   даже лишние 10–20 мс от алгоритма Нейгла заметны глазу. */
server.on('connection', (tcp) => { try { tcp.setNoDelay(true); } catch (e) {} });
const io = socketIo(server, {
  cors: { origin: true, credentials: true },   // только собственный домен: куки идут вместе с рукопожатием
  /* Сокеты разрешены только «своим» страницам: источник рукопожатия
     должен сидеть на том же хосте, к которому подключается. Чужой сайт
     больше не может даже открыть сокет — ни websocket, ни polling.
     Одинаково работает на своём домене, на *.railway.app и на localhost. */
  allowRequest: (handshake, cb) => {
    try {
      const origin = String(handshake.headers.origin || '');
      if (!origin) return cb(null, true);            // клиент без заголовка — пустят гостем
      const oh = new URL(origin).host.toLowerCase().split(':')[0];
      const host = String(handshake.headers.host || '').toLowerCase().split(':')[0];
      const ok = (oh && oh === host) || oh === "localhost" || oh === "127.0.0.1";
      /* Первый аргумент cb — СТРОКА ошибки (не объект Error!): движок
         вставляет её прямо в заголовок ответа, и объект Error роняет
         abort соединения — блокировка превращалась в тыкву. */
      cb(ok ? null : 'foreign origin', ok);
    } catch (e) { cb(null, true); }                  // разобрать не смогли — не баним
  },
  maxHttpBufferSize: 1e6,
  /* Сжатие на мелких частых пакетах позиции — чистые потери процессорного
     времени на обеих сторонах: выигрыш в байтах копеечный, а задержка
     добавляется каждому сообщению. */
  perMessageDeflate: false,
  pingInterval: 5000,
  pingTimeout: 12000,
  transports: ['websocket', 'polling']
});

let accountsRef = null;   // заполняется ниже, нужен для проверки прав на owner.js

/* Свой домен.
   Задайте переменную окружения PRIMARY_HOST (например aibrofist.pp.ua), и
   старый адрес *.up.railway.app будет отправлять на него постоянным
   редиректом — старые ссылки, закладки и поисковая выдача не потеряются.
   Если переменная не задана, ничего не меняется. */
const PRIMARY_HOST = String(process.env.PRIMARY_HOST || '').trim().toLowerCase();
app.use((req, res, next) => {
  if (!PRIMARY_HOST) return next();
  const host = String(req.headers.host || '').toLowerCase().split(':')[0];
  if (!host || host === PRIMARY_HOST) return next();
  // localhost при разработке не трогаем
  if (host === 'localhost' || host === '127.0.0.1') return next();
  res.redirect(301, 'https://' + PRIMARY_HOST + req.originalUrl);
});

/* Служебные файлы наружу не отдаём.

   Раньше здесь был СПИСОК ЗАПРЕЩЁННОГО, и он неизбежно отставал от
   репозитория: каждый новый серверный модуль по умолчанию оказывался
   в интернете, пока кто-нибудь не вспомнит дописать его сюда. Так
   наружу утекли story.js, quests.js, dailyRewards.js, messages.js,
   imgModeration.js, mapGen.js и прочие — то есть ровно та логика, по
   которой удобно писать читы: пороги поимки, веса призов, крючки
   квестов.

   Теперь наоборот — СПИСОК РАЗРЕШЁННОГО: наружу уходят только те .js,
   которые действительно грузит браузер. Ошибиться в безопасную сторону
   так нельзя: забыл вписать новый КЛИЕНТСКИЙ скрипт — страница сразу
   не работает и это видно на первой же проверке; добавил новый
   СЕРВЕРНЫЙ модуль — он закрыт сам, без единой правки здесь. */
const PUBLIC_JS = new Set([
  'modeart.js', 'abuseshow.js', 'account.js', 'adminabuse.js', 'coin.js', 'consent.js',
  'dailyreward.js', 'device.js', 'editorai.js', 'editorhelp.js', 'game.js',
  'gifplayer.js', 'gifuct.bundle.js', 'i18n.js', 'owner.js',
  'roomlist.js', 'shell.js', 'skinavatar.js', 'skincanvas.js', 'skinrender.js',
  'sound.js', 'theme.js', 'livetext.js', 'cosmdraw.js', 'lobbychat.js',
  'noteblocks.js', 'voice.js',   // ноты-блоки редактора и голосовой чат — клиентские скрипты
  'menumusic.js',                // музыка меню (#1479) — клиентский генеративный модуль
  'fontswitch.js',               // «Change font» — клиентский переключатель шрифта окна входа
  'arcade.js',                   // мини-игры Arcade — клиентский скрипт страницы /arcade
  'profanity.js',                // фильтр мата в чате — клиентская часть
  'offline.js', 'offlineserver.js', 'offlinemodes.js'
                                 // офлайн-слой: страницы грузят его всегда, на сервере он
                                 // просто не активирует режим без сервера — но отдавать надо
]);
// owner.js и adminAbuse.js разрешены здесь только затем, чтобы запрос дошёл
// до своих маршрутов выше — там они проверяют права владельца отдельно.

// исходники и конфиги: в вебе им делать нечего ни под каким именем
const PRIVATE_EXT = /\.(md|py|json|lock|ya?ml|sh|bat|ps1|ini|conf|log|db|sqlite3?|pem|key|crt|env)$/;
// /skinparts сюда НЕ ходит — оттуда клиент грузит детали скинов (skinRender.js)
const PRIVATE_PREFIX = ['/data', '/node_modules', '/stats.html'];   // stats.html — только по секретной ссылке
app.use((req, res, next) => {
  /* Проверяем РАСКОДИРОВАННЫЙ путь — тот же, что потом откроет
     express.static. Иначе %2e вместо точки проходил мимо всех проверок
     ниже: /%2egit/config, /server%2ejs, /CLAUDE%2emd отдавались как есть. */
  let p;
  try { p = decodeURIComponent(req.path).toLowerCase(); }
  catch (e) { return res.status(400).send('Bad request'); }
  if (p.indexOf('\\') !== -1 || p.indexOf('\0') !== -1) return res.status(404).send('Not found');

  /* Точки в начале ЛЮБОГО сегмента пути. Без этого express.static отдавал
     весь каталог .git — /.git/index плюс pack-файлы это полный исходник
     сервера со всей историей, включая каждый «приватный» файл из списка
     выше. (Сам express прячет только dot-ФАЙЛ, dot-КАТАЛОГ проходил
     насквозь: /.gitignore давал 404, а /.git/config — 200.) */
  if (p.indexOf('/.') !== -1) return res.status(404).send('Not found');

  if (PRIVATE_EXT.test(p)) return res.status(404).send('Not found');
  for (let i = 0; i < PRIVATE_PREFIX.length; i++)
    if (p.indexOf(PRIVATE_PREFIX[i]) === 0) return res.status(404).send('Not found');

  // .js только из белого списка и только из корня сайта
  if (p.slice(-3) === '.js' && !PUBLIC_JS.has(p.slice(1)))
    return res.status(404).send('Not found');

  next();
});

/* ================== БЕЗОПАСНОСТЬ ================== */

/* Заголовки защиты: чужие сайты не встраивают игру в iframe,
   браузеру запрещено «догадываться» о типе файла, а посторонние
   скрипты и стили не исполняются — даже если их вписали в поле ввода. */
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'SAMEORIGIN');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.set('Content-Security-Policy',
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline'; " +
    "style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data: blob: https:; " +
    "media-src 'self' data: blob:; " +
    "font-src 'self' data:; " +
    "connect-src 'self' ws: wss:; " +
    "frame-src 'self'; " +
    "object-src 'none'; " +
    "base-uri 'self'; " +
    "form-action 'self'; " +
    "frame-ancestors 'self'");
  next();
});

/* CSRF: POST-запросы принимаем только со своего сайта.
   Кука и так SameSite=Lax, это вторая линия обороны. */
app.use((req, res, next) => {
  if (req.method !== 'POST') return next();
  const host = String(req.headers.host || '').toLowerCase();      // хост с портом
  const src = String(req.headers.origin || req.headers.referer || '').toLowerCase();
  if (!src) return next();            // старые клиенты без заголовков — пропускаем
  let hostOrigin = '';
  try { hostOrigin = new URL(src).host || ''; } catch (e) { return res.status(403).json({ status: 'error', message: 'Forbidden' }); }
  if (hostOrigin && hostOrigin !== host)
    return res.status(403).json({ status: 'error', message: 'Forbidden' });
  next();
});

// owner.js отдаём ТОЛЬКО владельцу. Обычный игрок получает пустой файл,
// поэтому у него нет ни кнопок, ни разметки, ни адресов служебных запросов.
app.get('/owner.js', (req, res) => {
  res.set('Content-Type', 'application/javascript; charset=utf-8');
  res.set('Cache-Control', 'no-store');
  let allowed = false;
  try { allowed = accountsRef && accountsRef.isOwner(accountsRef.currentUser(req)); }
  catch (e) { allowed = false; }
  if (!allowed) return res.send('/* */');
  res.sendFile(path.join(__dirname, 'owner.js'));
});

/* adminAbuse.js — то же правило, что и у owner.js: обычный игрок получает
   пустышку, поэтому у него нет ни кнопки, ни адресов служебных запросов. */
app.get('/adminAbuse.js', (req, res) => {
  res.set('Content-Type', 'application/javascript; charset=utf-8');
  res.set('Cache-Control', 'no-store');
  let allowed = false;
  try { allowed = accountsRef && accountsRef.isOwner(accountsRef.currentUser(req)); }
  catch (e) { allowed = false; }
  // чужому — обычное «нет такого файла», а не пустышка: так о панели
  // вообще ничего не узнать
  if (!allowed) return res.status(404).send('Not found');
  res.sendFile(path.join(__dirname, 'adminAbuse.js'));
});

// картинки скинов лежат в data/skinimg — отдаём только их.
// sandbox+CSP: даже подложенный в картинку SVG-скрипт не исполнится никогда.
app.use('/skinimg', (req, res, next) => {
  res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  res.set('X-Content-Type-Options', 'nosniff');
  next();
}, express.static(path.join(__dirname, 'data', 'skinimg'), {
  maxAge: '7d', fallthrough: true
}));

/* Картинки новостей: лежат в data/logimg, отдаём только их.
   Имя файла случайное и больше не меняется, поэтому кэш ставим годовой —
   один раз скачал и больше не дёргает сервер. Песочница та же, что у
   скинов: даже SVG со скриптом внутри ничего не выполнит. */
app.use('/logimg', (req, res, next) => {
  res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  res.set('X-Content-Type-Options', 'nosniff');
  next();
}, express.static(require('./extras.js').IMG_DIR, {
  maxAge: '365d', immutable: true, fallthrough: true
}));

/* Поисковикам: что можно обходить и где карта сайта.
   Хост берём из запроса — тогда файл верен и на своём домене, и на
   railway.app, и на localhost, без правок в коде. */
function siteOrigin(req) {
  const host = PRIMARY_HOST || String(req.headers.host || 'aibrofist.online');
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0];
  return proto + '://' + host;
}

app.get('/robots.txt', (req, res) => {
  res.set('Content-Type', 'text/plain; charset=utf-8');
  res.set('Cache-Control', 'public, max-age=3600');
  res.send([
    'User-agent: *',
    'Allow: /',
    // игровые комнаты и профили в выдаче не нужны: их бесконечно много
    'Disallow: /game',
    'Sitemap: ' + siteOrigin(req) + '/sitemap.xml',
    ''
  ].join('\n'));
});

app.get('/sitemap.xml', (req, res) => {
  const base = siteOrigin(req);
  const pages = ['/', '/hide-and-seek', '/race', '/murder-mystery', '/team-battle', '/war', '/party', '/adventure', '/mapsBrowser',
                 '/editor', '/leaderboard', '/logs', '/training', '/supporters', '/team',
                 '/users', '/quests', '/daily', '/clans'];
  res.set('Content-Type', 'application/xml; charset=utf-8');
  res.set('Cache-Control', 'public, max-age=3600');
  res.send('<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + pages.map(p => '  <url><loc>' + base + p + '</loc></url>').join('\n')
    + '\n</urlset>\n');
});

/* Версия скриптов и стилей, с которой собраны страницы: число после ?v= у shell.js
   в index.html (его поднимают на каждой выкладке, см. CLAUDE.md). Уже открытая
   вкладка или установленное приложение сверяют с ним свою версию и предлагают
   обновиться (shell.js). Читаем один раз при старте: код внутри контейнера не
   меняется, новая версия — это новый контейнер. */
const ASSET_VERSION = (() => {
  try {
    const m = /shell\.js\?v=(\d+)/.exec(require('fs').readFileSync(path.join(__dirname, 'index.html'), 'utf8'));
    return m ? m[1] : '';
  } catch (e) { return ''; }
})();
app.get('/assetVersion', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ v: ASSET_VERSION });
});

// иконки сайта: браузер запрашивает /favicon.ico ещё до загрузки страницы
app.get('/favicon.ico', (req, res) => {
  res.set('Cache-Control', 'public, max-age=604800');
  res.sendFile(path.join(__dirname, 'favicon.ico'));
});

/* Чистые адреса без .html — index.html сюда не входит, у него отдельный
   маршрут на "/" (см. ниже). Старые прямые ссылки на файл (закладки,
   уже проиндексированные поисковиком страницы) не ломаем — 301 уводит
   на короткий адрес, а не отдаёт 404; query-строка (?mode=.../?room=...
   у game.html, ?name=... у users.html и т.п.) просто едет дальше как
   есть, оба маршрута на неё вообще не смотрят. Сам редирект нужен
   раньше express.static (см. ниже) — иначе static успеет отдать файл
   первым, до того как маршрут до него доберётся. */
const PAGE_FILES = ['arcade', 'avatar', 'clans', 'daily', 'editor', 'game', 'hide-and-seek',
  'leaderboard', 'logs', 'mapsBrowser', 'messages', 'promocodes', 'quests', 'race', 'servers', 'settings', 'skinsBrowser', 'story', 'supporters', 'team', 'terms', 'training', 'users', 'privacy'];
/* Превью ссылки на профиль (идея «og-meta профиля»): в мессенджерах и Discord ссылка
   users?name=… показывает ник игрока, а не общий заголовок сайта. */
app.get('/users', (req, res, next) => {
  const name = String(req.query.name || '').slice(0, 40);
  if (!name) return next();
  require('fs').readFile(path.join(__dirname, 'users.html'), 'utf8', (err, html) => {
    if (err) return next();
    const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const t = esc(name) + ' — AIBROFIST';
    const meta = '<meta property="og:title" content="' + t + '"><meta property="og:description" content="' + esc(name) + "'s profile on AIBROFIST" + '">'
      + '<meta property="og:type" content="profile">';
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(html.replace(/<title>[^<]*<\/title>/, '<title>' + t + '</title>' + meta));
  });
});
app.get(PAGE_FILES.map(p => '/' + p + '.html'), (req, res) => {
  const qs = req.originalUrl.split('?')[1];
  res.redirect(301, req.path.slice(0, -5) + (qs ? '?' + qs : ''));
});

/* Страницы и скрипты приложения (.html/.js в корне) без явного
   Cache-Control браузер вправе показывать из кэша часами без единого
   обращения к серверу (эвристическое кэширование по Last-Modified) —
   после каждого деплоя часть игроков продолжает видеть старую версию,
   пока не очистят кэш сами. no-cache не запрещает хранить копию —
   только требует сперва спросить сервер, не устарела ли она (дешёвая
   проверка по ETag, без повторной скачки, если файл не менялся). */
app.use((req, res, next) => {
  if (req.path === '/' || /\.(html|js|css)$/i.test(req.path)
      || PAGE_FILES.indexOf(req.path.slice(1)) !== -1) res.set('Cache-Control', 'no-cache');
  next();
});
app.use(express.static(__dirname));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

// те же страницы, но уже по чистому адресу (см. редирект с .html выше)
app.get(PAGE_FILES.map(p => '/' + p), (req, res) => {
  res.sendFile(path.join(__dirname, req.path.slice(1) + '.html'));
});
/* Отдельные режимы на главной — одна страница variant.html на оба, режим она берёт из адреса
   (комнаты «murder-1» и «team-1», см. hsFixedOf). */
const VARIANT_PAGES = ['murder-mystery', 'team-battle', 'war', 'party', 'adventure'];
app.get(VARIANT_PAGES.map(p => '/' + p), (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'variant.html'));
});

/* Страница Stats (stats.html) — сводная статистика игры. Файл лежал в
   репозитории, но маршрута у него не было, и адрес /stats отдавал 404,
   поэтому в меню он не добавляли. Раздел теперь в боковой панели и на
   главной — маршрут нужен. */
app.get('/stats', (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'stats.html'));
});

/* Режимов Two Player Adventure и Sandbox в игре нет: страницы удалены,
   остались только Hide and Seek и Race. Старые ссылки и закладки уводим
   на главную, чтобы вместо них не выпадала 404. */
app.get('/two-player.html', (req, res) => res.redirect(301, '/'));
app.get('/sandbox.html', (req, res) => res.redirect(301, '/'));

/* Резервные копии: бэкап приходит одним большим POST-запросом, поэтому
   маршрут надо зарегистрировать ДО скромных глобальных лимитов тела
   (тот же приём, что у /abuse/upload ниже). Права перепроверяются на
   каждый запрос внутри backup.js — обычному игроку маршруты невидимы. */
require('./backup.js').register(app, {
  acc: () => accountsRef,
  reloadAll: () => {
    require('./accounts.js').reload();
    require('./maps.js').reload();
    require('./userSkins.js').reload();
    require('./messages.js').reload();
    require('./clans.js').reload();
    require('./extras.js').reload();
    require('./abuse.js').reload();
  }
});

/* Владелец грузит видео и гифки для общего шоу — они приходят в base64,
   поэтому для ЭТОГО маршрута тело должно вмещать десятки мегабайт.
   Остальные маршруты получают скромный лимит: огромные тела —
   это лазейка для забивания памяти. */
// клиент шлёт этот запрос как JSON (adminAbuse.js: form-urlencoded раздувал
// бы 40-мегабайтное видео втрое из-за процентного кодирования base64) —
// увеличенный лимит должен висеть именно на json-парсере, иначе тело режет
// глобальный express.json({limit:'512kb'}) ниже, и загрузка молча падает.
app.post('/abuse/upload', express.json({ limit: '60mb' }));
// картинка новости приходит тем же способом — base64 в теле запроса
app.post('/log/upload', express.urlencoded({ extended: false, limit: '20mb' }));
// нажатия кнопок из Discord: подпись проверяется по сырому телу запроса
app.post('/discord/interactions', express.raw({ type: '*/*', limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '512kb' }));
app.use(express.json({ limit: '512kb' }));

// система аккаунтов, друзей и профилей
const accounts = require('./accounts.js');
accountsRef = accounts;
accounts.register(app);
require('./maps.js').register(app, accounts.currentUser, accounts, cleanText);
require('./ranks.js').register(app, accounts.currentUser, accounts);
require('./userSkins.js').register(app, accounts);
require('./messages.js').register(app, accounts);
require('./clans.js').register(app, accounts);
require('./themes.js').register(app, accounts);
require('./notifications.js').register(app, accounts);
require('./updateTimer.js').register(app, accounts);
require('./abuse.js').register(app, accounts);
// файлы шоу владельца отдаём как статику: сами по себе они безобидны
app.use('/abusefile', express.static(require('./abuse.js').FILE_DIR,
        { maxAge: '1h', fallthrough: true }));
require('./extras.js').register(app, accounts);
// новые записи updates.json -> лента Logs и канал #updates в Discord
require('./updatesFeed.js').start(require('./extras.js'));
// бот Discord: правила в #rules, автомодерация и команды (только с DISCORD_BOT_TOKEN)
require('./discordBot.js').start();
require('./discordBot.js').register(app);   // /discord/status — состояние бота, без секретов
require('./dailyRewards.js').register(app, accounts);
// ULTRA BRO (фото-идея IMG_3193): статус поддержки, список supporters и бейдж профиля
require('./supporters.js').register(app, accounts);
/* Ежедневный челлендж (идея #391 «Daily challenge for special rewards»):
   одна задача на сутки у всех, прогресс считается из тех же событий, что
   и монеты, награда — особая. См. dailyChallenge.js. */
require('./dailyChallenge.js').register(app, accounts);
const dailyChallenge = require('./dailyChallenge.js');
require('./quests.js').register(app, accounts);
require('./progress.js').register(app, accounts);   // уровень, значки, промокоды, подарки монет
require('./cosmShop.js').register(app, accounts);  // косметика за монеты: шляпы, плащи, след, питомец
require('./social.js').register(app, accounts);    // репутация, статус, зал славы, общий чат на главной
require('./story.js').register(app, accounts);
require('./arcadeServer.js').register(app, accounts); // мини-игры Arcade: рекорды и монеты за них
require('./achievements.js').register(app, accounts); // достижения: вехи с разовыми наградами
require('./reports.js').register(app, accounts);      // жалобы на игроков: кнопка в профиле и в списке игроков
/* Сезонные события (идея «easter eggs on events»): зимние/праздничные яйца
   на картах с монетами за находку. См. seasonEvent.js. */
require('./seasonEvent.js').register(app, accounts);

// адреса, на которые ссылается шапка сайта
// автоподбор комнаты: та, где сейчас больше всего игроков этого режима
// аватарка игрока: одна картинка на всех, отдаётся прямо из кода
const AVATAR_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAMgAAADICAYAAACtWK6eAAACxElEQVR4nO3dQVIbQRAAQdn//7N996HAaHa3GzLPRKhjp2ukA4jXCwAAAAAAAAAAAAAAAAAAAAAAAAAAAH6WX08PwOvPJ37GOT3Eg7/fZ4L4iHO7iQd9nxNh/Mv5XcwDvt4VYfzLOV7k99MDfHN3xHHn6/w4bp5rPLmwzvQg7yDnPX2bP/3634pAzpqynFPmWE8g50xbymnzrCSQM6Yu49S51hAIBIG8b/otPX2+0QTyni3Lt2XOcQQCQSBft+1W3jbvCAKBIJCv2Xobb537MQKBIBAIAoEgkP+3/XP89vlvJRAIAoEgEAgCgSAQCAKBIBAIAoEgkP+3/Xunts9/K4FAEAgEgUAQyNds/Ry/de7HCASCQL5u2228bd4RBAJBIO/ZcitvmXMcgbxv+vJNn280gUAQyBlTb+mpc60hkHOmLeO0eVYSyFlTlnLKHOsJ5Lynl/Pp1/9WPMxr3fkdVM7yAt5BrnXX0orjIh7sfa54N3F+F/OA73ciFOd2Ew/6eZ8JxjkBAAAAAAAAAMBsfsfnvAn/h9y5HuLvQc6aEMfrNWeO9QRyzrSlnDbPSgI5Y+oyTp1rDYG8b/oSTp9vNIFAEAgEgUAQCASBQBAIBIFAEAgEgUAQCASBQBAIBIFAEAgEgUAQCASBQBAIBIFAEAgEgUAQCASBQBAIBIFAEAgEgUAQCASBQBAIBIFAEAgEgUAQCASBQBAIBIFAEAgEgUAQCASBQBAIBIFAEAgEgUAQCASBQBAIBIFAEAgEgUAQCASBQBAIBIFAEAgEgUAQCASBQBAIBIFAEAgEgUAQCASBQBAIBIFAEAgEgUAQCASBQBAIBIFAEAgEgUAQCASBQBAIBIFAEAgEgUAQCASBvO/X0wN8YPp8ownkjKlLOHWuNQRyzrRlnDbPSgI5a8pSTpkDAAAAAAAAAAAAAAAAAAAAgJ/oL9ICJw+67ArWAAAAAElFTkSuQmCC', 'base64');
app.get(/^\/avatar\//, (req, res) => {
  res.set('Content-Type', 'image/png');
  res.set('Cache-Control', 'public, max-age=86400');
  res.send(AVATAR_PNG);
});

// отдельный режим (?variant=murder или team) — только его комнаты «murder-N»/«team-N»; обычные прятки их не видят
function roomVariantOk(mode, key, variant) {
  return mode !== 'hideAndSeek' || hsFixedOf(key.slice(mode.length + 1)) === variant;
}
/* Приватные комнаты (самая частая просьба из идей игроков: «Add private rooms», «комната по коду»).
   Комната — обычная, только её имя кончается на код «p» + 6 знаков (pk3x9aq, war-pk3x9aq): такой
   нет ни в списке комнат, ни в подборе «Играть», ни в /api/online и на Servers — попасть в неё
   можно только по коду или ссылке. Кода никто не выдаёт: его придумывает клиент создателя
   (roomList.js), а комната появляется, когда в неё зашли, и пропадает, когда все вышли. */
/* Дуэль 1 на 1 в гонке (идеи «1v1», «дуэль на 10 карт»): комната race:duel-N на двоих, цель
   каждого раунда — финишировать первым, счёт побед копится, пока оба в комнате. */
const DUEL_ROOM = /^race:duel-\d+$/;
function isDuelRoom(key) { return DUEL_ROOM.test(String(key || '')); }
app.get('/getDuelRoom', (req, res) => {
  let best = null;
  gameState.rooms.forEach((set, key) => { if (!best && isDuelRoom(key) && set.size === 1) best = key.slice(5); });
  if (!best) { let i = 1; while (gameState.rooms.has('race:duel-' + i)) i++; best = 'duel-' + i; }
  res.json({ room: best });
});
/* Trials (идея #1592): комната race:trials-N. Каждый раунд один игрок — «ловкач»: он не бежит,
   а смотрит на карту и мешает — дёргает рычаги кликом и ставит на время шипы. Остальные бегут
   с 3 жизнями; кто первым финишировал — победил, никто не дошёл — победил ловкач. */
const TRIALS_ROOM = /^race:trials-\d+$/;
const TRIALS_MAX = 8;
function isTrialsRoom(key) { return TRIALS_ROOM.test(String(key || '')); }
app.get('/getTrialsRoom', (req, res) => {
  let best = null, bestN = -1;
  gameState.rooms.forEach((set, key) => { if (isTrialsRoom(key) && set.size < TRIALS_MAX && set.size > bestN) { best = key.slice(5); bestN = set.size; } });
  if (!best) { let i = 1; while (gameState.rooms.has('race:trials-' + i)) i++; best = 'trials-' + i; }
  res.json({ room: best });
});
const PRIVATE_CODE = /^p[a-z0-9]{6}$/;
function isPrivateRoom(roomName) {
  // годится и имя комнаты («war-pk3x9aq»), и ключ с режимом («race:pk3x9aq»)
  const n = String(roomName || '');
  return PRIVATE_CODE.test(n.slice(Math.max(n.lastIndexOf('-'), n.lastIndexOf(':')) + 1));
}
/* Настройки своей комнаты (идея #760, «#AddPrivateRooms»): в приватной комнате пряток хост —
   первый вошедший (ушёл — следующий) — задаёт время пряток и охоты, число искателей, лимит
   игроков, режим и карту. Действуют со следующего лобби/раунда. */
const HOST_VARIANTS = ['', 'classic', 'cops', 'hottrap', 'ninja', 'medic'];
function hsCfgClean(d) {
  const n = (v, lo, hi, def) => { const x = Math.round(Number(v)); return x >= lo && x <= hi ? x : def; };
  const c = { hideS: n(d && d.hideS, 10, 90, 30), roundS: n(d && d.roundS, 30, 600, 120), seekers: n(d && d.seekers, 1, 3, 1),
              limit: n(d && d.limit, 2, ROOM_FULL, ROOM_FULL), variant: HOST_VARIANTS.indexOf(d && d.variant) !== -1 ? d.variant : '', map: null,
              /* Столкновения между игроками (идея «build a tower»): включаются хостом,
                 движок ставит других игроков платформами «сквозь снизу» (см. roomCollide в game.html). */
              collide: !!(d && d.collide) };
  const m = d && d.map && require('./maps.js').find(d.map.author, d.map.mapName);
  if (m && require('./maps.js').familyOf(m.mapType) === 'hideAndSeek') c.map = { author: m.author, mapName: m.mapName };
  return c;
}
function hsHostOf(room, st) {
  const ids = hsMembers(room).map(m => m.id);
  if (!st.host || ids.indexOf(st.host) === -1) st.host = ids[0] || null;
  return st.host;
}
function hsHostInfo(room, st) {
  const h = hsHostOf(room, st), p = h && gameState.players.get(h);
  return { host: h, hostName: p ? p.name : '', cfg: st.cfg || null };
}
const hsLobbyMs = st => st.cfg ? st.cfg.hideS * 1000 : HS_LOBBY_MS;
const hsRoundMs = st => st.cfg ? st.cfg.roundS * 1000 : HS_ROUND_MS;
app.get('/hostMapList', (req, res) => {
  const all = require('./maps.js').allMaps().filter(m => !m.showcase && require('./maps.js').familyOf(m.mapType) === 'hideAndSeek')
    .sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 300);
  res.json({ maps: all.map(m => ({ author: m.author, mapName: m.mapName })) });
});
// есть ли комната с таким кодом (вход по коду: чтобы опечатка не заводила пустую комнату)
app.get('/getPrivateRoom', (req, res) => {
  const mode = cleanName(req.query.mode) || 'hideAndSeek';
  const room = cleanName(req.query.room).toLowerCase();
  if (!isPrivateRoom(room)) return res.json({ exists: false });
  const set = gameState.rooms.get(mode + ':' + room);
  res.json({ exists: !!set && set.size > 0, players: set ? set.size : 0, limit: ROOM_FULL });
});
app.get('/getBestRoom', (req, res) => {
  // чистим как имя комнаты в join: мусор в mode не заводит лишние ключи
  const mode = cleanName(req.query.mode) || 'hideAndSeek';
  const variant = mode === 'hideAndSeek' ? hsFixedOf(cleanName(req.query.variant) + '-1') : null;
  let best = null, bestCount = -1;
  gameState.rooms.forEach((set, key) => {
    if (key.indexOf(mode + ':') !== 0 || !roomVariantOk(mode, key, variant) || isPrivateRoom(key) || isDuelRoom(key) || isTrialsRoom(key)) return;
    const n = set.size;
    if (n >= ROOM_FULL) return;
    if (n > bestCount) { bestCount = n; best = key.slice(mode.length + 1); }
  });
  if (!best) {
    // свободных нет — создаём следующую по счёту
    const prefix = variant ? variant + '-' : 'room';
    let i = 1;
    while (gameState.rooms.has(mode + ':' + prefix + i)) i++;
    best = prefix + i;
    bestCount = 0;
  }
  res.json({ room: best, players: Math.max(0, bestCount) });
});

/* Список комнат режима для ручного выбора (см. hide-and-seek.html/race.html):
   старая обратная связь просила «светофор» — красный (полна), жёлтый
   (кто-то только что вышел — освобождается место), зелёный (свободно).
   Пустые комнаты тут не появляются вовсе: gameState.rooms не хранит
   комнату без единого игрока (см. join()/disconnect ниже) — свежую
   комнату всё так же даёт кнопка «Играть» через /getBestRoom. */
const ROOM_RECENT_LEFT_MS = 30000;
app.get('/getRoomList', (req, res) => {
  const mode = cleanName(req.query.mode) || 'hideAndSeek';
  const variant = mode === 'hideAndSeek' ? hsFixedOf(cleanName(req.query.variant) + '-1') : null;
  const now = Date.now();
  const list = [];
  gameState.rooms.forEach((set, key) => {
    if (key.indexOf(mode + ':') !== 0 || !roomVariantOk(mode, key, variant) || isPrivateRoom(key) || isDuelRoom(key) || isTrialsRoom(key)) return;
    const n = set.size;
    const status = n >= ROOM_FULL ? 'red'
                 : (now - (roomLeftAt.get(key) || 0) < ROOM_RECENT_LEFT_MS) ? 'yellow'
                 : 'green';
    // имена — как в /api/online, чтобы видно было, кто сейчас в комнате
    const names = Array.from(set).map(id => gameState.players.get(id)).filter(Boolean).map(p => p.name);
    list.push({ room: key.slice(mode.length + 1), players: n, status, names });
  });
  list.sort((a, b) => b.players - a.players);
  res.json({ rooms: list, limit: ROOM_FULL });
});

/* Публичный список того, кто сейчас в игре: те же имя/режим/комната,
   что и так видны любому зрителю прямо в самой игре — просто в одном
   JSON, а не по одному сокету на комнату. Используется, например,
   Discord-ботом для команды /online. Список режимов ограничен явно:
   join() принимает gameMode от клиента почти без проверки, и без
   фильтра сюда попадал бы любой мусорный "режим", которым кто-то
   решил бы подключиться. */
const PUBLIC_MODES = ['hideAndSeek', 'race'];

/* Комната игрока по имени (идея «Add a button Join to friends profile because
   it will be easier to join your friend»): профиль друга показывает кнопку
   Join, если он сейчас в открытой комнате. Те же ограничения, что у списка
   комнат: только публичные режимы, без приватных/дуэлей/испытаний. */
app.get('/roomOfPlayer', (req, res) => {
  const name = cleanName(req.query.name || '');
  if (!name) return res.json({ status: 'error', message: 'No name' });
  let found = null;
  gameState.rooms.forEach((set, key) => {
    if (found) return;
    const i = key.indexOf(':');
    if (i === -1) return;
    const mode = key.slice(0, i), roomName = key.slice(i + 1);
    if (PUBLIC_MODES.indexOf(mode) === -1 || isPrivateRoom(roomName) || isDuelRoom(key) || isTrialsRoom(key)) return;
    const inRoom = Array.from(set).some(id => (gameState.players.get(id) || {}).name === name);
    if (inRoom) found = { mode: mode, room: roomName };
  });
  if (found) return res.json({ status: 'success', mode: found.mode, room: found.room });
  res.json({ status: 'none' });
});

app.get('/api/online', (req, res) => {
  const modes = {};
  let total = 0;
  gameState.rooms.forEach((set, key) => {
    const i = key.indexOf(':');
    if (i === -1) return;
    const mode = key.slice(0, i), roomName = key.slice(i + 1);
    if (PUBLIC_MODES.indexOf(mode) === -1 || isPrivateRoom(roomName)) return;
    const names = Array.from(set)
      .map(id => gameState.players.get(id))
      .filter(Boolean)
      .map(p => p.name);
    if (!names.length) return;
    if (!modes[mode]) modes[mode] = {};
    modes[mode][roomName] = names;
    total += names.length;
  });
  res.json({ modes, total });
});

/* Снимок комнат для serversInfo.js: открытая сводка (живой текст на
   картах, /servers в Discord) и секретная страница владельца. Пустых
   комнат в gameState.rooms нет — см. /getRoomList выше. */
function serversSnapshot() {
  const now = Date.now(), rooms = [];
  gameState.rooms.forEach((set, key) => {
    const i = key.indexOf(':');
    if (i === -1) return;
    const mode = key.slice(0, i);
    if (PUBLIC_MODES.indexOf(mode) === -1 || isPrivateRoom(key)) return;
    const players = Array.from(set).map(id => gameState.players.get(id)).filter(Boolean);
    if (!players.length) return;
    const st = mode === 'hideAndSeek' ? hsRooms.get(key) : null;
    let map = st && st.map ? st.map.mapName + ' by ' + st.map.author : null;
    // общий раунд гонки — карта у комнаты одна (см. raceRooms)
    const rst = mode === 'race' ? raceRooms.get(key) : null;
    if (!map && rst && rst.map) map = rst.map.mapName + ' by ' + rst.map.author;
    if (!map && mode === 'race') {
      // в гонке карту знает каждый игрок сам — берём ту, что бежит больше всего народу
      const count = {};
      players.forEach(p => { if (p.raceStart && p.raceStart.key) count[p.raceStart.key] = (count[p.raceStart.key] || 0) + 1; });
      const top = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
      if (top) { const j = top.indexOf('|'); map = top.slice(j + 1) + ' by ' + top.slice(0, j); }
    }
    const live = st && (st.phase === 'lobby' || st.phase === 'round');
    // комнаты отдельных режимов (murder-1, team-1…) живут под ключом пряток, но показываются своим режимом
    const roomName = key.slice(i + 1);
    rooms.push({
      mode: (mode === 'hideAndSeek' && hsFixedOf(roomName)) || mode, room: roomName, players: players.length, limit: ROOM_FULL,
      status: players.length >= ROOM_FULL ? 'full' : now - (roomLeftAt.get(key) || 0) < ROOM_RECENT_LEFT_MS ? 'freeing' : 'open',
      names: players.map(p => p.name), map,
      phase: st ? st.phase : null, endsAt: live ? st.endsAt : null,
      seeker: st && st.phase === 'round' ? st.seekerName || null : null,
      caught: st && st.caughtSet ? st.caughtSet.size : 0, story: !!(st && st.storyMap)
    });
  });
  return { rooms, sockets: gameState.players.size };
}
require('./serversInfo.js').register(app, {
  snapshot: serversSnapshot,
  extra: () => ({ maps: require('./maps.js').allMaps().length,
                  accounts: Object.keys(accounts.getDb().users || {}).length,
                  discord: require('./discordBot.js').statusBrief ? require('./discordBot.js').statusBrief() : null })
});

app.get('/editor/index.html', (req, res) => res.redirect('/editor'));
app.get('/supporters/index.html', (req, res) => res.redirect('/leaderboard'));
app.get('/users/index.html', (req, res) => res.redirect('/users' + (req.originalUrl.split('?')[1] ? '?' + req.originalUrl.split('?')[1] : '')));
app.get('/mapsBrowser/index.html', (req, res) => res.redirect('/mapsBrowser'));
app.get('/editor/tutorial.html', (req, res) => res.redirect('/editor'));

// если аватарка не найдена — отдаём стандартную


// Оптимизированное состояние для 2000+ игроков
/* Короткий номер игрока. В снапшоте позиция едет 30 раз в секунду, и
   socket.id длиной в 20 символов занимал бы там больше места, чем сами
   координаты. Номер выдаётся при входе и живёт до выхода. */
let nidSeq = 0;

const gameState = {
  players: new Map(),
  chatMessages: new Map(),
  rooms: new Map(),
  activeAccounts: new Map(),   // ключ аккаунта -> socket.id, который сейчас им играет
  /* Наблюдатели (идеи #66/#3728/#4665/#4980/#4995 «Add Spectator mode»):
     вошли в комнату без своего персонажа — видят игру, камера свободная,
     чат наблюдателей видят только наблюдатели. */
  spectators: new Map(),       // socket.id -> { id, name, room, joinedAt }
  /* Голосовой чат: room -> Map(socket.id -> имя). Сервер только разносит
     WebRTC-сигналы и список говорящих (см. voice.js на клиенте). */
  voice: new Map(),
  stats: {
    totalPlayers: 0,
    totalRooms: 0
  }
};

/* Список наблюдателей комнаты — игрокам (показываем «смотрят: N») и самим
   наблюдателям (для камеры «следовать за игроком» список не нужен, но
   обновление списка держит их в курсе). */
function broadcastSpecList(room) {
  const names = [];
  gameState.spectators.forEach(s => { if (s.room === room) names.push(s.name); });
  io.to(room).emit('specList', { count: names.length, names: names.slice(0, 20) });
  io.to('spec:' + room).emit('specList', { count: names.length, names: names.slice(0, 20) });
}

// «Ушёл только что» — для жёлтого статуса в /getRoomList. Ключ — тот же,
// что и в gameState.rooms ("mode:room"). Старые записи не чистим: они
// либо перекрываются следующим выходом, либо просто больше не читаются,
// если комната опустела и удалилась из gameState.rooms.
const roomLeftAt = new Map();
const ROOM_FULL = 40;   // совпадает с LIMIT в /getBestRoom — комната считается полной с этого числа
const ALLOWED_GAME_MODES = new Set(['hideAndSeek', 'race']);
const MAX_ACTIVE_ROOMS = 2000;

/* ================== ПРЯТКИ: ФАЗЫ И РУЛЕТКА ИСКАТЕЛЯ ==================
   Комнаты hideAndSeek живут по фазам, которые задаёт сервер: лобби с
   рулеткой (30 сек: пока крутится рулетка и пока прячутся) и раунд охоты
   (2 минуты). Победителя рулетки выбирает сервер один раз — все клиенты
   комнаты показывают одинаковую рулетку и приходят к одному искателю.
   Шансы НЕ равны и меняются каждый раунд: у каждого свой случайный вес,
   недавние искатели получают вес поменьше — вчерашний «счастливчик»
   почти наверняка уступит очередь. */
const HS_LOBBY_MS    = Number(process.env.HS_LOBBY_MS) || 30000;   // рулетка + время спрятаться
const HS_ROUND_MS    = Number(process.env.HS_ROUND_MS) || 120000;  // охота — 2 минуты
const HS_WAIT_MS     = Number(process.env.HS_WAIT_MS) || 45000;    // отдельный режим ждёт игроков — короткими кругами
const HS_ROULETTE_MS = 6800;    // клиентская анимация укладывается в 10 секунд
/* Сколько пикселей надо реально пройти, чтобы награда за раунд/поимку
   засчиталась. Порог символический — любой играющий человек набирает
   его за секунды, а стоящий на месте скрипт не наберёт никогда. */
const HS_MIN_DIST = 200;
const hsRooms = new Map();      // 'hideAndSeek:roomN' -> состояние раунда

/* Начислить монеты игроку (по аккаунту) и уведомить его сокет, если он
   ещё на связи. accountsRef.creditCoins сам держит общий часовой лимит —
   тут только считаем сумму до нуля, если лимит уже выбран, и не шлём
   пустое уведомление. */
function hsCreditAndNotify(socket, name, amount, reason) {
  const credited = accountsRef.creditCoins(name, amount);
  if (credited <= 0) return;
  const u = accountsRef.getDb().users[accountsRef.key(name)];
  /* Челлендж «собери N монет за день» (см. dailyChallenge.js): монеты
     капают из многих мест, поэтому считаем их в единственной точке, где
     они реально начисляются на аккаунт. */
  if (u) dailyChallenge.bump(u, 'coins', credited);
  socket.emit('coinsAwarded', { amount: credited, coins: u ? (u.coins || 0) : 0, reason: reason });
}

/* ================== ГОНКА: ОЧКИ ЗА ФИНИШ ==================
   Табличка «Scores» в углу экрана во время Race — снимок текущей
   комнаты, не привязан к аккаунту (гость тоже видит себя в списке,
   просто его очки нигде не сохраняются). Обнуляется, когда игрок
   выходит из комнаты или переподключается новым сокетом. */
function raceScoreboard(room) {
  const set = gameState.rooms.get(room);
  if (!set) return [];
  return Array.from(set)
    .map(id => gameState.players.get(id))
    .filter(Boolean)
    .map(p => ({ name: p.name, score: p.raceLiveScore || 0 }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}
function broadcastRaceScores(io, room) {
  io.to(room).emit('raceScores', raceScoreboard(room));
}

/* ================== ГОНКА: ОБЩИЕ РАУНДЫ ==================
   Вся комната бежит одну карту с общим стартом (идеи 2019 года: Deathrun «побеждает только
   первый» и Last bro standing). Сервер выбирает карту, ведёт отсчёт перед стартом (игроки стоят
   на старте), раунд длится время карты (timeMin, иначе 2 минуты) и кончается раньше, когда все
   финишировали или выбыли. Цель раунда — из правил карты (goal, см. редактор):
     ''    — обычная гонка: финишируют все, очки за время;
     first — побеждает первый: после первого финиша остальным даётся RACE_FIRST_GRACE_MS,
             но очки и монеты только у первого;
     last  — Last bro standing (только с жизнями): у кого кончились жизни — выбыл до конца
             раунда; остался один — победил (финиш тоже победа).
   Story-комнаты сюда не попадают: там своя карта и свой лимит (см. story.html). */
const RACE_LOBBY_MS = Number(process.env.RACE_LOBBY_MS) || 5000;
const RACE_ROUND_MS = Number(process.env.RACE_ROUND_MS) || 120000;
const RACE_FIRST_GRACE_MS = 5000;
const raceRooms = new Map();      // 'race:roomN' -> состояние общего раунда
function raceRulesOf(m) {
  const r = { timeMin: 0, goal: '' };
  try {
    const d = m && m.mapData && JSON.parse(m.mapData);
    if (!d) return r;
    if ([1, 3, 5, 10].indexOf(d.timeMin) !== -1) r.timeMin = d.timeMin;
    if (d.goal === 'first') r.goal = 'first';
    else if (d.goal === 'last' && [1, 3, 5].indexOf(d.lives) !== -1) r.goal = 'last';
  } catch (e) { /* битая карта — обычная гонка */ }
  return r;
}
function raceIds(room) {
  const set = gameState.rooms.get(room);
  return set ? Array.from(set).filter(id => gameState.players.has(id)) : [];
}
function raceStartLobby(io, room, st) {
  clearTimeout(st.timer);
  // комната «Карта дня» (race:daily) всегда играет карту дня (см. dailyMap в maps.js)
  /* после раунда, где почти никто не дошёл, — карта полегче; где дошли почти все — потруднее */
  const MP = require('./maps.js'), mood = st.mood || '';
  const pred = mood === 'easy' ? (x => { const r = MP.finishRate(x); return r === null || r >= 0.5; })
    : mood === 'hard' ? (x => { const r = MP.finishRate(x); return r !== null && r < 0.6; }) : undefined;
  const m = /:daily$/.test(room) ? MP.dailyMap() : MP.randomFor('race', st.map ? st.map.mapName : '', pred);
  st.map = m ? { author: m.author, mapName: m.mapName } : null;
  st.rules = raceRulesOf(m);
  const duel = isDuelRoom(room);
  if (duel) st.rules.goal = 'first';           // в дуэли раунд выигрывает тот, кто финишировал первым
  const trials = isTrialsRoom(room);
  st.trickster = null;
  if (trials) {
    st.rules.goal = 'first';
    const ids = raceIds(room);
    if (ids.length >= 2) {
      // ловкачом — по очереди: следующий после прошлого
      const i = ids.indexOf(st.trickLast);
      st.trickster = ids[(i + 1) % ids.length];
      st.trickLast = st.trickster;
    }
  }
  st.phase = 'lobby';
  st.roundNum++;
  st.finished = []; st.out = new Set(); st.ending = false; st.winner = null; st.members = new Set();
  st.skip = new Set();
  st.endsAt = Date.now() + RACE_LOBBY_MS;
  io.to(room).emit('racePhase', { phase: 'lobby', map: st.map, msLeft: RACE_LOBBY_MS, goal: st.rules.goal, roundNum: st.roundNum, mood, trials: raceTrialsInfo(room, st) });
  // карт гонки нет вовсе — заглядываем снова, вдруг владелец добавит
  // дуэль начинается, только когда соперник на месте
  st.timer = setTimeout(() => st.map && (!duel || raceIds(room).length >= 2) && (!trials || raceIds(room).indexOf(st.trickster) !== -1) ? raceStartRound(io, room, st) : raceStartLobby(io, room, st),
                        st.map ? RACE_LOBBY_MS : 15000);
  if (duel) io.to(room).emit('duelScore', { wins: st.duelWins || {}, waiting: raceIds(room).length < 2 });
}
function raceStartRound(io, room, st) {
  const ms = st.rules.timeMin ? st.rules.timeMin * 60000 : RACE_ROUND_MS;
  st.phase = 'round';
  st.endsAt = Date.now() + ms;
  st.members = new Set(raceIds(room).filter(id => id !== st.trickster));     // кто стартовал — только их ждём на финише (ловкач не бежит)
  if (st.map) require('./maps.js').countPlay(st.map.author, st.map.mapName);   // счётчик игр карты
  io.to(room).emit('racePhase', { phase: 'round', map: st.map, msLeft: ms, goal: st.rules.goal, roundNum: st.roundNum, trials: raceTrialsInfo(room, st) });
  st.timer = setTimeout(() => raceEndRound(io, room, st, 'time'), ms);
}
function raceEndRound(io, room, st, why) {
  if (st.phase !== 'round') return;
  clearTimeout(st.timer);
  // Trials: никто из бегущих не дошёл — победил ловкач
  if (st.trickster && !st.winner && gameState.players.get(st.trickster)) {
    st.winner = gameState.players.get(st.trickster).name;
    raceCreditWin(io, st.trickster);
  }
  const started = st.members ? st.members.size : 0;
  if (st.map && started) require('./maps.js').raceStat(st.map.author, st.map.mapName, started, st.finished.length);
  const rate = started ? st.finished.length / started : 0.5;
  st.mood = !started || isDuelRoom(room) ? '' : rate < 0.34 ? 'easy' : rate >= 0.75 && started >= 2 ? 'hard' : '';
  io.to(room).emit('raceResult', { why, goal: st.rules.goal, winner: st.winner,
    places: st.finished.slice(0, 10).map(f => ({ name: f.name, place: f.place })) });
  raceStartLobby(io, room, st);
}
function raceSoonEnd(io, room, st, ms) {
  if (st.ending) return;
  st.ending = true;
  clearTimeout(st.timer);
  st.timer = setTimeout(() => raceEndRound(io, room, st, 'done'), ms);
}
// все стартовавшие и оставшиеся в комнате финишировали или выбыли — раунд можно заканчивать
function raceCheckDone(io, room, st) {
  if (st.phase !== 'round' || st.ending) return;
  const ids = raceIds(room).filter(id => st.members.has(id));
  if (!ids.length) return;
  const done = id => st.out.has(id) || st.finished.some(f => f.id === id);
  if (st.rules.goal === 'last' && st.members.size >= 2) {
    const alive = ids.filter(id => !st.out.has(id));
    if (alive.length <= 1) {
      const w = alive.length && gameState.players.get(alive[0]);
      st.winner = w ? w.name : null;
      if (w) raceCreditWin(io, w.id);
      raceSoonEnd(io, room, st, 2000);
      return;
    }
  }
  if (ids.every(done)) raceSoonEnd(io, room, st, 2000);
}
// победителю Last bro standing, который не дошёл до финиша, — монеты как за финиш
function raceCreditWin(io, id) {
  const sock = io.sockets.sockets.get(id);
  const acct = sock && sessionName(sock.handshake.headers.cookie);
  if (acct) hsCreditAndNotify(sock, acct, 1 + Math.floor(Math.random() * 5), 'raceFinish');
}
/* Честный финиш (его уже проверил raceFinish) на карте общего раунда. Возвращает false, если
   по правилам раунда этот финиш ничего не приносит: «побеждает первый» — не первый,
   Last bro standing — уже есть победитель или игрок выбыл. */
function raceTrialsInfo(room, st) {
  if (!isTrialsRoom(room)) return null;
  const p = st.trickster && gameState.players.get(st.trickster);
  return { trickster: st.trickster || null, name: p ? p.name : '', lives: 3 };
}
function raceOnFinish(io, player, mapKey, ms) {
  const st = raceRooms.get(player.room);
  if (!st || st.phase !== 'round' || !st.map || mapKey !== st.map.author + '|' + st.map.mapName) return true;
  if (st.trickster === player.id) return false;          // ловкач Trials не бежит
  if (st.out.has(player.id) || st.finished.some(f => f.id === player.id)) return false;
  const place = st.finished.length + 1;
  st.finished.push({ id: player.id, name: player.name, place, ms });
  io.to(player.room).emit('raceFinished', { id: player.id, name: player.name, place, ms });
  if (st.rules.goal === 'first' || st.rules.goal === 'last') {
    if (place !== 1) return false;
    st.winner = player.name;
    if (isDuelRoom(player.room)) {
      if (!st.duelWins) st.duelWins = {};
      st.duelWins[player.name] = (st.duelWins[player.name] || 0) + 1;
      io.to(player.room).emit('duelScore', { wins: st.duelWins, winner: player.name });
    }
    raceSoonEnd(io, player.room, st, st.rules.goal === 'first' ? RACE_FIRST_GRACE_MS : 2000);
    return true;
  }
  raceCheckDone(io, player.room, st);
  return true;
}
function raceOnJoin(io, socket, room, roomName) {
  if (roomName.indexOf('story_') === 0) return;
  let st = raceRooms.get(room);
  if (!st) {
    st = { phase: 'lobby', roundNum: 0, map: null, rules: { timeMin: 0, goal: '' }, timer: null,
           finished: [], out: new Set(), members: new Set(), ending: false, winner: null, endsAt: 0 };
    raceRooms.set(room, st);
    raceStartLobby(io, room, st);
    return;
  }
  socket.emit('raceState', { phase: st.phase, map: st.map, msLeft: Math.max(0, st.endsAt - Date.now()),
    goal: st.rules.goal, roundNum: st.roundNum, trials: raceTrialsInfo(room, st),
    finished: st.finished.map(f => ({ id: f.id, name: f.name, place: f.place })), out: Array.from(st.out) });
}
function raceOnLeave(io, room) {
  const st = raceRooms.get(room);
  if (!st) return;
  if (!raceIds(room).length) { clearTimeout(st.timer); raceRooms.delete(room); return; }
  raceCheckDone(io, room, st);
}

function hsMembers(room) {
  const set = gameState.rooms.get(room);
  if (!set) return [];
  return Array.from(set)
    .map(id => gameState.players.get(id))
    .filter(Boolean)
    .map(p => ({ id: p.id, name: p.name }));
}

/* Шансы: у каждого свой, каждый раунд новые. Возвращаем доли (сумма 1),
   чтобы те же числа ушли клиентам и показывались в углу экрана. */
function hsChances(members, st) {
  if (members.length <= 1) return members.map(() => 1);
  const w = members.map(m => {
    let x = 1 + Math.random() * 9;                // базовый вес 1..10, свой у каждого
    if (m.id === st.lastSeeker) x *= 0.25;        // был искателем в прошлом раунде — вчетверо меньше
    else if (m.id === st.prevSeeker) x *= 0.5;    // позапрошлый — вдвое меньше
    // пожелание игрока (кнопка в игре): хочет искать — втрое чаще, хочет прятаться — впятеро реже
    const pp = gameState.players.get(m.id);
    if (pp && pp.hsPref === 'seek') x *= 3;
    else if (pp && pp.hsPref === 'hide') x *= 0.2;
    return x;
  });
  const total = w.reduce((a, b) => a + b, 0) || 1;
  return w.map(x => x / total);
}

/* Взвешенный жребий по готовым долям. */
function hsPick(members, chances) {
  if (members.length <= 1) return members.length ? members[0].id : null;
  let r = Math.random();
  for (let i = 0; i < members.length; i++) { r -= chances[i]; if (r <= 0) return members[i].id; }
  return members[members.length - 1].id;
}

/* Крутить рулетку: выбрать искателя и разослать комнате состав карточек.
   Если до конца лобби осталось меньше, чем длится анимация, лобби
   удлиняется — рулетка никогда не обрывается на середине. */
function hsSpin(io, room, st) {
  const members = hsMembers(room);
  if (!members.length) return;
  const chances = hsChances(members, st);
  const winner = members.find(m => m.id === hsPick(members, chances)) || members[0];
  st.prevSeeker = st.lastSeeker;
  st.lastSeeker = winner.id;
  st.seekerId = winner.id;
  st.seekerName = winner.name;
  /* Варианты (см. hsPickVariant): в Murder Mystery победитель жребия — убийца, а шериф —
     случайный из остальных; в Cops and Robbers он первый коп, остальных копов тянем тем же
     жребием, по тем же шансам. */
  st.sheriffId = null; st.sheriffName = ''; st.copIds = null;
  if (st.variant === 'murder') {
    const rest = members.filter(m => m.id !== winner.id);
    if (rest.length >= 2) {
      const s = rest[Math.floor(Math.random() * rest.length)];
      st.sheriffId = s.id; st.sheriffName = s.name;
    }
  } else if (hsTeamVariant(st.variant)) {
    hsTeamSetup(st, members);
    st.seekerId = null; st.seekerName = '';          // искателя в командных вариантах нет
  } else if (st.variant === 'cops') {
    const k = Math.max(1, Math.floor(members.length / 3));
    const cops = [winner.id];
    const pool = members.map((m, i) => ({ id: m.id, c: chances[i] })).filter(x => x.id !== winner.id);
    while (cops.length < k && pool.length) {
      let r = Math.random() * (pool.reduce((a, x) => a + x.c, 0) || 1), j = 0;
      for (; j < pool.length - 1; j++) { r -= pool[j].c; if (r <= 0) break; }
      cops.push(pool[j].id);
      pool.splice(j, 1);
    }
    st.copIds = cops;
  } else if (st.variant === 'wait' || (war.isWar(st.variant) && st.variant !== 'bro') || party.isGame(st.variant) || adventure.isAdv(st.variant)) {
    st.seekerId = null; st.seekerName = '';          // в войне и мини-играх искателя нет; в Bro RED победитель жребия — Bro RED
  }
  // убийца тайный: ни рулетки с победителем, ни шансов — каждому только его роль (hsSecret);
  // в командных вариантах и в войне (кроме Bro RED) победителя рулетки тоже нет
  const secret = st.variant === 'murder';
  const teamVar = hsTeamVariant(st.variant);
  const noPick = secret || teamVar || (hsNoHunt(st.variant) && st.variant !== 'bro');
  const left = st.endsAt - Date.now();
  if (left < HS_ROULETTE_MS + 2000) {
    st.endsAt = Date.now() + HS_ROULETTE_MS + 2000;
    clearTimeout(st.timer);
    st.timer = setTimeout(() => hsStartRound(io, room, st), st.endsAt - Date.now());
  }
  io.to(room).emit('hsRoulette', {
    // шанс уходит вместе с составом — клиент рисует его в углу и на карточках
    players: noPick ? [] : members.map((m, i) => ({ id: m.id, name: m.name,
                                      chance: Math.round(chances[i] * 1000) / 10 })),
    winnerId: noPick ? null : st.seekerId,
    teams: teamVar ? hsTeamsObj(st) : null, bases: teamVar ? st.bases : null, points: st.domPoints || null,
    variant: st.variant || 'classic',
    // отдельный режим ещё не начался: мало игроков или на карте нет укрытий
    fixed: st.fixedVariant || null, need: hsFixedMin(st.fixedVariant),
    wait: (st.fixedWait = hsFixedWait(st, members.length)),
    cops: st.copIds ? members.filter(m => st.copIds.indexOf(m.id) !== -1) : null,
    duration: HS_ROULETTE_MS,
    msLeft: st.endsAt - Date.now(),
    roundNum: st.roundNum,
    // apoc-раунд крутит ту же рулетку искателя — победитель в нём "пациент
    // ноль", а не обычный искатель (см. runRoulette/runModeRoulette в game.js)
    apoc: !!st.apoc,
    shop: war.tokensOn(st),         // есть ли в этой комнате жетоны и магазин
    // приключение: у кого какой класс (выбирают в лобби, см. pickClass в adventure.js)
    advCls: st.fixedVariant === 'adventure' ? adventure.classes(st, members) : null
  });
  /* Murder Mystery: каждый появляется в своей случайной точке — на одном из укрытий карты или на
     обычном старте (идея 2019 года: «5 spawns ... no one knows who is it»), чтобы с первых секунд
     нельзя было проследить, кто есть кто. */
  if (secret) {
    const pts = [null].concat((st.spots || []).slice(0, 59));
    for (let i = pts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = pts[i]; pts[i] = pts[j]; pts[j] = t; }
    members.forEach((m, i) => io.to(m.id).emit('hsSecret', { role: hsSecretRole(st, m.id), at: pts[i % pts.length] }));
  }
}
function hsSecretRole(st, id) {
  return id === st.seekerId ? 'murderer' : id === st.sheriffId ? 'sheriff' : 'innocent';
}

/* Раунд закончился — начисляем прячущимся, которых так и не поймали.
   Считаем только тех, кто был в комнате С НАЧАЛА раунда (st.roundMembers,
   снятый в hsStartRound): иначе можно было бы забежать в комнату за
   секунду до конца и получить монеты ни за что. Досрочный конец через
   hsOnCaught сюда тоже заходит, но там пойманы все — наградивших не
   найдётся, и цикл просто ничего не сделает. */
/* Очки Hide and Seek: продержаться раунд хайдером стоит заметно дороже
   одной поимки, но охотник за раунд ловит нескольких — за вечер у обеих
   ролей выходит сопоставимо, и таблица не превращается в рейтинг одних
   только сикеров. Начисляет их сервер, как и очки Race. */
const HS_PTS_SURVIVE = 10;
const HS_PTS_CATCH = 4;

/* Счётчики для автоматических рангов (см. ranks.js): сколько раундов
   сыграно в каждой роли и сколько из них удачно. Это не награда и не
   валюта — чистая статистика навыка, поэтому живёт прямо в аккаунте и
   никаких журналов под себя не заводит. */
function hsStat(name, fn) {
  try {
    const u = accountsRef.getDb().users[accountsRef.key(name)];
    if (!u) return;
    fn(u);
    accountsRef.save();
  } catch (e) { /* статистика рангов не должна ронять раунд */ }
}

/* Лучшее время на КОНКРЕТНОЙ карте — медали за время (см. rankForTime в
   ranks.js), отдельная система поверх hsHide/hsSurv/hsSeek/hsCat выше: та
   считает ранг по ВСЕЙ игре сразу, эта — даёт букву на одну карту, которую
   расставляет сам владелец (см. /owner/setMapRankTiers в maps.js). Для
   хайдера лучше — дольше (hiderMs), для искателя — быстрее (seekerMs);
   обновляем только если новый результат действительно лучше прежнего. */
function hsCreditMapBest(acct, mapKey, role, ms) {
  if (!acct || !mapKey || !(ms >= 0)) return;
  hsStat(acct, (u) => {
    if (!u.hsMapBest || typeof u.hsMapBest !== 'object') u.hsMapBest = {};
    const e = u.hsMapBest[mapKey] || (u.hsMapBest[mapKey] = {});
    if (role === 'hider') { if (!(e.hiderMs >= ms)) e.hiderMs = ms; }
    else { if (!(e.seekerMs <= ms)) e.seekerMs = ms; }
  });
}

/* Battle Royale (#84): раз в секунду считаем текущий радиус зоны и выталкиваем
   наружу всех, кто за границей, — как пойманных (hsDoInfect). Радиус линейно
   падает от r0 к rMin за shrinkMs; координаты — те же серверные position, что
   и у поимки, так что «поймать границей» подделать нельзя. */
function hsBrTick(io, room, st) {
  if (st.phase !== 'round' || st.caughtSent || !st.brZone) return;
  const z = st.brZone;
  const t = Math.min(1, Math.max(0, (Date.now() - (z.ms || Date.now())) / (z.shrinkMs || 75000)));
  z.r = Math.max(z.rMin || 300, Math.round(z.r0 - (z.r0 - (z.rMin || 300)) * t));
  io.to(room).emit('brZone', { cx: z.cx, cy: z.cy, r: z.r, r0: z.r0, rMin: z.rMin });
  (st.roundMembers || []).forEach((m) => {
    if (st.caughtSet.has(m.id) || (st.rescued && st.rescued.has(m.id))) return;
    const p = gameState.players.get(m.id);
    if (!p || !p.position) return;
    if (Math.hypot(p.position.x - z.cx, p.position.y - z.cy) > z.r) hsDoInfect(io, room, st, m.id, p, 'zone');
  });
}

/* Tag (#1283): каждые полсекунды всем текущим ловящим капает время «с меткой».
   В конце раунда побеждает тот, у кого его меньше всего (см. hsAwardRoundEnd). */
function hsTagTick(room, st) {
  if (st.phase !== 'round' || st.caughtSent || st.variant !== 'tag' || !st.tagMs) return;
  (st.seekerIds || new Set()).forEach((id) => { if (st.tagMs.has(id)) st.tagMs.set(id, st.tagMs.get(id) + 500); });
}

function hsAwardRoundEnd(io, room, st) {
  if (st.variant === 'wait') return;          // ожидание игроков — не раунд, наград нет
  const members = st.roundMembers || [];
  if (party.isGame(st.variant)) { party.award(st, room); return; }
  if (adventure.isAdv(st.variant)) { adventure.award(st, room); return; }
  if (war.isWar(st.variant) && st.war) {
    // награда — тем победителям, кто в бою действительно двигался
    const odo0 = new Map(members.map(m => [m.id, m.odo || 0]));
    war.award(st, room, (id) => {
      const p = gameState.players.get(id);
      return !!p && odo0.has(id) && (p.odo || 0) - odo0.get(id) >= HS_MIN_DIST;
    });
    return;
  }
  // командные варианты: монеты и очки — победившей команде (кто играл раунд с начала и двигался)
  if (hsTeamVariant(st.variant) && (st.ctf || st.dom || st.soc || st.beds)) {
    const win = hsTeamWinner(st);
    if (!win) return;
    members.forEach((m) => {
      if (hsTeamOf(st, m.id) !== win) return;
      const sock = io.sockets.sockets.get(m.id), p = gameState.players.get(m.id);
      if (!sock || !p || (p.odo || 0) - (m.odo || 0) < HS_MIN_DIST) return;
      const acct = sessionName(sock.handshake.headers.cookie);
      if (!acct) return;
      hsCreditAndNotify(sock, acct, 1 + Math.floor(Math.random() * 5), 'hsWin');
      accountsRef.creditHsScore(acct, HS_PTS_SURVIVE);
    });
    return;
  }
  /* Tag (#1283): победитель — тот, кто был ловящим меньше всех (ничего не поймавшие — 0).
     Награда только ему; остальным — ничего, как выбывшим в обычных прятках. */
  if (st.variant === 'tag' && st.tagMs) {
    let winId = null, best = Infinity;
    members.forEach((m) => {
      if (!st.tagMs.has(m.id)) return;
      const p = gameState.players.get(m.id);
      if (!p || (p.odo || 0) - (m.odo || 0) < HS_MIN_DIST) return;
      const t = st.tagMs.get(m.id) || 0;
      if (t < best) { best = t; winId = m.id; }
    });
    if (winId) {
      const sock = io.sockets.sockets.get(winId), p = gameState.players.get(winId);
      const acct = sock && sessionName(sock.handshake.headers.cookie);
      if (sock && acct && p) {
        hsCreditAndNotify(sock, acct, 3 + Math.floor(Math.random() * 4), 'hsWin');
        accountsRef.creditHsScore(acct, HS_PTS_SURVIVE);
        io.to(room).emit('tagWinner', { name: p.name });
      }
    }
    return;
  }
  const caught = st.caughtSet || new Set();
  const mapKey = st.map ? (st.map.author + '|' + st.map.mapName) : null;
  /* Hot Trap: искатель поймал норму — монеты ему; не поймал — «сгорел», и все уцелевшие получают
     награду как обычно (ниже). Итог — всем в комнате. */
  if (st.variant === 'hottrap') {
    const got = members.filter(m => caught.has(m.id)).length, quota = st.trapQuota || 1, okTrap = got >= quota;
    io.to(room).emit('hotTrap', { ok: okTrap, got, quota, seeker: st.seekerName || '' });
    const sSock = okTrap && st.seekerId && io.sockets.sockets.get(st.seekerId);
    const sAcct = sSock && sessionName(sSock.handshake.headers.cookie);
    if (sAcct) { hsCreditAndNotify(sSock, sAcct, 3 + Math.floor(Math.random() * 4), 'hsWin'); accountsRef.creditHsScore(sAcct, HS_PTS_SURVIVE); }
  }
  members.forEach((m) => {
    if (caught.has(m.id)) return;
    const sock = io.sockets.sockets.get(m.id);
    if (!sock) return;                    // отключился — эту сессию уже не найти
    /* «Дожил до конца раунда» само по себе наградой быть не может: зайти
       в комнату и не трогать клавиатуру две минуты умеет и скрипт, и это
       была самая дешёвая ферма монет в игре — раунд за раундом, без
       единого действия. Платим только тому, кто по серверному одометру
       (см. movePlayer) действительно двигался в этом раунде. */
    const p = gameState.players.get(m.id);
    if (!p || (p.odo || 0) - (m.odo || 0) < HS_MIN_DIST) return;
    const acct = sessionName(sock.handshake.headers.cookie);
    if (!acct) return;                    // гость
    hsCreditAndNotify(sock, acct, 1 + Math.floor(Math.random() * 5), 'hsWin');
    /* Last Bro Standing / Battle Royale: выживший в конце — «последний Бро»,
       повышенная награда поверх обычной (см. hsDoInfect, где он объявлен). */
    if (st.variant === 'lbs' || st.variant === 'br') {
      const left = (st.roundMembers || []).filter(x => !caught.has(x.id));
      if (left.length === 1 && left[0].id === m.id) hsCreditAndNotify(sock, acct, 4 + Math.floor(Math.random() * 5), 'hsWin');
    }
    require('./quests.js').track(acct, 'hs_survive_hider');
    /* Челлендж «пережди 2 раунда хайдером» (см. dailyChallenge.js): дожил
       до конца раунда, двигаясь всё раунд — тот же честный критерий, что
       и у монет выше. */
    {
      const cu = accountsRef.getDb().users[accountsRef.key(acct)];
      if (cu) { dailyChallenge.bump(cu, 'hsSurvive', 1); accountsRef.save(); }
    }
    // очки режима — отдельно от монет, для своей таблицы лидеров
    accountsRef.creditHsScore(acct, HS_PTS_SURVIVE);
    hsStat(acct, (s) => { s.hsHide = (s.hsHide || 0) + 1; s.hsSurv = (s.hsSurv || 0) + 1; });
    // дожил до конца раунда без поимки — лучший возможный результат хайдером на этой карте
    hsCreditMapBest(acct, mapKey, 'hider', HS_ROUND_MS);
  });
}

/* Story-сессия Hide and Seek: у комнаты есть общий лимит времени на всю
   игру (а не на раунд), выставленный владельцем приглашения в story.html.
   Таймер st.storyTimer стоит отдельно от обычного st.timer (лобби/раунд)
   и по истечении лимита обрывает цикл лобби↔раунд насовсем — комната не
   удаляется (это делает hsOnLeave), просто больше не переключает фазы. */
function hsEndStory(io, room, st) {
  if (st.phase === 'storyEnd') return;
  clearTimeout(st.timer);
  st.phase = 'storyEnd';
  io.to(room).emit('hsPhase', { phase: 'storyEnd' });
}

/* Карту комнаты выбирает сервер и рассылает всем. Раньше каждый клиент
   сам дёргал /getRandomMap, и в одной комнате игроки оказывались на
   РАЗНЫХ картах: чужие координаты приходили верные, но ложились на
   другую геометрию — отсюда и «персонаж парит в воздухе» у одного, хотя
   у себя он стоит на платформе. Story-комнаты сюда не попадают: там
   карта задана приглашением (см. story.js) и не меняется всю сессию. */
function hsPickMap(st) {
  st.mapVoted = false;
  if (st.storyMap) return;                     // карта из приглашения — не трогаем
  // за следующую карту голосовали во время охоты — берём победившую (см. hsOpenVote)
  const won = hsVoteWinner(st);
  st.vote = null;
  if (won && require('./maps.js').find(won.author, won.mapName)) {
    st.map = { author: won.author, mapName: won.mapName };
    st.mapVoted = true;
    return;
  }
  // карту выбрал хост своей комнаты
  if (st.cfg && st.cfg.map && require('./maps.js').find(st.cfg.map.author, st.cfg.map.mapName)) {
    st.map = { author: st.cfg.map.author, mapName: st.cfg.map.mapName };
    return;
  }
  const prev = st.map ? st.map.mapName : '';
  // комната отдельного режима берёт и карты своего вида (Map Editor → War и т.п.), и карты пряток
  const m = require('./maps.js').randomFor(st.fixedVariant ? [st.fixedVariant, 'hideAndSeek'] : 'hideAndSeek', prev, hsMapOk(st));
  st.map = m ? { author: m.author, mapName: m.mapName } : null;
}

/* Голосование за следующую карту: во время охоты комнате предлагается до
   HS_VOTE_OPTIONS карт, каждый может выбрать одну (и передумать), а в
   начале следующего лобби берётся карта с большинством голосов. Ничья —
   жребий среди лидеров; никто не проголосовал — жребий среди предложенных.
   Если карт для выбора меньше двух, голосования нет — карту, как и раньше,
   выбирает сервер. Story-комнаты не голосуют: их карта задана приглашением. */
const HS_VOTE_OPTIONS = 3;
function hsOpenVote(io, room, st) {
  st.vote = null;
  if (st.storyMap) return;
  const cand = require('./maps.js').candidatesFor(st.fixedVariant ? [st.fixedVariant, 'hideAndSeek'] : 'hideAndSeek', st.map ? st.map.mapName : '', HS_VOTE_OPTIONS, hsMapOk(st));
  if (cand.length < 2) return;
  st.vote = { options: cand.map(m => ({ author: m.author, mapName: m.mapName })), votes: new Map() };
  io.to(room).emit('hsVote', hsVoteState(st));
}
function hsVoteCounts(st) {
  const counts = st.vote.options.map(() => 0);
  st.vote.votes.forEach((i) => { if (counts[i] !== undefined) counts[i]++; });
  return counts;
}
function hsVoteState(st) {
  return st && st.vote ? { options: st.vote.options, counts: hsVoteCounts(st) } : null;
}
function hsVoteWinner(st) {
  if (!st.vote || !st.vote.options.length) return null;
  const counts = hsVoteCounts(st);
  const best = Math.max.apply(null, counts);
  const top = st.vote.options.filter((o, i) => counts[i] === best);
  return top[Math.floor(Math.random() * top.length)];
}
// одна и та же подпись карты во всех событиях комнаты
function hsMapOf(st) {
  return st && st.map ? { author: st.map.author, mapName: st.map.mapName } : null;
}

/* Карта раунда может быть Zombie Apocalypse — читаем это прямо из её
   JSON (тот же o.apoc, что выставляет редактор, см. window.getEditorMap)
   и ищем метку зомби (type:"zombie", она одна — см. findZombie() в
   редакторе). Без метки apoc-карта всё равно не ломает раунд: просто
   играется как обычная, с человеком-искателем (см. hsStartLobby) —
   включить модификатор без зомби на карте вполне можно, это не ошибка. */
function hsApplyApoc(st) {
  st.apoc = false;
  st.hasPoison = false;
  st.spots = [];
  st.cannons = [];
  st.helis = [];
  st.advMap = null;
  if (!st.map) return;
  try {
    const rec = require('./maps.js').find(st.map.author, st.map.mapName);
    const data = rec && rec.mapData && JSON.parse(rec.mapData);
    const list = (data && (Array.isArray(data) ? data : data.objects)) || [];
    // укрытия карты — базы и точки командных вариантов (см. hsTeamSetup): до них автор
    // карты и так рассчитывал добежать
    st.socSolids = soccer.solidsOf(list);   // от этих блоков отскакивает мяч футбола
    st.spots = list.filter(o => o && o.hideSpot === true && Number.isFinite(+o.x) && Number.isFinite(+o.y)).slice(0, 60)
      .map(o => ({ x: +o.x, y: +o.y, w: Math.max(1, Math.min(2000, +o.w || 1)), h: Math.max(1, Math.min(2000, +o.h || 1)) }));
    /* пушки «Пиратской войны» (см. war.js) — в том же порядке, что и у клиента в карте (см.
       gunList в game.js): по номеру пушки клиент и сервер понимают, из какой выстрелили */
    const fin = (v, lo, hi) => Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : 0;
    // вертолёты спасения зомби-карты (см. hsRescue): только их прямоугольники
    st.helis = list.filter(o => o && o.type === 'heli').slice(0, 8)
      .map(o => ({ x: fin(o.x, -1e5, 1e5), y: fin(o.y, -1e5, 1e5), w: 160, h: 90 }));
    st.cannons = list.filter(o => o && o.type === 'cannon').slice(0, 24)
      .map(o => ({ x: fin(o.x, -1e5, 1e5), y: fin(o.y, -1e5, 1e5), w: 72, h: 44, aim: fin(o.aim, -360, 360) }));
    // приключение: этажи и враги или волны (см. adventure.js) — их пишет только встроенная карта
    st.advMap = data && !Array.isArray(data) ? (adventure.parseMap(data.adv) || adventure.fromObjects(list)) : null;
    if (!data || !data.apoc || (st.fixedVariant && st.fixedVariant !== 'party')) return;
    // яд на зомби-карте заражает прячущегося (см. hsPoisoned)
    st.hasPoison = list.some(o => o && o.deadly === true);
    let zb = null;
    for (let i = 0; i < list.length; i++) {
      if (list[i] && list[i].type === 'zombie') { zb = list[i]; break; }
    }
    if (!zb) return;
    st.apoc = true;
  } catch (e) { /* карта повреждена/не найдена — без зомби-режима в этом раунде */ }
}

/* Режимы из идей 2019 года разложены по смыслу (вариант раунда — st.variant):
     Hide and Seek («room1» и т.п.) — ловят прячущихся:
       classic — искатель ловит, пойманный выбывает;
       zombie  — карта Zombie Apocalypse (см. hsApplyApoc): пойманный сам охотится;
       cops    — Cops and Robbers, когда комната большая (от HS_COPS_MIN): одному искателю там
                 не справиться, поэтому треть комнаты — копы; пойманный грабитель замирает,
                 другой грабитель освобождает его касанием; все пойманы разом — копы победили.
                 Через раунд с classic, два раза подряд — нет;
     Murder Mystery («murder-1») — отдельный режим: роли тайные; убийца выбивает касанием,
                 шериф ловит убийцу касанием (невиновному его касание ничего не делает), а
                 убийца, сам тронувший шерифа, проигрывает. Втроём и больше, иначе тайны нет;
     Team Battle («team-1») — отдельный командный режим, раунды по очереди:
       ctf     — Capture the Flag: флаги на двух самых далёких укрытиях карты; донёс вражеский
                 флаг до своего — очко, HS_CTF_WIN очков — победа;
       dom     — Domination: до трёх точек захвата на укрытиях; каждая своя точка — очко
                 в секунду, HS_DOM_WIN очков — победа.
                 С двух игроков и только на картах хотя бы с двумя укрытиями (см. hsMapOk).
   Пока отдельному режиму не хватает игроков или карта не подходит, в комнате обычные прятки
   (см. hsFixedWait). HS_VARIANT задаёт вариант принудительно (для тестов), если он из семьи
   этой комнаты и для него всего хватает. */
const HS_COPS_MIN = Number(process.env.HS_COPS_MIN) || 6;
const HS_MURDER_GRACE_MS = Number(process.env.HS_MURDER_GRACE_MS) || 20000;
// Hot Trap: раунд короче обычного, норма — треть прячущихся (минимум один)
const HS_TRAP_MS = Number(process.env.HS_TRAP_MS) || 75000;
const HS_TRAP_SHARE = 1 / 3;
const HS_FIXED = { murder: { min: 3 }, team: { min: 2, team: true }, war: { min: 2 }, party: { min: 2 }, adventure: { min: 1 } };
function hsFixedOf(roomName) {
  const m = /^(murder|team|war|party|adventure)-(\d+|p[a-z0-9]{6})$/.exec(String(roomName || ''));
  return m ? m[1] : null;
}
function hsFixedMin(f) { return HS_FIXED[f] ? HS_FIXED[f].min : 2; }
// карты отдельного режима: без Zombie Apocalypse (кроме «Вечеринки» — там и зомби-раунды), командному — хотя бы два укрытия
function hsMapOk(st) {
  if (!st.fixedVariant) return null;
  const team = HS_FIXED[st.fixedVariant].team;
  return (m) => {
    // встроенный уровень другого режима (см. BUILTIN в maps.js) — не сюда
    if (m.only && [].concat(m.only).indexOf(st.fixedVariant) === -1) return false;
    const d = JSON.parse(m.mapData);
    // приключение — только на картах с его описанием (HS_VARIANT в тестах выбирает башню или оборону)
    if (st.fixedVariant === 'adventure') {
      const am = (d && adventure.parseMap(d.adv)) || adventure.fromObjects(d && (Array.isArray(d) ? d : d.objects));
      return !!am && (!adventure.isAdv(process.env.HS_VARIANT) || am.kind === process.env.HS_VARIANT);
    }
    if (!d || (d.apoc && st.fixedVariant !== 'party')) return false;
    const list = Array.isArray(d) ? d : (d.objects || []);
    return !team || list.filter(o => o && o.hideSpot === true).length >= 2;
  };
}
const HS_CTF_WIN = 3;
const HS_TEAM_NAMES = ['red', 'blue', 'green', 'yellow'];
const HS_TEAM4_MIN = Number(process.env.HS_TEAM4_MIN) || 8;
const HS_DOM_WIN = 120;
const HS_DOM_TICKS = 3;          // столько секунд одна команда стоит на точке — точка её
// командные варианты: Capture the Flag и Domination, а в войне — команды и контрольные точки
function hsTeamVariant(v) { return v === 'ctf' || v === 'dom' || v === 'tdm' || v === 'cp' || v === 'pirate' || v === 'soccer' || v === 'bedwars'; }
const soccer = require('./soccer.js');   // футбол — вариант Team Battle (мяч считает сервер)
// идёт ли сейчас вариант своего отдельного режима (у Team Battle их два — ctf и dom)
function hsFixedIs(st) {
  if (st.fixedVariant === 'war') return war.isWar(st.variant);
  if (st.fixedVariant === 'party') return !!st.partyLive;
  if (st.fixedVariant === 'adventure') return adventure.isAdv(st.variant);
  return HS_FIXED[st.fixedVariant].team ? hsTeamVariant(st.variant) : st.variant === st.fixedVariant;
}
// чего не хватает отдельному режиму прямо сейчас: игроков или укрытий на карте; null — всего хватает
function hsFixedBlock(st, n) {
  if (n < hsFixedMin(st.fixedVariant)) return 'players';
  if (st.fixedVariant === 'adventure' && !st.advMap) return 'map';
  if (HS_FIXED[st.fixedVariant].team && (st.spots || []).length < 2) return 'map';
  return null;
}
/* Почему в комнате отдельного режима сейчас обычные прятки: мало игроков, на карте нет
   укрытий для команд или раунд уже идёт — режим начнётся со следующего. null — режим идёт. */
function hsFixedWait(st, n) {
  if (!st.fixedVariant || hsFixedIs(st)) return null;
  return hsFixedBlock(st, n) || 'next';
}
function hsPickVariant(st, n) {
  const forced = process.env.HS_VARIANT;
  if (st.fixedVariant) {
    st.partyLive = false;
    /* Отдельный режим — не прятки: пока игроков мало (или на карте нет укрытий для команд), комната
       ждёт — без искателя, поимок и наград, просто бегать по карте (вариант 'wait', см. hsNoHunt) */
    if (hsFixedBlock(st, n)) return 'wait';
    if (st.fixedVariant === 'war') return war.pick(st, n);
    if (st.fixedVariant === 'adventure') return adventure.pick(st);
    if (st.fixedVariant === 'party') {
      st.partyLive = true;
      const v = party.pick(st, n, hsMixPick);
      if (v !== 'zombie') st.apoc = false;          // мини-игра или другой раунд на зомби-карте — без зомби
      return v;
    }
    if (!HS_FIXED[st.fixedVariant].team) return st.fixedVariant;
    if (forced === 'ctf' || forced === 'dom' || forced === 'soccer') return forced;
    // Team Battle: Capture the Flag, Domination, футбол и Bedwars по очереди; футбол —
    // только когда команд две (на четыре команды — флаги и точки, как раньше)
    const two = !(n >= HS_TEAM4_MIN && (st.spots || []).length >= 4);
    st.teamLast = st.teamLast === 'ctf' ? 'dom' : st.teamLast === 'dom' && two ? 'soccer' : st.teamLast === 'soccer' ? 'bedwars' : 'ctf';
    return st.teamLast;
  }
  if (st.apoc) return 'zombie';
  if (st.storyMap || n < 2) return 'classic';
  if (st.cfg && st.cfg.variant) return st.cfg.variant;
  if (['classic', 'cops', 'hottrap', 'ninja', 'medic', 'tag', 'lbs', 'br'].indexOf(forced) !== -1) return forced;
  /* Tag (#1283): «пятнашки» — пойманный сам становится ловящим, метка передаётся по цепочке.
     Побеждает в конце тот, кто побывал ловящим меньше всех (никогда не пойманные — по нулю). */
  if (n >= 3 && st.variant !== 'tag' && Math.random() < 0.12) return 'tag';
  /* Last Bro Standing (#81/#881): пойманный выбывает, раунд кончается, когда остаётся один —
     он и есть последний Бро, с повышенной наградой (см. hsAwardRoundEnd). */
  if (n >= 3 && st.variant !== 'lbs' && Math.random() < 0.15) return 'lbs';
  /* Battle Royale (#84): круговая зона сжимается весь раунд (см. hsBrTick), кто вне круга —
     выбывает, как пойманный. Побеждает последний выживший. */
  if (n >= 4 && st.variant !== 'br' && Math.random() < 0.12) return 'br';
  // Медик (идея #761): один из прячущихся может один раз за раунд вернуть пойманного в игру
  if (n >= 3 && st.variant !== 'medic' && Math.random() < 0.12) return 'medic';
  // Ninja (идея игроков): обычные прятки, но каждый видит других только рядом с собой
  if (st.variant !== 'ninja' && Math.random() < 0.15) return 'ninja';
  // Hot Trap (идея игроков): короткий раунд, искатель обязан поймать норму — иначе «сгорел»
  if (n >= 3 && st.variant !== 'hottrap' && Math.random() < 0.25) return 'hottrap';
  // большая комната: Cops and Robbers через раунд с classic, два раза подряд — нет
  if (n >= HS_COPS_MIN && st.variant !== 'cops' && Math.random() < 0.5) return 'cops';
  return 'classic';
}

/* Mixed (идея 2019 года «Mixed mode»): между мини-играми «Вечеринки» (см. party.js) — случайный
   раунд других режимов на случайной карте: прятки, копы, Murder Mystery, война; на зомби-карте —
   зомби-раунд. Что не подходит по числу игроков или карте — не выпадает; один и тот же два раза
   подряд — тоже. */
function hsMixPick(st, n) {
  if (st.apoc) return (st.mixLast = 'zombie');
  const c = ['classic', 'ffa', 'hunger'];
  if (n >= 3) c.push('murder', 'bro');
  if (n >= 4) c.push('tdm');
  if (n >= HS_COPS_MIN) c.push('cops');
  if ((st.cannons || []).length >= 2) c.push('pirate');
  const pool = c.filter(v => v !== st.mixLast);
  return (st.mixLast = pool[Math.floor(Math.random() * pool.length)]);
}
// раунд без искателя: война (кроме Bro RED — там он боец, но искателем его тоже не делаем) и мини-игры
function hsNoHunt(v) { return v === 'wait' || v === 'bedwars' || war.isWar(v) || party.isGame(v) || adventure.isAdv(v); }

/* Команды Capture the Flag и Domination: поровну, в случайном порядке. Базы команд — два
   самых далёких друг от друга укрытия; у Domination третья точка — укрытие, самое далёкое
   от обеих баз (если оно не вплотную к ним). */
function hsSpotC(s) { return { x: s.x + s.w / 2, y: s.y + s.h / 2 }; }
function hsDist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
/* Команд две, а с HS_TEAM4_MIN игроков и на карте хотя бы с четырьмя укрытиями — четыре
   (идея 2019 года: «4 team capture the flag» — плюс зелёные и жёлтые). Базы — укрытия как можно
   дальше друг от друга: сначала самая далёкая пара, потом каждое следующее — самое далёкое от
   уже выбранных. Точки Domination — базы и ещё одно укрытие, самое далёкое от всех баз (если оно
   не вплотную к ним). */
function hsTeamSetup(st, members) {
  if (st.variant === 'pirate') return hsPirateSetup(st, members);
  const sp = st.spots;
  // в футболе всегда две команды — ворот двое
  const k = st.variant !== 'soccer' && members.length >= HS_TEAM4_MIN && sp.length >= 4 ? 4 : 2;
  let a = 0, b = 1, best = -1;
  for (let i = 0; i < sp.length; i++) for (let j = i + 1; j < sp.length; j++) {
    const d = hsDist(hsSpotC(sp[i]), hsSpotC(sp[j]));
    if (d > best) { best = d; a = i; b = j; }
  }
  const pick = [a, b];
  const farFrom = (i) => Math.min.apply(null, pick.map(j => hsDist(hsSpotC(sp[i]), hsSpotC(sp[j]))));
  while (pick.length < k) {
    let n = -1, f = -1;
    sp.forEach((s, i) => { if (pick.indexOf(i) === -1 && farFrom(i) > f) { f = farFrom(i); n = i; } });
    pick.push(n);
  }
  st.teamList = HS_TEAM_NAMES.slice(0, k);
  st.bases = {};
  st.teamList.forEach((t, i) => { st.bases[t] = sp[pick[i]]; });
  st.domPoints = null;
  if (st.variant === 'cp') {
    // контрольные точки войны (идея 2019 года: «5 control points») — базы и сколько влезет ещё
    const pts = pick.slice();
    while (pts.length < 5) {
      let n = -1, f = 150;
      sp.forEach((s, i) => {
        if (pts.indexOf(i) !== -1) return;
        const m = Math.min.apply(null, pts.map(j => hsDist(hsSpotC(s), hsSpotC(sp[j]))));
        if (m > f) { f = m; n = i; }
      });
      if (n === -1) break;
      pts.push(n);
    }
    st.domPoints = pts.map(i => sp[i]);
  } else if (st.variant === 'dom') {
    let c = -1, far = 150;
    sp.forEach((s, i) => { if (pick.indexOf(i) === -1 && farFrom(i) > far) { far = farFrom(i); c = i; } });
    // у двух команд центр — между базами (A, центр, B), у четырёх — последней точкой
    st.domPoints = c === -1 ? pick.map(i => sp[i])
      : k === 2 ? [sp[a], sp[c], sp[b]] : pick.map(i => sp[i]).concat([sp[c]]);
  }
  hsDealTeams(st, members);
}
// поровну по командам st.teamList, в случайном порядке
function hsDealTeams(st, members) {
  const ids = members.map(m => m.id), k = st.teamList.length;
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
  st.teams = new Map();
  ids.forEach((id, i) => st.teams.set(id, st.teamList[i % k]));
}
/* «Пиратская война» (см. war.js): две команды — по разные стороны пушек, как два корабля.
   Пушки делим там, где между соседними по x самый широкий промежуток. База команды — укрытие
   ближе всех к середине её пушек (каюта корабля), а если такого рядом нет — место у пушки. */
function hsPirateSetup(st, members) {
  const g = st.cannons.slice().sort((a, b) => a.x - b.x);
  let cut = 1, gap = -1;
  for (let i = 1; i < g.length; i++) if (g[i].x - g[i - 1].x > gap) { gap = g[i].x - g[i - 1].x; cut = i; }
  st.teamList = HS_TEAM_NAMES.slice(0, 2);
  st.bases = {};
  st.domPoints = null;
  const used = [];
  [g.slice(0, cut), g.slice(cut)].forEach((side, i) => {
    const mid = { x: side.reduce((a, q) => a + q.x + q.w / 2, 0) / side.length, y: side.reduce((a, q) => a + q.y + q.h / 2, 0) / side.length };
    let base = null, bd = 700;
    (st.spots || []).forEach((s) => { const d = hsDist(hsSpotC(s), mid); if (d < bd && used.indexOf(s) === -1) { bd = d; base = s; } });
    if (!base) {
      const q = side.reduce((a, b) => hsDist(hsSpotC(b), mid) < hsDist(hsSpotC(a), mid) ? b : a);
      base = { x: q.x + q.w / 2 - 40, y: q.y + q.h - 100, w: 80, h: 100 };
    }
    used.push(base);
    st.bases[st.teamList[i]] = base;
  });
  hsDealTeams(st, members);
}
// игроков в каждой команде
function hsTeamCounts(st) {
  const c = {};
  st.teamList.forEach(t => { c[t] = []; });
  st.teams.forEach((t, id) => { if (c[t]) c[t].push(id); });
  return c;
}
/* Кто-то ушёл, пока шло лобби, — команды могли разъехаться (3 на 1). На старте раунда
   выравниваем: из самой большой в самую маленькую, пока разница больше одного. */
function hsBalanceTeams(st) {
  const c = hsTeamCounts(st);
  let moved = false;
  for (;;) {
    const sorted = st.teamList.slice().sort((x, y) => c[x].length - c[y].length);
    const lo = sorted[0], hi = sorted[sorted.length - 1];
    if (c[hi].length - c[lo].length <= 1) break;
    const id = c[hi].splice(Math.floor(Math.random() * c[hi].length), 1)[0];
    c[lo].push(id);
    st.teams.set(id, lo);
    moved = true;
  }
  return moved;
}
function hsTeamsObj(st) { const o = {}; if (st.teams) st.teams.forEach((t, id) => { o[id] = t; }); return o; }
function hsTeamOf(st, id) { return st.teams ? st.teams.get(id) || null : null; }
function hsSmallerTeam(st) {
  const c = hsTeamCounts(st);
  return st.teamList.slice().sort((x, y) => c[x].length - c[y].length)[0];
}
// игрок стоит у укрытия (по серверным координатам) — с запасом под сетевую задержку
function hsNearSpot(pos, s) {
  const w = pos.w || 30, h = pos.h || 74;
  return pos.x + w > s.x - 30 && pos.x < s.x + s.w + 30 && pos.y + h > s.y - 40 && pos.y < s.y + s.h + 40;
}
function hsCtfState(st, ev) { return { flags: Object.assign({}, st.ctf.flags), score: st.ctf.score, ev: ev || null }; }
function hsDomState(st) { return { points: st.dom.points, score: st.dom.score }; }
function hsTeamWinner(st) {
  /* Bedwars (идея #4322 «Add bedwars gamemode»): побеждает команда, у
     которой остались живые игроки (выбыл тот, кого убили, когда его
     кровать уже сломана) — и она одна. */
  if (st.beds) {
    const alive = {};
    (st.teamList || []).forEach(t => { alive[t] = 0; });
    (st.roundMembers || []).forEach((m) => {
      if (st.bwElim && st.bwElim.has(m.id)) return;
      const t = hsTeamOf(st, m.id);
      if (t && alive[t] !== undefined) alive[t]++;
    });
    const vals = Object.keys(alive).map(t => alive[t]);
    if (!vals.length) return null;
    const top = Math.max.apply(null, vals);
    if (top === 0) return null;
    const lead = Object.keys(alive).filter(t => alive[t] === top);
    return lead.length === 1 ? lead[0] : null;
  }
  const sc = st.ctf ? st.ctf.score : st.dom ? st.dom.score : st.soc ? st.soc.score : null;
  if (!sc) return null;
  const top = Math.max.apply(null, Object.keys(sc).map(t => sc[t]));
  const lead = Object.keys(sc).filter(t => sc[t] === top);
  return lead.length === 1 ? lead[0] : null;
}

/* Bedwars: снимок состояния для клиентов — сколько ударов осталось у
   каждой кровати и кто уже выбыл. */
function hsBwState(st, ev) {
  const beds = {};
  (st.teamList || []).forEach(t => { const b = st.beds[t]; beds[t] = b ? Math.max(0, b.hp | 0) : 0; });
  return { beds: beds, elim: st.bwElim ? Array.from(st.bwElim) : [], ev: ev || null };
}
// Domination: раз в секунду — кто стоит на точках, захват и очки
function hsDomTick(io, room, st) {
  if (st.phase !== 'round' || !st.dom || st.caughtSent) return;
  const members = hsMembers(room);
  st.domPoints.forEach((s, i) => {
    const pt = st.dom.points[i];
    const here = {};
    st.teamList.forEach((t) => { here[t] = 0; });
    members.forEach((m) => {
      const p = gameState.players.get(m.id), t = hsTeamOf(st, m.id);
      if (st.war && !war.alive(st, m.id)) return;          // контрольные точки войны: выбитый не держит точку
      if (p && p.position && t && hsNearSpot(p.position, s)) here[t]++;
    });
    // точку берёт команда, только если на ней нет никого из других
    const present = st.teamList.filter(t => here[t]);
    const only = present.length === 1 ? present[0] : null;
    if (only && pt.owner !== only) {
      if (pt.by !== only) { pt.by = only; pt.prog = 0; }
      pt.prog++;
      if (pt.prog >= HS_DOM_TICKS) { pt.owner = only; pt.prog = 0; pt.by = null; }
    }
    if (pt.owner) st.dom.score[pt.owner]++;
  });
  io.to(room).emit('domState', hsDomState(st));
  if (st.teamList.some(t => st.dom.score[t] >= HS_DOM_WIN)) hsEndRoundEarly(room, st);
}

/* Итог раунда Murder Mystery и Cops and Robbers — кто победил и кто был убийцей. */
function hsRevealRound(io, room, st) {
  if (war.isWar(st.variant) && war.reveal(st, room)) return;
  if (party.isGame(st.variant) && party.reveal(st, room)) return;
  if (adventure.isAdv(st.variant) && adventure.reveal(st, room)) return;
  if (hsTeamVariant(st.variant) && (st.ctf || st.dom || st.soc)) {
    io.to(room).emit('hsReveal', { variant: st.variant, winner: hsTeamWinner(st), score: (st.ctf || st.dom || st.soc).score });
    return;
  }
  /* Классические прятки (и «Салка»): фото IMG_3209 — итоговый экран
     «Hide and Seek»: чёрная плашка с названием, слева прятавшиеся
     (оранжевая колонка), справа искатель (синяя). Сколько выжило и
     сколько поймано — честные числа из caughtSet раунда. */
  if (!st.variant || st.variant === 'classic' || st.variant === 'tag') {
    const members = st.roundMembers || [];
    const caught = members.filter(m => st.caughtSet && st.caughtSet.has(m.id)).length;
    const survived = Math.max(0, members.length - caught);
    io.to(room).emit('hsReveal', { variant: st.variant || 'classic', seeker: st.seekerName || '', survived: survived, caught: caught });
    return;
  }
  if (st.variant !== 'murder' && st.variant !== 'cops') return;
  const free = (st.roundMembers || []).filter(m => !st.caughtSet.has(m.id) && gameState.players.get(m.id)).length;
  if (st.variant === 'murder') {
    io.to(room).emit('hsReveal', { variant: 'murder', murderer: st.seekerName, sheriff: st.sheriffName,
      winner: st.murderCaught ? 'sheriff' : free ? 'innocents' : 'murderer' });
  } else {
    io.to(room).emit('hsReveal', { variant: 'cops', winner: free ? 'robbers' : 'cops', free });
  }
}

/* Убийцу поймали: его поймал шериф или он сам тронул шерифа. Раунд кончается сразу. */
function hsMurdererCaught(io, room, st) {
  st.murderCaught = true;
  io.to(room).emit('hsOut', { id: st.seekerId, name: st.seekerName, murderer: true, by: st.sheriffName });
  const sSock = st.sheriffId && io.sockets.sockets.get(st.sheriffId);
  const acct = sSock && sessionName(sSock.handshake.headers.cookie);
  if (acct) {
    hsCreditAndNotify(sSock, acct, 1, 'hsCatch');
    accountsRef.creditHsScore(acct, HS_PTS_CATCH);
  }
  hsEndRoundEarly(room, st);
}

function hsStartLobby(io, room, st) {
  if (st.phase === 'storyEnd') return;   // лимит Story уже вышел — новый раунд не начинаем
  if (st.phase === 'round') { hsAwardRoundEnd(io, room, st); hsRevealRound(io, room, st); }
  clearInterval(st.domTimer); clearInterval(st.socTimer); clearInterval(st.brTimer); st.brZone = null; st.tagMs = null;
  st.ctf = null; st.dom = null; st.soc = null; st.teams = null;
  war.lobby(st, room);
  party.lobby(st, room);
  adventure.lobby(st, room);
  // Одному тоже можно: hsPick/hsChances сами ставят единственного игрока
  // искателем без жеребьёвки. Ловить в комнате некого — монеты за поимку
  // и за «дожил до конца» не начисляются, roundMembers/caughtSet это уже
  // обеспечивают, так что здесь достаточно просто не блокировать раунд.
  st.phase = 'lobby';
  st.roundNum++;
  st.caughtSent = false;
  st.endsAt = Date.now() + hsLobbyMs(st);
  /* Отметка одометра на входе в лобби. Прячутся именно в лобби, а сам
     раунд хороший игрок проводит неподвижно в укрытии — если считать
     путь только с начала раунда, награду за «дожил до конца» получал бы
     тот, кто бегает на виду, а не тот, кто спрятался. Поэтому путь
     считаем с начала лобби (см. hsStartRound и hsAwardRoundEnd). */
  st.lobbyOdo = new Map();
  hsMembers(room).forEach((m) => {
    const p = gameState.players.get(m.id);
    st.lobbyOdo.set(m.id, p ? (p.odo || 0) : 0);
  });
  hsPickMap(st);
  hsApplyApoc(st);
  st.variant = hsPickVariant(st, hsMembers(room).length);
  // apoc-раунд выбирает "пациента ноль" той же рулеткой, что и обычного
  // искателя — дальше он охотится и заражает ровно как человек-искатель
  // (см. hsStartRound/hsDoInfect), просто выглядит зомби (см. game.js)
  hsSpin(io, room, st);
  io.to(room).emit('hsPhase', { phase: 'lobby', msLeft: st.endsAt - Date.now(), roundNum: st.roundNum, map: hsMapOf(st), apoc: !!st.apoc,
                                voted: !!st.mapVoted, variant: st.variant });
  clearTimeout(st.timer);
  st.timer = setTimeout(() => hsStartRound(io, room, st), st.endsAt - Date.now());
}

function hsStartRound(io, room, st) {
  if (st.phase === 'storyEnd') return;
  st.phase = 'round';
  // мини-игра «Вечеринки» идёт своё время (см. roundMs в party.js) и кончается сама
  const roundMs = party.isGame(st.variant) ? party.roundMs(st, hsMembers(room).length)
    : adventure.isAdv(st.variant) ? adventure.roundMs(st) : st.variant === 'wait' ? HS_WAIT_MS
    : st.variant === 'hottrap' ? Math.min(hsRoundMs(st), HS_TRAP_MS) : hsRoundMs(st);
  st.endsAt = Date.now() + roundMs;
  st.roundStartedAt = Date.now();   // для медалей за время — см. hsDoInfect/hsCreditMapBest
  if (st.map) require('./maps.js').countPlay(st.map.author, st.map.mapName);   // счётчик игр карты
  // снимок пряток на момент старта — только они и только если не пойманы, получат награду в конце
  // odo — отметка одометра на старте ЛОББИ, по ней в конце видно, кто вообще играл
  // охотники: искатель/убийца или все копы, кто ещё в комнате
  // в войне охотников нет — там бьются все (Bro RED — тоже боец, а не искатель)
  const hunters = hsNoHunt(st.variant) ? []
    : (st.variant === 'cops' && st.copIds ? st.copIds : [st.seekerId]).filter(id => gameState.players.get(id));
  if (!hunters.length && st.seekerId && !hsNoHunt(st.variant)) hunters.push(st.seekerId);
  // хост комнаты задал несколько искателей: добираем жребием, но хотя бы один прячется
  if (st.cfg && st.cfg.seekers > 1 && (st.variant === 'classic' || st.variant === 'ninja' || st.variant === 'medic') && hunters.length) {
    const pool = hsMembers(room).map(m => m.id).filter(id => hunters.indexOf(id) === -1);
    while (hunters.length < st.cfg.seekers && pool.length > 1) hunters.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  st.roundMembers = hsMembers(room).filter((m) => hunters.indexOf(m.id) === -1)
    .map((m) => {
      const p = gameState.players.get(m.id);
      const now = p ? (p.odo || 0) : 0;
      // кто был в комнате с начала лобби — считаем ему и путь до укрытия,
      // кто зашёл посреди лобби — только с этого момента
      m.odo = (st.lobbyOdo && st.lobbyOdo.has(m.id)) ? st.lobbyOdo.get(m.id) : now;
      return m;
    });
  st.caughtSet = new Set();
  // Медик — случайный из прячущихся; спасти может один раз за раунд (см. hsFree)
  st.medicId = st.variant === 'medic' && st.roundMembers.length ? st.roundMembers[Math.floor(Math.random() * st.roundMembers.length)].id : null;
  st.medicUsed = false;
  /* Tag (#1283): таблица «сколько каждый был ловящим» — тикает в hsTagTick.
     Пойманные в других вариантах выбывают, в tag — меняются ролями, поэтому
     таблица ведётся по всем игрокам раунда, а ловящих видно по st.seekerIds. */
  st.tagMs = st.variant === 'tag' ? new Map(hsMembers(room).map(m => [m.id, 0])) : null;
  /* Battle Royale (#84): круг сжимается от стартового радиуса к минимальному.
     Центр — средняя точка стартовых позиций, радиус — половина максимального
     разлёта игроков плюс запас, чтобы на старте никого не «выжало» границей. */
  if (st.variant === 'br') {
    const mem = hsMembers(room).map(m => gameState.players.get(m.id)).filter(Boolean);
    const pos = mem.map(p => p.position).filter(Boolean);
    const cx = pos.length ? Math.round(pos.reduce((a, p) => a + (p.x || 0), 0) / pos.length) : 0;
    const cy = pos.length ? Math.round(pos.reduce((a, p) => a + (p.y || 0), 0) / pos.length) : 0;
    let r0 = 900;
    for (const p of pos) {
      const d = Math.hypot((p.x || 0) - cx, (p.y || 0) - cy);
      if (d > r0 - 320) r0 = d + 320;
    }
    st.brZone = { cx, cy, r0, rMin: 300, r: r0, ms: Date.now(), shrinkMs: 75000 };
    clearInterval(st.brTimer);
    st.brTimer = setInterval(() => hsBrTick(io, room, st), 1000);
  } else { clearInterval(st.brTimer); st.brZone = null; }
  /* От этой отметки в hsCatch считается, сколько искатель реально
     пробежал за раунд. Без неё хватало одного честного шага за всю
     сессию, чтобы дальше ловить телепортом в каждом следующем раунде.

     seekerOdo — Map, а не число: заражение (см. hsDoInfect) добавляет
     в неё нового искателя со своей отметкой в момент заражения, поэтому
     каждому нужно набрать честный путь заново, а не с чужого старта.
     В apoc-раунде так же — "пациент ноль" ловит той же hsCatch, что и
     обычный искатель (см. hsDoInfect), просто выглядит зомби. */
  const odoOf = (id) => { const p = gameState.players.get(id); return p ? (p.odo || 0) : 0; };
  st.seekerOdo = new Map(hunters.map(id => [id, odoOf(id)]));
  // шериф ловит убийцу по тем же правилам, что искатель, — и путь ему считаем так же
  if (st.sheriffId) st.seekerOdo.set(st.sheriffId, odoOf(st.sheriffId));
  // раунд в роли охотника — для доли поимок в ранге (см. ranks.js)
  hunters.forEach((id) => {
    const sSock = io.sockets.sockets.get(id);
    const sAcct = sSock && sessionName(sSock.handshake.headers.cookie);
    if (sAcct) hsStat(sAcct, (s) => { s.hsSeek = (s.hsSeek || 0) + 1; });
  });
  // заражение: кто сейчас охотится — сначала только те, кого выбрала рулетка
  st.seekerIds = new Set(hunters);
  st.everCaught = new Set();      // Cops and Robbers: награда только за первый арест каждого
  st.rescued = new Set();         // зомби-раунд: улетевшие на вертолёте (см. hsRescue)
  st.murderCaught = false;
  // командные варианты: путь за раунд (для действий с флагом), флаги, точки захвата
  st.teamOdo = new Map(hsMembers(room).map(m => [m.id, odoOf(m.id)]));
  const teamVar = hsTeamVariant(st.variant) && st.teams;
  if (teamVar) hsBalanceTeams(st);         // новый состав уйдёт всем вместе со стартом (teams ниже)
  const perTeam = (v) => { const o = {}; (st.teamList || []).forEach((t) => { o[t] = v; }); return o; };
  st.ctf = teamVar && st.variant === 'ctf' ? { flags: perTeam(null), score: perTeam(0) } : null;
  st.dom = teamVar && (st.variant === 'dom' || st.variant === 'cp') ? { points: st.domPoints.map(() => ({ owner: null, prog: 0, by: null })), score: perTeam(0) } : null;
  clearInterval(st.domTimer);
  if (st.dom) st.domTimer = setInterval(() => hsDomTick(io, room, st), 1000);
  // Tag (#1283): полусекундный тик времени «с меткой» у ловящих (см. hsTagTick)
  clearInterval(st.tagTimer);
  if (st.variant === 'tag') st.tagTimer = setInterval(() => hsTagTick(room, st), 500);
  // футбол: мяч на середине между воротами, такт физики ~30 раз в секунду
  clearInterval(st.socTimer); st.soc = null;
  if (teamVar && st.variant === 'soccer') {
    soccer.start(st);
    let n = 0;
    if (st.soc) st.socTimer = setInterval(() => {
      if (st.phase !== 'round' || !st.soc || st.caughtSent) return;
      const players = hsMembers(room).map(m => { const p = gameState.players.get(m.id); return { id: m.id, team: hsTeamOf(st, m.id), pos: p && p.position }; });
      const goal = soccer.tick(st, players, Date.now());
      if (goal || ++n % 2 === 0) io.to(room).emit('soccerState', Object.assign(soccer.state(st), goal ? { goal } : {}));
      if (goal && st.soc.score[goal] >= soccer.SOC_WIN) hsEndRoundEarly(room, st);
    }, soccer.TICK);
  }
  /* Bedwars (идея #4322): у каждой команды кровать на базе — три удара врага, и она сломана.
     Убитый при живой кровати возрождается на своей базе (bwRespawn), при сломанной — выбывает
     навсегда (bwElim). Побеждает последняя команда с живыми (см. hsTeamWinner). */
  st.beds = teamVar && st.variant === 'bedwars' ? perTeam({ hp: 3 }) : null;
  st.bwElim = new Set();
  st.bwLastHit = new Map();          // cooldown удара по кровати на игрока
  st.bwLastKill = new Map();         // cooldown касания-убийства на игрока
  const secret = st.variant === 'murder';
  war.start(st, room);
  adventure.start(st, room);
  /* Челлендж «сыграй на 3 разных картах» (см. dailyChallenge.js): карта
     раунда только что началась — засчитываем её тем, кто играет раунд. */
  if (st.map) {
    const mapKey = st.map.author + '|' + st.map.mapName;
    st.roundMembers.forEach((m) => {
      const sock = io.sockets.sockets.get(m.id);
      const acct = sock && sessionName(sock.handshake.headers.cookie);
      const u = acct && accountsRef.getDb().users[accountsRef.key(acct)];
      if (u) { dailyChallenge.bump(u, 'maps', 1, mapKey); accountsRef.save(); }
    });
  }
  io.to(room).emit('hsPhase', { phase: 'round', msLeft: roundMs,
    // в войне искателя нет (Bro RED приходит в war.bro) — иначе клиент сделал бы его искателем
    seekerId: secret || hsNoHunt(st.variant) ? null : st.seekerId, seekerName: secret || hsNoHunt(st.variant) ? '' : st.seekerName,
    seekerIds: secret ? [] : hunters, variant: st.variant, map: hsMapOf(st), apoc: !!st.apoc,
    teams: teamVar ? hsTeamsObj(st) : null, bases: teamVar ? st.bases : null, points: st.domPoints || null,
    ctf: st.ctf ? hsCtfState(st) : null, dom: st.dom ? hsDomState(st) : null,
    bw: st.beds ? hsBwState(st) : null,
    br: st.brZone ? Object.assign({}, st.brZone) : null,
    grace: secret ? HS_MURDER_GRACE_MS : 0, war: war.state(st), adv: adventure.state(st),
    medic: st.medicId || null,
    trap: st.variant === 'hottrap' ? (st.trapQuota = Math.max(1, Math.ceil(st.roundMembers.length * HS_TRAP_SHARE))) : 0 });
  war.spawnAll(st, room);
  war.tokRoundStart(st, room, hsMembers(room).length);
  party.start(st, room);
  hsOpenVote(io, room, st);
  clearTimeout(st.timer);
  st.timer = setTimeout(() => hsStartLobby(io, room, st), roundMs);
}

/* Досрочный конец раунда — общий путь для двух источников: сервер сам
   замечает, что последнего прячущегося только что заразили (см. hsCatch),
   и это основной путь теперь; клиентский hsCaught (искатель сообщил, что
   все пойманы) остался подстраховкой на случай рассинхрона и просто
   не сработает второй раз — caughtSent уже стоит. */
function hsEndRoundEarly(room, st) {
  if (st.caughtSent) return;
  st.caughtSent = true;
  clearTimeout(st.timer);
  st.timer = setTimeout(() => hsStartLobby(io, room, st), 1400);
}

/* Общий хвост поимки — вызывается из hsCatch, для обеих разновидностей
   Hide and Seek. В apoc-раунде пойманный сам заражается и становится
   охотником, продолжая цепь вместе со всеми, кто уже заражён (включая
   "пациента ноль" — см. hsStartRound). В обычных прятках пойманный просто
   выходит из игры — в охоту не вступает, видно по оранжевой подсветке
   ника (см. applyOut/drawTag в game.js), а не по синей полосе искателя. */
function hsDoInfect(io, room, st, targetId, target, how) {
  st.caughtSet.add(targetId);
  // Cops and Robbers: освобождённого можно арестовать снова — статистика только за первый раз
  const first = !(st.everCaught && st.everCaught.has(targetId));
  if (st.everCaught) st.everCaught.add(targetId);
  const mapKey = st.map ? (st.map.author + '|' + st.map.mapName) : null;
  const roundStartedAt = st.roundStartedAt || Date.now();
  /* Пойманному раунд хайдером засчитываем здесь: в hsAwardRoundEnd его
     уже пропускают, и без этого в статистике оставались бы одни удачные
     раунды, а доля выживаний у всех была бы ровно единицей. */
  (function () {
    const tSock = io.sockets.sockets.get(targetId);
    const tAcct = tSock && sessionName(tSock.handshake.headers.cookie);
    if (!tAcct || !first) return;
    hsStat(tAcct, (s) => { s.hsHide = (s.hsHide || 0) + 1; });
    // сколько прожил хайдером на ЭТОЙ карте до поимки — медаль за время (см. ranks.js)
    hsCreditMapBest(tAcct, mapKey, 'hider', Date.now() - roundStartedAt);
  })();
  if (st.variant === 'tag') {
    /* Tag (#1283): пойманный не выбывает и не заражается — метка ловящего
       передаётся ему, а ловивший сам становится прячущимся. Путь нового
       ловящего считаем с этого момента (та же защита от телепорт-ловли,
       что и у заражения). caughtSet в tag не растёт — роли передаются. */
    const from = st.seekerId;
    st.seekerIds.delete(from);
    st.seekerIds.add(targetId);
    if (!st.seekerOdo) st.seekerOdo = new Map();
    st.seekerOdo.set(targetId, target.odo || 0);
    st.seekerId = targetId;
    st.seekerName = target.name;
    io.to(room).emit('hsTagged', { id: targetId, name: target.name, from: from ? (gameState.players.get(from) || {}).name : '' });
    return;
  }
  if (st.apoc) {
    /* Цепное заражение: пойманный сам становится охотником и дальше ловит
       остальных вместе со всеми, кто уже заражён. Отметку одометра снимаем
       прямо сейчас — считаем ему путь с этого момента, а не всю сессию
       (иначе телепорт-ловля была бы доступна ему сразу же). */
    st.seekerIds.add(targetId);
    if (!st.seekerOdo) st.seekerOdo = new Map();
    st.seekerOdo.set(targetId, target.odo || 0);
    io.to(room).emit('hsInfected', { id: targetId, name: target.name, poison: how === 'poison' });
  } else {
    // Обычные прятки: пойманный выходит из игры — в охоту не вступает.
    // Cops and Robbers: не выбывает, а замирает, пока его не освободят (см. hsFree)
    io.to(room).emit('hsOut', { id: targetId, name: target.name, jail: st.variant === 'cops' });
  }
  // прячущихся не осталось — раунд можно заканчивать, не дожидаясь таймера
  // Last Bro Standing и Battle Royale кончаются раньше: остался один — он последний Бро (см. hsLastOne)
  const alive = (st.roundMembers || []).filter(m => !st.caughtSet.has(m.id) && !(st.rescued && st.rescued.has(m.id)));
  if (alive.length === 1 && (st.variant === 'lbs' || st.variant === 'br')) {
    const w = gameState.players.get(alive[0].id);
    io.to(room).emit('hsLastOne', { name: w ? w.name : '', id: alive[0].id });
  }
  const stillHiding = alive.length > 0 && !((st.variant === 'lbs' || st.variant === 'br') && alive.length === 1);
  if (!stillHiding) {
    /* Зачистка всей карты — медаль за скорость искателю. Только живому
       охотнику, выбранному рулеткой: в apoc-раунде ловит зомби без
       аккаунта (st.seekerId тогда null), а заразившиеся по пути хайдеры
       эту медаль не получают — как и hsSeek выше, она только у того, кто
       охотился с самого начала раунда. */
    if (st.seekerId) {
      const sSock = io.sockets.sockets.get(st.seekerId);
      const sAcct = sSock && sessionName(sSock.handshake.headers.cookie);
      if (sAcct) hsCreditMapBest(sAcct, mapKey, 'seeker', Date.now() - roundStartedAt);
    }
    hsEndRoundEarly(room, st);
  }
}

/* Клиентский отчёт «все пойманы» — подстраховка на случай рассинхрона,
   основной путь — серверный stillHiding в hsDoInfect. Раньше это было
   голым доверием: любой текущий сикер (в том числе тот, кого заразили
   против его желания минуту назад) мог прислать hsCaught без единой
   реальной поимки и обрывать раунд по требованию — хоть каждый раунд
   подряд, caughtSent ведь сбрасывается в каждом новом лобби. Теперь
   сверяем то же самое условие, что и в hsDoInfect: округляем раунд
   досрочно только если caughtSet и правда покрывает всех roundMembers,
   а не потому что сикер так сказал. */
function hsOnCaught(room, socketId) {
  const st = hsRooms.get(room);
  if (!st || st.phase !== 'round' || st.caughtSent) return;
  if (!st.seekerIds || !st.seekerIds.has(socketId)) return;
  const stillHiding = (st.roundMembers || []).some(m => !st.caughtSet.has(m.id) && !(st.rescued && st.rescued.has(m.id)));
  if (stillHiding) return;
  hsEndRoundEarly(room, st);
}

/* Ушёл игрок: комната опустела — состояние долой; в лобби ушёл сам
   искатель — крутим рулетку заново на оставшихся (в том числе если
   остался один — тогда искателем станет он же). */
function hsOnLeave(io, room, leftId) {
  const st = hsRooms.get(room);
  if (!st) return;
  if (leftId && st.vote && st.vote.votes.delete(leftId)) io.to(room).emit('hsVoteTally', { counts: hsVoteCounts(st) });
  // командные варианты: ушёл с флагом — флаг возвращается на базу
  if (leftId && st.ctf) st.teamList.forEach((t) => {
    if (st.ctf.flags[t] === leftId) { st.ctf.flags[t] = null; io.to(room).emit('ctfState', hsCtfState(st, { ev: 'return', team: t, name: '' })); }
  });
  if (leftId && st.teams && st.teams.delete(leftId)) io.to(room).emit('hsTeams', { teams: hsTeamsObj(st) });
  if (leftId) { war.leave(st, room, leftId); party.leave(st, room, leftId); adventure.leave(st, room, leftId); }
  if (leftId && leftId === st.host && isPrivateRoom(room)) { st.host = null; hsHostOf(room, st); io.to(room).emit('hsHost', hsHostInfo(room, st)); }
  const set = gameState.rooms.get(room);
  if (!set || set.size === 0) {
    clearTimeout(st.timer);
    clearTimeout(st.storyTimer);
    clearInterval(st.domTimer);           // иначе такт Domination тикал бы в пустую комнату вечно
    clearInterval(st.socTimer);           // и такт мяча футбола
    clearInterval(st.tagTimer); clearInterval(st.brTimer);   // тики Tag и зоны Battle Royale
    hsRooms.delete(room);
    return;
  }
  if (leftId && leftId === st.seekerId && st.phase === 'lobby') hsSpin(io, room, st);
}

/* ================== ЗАЩИТА СОКЕТОВ ==================
   Гость мог назвать себя любым ником — в том числе чужим или ником
   владельца. Теперь имя подтверждённой сессии сильнее присланного,
   а гостю, замахнувшимся на чужой ник, сервер его меняет. */
const CLEAN = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;
function cleanText(v, max) {
  return String(v == null ? '' : v).replace(CLEAN, '').slice(0, max);
}
function cleanName(v) {
  var out = cleanText(v, 20).replace(/[<>"'&]/g, '').trim();
  /* Битые имена («NaN», «undefined» — скрин игрока с «NaN» над головой):
     в комнату они не попадают, вместо них сервер даст гостевое имя. */
  if (/^(nan|undefined|null)$/i.test(out)) return '';
  return out;
}
/* Фильтр плохих ников (#1216): мат в нике заменяем звёздочками — как цензура
   чата (см. profanity.js на клиенте), только серверно и без настроек: ник
   видят все, «выключить цензуру» для него не даём. */
const NICK_BAD = /(fuck|shit|bitch|whore|slut|cunt|dick|pussy|nigg|fagg|rape|пидор|пидар|хуй|хуе|хуё|бля|сука|шлюх|мудак|гандон|гондон|еба|ёба|еба|заеб|выеб|уеб|пизд|сперм|дроч)/gi;
function nickFilter(v) {
  return String(v || '').replace(NICK_BAD, m => '*'.repeat(Math.max(1, m.length)));
}
function sessionName(cookieHeader) {
  try {
    const out = {};
    String(cookieHeader || '').split(';').forEach(p => {
      const i = p.indexOf('=');
      if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
    });
    return out.sid ? accountsRef.sessionNameBySid(out.sid) : null;
  } catch (e) { return null; }
}

/* Потолок одного шага для одометра (см. movePlayer). С запасом: пакет
   движения уходит раз в 33–50 мс, а игрок в одиночной комнате — раз в
   секунду, и за эту секунду он честно успевает пролететь несколько
   сотен пикселей. Всё, что длиннее, — это телепорт или подставленная
   координата: в путь не засчитываем, но и не блокируем. */
const MAX_STEP = 600;

// простые лимиты событий на соединение: чат-флуд и спам позицией невозможны
function socketLimiter(perSecond, perTenSec) {
  const st = { sec: 0, secAt: Date.now(), win: 0, winAt: Date.now() };
  return function () {
    const now = Date.now();
    if (now - st.secAt >= 1000) { st.secAt = now; st.sec = 0; }
    if (now - st.winAt >= 10000) { st.winAt = now; st.win = 0; }
    st.sec++; st.win++;
    return st.sec > perSecond || st.win > perTenSec;
  };
}

/* Война и жетоны — отдельный модуль (см. war.js): бой, жетоны на карте, магазин. */
const war = require('./war.js')({ io, gameState, hsMembers, hsTeamOf, sessionName,
  credit: hsCreditAndNotify, creditScore: (acct) => accountsRef.creditHsScore(acct, HS_PTS_SURVIVE),
  endEarly: hsEndRoundEarly });
// «Вечеринка» (см. party.js): викторина, угадай слово, строительная битва
const party = require('./party.js')({ io, gameState, hsMembers, sessionName,
  credit: hsCreditAndNotify, creditScore: (acct) => accountsRef.creditHsScore(acct, HS_PTS_SURVIVE),
  endEarly: hsEndRoundEarly });
// «Приключение» (см. adventure.js): башня с боссом и оборона кристалла, классы
const adventure = require('./adventure.js')({ io, gameState, hsMembers, sessionName,
  credit: hsCreditAndNotify, creditScore: (acct) => accountsRef.creditHsScore(acct, HS_PTS_SURVIVE),
  endEarly: hsEndRoundEarly });

/* Активные голосования за изгнание (идея #979 «Vote-kick system»):
   room -> { target, name, votes:Set, ends }. Состояние общее на все
   соединения — иначе голоса разных игроков попадали бы в разные
   голосования и большинство никогда бы не собралось. */
const kickVotes = new Map();

// Инициализация
// совместный редактор карт: только пересылка правок между участниками (см. coopEdit.js)
require('./coopEdit.js').register(io, (s) => sessionName(s.handshake.headers.cookie));
io.on('connection', (socket) => {
  gameState.stats.totalPlayers++;
  // временная диагностика для выбора датацентра — см. recordGeoHit в extras.js
  require('./extras.js').recordGeoHit(socket.handshake.headers['cf-ipcountry']);

  const account = sessionName(socket.handshake.headers.cookie);  // подтверждённый ник или null
  const limMove = socketLimiter(90, 700);    // движение идёт 30 раз/сек, запас на всплески
  const limChat = socketLimiter(4, 8);       // чат: не чаще 4 в секунду и 8 в 10 сек
  const limCaught = socketLimiter(1, 2);     // «все пойманы» — не чаще раза в раунд
  const limPing = socketLimiter(2, 12);      // замер задержки — раз в пару секунд
  const limHsCatch = socketLimiter(8, 30);   // индивидуальных поимок в комнате в раунде немного, но с запасом
  const limRace = socketLimiter(3, 10);      // старт/финиш забега — не гоночный протокол сам по себе
  const limDraw = socketLimiter(2, 6);       // линии на карте — не спамить кистью
  const limVote = socketLimiter(3, 12);      // голос за следующую карту — можно передумать, но не спамить
  const limPoison = socketLimiter(2, 6);     // касание яда в зомби-раунде — срабатывает раз, дальше уже зомби
  const limFree = socketLimiter(4, 20);      // Cops and Robbers: освободить пойманного грабителя
  const limCtf = socketLimiter(5, 30);       // Capture the Flag: взять, донести, вернуть флаг
  const limShot = socketLimiter(6, 40);      // война: выстрел/удар — перезарядка всё равно не даст чаще
  const limHit = socketLimiter(12, 80);      // война: попадания (бомба задевает сразу нескольких)
  const limTok = socketLimiter(6, 40);       // жетоны: подобрать
  const limShop = socketLimiter(4, 20);      // магазин: купить
  const limParty = socketLimiter(8, 40);     // «Вечеринка»: ответ, догадка, модель, оценка
  const limStroke = socketLimiter(30, 300);  // «Угадай слово»: штрихи рисующего (кусками по ~16 мс)
  const limAdv = socketLimiter(16, 100);     // приключение: удары и выстрелы (меч задевает нескольких)
  let joinedAt = 0;

  /* Замер задержки: клиент присылает свою метку времени, сервер возвращает
     её обратно. Никакой синхронизации часов — считаем разницу по одним и
     тем же локальным часам клиента. */
  socket.on('pingCheck', (t) => {
    if (limPing()) return;
    socket.emit('pongCheck', t);
  });

  socket.on('join', (data) => {
    if (Date.now() - joinedAt < 1500) return;   // без повторных join подряд
    joinedAt = Date.now();
    data = data || {};
    const mode = cleanName(data.gameMode) || 'main';
    const roomName = cleanName(data.room) || 'main';
    if (!ALLOWED_GAME_MODES.has(mode)) {
      socket.emit('joinDenied', { reason: 'invalidMode' });
      return;
    }
    // режим входит в ключ комнаты, поэтому режимы не пересекаются
    const room = mode + ':' + roomName;
    const existingRoom = gameState.rooms.get(room);
    const previousPlayer = gameState.players.get(socket.id);
    if (!existingRoom && gameState.rooms.size >= MAX_ACTIVE_ROOMS) {
      socket.emit('joinDenied', { reason: 'serverBusy' });
      return;
    }
    const cfgLim = hsRooms.has(room) && hsRooms.get(room).cfg ? hsRooms.get(room).cfg.limit : 0;
    if (existingRoom && existingRoom.size >= (isDuelRoom(room) ? 2 : cfgLim || ROOM_FULL)
        && (!previousPlayer || previousPlayer.room !== room)) {
      socket.emit('joinDenied', { reason: 'roomFull' });
      return;
    }
    let name = nickFilter(cleanName(data.playerName));   // мат в нике — под звёзды (#1216)
    if (account) {
      name = account;                            // сессия сильнее присланного имени
    } else if (name && accountsRef.nameIsTaken(name)) {
      name = 'Guest' + Math.floor(100 + Math.random() * 900);   // чужой ник гостю не достанется
    }
    if (!name) name = 'Guest' + Math.floor(100 + Math.random() * 900);

    /* ===== Режим наблюдателя (идеи #66 «Fully spectating ability», #4665
       «Add Spectator mode», #4980/#4995 «наблюдать за игроками свободной
       камерой, не принимая участие в самой игре») =====
       Наблюдатель не создаёт игрока: не занимает слот в полной комнате,
       не получает награды, не участвует в раундах. Он сидит в тех же
       socket.io-комнатах (игровой + наблюдателей), поэтому видит все кадры,
       события и чат комнаты, а его собственные реплики уходят только
       наблюдателям (см. sendChat). Выход — обычный disconnect. */
    if (data.spectator === true) {
      // выйти из прежней комнаты (как игрок — см. ниже), если он туда был зачислен
      if (previousPlayer && previousPlayer.room) {
        const prevRoom = previousPlayer.room;
        socket.leave(prevRoom); socket.leave('spec:' + prevRoom);
        const prevSpecs = gameState.spectators.get(socket.id);
        if (prevSpecs) { gameState.spectators.delete(socket.id); broadcastSpecList(prevRoom); }
      }
      gameState.spectators.set(socket.id, { id: socket.id, name: name, room: room, joinedAt: Date.now() });
      socket.join(room);              // кадры, события и общий чат комнаты
      socket.join('spec:' + room);    // реплики и список наблюдателей
      socket.emit('specOk', { room: room, name: name, mode: mode });
      // стартовое состояние: состав комнаты и текущая фаза пряток / очки гонки
      const plist = Array.from(gameState.rooms.get(room) || [])
        .map(id => gameState.players.get(id)).filter(p => p);
      socket.emit('playersList', plist);
      const specSt = hsRooms.get(room);
      if (mode === 'hideAndSeek' && specSt) {
        const specN = hsMembers(room).length;
        const specSecret = specSt.variant === 'murder';
        socket.emit('hsState', { phase: specSt.phase,
          msLeft: Math.max(0, specSt.endsAt - Date.now()),
          roundNum: specSt.roundNum,
          seekerId: specSecret || hsNoHunt(specSt.variant) ? null : specSt.seekerId,
          seekerName: specSecret || hsNoHunt(specSt.variant) ? '' : specSt.seekerName,
          map: hsMapOf(specSt),
          broId: specSt.variant === 'bro' ? specSt.seekerId : null,
          seekerIds: specSecret ? [] : specSt.phase === 'round' ? Array.from(specSt.seekerIds || []) : (specSt.copIds || []),
          out: specSt.phase === 'round' && specSt.caughtSet ? Array.from(specSt.caughtSet) : [],
          variant: specSt.variant || 'classic',
          role: null, teams: specSt.teams ? hsTeamsObj(specSt) : null,
          bases: specSt.teams ? specSt.bases : null, points: specSt.teams ? specSt.domPoints : null,
          ctf: specSt.ctf ? hsCtfState(specSt) : null, dom: specSt.dom ? hsDomState(specSt) : null,
          bw: specSt.beds ? hsBwState(specSt) : null,
          apoc: !!specSt.apoc,
          vote: specSt.phase === 'round' ? hsVoteState(specSt) : null,
          fixed: specSt.fixedVariant || null, need: hsFixedMin(specSt.fixedVariant), wait: hsFixedWait(specSt, specN),
          ...war.joinState(specSt, socket.id),
          adv: specSt.phase === 'round' ? adventure.state(specSt) : null, advCls: null });
        party.join(specSt, room, socket.id);
        adventure.join(specSt, room, socket.id);
      }
      if (mode === 'race') socket.emit('raceScores', raceScoreboard(room));
      broadcastSpecList(room);
      return;   // дальше обычный путь игрока наблюдателю не нужен
    }

    if (account) {
      /* Один аккаунт — один активный игрок. Иначе вторая вкладка или
         другое устройство под тем же логином заходит в игру отдельным
         "клоном": оба сокета создают свой player, и оба видны в комнате
         как два разных персонажа с одним именем. Второй заход, пока
         первый ещё на связи, просто не пускаем — очередь эмитит клиенту
         причину, а сама заявка на join отклоняется целиком.
         (Наблюдатель выше — не игрок: два окна наблюдать можно.) */
      const acctKey = accountsRef.key(account);
      const ownerId = gameState.activeAccounts.get(acctKey);
      if (ownerId && ownerId !== socket.id && io.sockets.sockets.has(ownerId)) {
        socket.emit('joinDenied', { reason: 'duplicateAccount' });
        return;
      }
      gameState.activeAccounts.set(acctKey, socket.id);
    }

    /* Повторный join на том же сокете (другой режим/комната) иначе
       оставляет сокет висеть в старой комнате навсегда: старый Set
       никогда не пустеет, таймеры hsRooms для неё не гаснут, а игрок
       продолжает получать кадры и получать HS-награды за раунд, из
       которого он фактически ушёл. */
    const prevPlayer = previousPlayer;
    if (prevPlayer && prevPlayer.room) {
      const prevRoom = prevPlayer.room;
      socket.leave(prevRoom);
      const prevSet = gameState.rooms.get(prevRoom);
      if (prevSet) {
        prevSet.delete(socket.id);
        if (prevSet.size === 0) {
          gameState.rooms.delete(prevRoom);
          gameState.stats.totalRooms--;
        }
      }
      roomLeftAt.set(prevRoom, Date.now());
      io.to(prevRoom).emit('playerLeft', { playerId: socket.id });
      if (prevRoom.indexOf('hideAndSeek:') === 0) hsOnLeave(io, prevRoom, socket.id);
      if (prevRoom.indexOf('race:') === 0) { broadcastRaceScores(io, prevRoom); raceOnLeave(io, prevRoom); }
    }

    const clan = account ? require('./clans.js').clanOf(account) : null;
    const player = {
      id: socket.id,
      nid: (nidSeq = (nidSeq + 1) % 1000000000),
      name: name,
      gameMode: mode,
      room: room,
      position: { x: Math.random() * 800, y: Math.random() * 600 },
      joinedAt: Date.now(),
      /* Часы в игре (см. accounts.js addPlayed): у вошедшего в аккаунт —
         его ник и метка, от которой копим проведённое в сети время. */
      acct: account || null,
      playT: Date.now(),
      chatColor: account ? accountsRef.chatColorOf(account) : '',   // купленный цвет реплик, см. accounts.js
      nickColor: account ? accountsRef.nickColorOf(account) : '',   // купленный цвет ника под фигурой
      clanTag: clan ? clan.tag : '',       // тег и цвет клана рядом с ником, см. clans.js
      clanColor: clan ? clan.color : '',
      linesUsed: 0,    // «нарисовать линию» — ограниченное число раз за вход, см. drawLine
      ready: false     // «Private lobby» (фото-идея IMG_3186): готовность к старту в приватной комнате
    };

    gameState.players.set(socket.id, player);

    if (!gameState.rooms.has(room)) {
      gameState.rooms.set(room, new Set());
      gameState.stats.totalRooms++;
    }

    gameState.rooms.get(room).add(socket.id);
    socket.join(room);

    const roomPlayers = Array.from(gameState.rooms.get(room))
      .map(id => gameState.players.get(id))
      .filter(p => p);

    /* Новичку нужно полное состояние всех: скин, размер, цвет. В обычных
       кадрах редкие поля не повторяются — они уходят только при
       изменении. Поэтому на вход сбрасываем «что уже отправлено» у всей
       комнаты: ближайший кадр придёт полным.

       Именно из-за этого чужие скины пропадали: тот, кто прислал свой
       скин до твоего прихода, больше его не повторял. */
    roomPlayers.forEach(p => { p.sent = {}; p.dirty = true; });

    io.to(room).emit('playersList', roomPlayers);
    io.to(room).emit('playerJoined', player);
    socket.emit('nameFixed', { name: name });    // игрок показывает себе ровно то, что решил сервер

    /* Прятки: фазы и рулетку задаёт сервер. Первому игроку комнаты —
       сразу новая рулетка (она уйдёт и ему, и всем кто в комнате;
       одному играть можно — см. hsStartLobby), остальные получают
       текущее состояние, чтобы не остаться без роли. */
    if (mode === 'hideAndSeek') {
      let st = hsRooms.get(room);
      if (!st) {
        st = { phase: 'lobby', roundNum: 0, endsAt: 0, timer: null,
               lastSeeker: null, prevSeeker: null,
               seekerId: null, seekerName: '', caughtSent: false, storyTimer: null,
               fixedVariant: hsFixedOf(roomName) };
        // Story-приглашение: лимит времени на всю сессию, а не на раунд —
        // отдельный таймер, обрывающий цикл лобби/раунд (см. hsEndStory)
        if (roomName.indexOf('story_') === 0) {
          const storyInfo = require('./story.js').getRoom(roomName);
          if (storyInfo && storyInfo.limitMs)
            st.storyTimer = setTimeout(() => hsEndStory(io, room, st), storyInfo.limitMs);
          /* Карта Story задана приглашением на всю сессию: помечаем её,
             чтобы hsPickMap не подменил её случайной на каждом лобби. */
          if (storyInfo && storyInfo.mapName) {
            st.storyMap = true;
            st.map = { author: storyInfo.author, mapName: storyInfo.mapName };
          }
        }
        hsRooms.set(room, st);
        /* Сложность приключения (фото IMG_3208: Easy +1 / Normal +3 /
           Hard +5 монет): приходит из URL страницы режима (?diff=...) и
           действует на всю комнату — масштабирует врагов и награду
           (см. adventure.js, DIFFS). */
        if (st.fixedVariant === 'adventure' && ['easy', 'normal', 'hard'].indexOf(data.diff) !== -1)
          st.advDiff = data.diff;
        hsStartLobby(io, room, st);
      } else {
        /* вошедшие в лобби приключения тоже могут выбрать сложность */
        if (st.fixedVariant === 'adventure' && st.phase === 'lobby' && ['easy', 'normal', 'hard'].indexOf(data.diff) !== -1)
          st.advDiff = data.diff;
        // искатель мог переподключиться с новым сокетом — возвращаем ему роль
        // Murder Mystery: вернувшийся шериф снова шериф — молча, роль тайная
        if (st.phase === 'round' && st.variant === 'murder' && st.sheriffName && st.sheriffName === name
            && st.sheriffId !== socket.id) {
          if (st.seekerOdo) { st.seekerOdo.delete(st.sheriffId); st.seekerOdo.set(socket.id, player.odo || 0); }
          st.sheriffId = socket.id;
        }
        if (st.phase === 'round' && st.seekerName && st.seekerName === name && !hsNoHunt(st.variant)
            && st.seekerId !== socket.id) {
          const oldId = st.seekerId;
          if (st.seekerIds) { st.seekerIds.delete(oldId); st.seekerIds.add(socket.id); }
          if (st.seekerOdo) st.seekerOdo.delete(oldId);
          if (st.copIds) st.copIds = st.copIds.map(id => id === oldId ? socket.id : id);
          st.seekerId = socket.id;
          // новый сокет — новый одометр с нуля, отметку раунда сдвигаем,
          // иначе искатель после переподключения никого не смог бы поймать
          if (st.seekerOdo) st.seekerOdo.set(socket.id, player.odo || 0);
          // убийцу не объявляем — его роль вернёт ему hsState ниже
          if (st.variant !== 'murder') io.to(room).emit('hsPhase', { phase: 'round',
            msLeft: Math.max(0, st.endsAt - Date.now()),
            seekerId: st.seekerId, seekerName: st.seekerName, map: hsMapOf(st), apoc: !!st.apoc,
            seekerIds: Array.from(st.seekerIds || []), variant: st.variant });
        }
        // командный вариант: вошедший — в меньшую команду, путь для флага считаем с этой минуты
        if (hsTeamVariant(st.variant) && st.teams && !st.teams.has(socket.id)) {
          st.teams.set(socket.id, hsSmallerTeam(st));
          if (st.teamOdo) st.teamOdo.set(socket.id, player.odo || 0);
          io.to(room).emit('hsTeams', { teams: hsTeamsObj(st) });
        }
        /* Зашёл, пока идёт лобби, — отметку одометра ставим ему прямо
           сейчас: hsStartLobby снял её только с тех, кто уже был в
           комнате, а путь до укрытия он пробежит после этой строки
           (см. hsStartRound и hsAwardRoundEnd). */
        if (st.phase === 'lobby') {
          if (!st.lobbyOdo) st.lobbyOdo = new Map();
          st.lobbyOdo.set(socket.id, player.odo || 0);
        }
        /* Отдельный режим: второй игрок вошёл, пока шло лобби, — рулетка сразу заново, уже этим
           режимом (ниже); тогда и причину ожидания вошедшему не шлём — режим вот-вот начнётся. */
        const fixedN = hsMembers(room).length;
        const fixedRespin = !!st.fixedVariant && st.phase === 'lobby' && !hsFixedIs(st) && !hsFixedBlock(st, fixedN);
        const secret = st.variant === 'murder';
        war.join(st, room, socket.id);            // война: вошедший посреди раунда — со свежим здоровьем
        socket.emit('hsState', { phase: st.phase,
          msLeft: Math.max(0, st.endsAt - Date.now()),
          roundNum: st.roundNum,
          seekerId: secret || hsNoHunt(st.variant) ? null : st.seekerId, seekerName: secret || hsNoHunt(st.variant) ? '' : st.seekerName, map: hsMapOf(st),
          broId: st.variant === 'bro' ? st.seekerId : null,
          // догоняющему нужен весь список охотящихся — не только исходного
          // искателя, но и всех, кого заразили до его входа (см. hsCatch);
          // в лобби Cops and Robbers — уже вытянутые копы
          seekerIds: secret ? [] : st.phase === 'round' ? Array.from(st.seekerIds || []) : (st.copIds || []),
          // кто уже пойман (выбыл, сидит в тюрьме)
          out: st.phase === 'round' && st.caughtSet ? Array.from(st.caughtSet) : [],
          variant: st.variant || 'classic',
          role: secret ? hsSecretRole(st, socket.id) : null,
          teams: st.teams ? hsTeamsObj(st) : null, bases: st.teams ? st.bases : null, points: st.teams ? st.domPoints : null,
          ctf: st.ctf ? hsCtfState(st) : null, dom: st.dom ? hsDomState(st) : null,
          bw: st.beds ? hsBwState(st) : null,
          apoc: !!st.apoc,
          vote: st.phase === 'round' ? hsVoteState(st) : null,
          fixed: st.fixedVariant || null, need: hsFixedMin(st.fixedVariant), wait: fixedRespin ? null : hsFixedWait(st, fixedN),
          ...war.joinState(st, socket.id),
          adv: st.phase === 'round' ? adventure.state(st) : null,
          advCls: st.fixedVariant === 'adventure' ? adventure.classes(st, hsMembers(room)) : null });
        party.join(st, room, socket.id);          // мини-игра: что идёт сейчас (и уже нарисованное)
        adventure.join(st, room, socket.id);      // приключение: вошедший — в команде, с полным здоровьем
        if (fixedRespin) {
          st.variant = hsPickVariant(st, fixedN);
          hsSpin(io, room, st);
        } else if (st.variant === 'wait' && st.phase === 'round' && !hsFixedBlock(st, fixedN)) {
          // ждали игроков, и их уже хватает — ожидание кончается сразу, режим начнётся с нового лобби
          hsEndRoundEarly(room, st);
        } else if (st.fixedVariant && hsFixedWait(st, fixedN) !== st.fixedWait) {
          /* причина ожидания сменилась (игроков хватает, но на карте нет укрытий или раунд уже
             идёт) — говорим остальным; новичку её уже принёс hsState */
          st.fixedWait = hsFixedWait(st, fixedN);
          socket.to(room).emit('hsFixedWait', { fixed: st.fixedVariant, need: hsFixedMin(st.fixedVariant), wait: st.fixedWait });
        }
      }
    }

    // своя комната пряток: кто хост и какие настройки (см. hsHostCfg)
    if (mode === 'hideAndSeek' && isPrivateRoom(room) && hsRooms.get(room)) socket.emit('hsHost', hsHostInfo(room, hsRooms.get(room)));

    // Гонка: новичку и всей комнате — актуальная табличка очков (новый участник входит в неё с нулём)
    if (mode === 'race') { broadcastRaceScores(io, room); raceOnJoin(io, socket, room, roomName); }
  });

  socket.on('movePlayer', (data) => {
    if (limMove()) return;
    const player = gameState.players.get(socket.id);
    if (player && data && data.position) {
      player.seen = Date.now();
      const p = data.position;
      const say = cleanText(p.say, 80);
      const pos = {
        x: Math.max(-99999, Math.min(99999, Number(p.x) || 0)),
        y: Math.max(-99999, Math.min(99999, Number(p.y) || 0)),
        w: Math.max(0, Math.min(999, Number(p.w) || 0)),
        h: Math.max(0, Math.min(999, Number(p.h) || 0)),
        color: cleanText(p.color, 20),
        say: say,
        fin: !!p.fin,
        hid: !!p.hid,
        // эмоция (идея «Emotions: Sit / Sleep»): только эти две позы
        pose: p.pose === 'sit' || p.pose === 'sleep' ? p.pose : ''
      };
      if (p.sk !== undefined) pos.sk = cleanText(p.sk, 120);
      else if (player.position) pos.sk = player.position.sk;   // не прислали — значит не менялся

      /* Одометр: сколько игрок реально прошёл по мнению СЕРВЕРА. Награды
         (финиш забега, поимка в прятках) сверяются с ним — иначе скрипт,
         который не двигается вообще, а только шлёт «я финишировал» или
         «я поймал», получает то же, что и играющий человек.

         Один шаг длиннее MAX_STEP в счёт не идёт: так подставленный
         прыжок через полкарты не накручивает одометр, но и не ломает
         телепорты — сам телепорт работает как работал, просто не
         засчитывается как пройденный путь. */
      const prev = player.position;
      if (prev) {
        const d = Math.hypot(pos.x - prev.x, pos.y - prev.y);
        if (d <= MAX_STEP) player.odo = (player.odo || 0) + d;
      }
      player.moves = (player.moves || 0) + 1;
      player.position = pos;
      // прятки и война: где игроки ходят — там можно положить жетон (см. track в war.js)
      if (String(player.room).indexOf('hideAndSeek:') === 0) {
        const hst = hsRooms.get(player.room);
        if (hst) war.track(hst, socket.id, pos);
      }
      /* Ничего не рассылаем прямо здесь. Раньше каждый пакет движения
         уходил каждому в комнате отдельным сообщением: 40 игроков по
         14 пакетов в секунду давали ~22 000 сообщений в секунду на одну
         комнату. Теперь позиция просто помечается изменённой, а комната
         получает один общий кадр 30 раз в секунду (см. снапшоты ниже). */
      player.dirty = true;
    }
  });

  /* saveMap/getMaps удалены в v103: эти сокет-обработчики были мёртвым
     кодом (ни одна страница игры их не вызывает), но позволяли любому
     игроку забить до 400 МБ памяти сервера спамом «карт» по 400 КБ. */

  /* ---------- «Private lobby» (фото-идея IMG_3186) ----------
     В приватной комнате игрок отмечается готовым: галочка у имени в
     панели лобби, под ней «N/M ready». Готовость хранится на объекте
     игрока и рассылается всем через playersList — картой и раундами
     это не управляет (старт раундов ведёт сервер как раньше), но
     комната сразу видит, кто на месте и кто ещё собирается. */
  socket.on('lobbyReady', (d) => {
    const p = gameState.players.get(socket.id);
    if (!p) return;
    p.ready = !!(d && d.ready);
    const set = gameState.rooms.get(p.room);
    if (!set) return;
    const roomPlayers = Array.from(set).map(id => gameState.players.get(id)).filter(Boolean);
    io.to(p.room).emit('playersList', roomPlayers);
  });

  socket.on('sendChat', (data) => {
    if (limChat()) return;
    /* Реплика наблюдателя (см. режим наблюдателя в join): уходит ТОЛЬКО
       другим наблюдателям комнаты (идея #66: «only others spectators can
       see the spectators chat») — игроки её не видят вовсе. */
    const spec = gameState.spectators.get(socket.id);
    if (spec && data) {
      io.to('spec:' + spec.room).emit('chatMessage', {
        playerId: socket.id,
        playerName: spec.name,
        text: cleanText(data.text, 200),
        color: '',
        spec: true,
        timestamp: Date.now(),
        room: spec.room
      });
      return;
    }
    const player = gameState.players.get(socket.id);
    if (player && data) {
      const room = player.room;
      const message = {
        playerId: socket.id,
        playerName: player.name,
        text: cleanText(data.text, 200),
        color: player.chatColor || '',
        timestamp: Date.now(),
        room: room
      };

      if (!gameState.chatMessages.has(room)) {
        gameState.chatMessages.set(room, []);
      }

      const roomChat = gameState.chatMessages.get(room);
      roomChat.push(message);

      if (roomChat.length > 200) {
        roomChat.shift();
      }

      io.to(room).emit('chatMessage', message);
    }
  });

  /* Линия на карте — «покажи дорогу»: рисуется мышью/пальцем поверх игры,
     видна всем в комнате (или только одному выбранному игроку — data.target,
     клиент даёт выбрать в селекте рядом с кнопкой) пару секунд и сама
     гаснет (клиент решает, когда убрать — сервер только разносит точки и
     ограничивает количество линий за вход, чтобы не заспамили карту). */
  const MAX_LINES_PER_JOIN = 8;
  const MAX_LINE_POINTS = 300;
  socket.on('drawLine', (data) => {
    if (limDraw()) return;
    const player = gameState.players.get(socket.id);
    if (!player || !data || !Array.isArray(data.points)) return;
    player.linesUsed = (player.linesUsed || 0) + 1;
    if (player.linesUsed > MAX_LINES_PER_JOIN) {
      socket.emit('drawLineQuota', { left: 0 });
      return;
    }
    const pts = data.points.slice(0, MAX_LINE_POINTS)
      .filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.y))
      .map(p => ({ x: Math.max(-20000, Math.min(20000, p.x)), y: Math.max(-20000, Math.min(20000, p.y)) }));
    if (pts.length < 2) return;
    // приватная линия — только выбранному игроку из той же комнаты, иначе как раньше всей комнате
    let recipient = io.to(player.room);
    if (typeof data.target === 'string' && data.target !== socket.id) {
      const targetPlayer = gameState.players.get(data.target);
      if (targetPlayer && targetPlayer.room === player.room) recipient = io.to(data.target);
      else return;
    }
    recipient.emit('drawLine', { playerId: socket.id, points: pts });
    socket.emit('drawLineQuota', { left: Math.max(0, MAX_LINES_PER_JOIN - player.linesUsed) });
  });

  socket.on('getChatHistory', () => {
    /* История только СВОЕЙ комнаты: раньше в запросе можно было указать
       любую — и подглядывать чаты, к которым ты не присоединён. */
    const player = gameState.players.get(socket.id);
    const room = player ? player.room : 'main';
    const messages = gameState.chatMessages.get(room) || [];
    socket.emit('chatHistory', messages);
  });

  /* Голосование за изгнание (идея #979 «Vote-kick system»): игроки комнаты
     сами убирают нарушителя, не дожидаясь владельца. Голосование объявляется
     против одного конкретного игрока, у каждого один голос; для изгнания
     нужно строго больше половины участников комнаты без самой цели.
     Голосование живёт 20 секунд и одно на комнату; при выходе голосовавшего
     или цели голосование снимается (см. disconnect ниже). */

  socket.on('voteKick', (data) => {
    const now = Date.now();
    kickVotes.forEach((v, r) => { if (v.ends <= now) kickVotes.delete(r); });
    const player = gameState.players.get(socket.id);
    if (!player) return;
    const room = player.room;
    const set = gameState.rooms.get(room);
    if (!set || set.size < 3) {
      socket.emit('voteKickTally', { name: String(data && data.name || ''), error: 'small' });
      return;
    }
    const name = String(data && data.name || '').trim().slice(0, 20);
    let targetId = null;
    set.forEach(id => {
      const p = gameState.players.get(id);
      if (p && p.name === name) targetId = id;
    });
    if (!targetId || targetId === socket.id) return;
    let v = kickVotes.get(room);
    if (!v || v.target !== targetId) {
      v = { target: targetId, name: name, votes: new Set(), ends: now + 20000 };
      kickVotes.set(room, v);
    }
    v.votes.add(socket.id);
    const need = Math.floor((set.size - 1) / 2) + 1;
    io.to(room).emit('voteKickTally', { name: name, n: v.votes.size, need: need });
    if (v.votes.size >= need) {
      kickVotes.delete(room);
      const tSock = io.sockets.sockets.get(targetId);
      io.to(room).emit('voteKickTally', { name: name, n: v.votes.size, need: need, done: true, kicked: true });
      if (tSock) {
        tSock.emit('kicked', { by: 'vote' });
        setTimeout(() => { try { tSock.disconnect(true); } catch (e) {} }, 400);
      }
      console.log('[vote-kick] ' + name + ' kicked from ' + room + ' by ' + v.votes.size + ' votes');
    }
  });


  // прятки: искатель сообщил, что поймал всех — раунд можно заканчивать досрочно
  /* Голос за следующую карту (см. hsOpenVote). Только во время охоты и
     только за одну из предложенных карт; повторный голос заменяет прежний. */
  socket.on('hsVote', (data) => {
    if (limVote()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('hideAndSeek:') !== 0) return;
    const st = hsRooms.get(player.room);
    if (!st || st.phase !== 'round' || !st.vote) return;
    const i = Number(data && data.i);
    if (!Number.isInteger(i) || i < 0 || i >= st.vote.options.length) return;
    st.vote.votes.set(socket.id, i);
    io.to(player.room).emit('hsVoteTally', { counts: hsVoteCounts(st) });
  });

  /* Прячущийся коснулся яда в зомби-раунде — сам становится зомби, как если бы его поймали
     (см. onHazard в game.js). Заражает только себя, поэтому проверки простые: идёт охота,
     раунд зомби, на карте есть яд, игрок ещё прячется. */
  socket.on('hsPoisoned', () => {
    if (limPoison()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('hideAndSeek:') !== 0) return;
    const st = hsRooms.get(player.room);
    if (!st || st.phase !== 'round' || !st.apoc || !st.hasPoison) return;
    if (st.seekerIds && st.seekerIds.has(socket.id)) return;
    if (st.caughtSet && st.caughtSet.has(socket.id)) return;
    if (!(st.roundMembers || []).some(m => m.id === socket.id)) return;
    hsDoInfect(io, player.room, st, socket.id, player, 'poison');
  });

  socket.on('hsCaught', () => {
    if (limCaught()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('hideAndSeek:') !== 0) return;
    hsOnCaught(player.room, socket.id);
  });

  /* Прятки: искатель поймал конкретного игрока — монету за это начисляем
     только раз на цель за раунд и только если сервер сам видит их рядом
     по своим же последним координатам (см. movePlayer). Клиентский
     hsCatch — заявка, а не факт: подделать «поймал», не подойдя к цели
     или переиграв в уже пойманного, не выйдет. */
  /* Прятки (идеи игроков): «Сдаться» — прячущийся сам выходит из раунда, как пойманный
     (в зомби-раунде — становится зомби); и пожелание роли на следующую рулетку (см. hsChances). */
  /* Зомби-раунд (идея «infection: добежать до вертолёта»): прячущийся у вертолёта — спасён, его
     уже не поймать, в конце раунда он выжил. Близость сверяем по присланной позиции и карте. */
  socket.on('hsRescue', () => {
    if (limHsCatch()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('hideAndSeek:') !== 0) return;
    const st = hsRooms.get(player.room);
    if (!st || st.phase !== 'round' || !st.apoc || st.caughtSent || !(st.helis || []).length) return;
    if ((st.seekerIds && st.seekerIds.has(socket.id)) || (st.caughtSet && st.caughtSet.has(socket.id)) || st.rescued.has(socket.id)) return;
    if (!(st.roundMembers || []).some(m => m.id === socket.id)) return;
    const p = player.position;
    if (!p || !st.helis.some(h => p.x + (p.w || 30) > h.x - 40 && p.x < h.x + h.w + 40 && p.y + (p.h || 100) > h.y - 40 && p.y < h.y + h.h + 40)) return;
    st.rescued.add(socket.id);
    io.to(player.room).emit('hsRescued', { id: socket.id, name: player.name });
    const left = (st.roundMembers || []).some(m => !st.caughtSet.has(m.id) && !st.rescued.has(m.id));
    if (!left) hsEndRoundEarly(player.room, st);
  });
  socket.on('hsGiveUp', () => {
    if (limHsCatch()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('hideAndSeek:') !== 0) return;
    const st = hsRooms.get(player.room);
    if (!st || st.phase !== 'round' || !st.seekerIds || st.caughtSent || hsNoHunt(st.variant) || st.variant === 'cops' || st.variant === 'tag' || hsTeamVariant(st.variant)) return;
    if (st.seekerIds.has(socket.id) || (st.caughtSet && st.caughtSet.has(socket.id))) return;
    if (!(st.roundMembers || []).some(m => m.id === socket.id)) return;
    if (!st.caughtSet) st.caughtSet = new Set();
    hsDoInfect(io, player.room, st, socket.id, player, 'giveup');
  });
  /* Выбор команды (идея игроков): пока лобби, после раздачи — перейти в команду, где людей
     меньше, чем в твоей. Так перекоса больше чем на одного не бывает. */
  socket.on('hsHostCfg', (data) => {
    if (limHsCatch()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('hideAndSeek:') !== 0 || !isPrivateRoom(player.room)) return;
    const st = hsRooms.get(player.room);
    if (!st || hsHostOf(player.room, st) !== socket.id) return;
    st.cfg = hsCfgClean(data);
    io.to(player.room).emit('hsHost', Object.assign(hsHostInfo(player.room, st), { changed: true }));
  });
  socket.on('hsPickTeam', (team) => {
    if (limHsCatch()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('hideAndSeek:') !== 0) return;
    const st = hsRooms.get(player.room);
    if (!st || st.phase !== 'lobby' || !hsTeamVariant(st.variant) || !st.teams || !st.teams.has(socket.id)) return;
    const t = String(team || ''), cur = st.teams.get(socket.id);
    if (t === cur || (st.teamList || []).indexOf(t) === -1) return;
    const c = hsTeamCounts(st);
    if (c[t].length >= c[cur].length) return socket.emit('hsTeamFull', { team: t });
    st.teams.set(socket.id, t);
    io.to(player.room).emit('hsTeams', { teams: hsTeamsObj(st) });
  });
  socket.on('hsPref', (data) => {
    const player = gameState.players.get(socket.id);
    if (!player) return;
    const p = data && data.pref;
    player.hsPref = p === 'hide' || p === 'seek' ? p : '';
  });
  socket.on('hsCatch', (data) => {
    if (limHsCatch()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('hideAndSeek:') !== 0) return;
    const room = player.room;
    const st = hsRooms.get(room);
    if (!st || st.phase !== 'round' || !st.seekerIds || st.caughtSent) return;
    if (!st.caughtSet) st.caughtSet = new Set();
    /* Murder Mystery: первые HS_MURDER_GRACE_MS охоты убийца никого не трогает — ни выбить, ни
       случайно задеть шерифа (идея 2019 года: «murderer can't kill anyone for first 20 seconds») */
    if (st.variant === 'murder' && socket.id === st.seekerId && Date.now() - (st.roundStartedAt || 0) < HS_MURDER_GRACE_MS) return;
    const targetId = String((data && data.targetId) || '');
    if (!targetId || targetId === socket.id) return;
    // Murder Mystery: шериф ловит только убийцу — касание невиновного ему ничего не делает
    const sheriff = st.variant === 'murder' && socket.id === st.sheriffId && !st.caughtSet.has(socket.id);
    if (sheriff) { if (targetId !== st.seekerId) return; }
    else if (!st.seekerIds.has(socket.id) || st.seekerIds.has(targetId)) return;
    if (st.caughtSet.has(targetId) || (st.rescued && st.rescued.has(targetId))) return;   // спасённого вертолётом не поймать
    const target = gameState.players.get(targetId);
    if (!target || target.room !== room) return;
    const sp = player.position, tp = target.position;
    if (!sp || !tp) return;
    // запас сверх клиентского порога (34x60) — под сетевую задержку между кадрами
    if (Math.abs(sp.x - tp.x) > 80 || Math.abs(sp.y - tp.y) > 120) return;
    /* Близость считается по координатам, которые прислал сам искатель, —
       значит скрипт мог просто подставлять себе координаты жертвы и
       «ловить» всех, не сходя с места. Чтобы дойти до жертвы по-честному,
       надо пройти путь: требуем реально пройденное расстояние за этот
       раунд (сам телепорт в счёт не идёт, см. MAX_STEP в movePlayer).
       Считаем именно за раунд, от отметки этого конкретного искателя:
       у заражённого она снята в момент заражения (см. ниже), поэтому
       общий пробег за всю сессию тут ни при чём. */
    const base = st.seekerOdo ? (st.seekerOdo.get(socket.id) || 0) : 0;
    if ((player.odo || 0) - base < HS_MIN_DIST) return;
    // шериф вооружён: поймал убийцу или убийца сам тронул шерифа — проиграл убийца
    if (st.variant === 'murder' && (sheriff || targetId === st.sheriffId)) { hsMurdererCaught(io, room, st); return; }
    // Cops and Robbers: освобождённого можно арестовать снова, но монеты и очки — только за первый арест
    const first = !(st.everCaught && st.everCaught.has(targetId));
    // гостю монеты не копим — как и раньше в addCoins, но саму механику
    // заражения это не должно затрагивать: гость-искатель ловит ничуть не
    // хуже, просто без награды (раньше return тут обрывал ВЕСЬ catch —
    // заражение и досрочный конец раунда для гостей-искателей не работали)
    if (account && first) {
      hsCreditAndNotify(socket, account, 1, 'hsCatch');
      require('./quests.js').track(account, 'hs_catch');
      accountsRef.creditHsScore(account, HS_PTS_CATCH);
      hsStat(account, (s) => { s.hsCat = (s.hsCat || 0) + 1; });
      /* Челлендж «поймай 3 игроков искателем» (см. dailyChallenge.js). */
      {
        const cu = accountsRef.getDb().users[accountsRef.key(account)];
        if (cu) { dailyChallenge.bump(cu, 'hsCatch', 1); accountsRef.save(); }
      }
    }
    hsDoInfect(io, room, st, targetId, target);
  });

  /* Война (см. war.js): выстрел или удар, попадание, касание яда; жетоны и магазин — там же. */
  const hsOf = () => {
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('hideAndSeek:') !== 0) return null;
    const st = hsRooms.get(player.room);
    return st ? { room: player.room, st } : null;
  };
  socket.on('warShot', (data) => { if (limShot()) return; const h = hsOf(); if (h) war.shot(h.st, h.room, socket, data); });
  socket.on('warHit', (data) => { if (limHit()) return; const h = hsOf(); if (h) war.hit(h.st, h.room, socket.id, data); });
  socket.on('warHazard', () => { if (limPoison()) return; const h = hsOf(); if (h) war.hazard(h.st, h.room, socket.id); });
  socket.on('tokTake', (data) => { if (limTok()) return; const h = hsOf(); if (h) war.take(h.st, h.room, socket.id, data); });
  socket.on('trapHit', (data) => { if (limHit()) return; const h = hsOf(); if (h) war.trapHit(h.st, h.room, socket.id, data); });
  socket.on('shopBuy', (data) => { if (limShop()) return; const h = hsOf(); if (h) war.buy(h.st, h.room, socket.id, data); });
  // «Вечеринка» (см. party.js): ответ викторины, догадка и рисунок, модель и оценка
  socket.on('partyAns', (data) => { if (limParty()) return; const h = hsOf(); if (h) party.answer(h.st, h.room, socket.id, data); });
  socket.on('partyGuess', (data) => { if (limParty()) return; const h = hsOf(); if (h) party.guess(h.st, h.room, socket.id, data); });
  socket.on('partyDraw', (data) => { if (limStroke()) return; const h = hsOf(); if (h) party.draw(h.st, h.room, socket, data); });
  socket.on('partyClear', () => { if (limParty()) return; const h = hsOf(); if (h) party.clearBoard(h.st, h.room, socket.id); });
  socket.on('partyBuild', (data) => { if (limParty()) return; const h = hsOf(); if (h) party.build(h.st, h.room, socket.id, data); });
  socket.on('partyVote', (data) => { if (limParty()) return; const h = hsOf(); if (h) party.vote(h.st, h.room, socket.id, data); });
  // «Приключение» (см. adventure.js): удар или попадание по врагу, выстрел (картинка для других), лечение мага, класс
  socket.on('advHit', (data) => { if (limAdv()) return; const h = hsOf(); if (h) adventure.hit(h.st, h.room, socket.id, data); });
  socket.on('advShot', (data) => { if (limShot()) return; const h = hsOf(); if (h) adventure.shot(h.st, h.room, socket, data); });
  socket.on('advHeal', () => { if (limShop()) return; const h = hsOf(); if (h) adventure.heal(h.st, h.room, socket.id); });
  socket.on('advGhost', () => { if (limShop()) return; const h = hsOf(); if (h) adventure.ghostOn(h.st, h.room, socket.id); });
  socket.on('advClass', (data) => { if (limShop()) return; const h = hsOf(); if (h) adventure.pickClass(h.st, h.room, socket.id, data); });

  /* Capture the Flag: игрок коснулся флага (см. ctfTouch в game.js). Решает сервер по своим
     координатам: вражеский флаг на базе — взял; несёт вражеский, а свой стоит на базе и он
     у своей базы — очко команде, вражеский флаг домой. Как у поимки, нужен честный путь за раунд. */
  socket.on('ctfTouch', (data) => {
    if (limCtf()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('hideAndSeek:') !== 0 || !player.position) return;
    const room = player.room, st = hsRooms.get(room);
    if (!st || st.phase !== 'round' || !st.ctf || st.caughtSent) return;
    const my = hsTeamOf(st, socket.id);
    if (!my) return;
    const team = data && st.teamList.indexOf(data.team) !== -1 ? data.team : null;
    if (!team || (player.odo || 0) - ((st.teamOdo && st.teamOdo.get(socket.id)) || 0) < HS_MIN_DIST) return;
    const f = st.ctf.flags;
    // какой вражеский флаг уже у меня (несут по одному)
    const carried = st.teamList.find(t => f[t] === socket.id) || null;
    if (team !== my) {
      if (f[team] || carried || !hsNearSpot(player.position, st.bases[team])) return;
      f[team] = socket.id;
      io.to(room).emit('ctfState', hsCtfState(st, { ev: 'take', team, name: player.name }));
      return;
    }
    if (!carried || f[my] || !hsNearSpot(player.position, st.bases[my])) return;
    f[carried] = null;
    st.ctf.score[my]++;
    io.to(room).emit('ctfState', hsCtfState(st, { ev: 'capture', team: my, name: player.name }));
    if (account) {
      hsCreditAndNotify(socket, account, 1, 'hsCatch');
      accountsRef.creditHsScore(account, HS_PTS_CATCH);
    }
    if (st.ctf.score[my] >= HS_CTF_WIN) hsEndRoundEarly(room, st);
  });
  // защитник коснулся того, кто несёт флаг его команды, — флаг возвращается на базу
  socket.on('ctfTag', (data) => {
    if (limCtf()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('hideAndSeek:') !== 0 || !player.position) return;
    const room = player.room, st = hsRooms.get(room);
    if (!st || st.phase !== 'round' || !st.ctf || st.caughtSent) return;
    const my = hsTeamOf(st, socket.id);
    const targetId = String((data && data.targetId) || '');
    if (!my || !targetId || st.ctf.flags[my] !== targetId) return;
    const target = gameState.players.get(targetId);
    if (!target || target.room !== room || !target.position) return;
    const sp = player.position, tp = target.position;
    if (Math.abs(sp.x - tp.x) > 80 || Math.abs(sp.y - tp.y) > 120) return;
    st.ctf.flags[my] = null;
    io.to(room).emit('ctfState', hsCtfState(st, { ev: 'return', team: my, name: player.name }));
  });

  /* ===== Bedwars (идея #4322 «Add bedwars gamemode») =====
     Касание врага убивает его (bwTouch — клиент сообщает о касании, сервер
     проверяет близость и кулдаун по серверным координатам, как в hsCatch).
     Убитый при живой кровати своей команды возрождается на базе; у команды
     с кроватью три «жизни»: три касания врага её кровати (bwHit) — и она
     сломана, после чего убитые выбывают навсегда. Последняя команда с
     живыми побеждает (см. hsTeamWinner — ветка st.beds). */
  const BW_KILL_CD = 1200, BW_BED_CD = 1500, BW_BED_HP = 3;
  socket.on('bwTouch', (data) => {
    if (limCtf()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('hideAndSeek:') !== 0 || !player.position) return;
    const room = player.room, st = hsRooms.get(room);
    if (!st || st.phase !== 'round' || !st.beds || st.caughtSent) return;
    const my = hsTeamOf(st, socket.id);
    const targetId = String((data && data.targetId) || '');
    if (!my || !targetId || targetId === socket.id) return;
    if (st.bwElim && (st.bwElim.has(socket.id) || st.bwElim.has(targetId))) return;
    const target = gameState.players.get(targetId);
    if (!target || target.room !== room || !target.position) return;
    const their = hsTeamOf(st, targetId);
    if (!their || their === my) return;                    // касание своего — ничего
    const last = st.bwLastKill.get(socket.id) || 0;
    if (Date.now() - last < BW_KILL_CD) return;
    st.bwLastKill.set(socket.id, Date.now());
    const sp = player.position, tp = target.position;
    if (Math.abs(sp.x - tp.x) > 80 || Math.abs(sp.y - tp.y) > 120) return;
    // убит: кровать жива — возрождение на своей базе; сломана — выбыл до конца раунда
    const bed = st.beds[their];
    if (bed && (bed.hp | 0) > 0) {
      const base = st.bases && st.bases[their];
      const tSock = io.sockets.sockets.get(targetId);
      if (tSock && base) tSock.emit('bwRespawn', { x: base.x + (base.w || 30) / 2, y: base.y + (base.h || 100) });
      io.to(room).emit('bwState', hsBwState(st, { ev: 'kill', team: their, by: player.name }));
    } else {
      if (!st.bwElim) st.bwElim = new Set();
      st.bwElim.add(targetId);
      io.to(room).emit('bwState', hsBwState(st, { ev: 'elim', team: their, by: player.name }));
      const win = hsTeamWinner(st);
      if (win) hsEndRoundEarly(room, st);
    }
  });
  // удар по чужой кровати: три удара — и она сломана (у своей кровати удары не считаются)
  socket.on('bwHit', (data) => {
    if (limCtf()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('hideAndSeek:') !== 0 || !player.position) return;
    const room = player.room, st = hsRooms.get(room);
    if (!st || st.phase !== 'round' || !st.beds || st.caughtSent) return;
    const my = hsTeamOf(st, socket.id);
    const team = data && st.teamList.indexOf(data.team) !== -1 ? data.team : null;
    if (!my || !team || team === my) return;
    if (st.bwElim && st.bwElim.has(socket.id)) return;
    const bed = st.beds[team];
    if (!bed || (bed.hp | 0) <= 0) return;
    const last = st.bwLastHit.get(socket.id) || 0;
    if (Date.now() - last < BW_BED_CD) return;
    const base = st.bases && st.bases[team];
    if (!base || !hsNearSpot(player.position, base)) return;
    st.bwLastHit.set(socket.id, Date.now());
    bed.hp = (bed.hp | 0) - 1;
    io.to(room).emit('bwState', hsBwState(st, bed.hp <= 0
      ? { ev: 'bed', team: team, by: player.name }
      : { ev: 'hit', team: team, by: player.name }));
  });

  /* ===== Голосовой чат (идеи #1086/#1831/#5613/#5699/#5705/#5711) =====
     Сервер только разносит WebRTC-сигналы внутри ОДНОЙ игровой комнаты и
     ведёт список говорящих. Сам звук идёт напрямую между браузерами
     (P2P mesh), сервер его не видит и не записывает. Вступить в голос
     может любой в комнате, включая наблюдателя; выйти — в один клик;
     весь чат выключается одной настройкой (bfVoice=0, см. voice.js). */
  const voiceOf = () => {
    const player = gameState.players.get(socket.id);
    if (player && player.room) return { room: player.room, name: player.name };
    const spec = gameState.spectators && gameState.spectators.get(socket.id);
    if (spec && spec.room) return { room: spec.room, name: spec.name };
    return null;
  };
  socket.on('voiceJoin', () => {
    if (limVote()) return;                   // вступление — редкое, лимит общий с голосованием
    const v = voiceOf();
    if (!v) return;
    if (!gameState.voice.has(v.room)) gameState.voice.set(v.room, new Map());
    gameState.voice.get(v.room).set(socket.id, v.name);
    io.to(v.room).emit('voiceList', { ids: Array.from(gameState.voice.get(v.room).keys()) });
    io.to('spec:' + v.room).emit('voiceList', { ids: Array.from(gameState.voice.get(v.room).keys()) });
  });
  socket.on('voiceLeave', () => {
    const v = voiceOf();
    if (!v) return;
    const set = gameState.voice.get(v.room);
    if (set && set.delete(socket.id)) {
      io.to(v.room).emit('voiceList', { ids: Array.from(set.keys()) });
      io.to('spec:' + v.room).emit('voiceList', { ids: Array.from(set.keys()) });
    }
  });
  // «кто уже в голосе этой комнаты» — newcomers строят mesh по этому списку
  socket.on('voiceWho', () => {
    const v = voiceOf();
    if (!v) return socket.emit('voiceList', { ids: [] });
    const set = gameState.voice.get(v.room);
    socket.emit('voiceList', { ids: set ? Array.from(set.keys()) : [] });
  });
  const voiceRelay = (evt, field, maxLen) => (data) => {
    if (limVote()) return;
    const v = voiceOf();
    if (!v || !data) return;
    const to = String(data.to || '');
    if (!to || to === socket.id) return;
    const set = gameState.voice.get(v.room);
    if (!set || !set.has(to)) return;        // только внутри своей комнаты и только говорящим
    const payload = data[field];
    if (typeof payload !== 'string' || payload.length > maxLen) return;
    io.to(to).emit(evt, { from: socket.id, [field]: payload });
  };
  socket.on('voiceOffer', voiceRelay('voiceOffer', 'sdp', 40000));
  socket.on('voiceAnswer', voiceRelay('voiceAnswer', 'sdp', 40000));
  socket.on('voiceIce', voiceRelay('voiceIce', 'cand', 4000));

  /* Cops and Robbers: свободный грабитель касанием освобождает пойманного (см. hsDoInfect —
     пойманный замирает на месте). Проверки как у поимки: идёт охота этого варианта, сам он
     грабитель с начала раунда и на свободе, цель поймана и стоит рядом по серверным координатам. */
  socket.on('hsFree', (data) => {
    if (limFree()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('hideAndSeek:') !== 0) return;
    const room = player.room;
    const st = hsRooms.get(room);
    const medic = !!st && st.variant === 'medic' && st.medicId === socket.id && !st.medicUsed;
    if (!st || st.phase !== 'round' || (st.variant !== 'cops' && !medic) || st.caughtSent || !st.caughtSet) return;
    if (st.seekerIds.has(socket.id) || st.caughtSet.has(socket.id)) return;
    if (!(st.roundMembers || []).some(m => m.id === socket.id)) return;
    const targetId = String((data && data.targetId) || '');
    if (!st.caughtSet.has(targetId)) return;
    const target = gameState.players.get(targetId);
    if (!target || target.room !== room) return;
    const sp = player.position, tp = target.position;
    if (!sp || !tp || Math.abs(sp.x - tp.x) > 80 || Math.abs(sp.y - tp.y) > 120) return;
    st.caughtSet.delete(targetId);
    if (medic) st.medicUsed = true;
    io.to(room).emit('hsFreed', { id: targetId, name: target.name, by: player.name, medic });
  });


  /* Race: старт запоминаем, финиш проверяем на его существование, ту же
     карту и минимальное правдоподобное время — иначе можно было бы слать
     raceFinish без единого движения и получать монеты по кругу. Сумму
     монет (1–5) и очки за скорость решает сервер, а не клиент. */
  const RACE_MIN_MS = 1500;
  /* Одного лишь времени мало: пары «raceStart, через 1.5 сек raceFinish»
     хватало, чтобы качать монеты и очки, ни разу не сдвинувшись с места —
     сервер не смотрел, играл ли отправитель вообще. Теперь между стартом
     и финишем он должен и прислать движение, и реально проехать путь по
     серверному одометру (см. movePlayer). Пороги заведомо ниже любого
     настоящего забега: за 1.5 секунды честный игрок шлёт 30–45 пакетов и
     проходит сотни пикселей. */
  const RACE_MIN_MOVES = 8;
  const RACE_MIN_DIST = 200;
  // очки за забег: чем быстрее финиш, тем больше — 120 сек и дольше не
  // приносят ничего, секунда почти сразу после старта — почти максимум
  // (на карте с долгим временем шкала растянута на него — см. capMs в raceGate)
  const RACE_SCORE_CAP_S = 120;

  /* Статистика гонки для автоматических рангов (см. ranks.js). Храним
     ЛУЧШЕЕ время игрока на каждой карте, а не среднее: ранг должен мерить,
     на что человек способен, а не сколько раз он бросил забег на середине.
     Из этого же поля берётся и охват — сколько разных карт он вообще
     прошёл. Рекорд карты нигде отдельно не лежит: при расчёте ранга он
     находится перебором тех же лучших времён у всех игроков, поэтому
     всегда честный и не требует своего файла. */
  /* Физический предел карты. Клиент считает физику сам, поэтому «я
     финишировал» подделывается всегда — но быстрее, чем по ПРЯМОЙ от
     старта до финиша на предельной скорости движка, карту не пройти
     никак. Эту прямую берём из самой карты; стены она не учитывает,
     поэтому оценка заведомо ниже любого честного забега и ложных
     срабатываний не даёт. Всё, что быстрее, — не забег, и ни монет, ни
     очков, ни строчки в статистике за него нет.
     Карту, которой нет в общем списке (story, черновик), не ограничиваем:
     сверяться не с чем. */
  const RACE_TOP_PX_PER_MS = 2.5;   // 2500 px/с — выше рикошетного потолка движка с запасом
  const RACE_SLACK_PX = 150;        // спавн и финиш — объекты со своими размерами, даём им запас
  const raceGateCache = new Map();
  function raceGate(author, mapName) {
    const k = author + '|' + mapName;
    const hit = raceGateCache.get(k);
    if (hit) return hit;
    let gate = { ms: 0, dist: 0, capMs: RACE_SCORE_CAP_S * 1000 };
    try {
      const rec = require('./maps.js').find(author, mapName);
      const data = rec && rec.mapData && JSON.parse(rec.mapData);
      // лабиринту автор даёт больше времени (timeMin, см. правила гонки в редакторе) —
      // шкала очков растягивается на это время, максимум за забег тот же
      if (data && [1, 3, 5, 10].indexOf(data.timeMin) !== -1) gate.capMs = Math.max(data.timeMin * 60000, gate.capMs || 0);
      const list = (data && (Array.isArray(data) ? data : data.objects)) || [];
      let sp = null, fin = null;
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        if (!o || typeof o.type !== 'string') continue;
        if (!sp && o.type === 'spawn') sp = o;
        if (!fin && o.type === 'finishline') fin = o;
      }
      if (sp && fin) {
        const d = Math.hypot((fin.x || 0) - (sp.x || 0), (fin.y || 0) - (sp.y || 0));
        gate.ms = d / RACE_TOP_PX_PER_MS;
        gate.dist = Math.max(0, d - RACE_SLACK_PX);
      }
    } catch (e) { gate = { ms: 0, dist: 0, capMs: RACE_SCORE_CAP_S * 1000 }; }
    if (raceGateCache.size > 500) raceGateCache.clear();
    raceGateCache.set(k, gate);
    return gate;
  }

  const RACE_BEST_CAP = 300;    // столько карт на аккаунт хватает с запасом
  /* Число начатых забегов нужно ровно для одного: отличить новичка, про
     которого ещё нечего сказать, от игрока, который карту за картой берёт
     и ни одну не доводит до финиша. Первому ранга просто нет, второй —
     Declassified из описания рангов. Без этого счётчика эти два случая
     выглядят одинаково. */
  function raceTryStat(name) {
    try {
      const u = accountsRef.getDb().users[accountsRef.key(name)];
      if (!u) return;
      u.rcTry = (u.rcTry || 0) + 1;
      accountsRef.save();
    } catch (e) { /* статистика рангов не должна ронять забег */ }
  }
  function raceStat(name, mapKey, ms) {
    try {
      const u = accountsRef.getDb().users[accountsRef.key(name)];
      if (!u || !(ms > 0)) return;
      u.rcFin = (u.rcFin || 0) + 1;
      if (!u.rcBest || typeof u.rcBest !== 'object') u.rcBest = {};
      const had = Object.prototype.hasOwnProperty.call(u.rcBest, mapKey);
      if (!had && Object.keys(u.rcBest).length >= RACE_BEST_CAP) return;
      if (!had || ms < u.rcBest[mapKey]) u.rcBest[mapKey] = ms;
      accountsRef.save();
    } catch (e) { /* статистика рангов не должна ронять забег */ }
  }

  socket.on('raceStart', (data) => {
    if (limRace()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('race:') !== 0) return;
    const author = cleanText(data && data.author, 40);
    const mapName = cleanText(data && data.mapName, 40);
    if (!author || !mapName) return;
    const map = require('./maps.js').find(author, mapName);
    if (!map || map.mapType !== 'race') return;
    // снимок одометра на старте — на финише сверяем, сколько набежало
    player.raceStart = { key: author + '|' + mapName, at: Date.now(),
                         odo: player.odo || 0, moves: player.moves || 0 };
    if (account) raceTryStat(account);
  });
  /* Last bro standing: у игрока кончились жизни — выбыл до конца раунда (см. raceCheckDone).
     Верить на слово тут можно: так игрок вредит только себе. */
  // Trials: ловкач дёргает рычаг (по id объекта карты) или ставит шипы на 5 секунд
  const trialsOf = () => {
    const player = gameState.players.get(socket.id);
    if (!player || !isTrialsRoom(player.room)) return null;
    const st = raceRooms.get(player.room);
    if (!st || st.phase !== 'round' || st.trickster !== socket.id) return null;
    return { st, room: player.room };
  };
  socket.on('trialToggle', (data) => {
    const t = trialsOf(); if (!t) return;
    const now = Date.now();
    if (now - (t.st.trickToggleAt || 0) < 1000) return;
    t.st.trickToggleAt = now;
    const id = Math.floor(Number(data && data.id));
    if (!(id > 0)) return;
    io.to(t.room).emit('trialToggle', { id });
  });
  socket.on('trialTrap', (data) => {
    const t = trialsOf(); if (!t) return;
    const now = Date.now();
    if (now - (t.st.trickTrapAt || 0) < 3000) return;
    t.st.trickTrapAt = now;
    const x = Math.round(Number(data && data.x)), y = Math.round(Number(data && data.y));
    if (!isFinite(x) || !isFinite(y) || Math.abs(x) > 99999 || Math.abs(y) > 99999) return;
    io.to(t.room).emit('trialTrap', { x, y, ms: 5000 });
  });
  socket.on('raceOut', () => {
    if (limRace()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('race:') !== 0) return;
    const st = raceRooms.get(player.room);
    if (!st || st.phase !== 'round' || (st.rules.goal !== 'last' && !st.trickster) || st.ending || !st.members.has(socket.id)) return;
    if (st.out.has(socket.id) || st.finished.some(f => f.id === socket.id)) return;
    st.out.add(socket.id);
    io.to(player.room).emit('raceOut', { id: socket.id, name: player.name });
    raceCheckDone(io, player.room, st);
  });
  /* Пропуск карты голосованием (идеи «skip map»): во время раунда общей гонки игрок голосует
     один раз за раунд; больше половины игроков комнаты (одному — сразу) — через 3 секунды
     раунд кончается и выбирается другая карта. */
  socket.on('voteSkip', () => {
    if (limRace()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('race:') !== 0) return;
    const st = raceRooms.get(player.room);
    if (!st || st.phase !== 'round' || st.ending) return;
    if (!st.skip) st.skip = new Set();
    st.skip.add(socket.id);
    const ids = raceIds(player.room);
    st.skip.forEach(id => { if (ids.indexOf(id) === -1) st.skip.delete(id); });
    const need = Math.max(1, Math.floor(ids.length / 2) + 1);
    const passed = st.skip.size >= need;
    io.to(player.room).emit('skipVotes', { n: st.skip.size, need, passed });
    if (passed) {
      st.ending = true;
      clearTimeout(st.timer);
      st.timer = setTimeout(() => raceEndRound(io, player.room, st, 'skip'), 3000);
    }
  });
  socket.on('raceFinish', (data) => {
    if (limRace()) return;
    const player = gameState.players.get(socket.id);
    if (!player || String(player.room).indexOf('race:') !== 0) return;
    const rs = player.raceStart;
    player.raceStart = null;   // разово: тот же старт дважды не засчитать
    if (!rs) return;
    const author = cleanText(data && data.author, 40);
    const mapName = cleanText(data && data.mapName, 40);
    if (rs.key !== author + '|' + mapName) return;
    const map = require('./maps.js').find(author, mapName);
    if (!map || map.mapType !== 'race') return;
    const elapsedMs = Date.now() - rs.at;
    if (elapsedMs < RACE_MIN_MS) return;
    // забег без единого движения — не забег
    if ((player.moves || 0) - rs.moves < RACE_MIN_MOVES) return;
    if ((player.odo || 0) - rs.odo < RACE_MIN_DIST) return;
    /* Два точных предела, которые даёт сама карта: до финиша нельзя
       добраться ни быстрее прямой на предельной скорости движка, ни
       пройдя меньше её длины. Оба заведомо мягче любого честного
       забега (прямая не огибает стены), но отсекают «финиш» скрипта,
       который только что прислал старт. */
    const gate = raceGate(author, mapName);
    if (elapsedMs < gate.ms) return;
    if ((player.odo || 0) - rs.odo < gate.dist) return;
    // общий раунд: место и цель раунда (см. raceOnFinish) — в «побеждает первый» остальным ничего
    if (!raceOnFinish(io, player, rs.key, elapsedMs)) return;

    // табличка «Scores» в углу — снимок комнаты, видна и гостям, копится
    // за все забеги подряд, пока игрок в комнате (см. raceScoreboard)
    const points = Math.max(0, Math.round(RACE_SCORE_CAP_S * (1 - elapsedMs / gate.capMs)));
    player.raceLiveScore = (player.raceLiveScore || 0) + points;
    broadcastRaceScores(io, player.room);

    if (!account) return;
    hsCreditAndNotify(socket, account, 1 + Math.floor(Math.random() * 5), 'raceFinish');
    require('./quests.js').track(account, 'race_finish');
    /* Челленджи (см. dailyChallenge.js): финиш гонки закрывает и «пройди 2
       забега», и «сыграй на 3 разных картах» — карта тут известна точно. */
    {
      const cu = accountsRef.getDb().users[accountsRef.key(account)];
      if (cu) { dailyChallenge.bump(cu, 'raceFinish', 1); dailyChallenge.bump(cu, 'maps', 1, rs.key); accountsRef.save(); }
    }
    if (points > 0) accountsRef.creditScore(account, points);
    raceStat(account, rs.key, elapsedMs);
    // рекорды карты: 10 лучших времён — попал в них, скажем игроку место
    const recPlace = require('./maps.js').addRecord(author, mapName, account, elapsedMs);
    if (recPlace) socket.emit('mapRecord', { place: recPlace, ms: elapsedMs });
    /* Таблица рекордов финишеру (идея GreenMatter): топ-10 карты и его
       личный рекорд — клиент добавит их в панель анализа спидрана.
       Гостям тоже отправляем: у них рекорд по имени гостя не хранится,
       но топ карты увидеть можно. */
    try {
      const M = require('./maps.js'), mm = M.find(author, mapName);
      if (mm && Array.isArray(mm.records)) {
        const top10 = mm.records.map(r => ({ name: r.name, ms: r.ms }));
        const mine = account ? mm.records.find(r => accountsRef.key(r.name) === accountsRef.key(account)) : null;
        socket.emit('raceRecords', { key: rs.key, top: top10,
                                     best: mine ? { ms: mine.ms, at: mine.at || 0 } : null });
      }
    } catch (e) { /* рекорды — украшение: не дали упасть финишу */ }
    // карта дня: первый финиш за сутки — бонус и серия дней подряд
    try {
      const M = require('./maps.js'), dm = M.dailyMap();
      const u = accountsRef.getDb().users[accountsRef.key(account)];
      if (dm && u && dm.author + '|' + dm.mapName === rs.key && u.dailyDone !== M.dayKey()) {
        u.dailyStreak = u.dailyDone === M.dayKey(Date.now() - 864e5) ? (u.dailyStreak || 0) + 1 : 1;
        u.dailyDone = M.dayKey();
        accountsRef.save();
        hsCreditAndNotify(socket, account, 10 + Math.min(20, (u.dailyStreak - 1) * 2), 'dailyMap');
        socket.emit('dailyDone', { streak: u.dailyStreak });
      }
    } catch (e) { /* бонус карты дня не должен ронять финиш */ }
  });

  socket.on('disconnect', () => {
    /* Активное голосование за изгнание: ушёл голосовавший — его голос
       снимаем; ушела сама цель — голосование бессмысленно, снимаем его. */
    kickVotes.forEach((v, r) => {
      v.votes.delete(socket.id);
      if (v.target === socket.id) kickVotes.delete(r);
    });
    /* Наблюдатель отключился: убрать из списка и сказать остальным.
       Проверка раньше игрока — у наблюдателя записи в players нет. */
    const spec = gameState.spectators.get(socket.id);
    if (spec) {
      gameState.spectators.delete(socket.id);
      socket.leave('spec:' + spec.room);
      broadcastSpecList(spec.room);
    }
    /* Голосовой чат: у отключившегося убираем его из говорящих, чтобы
       другие не ждали ответа на offer ушедшему сокету (см. voice.js). */
    gameState.voice.forEach((set, vRoom) => {
      if (set.delete(socket.id)) {
        io.to(vRoom).emit('voiceList', { ids: Array.from(set.keys()) });
        io.to('spec:' + vRoom).emit('voiceList', { ids: Array.from(set.keys()) });
      }
    });
    const player = gameState.players.get(socket.id);
    if (player) {
      const room = player.room;
      gameState.players.delete(socket.id);
      gameState.stats.totalPlayers--;

      // освобождаем слот аккаунта, только если он всё ещё держится этим сокетом
      if (account) {
        const acctKey = accountsRef.key(account);
        if (gameState.activeAccounts.get(acctKey) === socket.id) {
          gameState.activeAccounts.delete(acctKey);
        }
        /* Часы в игре: остаток сессии начисляем при отключении (каждые
           10 минут их уже списывает свип ниже), кап от сбойных часов —
           не больше 12 часов за раз. */
        const playedLeft = Date.now() - (player.playT || Date.now());
        if (playedLeft > 0 && playedLeft < 12 * 60 * 60 * 1000) accountsRef.addPlayed(account, playedLeft);
      }

      const roomPlayers = gameState.rooms.get(room);
      if (roomPlayers) {
        roomPlayers.delete(socket.id);

        if (roomPlayers.size === 0) {
          gameState.rooms.delete(room);
          gameState.stats.totalRooms--;
        }
      }

      roomLeftAt.set(room, Date.now());
      io.to(room).emit('playerLeft', { playerId: socket.id });
      if (room.indexOf('hideAndSeek:') === 0) hsOnLeave(io, room, socket.id);
      if (room.indexOf('race:') === 0) { broadcastRaceScores(io, room); raceOnLeave(io, room); }
      console.log(`${player.name} | Осталось: ${gameState.stats.totalPlayers}`);
    }
  });
});

// раздела нет — показываем понятную страницу, а НЕ редирект
// (редирект ломал кнопку "Назад": браузер возвращался и его снова перекидывало)
app.get('*', (req, res) => {
  if (!path.extname(req.path) || req.path.endsWith('.html')) {
    return res.status(404).send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AIBROFIST</title><style>body{font-family:sans-serif;display:flex;height:100vh;margin:0;
align-items:center;justify-content:center;flex-direction:column;gap:14px;color:#191919;text-align:center;padding:20px}
a,button{border:1px solid #000000;border-radius:0;padding:11px 22px;background:#fff;color:#000;
text-decoration:none;font-size:16px;cursor:pointer}</style></head><body>
<h2>This section isn't ready yet</h2>
<p style="color:#777;margin:0">There's no such page in the game yet.</p>
<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">
<button onclick="history.back()">&larr; Back</button>
<a href="/">Main menu</a></div></body></html>`);
  }
  res.status(404).send('Not found');
});

/* ================== СНАПШОТЫ КОМНАТ ==================
   Комната получает один общий кадр 30 раз в секунду вместо отдельного
   сообщения на каждый пакет каждого игрока. Сообщений стало N вместо
   N², и приходят они ровным темпом — клиенту есть между чем сглаживать.
   30 Гц вместо прежних 20: чем чаще кадры, тем ровнее интерполяция на
   клиенте — чужие игроки движутся так же плавно, как свой (v103).

   В кадр попадают только те, у кого что-то изменилось: стоящие на месте
   не занимают ни байта. Редкие поля (размер, цвет, скин, реплика) едут
   лишь в тот кадр, где они реально поменялись.

   emit помечен volatile: если у кого-то соединение подвисло, старый кадр
   выбрасывается, а не копится в очереди — лучше пропустить один кадр,
   чем потом проигрывать пачку устаревших. */
const SNAP_MS = 33;
const KEY_EVERY = 30;            // раз в секунду — опорный кадр
let snapTick = 0;
/* Часы в игре (см. accounts.js addPlayed): раз в 10 минут списываем всем
   вошедшим в аккаунт время, проведённое в сети с прошлой отметки, — чтобы
   долгая сессия не потерялась, если сервер перезапустится до disconnect. */
setInterval(() => {
  const now = Date.now();
  gameState.players.forEach((p) => {
    if (!p.acct) return;
    const ms = now - (p.playT || now);
    if (ms < 60000) return;      // меньше минуты не считаем
    accountsRef.addPlayed(p.acct, ms);
    p.playT = now;
  });
}, 10 * 60 * 1000).unref();
setInterval(() => {
  /* Обычный кадр несёт только изменившихся и уходит volatile — его
     не жалко потерять. Но если потерялся последний кадр перед тем, как
     игрок остановился, у остальных он так и застынет на старом месте.
     Поэтому раз в секунду уходит опорный кадр: позиции всех в комнате,
     уже обычной (гарантированной) доставкой. Он же лечит и любую другую
     потерю — «зависших» и «пропавших» игроков больше нет.

     Опорный кадр несёт и редкие поля (скин, размер, цвет, реплика):
     раньше скин уезжал одним volatile-кадром, и на телефоне, где вкладка
     на секунду подвисает, этот кадр терялся навсегда — чужие скины
     пропадали до следующей смены образа. Теперь опорный кадр каждый
     раз полный, так что любая потеря долечивается максимум за секунду. */
  const key = (++snapTick % KEY_EVERY) === 0;
  gameState.rooms.forEach((set, room) => {
    if (!set.size) return;
    const frame = [];
    set.forEach(id => {
      const p = gameState.players.get(id);
      if (!p) return;
      if (!p.dirty && !key) return;
      p.dirty = false;
      const pos = p.position || {};
      /* В опорном кадре «что уже отправлено» сбрасывается: все редкие
         поля едут заново, гарантированной доставкой. */
      if (key) p.sent = {};
      const last = p.sent || (p.sent = {});
      const e = { n: p.nid, x: Math.round(pos.x || 0), y: Math.round(pos.y || 0) };
      if (pos.w !== last.w || pos.h !== last.h) { e.w = pos.w; e.h = pos.h; last.w = pos.w; last.h = pos.h; }
      if (pos.color !== last.color) { e.c = pos.color; last.color = pos.color; }
      if (pos.sk !== last.sk) { e.k = pos.sk || ''; last.sk = pos.sk; }
      if (pos.say !== last.say) { e.s = pos.say || ''; last.say = pos.say; }
      if (!!pos.fin !== !!last.fin) { e.f = pos.fin ? 1 : 0; last.fin = !!pos.fin; }
      if (!!pos.hid !== !!last.hid) { e.d = pos.hid ? 1 : 0; last.hid = !!pos.hid; }
      if ((pos.pose || '') !== (last.pose || '')) { e.p = pos.pose || ''; last.pose = pos.pose || ''; }
      frame.push(e);
    });
    if (!frame.length) return;
    if (key) io.to(room).emit('state', frame);            // опорный — доставить обязательно
    else io.to(room).volatile.emit('state', frame);       // обычный — можно и потерять
  });
}, SNAP_MS);

// подчистка «призраков»: если вкладку закрыли жёстко, игрок мог зависнуть в комнате
setInterval(() => {
  const now = Date.now();
  gameState.players.forEach((p, id) => {
    const alive = io.sockets.sockets.get(id);
    if (alive && now - (p.seen || p.joinedAt) < 45000) return;
    gameState.players.delete(id);
    gameState.stats.totalPlayers--;
    const rp = gameState.rooms.get(p.room);
    if (rp) {
      rp.delete(id);
      if (!rp.size) { gameState.rooms.delete(p.room); gameState.stats.totalRooms--; }
    }
    roomLeftAt.set(p.room, Date.now());
    io.to(p.room).emit('playerLeft', { playerId: id });
    if (String(p.room).indexOf('hideAndSeek:') === 0) hsOnLeave(io, p.room, id);
    console.log('убран зависший игрок', p.name);
  });
}, 20000);

/* AFK-кикер (#1161): игрок, который в активном раунде (прятки или гонка)
   не присылал движение AFK_KICK_MS — выбывает по-честному, как если бы
   сдался, и получает баннер «простаивал». Наблюдатели (их нет в
   gameState.players) и лобби не трогаются. Достаточно 4 минут тишины. */
const AFK_KICK_MS = Number(process.env.AFK_KICK_MS) || 240000;
setInterval(() => {
  const now = Date.now();
  gameState.players.forEach((p, id) => {
    if (!p.room || now - (p.seen || p.joinedAt) < AFK_KICK_MS) return;
    const sock = io.sockets.sockets.get(id);
    if (!sock) return;
    if (String(p.room).indexOf('hideAndSeek:') === 0) {
      const st = hsRooms.get(p.room);
      if (!st || st.phase !== 'round' || st.caughtSent || hsNoHunt(st.variant) || (st.caughtSet && st.caughtSet.has(id))) return;
      if (st.variant !== 'tag' && !(st.seekerIds && st.seekerIds.has(id))) {
        if (!st.caughtSet) st.caughtSet = new Set();
        sock.emit('afkKick', { ms: AFK_KICK_MS });
        hsDoInfect(io, p.room, st, id, p, 'afk');
      }
    } else if (String(p.room).indexOf('race:') === 0) {
      const rst = raceRooms.get(p.room);
      if (!rst || rst.phase !== 'round' || rst.out.has(id) || rst.finished.some(f => f.id === id)) return;
      rst.out.add(id);
      io.to(p.room).emit('raceOut', { id, name: p.name });
      sock.emit('afkKick', { ms: AFK_KICK_MS });
    }
  });
}, 30000);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`
  ╔════════════════════════════════════════════════════════════╗
  ║   AIBROFIST MULTIPLAYER SERVER                        ║
  ║   Запущен на http://localhost:${PORT}                   ║
  ║   До 2000+ игроков одновременно                         ║
  ║   Map Editor + Hide and Seek + Race                     ║
  ║   Оптимизирован для экстремальных нагрузок              ║
  ╚════════════════════════════════════════════════════════════╝
  `);
});

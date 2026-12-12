/* AIBROFIST — единая шапка для всех страниц.
   Раньше шапок было две: собственная на моих страницах и вендорная на
   остальных. Они выглядели по-разному, а на части страниц ещё и
   дорисовывались скриптами — оттого меню то появлялось, то исчезало.
   Теперь шапка одна и строится здесь, а вендорная прячется.

   Шапка — верхняя полоса, как на оригинальном brofist.io: слева логотип,
   правее простые текстовые пункты Editor / Browser / Avatar / Shop, в
   правом углу — монеты, аватар и кнопка «Menu» с выпадающей панелью всех
   разделов, за ней оранжевая кнопка «i» (новости, поддержка, документы).
   Больше ничего на глазах нет: первый экран каждой страницы чистый. */
(function () {
  'use strict';

  /* Главная — рядом с текущей страницей, а не корень сайта: тестовый сайт на GitHub Pages лежит в подпапке
     (qwied.github.io/testaibrofist/), и «/» уводил на чужой корень — «страница не доступна». Файлом (file://)
     — сам index.html. Ссылки «на главную» с href="/" на странице переписываем так же. */
  function homeUrl() { return location.protocol === 'file:' ? 'index.html' : './'; }
  window.BFHome = homeUrl;
  function fixHomeLinks() {
    Array.prototype.forEach.call(document.querySelectorAll('a[href="/"]'), function (a) { a.setAttribute('href', homeUrl()); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fixHomeLinks); else fixHomeLinks();

  var NAV = [
    { key: 'leaderboard', href: 'leaderboard', txt: 'Leaderboard' },
    { key: 'training',    href: 'training',    txt: 'Training' },
    { key: 'mapEditor',   href: 'editor',      txt: 'Map Editor' },
    { key: 'mapsBrowser', href: 'mapsBrowser', txt: 'Maps Browser' },
    { key: 'servers',     href: 'servers',     txt: 'Servers' },
    { key: 'quests',      href: 'quests',      txt: 'Quests' },
    { key: 'daily',       href: 'daily',       txt: 'Daily Reward' },
    { key: 'navPromocodes', href: 'promocodes', txt: 'Promocodes' },
    { key: 'arcade',      href: 'arcade',      txt: 'Arcade' },
    { key: 'story',       href: 'story',       txt: 'Story Mode' },
    { key: 'clans',       href: 'clans',       txt: 'Clans' },
    { key: 'supporters',  href: 'supporters',  txt: 'Supporters' },
    /* Команда сайта (фото IMG_3163: Moderators и Map Crew) — отдельный пункт меню */
    { key: 'team',        href: 'team',        txt: 'Team' },
    { key: 'logs',        href: 'logs',        txt: 'Logs' },
    { key: 'messages',    href: 'messages',    txt: 'Messages' },
    { key: 'avatar',      href: 'avatar',      txt: 'Avatar' },
    /* Настройки раньше открывались только через клик по аватару внизу —
       незаметно и не на своём месте среди остальных разделов. Теперь это
       обычный пункт бокового меню; сама модалка (account.js) не менялась,
       просто у неё появился второй, более заметный, вход — открытие
       модалки помечено action, а не href, поэтому navItem() не пытается
       на неё "перейти" и подсвечивать активной её тоже незачем. */
    { key: 'settings',    action: 'settings',  txt: 'Settings' }
  ];

  var SOCIAL = [
    { txt: 'Discord',  href: 'https://discord.gg/mTnybcXZsM' }
  ];

  /* Бренд-марка = оригинальный кулак с сайта brofist.io (img/avatars/0.png):
   чёрная фигура на прозрачном фоне, в шапке стоит впритык к левому краю,
   ровно как brand-icon в оригинале. */
  var MARK = '<img class="bfBrandMark" src="img/brand-fist.png" alt="">';
  var me = null;

  // пустая фигура — пока не подгрузился настоящий скин
  function defaultFace() {
    if (!window.BFSkin) return 'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>');
    var svgFace = window.BFSkin.svg({ head: 'h_none', body: 'b_none' },
                         {}, { height: 300 });
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgFace);
  }

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }

  function navItem(l, here) {
    var a = el('a', 'bfNavItem');
    if (l.key) a.dataset.key = l.key;   // чтобы прятать/показывать пункт по ключу (см. applyHideChat)
    if (l.action) {
      // не страница, а действие (пока только Settings — открывает ту же модалку, что и раньше)
      a.href = '#';
      a.addEventListener('click', function (e) {
        e.preventDefault();
        if (l.action === 'settings' && window.bfOpenSettings) window.bfOpenSettings();
      });
    } else {
      a.href = l.href;
      if (l.href.toLowerCase() === here) a.classList.add('on');
    }
    if (l.ext) { a.target = '_blank'; a.rel = 'noopener'; }
    var label = document.createElement('span');
    label.textContent = l.txt;
    if (l.key) label.setAttribute('data-i18n', l.key);
    /* Пункты меню — чистый текст, как в оригинале: белый список кнопок
       с подписью по центру, без иконок. Иконки были шумом, который
       пользователь просил убрать («слишком много всего лезет в глаза»). */
    a.appendChild(label);
    /* Пустой значок держим в разметке с самого начала: он появляется и
       исчезает через класс, поэтому счётчик не дёргает раскладку пункта,
       когда приходит ответ сервера. */
    if (l.key === 'messages' || l.key === 'mapsBrowser' || l.key === 'clans') {
      var dot = el('span', 'bfNavDot');
      dot.id = 'bfDot_' + l.key;
      a.appendChild(dot);
    }
    return a;
  }

  /* ---------- значки непрочитанного ----------
     Один запрос на все значки (см. notifications.js), раз в 30 секунд и
     ещё раз при возврате на вкладку. На страницах самих разделов значок
     не показываем: игрок уже смотрит туда, где лежит новое. */
  var notifyTimer = null;
  // «Скрыть чат» из Settings (см. applyHideChat) — Messages для этого игрока не считаем вовсе
  var hideChat = false;

  function paintDot(key, n, title) {
    var d = document.getElementById('bfDot_' + key);
    if (!d) return;
    var here = (location.pathname.split('/').pop() || '').toLowerCase();
    var mine = (key === 'messages' && here === 'messages')
            || (key === 'mapsBrowser' && here === 'mapsbrowser')
            || (key === 'clans' && here === 'clans');
    if (key === 'messages' && hideChat) n = 0;
    if (!n || mine) { d.className = 'bfNavDot'; d.textContent = ''; d.removeAttribute('title'); return; }
    d.className = 'bfNavDot on';
    d.textContent = n > 99 ? '99+' : String(n);
    if (title) d.setAttribute('title', title);
  }

  function loadNotifications() {
    fetch('/notifications', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || d.guest) { paintDot('messages', 0); paintDot('mapsBrowser', 0); paintDot('clans', 0); return; }
        var m = d.messages || {}, mp = d.maps || {}, cl = d.clans || {};
        paintDot('messages', m.total || 0,
                 (m.from || []).length ? T('newFrom', 'New from') + ' ' + m.from.join(', ') : '');
        paintDot('mapsBrowser', mp.count || 0,
                 (mp.authors || []).length ? T('newMapsFrom', 'New maps from') + ' ' + mp.authors.join(', ') : '');
        paintDot('clans', cl.requests || 0, T('clDotTip', 'Join requests waiting for you'));
        /* Заявка в друзья — всплывашка (фото IMG_3212): белая карточка,
           красное «Now», чёрный текст. Показываем только НОВЫЕ заявки:
           счётчик сравнивается с прошлым опросом, старые не беспокоят. */
        var fr = d.friendReq || { count: 0, from: [] };
        if (fr.count > frSeen) {
          var fresh = (fr.from || []).slice(0, 3);
          if (fresh.length) frToast(fresh);
          else frToast(null, fr.count);
        }
        frSeen = fr.count;
        window.dispatchEvent(new CustomEvent('bf-notify', { detail: d }));
      })
      .catch(function () {});
  }

  /* ---------- тост «заявка в друзья» ---------- */
  var frSeen = 0, frBox = null, frHide = null;
  function frToast(names, total) {
    if (!frBox) {
      frBox = document.createElement('div');
      frBox.id = 'frToast';
      document.body.appendChild(frBox);
    }
    var body = names
      ? names.map(function (n) { return '<b>' + String(n).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }) + '</b>'; }).join(', ')
      : String(total);
    frBox.innerHTML = '<i>' + T('frToastNow', 'Now') + '</i><span>'
      + (names && names.length === 1
          ? T('frToastBody', '{n} sent you a friend request.').replace('{n}', body)
          : names && names.length > 1
            ? T('frToastMany', '{n} sent you friend requests.').replace('{n}', body)
            : T('frToastCount', '{n} players sent you friend requests.').replace('{n}', body))
      + '</span>';
    frBox.className = 'on';
    clearTimeout(frHide);
    frHide = setTimeout(function () { frBox.className = ''; }, 9000);
    frBox.onclick = function () { location.href = 'messages'; };
  }

  function startNotifications() {
    loadNotifications();
    clearInterval(notifyTimer);
    notifyTimer = setInterval(loadNotifications, 30000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) loadNotifications();
    });
  }

  function build() {
    // прячем вендорную шапку, чтобы не было двух панелей сразу
    var old = document.querySelector('.header');
    if (old) old.style.display = 'none';

    var here = (location.pathname.split('/').pop() || '').toLowerCase();

    var head = el('div', 'bfHead');
    head.id = 'bfHead';

    // бренд: оригинальный кулак впритык к левому краю, как brand-icon оригинала
    var brand = el('a', 'bfBrand', MARK);
    brand.href = homeUrl();
    head.appendChild(brand);
    var brandName = el('a', 'bfBrandName');
    brandName.href = homeUrl();
    brandName.setAttribute('data-i18n', 'brand');
    brandName.textContent = 'AIBROFIST';
    head.appendChild(brandName);

    /* ---------- текстовые пункты в самой шапке: Editor / Browser /
       Avatar / Shop — как на оригинале. Это НЕ .bfNavItem (те живут
       в выпадающем Menu), чтобы счётчики и скрытие Messages работали
       только со своим списком. ---------- */
    var nav = el('nav', 'bfNav');
    var TOPNAV = [
      { href: 'editor',      key: 'editor' },
      { href: 'mapsBrowser', key: 'browser' },
      { href: 'avatar',      key: 'avatar' },
      { href: 'avatar',      key: 'shop', noHere: true }
    ];
    TOPNAV.forEach(function (l) {
      var a = el('a', 'bfTopItem');
      a.href = l.href;
      if (!l.noHere && l.href.toLowerCase() === here) a.classList.add('on');
      var label = document.createElement('span');
      label.setAttribute('data-i18n', l.key);
      label.textContent = T(l.key, { editor: 'Editor', browser: 'Browser', avatar: 'Avatar', shop: 'Shop' }[l.key]);
      a.appendChild(label);
      nav.appendChild(a);
    });
    head.appendChild(nav);

    var right = el('div', 'bfRight');

    // монеты — тихий чип у профиля, цифру проставит loadMe()
    var coinChip = el('span', 'bfCoin');
    coinChip.id = 'bfHeadCoins';
    coinChip.style.display = 'none';
    coinChip.innerHTML = (window.BFCoin ? BFCoin.svg(16) : '') + ' <span>0</span>';
    right.appendChild(coinChip);

    // строка профиля: круглый аватар («Log in» у гостя), клик — меню профиля
    var ava = el('button', 'bfProfileRow');
    ava.id = 'bfHeadAvatar';
    ava.type = 'button';
    // .bfAvatar остаётся отдельным вложенным кружком — этот класс уже
    // означает «маленький круглый аватар» по всему сайту (mobile.css)
    var avaBox = el('span', 'bfAvatar');
    var avaImg = document.createElement('img');
    avaImg.className = 'bfAva';
    avaImg.alt = '';
    avaImg.src = defaultFace();
    avaBox.appendChild(avaImg);
    ava.appendChild(avaBox);
    var nameSpan = document.createElement('span');
    nameSpan.className = 'bfProfileName';
    nameSpan.id = 'bfProfileName';
    nameSpan.textContent = T('signin', 'Log in');
    ava.appendChild(nameSpan);
    right.appendChild(ava);

    // кнопка «Menu» — открывает модальное окно со всеми разделами сайта,
    // ровно как в оригинале: тёмный фон, белая карточка с крестиком
    var menuBtn = el('button', 'bfMenuBtn');
    menuBtn.id = 'bfMenuBtn';
    menuBtn.type = 'button';
    menuBtn.setAttribute('data-i18n', 'menu');
    menuBtn.textContent = T('menu', 'Menu');
    right.appendChild(menuBtn);

    head.appendChild(right);
    document.body.insertBefore(head, document.body.firstChild);
    document.body.classList.add('bfHasSidebar');

    /* ---------- модальное окно «Menu»: как в оригинале. Тёмный полупрозрачный
       фон на весь экран, по центру белая карточка с рамкой 3px #c5c5c5,
       красный крестик в углу и столбик простых кнопок с текстом. Сюда
       собраны ВСЕ разделы — в том числе те, что раньше висели в оранжевой
       кнопке «i» (новости, supporters, документы). На страницах самого сайта
       ничего лишнего на глазах нет. ---------- */
    var menuOverlay = el('div', 'bfMenuOverlay');
    menuOverlay.id = 'bfMenuOverlay';
    document.body.appendChild(menuOverlay);

    var menuDrop = el('div', 'bfDrop bfMenuDrop');
    menuDrop.id = 'bfMenuDrop';

    var menuCross = el('button', 'bfMenuCross');
    menuCross.type = 'button';
    menuCross.setAttribute('aria-label', 'Close');
    menuCross.textContent = 'X';
    menuDrop.appendChild(menuCross);

    var menuNav = el('div', 'bfMenuNav');
    NAV.forEach(function (l) { menuNav.appendChild(navItem(l, here)); });
    menuDrop.appendChild(menuNav);

    var social = el('div', 'bfSocial');
    SOCIAL.forEach(function (l) {
      social.appendChild(navItem({ href: l.href, txt: l.txt, ext: true }, here));
    });
    menuDrop.appendChild(social);

    /* Документы и новости — как в оригинальном меню: Supporters, Privacy,
       Terms, Logs идут теми же кнопками в конце списка. Отдельной
       оранжевой кнопки «i» в шапке больше нет. */
    var docs = el('div', 'bfDocs');
    [
      { href: 'terms',      key: 'terms',      fb: 'Terms & Conditions' },
      { href: 'privacy',    key: 'privacy',    fb: 'Privacy policy' }
    ].forEach(function (l) {
      var a = el('a', 'bfNavItem bfDocsItem');
      a.href = l.href;
      a.setAttribute('data-i18n', l.key);
      a.textContent = T(l.key, l.fb);
      docs.appendChild(a);
    });
    menuDrop.appendChild(docs);

    /* Переключатель EN/RU. Цветные флаги не нужны: два одинаковых чипа
       с надписями, активный обведён чёрной рамкой. Сервер не нужен:
       выбор живёт в localStorage (см. i18n.js), а в аккаунте он всё
       равно сохранится через /i18n/set, когда сервер есть. */
    var langRow = el('div', 'bfLangRow');
    langRow.innerHTML =
        '<button class="bfFlag" data-lang="en" type="button" title="English" aria-label="English">'
      + '<span>EN</span></button>'
      + '<button class="bfFlag" data-lang="ru" type="button" title="Русский" aria-label="Русский">'
      + '<span>RU</span></button>';
    menuDrop.appendChild(langRow);

    function paintLangFlags() {
      if (!window.I18N) return;
      var cur = I18N.current;
      var btns = langRow.querySelectorAll('.bfFlag');
      for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('on', btns[i].getAttribute('data-lang') === cur);
      }
    }
    Array.prototype.forEach.call(langRow.querySelectorAll('.bfFlag'), function (b) {
      b.addEventListener('click', function () {
        if (window.I18N) I18N.set(b.getAttribute('data-lang'));
      });
    });
    window.addEventListener('bf-lang', paintLangFlags);
    paintLangFlags();

    document.body.appendChild(menuDrop);

    function menuOpen(open) {
      menuDrop.classList.toggle('open', open);
      menuOverlay.classList.toggle('open', open);
    }

    /* ---------- меню профиля ---------- */
    var prof = el('div', 'bfDrop bfProf');
    prof.id = 'bfProf';
    document.body.appendChild(prof);

    ava.onclick = function (e) {
      e.stopPropagation();
      closeAll(prof);
      fillProfile(prof);
      prof.classList.toggle('open');
    };
    menuBtn.onclick = function (e) {
      e.stopPropagation();
      var open = menuDrop.classList.contains('open');
      closeAll(null);
      menuOpen(!open);
    };
    menuCross.onclick = function () { menuOpen(false); };
    menuOverlay.onclick = function () { menuOpen(false); };
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') menuOpen(false);
    });

    document.addEventListener('click', function () { closeAll(null); });
    menuDrop.addEventListener('click', function (e) { e.stopPropagation(); });
    prof.addEventListener('click', function (e) { e.stopPropagation(); });

    return head;
  }

  function closeAll(except) {
    var open = document.querySelectorAll('.bfDrop.open');
    for (var i = 0; i < open.length; i++) {
      if (open[i] !== except) open[i].classList.remove('open');
    }
    var ov = document.getElementById('bfMenuOverlay');
    if (ov) ov.classList.remove('open');
    var md = document.getElementById('bfMenuDrop');
    if (md && md !== except) md.classList.remove('open');
  }

  function T(k, f) {
    return (window.I18N && I18N.t(k) !== k) ? I18N.t(k) : f;
  }

  function fillProfile(box) {
    box.innerHTML = '';
    if (!me || me.guest) {
      var inBtn = el('div', 'bfDropItem', T('signin', 'Войти'));
      inBtn.onclick = function () {
        closeAll(null);
        if (window.bfOpenAuth) window.bfOpenAuth();
        else if (window.BFAuth && BFAuth.open) BFAuth.open();
        else location.href = homeUrl();
      };
      box.appendChild(inBtn);
      return;
    }
    // el() кладёт третий аргумент в innerHTML — для чужого текста (имени
    // аккаунта) это неверно, ставим textContent явно
    var name = el('div', 'bfDropName');
    name.textContent = me.name;
    box.appendChild(name);

    var p = el('div', 'bfDropItem', T('viewProfile', 'Мой профиль'));
    p.onclick = function () { location.href = 'users?name=' + encodeURIComponent(me.name); };
    box.appendChild(p);

    // «Настройки» отсюда убраны — теперь свой пункт в боковом меню (см. NAV)

    var out = el('div', 'bfDropItem bfDropOut', T('logout', 'Выйти'));
    out.onclick = function () {
      fetch('/logOut', { method: 'POST', credentials: 'same-origin' })
        .then(function () { location.reload(); })
        .catch(function () { location.reload(); });
    };
    box.appendChild(out);
  }

  function loadMe() {
    fetch('/whoAmI', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        me = d || { guest: true };
        window.BF_ME = me;
        var nameEl = document.getElementById('bfProfileName');
        if (nameEl) nameEl.textContent = me.guest ? T('signin', 'Log in') : me.name;
        if (!me.guest) {
          var c = document.getElementById('bfHeadCoins');
          if (c) {
            c.style.display = 'flex';
            c.querySelector('span').textContent = me.coins;
          }
        }
        window.dispatchEvent(new CustomEvent('bf-shell-ready', { detail: me }));
      })
      .catch(function () { me = { guest: true }; });
  }

  /* Скрыть у себя Messages целиком (пункт меню + значок непрочитанного) —
     см. Settings в account.js и /getMySettings в accounts.js. Пункт не
     удаляется из разметки, просто прячется — обратимо в любой момент. */
  function applyHideChat() {
    fetch('/getMySettings', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        hideChat = !!(d && d.data && d.data.hideChat);
        window.BF_HIDE_CHAT = hideChat;
        var item = document.querySelector('.bfNavItem[data-key="messages"]');
        // .bfNavItem сам держит display:flex !important — обычный inline
        // style.display им перебивается молча, нужен отдельный класс с тем же !important
        if (item) item.classList.toggle('bfHidden', hideChat);
        if (hideChat) paintDot('messages', 0);
      })
      .catch(function () {});
  }

  /* ---------- новая версия сайта ----------
     После выкладки уже открытая вкладка или установленное приложение продолжают
     жить на старых скриптах. Наша версия — число после ?v= у этого скрипта, актуальную
     отдаёт сервер (/assetVersion). Если она больше — предлагаем обновиться кнопкой.
     Сами страницу не перезагружаем: человек мог что-то набирать. В игре меню нет, значит
     нет и этого уведомления — раунд не прерываем. */
  var ownVer = (function () {
    var s = document.currentScript || document.querySelector('script[src*="shell.js"]');
    var m = s && /[?&]v=(\d+)/.exec(s.getAttribute('src') || '');
    return m ? parseInt(m[1], 10) : 0;
  })();
  var verShown = false, verLast = 0;

  function showNewVersion() {
    if (verShown) return;
    verShown = true;
    var bar = el('div');
    bar.id = 'bfNewVer';
    bar.setAttribute('role', 'status');
    var txt = el('span');
    txt.setAttribute('data-i18n', 'verNew');
    txt.textContent = T('verNew', 'A new version of the site is available.');
    var go = el('button');
    go.type = 'button';
    go.setAttribute('data-i18n', 'verReload');
    go.textContent = T('verReload', 'Reload');
    go.addEventListener('click', function () { location.reload(); });
    var x = el('button');
    x.type = 'button';
    x.className = 'bfNewVerX';
    x.setAttribute('data-i18n-title', 'verLater');
    x.title = T('verLater', 'Not now');
    x.textContent = '\u00d7';
    x.addEventListener('click', function () { if (bar.parentNode) bar.parentNode.removeChild(bar); });
    bar.appendChild(txt); bar.appendChild(go); bar.appendChild(x);
    document.body.appendChild(bar);
    if (window.I18N) I18N.apply(bar);
  }

  function checkNewVersion() {
    if (!ownVer || verShown) return;
    verLast = Date.now();
    fetch('/assetVersion', { cache: 'no-store', credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        // только если на сервере версия НОВЕЕ: пока выкладка катится, старый контейнер отдаёт прежнюю
        if (d && parseInt(d.v, 10) > ownVer) showNewVersion();
      })
      .catch(function () {});
  }

  function startVersionWatch() {
    if (!ownVer) return;
    setTimeout(checkNewVersion, 4000);
    setInterval(checkNewVersion, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && Date.now() - verLast > 60 * 1000) checkNewVersion();
    });
  }

  function boot() {
    if (document.getElementById('bfHead')) return;
    build();
    loadMe();
    applyHideChat();
    startNotifications();
    startVersionWatch();
    if (window.I18N) I18N.apply(document.body);

    // при смене языка перевод должен лечь на всю страницу целиком,
    // включая то, что дорисовали чужие скрипты
    window.addEventListener('bf-lang', function () {
      if (window.I18N) I18N.apply(document.body);
      var p = document.getElementById('bfProf');
      if (p && p.classList.contains('open')) fillProfile(p);
    });
    // вендорный код может дорисовать свою шапку позже — прячем и её
    try {
      new MutationObserver(function () {
        var v = document.querySelector('.header');
        if (v && v.style.display !== 'none') v.style.display = 'none';
      }).observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
  }

  window.BFShell = {
    refreshCoins: function (n) {
      var c = document.getElementById('bfHeadCoins');
      if (c) { c.style.display = 'flex'; c.querySelector('span').textContent = n; }
    },
    // страницы дёргают это, когда сами разобрались с новым: Messages —
    // открыв переписку, Maps Browser — отметив карты просмотренными
    refreshNotifications: loadNotifications
  };

  /* Тихие звуки нажатий и т.п. нужны на любой странице, а не только в
     игре — sound.js сам решает, играть звук или нет (настройка в
     localStorage), здесь только подгружаем его, если ещё не подключён
     явно (как на game.html/editor.html). */
  if (!document.querySelector('script[src*="sound.js"]')) {
    var snd = document.createElement('script');
    snd.src = 'sound.js?v=132';
    document.head.appendChild(snd);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

/* ======= ОБРАТНЫЙ ОТСЧЁТ ДО ОБНОВЛЕНИЯ =======
   Ставит его владелец из своей панели, а видят все: игроку полезно знать,
   что сайт скоро уйдёт на обновление. Пока таймер не поставлен, в углу
   ничего нет. */
(function () {
  'use strict';
  var box = null, left = 0, timer = 0;

  function chip() {
    if (box) return box;
    box = document.createElement('div');
    box.id = 'bfUpd';
    document.body.appendChild(box);
    return box;
  }

  /* Отсчёт идёт по секундам, поэтому и показываем секунды: без них
     последняя минута выглядела бы застывшей. */
  function human(ms) {
    var t = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(t / 3600);
    var m = Math.floor((t % 3600) / 60);
    var sec = t % 60;
    var two = function (n) { return n < 10 ? '0' + n : String(n); };
    if (h) return h + 'h ' + two(m) + 'm ' + two(sec) + 's';
    if (m) return m + 'm ' + two(sec) + 's';
    return sec + 's';
  }

  function paint() {
    // время вышло — плашка убирается сама, отдельной команды не нужно
    if (left <= 0) {
      if (box) { box.remove(); box = null; }
      return;
    }
    chip().textContent = 'Update in: ' + human(left);
  }

  function refresh() {
    fetch('/update/get', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) { left = d.left || 0; paint(); })
      .catch(function () {});
  }

  function start() {
    refresh();
    setInterval(refresh, 60000);            // сверяемся с сервером раз в минуту
    clearInterval(timer);
    timer = setInterval(function () {       // между сверками тикаем сами
      if (left > 0) { left -= 1000; paint(); }
    }, 1000);
  }

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', start);
  else start();

  window.BFUpdate = { refresh: refresh };
})();

/* ---------- Новогодняя тема (идея игроков) ----------
   С 15 декабря по 10 января по сайту падает снег. Кнопка-снежинка в углу выключает его
   (запоминается в браузере). ?snow=1 в адресе включает снег в любой день — для проверки. */
(function () {
  'use strict';
  var d = new Date(), m = d.getMonth() + 1, day = d.getDate();
  var season = (m === 12 && day >= 15) || (m === 1 && day <= 10) || /[?&]snow=1\b/.test(location.search);
  if (!season) return;
  var off = false;
  try { off = localStorage.getItem('bfNoSnow') === '1'; } catch (e) {}
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) off = true;
  function start() {
    var cv = document.createElement('canvas'); cv.id = 'bfSnow';
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9998';
    var btn = document.createElement('button'); btn.id = 'bfSnowBtn'; btn.type = 'button';
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9 4.9 19.1M12 5l-2.5-2.5M12 5l2.5-2.5M12 19l-2.5 2.5M12 19l2.5 2.5M5 12l-2.5-2.5M5 12l-2.5 2.5M19 12l2.5-2.5M19 12l2.5 2.5"/></svg>';
    btn.title = (window.I18N && I18N.t('snowToggle') !== 'snowToggle') ? I18N.t('snowToggle') : 'Snow on/off';
    btn.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9999;width:34px;height:34px;border-radius:50%;border:1px solid rgba(0,0,0,.12);'
      + 'background:rgba(255,255,255,.85);font-size:17px;cursor:pointer;line-height:1';
    document.body.appendChild(cv); document.body.appendChild(btn);
    var ctx = cv.getContext('2d'), flakes = [], W = 0, H = 0, raf = 0;
    function size() { W = cv.width = innerWidth; H = cv.height = innerHeight; }
    size(); addEventListener('resize', size);
    for (var i = 0; i < 70; i++) flakes.push({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 2.6, s: 0.4 + Math.random() * 1.1, w: Math.random() * 6.28 });
    function tick() {
      ctx.clearRect(0, 0, W, H); ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.shadowColor = 'rgba(120,150,190,.6)'; ctx.shadowBlur = 3;
      flakes.forEach(function (f) {
        f.y += f.s; f.w += 0.02; f.x += Math.sin(f.w) * 0.4;
        if (f.y > H + 5) { f.y = -5; f.x = Math.random() * W; }
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
      });
      raf = requestAnimationFrame(tick);
    }
    function set(on) {
      off = !on; cv.style.display = on ? '' : 'none'; btn.style.opacity = on ? '1' : '.55';
      cancelAnimationFrame(raf); if (on) tick(); else ctx.clearRect(0, 0, W, H);
      try { localStorage.setItem('bfNoSnow', on ? '0' : '1'); } catch (e) {}
    }
    btn.onclick = function () { set(off); };
    set(!off);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

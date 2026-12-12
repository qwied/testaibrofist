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

  function svg(paths, extra) {
    return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" '
      + 'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"' + (extra || '') + '>'
      + paths + '</svg>';
  }

  // иконки у каждого пункта (см. NAV ниже) — тонкие 18px, в одном стиле
  // с уже жившей здесь Discord-иконкой; подпись остаётся рядом, так что
  // иконка ускоряет поиск раздела взглядом, а не заменяет текст.
  function icon(paths) { return svg(paths); }
  var ICONS = {
    trophy:  icon('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/>'),
    editor:  icon('<path d="M3 21l4-1 12-12-3-3L4 17Z"/><path d="M14 6l3 3M3 21h8"/>'),
    compass: icon('<circle cx="12" cy="12" r="9"/><path d="m15 9-2 6-4 2 2-6Z"/>'),
    target:  icon('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>'),
    gift:    icon('<path d="M4 10h16v11H4Z"/><path d="M12 10v11M4 10l2-3h12l2 3M12 7c-2 0-4-1-4-3 2 0 4 1 4 3Zm0 0c2 0 4-1 4-3-2 0-4 1-4 3Z"/>'),
    gamepad: icon('<path d="M6 9h4M8 7v4"/><circle cx="15.5" cy="8.5" r=".9"/><circle cx="17.5" cy="10.5" r=".9"/><path d="M17 5H7a5 5 0 0 0-5 5.5C2 13.5 4 15 6 15c1.5 0 2.5-1 3-2h6c.5 1 1.5 2 3 2 2 0 4-1.5 4-4.5A5 5 0 0 0 17 5Z"/>'),
    book:    icon('<path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2Z"/><path d="M4 17a2 2 0 0 1 2-2h13"/>'),
    shield:  icon('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6Z"/><path d="m9 12 2 2 4-4"/>'),
    list:    icon('<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>'),
    chat:    icon('<path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5Z"/><path d="M9 12h.01M13 12h.01"/>'),
    user:    icon('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5"/>'),
    flag:    icon('<path d="M5 21V4"/><path d="M5 4h11l-2.5 3.5L16 11H5"/>'),
    gear:    icon('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>'),
    server:  icon('<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>'),
    chart:   icon('<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>'),
    // сердце — пункт Supporters (фото-идея IMG_3195: раздел Supporters в меню сайта)
    heart:   icon('<path d="M12 21s-7.5-4.6-9.3-9A5.4 5.4 0 0 1 12 6.3 5.4 5.4 0 0 1 21.3 12c-1.8 4.4-9.3 9-9.3 9z"/>'),
    // команда (фото IMG_3163): два человека — Moderators и Map Crew
    crew:    icon('<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 20c1-3 3-4.5 5.5-4.5S13.5 17 14.5 20"/><circle cx="16.5" cy="9.5" r="2.6"/><path d="M15.5 15.6c2.6.2 4.3 1.6 5 4.4"/>'),
    // билет промокода (страница Promocodes с фото): прямоугольник с насечками
    tag:     icon('<path d="M4 8h16v8H4Z"/><path d="M8 8v8M16 8v8"/><path d="M10.5 12h.01M13.5 12h.01"/>'),
    // официальный знак Discord (заливка, не обводка) — узнаваемый «блоб»
    // с лапками и глазами, а не абстрактная фигура, как раньше
    // мелкая деталировка (глаза/лапки) смазывается при 18px — иконке нужно
    // чуть больше места, чем простым линиям остальных иконок
    discord: '<svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor">'
      + '<path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z"/></svg>',
    chevron: svg('<path d="m9 6 6 6-6 6"/>', ' width="14" height="14"')
  };

  var NAV = [
    { key: 'leaderboard', href: 'leaderboard', txt: 'Leaderboard', icon: ICONS.trophy },
    { key: 'training',    href: 'training',    txt: 'Training',    icon: ICONS.flag },
    { key: 'mapEditor',   href: 'editor',      txt: 'Map Editor',   icon: ICONS.editor },
    { key: 'mapsBrowser', href: 'mapsBrowser', txt: 'Maps Browser', icon: ICONS.compass },
    { key: 'servers',     href: 'servers',     txt: 'Servers',      icon: ICONS.server },
    { key: 'quests',      href: 'quests',      txt: 'Quests',       icon: ICONS.target },
    { key: 'daily',       href: 'daily',       txt: 'Daily Reward', icon: ICONS.gift },
    { key: 'navPromocodes', href: 'promocodes', txt: 'Promocodes', icon: ICONS.tag },
    { key: 'arcade',      href: 'arcade',      txt: 'Arcade',       icon: ICONS.gamepad },
    { key: 'story',       href: 'story',       txt: 'Story Mode',   icon: ICONS.book },
    { key: 'clans',       href: 'clans',       txt: 'Clans',        icon: ICONS.shield },
    { key: 'supporters',  href: 'supporters',  txt: 'Supporters',   icon: ICONS.heart },
    /* Команда сайта (фото IMG_3163: Moderators и Map Crew) — отдельный пункт меню */
    { key: 'team',        href: 'team',        txt: 'Team',         icon: ICONS.crew },
    { key: 'logs',        href: 'logs',        txt: 'Logs',         icon: ICONS.list },
    { key: 'messages',    href: 'messages',    txt: 'Messages',     icon: ICONS.chat },
    { key: 'avatar',      href: 'avatar',      txt: 'Avatar',       icon: ICONS.user },
    /* Настройки раньше открывались только через клик по аватару внизу —
       незаметно и не на своём месте среди остальных разделов. Теперь это
       обычный пункт бокового меню; сама модалка (account.js) не менялась,
       просто у неё появился второй, более заметный, вход — открытие
       модалки помечено action, а не href, поэтому navItem() не пытается
       на неё "перейти" и подсвечивать активной её тоже незачем. */
    { key: 'settings',    action: 'settings',  txt: 'Settings',     icon: ICONS.gear }
  ];

  var SOCIAL = [
    { txt: 'Discord',  href: 'https://discord.gg/mTnybcXZsM',    icon: ICONS.discord }
  ];

  /* Бренд-марка (фото-идея IMG_3224): пиксельный кулак в строгой рамке
     с зелёным акцентом — фирменная метка бренда AIBROFIST. */
  var MARK = '<svg class="bfBrandMark" viewBox="0 0 24 24" aria-hidden="true">'
    + '<rect width="24" height="24" fill="#ffffff"/>'
    + '<rect x="1" y="1" width="22" height="22" fill="none" stroke="#000000" stroke-width="2"/>'
    + '<rect x="6" y="4" width="12" height="12" fill="#000000"/>'
    + '<rect x="4" y="7" width="3" height="5" fill="#000000"/>'
    + '<rect x="6" y="4" width="1" height="1" fill="#ffffff"/>'
    + '<rect x="17" y="4" width="1" height="1" fill="#ffffff"/>'
    + '<rect x="6" y="15" width="1" height="1" fill="#ffffff"/>'
    + '<rect x="17" y="15" width="1" height="1" fill="#ffffff"/>'
    + '<rect x="10" y="6" width="1" height="1" fill="#ffffff"/>'
    + '<rect x="13" y="6" width="1" height="1" fill="#ffffff"/>'
    + '<rect x="16" y="6" width="1" height="1" fill="#ffffff"/>'
    + '<rect x="9" y="16" width="6" height="2" fill="#000000"/>'
    + '<rect x="14" y="18" width="2" height="2" fill="#22c55e"/>'
    + '<rect x="13" y="20" width="1" height="1" fill="#22c55e"/>'
    + '</svg>';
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
    if (l.icon) a.innerHTML = l.icon;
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

    var brand = el('a', 'bfBrand', MARK + '<b>AIBROFIST</b>');
    brand.href = homeUrl();
    head.appendChild(brand);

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

    // строка профиля: аватар + ник («Log in» у гостя), клик — меню профиля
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

    // кнопка «Menu» — открывает панель со всеми разделами сайта
    var menuBtn = el('button', 'bfMenuBtn');
    menuBtn.id = 'bfMenuBtn';
    menuBtn.type = 'button';
    menuBtn.setAttribute('data-i18n', 'menu');
    menuBtn.textContent = T('menu', 'Menu');
    right.appendChild(menuBtn);

    // оранжевая круглая «i» как на оригинале: новости, поддержка, документы
    var infoBtn = el('button', 'bfInfoBtn');
    infoBtn.id = 'bfInfoBtn';
    infoBtn.type = 'button';
    infoBtn.setAttribute('aria-label', 'Info');
    infoBtn.textContent = 'i';
    right.appendChild(infoBtn);

    head.appendChild(right);
    document.body.insertBefore(head, document.body.firstChild);
    document.body.classList.add('bfHasSidebar');

    /* ---------- выпадающая панель «Menu»: все разделы, которые раньше
       висели в сайдбаре. Пункты те же (.bfNavItem, со значками и
       счётчиками непрочитанного), просто теперь они не занимают экран
       постоянно, а появляются по клику. ---------- */
    var menuDrop = el('div', 'bfDrop bfMenuDrop');
    menuDrop.id = 'bfMenuDrop';
    var menuNav = el('div', 'bfMenuNav');
    NAV.forEach(function (l) { menuNav.appendChild(navItem(l, here)); });
    menuDrop.appendChild(menuNav);

    var social = el('div', 'bfSocial');
    SOCIAL.forEach(function (l) {
      social.appendChild(navItem({ href: l.href, txt: l.txt, icon: l.icon, ext: true }, here));
    });
    menuDrop.appendChild(social);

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

    /* ---------- выпадающая панель «i»: куда смотреть, если что-то
       сломалось или хочется поддержать проект ---------- */
    var infoDrop = el('div', 'bfDrop bfInfoDrop');
    infoDrop.id = 'bfInfoDrop';
    [
      { href: 'logs',       key: 'logs',       fb: 'News & updates' },
      { href: 'supporters', key: 'supporters', fb: 'Supporters' },
      { href: 'terms',      key: 'terms',      fb: 'Terms & Conditions' },
      { href: 'privacy',    key: 'privacy',    fb: 'Privacy policy' }
    ].forEach(function (l) {
      var a = el('a', 'bfDropItem');
      a.href = l.href;
      a.setAttribute('data-i18n', l.key);
      a.textContent = T(l.key, l.fb);
      infoDrop.appendChild(a);
    });
    document.body.appendChild(infoDrop);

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
      closeAll(menuDrop);
      menuDrop.classList.toggle('open', !open);
    };
    infoBtn.onclick = function (e) {
      e.stopPropagation();
      var open = infoDrop.classList.contains('open');
      closeAll(infoDrop);
      infoDrop.classList.toggle('open', !open);
    };
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeAll(null);
    });

    document.addEventListener('click', function () { closeAll(null); });
    menuDrop.addEventListener('click', function (e) { e.stopPropagation(); });
    infoDrop.addEventListener('click', function (e) { e.stopPropagation(); });
    prof.addEventListener('click', function (e) { e.stopPropagation(); });

    return head;
  }

  function closeAll(except) {
    var open = document.querySelectorAll('.bfDrop.open');
    for (var i = 0; i < open.length; i++) {
      if (open[i] !== except) open[i].classList.remove('open');
    }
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

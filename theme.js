/* AIBROFIST — темы оформления.
   Игрок выбирает от одного до четырёх цветов, а палитра всего сайта
   собирается из них по правилам: так интерфейс остаётся читаемым при
   любом наборе, включая совсем тёмные или кислотные цвета. */
(function () {
  'use strict';

  /* ---------- работа с цветом ---------- */
  function hex2rgb(h) {
    var n = parseInt(String(h).replace('#', ''), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgb2hex(r, g, b) {
    var f = function (v) { return Math.max(0, Math.min(255, Math.round(v))); };
    return '#' + ((1 << 24) + (f(r) << 16) + (f(g) << 8) + f(b)).toString(16).slice(1);
  }
  function mix(a, b, t) {                     // t=0 -> a, t=1 -> b
    var x = hex2rgb(a), y = hex2rgb(b);
    return rgb2hex(x.r + (y.r - x.r) * t, x.g + (y.g - x.g) * t, x.b + (y.b - x.b) * t);
  }
  function lum(h) {                           // воспринимаемая яркость 0..1
    var c = hex2rgb(h);
    var f = function (v) {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function rgb2hsl(h) {
    var c = hex2rgb(h), r = c.r / 255, g = c.g / 255, b = c.b / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    var l = (mx + mn) / 2, s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)), hh = 0;
    if (d !== 0) {
      if (mx === r) hh = ((g - b) / d) % 6;
      else if (mx === g) hh = (b - r) / d + 2;
      else hh = (r - g) / d + 4;
      hh *= 60; if (hh < 0) hh += 360;
    }
    return { h: hh, s: s, l: l };
  }
  function hsl2hex(h, s, l) {
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    var m = l - c / 2, r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return rgb2hex((r + m) * 255, (g + m) * 255, (b + m) * 255);
  }

  function contrast(a, b) {
    var l1 = Math.max(lum(a), lum(b)), l2 = Math.min(lum(a), lum(b));
    return (l1 + 0.05) / (l2 + 0.05);
  }

  // читаемый текст поверх цвета: берём тот, с которым контраст выше
  function on(hex) {
    return contrast(hex, '#ffffff') >= contrast(hex, '#111827') ? '#ffffff' : '#111827';
  }

  /* Приводим выбранный цвет к рабочему. Задача одна: на кнопке должен
     читаться текст. Двигаем яркость, пока контраст с подписью не станет
     не меньше 4.5 — это порог, при котором текст различим на любом экране.
     Серые оттенки не подкрашиваем, иначе чёрный превращался в бурый.
     Очень тёмные цвета (как редакторский #111827) пропускаем как есть:
     белый текст на них читается при любой насыщенности, а подмена
     «заметно синего» чёрного похожим, но более светлым оттенком ломала
     бы строгий монохром. */
  function usable(hex) {
    var c = rgb2hsl(hex);
    if (c.l <= 0.16) return hex;
    var sat = c.s < 0.08 ? 0 : Math.max(0.3, c.s);
    var l = Math.min(0.62, Math.max(0.28, c.l));
    var best = hsl2hex(c.h, sat, l);
    if (contrast(best, on(best)) >= 4.5) return best;

    // пробуем и темнее, и светлее — берём первый подходящий
    for (var step = 0.02; step <= 0.42; step += 0.02) {
      var down = hsl2hex(c.h, sat, Math.max(0.12, l - step));
      if (contrast(down, on(down)) >= 4.5) return down;
      var up = hsl2hex(c.h, sat, Math.min(0.94, l + step));
      if (contrast(up, on(up)) >= 4.5) return up;
    }
    return best;
  }

  function rotate(hex, deg) {
    var c = rgb2hsl(hex);
    return usable(hsl2hex((c.h + deg + 360) % 360, c.s, c.l));
  }

  /* ---------- тёмная тема ----------
     Оттенки как в привычных тёмных интерфейсах: почти чёрный фон,
     панели чуть светлее, тонкие границы и мягкий светлый текст.
     Чистый чёрный не берём — на нём режет глаза, а границы пропадают. */
  var DARK = {
    bg:     '#16181d',   // фон страницы
    bg2:    '#1b1e25',   // второй тон для перехода
    panel:  '#1f232b',   // карточки и панели
    raised: '#262b35',   // то, что лежит поверх: списки, поля
    line:   '#333a46',
    ink:    '#e7eaf0',
    muted:  '#a3acba',
    head:   '#1a1e26',
    /* Монохромный акцент тёмной темы: почти белый, как в редакторе
       «наоборот». Раньше здесь был тёплый оранжевый — в строгом
       чёрно-белом интерфейсе ему места нет; светлая тема при этом
       использует тот же чёрный, что и панели редактора карт. */
    accent: '#e7eaf0'    // акцент: подписи на нём тёмные (см. on())
  };

  /* Кнопка должна отличаться от подложки, иначе её просто не видно.
     Двигаем яркость акцента в сторону от фона, пока контраст с ним
     не станет 3 и выше, — и следим, чтобы подпись на самой кнопке
     при этом осталась читаемой. */
  function fitOn(hex, bg) {
    if (contrast(hex, bg) >= 3.05) return hex;
    var c = rgb2hsl(hex);
    var up = lum(bg) < 0.4;                 // на тёмном фоне светлеем, на светлом темнеем
    var sat = Math.max(0.28, c.s);
    var best = hex, bestK = contrast(hex, bg);

    for (var i = 1; i <= 30; i++) {
      var l = up ? Math.min(0.86, c.l + 0.025 * i) : Math.max(0.10, c.l - 0.025 * i);
      var cand = hsl2hex(c.h, sat, l);
      if (contrast(cand, on(cand)) < 4.5) continue;   // подпись должна читаться
      var k = contrast(cand, bg);
      if (k > bestK) { best = cand; bestK = k; }
      if (k >= 3.2) return cand;
    }
    return best;
  }

  /* ---------- палитра из выбранных цветов ---------- */
  function palette(colors) {
    var raw = (colors || []).filter(Boolean);
    if (!raw.length) return null;

    var c1 = usable(raw[0]);
    var c2 = raw[1] ? usable(raw[1]) : rotate(c1, 24);
    var c3 = raw[2] ? usable(raw[2]) : rotate(c1, -22);
    var c4 = raw[3] ? usable(raw[3]) : usable(mix(c1, c2, 0.5));

    var dark = mix(c1, '#0b1020', 0.72);      // тёмный тон для текста
    return {
      brand:   c1,
      brand2:  c2,
      brand3:  c3,
      brand4:  c4,
      onBrand: on(c1),
      onBrand2: on(c2),
      dark:    dark,
      ink:     mix('#111827', c1, 0.14),
      muted:   mix('#6b7280', c1, 0.18),
      line:    mix('#e5e7eb', c1, 0.22),
      soft:    mix('#ffffff', c1, 0.06),
      soft2:   mix('#ffffff', c2, 0.07),
      head:    mix('#f5f5f5', c1, 0.09),
      hover:   mix('#ffffff', c1, 0.13),
      shadow:  'rgba(' + [hex2rgb(c1).r, hex2rgb(c1).g, hex2rgb(c1).b].join(',') + ',.20)',
      raw:     raw
    };
  }

  /* ---------- применение ----------
     Каждый выбранный цвет отвечает за свою часть интерфейса, а не только
     за кнопки. Один цвет — вся страница в его тонах. Два — шапка и
     активные элементы берут первый, кнопки и ссылки второй. Три — плюс
     карточки и чипы. Четыре — плюс выделения и вкладки. */
  function css(p, mode) {
    var dark = mode === 'dark';
    var c = p.raw.length;
    var A = p.brand, B = c > 1 ? p.brand2 : p.brand,
        C = c > 2 ? p.brand3 : B, D = c > 3 ? p.brand4 : A;

    var onA, onB, onC, onD;

    /* Тёмная тема монохромная, как и светлая: там акцент чёрный, тут
       почти белый, а фон, карточки и рамки — нейтральные серые. Цвета
       палитры сюда не подмешиваем: из серого базового цвета fitOn()
       делал «грязно-розовый» акцент (у серого оттенок 0° — красный),
       а подкраска фона и рамок им же давала бурые плашки. */
    if (dark) { c = 1; A = B = C = D = DARK.accent; }

    /* Фон страницы. Раньше подмешивалось 5% цвета — на глаз это почти
       белый лист. Теперь заметный оттенок, а при нескольких цветах —
       мягкий переход между ними по диагонали. Больше 22% не берём:
       дальше тёмный текст начинает терять контраст. */
    var tint = dark
      ? function (col, k) { return mix(DARK.bg, col, k * 0.55); }
      : function (col, k) { return mix('#ffffff', col, k); };
    var pageBg = dark ? DARK.bg : tint(A, 0.17);

    // подгоняем акценты под получившуюся подложку
    A = fitOn(A, pageBg); B = fitOn(B, pageBg);
    C = fitOn(C, pageBg); D = fitOn(D, pageBg);
    onA = on(A); onB = on(B); onC = on(C); onD = on(D);

    // градиенты собираем уже из подогнанных цветов
    var grad = c > 1
      ? 'linear-gradient(135deg,' + A + ' 0%,' + B + ' 100%)'
      : A;
    var stripe = c > 1
      ? 'linear-gradient(90deg,' + [A, B, C, D].slice(0, c).join(',') + ')'
      : A;

    var pageImg = dark
      ? 'linear-gradient(160deg,' + DARK.bg2 + ' 0%,' + DARK.bg + ' 100%)'
      : c > 1
      ? 'linear-gradient(160deg,' + tint(A, 0.20) + ' 0%,' +
        (c > 2 ? tint(B, 0.16) + ' 45%,' + tint(C, 0.20) : tint(B, 0.20)) + ' 100%)'
      : 'linear-gradient(160deg,' + tint(A, 0.22) + ' 0%,' + tint(A, 0.09) + ' 100%)';

    var cardBg  = dark ? DARK.panel  : tint(C, 0.05);
    var panelBg = dark ? DARK.panel  : tint(C, 0.03);
    var raised  = dark ? DARK.raised : '#ffffff';
    var ink     = dark ? DARK.ink   : p.ink;
    var muted   = dark ? DARK.muted : p.muted;
    var line    = dark ? DARK.line  : mix('#e5e7eb', C, 0.3);
    // рамка карточек: в тёмной теме светлая рамка смотрелась белой обводкой
    var cardLine = dark ? DARK.line : mix('#e5e7eb', C, 0.42);

    return [
      ':root{',
      '--blue:', A, ';--accent:', A, ';--accent-dark:', mix(A, '#000', 0.18), ';',
      '--brand-2:', B, ';--brand-3:', C, ';--brand-4:', D, ';',
      '--on-brand:', onA, ';',
      '--ink:', ink, ';--muted:', muted, ';--line:', line, ';',
      '--soft:', dark ? DARK.raised : mix('#ffffff', C, 0.07), ';',
      '--panel:', raised, ';',
      '--bf-grad:', grad, ';',
      /* обычные (не залитые цветом) кнопки на тёмном фоне светлеют
         полупрозрачным слоем вместо плашки — так они не выглядят чужеродным
         светлым пятном поверх тёмной темы */
      '--hover:', dark ? 'rgba(255,255,255,.09)' : 'rgba(17,24,39,.07)', ';',
      '}',

      /* --- вся страница --- */
      'html{background:', pageBg, ';color-scheme:', dark ? 'dark' : 'light', '}',
      'body{background:', pageBg, ' !important;background-image:', pageImg, ' !important;',
      'background-attachment:fixed !important;background-repeat:no-repeat !important;',
      'min-height:100vh;color:', ink, '}',
      '.bfWrap{background:transparent}',
      /* белые полотна внутри страниц тоже подкрашиваем */
      '.container,.bfPanel{background:transparent}',

      /* --- сайдбар: активный пункт подсвечивается первым цветом ---
         Панель светлая (как панели редактора карт) и на цвет темы не
         зависит — только плашка активного пункта берёт акцент, логотип
         (.bfBrand/.bfBrandMark) не трогаем. */
      '.bfNav a.on{background:', grad, ';color:', onA, '}',
      '.bfBrand b{color:', dark ? ink : p.dark, ';background:none}',
      '.bfBrandMark i{background:', dark ? ink : p.dark, '}',

      /* --- кнопки: второй цвет --- */
      '.bfBtn{border-color:', B, ';color:', B, ';background:', raised, '}',
      '.bfBtn:hover{background:', B, ';color:', onB, '}',
      '.bfBtn.go{background:', grad, ';color:', onA, ';border-color:transparent}',
      '.bfMini{border-color:', B, ';color:', B, '}',
      '.bfMini:hover{background:', B, ';color:', onB, '}',
      '.mbPlay{border-color:', B, ';color:', B, '}',
      '.mbPlay:hover,.mdPlay{background:', grad, ';color:', onA, ';border-color:transparent}',
      'a{color:', B, '}',

      /* --- карточки и панели: третий цвет ---
         Список селекторов должен расти вместе с новыми страницами —
         иначе такая карточка остаётся жёстко белой (background:#fff в
         разметке) и в тёмной теме на ней оказывается светлый текст body,
         нечитаемый на белом фоне. .qCard (quests.html) добавлена сюда
         именно по этой причине (.msThreads/.msPane уже покрыты ниже,
         в блоке dark ? [...]). */
      '.bfCard,.mbRow,.sbCard,.upRow,.upSkin,.thSet,.mdArt,.qCard{',
      'background:', cardBg, ';border-color:', cardLine, '}',
      '.bfPanel{background:', panelBg, ';border-color:', cardLine, '}',
      '.ow-box{background:', raised, ';color:', ink, ';border-color:', line, '}',
      '.ow-i,.ow-bar input,.ow-sk input{background:', dark ? DARK.bg : '#fff', ';color:', ink, ';',
      'border-color:', line, '}',
      '.mbRow:hover,.bfCard:hover,.sbCard:hover{border-color:', C, '}',
      /* Подложки под фигурками оставляем светлыми: это картинки игры,
         и на цветном фоне персонаж читался бы хуже. */
      '.seStage,.avStage,.sbArt,.avArt,.upSkin .art{background:#eef3f9}',
      '.bfHint{color:', muted, '}',

      /* --- выделения и вкладки: четвёртый цвет --- */
      '.bfChip.on{background:', D, ';border-color:transparent;color:', onD, '}',
      /* ink (не p.ink!) — иначе активная вкладка в тёмной теме остаётся
         тёмным текстом на тёмном фоне и попросту не видна */
      '.bfTab.on{color:', ink, ';border-bottom-color:', D, '}',
      '.bfLangItem.on,.thSet.on{border-color:', D, '}',
      '.bfLangItem.on{background:', D, ';color:', onD, '}',
      '.bfPager button{border-color:', D, ';color:', D, '}',
      '.mbRate.up{color:', dark ? '#4ade80' : mix(C, '#15803d', 0.4), '}',
      '.bfCoin{color:', dark ? '#e7eaf0' : ink, '}',

      /* --- поля ввода --- */
      '.bfInput,.bfSelect,textarea{background:', raised, ';color:', ink, ';',
      'border-color:', dark ? line : mix('#cfd6de', C, 0.3), '}',
      '.bfInput::placeholder,.bfSelect::placeholder{color:', muted, '}',
      '.bfInput:focus,.bfSelect:focus{border-color:', B, ';outline:none}',

      /* --- выпадающие списки --- */
      '.bfDrop{border-color:', line, ';background:', raised, ';color:', ink, '}',
      '.bfDropName{color:', muted, '}',
      '.bfLangItem{border-color:', line, ';color:', ink, '}',
      '.bfLangItem:hover{background:', dark ? 'rgba(255,255,255,.09)' : mix('#ffffff', B, 0.14), '}',

      /* --- редактор и панель владельца --- */
      '.tool.on,.modeBtn.on,.sBtn.on{background:', grad, ' !important;color:', onA, ' !important}',
      '.ow-fab{background:', p.dark, '}',
      '.ow-fab:hover{background:', A, '}',
      '.ow-b,.ow-bar button{border-color:', B, ';color:', B, '}',
      '.ow-b:hover,.ow-bar button:hover{background:', B, ';color:', onB, '}',
      '.ow-bar button.go,.ow-bar button.picked{background:', grad, ';color:', onA, '}',

      /* --- то, что осталось белым в разметке страниц --- */
      dark ? [
        '.bfCardName,.bfTab,.sbName,.mbName,.upName,.mdName,.mdText,.mdList li{color:',
          ink, '}',
        /* главная страница: белая подложка под карточками режимов */
        '.cards{background:transparent !important}',
        '.cards .cardContainer .card{background:', raised, ';border-color:', line, ';',
          'color:', ink, ';box-shadow:none}',
        '.cards .card div{color:', ink, '}',
        /* страницы режимов: рамка тёмная, картинка остаётся как есть */
        '.mdArt{background:', raised, ';border-color:', line, '}',
        '.bfCardMeta,.bfSub,.mbDate,.upRow .who span,.thHint{color:', muted, '}',
        '.thSlot,.thSet,.upFound,.upAbout{background:', raised, ';border-color:', line, '}',
        '.upFound a{color:', ink, ';border-color:', line, '}',
        '.upFound a:hover{background:', DARK.bg, '}',
        '.thLock{background:', panelBg, ';border-color:', line, '}',
        '.mbRow:hover{background:', mix(DARK.panel, A, 0.10), '}',
        '.bfTabs{border-bottom-color:', line, '}',
        '.bfVote button{background:', raised, ';color:', ink, ';border-color:', line, '}',
        '.mbPlay,.bfMini{background:', raised, '}',
        '.bfHint{color:', muted, '}',
        /* страница Messages: список тредов и окно переписки — свои
           панели с фоном белым по умолчанию, тема их не задевала */
        '.msThreads,.msPane{background:', raised, ';border-color:', line, '}',
        '.msRow{border-color:', line, '}',
        '.msRow.on,.lbRow.me{background:', mix(DARK.panel, A, 0.14), '}',
        '.msHead{border-color:', line, '}',
        '.msSend{border-color:', line, '}',
        '.msSend input{background:', DARK.bg, ';color:', ink, ';border-color:', line, '}',
        '.msAddBtn,.mbCommentForm button{background:', raised, '}',
        /* таблица лидеров: вкладки, разделители строк и подсказка были
           заданы в разметке светлыми — в тёмной теме это белые плашки
           с серым текстом и белые полосы между строками */
        '.lbTab{background:', raised, ';color:', muted, ';border-color:', line, '}',
        '.lbTab:hover{color:', ink, '}',
        '.lbTab.on{background:', A, ';color:', onA, ';border-color:', A, '}',
        '.lbRow{border-bottom-color:', line, '}',
        '.mine{border-color:', line, ';color:', muted, '}',
        '.empty,.lbPageLabel{color:', muted, '}',
        '#bfConsentBox button.no:hover{background:', DARK.panel, '}',
        /* окно настроек (account.js): выбранный вариант был почти чёрным
           на тёмной панели — теперь, как и везде, светлым. Стиль окна
           вставляется позже темы, поэтому здесь селекторы с html впереди. */
        'html .bf-b{border-color:', line, '}',
        'html .bf-b:hover,html .bf-opt.on{background:', A, ';border-color:', A, ';color:', onA, '}',
        'html .bf-opt:hover{border-color:', ink, '}',
        'html .bf-x,html .bf-e{color:#f87171}',
        'html #bfLogoutAll{color:#f87171 !important;border-color:#f87171 !important}',
        'html #bfLogoutAll:hover{background:rgba(248,113,113,.12)}',
        /* страница Avatar: цена на светлой кнопке и подложка под фигуркой —
           чёрный персонаж на тёмном окне был почти не виден */
        '.avPrice{color:', onA, ';background:rgba(17,24,39,.10)}',
        '.avSkinBox{background:#eef3f9}',
        'input,select,textarea{color-scheme:dark}',
        /* редактор: панели и холст */
        ':root{--panel:', DARK.panel, ';--ink:', ink, ';--line:', line, ';--muted:', muted, '}',
        '.panel{background:', DARK.panel, ';color:', ink, '}',
        '#insp .pHelpBody{background:', DARK.bg, ';color:', muted, ';border-color:', line, '}',
        '.tool,.modeBtn,.sBtn{color:', ink, '}',
        '#dlg .card{background:', DARK.panel, ';color:', ink, '}',
        '#dIn{background:', DARK.bg, ';color:', ink, ';border-color:', line, '}'
      ].join('') : ''
    ].join('');
  }

  var styleEl = null;
  /* Акцент по умолчанию — редакторский чёрный: весь сайт в строгом
     чёрно-белом стиле, как в редакторе карт (панель владельца просила
     убрать и брендовый оранжевый, и сезонные подкраски). */
  var BASE = ['#111827'];          // акцент по умолчанию, если цвета не выбраны

  /* Сезонные события (идеи #1529 «new year theme», #1712 «halloween event»)
     больше не перекрашивают интерфейс: в декабре падает снег, но акцент
     остаётся тем же чёрным — цветные «зимний» и «тыквенный» варианты
     убраны вместе с прочими цветными подкрасками. Сезон видно только
     пока у игрока СВОЯ тема не выбрана: свой выбор всегда сильнее. */
  function season() {
    var d = new Date(), m = d.getMonth(), day = d.getDate();
    if (m === 11) return 'winter';                       // весь декабрь — Новый год
    if (m === 9 && day >= 24) return 'halloween';        // конец октября — Хэллоуин
    return '';
  }
  var SEASON_BASE = {};
  var seasonOn = null;
  function seasonActive() {
    if (seasonOn === null) { try { seasonOn = localStorage.getItem('bfSeason') !== '0'; } catch (e) { seasonOn = true; } }
    return seasonOn ? season() : '';
  }
  function seasonBase() {
    var s = seasonActive();
    return s && SEASON_BASE[s] ? [SEASON_BASE[s]] : BASE;
  }
  /* Снег (декабрь): лёгкие снежинки поверх страницы, без canvas и без
     нагрузки — немного div, качающихся CSS-анимацией. Кнопка «сезон»
     в меню темы ставит bfSeason=0 — снег и сезонный акцент убираются. */
  var snowEl = null;
  function snow(on) {
    var s = seasonActive();
    if (!on || !s || s !== 'winter' || skipPage()) { if (snowEl) { snowEl.remove(); snowEl = null; } return; }
    if (snowEl) return;
    snowEl = document.createElement('div');
    snowEl.id = 'bfSnow';
    snowEl.setAttribute('aria-hidden', 'true');
    snowEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483000;overflow:hidden';
    var flake = '';
    for (var i = 0; i < 26; i++) {
      var size = 3 + Math.round(Math.random() * 4), left = Math.round(Math.random() * 100);
      var dur = 9 + Math.round(Math.random() * 12), delay = -Math.round(Math.random() * 20);
      var drift = Math.round((Math.random() * 2 - 1) * 40);
      flake += '<i style="position:absolute;top:-12px;left:' + left + '%;width:' + size + 'px;height:' + size + 'px;border-radius:50%;'
        + 'background:rgba(224,238,255,.85);opacity:' + (0.5 + Math.random() * 0.4).toFixed(2) + ';'
        + 'animation:bfSnowFall ' + dur + 's linear ' + delay + 's infinite, bfSnowSway ' + (4 + Math.round(Math.random() * 4)) + 's ease-in-out ' + delay + 's infinite alternate;'
        + '--bf-drift:' + drift + 'px"></i>';
    }
    snowEl.innerHTML = flake;
    document.body.appendChild(snowEl);
  }
  /* Стиль и подписка на события — в try/catch: theme.js исполняется и в
     тестовой песочнице без DOM (см. test-ideas2.js), там эти вызовы невозможны. */
  try {
    if (!document.getElementById('bfSnowStyle')) {
      var snowSt = document.createElement('style');
      snowSt.id = 'bfSnowStyle';
      snowSt.textContent = '@keyframes bfSnowFall{to{transform:translateY(110vh)}}'
        + '@keyframes bfSnowSway{from{margin-left:0}to{margin-left:var(--bf-drift,20px)}}';
      document.head.appendChild(snowSt);
    }
  } catch (e) {}
  try {
    window.addEventListener('bf-theme', function (e) {
      // снег только на дефолтной/сезонной теме — свою тему игрок украшает сам
      snow(!(e && e.detail && e.detail.colors && e.detail.colors.length));
    });
  } catch (e) {}

  /* Редактор карт и игровой экран тема не трогает: карта — это
     содержимое игры, и выглядеть она должна у всех одинаково,
     иначе объекты и фон менялись бы от настроек игрока. */
  function skipPage() {
    return document.documentElement.getAttribute('data-page') === 'editor';
  }

  /* Тем три: светлая, тёмная и светлая с КЛИЕНТСКИМИ цветами —
     «мастер тем» из идей игроков («Custom theme maker: player-made
     menu/UI themes»). Игрок выбирает от одного до четырёх цветов,
     палитра собирается из них по правилам выше: подгонка яркости,
     читаемые подписи на кнопках, тёмная тема цветов не касается
     (там она монохромная). */
  function apply(mode, colors) {
    mode = (mode === 'dark') ? 'dark' : 'light';
    if (skipPage()) {
      document.documentElement.dataset.bfMode = 'light';
      return;
    }
    var p = null;
    if (mode === 'dark') p = palette(seasonBase());
    else if (colors && colors.length) p = palette(colors);
    else if (seasonBase() !== BASE) p = palette(seasonBase());   // сезонный акцент в светлой теме

    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'bfThemeStyle';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = p ? css(p, mode) : '';

    var root = document.documentElement;
    root.dataset.bfMode = mode;
    root.dataset.bfTheme = colors && colors.length ? 'custom' : '';
    window.dispatchEvent(new CustomEvent('bf-theme',
      { detail: { colors: colors || [], mode: mode } }));
  }

  /* ---------- загрузка ---------- */
  var state = { unlocked: false, mode: 'light', price: 100, coins: 0, guest: true, colors: [] };

  function load() {
    // последняя известная тема из памяти браузера — чтобы страница
    // не мигала белым, пока не ответил сервер
    try {
      var cachedMode = localStorage.getItem('bfThemeMode');
      var cachedColors = null;
      try { cachedColors = JSON.parse(localStorage.getItem('bfThemeColors') || 'null'); } catch (e) {}
      if (cachedMode === 'dark') { state.mode = 'dark'; apply('dark'); }
      else if (cachedColors && cachedColors.length) { state.colors = cachedColors; apply('light', cachedColors); }
    } catch (e) {}

    return fetch('/theme/get', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        state.unlocked = !!d.unlocked;
        state.guest = !!d.guest;
        state.price = d.price;
        state.coins = d.coins || 0;
        state.colors = Array.isArray(d.colors) ? d.colors : [];
        // не открыл темы — всегда светлая, что бы ни лежало в браузере
        state.mode = state.unlocked ? (d.mode || 'light') : 'light';
        apply(state.mode, state.colors);
        try { localStorage.setItem('bfThemeMode', state.mode); } catch (e) {}
        return state;
      })
      .catch(function () { return state; });
  }

  // переключить тему может только тот, кто её открыл за монеты
  function setMode(mode) {
    if (!state.unlocked)
      return Promise.resolve({ status: 'error', code: 'locked',
                              message: 'Themes are not unlocked yet' });
    state.mode = (mode === 'dark') ? 'dark' : 'light';
    apply(state.mode, state.colors);
    try { localStorage.setItem('bfThemeMode', state.mode); } catch (e) {}
    return fetch('/theme/mode', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'mode=' + state.mode
    }).then(function (r) { return r.json(); }).catch(function () { return { status: 'offline' }; });
  }

  /* Свои цвета (мастер тем): сохраняются на аккаунте и применяются
     сразу. Тёмная тема их не трогает — она монохромная. */
  function setColors(colors) {
    if (!state.unlocked)
      return Promise.resolve({ status: 'error', code: 'locked',
                              message: 'Themes are not unlocked yet' });
    var clean = (Array.isArray(colors) ? colors : [])
      .filter(function (c) { return /^#[0-9a-fA-F]{6}$/.test(String(c || '')); })
      .slice(0, 4);
    if (!clean.length)
      return Promise.resolve({ status: 'error', message: 'Pick at least one colour' });
    state.colors = clean;
    apply(state.mode, state.colors);
    try { localStorage.setItem('bfThemeColors', JSON.stringify(clean)); } catch (e) {}
    return fetch('/theme/colors', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ colors: clean })
    }).then(function (r) { return r.json(); }).catch(function () { return { status: 'offline' }; });
  }

  function unlock() {
    return fetch('/theme/unlock', { method: 'POST', credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (r) {
        if (r.status === 'success') { state.unlocked = true; state.coins = r.coins; }
        return r;
      });
  }

  window.BFTheme = {
    apply: apply, palette: palette, css: css, load: load,
    setMode: setMode, unlock: unlock, setColors: setColors,
    get state() { return state; },
    helpers: { mix: mix, lum: lum, on: on, usable: usable, rotate: rotate,
               contrast: contrast, hsl: rgb2hsl }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load);
  else load();
})();

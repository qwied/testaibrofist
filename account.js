/* Аккаунты AIBROFIST — вход, регистрация, меню профиля */
(function () {
  'use strict';

  // корень сайта относительно текущей страницы
  var BASE = '';

  var css = ''
    /* inset:0 дублируется явными top/right/bottom/left — в части встроенных
       WebView (например, старый Telegram-браузер на Android) инструкция
       inset молча не поддерживается, и оверлей без заданного размера
       схлопывается в нулевую точку: кнопки со страницы под ним становятся
       кликабельны и видны поверх затемнения. */
    + '.bf-ov{position:fixed;top:0;right:0;bottom:0;left:0;inset:0;width:100%;height:100%;'
    + 'background:rgba(0,0,0,.5);z-index:9998;display:none}'
    /* max-height уже стоял, но без overflow содержимое, которое не влезло
       (например, развёрнутая карточка «Темы закрыты» — она заметно выше
       уже купленных тем), просто вылезало за рамку окна вместо прокрутки:
       нижние кнопки обрезало краем экрана, до них было не достать. */
    /* Окна входа/настроек — как на фото игрока (IMG_3167/IMG_3168):
       белое окно с СИНЕЙ рамкой и мягким скруглением, кнопки в синих
       рамках с чёрным текстом, закрытие — красный круг с крестиком.
       Синий #3e6fc4 и красный #ef4444 сняты с самих фотографий. */
    + '.bf-box{position:fixed;top:0;right:0;bottom:0;left:0;inset:0;margin:auto;width:320px;height:max-content;max-height:90vh;background:#ffffff;'
    + 'border:3px solid #3e6fc4;border-radius:10px;padding:18px 26px 16px;color:#111111;z-index:9999;display:none;'
    + 'font-family:sans-serif;box-sizing:border-box;overflow-y:auto;overflow-x:hidden;'
    + 'box-shadow:0 0 0 1px rgba(62,111,196,.35)}'
    + '.bf-x{position:absolute;right:9px;top:8px;width:28px;height:28px;box-sizing:border-box;'
    + 'display:flex;align-items:center;justify-content:center;border:2px solid #ef4444;border-radius:50%;'
    + 'font-size:14px;font-weight:700;padding:0;color:#ef4444;background:#ffffff;cursor:pointer;line-height:1}'
    + '.bf-x:hover{background:#ef4444;color:#ffffff}'
    + '.bf-t{text-align:center;font-size:16px;color:#595959;margin-bottom:4px}'
    + '.bf-b{border:2px solid #3e6fc4;border-radius:8px;text-align:center;font-size:17px;padding:9px 0;'
    + 'margin:7px 0;box-shadow:0 2px 0 rgba(62,111,196,.25);display:block;color:#111111;background:#ffffff;cursor:pointer}'
    + '.bf-b:hover{background:#eaf2fb;color:#111111}'
    + '.bf-i{border:2px solid #3e6fc4;border-radius:8px;text-align:center;font-size:17px;padding:9px 0;'
    + 'margin:7px 0;display:block;color:#111111;background:#ffffff;width:100%;box-sizing:border-box}'
    + '.bf-i:focus{outline:none;border-color:#1d4fa0}'
    + '.bf-e{text-align:center;font-size:12px;color:#ef4444;min-height:15px;margin-bottom:4px}'
    /* строка пароля с кнопкой «показать пароль» (идея 20.02.2024:
       «Add "Show password" next to the password entry line») */
    + '.bf-pwrow{position:relative}'
    + '.bf-pw{padding-right:44px}'
    + '.bf-eye{position:absolute;right:6px;top:7px;width:30px;height:30px;display:flex;align-items:center;justify-content:center;'
    + 'border:1px solid #3e6fc4;border-radius:8px;color:#595959;background:#ffffff;cursor:pointer}'
    + '.bf-eye:hover{color:#111111;border-color:#1d4fa0}'
    + '.bf-eye.on{color:#ffffff;background:#3e6fc4;border-color:#3e6fc4}'
    + '.bf-h{text-align:center;font-size:11px;color:#595959;line-height:1.35;margin-top:-2px}'
    + '.bf-back{position:absolute;left:5px;top:4px;border:1px solid #3e6fc4;border-radius:8px;font-size:14px;'
    + 'padding:4px 9px;color:#111111;background:#ffffff;cursor:pointer;line-height:1}'
    /* Тема и язык переехали сюда со страницы Themes: две настройки вида
       в одном окне, а не в отдельных пунктах бокового меню. */
    + '.bf-sec{font-size:11px;letter-spacing:.4px;text-transform:uppercase;color:var(--muted);'
    + 'margin:11px 0 5px;padding-top:9px;border-top:1px solid var(--line)}'
    + '.bf-row{display:flex;gap:8px}'
    + '.bf-opt{flex:1;border:2px solid #3e6fc4;border-radius:8px;text-align:center;font-size:14px;'
    + 'padding:7px 0;color:#111111;background:#ffffff;cursor:pointer;box-sizing:border-box}'
    + '.bf-opt:hover{border-color:#1d4fa0}'
    + '.bf-opt.on{border-color:#3e6fc4;background:#3e6fc4;color:#ffffff;font-weight:700}'
    + '.bf-opt[disabled]{opacity:.5;cursor:default}'
    + '.bf-lock{border:1px dashed #3e6fc4;border-radius:8px;padding:8px 10px;text-align:center;'
    + 'font-size:12px;color:#595959;line-height:1.35}'
    + '.bf-lock b{display:block;color:#111111;font-size:13px;margin-bottom:2px}'
    + '.bf-lock .bf-b{margin:7px 0 0;font-size:14px;padding:7px 0}'
    /* цвета мастера тем: компактные квадраты в ряд с кнопкой «Применить» */
    + '#bfThemeColors input[type=color]{width:38px;height:32px;padding:0;border:1px solid var(--line);'
    + 'border-radius:0;background:transparent;cursor:pointer;flex:0 0 auto}';

  var s = document.createElement('style');
  s.textContent = css;
  document.head.appendChild(s);

  var ov = document.createElement('div'); ov.className = 'bf-ov';
  var box = document.createElement('div'); box.className = 'bf-box';
  document.body.appendChild(ov); document.body.appendChild(box);

  function close() { ov.style.display = 'none'; box.style.display = 'none'; }
  ov.onclick = close;

  function open(html) {
    box.innerHTML = html;
    ov.style.display = 'block';
    box.style.display = 'block';
    var x = box.querySelector('.bf-x');
    if (x) x.onclick = close;
  }

  // ---------- экран выбора ----------
  function screenChoice() {
    // песочница (offlineServer.js на GitHub Pages): Discord нет — входим за любой её аккаунт или создаём новый
    if (window.BFOfflineServer && BFOfflineServer.acc && BFOfflineServer.acc()) return screenSandbox();
    open('<div class="bf-x">X</div>'
       + '<div class="bf-t">Log in or sign up</div>'
       + '<div class="bf-b" id="bfDiscord">Continue with Discord</div>'
       + '<div class="bf-b" id="bfUserPass">Name &amp; Password</div>');
    box.querySelector('#bfDiscord').onclick = function () { location.href = '/auth/discord'; };
    box.querySelector('#bfUserPass').onclick = screenUserPass;
  }

  /* ---------- вход по нику и паролю ----------
     Форма живёт рядом с Discord-входом: кто-то играет без Discord вообще.
     Рядом со строкой пароля — кнопка «показать пароль» (глаз, SVG, без
     эмодзи — идея 20.02.2024). На тестовом сайте /signIn и /signUp всегда
     включены (PASSWORD_AUTH=1 в offlineServer.js), на живом сервере их
     включает владелец переменной окружения. */
  function screenUserPass() {
    var T = function (k, f) { return (window.I18N && I18N.t(k) !== k) ? I18N.t(k) : (f || k); };
    var eye = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/></svg>';
    var eyeOff = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/><path d="M4 4l16 16"/></svg>';
    open('<div class="bf-x">X</div>'
       + '<div class="bf-t">' + T('signInOrUp', 'Log in or sign up') + '</div>'
       + '<input class="bf-i" id="bfUser" type="text" maxlength="20" placeholder="' + T('phLogin', 'Username') + '">'
       + '<div class="bf-pwrow">'
       +   '<input class="bf-i bf-pw" id="bfPass" type="password" maxlength="64" placeholder="' + T('phPass', 'Password') + '">'
       +   '<div class="bf-eye" id="bfEye" role="button" tabindex="0" title="' + T('showPass', 'Show password') + '">' + eye + '</div>'
       + '</div>'
       + '<div class="bf-b" id="bfLogin">' + T('loginAcc', 'Log in') + '</div>'
       + '<div class="bf-b" id="bfSignup">' + T('createAcc', 'Create account') + '</div>'
       + '<div class="bf-e" id="bfErr"></div>');
    var pin = box.querySelector('#bfPass');
    var eyeBtn = box.querySelector('#bfEye');
    var shown = false;
    var toggleEye = function () {
      shown = !shown;
      pin.type = shown ? 'text' : 'password';
      eyeBtn.innerHTML = shown ? eyeOff : eye;
      eyeBtn.classList.toggle('on', shown);
      eyeBtn.setAttribute('title', T(shown ? 'hidePass' : 'showPass', shown ? 'Hide password' : 'Show password'));
    };
    eyeBtn.onclick = toggleEye;
    var fail = function (r) {
      box.querySelector('#bfErr').textContent = (r && r.message) || 'Error';
      box.querySelector('#bfLogin').textContent = T('loginAcc', 'Log in');
      box.querySelector('#bfSignup').textContent = T('createAcc', 'Create account');
    };
    var go = function (url, body, btnId) {
      var err = box.querySelector('#bfErr');
      err.textContent = '';
      var btn = box.querySelector(btnId);
      btn.textContent = '...';
      post(url, body, function (r) {
        if (r && r.status === 'success') { location.reload(); return; }
        fail(r);
      });
    };
    box.querySelector('#bfLogin').onclick = function () {
      go('/signIn', { username: box.querySelector('#bfUser').value.trim(), password: pin.value }, '#bfLogin');
    };
    box.querySelector('#bfSignup').onclick = function () {
      go('/signUp', { name: box.querySelector('#bfUser').value.trim(), password: pin.value }, '#bfSignup');
    };
    enterKey(function () { box.querySelector('#bfLogin').onclick(); });
  }

  function screenSandbox() {
    var users = Object.values(BFOfflineServer.acc().getDb().users).map(function (u) { return u.name; }).sort();
    open('<div class="bf-x">X</div>'
       + '<div class="bf-t">Log in</div>'
       + '<div class="bf-h">Test site: pick an account or make a new one.</div>'
       + users.map(function (n, i) { return '<div class="bf-b bfSbAcc" data-i="' + i + '" style="margin-top:6px">' + escapeHtml(n) + '</div>'; }).join('')
       + '<input class="bf-i" id="bfSbNew" maxlength="20" placeholder="New username" style="margin-top:12px">'
       + '<div class="bf-b" id="bfSbCreate">Create account</div>'
       + '<div class="bf-e" id="bfSbErr"></div>');
    Array.prototype.forEach.call(box.querySelectorAll('.bfSbAcc'), function (b) {
      b.onclick = function () { BFOfflineServer.playAs(users[+b.dataset.i]); location.reload(); };
    });
    box.querySelector('#bfSbCreate').onclick = function () {
      var n = box.querySelector('#bfSbNew').value.trim(), err = BFOfflineServer.createAccount(n);
      if (err) { box.querySelector('#bfSbErr').textContent = err; return; }
      BFOfflineServer.playAs(n); location.reload();
    };
  }

  // сервер уже знает, кто мы в Discord (кука pendingAuth), тут только ник
  function screenPickNameDiscord() {
    open('<div class="bf-x">X</div>'
       + '<div class="bf-t">Choose a username</div>'
       + '<input class="bf-i" id="bfName" type="text" maxlength="20" placeholder="Username">'
       + '<div class="bf-h">up to 20 characters, Latin or Cyrillic letters</div>'
       + '<div class="bf-e" id="bfErr"></div>'
       + '<div class="bf-b" id="bfGo">Create account</div>');
    var go = box.querySelector('#bfGo');
    go.onclick = function () {
      var n = box.querySelector('#bfName').value.trim();
      var err = box.querySelector('#bfErr');
      if (!n) { err.textContent = 'Enter a username'; return; }
      go.textContent = 'Creating...';
      post('/auth/discord/completeSignup', { name: n }, function (r) {
        if (r && r.status === 'success') location.reload();
        else { err.textContent = (r && r.message) || 'Sign up failed'; go.textContent = 'Create account'; }
      });
    };
    enterKey(function () { go.click(); });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function enterKey(fn) {
    Array.prototype.forEach.call(box.querySelectorAll('input'), function (i) {
      i.onkeydown = function (e) { if (e.key === 'Enter') fn(); };
    });
  }

  // ---------- сеть ----------
  function post(url, data, cb) {
    var body = Object.keys(data)
      .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(data[k]); })
      .join('&');
    fetch(url, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body
    }).then(function (r) { return r.json(); })
      .then(cb)
      .catch(function () { cb({ status: 'error', message: 'Server unavailable' }); });
  }
  function get(url, cb) {
    fetch(url, { credentials: 'same-origin' })
      .then(function (r) { return r.json(); }).then(cb).catch(function () { cb(null); });
  }

  /* ---------- вид: тема и язык ----------
     Раньше это была отдельная страница themes.html в боковом меню.
     Настроек всего две, обе про внешний вид, и обе нужны редко — им
     место в окне Settings рядом с остальным про аккаунт, а не
     отдельным пунктом меню. */
  function drawTheme() {
    var host = box.querySelector('#bfThemeBox');
    if (!host || !window.BFTheme) return;
    var T = function (k, f) {
      return (window.I18N && I18N.t(k) !== k) ? I18N.t(k) : (f || k);
    };

    function paint(st) {
      if (!st.unlocked) {
        /* Замок как был на странице: светлая и тёмная открываются один
           раз за монеты, дальше переключай сколько угодно. */
        host.innerHTML =
            '<div class="bf-lock"><b>' + T('themesLocked', 'Темы пока закрыты') + '</b>'
          + T('themesWhat', 'Открывает светлое и тёмное оформление всего сайта. '
              + 'Покупка разовая — дальше переключайте темы сколько угодно.')
          + '<div class="bf-b" id="bfThemeBuy">' + T('unlockThemes', 'Открыть темы')
          + ' &middot; ' + st.price + '</div>'
          + '<div class="bf-e" id="bfThemeErr"></div></div>';
        var buy = host.querySelector('#bfThemeBuy');
        buy.onclick = function () {
          buy.onclick = null;
          BFTheme.unlock().then(function (r) {
            if (r && r.status === 'success') {
              if (window.BFShell && BFShell.refreshCoins) BFShell.refreshCoins(r.coins);
              paint(BFTheme.state);
              return;
            }
            host.querySelector('#bfThemeErr').textContent =
              (r && r.message) || T('errorTxt', 'Ошибка');
            paint(st);
          }).catch(function () { paint(st); });
        };
        return;
      }
      host.innerHTML = '<div class="bf-row">'
        + '<div class="bf-opt" data-mode="light">' + T('lightTheme', 'Светлая') + '</div>'
        + '<div class="bf-opt" data-mode="dark">' + T('darkTheme', 'Тёмная') + '</div></div>'
        + '<div class="bf-e" id="bfThemeErr"></div>'
        /* Мастер тем (идея «Custom theme maker»): 1–4 своих цвета.
           Палитру собирает theme.js — подписи на кнопках остаются читаемыми. */
        + '<div class="bf-h">' + T('themeColorsHint', 'Свои цвета для светлой темы: один — акцент всего сайта, второй — кнопки, третий и четвёртый — карточки и выделения. Тёмная тема остаётся монохромной.') + '</div>'
        + '<div class="bf-row" id="bfThemeColors">'
        + '<input type="color" id="bfCol1" value="#2563eb">'
        + '<input type="color" id="bfCol2" value="#2563eb">'
        + '<input type="color" id="bfCol3" value="#2563eb">'
        + '<input type="color" id="bfCol4" value="#2563eb">'
        + '<div class="bf-opt" id="bfColorsGo">' + T('themeColorsApply', 'Применить') + '</div></div>'
        + '<div class="bf-h" id="bfColorsMsg"></div>';
      var cols = (st.colors && st.colors.length ? st.colors.slice() : ['#2563eb', '#2563eb', '#2563eb', '#2563eb']);
      while (cols.length < 4) cols.push(cols[cols.length - 1] || '#2563eb');
      for (var ci = 0; ci < 4; ci++) {
        var inp = host.querySelector('#bfCol' + (ci + 1));
        if (inp) inp.value = cols[ci];
      }
      host.querySelector('#bfColorsGo').onclick = function () {
        var picked = [];
        for (var k = 0; k < 4; k++) {
          var v = host.querySelector('#bfCol' + (k + 1)).value;
          if (picked.indexOf(v) === -1) picked.push(v);   // одинаковые вводы — один цвет: так задают и одну краску на весь сайт
        }
        BFTheme.setColors(picked).then(function (r) {
          var m = host.querySelector('#bfColorsMsg');
          if (m) {
            m.style.color = r && r.status === 'success' ? '#000000' : '#595959';
            m.textContent = r && r.status === 'success' ? T('saved', 'Сохранено') : ((r && r.message) || T('errorTxt', 'Ошибка'));
          }
        });
      };
      var opts = host.querySelectorAll('.bf-opt');
      function mark(m) {
        for (var i = 0; i < opts.length; i++)
          opts[i].classList.toggle('on', opts[i].getAttribute('data-mode') === m);
      }
      mark(st.mode || 'light');
      for (var i = 0; i < opts.length; i++) {
        opts[i].onclick = function () {
          var m = this.getAttribute('data-mode');
          mark(m);
          BFTheme.setMode(m).then(function (r) {
            if (r && r.status === 'error') {
              host.querySelector('#bfThemeErr').textContent = r.message || T('errorTxt', 'Ошибка');
              mark(BFTheme.state.mode);
            }
          });
        };
      }
    }

    // state уже заполнен: theme.js грузит его при старте страницы
    paint(BFTheme.state);
    BFTheme.load().then(paint).catch(function () {});
  }

  function drawLang(name) {
    var row = box.querySelector('#bfLangRow');
    if (!row || !window.I18N || !I18N.langs) return;
    var html = '';
    for (var i = 0; i < I18N.langs.length; i++) {
      var L = I18N.langs[i];
      html += '<div class="bf-opt' + (L === I18N.current ? ' on' : '') + '" data-lang="' + L + '">'
            + (I18N.names[L] || L) + '</div>';
    }
    row.innerHTML = html;
    var opts = row.querySelectorAll('.bf-opt');
    for (var j = 0; j < opts.length; j++) {
      opts[j].onclick = function () {
        var L = this.getAttribute('data-lang');
        if (L === I18N.current) return;
        I18N.set(L);
        /* Перерисовываем само окно: его текст собран в строках через
           T(), а не размечен data-i18n, поэтому applyTo() до него не
           дотягивается. */
        settings(name);
      };
    }
  }

  // ---------- скрыть у себя Messages и чужой чат в игре (см. accounts.js) ----------
  function drawChatPref() {
    var row = box.querySelector('#bfChatRow');
    if (!row) return;
    var T2 = function (k, f) { return (window.I18N && I18N.t(k) !== k) ? I18N.t(k) : (f || k); };
    function paint(hide) {
      row.innerHTML =
          '<div class="bf-opt' + (!hide ? ' on' : '') + '" data-hide="0">' + T2('chatShow', 'Показывать') + '</div>'
        + '<div class="bf-opt' + (hide ? ' on' : '') + '" data-hide="1">' + T2('chatHide', 'Скрыть') + '</div>';
      var opts = row.querySelectorAll('.bf-opt');
      for (var i = 0; i < opts.length; i++) {
        opts[i].onclick = function () {
          var want = this.getAttribute('data-hide');
          post('/settings/hideChat', { on: want }, function (r) { paint(r && r.hideChat); });
        };
      }
    }
    get('/getMySettings', function (r) { paint(!!(r && r.data && r.data.hideChat)); });
  }

  // ---------- вид реплик над головами (идея «New dialog box»): хранится в этом браузере ----------
  function drawBubblePref() {
    var row = box.querySelector('#bfBubbleRow');
    if (!row) return;
    var T2 = function (k, f) { return (window.I18N && I18N.t(k) !== k) ? I18N.t(k) : (f || k); };
    var cur = 'text';
    try { cur = localStorage.getItem('bfBubbleStyle') || 'text'; } catch (e) {}
    var opts = [['text', T2('bubbleText', 'Текст с обводкой')], ['box', T2('bubbleBox', 'Облачко-рамка')], ['round', T2('bubbleRound', 'Круглое облачко')]];
    row.innerHTML = opts.map(function (o) {
      return '<div class="bf-opt' + (o[0] === cur ? ' on' : '') + '" data-bub="' + o[0] + '">' + o[1] + '</div>';
    }).join('');
    var els = row.querySelectorAll('.bf-opt');
    for (var i = 0; i < els.length; i++) els[i].onclick = function () {
      try { localStorage.setItem('bfBubbleStyle', this.getAttribute('data-bub')); } catch (e) {}
      drawBubblePref();
    };
  }

  /* ---------- игра (идеи «слабый ПК», «режим для дальтоников», «настройка клавиш»):
     всё хранится в этом браузере, игра читает при загрузке (см. PREFS в game.html) ---------- */
  function drawGamePrefs() {
    var T2 = function (k, f) { return (window.I18N && I18N.t(k) !== k) ? I18N.t(k) : (f || k); };
    var ls = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; };
    function toggleRow(id, key, offTxt, onTxt) {
      var row = box.querySelector(id);
      if (!row) return;
      var on = ls(key) === '1';
      row.innerHTML = '<div class="bf-opt' + (!on ? ' on' : '') + '" data-v="0">' + offTxt + '</div>'
        + '<div class="bf-opt' + (on ? ' on' : '') + '" data-v="1">' + onTxt + '</div>';
      var els = row.querySelectorAll('.bf-opt');
      for (var i = 0; i < els.length; i++) els[i].onclick = function () { ls(key, this.getAttribute('data-v')); drawGamePrefs(); };
    }
    toggleRow('#bfFxRow', 'bfLowFx', T2('fxFull', 'Все эффекты'), T2('fxLow', 'Слабый ПК: без частиц и тряски'));
    toggleRow('#bfCbRow', 'bfColorblind', T2('cbOff', 'Обычные цвета'), T2('cbOn', 'Для дальтоников: яд в штриховку'));
    // цензура мата (идея «Profanity filter»): включена по умолчанию, '0' — выключена
    var cr = box.querySelector('#bfCensorRow');
    if (cr) {
      var con = ls('bfCensor') !== '0';
      cr.innerHTML = '<div class="bf-opt' + (con ? ' on' : '') + '" data-v="1">' + T2('censorOn', 'Мат под звёздочки') + '</div>'
        + '<div class="bf-opt' + (!con ? ' on' : '') + '" data-v="0">' + T2('censorOff', 'Показывать как есть') + '</div>';
      Array.prototype.forEach.call(cr.querySelectorAll('.bf-opt'), function (el) {
        el.onclick = function () {
          ls('bfCensor', el.getAttribute('data-v'));
          if (window.BFProfanity) BFProfanity.set(el.getAttribute('data-v') === '1');
          drawGamePrefs();
        };
      });
    }
    // точный тик 120 Гц (идея «100 FPS render option for precise inputs»)
    var tr = box.querySelector('#bfTickRow');
    if (tr) {
      var cur = ls('bfTickRate') || '60';
      tr.innerHTML = '<div class="bf-opt' + (cur !== '120' ? ' on' : '') + '" data-v="60">' + T2('tick60', 'Обычный тик (60)') + '</div>'
        + '<div class="bf-opt' + (cur === '120' ? ' on' : '') + '" data-v="120">' + T2('tick120', 'Точный тик (120)') + '</div>';
      Array.prototype.forEach.call(tr.querySelectorAll('.bf-opt'), function (el) {
        el.onclick = function () { ls('bfTickRate', el.getAttribute('data-v')); drawGamePrefs(); };
      });
    }
    // призрак лучшего забега включён по умолчанию: '0' — выключен
    var gr = box.querySelector('#bfGhostRow');
    if (gr) {
      var gon = ls('bfGhost') !== '0';
      gr.innerHTML = '<div class="bf-opt' + (gon ? ' on' : '') + '" data-v="1">' + T2('ghostOn', 'Призрак лучшего забега') + '</div>'
        + '<div class="bf-opt' + (!gon ? ' on' : '') + '" data-v="0">' + T2('ghostOff', 'Без призрака') + '</div>';
      Array.prototype.forEach.call(gr.querySelectorAll('.bf-opt'), function (el) { el.onclick = function () { ls('bfGhost', el.getAttribute('data-v')); drawGamePrefs(); }; });
    }
    // мини-карта (#85): план уровня и точки игроков в углу экрана
    var mm = box.querySelector('#bfMinimapRow');
    if (mm) {
      var mon = ls('bfMinimap') !== '0';
      mm.innerHTML = '<div class="bf-opt' + (mon ? ' on' : '') + '" data-v="1">' + T2('minimapOn', 'Мини-карта в углу') + '</div>'
        + '<div class="bf-opt' + (!mon ? ' on' : '') + '" data-v="0">' + T2('minimapOff', 'Без мини-карты') + '</div>';
      Array.prototype.forEach.call(mm.querySelectorAll('.bf-opt'), function (el) { el.onclick = function () { ls('bfMinimap', el.getAttribute('data-v')); drawGamePrefs(); }; });
    }
    // без таймера (#1558): спрятать оставшееся время раунда
    var nt = box.querySelector('#bfNoTimerRow');
    if (nt) {
      var non = ls('bfNoTimer') === '1';
      nt.innerHTML = '<div class="bf-opt' + (!non ? ' on' : '') + '" data-v="0">' + T2('timerShow', 'Показывать таймер') + '</div>'
        + '<div class="bf-opt' + (non ? ' on' : '') + '" data-v="1">' + T2('timerHide', 'Без таймера') + '</div>';
      Array.prototype.forEach.call(nt.querySelectorAll('.bf-opt'), function (el) { el.onclick = function () { ls('bfNoTimer', el.getAttribute('data-v')); drawGamePrefs(); }; });
    }
    // сезонная тема (#1529/#1712): зимний акцент и снег в декабре, тыквенный — в конце октября
    var sn = box.querySelector('#bfSeasonRow');
    if (sn) {
      var son = ls('bfSeason') !== '0';
      sn.innerHTML = '<div class="bf-opt' + (son ? ' on' : '') + '" data-v="1">' + T2('seasonOn', 'Сезонная тема') + '</div>'
        + '<div class="bf-opt' + (!son ? ' on' : '') + '" data-v="0">' + T2('seasonOff', 'Без сезона') + '</div>';
      Array.prototype.forEach.call(sn.querySelectorAll('.bf-opt'), function (el) {
        el.onclick = function () {
          ls('bfSeason', el.getAttribute('data-v'));
          drawGamePrefs();
          // перекрасить сразу: с текущим режимом и (если были) цветами игрока
          if (window.BFTheme && window.BFTheme.apply && window.BFTheme.state)
            window.BFTheme.apply(window.BFTheme.state.mode, window.BFTheme.state.colors);
        };
      });
    }
    toggleRow('#bfPadSideRow', 'bfPadSwap', T2('padRight', 'Прыжок справа'), T2('padLeft', 'Прыжок слева'));
    var pz = box.querySelector('#bfPadSizeRow');
    if (pz) {
      var cur = ls('bfPadSize') || 'm';
      pz.innerHTML = [['s', T2('padS', 'Кнопки меньше')], ['m', T2('padM', 'Обычные')], ['l', T2('padL', 'Кнопки больше')]].map(function (o) {
        return '<div class="bf-opt' + (cur === o[0] ? ' on' : '') + '" data-v="' + o[0] + '">' + o[1] + '</div>';
      }).join('');
      Array.prototype.forEach.call(pz.querySelectorAll('.bf-opt'), function (el) { el.onclick = function () { ls('bfPadSize', el.getAttribute('data-v')); drawGamePrefs(); }; });
    }
    // скрытые и заглушённые игроки (идея «список игнора в профиле»): вернуть одним нажатием
    var ig = box.querySelector('#bfIgnoreRow');
    if (ig) {
      var getL = function (k) { try { return JSON.parse(ls(k) || '[]') || []; } catch (e) { return []; } };
      var mu = getL('bfMutedPlayers'), hi = getL('bfHiddenPlayers');
      var all = [];
      mu.forEach(function (n) { all.push({ n: n, k: 'bfMutedPlayers', t: T2('igMuted', 'заглушён') }); });
      hi.forEach(function (n) { all.push({ n: n, k: 'bfHiddenPlayers', t: T2('igHidden', 'скрыт') }); });
      ig.innerHTML = all.length ? all.map(function (x, i) {
        return '<div class="bf-opt" data-ig="' + i + '">' + escapeHtml(x.n) + ' · ' + x.t + ' &times;</div>';
      }).join('') : '<div class="bf-h">' + T2('igEmpty', 'Никого не скрыто и не заглушено.') + '</div>';
      Array.prototype.forEach.call(ig.querySelectorAll('[data-ig]'), function (el) {
        el.onclick = function () {
          var x = all[+el.getAttribute('data-ig')], l = getL(x.k).filter(function (n) { return String(n).toLowerCase() !== String(x.n).toLowerCase(); });
          ls(x.k, JSON.stringify(l)); drawGamePrefs();
        };
      });
    }
    var row = box.querySelector('#bfKeyRow');
    if (!row) return;
    var keys = {};
    try { keys = JSON.parse(ls('bfKeys') || '{}') || {}; } catch (e) { keys = {}; }
    var acts = [['l', T2('keyLeft', 'Влево')], ['r', T2('keyRight', 'Вправо')], ['u', T2('keyJump', 'Прыжок')], ['dn', T2('keyDown', 'Вниз')]];
    var nice = function (c) { return c ? c.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Arrow/, '') : '—'; };
    row.innerHTML = acts.map(function (a) {
      return '<div class="bf-opt" data-k="' + a[0] + '">' + a[1] + ': <b>' + nice(keys[a[0]]) + '</b></div>';
    }).join('') + '<div class="bf-opt" data-reset="1">' + T2('keyReset', 'Сбросить') + '</div>';
    var els = row.querySelectorAll('.bf-opt');
    for (var i = 0; i < els.length; i++) els[i].onclick = function () {
      var el = this;
      if (el.getAttribute('data-reset')) { ls('bfKeys', null); drawGamePrefs(); return; }
      el.innerHTML = T2('keyPress', 'Нажми клавишу…');
      var on = function (e) {
        e.preventDefault(); e.stopPropagation();
        document.removeEventListener('keydown', on, true);
        if (e.code !== 'Escape') { keys[el.getAttribute('data-k')] = e.code; ls('bfKeys', JSON.stringify(keys)); }
        drawGamePrefs();
      };
      document.addEventListener('keydown', on, true);
    };
  }

  // ---------- привязка Discord ----------
  function drawDiscordLink() {
    var holder = box.querySelector('#bfDiscordBox');
    if (!holder) return;
    get('/getMySettings', function (r) {
      var dname = r && r.data && r.data.discordName;
      if (dname) {
        holder.innerHTML = '<div class="bf-h">Discord: ' + escapeHtml(dname) + ' — you can sign in with it.</div>';
        return;
      }
      if (window.BFOfflineServer && BFOfflineServer.acc && BFOfflineServer.acc()) { holder.innerHTML = ''; return; }   // в песочнице Discord нет
      holder.innerHTML = '<div class="bf-b" id="bfLinkDiscord">Link Discord</div>';
      holder.querySelector('#bfLinkDiscord').onclick = function () { location.href = '/auth/discord'; };
    });
  }

  // ---------- настройки аккаунта ----------
  function settings(name) {
    var T = function (k, f) {
      return (window.I18N && I18N.t(k) !== k) ? I18N.t(k) : (f || k);
    };

    open('<div class="bf-x">X</div>'
       + '<div class="bf-t">' + T('settings', 'Настройки') + '</div>'
       + '<div style="text-align:center;font-size:13px;color:var(--muted,#595959);margin-bottom:4px">' + name + '</div>'
       + '<div class="bf-b" id="bfProfile">' + T('viewProfile', 'Мой профиль') + '</div>'
       + '<div class="bf-b ghost2" id="bfLogoutAll" style="border-color:#dc2626;color:#dc2626">'
       +   T('logoutAll', 'Выйти на всех устройствах') + '</div>'
       + '<div id="bfDiscordBox"></div>'
       + '<div id="bfOwner"></div>'
       + '<div class="bf-sec">' + T('themes', 'Темы') + '</div>'
       + '<div id="bfThemeBox"></div>'
       + '<div class="bf-sec">' + T('language', 'Язык') + '</div>'
       + '<div class="bf-row" id="bfLangRow"></div>'
       + '<div class="bf-sec">' + T('changeFont', 'Шрифт') + '</div>'
       + '<div class="bf-h">' + T('fontHint', 'Шрифт интерфейса: один из четырёх шрифтов сразу для всех меню.') + '</div>'
       + '<div class="bf-row" id="bfFontRow" style="flex-wrap:wrap"></div>'
       + '<div class="bf-sec">' + T('chatSection', 'Чат') + '</div>'
       + '<div class="bf-h">' + T('chatHint',
           'Скрывает у тебя Messages (пункт меню и значок непрочитанного) и чужие '
         + 'реплики в игровом чате. Свои сообщения отправлять по-прежнему можно.') + '</div>'
       + '<div class="bf-row" id="bfChatRow"></div>'
       + '<div class="bf-h">' + T('bubbleHint', 'Как выглядят реплики над головами в игре (видишь только ты).') + '</div>'
       + '<div class="bf-row" id="bfBubbleRow"></div>'
       + '<div class="bf-h">' + T('censorHint', 'Мат в чужих репликах заменяется звёздочками. Свои сообщения отправляются как написаны.') + '</div>'
       + '<div class="bf-row" id="bfCensorRow"></div>'
       + '<div class="bf-sec">' + T('gameSection', 'Игра') + '</div>'
       + '<div class="bf-row" id="bfFxRow"></div>'
       + '<div class="bf-row" id="bfCbRow"></div>'
       + '<div class="bf-row" id="bfGhostRow"></div>'
       + '<div class="bf-row" id="bfMinimapRow"></div>'
       + '<div class="bf-row" id="bfNoTimerRow"></div>'
       + '<div class="bf-row" id="bfSeasonRow"></div>'
       + '<div class="bf-h">' + T('tickHint', 'Точный тик удваивает частоту физики (120 вместо 60 шагов в секунду) — движения чуть точнее, нагрузка чуть выше.') + '</div>'
       + '<div class="bf-row" id="bfTickRow"></div>'
       + '<div class="bf-h">' + T('padHint', 'Кнопки на телефоне: где прыжок и какого размера кнопки.') + '</div>'
       + '<div class="bf-row" id="bfPadSideRow"></div>'
       + '<div class="bf-row" id="bfPadSizeRow"></div>'
       + '<div class="bf-h">' + T('keysHint', 'Свои клавиши — вдобавок к стрелкам и WASD. Нажми на действие, потом на клавишу.') + '</div>'
       + '<div class="bf-row" id="bfKeyRow" style="flex-wrap:wrap"></div>'
       + '<div class="bf-sec">' + T('ignoreSection', 'Скрытые и заглушённые игроки') + '</div>'
       + '<div class="bf-row" id="bfIgnoreRow" style="flex-wrap:wrap"></div>'
       + '<div class="bf-sec">' + T('promoSection', 'Промокод') + '</div>'
       + '<div class="bf-row"><input id="bfPromo" maxlength="24" placeholder="CODE" style="flex:1;min-width:0;padding:8px 10px;border-radius:0;border:1px solid var(--line,#000000);text-transform:uppercase">'
       + '<div class="bf-opt" id="bfPromoGo">' + T('promoRedeem', 'Активировать') + '</div></div>'
       + '<div class="bf-h" id="bfPromoMsg"></div>');
    drawBubblePref();
    drawGamePrefs();
    box.querySelector('#bfPromoGo').onclick = function () {
      var m = box.querySelector('#bfPromoMsg');
      post('/promo/redeem', { code: box.querySelector('#bfPromo').value }, function (r) {
        m.style.color = r && r.status === 'success' ? '#000000' : '#595959';
        m.textContent = (r && r.message) || '';
      });
    };
    drawTheme();
    drawLang(name);
    if (window.BFFONT) BFFONT.chips(box.querySelector('#bfFontRow'));
    drawChatPref();
    drawDiscordLink();
    box.querySelector('#bfProfile').onclick = function () {
      location.href = BASE + 'users?name=' + encodeURIComponent(name);
    };
    box.querySelector('#bfLogoutAll').onclick = function () {
      post('/logOutAll', {}, function () { location.reload(); });
    };

    // панель владельца живёт в owner.js, а этот файл сервер отдаёт
    // только самому владельцу — у остальных её кода нет вообще
    if (typeof window.bfOwnerPanel === 'function') {
      get('/owner/accounts', function (r) {
        if (!r || r.status !== 'success') return;
        window.bfOwnerPanel(box.querySelector('#bfOwner'), r.linked || [], { post: post, get: get });
      });
    }
  }

  // ---------- шапка ----------
  var wired = false;
  function wire() {
    var icon = document.querySelector('.profile-icon');
    var menu = document.querySelector('.profile-menu');
    if (!icon || !menu) return false;

    // если кнопки входа нет в разметке — создаём
    var signIn = document.querySelector('.auth-buttons');
    if (!signIn) {
      signIn = document.createElement('div');
      signIn.className = 'auth-buttons';
      signIn.textContent = 'Sign in';
      signIn.style.cssText = 'float:right;padding:14px 16px;text-align:center;color:#000;cursor:pointer';
      (icon.parentNode || document.body).appendChild(signIn);
    }
    if (wired) return true;
    wired = true;

    // забираем управление у встроенных обработчиков
    var fresh = signIn.cloneNode(true);
    signIn.parentNode.replaceChild(fresh, signIn);
    signIn = fresh;
    signIn.style.cursor = 'pointer';
    signIn.onclick = function (e) { e.stopPropagation(); screenChoice(); };

    var freshIcon = icon.cloneNode(true);
    icon.parentNode.replaceChild(freshIcon, icon);
    icon = freshIcon;
    icon.style.cursor = 'pointer';
    icon.onclick = function (e) {
      e.stopPropagation();
      menu.style.display = (menu.style.display === 'block') ? 'none' : 'block';
    };
    document.addEventListener('click', function () { menu.style.display = 'none'; });

    refresh(signIn, icon, menu);
    return true;
  }

  function refresh(signIn, icon, menu) {
    get('/iSigned', function (r) {
      var d = (r && r.data) || { guest: true };
      if (d.guest) {
        signIn.style.display = 'inherit';
        icon.style.display = 'none';
        return;
      }
      signIn.style.display = 'none';
      icon.style.display = 'inherit';
      get('/getAvatar?name=' + encodeURIComponent(d.name), function (a) {
        var img = icon.querySelector('.profile-image');
        // картинок avatar/N.png на сайте нет — до отрисовки скина (skinAvatar.js) пустой кадр, а не битая картинка
        if (img) img.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
      });
      var items = menu.querySelectorAll('.menu-item');
      if (items[0]) {
        items[0].style.cursor = 'pointer';
        items[0].onclick = function () { location.href = BASE + 'users?name=' + encodeURIComponent(d.name); };
      }
      if (items[1]) {
        items[1].style.cursor = 'pointer';
        items[1].onclick = function () { settings(d.name); };
      }
      if (items[2]) {
        items[2].style.cursor = 'pointer';
        items[2].onclick = function () { post('/logOut', {}, function () { location.reload(); }); };
      }
      // отмечаемся живым
      post('/setLastSeenDate', {}, function () {});
      setInterval(function () { post('/setLastSeenDate', {}, function () {}); }, 20000);
    });
  }

  // шапка на игровых страницах появляется не сразу — ждём её
  var tries = 0;
  var timer = setInterval(function () {
    if (wire() || ++tries > 60) clearInterval(timer);
  }, 100);
  if (document.readyState !== 'loading') wire();
  else document.addEventListener('DOMContentLoaded', wire);

  // возврат с /auth/discord/callback: ?authSignup=discord — новый человек,
  // спрашиваем ник; ?linked=discord — свой аккаунт уже привязан, просто
  // убираем метку из адресной строки
  (function () {
    var qs = new URLSearchParams(location.search);
    if (!qs.has('authSignup') && !qs.has('linked')) return;
    var needsName = qs.get('authSignup') === 'discord';
    qs.delete('authSignup'); qs.delete('linked');
    var clean = location.pathname + (qs.toString() ? '?' + qs.toString() : '');
    history.replaceState(null, '', clean);
    if (needsName) screenPickNameDiscord();
  })();

  // единая шапка (shell.js) открывает эти окна сама
  window.bfOpenAuth = screenChoice;
  window.bfOpenSettings = function () {
    get('/getMyName', function (name) {
      if (name) settings(name); else screenChoice();
    });
  };
  /* Тот же попап (затемнение + окно по центру), что у входа/настроек, —
     наружу для других страниц, которым нужно своё окно в том же виде
     (см. смену ника на avatar.html), без копирования разметки/стилей. */
  window.bfOpenModal = open;
})();

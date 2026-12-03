/* ============ Музыка меню (#1479 «menu music») ============
   Лёгкая генеративная мелодия на WebAudio — играет на главной странице
   по клику на кнопку-нотку в углу. sound.js не трогаем: это отдельный
   модуль, как noteblocks.js. Настройка живёт в localStorage bfMenuMusic:
   '1' — после включения играет и на следующих страницах (кнопка показывает
   состояние), '0' — выключена. В редакторе и игре не звучит — там своя
   атмосфера и ноты. */
(function () {
  if (document.documentElement.getAttribute('data-page') === 'editor') return;
  if (/\/?game(\.html)?/i.test(location.pathname)) return;

  var ctx = null, timer = null, on = false;
  var SEQ = [0, 7, 12, 7, 3, 10, 15, 10, 5, 12, 17, 12];   // полутона от C4 — мягкая петля
  var step = 0, base = 261.63;

  function ensureCtx() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function note(at, freq, dur, gain) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain || 0.05, at + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(at); o.stop(at + dur + 0.05);
  }

  function tick() {
    if (!ctx || !on) return;
    var at = ctx.currentTime + 0.02;
    var semi = SEQ[step % SEQ.length];
    note(at, base * Math.pow(2, semi / 12), 1.5, 0.045);
    if (step % 4 === 0) note(at, base * Math.pow(2, (semi - 12) / 12), 2.4, 0.03);   // бас через такт
    step++;
  }

  function start() {
    if (!ensureCtx()) return;
    on = true;
    try { localStorage.setItem('bfMenuMusic', '1'); } catch (e) {}
    tick();
    timer = setInterval(tick, 720);
    btnState();
  }
  function stop() {
    on = false;
    try { localStorage.setItem('bfMenuMusic', '0'); } catch (e) {}
    if (timer) { clearInterval(timer); timer = null; }
    btnState();
  }

  var btn = null;
  function btnState() {
    if (!btn) return;
    btn.classList.toggle('on', on);
    btn.setAttribute('data-tip', on ? 'Музыка меню: включена' : 'Музыка меню: выключена');
    btn.title = btn.getAttribute('data-tip');
  }

  function boot() {
    try { on = localStorage.getItem('bfMenuMusic') === '1'; } catch (e) {}
    btn = document.createElement('div');
    btn.id = 'bfMenuMusic';
    btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v11"/><circle cx="7" cy="18" r="2.4"/><circle cx="17" cy="15" r="2.4"/></svg>';
    btn.style.cssText = 'position:fixed;left:14px;bottom:14px;z-index:60;width:38px;height:38px;border-radius:11px;'
      + 'display:flex;align-items:center;justify-content:center;cursor:pointer;'
      + 'background:rgba(255,255,255,.9);border:1px solid rgba(15,23,42,.14);box-shadow:0 6px 16px -8px rgba(15,23,42,.4)';
    btn.querySelector('svg').setAttribute('fill', 'none');
    btn.querySelector('svg').setAttribute('stroke', 'currentColor');
    btn.querySelector('svg').setAttribute('stroke-width', '1.7');
    btn.querySelector('svg').style.cssText = 'width:19px;height:19px;pointer-events:none';
    btn.addEventListener('click', function () { on ? stop() : start(); });
    document.body.appendChild(btn);
    btnState();
    // включённая ранее музыка стартует после первого клика/клавиши — браузеры
    // без жеста пользователя звук не запускают
    if (on) {
      var kick = function () {
        document.removeEventListener('pointerdown', kick, true);
        document.removeEventListener('keydown', kick, true);
        if (on) start();
      };
      document.addEventListener('pointerdown', kick, true);
      document.addEventListener('keydown', kick, true);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

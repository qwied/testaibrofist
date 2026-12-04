/* AIBrofist — «Change font» (идея с фото главного экрана: окно входа с
   выпадающим списком шрифтов). На старом brofist.io в этом окне были ровно
   четыре шрифта: Candara, Arial Black, Arial, Calibri — повторяем тот же набор.
   Полностью браузерная механика: сервер не нужен, выбор живёт в localStorage
   и применяется ко всему интерфейсу сразу (включая песочницу без сервера). */
(function () {
  'use strict';
  if (window.BFFONT) return;

  var KEY = 'bfFont';

  /* Порядок пунктов — как в выпадающем списке на фото. У каждого шрифта
     своя цепочка подстановок: если шрифта нет в системе (например, на
     телефоне или в Linux), интерфейс берёт ближайший похожий и никогда
     не разваливается на системный дефолт. */
  var FONTS = [
    { id: 'arialblack', label: 'Arial Black',
      css: "'Arial Black','Arial Bold',Gadget,'Segoe UI',sans-serif" },
    { id: 'arial',      label: 'Arial',
      css: "Arial,Helvetica,'Liberation Sans',sans-serif" },
    { id: 'calibri',    label: 'Calibri',
      css: "Calibri,Carlito,'Segoe UI',Optima,sans-serif" },
    { id: 'candara',    label: 'Candara',
      css: "Candara,Corbel,'Segoe UI','Trebuchet MS',sans-serif" }
  ];

  function byId(id) {
    for (var i = 0; i < FONTS.length; i++) if (FONTS[i].id === id) return FONTS[i];
    return null;
  }

  function get() {
    var v = null;
    try { v = localStorage.getItem(KEY); } catch (e) {}
    return byId(v) ? v : '';
  }

  /* Один <style> на страницу: правило с !important перекрывает и
     инлайн-стили панелей (в коде игры много font:...sans-serif), и
     чужие селекторы. Canvas и SVG-иконки не трогаем — рисунки и значки
     не должны зависеть от выбранного шрифта; pre/code оставляем моно —
     так читаются логи. */
  var styleEl = null;
  function apply(id) {
    var f = byId(id);
    var root = document.documentElement;
    if (!f) {
      if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
      styleEl = null;
      root.style.removeProperty('--bf-font');
      root.classList.remove('bfFontOn');
      return;
    }
    root.style.setProperty('--bf-font', f.css);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'bfFontStyle';
      document.head.appendChild(styleEl);
    }
    /* Двухступенчато: сначала обычные текстовые элементы, затем всё то,
       что рисуют скрипты строками (панели игры, окна аккаунта) — они
       ставят шрифт инлайново, поэтому нужна именно форма с !important. */
    styleEl.textContent =
      '.bfFontOn body,.bfFontOn input,.bfFontOn select,.bfFontOn textarea,.bfFontOn button'
      + '{font-family:var(--bf-font)!important}'
      + '.bfFontOn body *:not(canvas):not(svg):not(pre):not(code):not(pre *):not(code *)'
      + '{font-family:var(--bf-font)!important}';
    root.classList.add('bfFontOn');
  }

  function set(id, silent) {
    if (!byId(id)) id = '';
    try {
      if (id) localStorage.setItem(KEY, id);
      else localStorage.removeItem(KEY);
    } catch (e) {}
    apply(id);
    if (!silent) window.dispatchEvent(new CustomEvent('bf-font', { detail: { font: id } }));
  }

  /* Кнопки-переключатели: одинаковые чипы в стиле .bf-opt. Подпись каждого
     пункта рисуется его собственным шрифтом — видно ещё до выбора. */
  function chips(row, current) {
    if (!row) return;
    var cur = current || get();
    var html = '';
    for (var i = 0; i < FONTS.length; i++) {
      var f = FONTS[i];
      html += '<div class="bf-opt' + (f.id === cur ? ' on' : '') + '" data-f="' + f.id + '" style="font-family:' + f.css + '">' + f.label + '</div>';
    }
    row.innerHTML = html;
    var opts = row.querySelectorAll('.bf-opt');
    for (var j = 0; j < opts.length; j++) {
      opts[j].onclick = function () { set(this.getAttribute('data-f')); };
    }
  }

  /* Выпадающий список для окна входа (как на фото): пункты те же четыре. */
  function selectEl(id) {
    var sel = document.createElement('select');
    sel.className = 'bfInput';
    sel.id = id || 'bfFontSelect';
    for (var i = 0; i < FONTS.length; i++) {
      var o = document.createElement('option');
      o.value = FONTS[i].id;
      o.textContent = FONTS[i].label;
      o.style.fontFamily = FONTS[i].css;
      sel.appendChild(o);
    }
    var cur = get();
    sel.value = cur || 'arial';
    sel.style.fontFamily = (byId(cur) || FONTS[1]).css;
    sel.addEventListener('change', function () { set(sel.value); });
    window.addEventListener('bf-font', function (e) {
      sel.value = e.detail.font || 'arial';
      sel.style.fontFamily = (byId(e.detail.font) || FONTS[1]).css;
    });
    return sel;
  }

  window.BFFONT = { FONTS: FONTS, get: get, set: set, chips: chips, selectEl: selectEl };

  function boot() { apply(get()); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

/* Волна 36 — страница Skins Browser (идеи 13.03.2025 и 19.03.2025 «Return
   Skin Browser and Skin Editor» + присланное окно «Skin uploading is
   temporarily disabled, try again later»). Загрузку скинов владелец выключил
   (модерация картинок), и пункт меню вёл на 404. Теперь страница существует:
   вежливая плашка в стиле сайта с кнопкой OK и ссылками на встроенные образы.
   Проверяются:
     1. skinsBrowser.html существует: плашка sbDisabled, кнопка OK, ссылки
        Avatar/Shop, все скрипты страницы парсятся
     2. i18n: ключи sbDisabled/sbText/sbOk/sbAlt в EN и RU
     3. server.js: skinsBrowser в списке чистых адресов
     4. nav.js и topnav.js ведут на skinsBrowser.html
     5. Живой сервер: /skinsBrowser отвечает 200, /skinsBrowser.html — 301
   Сетевая часть — на живом сервере (PORT из env, по умолчанию 3210). */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

let pass = 0, fail = 0;
const ok = (m, c, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m, x === undefined ? '' : x); };
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

function get(port, p, cb) {
  http.get({ host: '127.0.0.1', port: port, path: p }, res => {
    let b = '';
    res.on('data', d => { b += d; });
    res.on('end', () => cb(res.statusCode, b, res.headers));
  }).on('error', () => cb(0, '', {}));
}

(async () => {
  console.log('1. skinsBrowser.html:');
  {
    const exists = fs.existsSync(path.join(__dirname, 'skinsBrowser.html'));
    ok('страница существует (раньше пункт меню вёл на 404)', exists);
    if (exists) {
      const sb = read('skinsBrowser.html');
      ok('плашка «Skin uploading is temporarily disabled»', sb.includes('data-i18n="sbDisabled"') && sb.includes('Skin uploading is temporarily disabled'));
      ok('кнопка OK и ссылки на Avatar/Shop', sb.includes('data-i18n="sbOk"') && sb.includes('href="avatar"') && sb.includes('href="shop"'));
      ok('оболочка сайта: shell.js и i18n.js подключены', sb.includes('shell.js?v=') && sb.includes('i18n.js?v='));
      const bad = [];
      const m = sb.match(/<script[^>]*>([\s\S]*?)<\/script>/g) || [];
      for (const s of m) {
        const body = s.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '');
        if (!body.trim()) continue;
        try { new Function(body); } catch (e) { bad.push(e.message.slice(0, 90)); }
      }
      ok('inline-скрипты парсятся', bad.length === 0, bad.join('; '));
    }
  }

  console.log('2. i18n.js:');
  {
    const i18n = read('i18n.js');
    const ruAt = i18n.indexOf('var RU = {');
    ['sbDisabled', 'sbText', 'sbOk', 'sbAlt'].forEach(k => {
      ok('ключ ' + k + ' в EN и RU', i18n.indexOf(k + ':') !== -1 && i18n.indexOf(k + ':', ruAt) !== -1);
    });
  }

  console.log('3. Маршруты и меню:');
  {
    const sv = read('server.js');
    ok('skinsBrowser в чистых адресах сервера', sv.includes("'servers', 'skinsBrowser', 'story'"));
    const nav = read('nav.js'), tn = read('topnav.js');
    ok('nav.js ведёт на skinsBrowser.html', nav.includes("'skinsBrowser.html'"));
    ok('topnav.js ведёт на skinsBrowser.html', tn.includes("'skinsBrowser.html'"));
  }

  console.log('4. Живой сервер:');
  await new Promise(res => {
    const PORT = Number(process.env.PORT) || 3210;
    get(PORT, '/skinsBrowser', (c, b) => {
      ok('чистый адрес /skinsBrowser отвечает 200', c === 200, c);
      ok('страница отдаёт плашку про отключение', b.indexOf('sbDisabled') !== -1);
      get(PORT, '/skinsBrowser.html', (c2) => {
        ok('прямая ссылка .html уводит 301 на чистый адрес', c2 === 301, c2);
        res();
      });
    });
  });

  console.log('');
  console.log('Итого: ' + pass + ' ok, ' + fail + ' fail');
  if (fail) process.exit(1);
})();

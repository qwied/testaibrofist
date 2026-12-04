/* Волна 35 — вход по нику и паролю (идеи 20.02.2024 «Add "Show password"
   next to the password entry line» и 15.01.2024 «change the "Sign in" to
   "Log in"»). Проверяются:
     1. account.js: кнопка «Name & Password» на экране выбора, форма
        screenUserPass с логином и паролем, кнопка-глаз «показать пароль»
        (SVG, без эмодзи), отправка /signIn и /signUp
     2. i18n: ключи showPass/hidePass в EN и RU, signin = "Log in"
     3. shell.js: запасные подписи «Log in»
     4. offlineServer.js: PASSWORD_AUTH=1 — форма работает на тестовом сайте
        без сервера
     5. Живой сервер (PASSWORD_AUTH=1): регистрация по /signUp, отказ на
        неверный пароль, вход по /signIn
   Сетевая часть — на живом сервере (PORT из env, по умолчанию 3210). */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

let pass = 0, fail = 0;
const ok = (m, c, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m, x === undefined ? '' : x); };
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

function post(port, p, body, cb) {
  const data = JSON.stringify(body);
  const req = http.request({ host: '127.0.0.1', port: port, path: p, method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), 'CF-Connecting-IP': '203.0.113.9' } }, res => {
    let b = '';
    res.on('data', d => { b += d; });
    res.on('end', () => cb(res.statusCode, b, res.headers));
  });
  req.on('error', () => cb(0, '', {}));
  req.write(data); req.end();
}

(async () => {
  console.log('1. account.js — форма входа:');
  {
    const a = read('account.js');
    ok('на экране выбора есть «Name & Password»', a.includes('id="bfUserPass"') && a.includes('Name &amp; Password'));
    ok('screenUserPass с логином и паролем', a.includes('function screenUserPass()') && a.includes('id="bfPass"') && a.includes('type="password"'));
    ok('кнопка-глаз «показать пароль» (SVG)', a.includes('id="bfEye"') && a.includes('viewBox="0 0 24 24"') && a.includes("pin.type = shown ? 'text' : 'password'"));
    ok('вход и регистрация уходят на /signIn и /signUp', a.includes("go('/signIn'") && a.includes("go('/signUp'"));
    ok('ошибка сервера показывается в форме', a.includes('#bfErr').toString() && a.includes('r.message'));
    ok('заголовки экранов «Log in», без «Sign in»', a.includes('<div class="bf-t">Log in</div>') && !a.includes('>Sign in<'));
  }

  console.log('2. i18n и shell.js:');
  {
    const i18n = read('i18n.js');
    const ruAt = i18n.indexOf('var RU = {');
    ok('showPass/hidePass в EN', i18n.indexOf("showPass: \"Show password\"") !== -1 && i18n.indexOf("hidePass: \"Hide password\"") !== -1);
    ok('showPass/hidePass в RU', i18n.indexOf("showPass: \"Показать пароль\"", ruAt) !== -1 && i18n.indexOf("hidePass: \"Скрыть пароль\"", ruAt) !== -1);
    ok('signin теперь «Log in»', i18n.includes('signin: "Log in"'));
    const sh = read('shell.js');
    ok('shell.js подписи «Log in»', sh.includes("T('signin', 'Log in')") && !sh.includes("T('signin', 'Sign in')"));
  }

  console.log('3. offlineServer.js — парольный вход в песочнице:');
  {
    const osrc = read('offlineServer.js');
    ok("PASSWORD_AUTH=1 в окружении песочницы", osrc.includes("PASSWORD_AUTH: '1'"));
  }

  console.log('4. Живой сервер (PASSWORD_AUTH=1):');
  await new Promise(res => {
    const PORT = Number(process.env.PORT) || 3210;
    const name = 'Wave35Bro';
    post(PORT, '/signUp', { name: name, password: 'Str0ngPass!1' }, (c, b) => {
      let d = {}; try { d = JSON.parse(b); } catch (e) {}
      ok('регистрация по нику и паролю', c === 200 && d.status === 'success', (d.message || b).slice(0, 60));
      post(PORT, '/signIn', { username: name, password: 'wrong' }, (c2, b2) => {
        let d2 = {}; try { d2 = JSON.parse(b2); } catch (e) {}
        ok('неверный пароль отклонён', d2.status === 'error', (d2.message || '').slice(0, 40));
        post(PORT, '/signIn', { username: name, password: 'Str0ngPass!1' }, (c3, b3) => {
          let d3 = {}; try { d3 = JSON.parse(b3); } catch (e) {}
          ok('верный пароль пускает в аккаунт', d3.status === 'success', (d3.message || '').slice(0, 40));
          res();
        });
      });
    });
  });

  console.log('');
  console.log('Итого: ' + pass + ' ok, ' + fail + ' fail');
  if (fail) process.exit(1);
})();

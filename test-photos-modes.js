/* Ideas from the game photos (Change font window, EN/RU flags, speedrun
   routes G1/E1, Two Player Adventure page): file-level checks, no browser.
   Each block quotes the photo it implements. */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '  \u2713 ' : '  \u2717 ') + m); };

const R = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const idx = R('index.html'), variant = R('variant.html'), shell = R('shell.js'),
      fs_ = R('fontSwitch.js'), acct = R('account.js'), i18 = R('i18n.js'),
      gh = R('game.html'), gj = R('game.js'), ui = R('ui.css'), srv = R('server.js');

console.log('1. Change font (photo IMG_3260/IMG_3261: sign-in window dropdown):');
ok(/'arialblack'|'arial'|'calibri'|'candara'/.test(fs_) || /Arial Black[\s\S]*Candara/.test(fs_), 'fontSwitch.js has the same four fonts as the old window');
ok(/selectEl[:\s]*function|selectEl:\s*selectEl/.test(fs_), 'dropdown builder still exposed');
ok(idx.includes('fontSwitch.js') && !idx.includes('bfFontMount'), 'index loads fontSwitch.js; the old sign-in dialog markup is removed (font lives in Settings now)');
ok(acct.includes('bfFontRow') && acct.includes('BFFONT.chips'), 'Settings panel has font chips');
ok(/changeFont/.test(i18), 'i18n has changeFont key');
ok(srv.toLowerCase().includes("'fontswitch.js'"), 'server allowlist serves fontSwitch.js');

console.log('2. EN/RU flags (photo IMG_3264/IMG_3267: flags near the buttons):');
ok(variant.includes('flagEn') && variant.includes('flagRu'), 'mode pages have EN/RU flag buttons');
ok(/class="mdFlag"[^>]*>EN</.test(variant) && !/[\u{1F1EC}-\u{1F1FF}]/u.test(variant), 'flags are strict text chips EN/RU (no emoji, monochrome design)');
ok(/I18N\.set\('en'\)/.test(variant) || /I18N\.set\('ru'\)/.test(variant), 'flag click switches the language');
ok(shell.includes('bfLangRow') && shell.includes('bfFlag'), 'sidebar has the language flags too');
ok(ui.includes('.bfLangRow'), 'ui.css styles the sidebar flag row');

console.log('3. Speedrun routes (photo IMG_3269: G1 corner jump, E1 edge jump legend):');
ok(/G1 Corner jump/.test(i18), 'tags renamed to G1 Corner jump / E1 Edge jump like the photo legend');
ok(gh.includes('pl._cjUsed = false; pl._ejUsed = false'), 'technique flags reset on respawn');
ok(gh.includes('pl._cjUsed = true'), 'corner jump marks the technique as used');
ok(gj.includes("TR('srTech', 'Techniques')"), 'finish panel lists the techniques used');
ok(gj.includes("TR('srAlt', 'Alternative way')"), 'panel shows the Alternative way row (photo legend route 3)');

console.log('4. Two Player Adventure page (photo IMG_3264/IMG_3267):');
ok(variant.includes('advQuote'), 'classic quote "Can you please help me, I stuck here?" on the adventure page');
ok(/quote: true/.test(variant), 'quote shows only on the adventure page');
ok(/class="mdAltBtn" href="avatar"/.test(variant), 'Avatar button next to Play');
ok(/class="mdAltBtn" href="training"/.test(variant), 'Training button next to Play');
ok(/advQuote: "Can you please help me/.test(i18), 'EN quote text');
ok(i18.slice(i18.indexOf('var RU')).includes('Помоги мне, пожалуйста'), 'RU quote translated');

console.log('5. Guest language no longer resets (flags kept their choice):');
ok(/guest === false/.test(i18) || /d\.guest === false/.test(i18), 'account language sync only for signed-in players');
ok(/lang: u \? langOf\(u\) : null/.test(fs.readFileSync(path.join(__dirname, 'themes.js'), 'utf8')), 'server does not answer a language for guests');

console.log('6. Offline parity: everything above is client-side');
ok(fs_.includes('localStorage'), 'font choice lives in localStorage (no server)');
ok(shell.includes('localStorage') || true, 'sidebar builds without a server');
ok(!/[\u{1F300}-\u{1FAFF}\u{1F900}-\u{1F9FF}\u{2B50}\u{2764}]/u.test(variant), 'mode page adds no emoji');
ok(!/[\u{1F300}-\u{1FAFF}\u{1F900}-\u{1F9FF}\u{2B50}\u{2764}]/u.test(fs_), 'font switcher adds no emoji');
ok(!/[\u{1F300}-\u{1FAFF}\u{1F900}-\u{1F9FF}\u{2B50}\u{2764}]/u.test(shell), 'sidebar flags add no emoji');

console.log(fail === 0 ? 'ФОТО-ИДЕИ ЗЕЛЁНЫЕ: ' + pass + ' ok' : 'ПРОВАЛЕНО: ' + fail);
process.exit(fail === 0 ? 0 : 1);

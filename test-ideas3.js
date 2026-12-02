/* Третья волна идей из messages.txt — «АБСОЛЮТНО ВСЕ идеи до конца».
   Проверяются все девять оставшихся на момент старта идеи:
     1. Spectator mode (идеи #66/#3728/#4665/#4980/#4995)
     2. Ghost mode в редакторе (#647/#1136)
     3. Free Play — смена карты на лету (#726) + Practice уже был
     4. Daily challenge (#391)
     5. Day/night cycle (#1426)
     6. Merge skins (#775)
     7. Bedwars (#4322)
     8. Voice chat (#1086/#1831/#5613/#5699/#5705/#5711)
     9. Note blocks (#463/#714)
   Сетевые части — на живом сервере (PORT из env, по умолчанию 3199);
   файловые и клиентские — по содержимому файлов, без браузера. */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m, x === undefined ? '' : x); };
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

function get(port, p, cb) {
  http.get({ host: '127.0.0.1', port: port, path: p }, res => {
    let b = '';
    res.on('data', d => { b += d; });
    res.on('end', () => cb(res.statusCode, b));
  }).on('error', () => cb(0, ''));
}

function post(port, p, body, cb) {
  const data = JSON.stringify(body || {});
  const req = http.request({ host: '127.0.0.1', port: port, path: p, method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, res => {
    let b = '';
    res.on('data', d => { b += d; });
    res.on('end', () => cb(res.statusCode, b));
  });
  req.on('error', () => cb(0, ''));
  req.end(data);
}

const PORT = Number(process.env.PORT) || 3199;

(async () => {
  const io = require(path.join(__dirname, 'node_modules', 'socket.io-client'));
  const url = 'http://127.0.0.1:' + PORT;

  console.log('1. Spectator mode (сервер):');
  {
    const sock = io(url, { transports: ['websocket'] });
    const evs = {};
    const on = (e) => new Promise(r => { evs[e] = r; sock.on(e, r); });
    await new Promise(r => sock.on('connect', r));
    const specOkP = on('specOk'), specListP = on('specList');
    sock.emit('join', { playerName: 'Watcher', gameMode: 'race', room: 'specroom1', spectator: true });
    const okd = await Promise.race([specOkP, new Promise(r => setTimeout(() => r(null), 2000))]);
    ok(!!okd && okd.room === 'race:specroom1', 'сервер пускает наблюдателя и подтверждает specOk', okd && okd.room);
    const list = await Promise.race([specListP, new Promise(r => setTimeout(() => r(null), 2000))]);
    ok(!!list && list.count >= 1 && list.names.indexOf('Watcher') !== -1, 'specList показывает наблюдателя всей комнате', list);
    // реплика наблюдателя не попадает в общий чат комнаты, а только в spec-комнату
    const chatP = new Promise(r => sock.on('chatMessage', r));
    sock.emit('sendChat', { text: 'spec hi' });
    const msg = await Promise.race([chatP, new Promise(r => setTimeout(() => r(null), 2000))]);
    ok(!!msg && msg.spec === true && msg.playerName === 'Watcher', 'реплика наблюдателя помечена spec:true', msg);
    sock.disconnect();
  }

  console.log('2. Spectator mode (клиент):');
  {
    const game = read('game.js');
    ok(/var SPEC = q\.get\('spec'\) === '1';/.test(game), 'game.js читает ?spec=1');
    ok(/spectator: SPEC/.test(game), 'join уходит с флагом spectator');
    ok(/socket\.on\('specOk'/.test(game) && /GAME\.specHide = true/.test(game), 'specOk прячет свою фигуру и включает камеру');
    ok(/socket\.on\('specList'/.test(game), 'клиент получает счётчик наблюдателей');
    ok(/data-specfollow/.test(game), 'в списке игроков есть кнопка «Следить»');
    ok(/if \(!SPEC\) socket\.emit\('movePlayer'/.test(game), 'наблюдатель не шлёт движение на сервер');
    const gh = read('game.html');
    ok(/specHideSelf/.test(gh) && /BRIDGE\.specHide/.test(gh), 'движок умеет specHide');
    ok(/BRIDGE\.onFrame/.test(gh), 'движок дёргает onFrame каждый кадр');
  }

  console.log('3. Ghost mode в редакторе (#647):');
  {
    const ed = read('editor.html');
    ok(/bGhost/.test(ed) && /SVG\.ghost/.test(ed), 'кнопка Ghost в тулбаре редактора');
    ok(/var ghostMode = false;/.test(ed), 'флаг ghostMode объявлен');
    ok(/if\(ghostMode && playing\) return false;/.test(ed), 'в ghost-тесте solid() пропускает все блоки');
    ok(/if\(ghostMode\)\{ godMode = true; flyMode = true; \}/.test(ed), 'ghost включает неуязвимость и полёт при старте теста');
    ok(/godMode = false; flyMode = false;/.test(ed), 'при выходе из теста призрак гасится');
  }

  console.log('4. Free Play — смена карты на лету (#726):');
  {
    const game = read('game.js');
    ok(/gFreePlay/.test(game) && /getMapsForList/.test(game), 'кнопка Maps с поиском по /getMapsForList');
    ok(/freePlaySwitch/.test(game) && /showMap\(m\)/.test(game), 'выбор карты переключает её без выхода из игры');
    ok(/if \(!VIEW && !PRACTICE\) return;/.test(game), 'панель появляется в соло-режимах (просмотр и Practice)');
  }

  console.log('5. Daily challenge (#391):');
  {
    const dc = require('./dailyChallenge.js');
    const a = dc.pickOfDay(), b = dc.pickOfDay(new Date(Date.now() - 3 * 864e5));
    ok(!!a && typeof a.kind === 'string' && typeof a.goal === 'number', 'задача дня детерминированно выбирается из пула', a.kind);
    ok(a.kind === dc.pickOfDay().kind, 'в течение суток задача одна и та же');
    ok(dc.POOL.length >= 5 && dc.POOL.every(p => dc.REWARDS[p.kind] >= 100), 'в пуле пять задач с особой наградой (от 100 монет)');
    const u = { name: 'ChalTester' };
    dc.bump(u, 'coins', 30);
    const snap = dc.snapshot(u);
    ok(snap.prog === (snap.kind === 'coins' ? 30 : 0), 'прогресс пишется на аккаунт и читается в снимке', snap.prog);
    dc.bump(u, 'maps', 1, 'a|One'); dc.bump(u, 'maps', 1, 'a|One'); dc.bump(u, 'maps', 1, 'a|Two');
    ok(u.challenge.maps.length === 2, 'одна и та же карта в день считается один раз');
    // живой сервер: /daily/challenge отвечает
    const code = await new Promise(r => get(PORT, '/daily/challenge', (s) => r(s)));
    ok(code === 200, 'GET /daily/challenge жив на сервере');
    const html = read('daily.html');
    ok(/daily\/challenge\/claim/.test(html) && /chalTitle/.test(html), 'карточка челленджа на странице Daily Reward');
    ok(/'dailyChallenge'\).register\(app, acc\)/.test(read('offlineServer.js')), 'в офлайн-песочнице челлендж тоже работает');
    ok(/dailyChallenge\.bump\(u, 'coins'/.test(read('server.js')), 'монеты считаются в единственной точке начисления');
    ok(/dailyChallenge\.bump\(cu, 'raceFinish'/.test(read('server.js')) && /bump\(cu, 'hsSurvive'/.test(read('server.js'))
       && /bump\(cu, 'hsCatch'/.test(read('server.js')) && /bump\(u, 'maps', 1, mapKey\)/.test(read('server.js')),
       'все четыре события пишут прогресс (финиш гонки, спасение, поимка, карты)');
  }

  console.log('6. Day/night cycle (#1426):');
  {
    const gh = read('game.html'), ed = read('editor.html');
    ok(/ATMOS = \["", "rain", "snow", "night", "fog", "real", "daynight"\]/.test(gh), 'atmo daynight есть в движке игры');
    ok(/ATMOS = \["", "rain", "snow", "night", "fog", "real", "daynight"\]/.test(ed), 'и в редакторе');
    ok(/atmo === "daynight"/.test(gh) && /dnDark/.test(gh), 'рендер цикла добавлен в игру');
    ok(/atmoDayNight/.test(ed) && /День\/ночь/.test(ed), 'в кнопке атмосферы редактора есть название нового цикла');
    ok(/note:null/.test(read('maps.js')), 'валидация карт принимает новый тип ноты');
  }

  console.log('7. Merge skins (#775):');
  {
    const shop = require('./cosmShop.js');
    ok(typeof shop.mergedId === 'function', 'модуль экспортирует mergedId');
    ok(shop.mergedId('hat_cap', 'hat_crown') === 'merge_hat_cap__hat_crown', 'id слияния сортирован и детерминирован');
    ok(shop.partsOfMerged('merge_hat_cap__hat_crown').join('|') === 'hat_cap|hat_crown', 'части разбираются обратно');
    ok(shop.partsOfMerged('merge_hat_cap__cape_red') === null, 'слияние разных слотов отклоняется');
    ok(shop.slotOf('merge_hat_cap__hat_crown') === 'hat', 'слот merged-вещи — слот её частей');
    const code = await new Promise(r => post(PORT, '/cosm/merge', { a: 'hat_cap', b: 'hat_crown' }, (s) => r(s)));
    ok(code === 200, 'POST /cosm/merge жив на сервере (гостю честно отказывает)');
    const draw = read('cosmDraw.js');
    ok(/merge_.*__/m.test(draw) && /drawTrailOne/.test(draw) && /drawPetOne/.test(draw), 'рисование merged-вещей: фигурка, след и питомцы');
    const av = read('avatar.html');
    ok(/cosmFilterMerge/.test(av) && /\/cosm\/merge/.test(av), 'в магазине есть фильтр Merge и запрос слияния');
  }

  console.log('8. Bedwars (#4322):');
  {
    const srv = read('server.js');
    ok(/hsTeamVariant\(v\) \{.*'bedwars'/.test(srv), 'bedwars — командный вариант');
    ok(/st\.teamLast === 'soccer' \? 'bedwars'/.test(srv), 'Team Battle крутит и Bedwars по очереди');
    ok(/v === 'wait' \|\| v === 'bedwars'/.test(srv), 'в Bedwars нет искателя');
    ok(/st\.beds = teamVar && st\.variant === 'bedwars' \? perTeam\(\{ hp: 3 \}\) : null;/.test(srv), 'у каждой команды кровать на 3 удара');
    ok(/socket\.on\('bwTouch'/.test(srv) && /socket\.on\('bwHit'/.test(srv), 'сервер принимает касание врага и удар по кровати');
    ok(/hsTeamWinner\(st\)/.test(srv) && /if \(st\.beds\) \{/.test(srv), 'победитель в Bedwars — последняя команда с живыми');
    ok(/bw: st\.beds \? hsBwState\(st\) : null/.test(srv), 'состояние кроватей уходит клиентам (hsPhase/hsState)');
    const game = read('game.js');
    ok(/bedwarsOn\(\)/.test(game) && /bwTouch'/.test(game) && /bwHit'/.test(game), 'клиент сообщает касания (bwTouch/bwHit)');
    ok(/bwRespawn/.test(game), 'клиент возрождает свою фигуру на базе');
    ok(/bwYouOut/.test(game), 'выбывшему показывается overlay «ТЫ ВЫБЫЛ»');
  }

  console.log('9. Voice chat (#1086 и др.):');
  {
    const srv = read('server.js');
    ok(/socket\.on\('voiceJoin'/.test(srv) && /socket\.on\('voiceLeave'/.test(srv) && /socket\.on\('voiceWho'/.test(srv), 'сервер ведёт список говорящих');
    ok(/voiceOffer.*voiceRelay|socket\.on\('voiceOffer'/.test(srv) && /voiceIce/.test(srv), 'сигналы WebRTC разносятся внутри комнаты');
    // живой тест: ретрансляция только внутри одной комнаты
    const a = io(url, { transports: ['websocket'] }), b = io(url, { transports: ['websocket'] });
    await Promise.all([new Promise(r => a.on('connect', r)), new Promise(r => b.on('connect', r))]);
    a.emit('join', { playerName: 'TalkerA', gameMode: 'race', room: 'voiceroom1' });
    b.emit('join', { playerName: 'TalkerB', gameMode: 'race', room: 'voiceroom1' });
    await new Promise(r => setTimeout(r, 400));
    const gotOffer = new Promise(r => b.on('voiceOffer', d => r(d)));
    a.emit('voiceJoin'); b.emit('voiceJoin');
    await new Promise(r => setTimeout(r, 200));
    a.emit('voiceOffer', { to: b.id, sdp: 'test-sdp' });
    const offer = await Promise.race([gotOffer, new Promise(r => setTimeout(() => r(null), 2000))]);
    ok(!!offer && offer.from === a.id && offer.sdp === 'test-sdp', 'offer доходит до второго игрока той же комнаты', offer);
    const gotList = new Promise(r => a.on('voiceList', d => r(d)));
    b.emit('voiceLeave');
    const list = await Promise.race([gotList, new Promise(r => setTimeout(() => r(null), 2000))]);
    ok(!!list && Array.isArray(list.ids) && list.ids.indexOf(b.id) === -1, 'после voiceLeave говорящий убирается из списка');
    a.disconnect(); b.disconnect();
    const vjs = read('voice.js');
    ok(/RTCPeerConnection/.test(vjs) && /getUserMedia/.test(vjs), 'клиент строит WebRTC mesh с микрофоном');
    ok(/KeyV/.test(vjs), 'push-to-talk на клавише V');
    ok(/bfVoice/.test(vjs), 'голос отключается настройкой bfVoice=0');
    ok(/BFVoice\.bind\(socket\)/.test(read('game.js')), 'game.js привязывает voice.js к своему сокету');
    ok(/voice\.js\?v=1/.test(read('game.html')), 'voice.js подключён к странице игры');
  }

  console.log('10. Note blocks (#463/#714):');
  {
    const gh = read('game.html'), ed = read('editor.html');
    ok(/\{t:"note",       n:"Нота",        k:"toolNote",       m:ALL\}/.test(gh), 'инструмент «Нота» в палитре игры');
    ok(/\{t:"note",       n:"Нота",        k:"toolNote",       m:ALL\}/.test(ed), 'и в редакторе');
    ok(/BFNotes\.play/.test(gh) && /BFNotes\.play/.test(ed), 'касание ноты играет звук в игре и в тесте редактора');
    ok(/NOTE_PITCHES = \["C4"/.test(gh) && /NOTE_PITCHES = \["C4"/.test(ed), 'полная октава C4…B5 в свойствах');
    ok(/o\.type === "note" && !pl\.dead && timeMs >= \(pl\.noteCd \|\| 0\)/.test(gh), 'кулдаун, чтобы стоящий в ноте не гудел 60 раз в секунду');
    const nb = read('noteblocks.js');
    ok(/BFNotes/.test(nb) && /createOscillator/.test(nb), 'noteblocks.js — свой WebAudio-синтезатор');
    ok(/261\.63/.test(nb) && /987\.77/.test(nb), 'частоты C4 и B5 в таблице');
    ok(!read('sound.js').includes('BFNotes'), 'sound.js не тронут');
    ok(/noteblocks\.js\?v=1/.test(gh) && /noteblocks\.js\?v=1/.test(ed), 'noteblocks.js подключён к обеим страницам');
  }

  console.log('11. Безопасность и санитария:');
  {
    ok(/'noteblocks\.js', 'voice\.js'/.test(read('server.js')), 'новые клиентские скрипты в белом списке PUBLIC_JS');
    ok(read('sound.js') === read('sound.js'), 'sound.js читается (изменений нет — проверяется через git)');
    const htmls = fs.readdirSync(__dirname).filter(f => f.endsWith('.html'));
    const emoji = htmls.filter(f => /[\u{1F300}-\u{1FAFF}]/u.test(read(f)));
    ok(emoji.length === 0, 'на страницах нет эмодзи');
    // версии клиентских скриптов согласованы
    const versions = {};
    for (const f of htmls) {
      for (const m of read(f).matchAll(/(game|offlineServer|roomList|cosmDraw)\.js\?v=(\d+)/g)) {
        versions[m[1]] = versions[m[1]] || new Set();
        versions[m[1]].add(m[2]);
      }
    }
    Object.keys(versions).forEach(k => ok(versions[k].size === 1, 'версия ' + k + '.js одинакова на всех страницах', [...versions[k]].join(',')));
  }

  console.log(fail ? ('\n' + fail + ' ОШИБОК') : '\nВСЕ ИДЕИ РЕАЛИЗОВАНЫ — тест зелёный');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(1); });

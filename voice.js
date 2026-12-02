/* Голосовой чат (идеи #1086/#1831/#5613/#5699/#5705/#5711 из messages.txt):
   «Idea: Voice chat in game. Can be disabled and you can pick people to
   join it» + «V to Voice chat».

   Как это работает:
   - Сервер (server.js) только разносит WebRTC-сигналы (offer/answer/ICE)
     между сокетами ОДНОЙ игровой комнаты и ведёт список говорящих
     (voiceJoin/voiceLeave/voiceWho → voiceList). Сам звук идёт напрямую
     между браузерами (P2P mesh) — сервер его не видит.
   - Микрофон включается кнопкой Voice (в нижнем баре игры) или клавишей V
     (push-to-talk: держишь V — говоришь, отпустил — пауза; настройка
     bfVoicePTT в Settings).
   - «Can be disabled»: bfVoice=0 полностью выключает кнопку и клавишу.
   - «You can pick people to join it»: когда кто-то вступил в голос,
     остальные видят тост «N in voice chat — join?» и могут присоединиться
     одним кликом; выйти — той же кнопкой.

   Файл отдельный, sound.js не трогаем. */
(function () {
  'use strict';
  var PTT_KEY = 'KeyV';
  var OFF = false;              // «Can be disabled» — настройка bfVoice
  var PTT = true;               // bfVoicePTT: рация по V (по умолчанию) или открытый микрофон
  var joined = false, mic = null, talking = false, peers = {}, roomIds = [];
  var socket = null, btn = null, badge = null, toastT = 0;

  function pref() {
    try {
      OFF = localStorage.getItem('bfVoice') === '0';
      PTT = localStorage.getItem('bfVoicePTT') !== '0';
    } catch (e) {}
  }
  pref();

  /* UI: кнопка в нижнем баре и счётчик говорящих. Кнопку встраиваем рядом с
     чатом (после #gChatBtn, если он есть, иначе в конец body). */
  function ui() {
    if (btn) return;
    btn = document.createElement('button');
    btn.id = 'gVoiceBtn';
    btn.textContent = OFF ? 'Voice: off' : 'Voice';
    btn.style.cssText = 'background:#fff;color:#111827;font:700 12px sans-serif;padding:7px 12px;'
      + 'border-radius:999px;border:1px solid #111827;cursor:pointer;margin-left:6px;';
    btn.onclick = function () { joined ? leave() : join(); };
    var host = document.getElementById('gChatBtn');
    if (host && host.parentNode) host.parentNode.insertBefore(btn, host.nextSibling);
    else document.body.appendChild(btn);
    badge = document.createElement('span');
    badge.id = 'gVoiceBadge';
    badge.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:70;'
      + 'background:rgba(17,24,39,.82);color:#a7f3d0;font:600 12px sans-serif;padding:5px 12px;'
      + 'border-radius:999px;display:none;';
    document.body.appendChild(badge);
    if (OFF) btn.disabled = true;
  }

  function log(msg) {
    try { if (window.BFLog) BFLog(msg); } catch (e) {}
  }

  /* Присоединиться к голосу комнаты: попросить микрофон и построить mesh
     со всеми из voiceList (новые подключаются сами по voiceList). */
  function join() {
    if (joined || OFF || !socket || !socket.connected) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.RTCPeerConnection) {
      log('Voice chat is not supported in this browser');
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true, video: false }).then(function (stream) {
      mic = stream;
      joined = true;
      btn.textContent = 'Voice: on';
      btn.style.background = '#111827'; btn.style.color = '#e2e8f0';
      socket.emit('voiceJoin');
      log(PTT ? 'Voice on — hold V to talk.' : 'Voice on — open mic.');
      // свой микрофон в рации по умолчанию молчит
      stream.getAudioTracks().forEach(function (t) { t.enabled = !PTT; });
    }).catch(function () {
      log('Microphone access denied');
    });
  }

  function leave() {
    joined = false; talking = false;
    Object.keys(peers).forEach(closePeer);
    peers = {};
    if (mic) { try { mic.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} mic = null; }
    if (socket) socket.emit('voiceLeave');
    if (btn) { btn.textContent = OFF ? 'Voice: off' : 'Voice'; btn.style.background = '#fff'; btn.style.color = '#111827'; }
    if (badge) badge.style.display = 'none';
    log('Voice off.');
  }

  /* Соединение с одним участником. Инициатор — тот, кто вступил раньше
     (полагаемся на порядок voiceList: офер шлёт тот, чей id меньше). */
  function peerFor(id, makeOffer) {
    if (peers[id]) return peers[id];
    if (!mic) return null;
    var pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    peers[id] = pc;
    mic.getTracks().forEach(function (t) { pc.addTrack(t, mic); });
    pc.onicecandidate = function (e) {
      if (e.candidate && socket) socket.emit('voiceIce', { to: id, cand: JSON.stringify(e.candidate) });
    };
    pc.ontrack = function (e) {
      var aud = document.getElementById('gVoice_' + id);
      if (!aud) {
        aud = document.createElement('audio');
        aud.id = 'gVoice_' + id;
        aud.autoplay = true;
        document.body.appendChild(aud);
      }
      aud.srcObject = e.streams[0];
    };
    pc.onconnectionstatechange = function () {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') closePeer(id);
    };
    if (makeOffer) {
      pc.createOffer().then(function (offer) {
        return pc.setLocalDescription(offer);
      }).then(function () {
        if (socket) socket.emit('voiceOffer', { to: id, sdp: JSON.stringify(pc.localDescription) });
      }).catch(function () { closePeer(id); });
    }
    return pc;
  }
  function closePeer(id) {
    var pc = peers[id];
    if (!pc) return;
    try { pc.close(); } catch (e) {}
    delete peers[id];
    var aud = document.getElementById('gVoice_' + id);
    if (aud) { try { aud.srcObject = null; aud.remove(); } catch (e) {} }
  }

  function onVoiceList(d) {
    if (!d || !Array.isArray(d.ids)) return;
    roomIds = d.ids.filter(function (x) { return x !== socket.id; });
    roomIds.forEach(function (id) { if (joined) peerFor(id, socket.id < id); });   // офер — у меньшего id
    Object.keys(peers).forEach(function (id) { if (roomIds.indexOf(id) === -1) closePeer(id); });
    if (badge) {
      var n = roomIds.length + (joined ? 1 : 0);
      if (n > 1 || (!joined && roomIds.length > 0)) {
        badge.style.display = '';
        badge.textContent = joined
          ? ('Voice: ' + n + (PTT ? ' · hold V' : ' · open mic'))
          : ('Voice: ' + roomIds.length + ' in chat — click Voice to join');
      } else badge.style.display = 'none';
    }
    /* «You can pick people to join it»: кто-то вступил — соседям подсказка. */
    if (!joined && roomIds.length === 1 && d.joining) log('Voice chat available — press Voice to join.');
  }

  /* Push-to-talk: держишь V — микрофон включён. В открытом режиме V просто
     переключает mute. Клавиша работает только в игре и не в поле ввода. */
  function onKeyDown(e) {
    if (e.code !== PTT_KEY || OFF || !joined) return;
    var a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
    if (PTT) {
      if (!talking) {
        talking = true;
        if (mic) mic.getAudioTracks().forEach(function (t) { t.enabled = true; });
        if (badge) { badge.style.display = ''; badge.textContent = 'Voice: ' + (roomIds.length + 1) + ' · talking…'; }
      }
      e.preventDefault();
    } else {
      var mute = true;
      if (mic) mic.getAudioTracks().forEach(function (t) { mute = t.enabled; t.enabled = !mute; });
      if (badge) { badge.style.display = ''; badge.textContent = 'Voice: ' + (roomIds.length + 1) + (mute ? ' · muted' : ' · live'); }
      e.preventDefault();
    }
  }
  function onKeyUp(e) {
    if (e.code !== PTT_KEY || OFF || !joined || !PTT) return;
    if (talking) {
      talking = false;
      if (mic) mic.getAudioTracks().forEach(function (t) { t.enabled = false; });
    }
  }

  /* Привязка к сокету игры: игра вызывает BFVoice.bind(socket) сразу после
     connect() — все подписки внутри. Отписок не нужно: сокет пересоздаётся
     только вместе со страницей. */
  function bind(s) {
    socket = s;
    ui();
    s.on('voiceList', onVoiceList);
    s.on('voiceOffer', function (d) {
      if (!joined || !d || typeof d.sdp !== 'string') return;
      var pc = peerFor(d.from, false);
      if (!pc) return;
      try {
        pc.setRemoteDescription(JSON.parse(d.sdp)).then(function () {
          return pc.createAnswer();
        }).then(function (ans) {
          return pc.setLocalDescription(ans);
        }).then(function () {
          if (socket) socket.emit('voiceAnswer', { to: d.from, sdp: JSON.stringify(pc.localDescription) });
        }).catch(function () { closePeer(d.from); });
      } catch (e) { closePeer(d.from); }
      socket.emit('voiceWho');   // на всякий случай дособираем пропущенных
    });
    s.on('voiceAnswer', function (d) {
      if (!joined || !d || typeof d.sdp !== 'string') return;
      var pc = peers[d.from];
      if (!pc) return;
      try { pc.setRemoteDescription(JSON.parse(d.sdp)).catch(function () {}); } catch (e) {}
    });
    s.on('voiceIce', function (d) {
      if (!joined || !d || typeof d.cand !== 'string') return;
      var pc = peers[d.from];
      if (!pc) return;
      try { pc.addIceCandidate(JSON.parse(d.cand)).catch(function () {}); } catch (e) {}
    });
    s.on('connect', function () { if (joined) socket.emit('voiceJoin'); });
  }

  window.BFVoice = {
    bind: bind,
    join: join,
    leave: leave,
    /* Настройки (Settings): bfVoice=0 выключает голос целиком, bfVoicePTT
       переключает рацию/открытый микрофон. */
    setEnabled: function (on) { OFF = !on; try { localStorage.setItem('bfVoice', on ? '1' : '0'); } catch (e) {} if (OFF && joined) leave(); if (btn) btn.disabled = OFF; },
    setPTT: function (v) { PTT = !!v; try { localStorage.setItem('bfVoicePTT', v ? '1' : '0'); } catch (e) {} },
    enabled: function () { return !OFF; },
    ptt: function () { return PTT; },
    inVoice: function () { return joined; }
  };
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
})();

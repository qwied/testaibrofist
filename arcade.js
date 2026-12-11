/* AIBROFIST — ARCADE: восемь мини-игр на одной странице.
   Идеи из messages.txt, которые теперь здесь живут:
   «Tetris mode», «3-in-a-row match-3», «Solo clicker», «Bomberman mode»,
   «Maze mode», «Secret Rooms and Droppers», «Floor-is-lava parkour»
   и «Официальный турнир» (сетка против ботов).
   Весь счёт отправляется на /arcade/score — монеты начисляет сервер
   (arcadeServer.js), как и у ежедневного колеса: клиент только показывает
   анимацию. Офлайн-версия работает через offlineServer.js, который
   поднимает тот же arcadeServer.js в песочнице.

   Звука здесь нет сознательно: у игры нет звуковых эффектов (звук
   выключен на сайте), поэтому все игры чисто визуальные. */
(function () {
  'use strict';

  /* ---------- перевод и утилиты ---------- */
  function T(k, f) { return (window.I18N && I18N.t(k) !== k) ? I18N.t(k) : (f === undefined ? k : f); }
  function $(id) { return document.getElementById(id); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function irnd(a, b) { return Math.floor(rnd(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  var W = 720, H = 480;
  var cv = null, ctx = null;
  var raf = 0, last = 0, running = false, paused = false;
  var current = null;          // { id, g, opts, score, over }
  var keys = {};
  var toast = { text: '', until: 0 };

  /* ---------- сервер: рекорды и монеты ---------- */
  var best = {}, today = {}, guest = true, limits = {};
  function loadStatus() {
    fetch('/arcade/status', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) {
      guest = !!d.guest;
      best = d.best || {};
      today = d.today || {};
      limits = d.limits || {};
      paintMenu();
    }).catch(function () {});
  }
  function coinsLeftToday(id) {
    var g = limits[id];
    if (!g) return '';
    var left = Math.max(0, g.cap - (today[id] || 0));
    return left + '/' + g.cap;
  }
  function submitScore(id, score) {
    fetch('/arcade/score', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ game: id, score: Math.floor(score) })
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (d.status !== 'success') { showOver(score, null, false); return; }
      if (d.record) best[id] = Math.max(best[id] || 0, score);
      today[id] = (today[id] || 0) + (d.coins || 0);
      if (window.BFShell && d.coins > 0 && BFShell.refreshCoins) {
        fetch('/getCoins', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (c) {
          if (c && typeof c.coins === 'number') BFShell.refreshCoins(c.coins);
        }).catch(function () {});
      }
      showOver(score, d.coins || 0, !!d.record);
      paintMenu();
    }).catch(function () { showOver(score, null, false); });
  }

  /* ---------- список игр ---------- */
  var GAMES = {
    tetris: { hint: 'arcadeTetrisHint' },
    match3: { hint: 'arcadeMatch3Hint' },
    clicker: { hint: 'arcadeClickerHint' },
    bomber: { hint: 'arcadeBomberHint' },
    maze: { hint: 'arcadeMazeHint' },
    dropper: { hint: 'arcadeDropperHint' },
    lava: { hint: 'arcadeLavaHint' },
    tourney: { hint: 'arcadeTourneyHint' },
    gauntlet: { hint: 'arcadeGauntletHint' },
    /* Песочница (фото IMG_3205): двор с табличками и прохожими — свободная стройка без очков. */
    sandbox: { hint: 'arcadeSandboxHint' }
  };

  /* ================= каркас: запуск, цикл, оверлей ================= */
  function start(id, opts) {
    if (!GAMES[id]) return;
    current = { id: id, g: GAME_IMPL[id], opts: opts || {}, score: 0, over: false };
    paused = false;
    keys = {};
    toast = { text: '', until: 0 };
    $('arMenu').style.display = 'none';
    $('arGame').style.display = '';
    $('arOver').style.display = 'none';
    $('arStatus').textContent = T(id === 'tourney' ? 'arcadeTourney' : 'arcade_' + id, id);
    $('arHint').textContent = T(GAMES[id].hint, '');
    current.g.init();
    running = true;
    last = performance.now();
    if (!raf) raf = requestAnimationFrame(loop);
  }

  function loop(t) {
    raf = requestAnimationFrame(loop);
    var dt = Math.min(50, t - last); last = t;
    if (!current) return;
    if (running && !paused) current.g.update(dt / 1000);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, W, H);
    current.g.draw(ctx);
    drawHud();
    if (paused && running) drawCenterText(T('arcadePaused', 'Paused'));
    if (toast.text && Date.now() < toast.until) {
      ctx.fillStyle = 'rgba(0,0,0,.85)';
      var w = ctx.measureText(toast.text).width + 28;
      ctx.fillRect((W - w) / 2, H - 74, w, 34);
      ctx.fillStyle = '#f5f5f5';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(toast.text, W / 2, H - 57);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }
  }

  function say(text) { toast = { text: text, until: Date.now() + 2000 }; }

  function drawHud() {
    ctx.fillStyle = 'rgba(248,250,252,.92)';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(T('arcadeScore', 'Score') + ': ' + Math.floor(current.score), 14, 10);
    ctx.textAlign = 'right';
    if (current.hud) ctx.fillText(current.hud, W - 14, 10);
  }
  function drawCenterText(t) {
    ctx.fillStyle = 'rgba(248,250,252,.9)';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(t, W / 2, H / 2 - 40);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }

  function finishGame(score) {
    if (!current || current.over) return;
    current.over = true;
    running = false;
    current.score = score;
    if (current.opts && current.opts.onEnd) { current.opts.onEnd(score); return; }
    submitScore(current.id, score);
  }

  function showOver(score, coins, record) {
    var win = current && current.won;
    $('arOverTitle').textContent = current.overTitle || (win ? T('arcadeWin', 'You win!') : T('arcadeOver', 'Game over'));
    $('arOverScore').textContent = current.overScoreText || (T('arcadeScore', 'Score') + ': ' + Math.floor(score) + (record ? ' — ' + T('arcadeRecord', 'New record!') : ''));
    var coinsText = guest ? T('arcadeGuest', 'Sign in to earn coins.')
      : (coins ? '+' + coins + ' ' + T('arcadeCoins', 'coins') : T('arcadeCap', 'Coins for this game are already earned today.'));
    $('arOverCoins').textContent = current.overCoinsText || coinsText;
    $('arOverAgain').textContent = T('arcadeAgain', 'Play again');
    $('arOver').style.display = '';
  }

  function toMenu() {
    running = false;
    current = null;
    $('arGame').style.display = 'none';
    $('arMenu').style.display = '';
    paintMenu();
  }

  function paintMenu() {
    var grid = $('arGrid');
    if (!grid || grid.dataset.built !== '1') return;
    var ids = Object.keys(GAMES);
    for (var i = 0; i < ids.length; i++) {
      var b = $('arBest_' + ids[i]);
      if (!b) continue;
      // у песочницы нет очков — вместо «Best: 0» честная подпись
      if (ids[i] === 'sandbox') { b.textContent = T('arcadeSandboxFree', 'Free build — no score, your yard is saved'); continue; }
      b.textContent = T('arcadeBest', 'Best') + ': ' + (best[ids[i]] || 0) +
        (guest ? '' : '  ·  ' + T('arcadeToday', 'today') + ' ' + coinsLeftToday(ids[i]));
    }
  }

  /* ================= ввод ================= */
  var GAME_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyP', 'Escape'];
  function onKeyDown(e) {
    if (!current) return;
    if (GAME_KEYS.indexOf(e.code) !== -1) e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Escape') { toMenu(); return; }
    if (e.code === 'KeyP' && running) { paused = !paused; return; }
    keys[e.code] = true;
    if (running && !paused && current.g.key) current.g.key(e.code, true);
  }
  function onKeyUp(e) {
    keys[e.code] = false;
    if (current && running && current.g.key) current.g.key(e.code, false);
  }
  function canvasPoint(e) {
    var r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  }
  function onPointer(e) {
    if (!current || !running || paused) return;
    var p = canvasPoint(e);
    if (current.g.point) current.g.point(p.x, p.y);
  }
  // сенсорные кнопки: эмулируют клавиши, чтобы игры работали на телефоне
  function touchBtn(code) {
    if (!current || !running || paused) return;
    keys[code] = true;
    if (current.g.key) current.g.key(code, true);
    setTimeout(function () {
      keys[code] = false;
      if (current && current.g.key) current.g.key(code, false);
    }, 90);
  }

  /* ================================================================
     ТЕТРИС — идея «Tetris mode (brofist tetrix)»
  ================================================================ */
  var tetris = {
    COLS: 10, ROWS: 20, CELL: 21,
    init: function () {
      var t = this;
      t.COLS = 10; t.ROWS = 20; t.CELL = 21;
      t.offX = 160; t.offY = 30;
      t.board = [];
      for (var r = 0; r < t.ROWS; r++) t.board.push(new Array(t.COLS).fill(0));
      t.colors = ['#38bdf8', '#f472b6', '#facc15', '#4ade80', '#c084fc', '#fb923c', '#22d3ee'];
      t.shapes = [
        [[1, 1, 1, 1]],                                    // I
        [[2, 0, 0], [2, 2, 2]],                            // J
        [[0, 0, 3], [3, 3, 3]],                            // L
        [[4, 4], [4, 4]],                                  // O
        [[0, 5, 5], [5, 5, 0]],                            // S
        [[0, 6, 0], [6, 6, 6]],                            // T
        [[7, 7, 0], [0, 7, 7]]                             // Z
      ];
      t.bag = [];
      t.nextPiece = t.spawn();
      t.piece = t.take();
      t.acc = 0; t.dropMs = 700; t.lines = 0; t.level = 1;
      current.score = 0;
      current.hud = T('arcadeLevel', 'Level') + ' 1 · ' + T('arcadeLines', 'Lines') + ' 0';
    },
    take: function () {
      var t = this, p = t.nextPiece;
      t.nextPiece = t.spawn();
      return p;
    },
    spawn: function () {
      var t = this;
      if (!t.bag.length) {
        t.bag = [0, 1, 2, 3, 4, 5, 6];
        for (var i = t.bag.length - 1; i > 0; i--) {
          var j = irnd(0, i), tmp = t.bag[i]; t.bag[i] = t.bag[j]; t.bag[j] = tmp;
        }
      }
      var si = t.bag.pop();
      var m = t.shapes[si].map(function (row) { return row.slice(); });
      return { m: m, x: Math.floor((t.COLS - m[0].length) / 2), y: 0, c: si + 1 };
    },
    collide: function (m, px, py) {
      var t = this;
      for (var r = 0; r < m.length; r++) for (var c = 0; c < m[r].length; c++) {
        if (!m[r][c]) continue;
        var x = px + c, y = py + r;
        if (x < 0 || x >= t.COLS || y >= t.ROWS) return true;
        if (y >= 0 && t.board[y][x]) return true;
      }
      return false;
    },
    rotate: function (m) {
      var h = m.length, w = m[0].length, out = [];
      for (var c = 0; c < w; c++) {
        out.push([]);
        for (var r = h - 1; r >= 0; r--) out[c].push(m[r][c]);
      }
      return out;
    },
    update: function (dt) {
      var t = this;
      t.acc += dt * 1000;
      var speed = Math.max(110, t.dropMs - (t.level - 1) * 55);
      if (keys['ArrowDown'] || keys['KeyS']) speed = Math.max(40, speed / 8);
      if (t.acc >= speed) {
        t.acc = 0;
        if (!t.collide(t.piece.m, t.piece.x, t.piece.y + 1)) t.piece.y++;
        else t.lock();
      }
    },
    lock: function () {
      var t = this;
      if (t.collide(t.piece.m, t.piece.x, t.piece.y)) { finishGame(current.score); return; }
      for (var r = 0; r < t.piece.m.length; r++) for (var c = 0; c < t.piece.m[r].length; c++)
        if (t.piece.m[r][c] && t.piece.y + r >= 0) t.board[t.piece.y + r][t.piece.x + c] = t.piece.m[r][c];
      var cleared = 0;
      for (var y = t.ROWS - 1; y >= 0; y--) {
        if (t.board[y].every(function (v) { return v; })) {
          t.board.splice(y, 1);
          t.board.unshift(new Array(t.COLS).fill(0));
          cleared++; y++;
        }
      }
      if (cleared) {
        t.lines += cleared;
        t.level = 1 + Math.floor(t.lines / 10);
        current.score += [0, 100, 300, 500, 800][cleared] * t.level;
      }
      t.piece = t.take();
      if (t.collide(t.piece.m, t.piece.x, t.piece.y)) finishGame(current.score);
      current.hud = T('arcadeLevel', 'Level') + ' ' + t.level + ' · ' + T('arcadeLines', 'Lines') + ' ' + t.lines;
    },
    key: function (code) {
      var t = this;
      if (!running || paused) return;
      if (code === 'ArrowLeft' || code === 'KeyA') { if (!t.collide(t.piece.m, t.piece.x - 1, t.piece.y)) t.piece.x--; }
      else if (code === 'ArrowRight' || code === 'KeyD') { if (!t.collide(t.piece.m, t.piece.x + 1, t.piece.y)) t.piece.x++; }
      else if (code === 'ArrowUp' || code === 'KeyW') {
        var m = t.rotate(t.piece.m);
        if (!t.collide(m, t.piece.x, t.piece.y)) t.piece.m = m;
        else if (!t.collide(m, t.piece.x - 1, t.piece.y)) { t.piece.m = m; t.piece.x--; }
        else if (!t.collide(m, t.piece.x + 1, t.piece.y)) { t.piece.m = m; t.piece.x++; }
      }
      else if (code === 'Space') {
        var rows = 0;
        while (!t.collide(t.piece.m, t.piece.x, t.piece.y + 1)) { t.piece.y++; rows++; }
        current.score += rows * 2;
        t.lock();
      }
    },
    cell: function (x, y, color) {
      var t = this;
      ctx.fillStyle = color;
      ctx.fillRect(t.offX + x * t.CELL + 1, t.offY + y * t.CELL + 1, t.CELL - 2, t.CELL - 2);
      ctx.fillStyle = 'rgba(255,255,255,.25)';
      ctx.fillRect(t.offX + x * t.CELL + 1, t.offY + y * t.CELL + 1, t.CELL - 2, 4);
    },
    draw: function () {
      var t = this;
      ctx.strokeStyle = 'rgba(148,163,184,.5)';
      ctx.strokeRect(t.offX - 2, t.offY - 2, t.COLS * t.CELL + 4, t.ROWS * t.CELL + 4);
      for (var r = 0; r < t.ROWS; r++) for (var c = 0; c < t.COLS; c++)
        if (t.board[r][c]) t.cell(c, r, t.colors[t.board[r][c] - 1]);
      for (var rr = 0; rr < t.piece.m.length; rr++) for (var cc = 0; cc < t.piece.m[rr].length; cc++)
        if (t.piece.m[rr][cc] && t.piece.y + rr >= 0) t.cell(t.piece.x + cc, t.piece.y + rr, t.colors[t.piece.c - 1]);
      // следующая фигура
      ctx.fillStyle = 'rgba(248,250,252,.85)';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(T('arcadeNextPiece', 'Next'), 460, 60);
      var m = t.nextPiece.m;
      for (var nr = 0; nr < m.length; nr++) for (var nc = 0; nc < m[nr].length; nc++) if (m[nr][nc]) {
        ctx.fillStyle = t.colors[m[nr][nc] - 1];
        ctx.fillRect(465 + nc * 18, 75 + nr * 18, 16, 16);
      }
    }
  };

  /* ================================================================
     МАТЧ-3 — идея «3-in-a-row match-3 mode»
  ================================================================ */
  var match3 = {
    N: 8, CELL: 55, OFFX: 140, OFFY: 22,
    init: function () {
      var t = this;
      t.colors = ['#38bdf8', '#f472b6', '#facc15', '#4ade80', '#c084fc'];
      do { t.grid = t.roll(); } while (t.find().length);
      t.sel = null; t.moves = 30; t.busy = 0;
      current.score = 0;
      current.hud = T('arcadeMoves', 'Moves') + ': 30';
    },
    roll: function () {
      var t = this, g = [];
      for (var r = 0; r < t.N; r++) {
        g.push([]);
        for (var c = 0; c < t.N; c++) g[r].push(irnd(0, t.colors.length - 1));
      }
      return g;
    },
    find: function () {
      var t = this, out = [];
      for (var r = 0; r < t.N; r++) {
        var run = 1;
        for (var c = 1; c <= t.N; c++) {
          if (c < t.N && t.grid[r][c] === t.grid[r][c - 1] && t.grid[r][c] >= 0) run++;
          else { if (run >= 3) for (var k = c - run; k < c; k++) out.push([r, k]); run = 1; }
        }
      }
      for (var cc = 0; cc < t.N; cc++) {
        var run2 = 1;
        for (var rr = 1; rr <= t.N; rr++) {
          if (rr < t.N && t.grid[rr][cc] === t.grid[rr - 1][cc] && t.grid[rr][cc] >= 0) run2++;
          else { if (run2 >= 3) for (var k2 = rr - run2; k2 < rr; k2++) out.push([k2, cc]); run2 = 1; }
        }
      }
      return out;
    },
    resolve: function () {
      var t = this, cascade = 1;
      var m;
      while ((m = t.find()).length) {
        current.score += m.length * 10 * cascade;
        for (var i = 0; i < m.length; i++) t.grid[m[i][0]][m[i][1]] = -1;
        for (var c = 0; c < t.N; c++) {
          var stack = [];
          for (var r = t.N - 1; r >= 0; r--) if (t.grid[r][c] >= 0) stack.push(t.grid[r][c]);
          for (var r2 = t.N - 1, si = 0; r2 >= 0; r2--, si++) {
            t.grid[r2][c] = si < stack.length ? stack[si] : irnd(0, t.colors.length - 1);
          }
        }
        cascade++;
      }
    },
    point: function (x, y) {
      var t = this;
      if (t.moves <= 0) return;
      var c = Math.floor((x - t.OFFX) / t.CELL), r = Math.floor((y - t.OFFY) / t.CELL);
      if (r < 0 || r >= t.N || c < 0 || c >= t.N) return;
      if (!t.sel) { t.sel = [r, c]; return; }
      var d = Math.abs(t.sel[0] - r) + Math.abs(t.sel[1] - c);
      if (d === 0) { t.sel = null; return; }
      if (d !== 1) { t.sel = [r, c]; return; }
      var sr = t.sel[0], sc = t.sel[1];
      t.sel = null;
      // обмен двух соседних камней
      var a = t.grid[sr][sc];
      t.grid[sr][sc] = t.grid[r][c];
      t.grid[r][c] = a;
      if (!t.find().length) {
        // ход не собрал тройку — откатываем обмен назад
        var b = t.grid[sr][sc];
        t.grid[sr][sc] = t.grid[r][c];
        t.grid[r][c] = b;
        return;
      }
      t.moves--;
      current.hud = T('arcadeMoves', 'Moves') + ': ' + t.moves;
      t.resolve();
      if (t.moves <= 0) setTimeout(function () { finishGame(current.score); }, 350);
    },
    draw: function () {
      var t = this;
      for (var r = 0; r < t.N; r++) for (var c = 0; c < t.N; c++) {
        var v = t.grid[r][c];
        ctx.fillStyle = 'rgba(148,163,184,.15)';
        ctx.fillRect(t.OFFX + c * t.CELL + 2, t.OFFY + r * t.CELL + 2, t.CELL - 4, t.CELL - 4);
        if (v >= 0) {
          ctx.fillStyle = t.colors[v];
          ctx.beginPath();
          ctx.arc(t.OFFX + c * t.CELL + t.CELL / 2, t.OFFY + r * t.CELL + t.CELL / 2, t.CELL / 2 - 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.35)';
          ctx.beginPath();
          ctx.arc(t.OFFX + c * t.CELL + t.CELL / 2 - 7, t.OFFY + r * t.CELL + t.CELL / 2 - 8, 6, 0, Math.PI * 2);
          ctx.fill();
        }
        if (t.sel && t.sel[0] === r && t.sel[1] === c) {
          ctx.strokeStyle = '#f5f5f5'; ctx.lineWidth = 3;
          ctx.strokeRect(t.OFFX + c * t.CELL + 2, t.OFFY + r * t.CELL + 2, t.CELL - 4, t.CELL - 4);
          ctx.lineWidth = 1;
        }
      }
    }
  };

  /* ================================================================
     КЛИКЕР «Fist Frenzy» — идея «Solo clicker mode»
  ================================================================ */
  var clicker = {
    init: function () {
      var t = this;
      t.time = 30; t.pos = { x: 360, y: 240 }; t.streak = 0;
      t.jumpAt = 0;
      current.score = 0;
      current.hud = '';
    },
    jump: function () {
      var t = this;
      t.pos = { x: rnd(70, W - 70), y: rnd(90, H - 70) };
      t.jumpAt = Date.now() + 950;
    },
    update: function (dt) {
      var t = this;
      t.time -= dt;
      if (t.time <= 0) { finishGame(current.score); return; }
      if (Date.now() > t.jumpAt) t.jump();
      current.hud = t.time.toFixed(1) + ' s';
    },
    point: function (x, y) {
      var t = this;
      var d = Math.hypot(x - t.pos.x, y - t.pos.y);
      if (d <= 40) {
        t.streak++;
        current.score += 1 + (t.streak % 5 === 0 ? 1 : 0);
        t.jump();
      } else {
        t.streak = 0;
        current.score = Math.max(0, current.score - 1);
      }
    },
    draw: function () {
      var t = this, p = t.pos;
      // кулак: ладонь + четыре костяшки
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(p.x - 26, p.y - 22, 52, 44, 12) : ctx.rect(p.x - 26, p.y - 22, 52, 44);
      ctx.fill();
      ctx.fillStyle = '#f59e0b';
      for (var i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(p.x - 17 + i * 11, p.y - 22, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(248,250,252,.65)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 40, 0, Math.PI * 2);
      ctx.stroke();
      if (t.streak >= 3) {
        ctx.fillStyle = '#4ade80';
        ctx.font = 'bold 16px system-ui, sans-serif';
        ctx.fillText('x' + t.streak, p.x + 46, p.y - 30);
      }
    }
  };

  /* ================================================================
     БОМБЕРМАН — идея «Bomberman mode»
  ================================================================ */
  var bomber = {
    COLS: 15, ROWS: 11, CELL: 40, OFFX: 60, OFFY: 32,
    init: function () {
      var t = this;
      t.grid = [];
      for (var r = 0; r < t.ROWS; r++) {
        t.grid.push([]);
        for (var c = 0; c < t.COLS; c++) {
          var v = 0;
          if (r === 0 || c === 0 || r === t.ROWS - 1 || c === t.COLS - 1) v = 1;
          else if (r % 2 === 0 && c % 2 === 0) v = 1;
          t.grid[r].push(v);
        }
      }
      // ящики: не у спавна игрока (1,1)
      var free = [];
      for (var rr = 1; rr < t.ROWS - 1; rr++) for (var cc = 1; cc < t.COLS - 1; cc++) {
        if (!t.grid[rr][cc] && !(rr < 3 && cc < 3)) free.push([rr, cc]);
      }
      for (var i = 0; i < free.length; i++) if (Math.random() < 0.34) t.grid[free[i][0]][free[i][1]] = 2;
      // дверь под случайным дальним ящиком (ящики уже расставлены — иначе дверь
      // могла попасть в клетку, где ящика нет, и её было бы не открыть)
      var crateCells = [];
      for (var sr = 1; sr < t.ROWS - 1; sr++) for (var sc = 1; sc < t.COLS - 1; sc++) {
        if (t.grid[sr][sc] === 2 && sr + sc > 14) crateCells.push([sr, sc]);
      }
      if (!crateCells.length) {
        for (var cr = 1; cr < t.ROWS - 1; cr++) for (var cc2 = 1; cc2 < t.COLS - 1; cc2++) {
          if (t.grid[cr][cc2] === 2) crateCells.push([cr, cc2]);
        }
      }
      var door = crateCells.length ? pick(crateCells) : [t.ROWS - 2, t.COLS - 2];
      t.exit = { r: door[0], c: door[1], open: false };
      // боты
      t.bots = [];
      var spots = free.filter(function (f) { return f[0] + f[1] > 12 && t.grid[f[0]][f[1]] === 0; });
      for (var b = 0; b < 3 && spots.length; b++) {
        var s = spots.splice(irnd(0, spots.length - 1), 1)[0];
        t.bots.push({ r: s[0], c: s[1], at: 0 });
      }
      t.player = { r: 1, c: 1, bombs: 1, power: 2, cool: 0 };
      t.bombs = []; t.booms = []; t.pickups = [];
      t.time = 120;
      current.score = 0;
      current.hud = '';
    },
    free: function (r, c) { return r >= 0 && c >= 0 && r < this.ROWS && c < this.COLS && !this.grid[r][c]; },
    step: function (dr, dc) {
      var t = this, p = t.player;
      if (t.free(p.r + dr, p.c + dc)) {
        p.r += dr; p.c += dc;
        // подобрать бонус
        for (var i = 0; i < t.pickups.length; i++) {
          if (t.pickups[i].r === p.r && t.pickups[i].c === p.c) {
            if (t.pickups[i].k === 'bomb') p.bombs = Math.min(4, p.bombs + 1);
            else p.power = Math.min(5, p.power + 1);
            t.pickups.splice(i, 1);
            say(T('arcadePowerup', 'Power-up!'));
            break;
          }
        }
        // дверь
        if (p.r === t.exit.r && p.c === t.exit.c) {
          if (t.bots.length === 0) {
            current.won = true;
            current.score += 500 + Math.floor(t.time) * 5;
            finishGame(current.score);
          } else say(T('arcadeBotsFirst', 'Defeat all bots first!'));
        }
      }
    },
    update: function (dt) {
      var t = this, p = t.player;
      t.time -= dt;
      if (t.time <= 0) { finishGame(current.score); return; }
      current.hud = Math.ceil(t.time) + ' s';
      p.cool -= dt;
      if (p.cool <= 0) {
        if (keys['ArrowUp'] || keys['KeyW']) { t.step(-1, 0); p.cool = 0.13; }
        else if (keys['ArrowDown'] || keys['KeyS']) { t.step(1, 0); p.cool = 0.13; }
        else if (keys['ArrowLeft'] || keys['KeyA']) { t.step(0, -1); p.cool = 0.13; }
        else if (keys['ArrowRight'] || keys['KeyD']) { t.step(0, 1); p.cool = 0.13; }
      }
      // боты
      var now = performance.now();
      for (var i = 0; i < t.bots.length; i++) {
        var b = t.bots[i];
        if (now < b.at) continue;
        b.at = now + 380;
        var dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(function (d) { return t.free(b.r + d[0], b.c + d[1]); });
        if (!dirs.length) continue;
        var distP = Math.abs(b.r - p.r) + Math.abs(b.c - p.c);
        var d;
        if (distP <= 4 && Math.random() < 0.6) {
          dirs.sort(function (a, z) {
            return (Math.abs(b.r + a[0] - p.r) + Math.abs(b.c + a[1] - p.c)) - (Math.abs(b.r + z[0] - p.r) + Math.abs(b.c + z[1] - p.c));
          });
          d = dirs[0];
        } else d = pick(dirs);
        b.r += d[0]; b.c += d[1];
        if (b.r === p.r && b.c === p.c) { finishGame(current.score); return; }
      }
      // бомбы
      for (var bi = t.bombs.length - 1; bi >= 0; bi--) {
        if (now - t.bombs[bi].at >= 1500) { t.explode(t.bombs.splice(bi, 1)[0]); }
      }
      for (var e = t.booms.length - 1; e >= 0; e--) if (now > t.booms[e].until) t.booms.splice(e, 1);
      // игрок в взрыве?
      for (var ee = 0; ee < t.booms.length; ee++) {
        var cells = t.booms[ee].cells;
        for (var ce = 0; ce < cells.length; ce++) {
          if (cells[ce][0] === p.r && cells[ce][1] === p.c) { finishGame(current.score); return; }
          for (var bb = t.bots.length - 1; bb >= 0; bb--) {
            if (t.bots[bb].r === cells[ce][0] && t.bots[bb].c === cells[ce][1]) {
              t.bots.splice(bb, 1);
              current.score += 100;
              say(T('arcadeBotDown', 'Bot down! +100'));
            }
          }
        }
      }
    },
    explode: function (bomb) {
      var t = this, now = performance.now();
      var cells = [[bomb.r, bomb.c]];
      var dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (var d = 0; d < 4; d++) {
        for (var k = 1; k <= bomb.power; k++) {
          var r = bomb.r + dirs[d][0] * k, c = bomb.c + dirs[d][1] * k;
          if (r < 0 || c < 0 || r >= t.ROWS || c >= t.COLS || t.grid[r][c] === 1) break;
          cells.push([r, c]);
          if (t.grid[r][c] === 2) {
            t.grid[r][c] = 0;
            if (Math.random() < 0.28) t.pickups.push({ r: r, c: c, k: Math.random() < 0.5 ? 'bomb' : 'flame' });
            if (r === t.exit.r && c === t.exit.c) t.exit.open = true;
            current.score += 10;
            break;
          }
          // цепная детонация
          for (var ob = 0; ob < t.bombs.length; ob++) {
            if (t.bombs[ob].r === r && t.bombs[ob].c === c) { t.explode(t.bombs.splice(ob, 1)[0]); ob--; }
          }
        }
      }
      t.booms.push({ cells: cells, until: now + 420 });
    },
    key: function (code) {
      var t = this;
      if (code !== 'Space') return;
      var p = t.player;
      var mine = t.bombs.filter(function (b) { return b.mine; }).length;
      if (mine >= p.bombs) return;
      if (t.bombs.some(function (b) { return b.r === p.r && b.c === p.c; })) return;
      t.bombs.push({ r: p.r, c: p.c, at: performance.now(), power: p.power, mine: true });
    },
    cellRect: function (r, c) { var t = this; return [t.OFFX + c * t.CELL, t.OFFY + r * t.CELL, t.CELL, t.CELL]; },
    draw: function () {
      var t = this;
      for (var r = 0; r < t.ROWS; r++) for (var c = 0; c < t.COLS; c++) {
        var rc = t.cellRect(r, c);
        if (t.grid[r][c] === 1) { ctx.fillStyle = '#475569'; ctx.fillRect(rc[0], rc[1], rc[2], rc[3]); }
        else if (t.grid[r][c] === 2) { ctx.fillStyle = '#b45309'; ctx.fillRect(rc[0] + 3, rc[1] + 3, rc[2] - 6, rc[3] - 6); }
        else {
          ctx.fillStyle = (r + c) % 2 ? 'rgba(148,163,184,.12)' : 'rgba(148,163,184,.05)';
          ctx.fillRect(rc[0], rc[1], rc[2], rc[3]);
        }
      }
      // дверь
      var ex = t.cellRect(t.exit.r, t.exit.c);
      ctx.fillStyle = t.exit.open && !t.bots.length ? '#4ade80' : '#334155';
      ctx.fillRect(ex[0] + 8, ex[1] + 8, ex[2] - 16, ex[3] - 16);
      // бонусы
      for (var i = 0; i < t.pickups.length; i++) {
        var pu = t.cellRect(t.pickups[i].r, t.pickups[i].c);
        ctx.fillStyle = t.pickups[i].k === 'bomb' ? '#f472b6' : '#fb923c';
        ctx.beginPath(); ctx.arc(pu[0] + pu[2] / 2, pu[1] + pu[3] / 2, 9, 0, Math.PI * 2); ctx.fill();
      }
      // бомбы
      var now = performance.now();
      for (var b = 0; b < t.bombs.length; b++) {
        var bm = t.cellRect(t.bombs[b].r, t.bombs[b].c);
        var k = 1 + 0.12 * Math.sin(now / 90);
        ctx.fillStyle = '#0f172a';
        ctx.beginPath(); ctx.arc(bm[0] + bm[2] / 2, bm[1] + bm[3] / 2, 13 * k, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(bm[0] + bm[2] / 2 - 2, bm[1] + 4, 4, 6);
      }
      // взрывы
      for (var e = 0; e < t.booms.length; e++) {
        ctx.fillStyle = 'rgba(251,146,60,.85)';
        for (var ce = 0; ce < t.booms[e].cells.length; ce++) {
          var rc2 = t.cellRect(t.booms[e].cells[ce][0], t.booms[e].cells[ce][1]);
          ctx.fillRect(rc2[0] + 4, rc2[1] + 4, rc2[2] - 8, rc2[3] - 8);
        }
      }
      // боты
      for (var bt = 0; bt < t.bots.length; bt++) {
        var brc = t.cellRect(t.bots[bt].r, t.bots[bt].c);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath(); ctx.arc(brc[0] + brc[2] / 2, brc[1] + brc[3] / 2, 13, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillRect(brc[0] + brc[2] / 2 - 6, brc[1] + brc[3] / 2 - 4, 4, 4);
        ctx.fillRect(brc[0] + brc[2] / 2 + 2, brc[1] + brc[3] / 2 - 4, 4, 4);
      }
      // игрок
      var prc = t.cellRect(t.player.r, t.player.c);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(prc[0] + prc[2] / 2, prc[1] + prc[3] / 2, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0b1220';
      ctx.fillRect(prc[0] + prc[2] / 2 - 7, prc[1] + prc[3] / 2 - 5, 5, 5);
      ctx.fillRect(prc[0] + prc[2] / 2 + 2, prc[1] + prc[3] / 2 - 5, 5, 5);
    }
  };

  /* ================================================================
     ЛАБИРИНТ — идея «Maze mode»
  ================================================================ */
  var maze = {
    CW: 21, CH: 15, CS: 30, OFFX: 15, OFFY: 15,
    init: function () {
      var t = this;
      // генерация: стены по нечётной сетке, обход в глубину
      t.g = [];
      for (var r = 0; r < t.CH; r++) {
        t.g.push([]);
        for (var c = 0; c < t.CW; c++) t.g[r].push(1);
      }
      function carve(r, c) {
        t.g[r][c] = 0;
        var dirs = [[-2, 0], [2, 0], [0, -2], [0, 2]].sort(function () { return Math.random() - 0.5; });
        for (var i = 0; i < 4; i++) {
          var nr = r + dirs[i][0], nc = c + dirs[i][1];
          if (nr > 0 && nc > 0 && nr < t.CH - 1 && nc < t.CW - 1 && t.g[nr][nc] === 1) {
            t.g[r + dirs[i][0] / 2][c + dirs[i][1] / 2] = 0;
            carve(nr, nc);
          }
        }
      }
      carve(1, 1);
      // тупики — кандидаты для ключей
      var ends = [];
      for (var rr = 1; rr < t.CH - 1; rr++) for (var cc = 1; cc < t.CW - 1; cc++) {
        if (t.g[rr][cc]) continue;
        var walls = 0;
        if (t.g[rr - 1][cc]) walls++; if (t.g[rr + 1][cc]) walls++;
        if (t.g[rr][cc - 1]) walls++; if (t.g[rr][cc + 1]) walls++;
        if (walls === 3 && (rr + cc) > 12) ends.push([rr, cc]);
      }
      t.keysLeft = 0;
      t.keyCells = [];
      while (t.keyCells.length < 3 && ends.length) {
        var k = ends.splice(irnd(0, ends.length - 1), 1)[0];
        if (k[0] === 1 && k[1] === 1) continue;
        t.keyCells.push(k);
      }
      t.keysLeft = t.keyCells.length;
      t.exit = { r: t.CH - 2, c: t.CW - 2 };
      t.g[t.CH - 2][t.CW - 2] = 0;
      t.p = { r: 1, c: 1, px: 1, py: 1, tx: 1, ty: 1, moving: false };
      t.time = 0;
      current.score = 0;
      current.hud = '';
    },
    tryMove: function (dr, dc) {
      var t = this, p = t.p;
      if (p.moving) return;
      var nr = p.r + dr, nc = p.c + dc;
      if (nr < 0 || nc < 0 || nr >= t.CH || nc >= t.CW || t.g[nr][nc]) return;
      p.r = nr; p.c = nc;
      p.moving = true;
    },
    update: function (dt) {
      var t = this, p = t.p;
      t.time += dt;
      current.hud = Math.floor(t.time) + ' s · ' + T('arcadeKeysLeft', 'keys') + ' ' + t.keysLeft;
      if (!p.moving) {
        if (keys['ArrowUp'] || keys['KeyW']) t.tryMove(-1, 0);
        else if (keys['ArrowDown'] || keys['KeyS']) t.tryMove(1, 0);
        else if (keys['ArrowLeft'] || keys['KeyA']) t.tryMove(0, -1);
        else if (keys['ArrowRight'] || keys['KeyD']) t.tryMove(0, 1);
      }
      var speed = dt * 11;
      if (p.moving) {
        var dx = p.c - p.px, dy = p.r - p.py;
        var dist = Math.hypot(dx, dy);
        if (dist <= speed) { p.px = p.c; p.py = p.r; p.moving = false; }
        else { p.px += dx / dist * speed; p.py += dy / dist * speed; }
      }
      // ключи
      for (var i = 0; i < t.keyCells.length; i++) {
        var k = t.keyCells[i];
        if (k && k[0] === p.r && k[1] === p.c) {
          t.keyCells[i] = null;
          t.keysLeft--;
          say(T('arcadeKeyGot', 'Key!'));
        }
      }
      // выход
      if (p.r === t.exit.r && p.c === t.exit.c && !p.moving) {
        if (t.keysLeft === 0) {
          current.won = true;
          current.score = 500 + Math.max(50, 300 - Math.floor(t.time) * 4);
          finishGame(current.score);
        } else say(T('arcadeNeedKeys', 'Collect all keys first!'));
      }
    },
    draw: function () {
      var t = this, p = t.p;
      for (var r = 0; r < t.CH; r++) for (var c = 0; c < t.CW; c++) {
        if (t.g[r][c]) {
          ctx.fillStyle = '#334155';
          ctx.fillRect(t.OFFX + c * t.CS, t.OFFY + r * t.CS, t.CS, t.CS);
        } else {
          ctx.fillStyle = 'rgba(148,163,184,.10)';
          ctx.fillRect(t.OFFX + c * t.CS, t.OFFY + r * t.CS, t.CS, t.CS);
        }
      }
      // ключи
      ctx.fillStyle = '#facc15';
      for (var i = 0; i < t.keyCells.length; i++) {
        var k = t.keyCells[i];
        if (!k) continue;
        ctx.beginPath();
        ctx.arc(t.OFFX + k[1] * t.CS + t.CS / 2, t.OFFY + k[0] * t.CS + t.CS / 2, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      // выход
      ctx.fillStyle = t.keysLeft ? '#64748b' : '#4ade80';
      ctx.fillRect(t.OFFX + t.exit.c * t.CS + 4, t.OFFY + t.exit.r * t.CS + 4, t.CS - 8, t.CS - 8);
      // игрок
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(t.OFFX + p.px * t.CS + t.CS / 2, t.OFFY + p.py * t.CS + t.CS / 2, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  /* ================================================================
     ДРОППЕР — идея «Secret Rooms and Droppers»
  ================================================================ */
  var dropper = {
    init: function () {
      var t = this;
      t.DEPTH = 3000;
      t.p = { x: W / 2, y: 40, vx: 0, vy: 60 };
      t.rows = [];
      t.genTop = 0;
      t.time = 0;
      t.dead = false;
      for (var y = 140; y < t.DEPTH + 400; y += 100) t.genRow(y);
      current.score = 0;
      current.hud = '';
    },
    genRow: function (y) {
      var t = this;
      var gap = rnd(90, 150);
      var gx = rnd(40, W - 40 - gap);
      var segs = [];
      if (gx > 30) segs.push({ x: 0, w: gx, sp: Math.random() < 0.22 });
      var right = W - (gx + gap);
      if (right > 30) segs.push({ x: gx + gap, w: right, sp: Math.random() < 0.22 });
      t.rows.push({ y: y, segs: segs });
    },
    update: function (dt) {
      var t = this, p = t.p;
      t.time += dt;
      p.vy = Math.min(430, 150 + t.time * 14);
      if (keys['ArrowLeft'] || keys['KeyA']) p.vx -= 900 * dt;
      if (keys['ArrowRight'] || keys['KeyD']) p.vx += 900 * dt;
      if (keys['ArrowDown'] || keys['KeyS']) p.vy += 300 * dt;
      p.vx = clamp(p.vx, -260, 260);
      if (!(keys['ArrowLeft'] || keys['KeyA'] || keys['ArrowRight'] || keys['KeyD'])) p.vx *= (1 - 2.2 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < 14) { p.x = 14; p.vx = 0; }
      if (p.x > W - 14) { p.x = W - 14; p.vx = 0; }
      // столкновения
      for (var i = 0; i < t.rows.length; i++) {
        var row = t.rows[i];
        if (p.y + 12 < row.y || p.y > row.y + 14) continue;
        for (var s = 0; s < row.segs.length; s++) {
          var sg = row.segs[s];
          if (p.x > sg.x - 10 && p.x < sg.x + sg.w + 10) {
            if (sg.sp) { finishGame(current.score); return; }   // шипы
            if (p.vy > 0 && p.y + 12 >= row.y && p.y < row.y + 14) {
              p.y = row.y - 12; p.vy = 30;                       // мягкая посадка
            }
          }
        }
      }
      var depth = Math.min(t.DEPTH, p.y);
      current.score = Math.floor(depth / 10);
      current.hud = current.score + ' / ' + (t.DEPTH / 100) + ' m';
      if (p.y >= t.DEPTH) {
        current.won = true;
        current.score += Math.max(0, 200 - Math.floor(t.time) * 2);
        finishGame(current.score);
      }
    },
    draw: function () {
      var t = this, p = t.p;
      var cam = clamp(p.y - 150, 0, t.DEPTH + 200);
      ctx.save();
      ctx.translate(0, -cam);
      for (var i = 0; i < t.rows.length; i++) {
        var row = t.rows[i];
        if (row.y < cam - 40 || row.y > cam + H + 40) continue;
        for (var s = 0; s < row.segs.length; s++) {
          var sg = row.segs[s];
          ctx.fillStyle = sg.sp ? '#ef4444' : '#64748b';
          ctx.fillRect(sg.x, row.y, sg.w, 14);
          if (sg.sp) {
            ctx.fillStyle = '#fca5a5';
            for (var sx = sg.x + 6; sx < sg.x + sg.w - 6; sx += 18) {
              ctx.beginPath();
              ctx.moveTo(sx, row.y + 14); ctx.lineTo(sx + 9, row.y); ctx.lineTo(sx + 18, row.y + 14);
              ctx.fill();
            }
          }
        }
      }
      // финиш
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(0, t.DEPTH, W, 16);
      // игрок
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  /* ================================================================
     ЛАВА — идея «Floor-is-lava parkour mode»
  ================================================================ */
  var lava = {
    init: function () {
      var t = this;
      t.p = { x: W / 2, y: 380, vx: 0, vy: 0, onGround: false };
      t.plats = [{ x: W / 2 - 150, y: 410, w: 300, spring: false }];
      t.genUp = 380;
      t.lavaY = H + 60;
      t.time = 0;
      t.topY = 380;
      current.score = 0;
      current.hud = '';
    },
    update: function (dt) {
      var t = this, p = t.p;
      t.time += dt;
      // генерация платформ вверх
      while (t.genUp > p.y - 900) {
        t.genUp -= rnd(95, 135);
        var w = rnd(100, 180);
        t.plats.push({ x: rnd(20, W - 20 - w), y: t.genUp, w: w, spring: Math.random() < 0.12 });
      }
      // движение
      var ax = 0;
      if (keys['ArrowLeft'] || keys['KeyA']) ax -= 1500;
      if (keys['ArrowRight'] || keys['KeyD']) ax += 1500;
      p.vx = clamp(p.vx + ax * dt, -240, 240);
      if (!(keys['ArrowLeft'] || keys['KeyA'] || keys['ArrowRight'] || keys['KeyD'])) p.vx *= (1 - 3 * dt);
      if ((keys['ArrowUp'] || keys['KeyW'] || keys['Space']) && p.onGround) {
        p.vy = -520; p.onGround = false;
      }
      p.vy += 1250 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < 12) { p.x = 12; p.vx = 0; }
      if (p.x > W - 12) { p.x = W - 12; p.vx = 0; }
      // платформы: приземление только сверху
      p.onGround = false;
      if (p.vy >= 0) {
        for (var i = 0; i < t.plats.length; i++) {
          var pl = t.plats[i];
          if (p.x > pl.x - 8 && p.x < pl.x + pl.w + 8 && p.y + 12 >= pl.y && p.y + 12 <= pl.y + 16) {
            p.y = pl.y - 12;
            if (pl.spring) { p.vy = -760; say(T('arcadeSpring', 'Spring!')); }
            else { p.vy = 0; p.onGround = true; }
            break;
          }
        }
      }
      // лава поднимается
      t.lavaY -= (26 + t.time * 1.1) * dt;
      if (p.y > t.lavaY) { finishGame(current.score); return; }
      // счёт — высота в метрах
      t.topY = Math.min(t.topY, p.y);
      current.score = Math.floor((380 - t.topY) / 10);
      current.hud = current.score + ' m';
      // убрать далеко ушедшие платформы
      if (t.plats.length > 60) t.plats.splice(0, 20);
    },
    draw: function () {
      var t = this, p = t.p;
      var cam = p.y - H * 0.62;
      ctx.save();
      ctx.translate(0, -cam);
      for (var i = 0; i < t.plats.length; i++) {
        var pl = t.plats[i];
        if (pl.y < cam - 40 || pl.y > cam + H + 40) continue;
        ctx.fillStyle = pl.spring ? '#c084fc' : '#64748b';
        ctx.fillRect(pl.x, pl.y, pl.w, 14);
      }
      // лава с волнами
      var grd = ctx.createLinearGradient(0, t.lavaY - 14, 0, t.lavaY + 40);
      grd.addColorStop(0, '#f97316');
      grd.addColorStop(1, '#dc2626');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(0, t.lavaY + 200);
      for (var x = 0; x <= W; x += 24) ctx.lineTo(x, t.lavaY + Math.sin(x / 34 + Date.now() / 240) * 6);
      ctx.lineTo(W, t.lavaY + 200);
      ctx.fill();
      // игрок
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  /* ================================================================
     ТУРНИР — идея «Официальный турнир»: сетка из 4, боты, финал
  ================================================================ */
  var tourney = {
    BOTS: ['Rico', 'Max', 'Leo'],
    init: function () {
      var t = this;
      t.round = 'semi';
      t.pendingRound = false;
      t.opponent = 'Rico';
      t.discipline = pick(['clicker', 'lava', 'dropper']);
      t.botScore = t.botEstimate(t.discipline, false);
      t.winnerOther = Math.random() < 0.5 ? 'Max' : 'Leo';
      current.score = 0;
      current.won = false;
      current.hud = '';
      t.showBracket(T('arcadeSemifinal', 'Semifinal') + ': ' + T('arcadeYou', 'You') + ' vs ' + t.opponent + ' — ' + t.gameName(t.discipline));
    },
    gameName: function (id) { return T(id === 'clicker' ? 'arcadeClicker' : id === 'lava' ? 'arcadeLava' : 'arcadeDropper', id); },
    botEstimate: function (id, final) {
      if (id === 'clicker') return irnd(16, final ? 30 : 26);
      if (id === 'lava') return irnd(60, final ? 170 : 130);
      return irnd(100, final ? 230 : 190);   // dropper
    },
    showBracket: function (title) {
      var t = this;
      running = false;
      current.overTitle = T('arcadeTourney', 'Tournament');
      current.overScoreText = title + ' · ' + T('arcadeBotScored', 'Bot scored') + ': ' + t.botScore;
      current.overCoinsText = T('arcadeBeatIt', 'Beat that score to advance!');
      $('arOverTitle').textContent = current.overTitle;
      $('arOverScore').textContent = current.overScoreText;
      $('arOverCoins').textContent = current.overCoinsText;
      $('arOverAgain').textContent = T('arcadeStart', 'Start');
      $('arOver').style.display = '';
      t.pendingRound = true;
    },
    again: function () {
      var t = this;
      t.pendingRound = false;
      current.overTitle = current.overScoreText = current.overCoinsText = '';
      $('arOver').style.display = 'none';
      start(t.discipline, { tourney: true, onEnd: function (score) { t.roundEnd(score); } });
    },
    roundEnd: function (score) {
      var t = this;
      if (score > t.botScore) {
        if (t.round === 'semi') {
          // выход в финал: новый соперник и новая дисциплина
          t.round = 'final';
          t.opponent = t.winnerOther;
          t.discipline = pick(['clicker', 'lava', 'dropper']);
          t.botScore = t.botEstimate(t.discipline, true);
          t.showBracket(T('arcadeFinal', 'Final') + ': ' + T('arcadeYou', 'You') + ' vs ' + t.opponent + ' — ' + t.gameName(t.discipline));
          return;
        }
        // победа в финале — сервер начисляет монеты за score 1
        current.won = true;
        current.overTitle = T('arcadeChampion', 'Champion!');
        current.overScoreText = T('arcadeTrophy', 'Trophy won!');
        current.overCoinsText = '';
        submitScore('tourney', 1);
      } else {
        current.won = false;
        current.overTitle = T('arcadeEliminated', 'You are out');
        current.overScoreText = T('arcadeBotScored', 'Bot scored') + ' ' + t.botScore + ' — ' + T('arcadeYou', 'You') + ' ' + Math.floor(score);
        current.overCoinsText = '';
        submitScore('tourney', 0);
      }
    },
    key: function () {},
    update: function () {},
    draw: function () {
      // простая схема сетки на паузе
      var t = this;
      ctx.strokeStyle = 'rgba(148,163,184,.6)';
      ctx.fillStyle = 'rgba(248,250,252,.9)';
      ctx.font = '14px system-ui, sans-serif';
      var pairs = t.round === 'semi'
        ? [[T('arcadeYou', 'You'), t.opponent], ['Max', 'Leo']]
        : [[t.opponent, T('arcadeYou', 'You')]];
      for (var i = 0; i < pairs.length; i++) {
        var y = 150 + i * 90;
        ctx.strokeRect(160, y, 170, 40);
        ctx.strokeRect(390, y, 170, 40);
        ctx.fillText(pairs[i][0], 175, y + 26);
        ctx.fillText(pairs[i][1], 405, y + 26);
        ctx.beginPath();
        ctx.moveTo(330, y + 20); ctx.lineTo(390, y + 20);
        ctx.stroke();
      }
    }
  };

  var GAME_IMPL = { tetris: tetris, match3: match3, clicker: clicker, bomber: bomber, maze: maze, dropper: dropper, lava: lava, tourney: tourney };

  /* ================================================================
     ПЕСОЧНИЦА — идея с фото игрока (IMG_3205): общий двор-мир, где стоят
     таблички («WELCOME»), скамейки, дерево и дорожный указатель, а вокруг
     ходят другие игроки. Здесь — одиночная песочница в том же духе: ходи,
     ставь таблички/скамейки/деревья/указатели мышью или тапом, табличку
     можно перекрасить кликом, инструмент меняется пробелом. Постройки
     сохраняются в браузере и остаются при следующем визите.
  ================================================================ */
  var sandbox = {
    GROUND: 416,
    /* Копалка (фото IMG_3156: ночной двор, один копает ямку — «Go away,
       I'm digging!»): инструменты dig/night. Ямки сохраняются во дворе. */
    TOOLS: ['sign', 'bench', 'tree', 'roadsign', 'dig', 'night', 'erase'],
    SIGN_TEXTS: ['WELCOME', 'AIBROFIST', 'RACE THIS WAY', 'NICE MAP', 'HI!'],
    DEFAULTS: [
      { type: 'sign', x: 360, text: 'WELCOME' },
      { type: 'bench', x: 190 },
      { type: 'tree', x: 92 },
      { type: 'roadsign', x: 588 }
    ],
    BOTS: ['Bro', 'guest000', 'DevL', 'NoName_0'],
    init: function () {
      var t = this;
      t.tool = 0;
      t.night = false; t.holes = []; t.dugAt = 0;
      t.p = { x: 320, y: t.GROUND, vx: 0, vy: 0, face: 1, walk: 0, pjump: false };
      t.bots = [];
      var bx = [120, 260, 480, 640];
      for (var i = 0; i < t.BOTS.length; i++) {
        t.bots.push({ name: t.BOTS[i], x: bx[i], y: t.GROUND, vx: 0, vy: 0, face: 1, walk: 0,
                      wait: 2000 + Math.random() * 3000, dir: Math.random() < 0.5 ? -1 : 1 });
      }
      var saved = null;
      try { saved = JSON.parse(localStorage.getItem('bfArcadeSandbox') || 'null'); } catch (e) {}
      t.objs = (saved && Array.isArray(saved.objs) && saved.objs.length) ? saved.objs.slice(0, 12) : t.DEFAULTS.slice();
      if (saved && Array.isArray(saved.holes)) t.holes = saved.holes.slice(0, 8);
      t.night = !!(saved && saved.night);
      current.hud = T('arcadeSandboxTool', 'Tool') + ': ' + T('arcadeSandbox_' + t.TOOLS[t.tool], t.TOOLS[t.tool]);
      say(T('arcadeSandboxTip', 'Space: change tool. Click: place. Click a sign to repaint it.'));
    },
    key: function (code, down) {
      if (!down) return;
      var t = this;
      if (code === 'Space') {
        t.tool = (t.tool + 1) % t.TOOLS.length;
        current.hud = T('arcadeSandboxTool', 'Tool') + ': ' + T('arcadeSandbox_' + t.TOOLS[t.tool], t.TOOLS[t.tool]);
      }
    },
    point: function (x, y) {
      var t = this;
      if (t.TOOLS[t.tool] === 'night') {
        /* Ночь (фото IMG_3156): переключение дня и ночи во дворе */
        t.night = !t.night; t.save();
        say(t.night ? T('arcadeSandboxNightOn', 'Night falls over the yard.') : T('arcadeSandboxNightOff', 'Morning again.'));
        return;
      }
      if (t.TOOLS[t.tool] === 'dig') {
        if (y <= t.GROUND && Math.abs(x - (t.p ? t.p.x : x)) > 90) {
          say(T('arcadeSandboxDigNear', 'Dig right next to your character.'));
          return;
        }
        var hx = Math.max(30, Math.min(690, Math.round(x / 10) * 10));
        for (var d = 0; d < t.holes.length; d++) if (Math.abs(t.holes[d].x - hx) < 30) return;   // тут уже копали
        if (t.holes.length >= 8) { say(T('arcadeSandboxDigFull', 'Too many holes — the yard will cave in.')); return; }
        t.holes.push({ x: hx, w: 46, d: 1 });
        t.dugAt = Date.now();
        t.save();
        return;
      }
      if (y > t.GROUND) return;
      // клик по существующей табличке: следующий текст (в любом инструменте)
      for (var i = 0; i < t.objs.length; i++) {
        var o = t.objs[i];
        if (o.type === 'sign' && Math.abs(x - o.x) < 58 && y > t.GROUND - 74) {
          o.text = t.SIGN_TEXTS[(t.SIGN_TEXTS.indexOf(o.text) + 1) % t.SIGN_TEXTS.length];
          t.save(); return;
        }
      }
      if (t.TOOLS[t.tool] === 'erase') {
        for (var j = 0; j < t.objs.length; j++) {
          var e = t.objs[j];
          if (Math.abs(x - e.x) < 40) { t.objs.splice(j, 1); t.save(); return; }
        }
        return;
      }
      if (t.objs.length >= 12) { say(T('arcadeSandboxFull', 'The yard is full — erase something first.')); return; }
      var snap = Math.max(30, Math.min(690, Math.round(x / 10) * 10));
      for (var k = 0; k < t.objs.length; k++) if (Math.abs(t.objs[k].x - snap) < 24) return;   // не лепим вплотную
      t.objs.push(t.TOOLS[t.tool] === 'sign' ? { type: 'sign', x: snap, text: 'HI!' } : { type: t.TOOLS[t.tool], x: snap });
      t.save();
    },
    save: function () {
      try { localStorage.setItem('bfArcadeSandbox', JSON.stringify({ objs: this.objs, holes: this.holes || [], night: !!this.night })); } catch (e) {}
    },
    step: function (c, dt, isBot) {
      var t = this, G = 1400, JUMP = 430;
      if (isBot) {
        if (c.y >= t.GROUND) {
          c.wait -= dt * 1000;
          if (c.wait <= 0) {
            /* новый «план» на следующий интервал: направление, иногда
               просто стоит, изредка подпрыгивает (как прохожие на фото) */
            c.dir = Math.random() < 0.5 ? -1 : 1;
            c.vx = Math.random() < 0.3 ? 0 : c.dir * 46;
            c.wait = 1800 + Math.random() * 3600;
            if (c.vx && Math.random() < 0.3 && !c.vy) c.vy = -JUMP * 0.8;
          }
        }
      } else {
        var L = keys.ArrowLeft || keys.KeyA, R = keys.ArrowRight || keys.KeyD;
        c.vx = (R ? 150 : 0) - (L ? 150 : 0);
        if ((keys.ArrowUp || keys.KeyW) && c.y >= t.GROUND && !c.pjump) { c.vy = -JUMP; c.pjump = true; }
        if (c.vx) c.face = c.vx > 0 ? 1 : -1;
      }
      c.vy += G * dt;                 // гравитация: без неё прыжок не возвращает на землю
      c.x = Math.max(20, Math.min(700, c.x + c.vx * dt));
      c.y += c.vy * dt;
      if (c.y >= t.GROUND) { c.y = t.GROUND; c.vy = 0; if (!isBot) c.pjump = false; }
      if (c.vx) c.walk += dt * 9; else c.walk = 0;
    },
    update: function (dt) {
      var t = this;
      t.step(t.p, dt, false);
      for (var i = 0; i < t.bots.length; i++) t.step(t.bots[i], dt, true);
    },
    stick: function (ctx, x, y, face, walk, col) {
      // человек-палочка (как на фото): голова, тело, шагающие ноги и руки
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      var sw = walk ? Math.sin(walk) * 5 : 0;
      ctx.beginPath(); ctx.arc(x, y - 34, 7, 0, 6.2832); ctx.fill();               // голова
      ctx.beginPath(); ctx.moveTo(x, y - 27); ctx.lineTo(x, y - 12); ctx.stroke(); // тело
      ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.lineTo(x - 5 + sw, y); ctx.moveTo(x, y - 12); ctx.lineTo(x + 5 - sw, y); ctx.stroke(); // ноги
      ctx.beginPath(); ctx.moveTo(x, y - 24); ctx.lineTo(x - 6 - sw * 0.6, y - 15); ctx.moveTo(x, y - 24); ctx.lineTo(x + 6 + sw * 0.6, y - 15); ctx.stroke(); // руки
      return y - 34;   // уровень глаз для подписи
    },
    label: function (ctx, x, y, txt, col) {
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = col;
      ctx.fillText(txt, x, y - 8);
      ctx.textAlign = 'left';
    },
    draw: function (ctx) {
      var t = this;
      /* Ночь (фото IMG_3156): тёмно-синее небо со звёздами вместо светлого */
      if (t.night) {
        ctx.fillStyle = '#1e2a52'; ctx.fillRect(0, 0, 720, t.GROUND);
        ctx.fillStyle = '#e2e8f0';
        for (var s = 0; s < 26; s++) {
          var sx = (s * 173) % 700 + 10, sy = (s * 97) % (t.GROUND - 120) + 20;
          ctx.fillRect(sx, sy, 2, 2);
        }
        ctx.beginPath(); ctx.arc(640, 70, 22, 0, 6.2832); ctx.fillStyle = '#f1f5f9'; ctx.fill();
        ctx.beginPath(); ctx.arc(632, 64, 18, 0, 6.2832); ctx.fillStyle = '#1e2a52'; ctx.fill();
      }
      /* земля: тёмная полоса с белой кромкой — строго, как весь сайт */
      ctx.fillStyle = t.night ? '#12233c' : '#1e293b'; ctx.fillRect(0, t.GROUND, 720, 480 - t.GROUND);
      ctx.fillStyle = '#f5f5f5'; ctx.fillRect(0, t.GROUND, 720, 2);
      /* ямки (фото IMG_3156: «Go away, I'm digging!»): тёмные ниши в грунте
         с земляными краями — копаются инструментом dig рядом с персонажем */
      var holes = (t.holes || []).slice().sort(function (a, b) { return a.x - b.x; });
      for (var h = 0; h < holes.length; h++) {
        var ho = holes[h], hw = ho.w || 46, hh = 16 + (ho.d || 1) * 8;
        ctx.fillStyle = '#0b1220'; ctx.fillRect(ho.x - hw / 2, t.GROUND + 2, hw, hh);
        ctx.fillStyle = '#3f2a12';
        ctx.fillRect(ho.x - hw / 2, t.GROUND + 2, 4, hh);
        ctx.fillRect(ho.x + hw / 2 - 4, t.GROUND + 2, 4, hh);
        ctx.fillRect(ho.x - hw / 2, t.GROUND + hh, hw, 3);
      }
      /* дорога справа (как на фото): серая полоса с разметкой */
      ctx.save();
      ctx.translate(660, t.GROUND); ctx.rotate(-0.5);
      ctx.fillStyle = '#334155'; ctx.fillRect(-26, -240, 130, 240);
      ctx.strokeStyle = '#f5f5f5'; ctx.setLineDash([12, 10]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(36, -240); ctx.lineTo(36, 0); ctx.stroke();
      ctx.restore();
      // объекты по x — дальние не перекрывают ближние
      var objs = t.objs.slice().sort(function (a, b) { return a.x - b.x; });
      for (var i = 0; i < objs.length; i++) {
        var o = objs[i];
        if (o.type === 'sign') {
          ctx.fillStyle = '#5b3a1a'; ctx.fillRect(o.x - 3, t.GROUND - 40, 6, 40);
          ctx.fillStyle = '#450a0a'; ctx.strokeStyle = '#f87171'; ctx.lineWidth = 2;
          ctx.fillRect(o.x - 55, t.GROUND - 74, 110, 36); ctx.strokeRect(o.x - 55, t.GROUND - 74, 110, 36);
          ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = '#f87171';
          ctx.fillText(o.text || 'WELCOME', o.x, t.GROUND - 56);
          ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        } else if (o.type === 'bench') {
          ctx.fillStyle = '#7c4a21';
          ctx.fillRect(o.x - 34, t.GROUND - 26, 68, 8);
          ctx.fillRect(o.x - 34, t.GROUND - 44, 68, 7);
          ctx.fillRect(o.x - 34, t.GROUND - 44, 5, 19); ctx.fillRect(o.x + 29, t.GROUND - 44, 5, 19);
          ctx.fillRect(o.x - 30, t.GROUND - 18, 6, 18); ctx.fillRect(o.x + 24, t.GROUND - 18, 6, 18);
        } else if (o.type === 'tree') {
          ctx.fillStyle = '#7c4a21'; ctx.fillRect(o.x - 7, t.GROUND - 46, 14, 46);
          ctx.fillStyle = '#22c55e';
          ctx.beginPath(); ctx.arc(o.x, t.GROUND - 66, 26, 0, 6.2832); ctx.fill();
          ctx.beginPath(); ctx.arc(o.x - 16, t.GROUND - 50, 16, 0, 6.2832); ctx.fill();
          ctx.beginPath(); ctx.arc(o.x + 16, t.GROUND - 50, 16, 0, 6.2832); ctx.fill();
        } else if (o.type === 'roadsign') {
          ctx.fillStyle = '#94a3b8'; ctx.fillRect(o.x - 3, t.GROUND - 66, 6, 66);
          ctx.fillStyle = '#1d4ed8'; ctx.strokeStyle = '#f5f5f5'; ctx.lineWidth = 2;
          ctx.fillRect(o.x - 58, t.GROUND - 104, 116, 42); ctx.strokeRect(o.x - 58, t.GROUND - 104, 116, 42);
          ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = '#f5f5f5';
          ctx.fillText('\u2190 ' + T('arcadeSandboxSpawn', 'SPAWN'), o.x, t.GROUND - 96);
          ctx.fillText(T('arcadeSandboxParkour', 'PARKOUR') + ' \u2192', o.x, t.GROUND - 80);
          ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        }
      }
      // боты с никами (как на фото) и игрок
      for (var b = 0; b < t.bots.length; b++) {
        var bo = t.bots[b];
        var eyeB = t.stick(ctx, bo.x, bo.y, bo.face, bo.walk, '#cbd5e1');
        t.label(ctx, bo.x, eyeB, bo.name, '#94a3b8');
      }
      var p = t.p || { x: 320, y: t.GROUND, face: 1, walk: 0 };
      var eyeP = t.stick(ctx, p.x, p.y, p.face, p.walk, '#f5f5f5');
      t.label(ctx, p.x, eyeP, T('arcadeSandboxYou', 'You'), '#f5f5f5');
      /* Реплика копающего (фото IMG_3156): после копки в ночи персонаж отвечает
         прохожему — «Go away, I'm digging!», а тот — «it's already night». */
      if (t.night && t.dugAt && Date.now() - t.dugAt < 4200) {
        var nb = null, nd = 1e9;
        for (var q = 0; q < t.bots.length; q++) {
          var dxb = t.bots[q].x - p.x, ddb = dxb * dxb;
          if (ddb < nd) { nd = ddb; nb = t.bots[q]; }
        }
        t.bubble(ctx, p.x, p.y - 52, T('arcadeSandboxDigging', "Go away, I'm digging!"), '#f5f5f5');
        if (nb) t.bubble(ctx, nb.x, nb.y - 52, T('arcadeSandboxNightIt', "it's already night"), '#cbd5e1');
      }
      // подсказка выбранного инструмента под полем HUD
      ctx.font = 'bold 12px system-ui, sans-serif'; ctx.fillStyle = '#94a3b8';
      ctx.fillText(T('arcadeSandboxSpace', 'Space = next tool'), 14, 470);
    },
    /* Речевой пузырь с хвостиком, как в комиксах на фото */
    bubble: function (ctx, x, y, txt, col) {
      ctx.font = 'bold 11px system-ui, sans-serif';
      var w = ctx.measureText(txt).width + 16;
      ctx.fillStyle = 'rgba(255,255,255,.94)';
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.rect(x - w / 2, y - 26, w, 22);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 4); ctx.lineTo(x, y + 4); ctx.lineTo(x + 4, y - 4);
      ctx.fillStyle = 'rgba(255,255,255,.94)'; ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, x, y - 15);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }
  };
  GAME_IMPL.sandbox = sandbox;   // как у гаунтлета: регистрация после объявления


  /* ================================================================
     ГАУНТЛЕТ — идея «challenges mode where players compete in several
     different challenges and there'll be a winner or 3 places»: три круга
     разных дисциплин против четырёх братьев; после каждого круга выбывает
     худший. Финал — подиум: топ-3 забирает монеты (золото/серебро/бронза).
  ================================================================ */
  function gauntletName(id) {
    return T(id === 'clicker' ? 'arcadeClicker' : id === 'lava' ? 'arcadeLava' : 'arcadeDropper', id);
  }
  var gauntlet = {
    BOTS: ['Rico', 'Max', 'Leo', 'Adele'],
    init: function () {
      var t = this;
      t.stage = 0;
      t.pendingRound = false;
      t.plan = [];
      var list = ['dropper', 'lava', 'clicker'];
      for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var s = list[i]; list[i] = list[j]; list[j] = s; }
      t.plan = list;
      t.alive = [T('arcadeYou', 'You')].concat(t.BOTS.slice());
      current.score = 0;
      current.won = false;
      current.hud = '';
      t.showStage();
    },
    botScore: function (id, stage) {
      // братья примерно одного уровня с игроком: сильнее к финалу
      if (id === 'clicker') return irnd(9 + stage * 3, 21 + stage * 4);
      if (id === 'lava') return irnd(40 + stage * 18, 105 + stage * 26);
      return irnd(75 + stage * 25, 165 + stage * 28);   // dropper
    },
    showStage: function () {
      var t = this;
      running = false;
      var d = t.plan[t.stage];
      current.overTitle = T('arcadeGauntlet', 'Gauntlet');
      current.overScoreText = T('arcadeRoundN', 'Round {n} of 3').replace('{n}', t.stage + 1)
        + ' — ' + gauntletName(d)
        + ' · ' + T('arcadeAliveN', '{n} bros left').replace('{n}', t.alive.length);
      current.overCoinsText = t.stage === 2
        ? T('arcadePodiumHint', 'The top 3 of the final take the podium!')
        : T('arcadeWorstOut', 'The weakest of the round drops out.');
      $('arOverTitle').textContent = current.overTitle;
      $('arOverScore').textContent = current.overScoreText;
      $('arOverCoins').textContent = current.overCoinsText;
      $('arOverAgain').textContent = T('arcadeStart', 'Start');
      $('arOver').style.display = '';
      t.pendingRound = true;
    },
    again: function () {
      var t = this;
      t.pendingRound = false;
      current.overTitle = current.overScoreText = current.overCoinsText = '';
      $('arOver').style.display = 'none';
      start(t.plan[t.stage], { gauntlet: true, onEnd: function (score) { t.stageEnd(score); } });
    },
    stageEnd: function (myScore) {
      var t = this, you = T('arcadeYou', 'You');
      var scores = {};
      scores[you] = Math.floor(myScore);
      t.BOTS.forEach(function (b) { if (t.alive.indexOf(b) !== -1) scores[b] = t.botScore(t.plan[t.stage], t.stage); });
      // итоги круга: сортируем живых по счёту круга
      var board = t.alive.slice().sort(function (a, b) { return scores[b] - scores[a]; });
      t.lastBoard = board;
      t.lastScores = scores;
      var eliminated = board[board.length - 1];
      t.alive = board.slice(0, board.length - 1);
      var d = t.plan[t.stage];
      if (eliminated === you) {
        current.won = false;
        current.overTitle = T('arcadeEliminated', 'You are out');
        current.overScoreText = T('arcadeGauntletOut', '{r}: you scored {s} — the weakest of the round drops out.')
          .replace('{r}', gauntletName(d)).replace('{s}', Math.floor(myScore));
        current.overCoinsText = T('arcadeGauntletTry', 'Every bro drops out sometimes. Try again!');
        submitScore('gauntlet', 0);
        return;
      }
      if (t.stage < 2) {
        t.stage++;
        t.showStage();
        return;
      }
      // финал: подиум из трёх лучших по счёту финального круга
      var podium = t.alive.slice(0, 3);
      var place = podium.indexOf(you) + 1;          // 1..3 — финалист всегда на подиуме
      current.won = place === 1;
      current.overTitle = T('arcadePodium', 'Podium');
      current.overScoreText = podium.map(function (n, i) { return (i + 1) + '. ' + n + ' — ' + scores[n]; }).join('  ·  ');
      current.overCoinsText = place === 1 ? T('arcadeGoldTxt', 'Gold! The gauntlet is yours.')
        : place === 2 ? T('arcadeSilverTxt', 'Silver finish — so close to the top!')
        : T('arcadeBronzeTxt', 'Bronze on the podium — well fought!');
      submitScore('gauntlet', place);
    },
    key: function () {},
    update: function () {},
    draw: function () {
      // табло между кругами: кто ещё в игре и как прошёл последний круг
      var t = this;
      ctx.fillStyle = 'rgba(248,250,252,.9)';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(T('arcadeGauntlet', 'Gauntlet') + ' — ' + T('arcadeRoundN', 'Round {n} of 3').replace('{n}', t.stage + 1), W / 2, 60);
      ctx.font = '14px system-ui, sans-serif';
      var list = t.lastBoard && t.lastBoard.length ? t.lastBoard : t.alive;
      for (var i = 0; i < list.length; i++) {
        var y = 120 + i * 44, me = list[i] === T('arcadeYou', 'You');
        ctx.fillStyle = me ? 'rgba(56,189,248,.18)' : 'rgba(148,163,184,.10)';
        ctx.strokeStyle = me ? '#38bdf8' : 'rgba(148,163,184,.55)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(180, y, 360, 34, 9); else ctx.rect(180, y, 360, 34);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f5f5f5';
        ctx.textAlign = 'left';
        ctx.fillText((i + 1) + '. ' + list[i], 200, y + 22);
        if (t.lastScores && t.lastScores[list[i]] !== undefined) {
          ctx.textAlign = 'right';
          ctx.fillText(String(t.lastScores[list[i]]), 520, y + 22);
        }
      }
      ctx.textAlign = 'left';
    }
  };
  /* гаунтлет объявлен выше в этом блоке — добавляем его в общий список игр */
  GAME_IMPL.gauntlet = gauntlet;

  /* ================= кнопки оверлея ================= */
  function onAgain() {
    if (current && current.id === 'tourney' && tourney.pendingRound) { tourney.again(); return; }
    if (current && current.id === 'gauntlet' && gauntlet.pendingRound) { gauntlet.again(); return; }
    start(current.id);
  }

  /* ================= инициализация страницы ================= */
  function buildMenu() {
    var grid = $('arGrid');
    var ids = Object.keys(GAMES);
    var html = '';
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      html += '<div class="arCard">'
        + '<canvas class="arIcon" data-g="' + id + '" width="86" height="54"></canvas>'
        + '<div class="arName" data-i18n="arcade_' + id + '">' + T('arcade_' + id, id) + '</div>'
        + '<div class="arHintText">' + T(GAMES[id].hint, '') + '</div>'
        + '<div class="arBest" id="arBest_' + id + '"></div>'
        + '<button class="bfBtn" data-play="' + id + '">' + T('arcadePlay', 'Play') + '</button>'
        + '</div>';
    }
    grid.innerHTML = html;
    grid.dataset.built = '1';
    // мини-иконки игр
    for (var j = 0; j < ids.length; j++) drawIcon(grid.querySelectorAll('canvas.arIcon')[j], ids[j]);
    grid.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('[data-play]');
      if (b) start(b.getAttribute('data-play'));
    });
    paintMenu();
  }

  // маленькие пиктограммы игр в карточках (без эмодзи, рисуем формами)
  function drawIcon(c, id) {
    if (!c) return;
    var x = c.getContext('2d');
    x.clearRect(0, 0, 86, 54);
    x.fillStyle = 'rgba(148,163,184,.25)';
    if (id === 'tetris') { x.fillRect(20, 8, 14, 14); x.fillRect(34, 8, 14, 14); x.fillRect(34, 22, 14, 14); x.fillStyle = '#38bdf8'; x.fillRect(20, 22, 14, 14); }
    else if (id === 'match3') {
      var cols = ['#38bdf8', '#f472b6', '#facc15'];
      for (var i = 0; i < 3; i++) { x.fillStyle = cols[i]; x.beginPath(); x.arc(24 + i * 18, 27, 8, 0, Math.PI * 2); x.fill(); }
    } else if (id === 'clicker') { x.fillStyle = '#fbbf24'; x.beginPath(); x.arc(43, 27, 14, 0, Math.PI * 2); x.fill(); }
    else if (id === 'bomber') { x.fillStyle = '#0f172a'; x.beginPath(); x.arc(43, 27, 13, 0, Math.PI * 2); x.fill(); x.fillStyle = '#ef4444'; x.fillRect(41, 8, 4, 8); }
    else if (id === 'maze') { x.strokeStyle = '#94a3b8'; x.strokeRect(22, 10, 42, 34); x.fillRect(30, 18, 8, 8); x.fillRect(48, 30, 8, 8); }
    else if (id === 'dropper') { x.fillRect(14, 8, 24, 8); x.fillRect(48, 22, 24, 8); x.fillRect(14, 36, 24, 8); x.fillStyle = '#38bdf8'; x.beginPath(); x.arc(43, 30, 7, 0, Math.PI * 2); x.fill(); }
    else if (id === 'lava') { x.fillStyle = '#f97316'; x.fillRect(14, 38, 58, 10); x.fillStyle = '#64748b'; x.fillRect(30, 18, 26, 8); x.fillStyle = '#38bdf8'; x.beginPath(); x.arc(43, 12, 6, 0, Math.PI * 2); x.fill(); }
    else if (id === 'tourney') { x.fillStyle = '#facc15'; x.beginPath(); x.arc(43, 27, 13, 0, Math.PI * 2); x.fill(); x.fillStyle = '#eab308'; x.fillRect(38, 10, 10, 8); x.fillRect(34, 8, 18, 4); }
    else if (id === 'gauntlet') { // подиум: золото-серебро-бронза
      x.fillStyle = '#facc15'; x.fillRect(33, 14, 20, 26);
      x.fillStyle = '#cbd5e1'; x.fillRect(15, 22, 18, 18);
      x.fillStyle = '#d97706'; x.fillRect(53, 26, 18, 14);
    }
    else if (id === 'sandbox') { // табличка на столбике и человек-палочка
      x.fillStyle = '#7c4a21'; x.fillRect(30, 20, 5, 30);
      x.fillStyle = '#450a0a'; x.fillRect(14, 4, 42, 18);
      x.strokeStyle = '#f87171'; x.lineWidth = 2; x.strokeRect(14, 4, 42, 18);
      x.fillStyle = '#f87171'; x.font = 'bold 8px system-ui, sans-serif'; x.textAlign = 'center';
      x.fillText('HI!', 35, 17); x.textAlign = 'left';
      x.strokeStyle = '#f5f5f5'; x.lineWidth = 2; x.lineCap = 'round';
      x.beginPath(); x.arc(60, 26, 5, 0, Math.PI * 2); x.fill();
      x.beginPath(); x.moveTo(60, 31); x.lineTo(60, 42); x.moveTo(60, 42); x.lineTo(55, 50); x.moveTo(60, 42); x.lineTo(65, 50); x.stroke();
    }
  }

  function init() {
    cv = $('arCanvas');
    if (!cv) return;
    ctx = cv.getContext('2d');
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    cv.addEventListener('pointerdown', onPointer);
    $('arBack').addEventListener('click', toMenu);
    $('arOverMenu').addEventListener('click', toMenu);
    $('arOverAgain').addEventListener('click', onAgain);
    var tb = document.querySelectorAll('[data-key-em]');
    for (var i = 0; i < tb.length; i++) {
      (function (el) {
        el.addEventListener('click', function (e) { e.preventDefault(); touchBtn(el.getAttribute('data-key-em')); });
      })(tb[i]);
    }
    buildMenu();
    loadStatus();
    /* Прямой запуск с карточки Sandbox на главной (фото IMG_3165):
       ссылка arcade?play=sandbox открывает список и сразу стартует игру. */
    var play = (location.search.match(/[?&]play=([a-z]+)/) || [])[1];
    if (play && GAMES[play]) start(play);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

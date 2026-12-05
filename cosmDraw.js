/* Рисование косметики (см. cosmShop.js на сервере): шляпы, плащи и крылья, свечение — на самой
   фигурке; след и питомец — в мире, позади игрока. Фигурка — голова-круг сверху и тело ниже
   (figure() в движке), w×h ≈ 30×100; face — куда смотрит (1 вправо, −1 влево). */
(function () {
  'use strict';
  var NAMES = {
    hat_party: 'Party hat', hat_cap: 'Cap', hat_beanie: 'Beanie', hat_top: 'Top hat', hat_crown: 'Crown',
    cape_red: 'Red cape', cape_blue: 'Blue cape', wings_bat: 'Bat wings', wings_angel: 'Angel wings',
    trail_spark: 'Sparkle trail', trail_fire: 'Fire trail', trail_rainbow: 'Rainbow trail',
    pet_slime: 'Pet slime', pet_cat: 'Pet cat', pet_dog: 'Pet dog',
    death_confetti: 'Confetti death', death_ghost: 'Ghost death', glow_rgb: 'Rainbow glow',
    nick_gold: 'Golden nick', nick_glow: 'Glowing nick',
    jetpack: 'Jetpack', jetpack_gold: 'Golden jetpack',
    guitar: 'Electric guitar', speaker: 'Amp speaker'
  };
  function hat(ctx, id, w, h, face) {
    var r = w / 2, cx = w / 2, top = 0;
    ctx.save();
    if (id === 'hat_party') {
      ctx.fillStyle = '#ec4899'; ctx.beginPath(); ctx.moveTo(cx - r * 0.75, top + r * 0.35); ctx.lineTo(cx + r * 0.75, top + r * 0.35); ctx.lineTo(cx + r * 0.1, top - r * 1.5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(cx - r * 0.45, top - r * 0.2); ctx.lineTo(cx + r * 0.5, top - r * 0.05); ctx.stroke();
      ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(cx + r * 0.1, top - r * 1.5, r * 0.22, 0, 6.2832); ctx.fill();
    } else if (id === 'hat_cap') {
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(cx, top + r * 0.55, r * 1.02, Math.PI, 0); ctx.fill();
      ctx.fillRect(face > 0 ? cx : cx - r * 1.75, top + r * 0.4, r * 0.75 + r, r * 0.25);
    } else if (id === 'hat_beanie') {
      ctx.fillStyle = '#2563eb'; ctx.beginPath(); ctx.arc(cx, top + r * 0.6, r * 1.04, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#93c5fd'; ctx.fillRect(cx - r * 1.04, top + r * 0.4, r * 2.08, r * 0.32);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, top - r * 0.5, r * 0.3, 0, 6.2832); ctx.fill();
    } else if (id === 'hat_top') {
      ctx.fillStyle = '#000000'; ctx.fillRect(cx - r * 1.35, top + r * 0.2, r * 2.7, r * 0.25);
      ctx.fillRect(cx - r * 0.8, top - r * 1.5, r * 1.6, r * 1.75);
      ctx.fillStyle = '#dc2626'; ctx.fillRect(cx - r * 0.8, top - r * 0.15, r * 1.6, r * 0.28);
    } else if (id === 'hat_crown') {
      ctx.fillStyle = '#facc15'; ctx.strokeStyle = '#a16207'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(cx - r * 0.95, top + r * 0.35); ctx.lineTo(cx - r * 0.95, top - r * 0.75); ctx.lineTo(cx - r * 0.45, top - r * 0.2);
      ctx.lineTo(cx, top - r * 1.05); ctx.lineTo(cx + r * 0.45, top - r * 0.2); ctx.lineTo(cx + r * 0.95, top - r * 0.75); ctx.lineTo(cx + r * 0.95, top + r * 0.35); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(cx, top - r * 0.05, r * 0.16, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }
  function back(ctx, id, w, h, face, t) {
    var cx = w / 2, sh = h * 0.34, wave = Math.sin(t / 160) * 3;
    ctx.save();
    if (id === 'cape_red' || id === 'cape_blue') {
      ctx.fillStyle = id === 'cape_red' ? '#dc2626' : '#2563eb';
      var bx = cx - face * w * 0.15;
      ctx.beginPath(); ctx.moveTo(bx - w * 0.45, sh); ctx.lineTo(bx + w * 0.45, sh);
      ctx.quadraticCurveTo(bx - face * w * 0.6, h * 0.62, bx - face * w * 0.9 + wave, h * 0.9);
      ctx.lineTo(bx - face * w * 0.2 + wave, h * 0.92); ctx.closePath(); ctx.fill();
    } else if (id === 'wings_angel' || id === 'wings_bat') {
      var flap = Math.sin(t / 220) * 0.18, col = id === 'wings_angel' ? '#ffffff' : '#312e81', edge = id === 'wings_angel' ? '#cbd5e1' : '#1e1b4b';
      [-1, 1].forEach(function (s) {
        ctx.save(); ctx.translate(cx + s * w * 0.3, h * 0.42); ctx.rotate(s * (0.5 + flap));
        ctx.fillStyle = col; ctx.strokeStyle = edge; ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (id === 'wings_angel') ctx.ellipse(s * w * 0.6, -h * 0.05, w * 0.7, h * 0.16, 0, 0, 6.2832);
        else { ctx.moveTo(0, 0); ctx.lineTo(s * w * 1.3, -h * 0.18); ctx.lineTo(s * w * 1.1, h * 0.02); ctx.lineTo(s * w * 0.8, -h * 0.02); ctx.lineTo(s * w * 0.6, h * 0.08); ctx.lineTo(s * w * 0.35, 0.01 * h); ctx.closePath(); }
        ctx.fill(); ctx.stroke(); ctx.restore();
      });
    }
    ctx.restore();
  }
  /* Реактивный ранец (слот gear, см. cosmShop.js): бак со соплом за спиной.
       Огонь из сопла — лёгкая постоянная «мерцательная» струя: настоящий
       поток рисует игра частицами, пока игрок летит (см. game.html). */
  function gear(ctx, id, w, h, face, t) {
    var cx = w / 2, gold = id === 'jetpack_gold';
    if (id === 'guitar') {
      /* Электрогитара (фото IMG_3207): синий корпус-звезда с молнией,
         гриф вверх, за спиной на ремне. */
      var gx = cx - face * w * 0.40;
      ctx.save();
      ctx.fillStyle = '#3b3b3b';
      ctx.fillRect(gx - w * 0.05, h * 0.06, w * 0.10, h * 0.34);          // гриф
      ctx.fillStyle = '#2456c9';
      ctx.beginPath();                                                     // корпус-звезда
      var cy0 = h * 0.55, r1 = w * 0.26;
      for (var i = 0; i < 10; i++) {
        var ang = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r1 * 0.46 : r1;
        var px = gx + Math.cos(ang) * rr, py = cy0 + Math.sin(ang) * rr * 0.9;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#173a8a'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#fde047';                                           // молния
      ctx.beginPath();
      ctx.moveTo(gx - w * 0.05, cy0 - h * 0.10);
      ctx.lineTo(gx + w * 0.10, cy0 - h * 0.02);
      ctx.lineTo(gx - w * 0.01, cy0 - h * 0.01);
      ctx.lineTo(gx + w * 0.07, cy0 + h * 0.14);
      ctx.lineTo(gx - w * 0.10, cy0 + h * 0.03);
      ctx.lineTo(gx, cy0 - h * 0.02);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      return;
    }
    if (id === 'speaker') {
      /* Усилитель (фото IMG_3207 FREE): чёрный шкафчик с серым динамиком
         и решёткой сверху. */
      var sx = cx - face * w * 0.42;
      ctx.save();
      ctx.fillStyle = '#111111';
      ctx.fillRect(sx - w * 0.24, h * 0.22, w * 0.48, h * 0.52);           // корпус
      ctx.strokeStyle = '#000000'; ctx.lineWidth = 2;
      ctx.strokeRect(sx - w * 0.24, h * 0.22, w * 0.48, h * 0.52);
      ctx.fillStyle = '#9ca3af';
      ctx.fillRect(sx - w * 0.19, h * 0.26, w * 0.38, h * 0.20);           // решётка
      ctx.beginPath();                                                     // динамик
      ctx.arc(sx, h * 0.60, w * 0.15, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = '#111111';
      ctx.beginPath();
      ctx.arc(sx, h * 0.60, w * 0.06, 0, 6.2832);
      ctx.fill();
      // «дышит» в такт: светлое кольцо пульсирует
      ctx.strokeStyle = ((t / 400 | 0) % 2) ? '#d1d5db' : '#6b7280';
      ctx.beginPath();
      ctx.arc(sx, h * 0.60, w * 0.19, 0, 6.2832);
      ctx.stroke();
      ctx.restore();
      return;
    }
    var body = gold ? '#f59e0b' : '#64748b', dark = gold ? '#b45309' : '#475569';
    var fx = cx - face * w * 0.42;                    // ранец за спиной
    ctx.save();
    ctx.fillStyle = dark;
    ctx.fillRect(fx - w * 0.16, h * 0.30, w * 0.32, h * 0.30);          // корпус
    ctx.fillStyle = body;
    ctx.fillRect(fx - w * 0.13, h * 0.33, w * 0.26, h * 0.16);          // бак
    ctx.fillStyle = '#000000';
    ctx.fillRect(fx - w * 0.10, h * 0.60, w * 0.20, h * 0.05);          // сопло
    // индикатор топлива на баке — полоска, «горит» попеременно
    ctx.fillStyle = ((t / 320 | 0) % 2) ? '#4ade80' : '#22c55e';
    ctx.fillRect(fx - w * 0.10, h * 0.37, w * 0.20, h * 0.03);
    ctx.restore();
  }
  function glow(ctx, w, h, t) {
    ctx.save();
    ctx.strokeStyle = 'hsl(' + ((t / 8) % 360) + ',95%,55%)'; ctx.lineWidth = 4; ctx.globalAlpha *= 0.85;
    ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(w / 2, w / 2, w / 2 + 3, 0, 6.2832); ctx.stroke();
    ctx.strokeRect(-3, w + 2, w + 6, h - w + 1);
    ctx.restore();
  }
  // слои на фигурке: 'back' — до неё (плащ, крылья, свечение), 'front' — после (шляпа)
  function drawFig(ctx, c, w, h, face, layer, t) {
    if (!c) return;
    t = t || Date.now(); face = face < 0 ? -1 : 1;
    /* Слияние (см. cosmShop.js): id вида merge_a__b рисуем как обе вещи.
       Сначала «задние» части обеих, потом «передние» — порядок прежний. */
    var ids = function (id) {
      var m = /^merge_(.+)__(.+)$/.exec(String(id || ''));
      return m ? [m[1], m[2]] : [id];
    };
    if (layer === 'back') {
      if (c.glow) ids(c.glow).forEach(function (id) { glow(ctx, w, h, t); });
      if (c.gear) ids(c.gear).forEach(function (id) { gear(ctx, id, w, h, face, t); });
      if (c.back) ids(c.back).forEach(function (id) { back(ctx, id, w, h, face, t); });
    } else if (c.hat) ids(c.hat).forEach(function (id) { hat(ctx, id, w, h, face); });
  }
  // след: список точек мира (последние позиции ног игрока), старые — бледнее
  function drawTrail(ctx, id, pts, t) {
    if (!id || !pts || pts.length < 2) return;
    // слияние: две вещи в одном слоте рисуются обе (см. cosmShop.js)
    var m = /^merge_(.+)__(.+)$/.exec(String(id || ''));
    var list = m ? [m[1], m[2]] : [id];
    list.forEach(function (one) { drawTrailOne(ctx, one, pts, t); });
  }
  function drawTrailOne(ctx, id, pts, t) {
    if (!id || !pts || pts.length < 2) return;
    ctx.save();
    for (var i = 0; i < pts.length; i++) {
      var k = i / pts.length, p = pts[i];
      ctx.globalAlpha = k * 0.8;
      if (id === 'trail_fire') ctx.fillStyle = 'hsl(' + (10 + k * 40) + ',100%,' + (45 + k * 15) + '%)';
      else if (id === 'trail_rainbow') ctx.fillStyle = 'hsl(' + ((i * 26 + t / 6) % 360) + ',95%,58%)';
      else ctx.fillStyle = i % 2 ? '#fde68a' : '#facc15';
      var r = (id === 'trail_spark' ? 2.5 : 5) * (0.4 + k);
      ctx.beginPath(); ctx.arc(p[0] + (id === 'trail_spark' ? Math.sin(i * 2.1) * 5 : 0), p[1] - (id === 'trail_fire' ? (1 - k) * 12 : 0), r, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }
  // питомец стоит у ног (x — середина, y — пол), face — куда смотрит
  function drawPet(ctx, id, x, y, face, t) {
    if (!id) return;
    // слияние: двух питомцев рисуем рядом, чуть уступом
    var m = /^merge_(.+)__(.+)$/.exec(String(id || ''));
    if (m) { drawPetOne(ctx, m[1], x + 14 * (face < 0 ? -1 : 1), y, face, t); drawPetOne(ctx, m[2], x - 14 * (face < 0 ? -1 : 1), y, face, t); return; }
    drawPetOne(ctx, id, x, y, face, t);
  }
  function drawPetOne(ctx, id, x, y, face, t) {
    if (!id) return;
    var bob = Math.abs(Math.sin(t / 180)) * 3;
    ctx.save(); ctx.translate(x, y); ctx.scale(face < 0 ? -1 : 1, 1);
    if (id === 'pet_slime') {
      var sq = 1 + Math.sin(t / 160) * 0.08;
      ctx.fillStyle = '#4ade80'; ctx.beginPath(); ctx.ellipse(0, -9 * sq, 12 / sq, 9 * sq, 0, Math.PI, 0); ctx.lineTo(12 / sq, 0); ctx.lineTo(-12 / sq, 0); ctx.fill();
      ctx.fillStyle = '#000000'; ctx.fillRect(2, -12, 2.5, 3.5); ctx.fillRect(7, -12, 2.5, 3.5);
    } else {
      var col = id === 'pet_cat' ? '#f97316' : '#a16207';
      ctx.translate(0, -bob);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(0, -10, 12, 7, 0, 0, 6.2832); ctx.fill();          // тело
      ctx.fillRect(-9, -6, 3, 6); ctx.fillRect(6, -6, 3, 6);                           // лапы
      ctx.beginPath(); ctx.arc(12, -17, 6.5, 0, 6.2832); ctx.fill();                   // голова
      if (id === 'pet_cat') { ctx.beginPath(); ctx.moveTo(8, -21); ctx.lineTo(9, -27); ctx.lineTo(12.5, -22); ctx.moveTo(13, -22); ctx.lineTo(16, -27); ctx.lineTo(17, -20); ctx.fill(); }
      else { ctx.beginPath(); ctx.ellipse(8.5, -15, 2.5, 5, 0.3, 0, 6.2832); ctx.fill(); }
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-11, -11); ctx.quadraticCurveTo(-18, -18 + Math.sin(t / 150) * 4, -16, -24); ctx.stroke(); // хвост
      ctx.fillStyle = '#000000'; ctx.beginPath(); ctx.arc(14.5, -18, 1.3, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }
  // превью вещи для магазина: маленькая фигурка с надетой вещью
  function preview(cv, id) {
    /* слияние: показываем обе вещи — рисуем вторую рядом со сдвигом */
    var m = /^merge_(.+)__(.+)$/.exec(String(id || ''));
    if (m) { preview(cv, m[1]); var c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = cv.height; preview(c2, m[2]); var px = cv.getContext('2d'); px.save(); px.globalAlpha = 0.72; px.drawImage(c2, 12, 0); px.restore(); return; }
    var ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
    /* слот из id: у catalog-вещей имя вида 'jetpack_gold' не совпадает со
       слотом 'gear' — берём префикс, а исключения перечисляем явно */
    var SLOT_BY_PREFIX = { jetpack: 'gear' };
    var head = id.split('_')[0];
    var slot = SLOT_BY_PREFIX[head] || (head === 'cape' || head === 'wings' ? 'back' : head);
    ctx.clearRect(0, 0, W, H);
    var c = {}; c[slot] = id;
    var w = 18, h = 60, x0 = W / 2 - w / 2, y0 = H - h - 6, t = Date.now();
    if (slot === 'trail') { var pts = []; for (var i = 0; i < 12; i++) pts.push([10 + i * 3.4, H - 8 - Math.sin(i / 2) * 4]); ctx.save(); drawTrail(ctx, id, pts, t); ctx.restore(); }
    ctx.save(); ctx.translate(x0, y0);
    drawFig(ctx, c, w, h, 1, 'back', t);
    ctx.fillStyle = '#000000'; ctx.beginPath(); ctx.arc(w / 2, w / 2, w / 2, 0, 6.2832); ctx.fill(); ctx.fillRect(0, w + 2, w, h - w - 2);
    drawFig(ctx, c, w, h, 1, 'front', t);
    ctx.restore();
    if (slot === 'pet') drawPet(ctx, id, W / 2 + 22, H - 6, -1, t);
    if (slot === 'nick') {
      ctx.save(); ctx.font = '700 16px sans-serif'; ctx.textAlign = 'center';
      nickStyle(ctx, id, Date.now()); ctx.fillText('Nick', W / 2, 18); ctx.restore();
    }
    if (slot === 'death') { for (var j = 0; j < 14; j++) { ctx.fillStyle = id === 'death_ghost' ? 'rgba(226,232,240,.9)' : 'hsl(' + j * 26 + ',90%,55%)'; ctx.fillRect(W / 2 + Math.cos(j) * 26, H / 2 + Math.sin(j * 1.7) * 22, 4, 4); } }
  }
  // ник под фигурой: золотой или переливающийся со свечением (идея «светящийся текст»)
  function nickStyle(ctx, id, t) {
    if (id === 'nick_gold') { ctx.fillStyle = '#f59e0b'; ctx.shadowColor = 'rgba(245,158,11,.8)'; ctx.shadowBlur = 6; }
    else if (id === 'nick_glow') { var c = 'hsl(' + ((t / 10) % 360) + ',95%,60%)'; ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = 12; }
  }
  window.BFCosm = { nickStyle: nickStyle, NAMES: NAMES, drawFig: drawFig, drawTrail: drawTrail, drawPet: drawPet, preview: preview };
})();

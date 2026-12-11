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
    guitar: 'Electric guitar', speaker: 'Amp speaker',
    /* оружие с фото игрока (IMG_3160) */
    wpn_p90_violet: 'P90 Violet Circuit', wpn_sniper_arctic: 'Arctic Sniper',
    wpn_p90_bubble: 'Bubble P90', wpn_sniper_sweet: 'Sweetheart Sniper',
    /* пак образов с фото игрока (IMG_3200–IMG_3206) */
    hat_knight: 'Knight helmet', hat_ghostface: 'Ghostface', hat_witch: 'Witch hat',
    hat_soldier: 'Soldier helmet', hat_astronaut: 'Astronaut helmet', hat_pharaoh: 'Pharaoh',
    hat_viking: 'Viking helmet', hat_wizard: 'Wizard hat', hat_mushroom: 'Mushroom hat',
    hat_beret: 'Beret', hat_explorer: 'Explorer hat', hat_box: 'Cardboard box',
    hat_candle: 'Candle', hat_antlers: 'Deer antlers', hat_rabbit: 'Rabbit ears',
    hat_dino: 'Dino hood', hat_shark: 'Shark hood', hat_ghost: 'Ghost sheet',
    hat_pirate: 'Pirate bandana', hat_captain: 'Captain hat', hat_clown: 'Clown wig',
    hat_wolf: 'Wolf hood', hat_cathood: 'Cat hoodie', hat_jelly: 'Jellyfish',
    hat_owl: 'Owl skull', hat_sunglasses: 'Sunglasses',
    hat_winter_red: 'Red winter set', hat_winter_green: 'Green winter set', hat_winter_blue: 'Blue winter set',
    hat_fishbowl: 'Fishbowl', hat_skeleton: 'Skeleton',
    wings_moth: 'Moth wings', wings_eagle: 'Eagle wings',
    /* одежда-ткань (фото IMG_3150: экран CLOTH) */
    cloth_lavender: 'Lavender cloth', cloth_teal: 'Teal cloth', cloth_red: 'Red cloth',
    cloth_berry: 'Berry cloth', cloth_fur: 'Purple fur coat', cloth_star: 'AIBROFIST tee'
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
    } else if (id === 'hat_knight') {
      /* Золотой рыцарский шлем с плюмажем (IMG_3204). */
      ctx.fillStyle = '#d4a017'; ctx.beginPath(); ctx.arc(cx, top + r * 0.85, r * 1.06, Math.PI, 0); ctx.fill();
      ctx.fillRect(cx - r * 1.06, top + r * 0.85, r * 2.12, r * 0.42);
      ctx.fillStyle = '#8a6d0b'; ctx.fillRect(cx - r * 0.55, top + r * 0.78, r * 1.1, r * 0.2);
      ctx.fillStyle = '#dc2626'; ctx.fillRect(cx - r * 0.12, top - r * 1.55, r * 0.24, r * 0.6);
      ctx.fillStyle = '#facc15'; ctx.fillRect(cx - r * 0.16, top - r * 1.0, r * 0.32, r * 0.25);
    } else if (id === 'hat_ghostface') {
      /* Маска Ghostface: чёрный капюшон и белое «кричащее» лицо (IMG_3204). */
      ctx.fillStyle = '#111111'; ctx.beginPath(); ctx.arc(cx, top + r * 0.95, r * 1.1, Math.PI * 0.92, Math.PI * 0.08); ctx.fill();
      ctx.fillStyle = '#f5f5f5'; ctx.beginPath(); ctx.ellipse(cx, top + r * 1.0, r * 0.6, r * 0.78, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#111111';
      ctx.beginPath(); ctx.ellipse(cx - r * 0.26, top + r * 0.72, r * 0.12, r * 0.2, 0.45, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + r * 0.26, top + r * 0.72, r * 0.12, r * 0.2, -0.45, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx, top + r * 1.22, r * 0.16, r * 0.28, 0, 0, 6.2832); ctx.fill();
    } else if (id === 'hat_witch') {
      /* Шляпа ведьмы: фиолетовый конус, поля и золотая пряжка. */
      ctx.fillStyle = '#7e22ce';
      ctx.beginPath(); ctx.ellipse(cx, top + r * 0.55, r * 1.25, r * 0.28, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx - r * 0.5, top + r * 0.5); ctx.quadraticCurveTo(cx - r * 0.1, top - r * 1.5, cx + r * 0.55, top - r * 1.15);
      ctx.quadraticCurveTo(cx + r * 0.25, top - r * 0.1, cx + r * 0.5, top + r * 0.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#facc15'; ctx.fillRect(cx - r * 0.08, top - r * 0.3, r * 0.5, r * 0.28);
    } else if (id === 'hat_soldier') {
      /* Солдатский шлем в камуфляже (IMG_3204). */
      ctx.fillStyle = '#4d5d3a'; ctx.beginPath(); ctx.arc(cx, top + r * 0.75, r * 1.05, Math.PI, 0); ctx.fill();
      ctx.fillRect(cx - r * 1.05, top + r * 0.75, r * 2.1, r * 0.3);
      ctx.fillStyle = '#2f3d24';
      ctx.beginPath(); ctx.arc(cx - r * 0.45, top + r * 0.42, r * 0.22, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + r * 0.28, top + r * 0.3, r * 0.17, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#6b7d52'; ctx.beginPath(); ctx.arc(cx + r * 0.55, top + r * 0.55, r * 0.2, 0, 6.2832); ctx.fill();
    } else if (id === 'hat_astronaut') {
      /* Шлем астронавта: белый купол и тёмный визор (IMG_3200). */
      ctx.fillStyle = '#f1f5f9'; ctx.beginPath(); ctx.arc(cx, top + r * 0.9, r * 1.12, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, top + r * 0.9, r * 1.12, 0, 6.2832); ctx.stroke();
      ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(cx, top + r * 0.95, r * 0.72, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#475569'; ctx.fillRect(cx - r * 0.45, top + r * 0.45, r * 0.8, r * 0.16);
    } else if (id === 'hat_pharaoh') {
      /* Фараон: золотой немес с синими полосами на боковых створках. */
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.ellipse(cx, top + r * 0.62, r * 1.02, r * 0.9, 0, Math.PI, 0); ctx.fill();
      ctx.fillRect(cx - r * 1.02, top + r * 0.62, r * 0.45, r * 1.45);
      ctx.fillRect(cx + r * 0.57, top + r * 0.62, r * 0.45, r * 1.45);
      ctx.fillStyle = '#1d4ed8';
      for (var pi = 0; pi < 3; pi++) {
        ctx.fillRect(cx - r * 1.02, top + r * (0.8 + pi * 0.42), r * 0.45, r * 0.13);
        ctx.fillRect(cx + r * 0.57, top + r * (0.8 + pi * 0.42), r * 0.45, r * 0.13);
      }
      ctx.fillStyle = '#facc15'; ctx.fillRect(cx - r * 0.12, top - r * 0.5, r * 0.24, r * 0.5);
    } else if (id === 'hat_viking') {
      /* Шлем викинга: серый купол и рога. */
      ctx.fillStyle = '#9ca3af'; ctx.beginPath(); ctx.arc(cx, top + r * 0.8, r * 1.02, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#6b7280'; ctx.fillRect(cx - r * 1.02, top + r * 0.72, r * 2.04, r * 0.26);
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath(); ctx.moveTo(cx - r * 0.9, top + r * 0.75); ctx.quadraticCurveTo(cx - r * 1.6, top + r * 0.35, cx - r * 1.3, top - r * 0.5);
      ctx.quadraticCurveTo(cx - r * 1.05, top + r * 0.15, cx - r * 0.6, top + r * 0.78); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + r * 0.9, top + r * 0.75); ctx.quadraticCurveTo(cx + r * 1.6, top + r * 0.35, cx + r * 1.3, top - r * 0.5);
      ctx.quadraticCurveTo(cx + r * 1.05, top + r * 0.15, cx + r * 0.6, top + r * 0.78); ctx.closePath(); ctx.fill();
    } else if (id === 'hat_wizard') {
      /* Шляпа волшебника: синий конус со звёздами и луной на кончике. */
      ctx.fillStyle = '#1e3a8a';
      ctx.beginPath(); ctx.ellipse(cx, top + r * 0.5, r * 1.2, r * 0.26, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx - r * 0.6, top + r * 0.45); ctx.quadraticCurveTo(cx - r * 0.3, top - r * 1.3, cx + r * 0.45, top - r * 1.55);
      ctx.quadraticCurveTo(cx + r * 0.2, top - r * 0.3, cx + r * 0.6, top + r * 0.45); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(cx + r * 0.32, top - r * 0.75, r * 0.14, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx - r * 0.18, top - r * 0.35, r * 0.07, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + r * 0.1, top - r * 1.05, r * 0.06, 0, 6.2832); ctx.fill();
    } else if (id === 'hat_mushroom') {
      /* Шляпа-гриб: красная шляпка в белую точку. */
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.ellipse(cx, top + r * 0.62, r * 1.08, r * 0.78, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#fde68a'; ctx.fillRect(cx - r * 0.85, top + r * 0.55, r * 1.7, r * 0.24);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx - r * 0.4, top + r * 0.28, r * 0.16, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + r * 0.35, top + r * 0.2, r * 0.13, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + r * 0.05, top + r * 0.45, r * 0.1, 0, 6.2832); ctx.fill();
    } else if (id === 'hat_beret') {
      /* Берет набок с хвостиком сверху. */
      ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.ellipse(cx - face * r * 0.1, top + r * 0.45, r * 0.95, r * 0.48, -0.12, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#111111'; ctx.beginPath(); ctx.arc(cx - face * r * 0.1, top - r * 0.05, r * 0.09, 0, 6.2832); ctx.fill();
    } else if (id === 'hat_explorer') {
      /* Шляпа исследователя: широкие поля, купол и тёмная лента. */
      ctx.fillStyle = '#b98a4e'; ctx.beginPath(); ctx.ellipse(cx, top + r * 0.62, r * 1.35, r * 0.3, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#c99a5b'; ctx.beginPath(); ctx.arc(cx, top + r * 0.55, r * 0.82, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#5b3a1a'; ctx.fillRect(cx - r * 0.82, top + r * 0.4, r * 1.64, r * 0.17);
    } else if (id === 'hat_box') {
      /* Картонная коробка на голове со скотчем. */
      ctx.fillStyle = '#b98a4e'; ctx.fillRect(cx - r * 0.95, top - r * 0.45, r * 1.9, r * 1.5);
      ctx.strokeStyle = '#8a6136'; ctx.lineWidth = 1.5; ctx.strokeRect(cx - r * 0.95, top - r * 0.45, r * 1.9, r * 1.5);
      ctx.fillStyle = '#d9c7a3'; ctx.fillRect(cx - r * 0.13, top - r * 0.45, r * 0.26, r * 1.5);
      ctx.fillStyle = '#8a6136'; ctx.fillRect(cx - r * 0.95, top + r * 0.55, r * 1.9, r * 0.1);
    } else if (id === 'hat_candle') {
      /* Свеча на голове: воск, подтёки и живой огонёк. */
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(cx - r * 0.38, top - r * 0.65, r * 0.76, r * 1.3);
      ctx.fillStyle = '#e2e8f0'; ctx.fillRect(cx - r * 0.38, top + r * 0.35, r * 0.18, r * 0.3);
      ctx.fillRect(cx + r * 0.1, top + r * 0.2, r * 0.14, r * 0.45);
      ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.ellipse(cx, top - r * 0.92, r * 0.2, r * 0.36, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.ellipse(cx, top - r * 0.88, r * 0.11, r * 0.22, 0, 0, 6.2832); ctx.fill();
    } else if (id === 'hat_antlers') {
      /* Оленьи рога: две ветки с отростками. */
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = r * 0.22; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - r * 0.45, top + r * 0.45); ctx.quadraticCurveTo(cx - r * 1.05, top - r * 0.15, cx - r * 0.95, top - r * 1.05); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - r * 0.8, top - r * 0.35); ctx.lineTo(cx - r * 1.35, top - r * 0.55); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - r * 0.88, top - r * 0.7); ctx.lineTo(cx - r * 1.3, top - r * 1.0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + r * 0.45, top + r * 0.45); ctx.quadraticCurveTo(cx + r * 1.05, top - r * 0.15, cx + r * 0.95, top - r * 1.05); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + r * 0.8, top - r * 0.35); ctx.lineTo(cx + r * 1.35, top - r * 0.55); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + r * 0.88, top - r * 0.7); ctx.lineTo(cx + r * 1.3, top - r * 1.0); ctx.stroke();
    } else if (id === 'hat_rabbit') {
      /* Заячьи уши: белые с розовой серединкой. */
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.ellipse(cx - r * 0.4, top - r * 0.7, r * 0.22, r * 0.85, -0.14, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + r * 0.4, top - r * 0.7, r * 0.22, r * 0.85, 0.14, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#f9a8d4';
      ctx.beginPath(); ctx.ellipse(cx - r * 0.4, top - r * 0.65, r * 0.1, r * 0.55, -0.14, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + r * 0.4, top - r * 0.65, r * 0.1, r * 0.55, 0.14, 0, 6.2832); ctx.fill();
    } else if (id === 'hat_dino' || id === 'hat_shark') {
      /* Капюшоны динозавра и акулы: гребень или плавник, зубы по краю. */
      var dino = id === 'hat_dino';
      ctx.fillStyle = dino ? '#16a34a' : '#64748b';
      ctx.beginPath(); ctx.arc(cx, top + r * 0.85, r * 1.06, Math.PI * 0.95, Math.PI * 0.05); ctx.fill();
      ctx.fillRect(cx - r * 1.06, top + r * 0.85, r * 2.12, r * 0.5);
      ctx.fillStyle = dino ? '#15803d' : '#475569';
      if (dino) {
        ctx.beginPath(); ctx.moveTo(cx - r * 0.6, top - r * 0.15); ctx.lineTo(cx - r * 0.35, top - r * 0.75); ctx.lineTo(cx - r * 0.1, top - r * 0.2); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(cx + r * 0.05, top - r * 0.2); ctx.lineTo(cx + r * 0.3, top - r * 0.8); ctx.lineTo(cx + r * 0.55, top - r * 0.22); ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath(); ctx.moveTo(cx - r * 0.15, top - r * 0.15); ctx.quadraticCurveTo(cx + r * 0.1, top - r * 1.1, cx + r * 0.75, top - r * 0.7);
        ctx.quadraticCurveTo(cx + r * 0.3, top - r * 0.25, cx + r * 0.35, top - r * 0.12); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      for (var ti = 0; ti < 4; ti++) {
        var tx0 = cx - r * 0.8 + ti * r * 0.42;
        ctx.beginPath(); ctx.moveTo(tx0, top + r * 1.35); ctx.lineTo(tx0 + r * 0.14, top + r * 1.05); ctx.lineTo(tx0 + r * 0.28, top + r * 1.35); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#111111'; ctx.beginPath(); ctx.arc(cx - r * 0.35, top + r * 0.55, r * 0.1, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + r * 0.35, top + r * 0.55, r * 0.1, 0, 6.2832); ctx.fill();
    } else if (id === 'hat_ghost') {
      /* Простыня-призрак с рваным краем и прорезями глаз. */
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.arc(cx, top + r * 0.75, r * 1.1, Math.PI * 0.92, Math.PI * 0.08); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx - r * 1.06, top + r * 0.85);
      ctx.quadraticCurveTo(cx - r * 0.7, top + r * 1.45, cx - r * 0.35, top + r * 1.1);
      ctx.quadraticCurveTo(cx, top + r * 1.6, cx + r * 0.35, top + r * 1.1);
      ctx.quadraticCurveTo(cx + r * 0.7, top + r * 1.45, cx + r * 1.06, top + r * 0.85); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#111111';
      ctx.beginPath(); ctx.ellipse(cx - r * 0.35, top + r * 0.72, r * 0.15, r * 0.22, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + r * 0.35, top + r * 0.72, r * 0.15, r * 0.22, 0, 0, 6.2832); ctx.fill();
    } else if (id === 'hat_pirate') {
      /* Пиратская бандана в белый горошек с узлом. */
      ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(cx, top + r * 0.72, r * 1.05, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx - r * 0.4, top + r * 0.35, r * 0.11, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + r * 0.15, top + r * 0.18, r * 0.11, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + r * 0.6, top + r * 0.45, r * 0.11, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + face * r * 0.9, top + r * 0.75); ctx.lineTo(cx + face * r * 1.55, top + r * 1.15); ctx.lineTo(cx + face * r * 1.0, top + r * 1.3); ctx.closePath(); ctx.fill();
    } else if (id === 'hat_captain') {
      /* Капитанская фуражка: чёрный верх и золотая лента. */
      ctx.fillStyle = '#111111'; ctx.beginPath(); ctx.ellipse(cx, top + r * 0.4, r * 1.1, r * 0.55, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(cx - r * 1.1, top + r * 0.42, r * 2.2, r * 0.3);
      ctx.fillStyle = '#facc15'; ctx.fillRect(cx - r * 1.2, top + r * 0.7, r * 2.4, r * 0.22);
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, top + r * 0.15, r * 0.2, 0, 6.2832); ctx.stroke();
    } else if (id === 'hat_clown') {
      /* Парик клоуна: пять радужных клубков. */
      var CCL = ['#ef4444', '#f59e0b', '#facc15', '#22c55e', '#3b82f6'];
      for (var ci2 = 0; ci2 < CCL.length; ci2++) {
        ctx.fillStyle = CCL[ci2];
        ctx.beginPath(); ctx.arc(cx - r * 0.85 + ci2 * r * 0.42, top + r * 0.35 + (ci2 % 2) * r * 0.12, r * 0.36, 0, 6.2832); ctx.fill();
      }
    } else if (id === 'hat_wolf' || id === 'hat_cathood') {
      /* Капюшоны волка и кошки: уши, у волка светлая морда. */
      var wolf = id === 'hat_wolf';
      ctx.fillStyle = wolf ? '#6b7280' : '#7c3aed';
      ctx.beginPath(); ctx.arc(cx, top + r * 0.85, r * 1.06, Math.PI * 0.95, Math.PI * 0.05); ctx.fill();
      ctx.fillRect(cx - r * 1.06, top + r * 0.85, r * 2.12, r * 0.45);
      ctx.fillStyle = wolf ? '#4b5563' : '#5b21b6';
      ctx.beginPath(); ctx.moveTo(cx - r * 0.75, top + r * 0.25); ctx.lineTo(cx - r * 0.55, top - r * 0.7); ctx.lineTo(cx - r * 0.2, top + r * 0.1); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + r * 0.75, top + r * 0.25); ctx.lineTo(cx + r * 0.55, top - r * 0.7); ctx.lineTo(cx + r * 0.2, top + r * 0.1); ctx.closePath(); ctx.fill();
      if (wolf) {
        ctx.fillStyle = '#e5e7eb'; ctx.beginPath(); ctx.ellipse(cx, top + r * 1.1, r * 0.4, r * 0.3, 0, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.beginPath(); ctx.arc(cx - r * 0.35, top + r * 0.6, r * 0.1, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.arc(cx + r * 0.35, top + r * 0.6, r * 0.1, 0, 6.2832); ctx.fill();
      } else {
        ctx.fillStyle = '#f9a8d4';
        ctx.beginPath(); ctx.moveTo(cx - r * 0.6, top + r * 0.1); ctx.lineTo(cx - r * 0.5, top - r * 0.45); ctx.lineTo(cx - r * 0.3, top - r * 0.05); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(cx + r * 0.6, top + r * 0.1); ctx.lineTo(cx + r * 0.5, top - r * 0.45); ctx.lineTo(cx + r * 0.3, top - r * 0.05); ctx.closePath(); ctx.fill();
      }
    } else if (id === 'hat_jelly') {
      /* Медуза: розовый купол и щупальца. */
      ctx.fillStyle = '#ec4899'; ctx.beginPath(); ctx.arc(cx, top + r * 0.6, r * 1.0, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#f9a8d4'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (var ji = 0; ji < 4; ji++) {
        var jx0 = cx - r * 0.6 + ji * r * 0.4;
        ctx.beginPath(); ctx.moveTo(jx0, top + r * 0.6);
        ctx.quadraticCurveTo(jx0 + r * 0.15, top + r * 1.0, jx0 - r * 0.05 * (ji % 2 ? 1 : -1), top + r * 1.4); ctx.stroke();
      }
    } else if (id === 'hat_owl') {
      /* Череп совы: белый лицевой диск, чёрные глазницы и клюв. */
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.moveTo(cx - r * 0.75, top + r * 0.15); ctx.lineTo(cx - r * 0.5, top - r * 0.5); ctx.lineTo(cx - r * 0.25, top + r * 0.1); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + r * 0.75, top + r * 0.15); ctx.lineTo(cx + r * 0.5, top - r * 0.5); ctx.lineTo(cx + r * 0.25, top + r * 0.1); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx, top + r * 0.85, r * 0.75, r * 0.92, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#111111';
      ctx.beginPath(); ctx.arc(cx - r * 0.3, top + r * 0.7, r * 0.2, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + r * 0.3, top + r * 0.7, r * 0.2, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.moveTo(cx - r * 0.12, top + r * 0.95); ctx.lineTo(cx + r * 0.12, top + r * 0.95); ctx.lineTo(cx, top + r * 1.3); ctx.closePath(); ctx.fill();
    } else if (id === 'hat_sunglasses') {
      /* Солнцезащитные очки на глазах. */
      ctx.fillStyle = '#111111';
      ctx.fillRect(cx - r * 0.85, top + r * 0.72, r * 0.68, r * 0.42);
      ctx.fillRect(cx + r * 0.17, top + r * 0.72, r * 0.68, r * 0.42);
      ctx.fillRect(cx - r * 0.17, top + r * 0.84, r * 0.34, r * 0.09);
      ctx.fillRect(cx - r * 1.1, top + r * 0.72, r * 0.28, r * 0.09);
      ctx.fillRect(cx + r * 0.82, top + r * 0.72, r * 0.28, r * 0.09);
    } else if (id === 'hat_winter_red' || id === 'hat_winter_green' || id === 'hat_winter_blue') {
      /* Зимний набор с фото (IMG_3203/3204): шапка с помпоном и шарф. */
      var wc = id === 'hat_winter_red' ? '#dc2626' : id === 'hat_winter_green' ? '#16a34a' : '#2563eb';
      var wl = id === 'hat_winter_red' ? '#fca5a5' : id === 'hat_winter_green' ? '#86efac' : '#93c5fd';
      ctx.fillStyle = wc; ctx.beginPath(); ctx.arc(cx, top + r * 0.6, r * 1.04, Math.PI, 0); ctx.fill();
      ctx.fillStyle = wl; ctx.fillRect(cx - r * 1.04, top + r * 0.42, r * 2.08, r * 0.3);
      ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(cx, top - r * 0.55, r * 0.28, 0, 6.2832); ctx.fill();
      /* шарф: обмотка на шее и свисающий конец */
      ctx.fillStyle = wc;
      ctx.fillRect(cx - r * 0.95, w + 2, r * 1.9, h * 0.06);
      ctx.fillStyle = wl;
      ctx.fillRect(cx - r * 0.95, w + 2 + h * 0.06, r * 1.9, h * 0.02);
      ctx.fillStyle = wc;
      ctx.fillRect(cx + face * r * 0.25, w + 2 + h * 0.06, r * 0.42, h * 0.14);
    } else if (id === 'hat_fishbowl') {
      /* Аквариум на голове (IMG_3206, слева): стекло, вода, две рыбки, водоросль. */
      ctx.fillStyle = 'rgba(147,197,253,.5)'; ctx.beginPath(); ctx.arc(cx, top + r * 0.75, r * 1.18, 0, 6.2832); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(cx, top + r * 0.75, r * 1.18, 0, 6.2832); ctx.clip();
      ctx.fillStyle = 'rgba(59,130,246,.45)'; ctx.fillRect(cx - r * 1.2, top + r * 0.55, r * 2.4, r * 1.0);
      ctx.strokeStyle = '#15803d'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx + r * 0.55, top + r * 1.7); ctx.quadraticCurveTo(cx + r * 0.35, top + r * 1.1, cx + r * 0.6, top + r * 0.7); ctx.stroke();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath(); ctx.ellipse(cx - r * 0.35, top + r * 0.85, r * 0.3, r * 0.18, -0.2, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx - r * 0.62, top + r * 0.85); ctx.lineTo(cx - r * 0.85, top + r * 0.7); ctx.lineTo(cx - r * 0.8, top + r * 1.0); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + r * 0.15, top + r * 1.3, r * 0.2, r * 0.13, 0.3, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#111111';
      ctx.beginPath(); ctx.arc(cx - r * 0.5, top + r * 0.8, r * 0.045, 0, 6.2832); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#93c5fd'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, top + r * 0.75, r * 1.18, 0, 6.2832); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(cx - r * 0.3, top + r * 0.4, r * 0.55, Math.PI * 1.15, Math.PI * 1.45); ctx.stroke();
    } else if (id === 'hat_skeleton') {
      /* Скелет (IMG_3206, справа): тёмный капюшон с белым черепом и рёбра на груди. */
      ctx.fillStyle = '#374151';
      ctx.beginPath(); ctx.arc(cx, top + r * 0.8, r * 1.06, Math.PI * 0.95, Math.PI * 0.05); ctx.fill();
      ctx.fillRect(cx - r * 1.06, top + r * 0.8, r * 2.12, r * 0.5);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.arc(cx, top + r * 0.9, r * 0.42, 0, 6.2832); ctx.fill();
      ctx.fillRect(cx - r * 0.16, top + r * 1.2, r * 0.32, r * 0.2);
      ctx.fillStyle = '#374151';
      ctx.beginPath(); ctx.arc(cx - r * 0.16, top + r * 0.85, r * 0.09, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + r * 0.16, top + r * 0.85, r * 0.09, 0, 6.2832); ctx.fill();
      /* рёбра и позвоночник поверх туловища */
      ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, w + 4); ctx.lineTo(cx, h * 0.32); ctx.stroke();
      for (var si = 0; si < 3; si++) {
        var sy0 = w + 8 + si * h * 0.055, sw0 = r * (0.85 - si * 0.12);
        ctx.beginPath(); ctx.moveTo(cx - sw0, sy0); ctx.quadraticCurveTo(cx, sy0 + 3, cx + sw0, sy0); ctx.stroke();
      }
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
    } else if (id === 'wings_moth' || id === 'wings_eagle') {
      /* Крылья моли (бежевые с глазками) и орла (коричневые с перьями) — фото IMG_3200. */
      var mflap = Math.sin(t / 240) * 0.16;
      var mcol = id === 'wings_moth' ? '#e7d8b8' : '#8a5a2b', medge = id === 'wings_moth' ? '#a1866f' : '#5b3a1a';
      [-1, 1].forEach(function (s) {
        ctx.save(); ctx.translate(cx + s * w * 0.3, h * 0.4); ctx.rotate(s * (0.45 + mflap));
        ctx.fillStyle = mcol; ctx.strokeStyle = medge; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(s * w * 1.15, -h * 0.3, s * w * 1.5, h * 0.02);
        ctx.quadraticCurveTo(s * w * 1.05, h * 0.14, 0, h * 0.12);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        if (id === 'wings_moth') {
          /* глазок на каждом крыле */
          ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(s * w * 0.85, -h * 0.05, w * 0.16, 0, 6.2832); ctx.fill();
          ctx.fillStyle = '#6b4f2a'; ctx.beginPath(); ctx.arc(s * w * 0.85, -h * 0.05, w * 0.09, 0, 6.2832); ctx.fill();
        } else {
          /* три пера-полоски */
          ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.2;
          for (var fi = 0; fi < 3; fi++) {
            ctx.beginPath(); ctx.moveTo(s * w * 0.2, -h * 0.02 + fi * h * 0.05);
            ctx.lineTo(s * w * (1.05 + fi * 0.12), -h * 0.16 + fi * h * 0.07); ctx.stroke();
          }
        }
        ctx.restore();
      });
    }
    ctx.restore();
  }
  /* Оружие за спиной (фото IMG_3160): две формы — П90 и снайперская винтовка.
     Рисуются по диагонали, как гитара; s — единица масштаба (ширина фигурки).
     roundRect свой: ctx.roundRect есть не во всех встроенных WebView. */
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function heart(ctx, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r / 10, r / 10);
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.bezierCurveTo(-10, -6, -4, -14, 0, -8);
    ctx.bezierCurveTo(4, -14, 10, -6, 0, 3);
    ctx.fill();
    ctx.restore();
  }
  function drawP90(ctx, x, y, s, body, dark, circuit) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.7);
    var L = s * 1.6, H = s * 0.62;
    ctx.lineWidth = Math.max(1, s * 0.06);
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = body;                                                     // корпус
    rr(ctx, 0, -H * 0.32, L * 0.78, H * 0.62, H * 0.18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = dark;                                                     // нос-ствол
    rr(ctx, L * 0.74, -H * 0.18, L * 0.26, H * 0.3, H * 0.1); ctx.fill(); ctx.stroke();
    ctx.save();                                                               // магазин
    ctx.translate(L * 0.30, H * 0.26);
    ctx.rotate(0.25);
    ctx.fillStyle = dark;
    ctx.fillRect(-L * 0.06, 0, L * 0.14, H * 0.62);
    ctx.strokeRect(-L * 0.06, 0, L * 0.14, H * 0.62);
    ctx.restore();
    ctx.fillStyle = dark;                                                     // оптика
    ctx.fillRect(L * 0.30, -H * 0.55, L * 0.22, H * 0.24);
    ctx.strokeRect(L * 0.30, -H * 0.55, L * 0.22, H * 0.24);
    ctx.save();                                                               // рукоять
    ctx.translate(L * 0.12, H * 0.28);
    ctx.rotate(0.35);
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, L * 0.10, H * 0.5);
    ctx.strokeRect(0, 0, L * 0.10, H * 0.5);
    ctx.restore();
    if (circuit) {                                                            // «печатные дорожки»
      ctx.strokeStyle = '#b9a6e0';
      ctx.lineWidth = Math.max(1, s * 0.035);
      ctx.beginPath();
      ctx.moveTo(L * 0.06, -H * 0.1); ctx.lineTo(L * 0.22, -H * 0.1); ctx.lineTo(L * 0.28, -H * 0.24);
      ctx.moveTo(L * 0.10, H * 0.14); ctx.lineTo(L * 0.30, H * 0.14); ctx.lineTo(L * 0.40, 0);
      ctx.moveTo(L * 0.50, -H * 0.16); ctx.lineTo(L * 0.62, -H * 0.16);
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawSniper(ctx, x, y, s, body, stripe, hearts) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.85);
    var L = s * 2.0, H = s * 0.5;
    ctx.lineWidth = Math.max(1, s * 0.06);
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = body;                                                     // ствол
    ctx.fillRect(L * 0.30, -H * 0.12, L * 0.70, H * 0.24);
    ctx.strokeRect(L * 0.30, -H * 0.12, L * 0.70, H * 0.24);
    ctx.fillStyle = '#111111';                                                // дуло
    ctx.fillRect(L * 0.94, -H * 0.2, L * 0.08, H * 0.4);
    ctx.fillStyle = body;                                                     // ресивер
    rr(ctx, L * 0.05, -H * 0.3, L * 0.34, H * 0.6, H * 0.12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = stripe;                                                   // полоса-декор
    ctx.fillRect(L * 0.10, -H * 0.22, L * 0.24, H * 0.16);
    ctx.save();                                                               // приклад
    ctx.translate(L * 0.05, 0);
    ctx.rotate(0.18);
    ctx.fillStyle = body;
    rr(ctx, -L * 0.22, -H * 0.18, L * 0.26, H * 0.4, H * 0.1); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#111111';                                                // рукоять
    ctx.save();
    ctx.translate(L * 0.16, H * 0.28);
    ctx.rotate(0.3);
    ctx.fillRect(0, 0, L * 0.08, H * 0.55);
    ctx.strokeRect(0, 0, L * 0.08, H * 0.55);
    ctx.restore();
    ctx.fillStyle = body;                                                     // магазин
    ctx.save();
    ctx.translate(L * 0.30, H * 0.24);
    ctx.rotate(-0.12);
    ctx.fillRect(0, 0, L * 0.10, H * 0.5);
    ctx.strokeRect(0, 0, L * 0.10, H * 0.5);
    ctx.restore();
    ctx.fillStyle = '#111111';                                                // оптика
    ctx.fillRect(L * 0.34, -H * 0.52, L * 0.20, H * 0.2);
    ctx.strokeRect(L * 0.34, -H * 0.52, L * 0.20, H * 0.2);
    if (hearts) {                                                             // сердечки «зефирной»
      ctx.fillStyle = '#ffffff';
      heart(ctx, L * 0.14, -H * 0.14, s * 0.10);
      heart(ctx, L * 0.52, -H * 0.02, s * 0.07);
      heart(ctx, L * 0.72, -H * 0.02, s * 0.05);
    }
    ctx.restore();
  }
  /* Реактивный ранец (слот gear, см. cosmShop.js): бак со соплом за спиной.
       Огонь из сопла — лёгкая постоянная «мерцательная» струя: настоящий
       поток рисует игра частицами, пока игрок летит (см. game.html). */
  function gear(ctx, id, w, h, face, t) {
    var cx = w / 2, gold = id === 'jetpack_gold';
    if (id === 'wpn_p90_violet' || id === 'wpn_p90_bubble') {
      /* П90 (фото IMG_3160): за спиной по диагонали, у плеча. */
      drawP90(ctx, cx - face * w * 0.40, h * 0.46, w,
        id === 'wpn_p90_violet' ? '#4a2e66' : '#e0447c',
        id === 'wpn_p90_violet' ? '#2e1c42' : '#b32b5f',
        id === 'wpn_p90_violet');
      return;
    }
    if (id === 'wpn_sniper_arctic' || id === 'wpn_sniper_sweet') {
      /* Снайперская винтовка (фото IMG_3160): длинный ствол через спину. */
      drawSniper(ctx, cx - face * w * 0.30, h * 0.40, w,
        id === 'wpn_sniper_arctic' ? '#3f4450' : '#e0447c',
        id === 'wpn_sniper_arctic' ? '#2456c9' : '#ffffff',
        id === 'wpn_sniper_sweet');
      return;
    }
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
  /* Пятиконечная звезда (для ткани cloth_star — фото IMG_3150: синее тело
     с жёлтой звездой). Центр cx/cy, радиус r. */
  function star(ctx, cx, cy, r) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var rr = (i % 2) ? r * 0.45 : r;
      var a = -Math.PI / 2 + i * Math.PI / 5;
      if (i) ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      else ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
  }
  /* Ткань-одежда (фото IMG_3150: экран CLOTH; фото IMG_3151: красное тело
     вместо чёрного = «OSA ADDED CLOTHES!»). Красит тело фигурки — прямоугольник
     под головой (в движке figure(): голова — круг d = w, тело от w + h*FIG_GAP).
     Голова остаётся чёрной, как на фото-шутке «HOW DID YOU WEAR YOUR CLOTHES». */
  function cloth(ctx, id, w, h) {
    var top = w + h * 0.049, bh = h - top;
    if (bh <= 0) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, top, w, bh); ctx.clip();
    var fill = id === 'cloth_lavender' ? '#c4b5fd'
             : id === 'cloth_teal'     ? '#2dd4bf'
             : id === 'cloth_red'      ? '#dc2626'
             : id === 'cloth_berry'    ? '#6366f1'
             : id === 'cloth_fur'      ? '#7c3aed'
             : id === 'cloth_star'     ? '#3b82f6' : null;
    if (!fill) { ctx.restore(); return; }
    ctx.fillStyle = fill; ctx.fillRect(0, top, w, bh);
    if (id === 'cloth_fur') {
      /* фиолетовая ткань с зелёным ворсом по низу (фото: карточка с «травкой») */
      ctx.fillStyle = '#4ade80';
      for (var fx = 0; fx < w + 3; fx += 4) {
        var fh = 3 + ((fx * 7) % 5);
        ctx.fillRect(fx, h - fh, 2.2, fh);
      }
      ctx.fillRect(0, h - 2, w, 2);
    } else if (id === 'cloth_star') {
      /* жёлтая звезда и две строки текста — как на превью с фото IMG_3150 */
      ctx.fillStyle = '#facc15';
      star(ctx, w / 2, top + bh * 0.40, Math.min(w, bh) * 0.27);
      ctx.fillStyle = '#dc2626';
      ctx.font = '800 ' + Math.max(3, Math.round(h * 0.052)) + 'px Arial, Helvetica, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('AIBROFIST', w / 2, top + bh * 0.70);
      ctx.fillText('COOL GAME', w / 2, top + bh * 0.87);
    }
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
    } else {
      /* ткань — на тело, под шляпу (фото IMG_3150/IMG_3151) */
      if (c.cloth) ids(c.cloth).forEach(function (id) { cloth(ctx, id, w, h); });
      if (c.hat) ids(c.hat).forEach(function (id) { hat(ctx, id, w, h, face); });
    }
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
    var SLOT_BY_PREFIX = { jetpack: 'gear', guitar: 'gear', speaker: 'gear', wpn: 'gear' };
    /* оружие (фото IMG_3160): карточка без фигурки — сам ствол по диагонали,
       как на фотографии магазина */
    if (id.indexOf('wpn_') === 0) {
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.translate(W * 0.10, H * 0.76);
      ctx.rotate(-0.62);
      var ws = W * 0.40;
      if (id === 'wpn_p90_violet') drawP90(ctx, 0, 0, ws, '#4a2e66', '#2e1c42', true);
      else if (id === 'wpn_p90_bubble') drawP90(ctx, 0, 0, ws, '#e0447c', '#b32b5f', false);
      else if (id === 'wpn_sniper_arctic') drawSniper(ctx, 0, 0, ws * 0.9, '#3f4450', '#2456c9', false);
      else drawSniper(ctx, 0, 0, ws * 0.9, '#e0447c', '#ffffff', true);
      ctx.restore();
      return;
    }
    var head = id.split('_')[0];
    var slot = SLOT_BY_PREFIX[head] || (head === 'cape' || head === 'wings' ? 'back' : head);
    ctx.clearRect(0, 0, W, H);
    var c = {}; c[slot] = id;
    /* фигурка масштабируется от размера канваса: в магазине карточки крупнее —
       превью тоже крупнее (фото IMG_3206), на маленьких канвасах всё как было */
    var w = Math.max(14, Math.round(W * 0.18)), h = Math.max(48, Math.round(H * 0.76)), x0 = W / 2 - w / 2, y0 = H - h - 6, t = Date.now();
    if (slot === 'trail') { var pts = []; for (var i = 0; i < 14; i++) pts.push([W * 0.1 + i * W * 0.058, H - 8 - Math.sin(i / 2) * 4]); ctx.save(); drawTrail(ctx, id, pts, t); ctx.restore(); }
    ctx.save(); ctx.translate(x0, y0);
    drawFig(ctx, c, w, h, 1, 'back', t);
    ctx.fillStyle = '#000000'; ctx.beginPath(); ctx.arc(w / 2, w / 2, w / 2, 0, 6.2832); ctx.fill(); ctx.fillRect(0, w + 2, w, h - w - 2);
    drawFig(ctx, c, w, h, 1, 'front', t);
    ctx.restore();
    if (slot === 'pet') drawPet(ctx, id, W / 2 + w * 1.6, H - 6, -1, t);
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

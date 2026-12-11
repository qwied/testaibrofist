/* Косметика за монеты (идеи игроков: шляпы, плащи, крылья, след за игроком, питомец, эффект
   смерти, радужное свечение). Покупается навсегда, надевается по одной вещи на слот; что надето,
   видят все — игра спрашивает /cosm/many по никам (как скины, см. /skins/many). Рисует cosmDraw.js. */
'use strict';
const CATALOG = [
  { id: 'hat_party',     slot: 'hat',   price: 30 },
  { id: 'hat_cap',       slot: 'hat',   price: 40 },
  { id: 'hat_beanie',    slot: 'hat',   price: 40 },
  { id: 'hat_top',       slot: 'hat',   price: 80 },
  { id: 'hat_crown',     slot: 'hat',   price: 250 },
  { id: 'cape_red',      slot: 'back',  price: 60 },
  { id: 'cape_blue',     slot: 'back',  price: 60 },
  { id: 'wings_bat',     slot: 'back',  price: 150 },
  { id: 'wings_angel',   slot: 'back',  price: 200 },
  { id: 'trail_spark',   slot: 'trail', price: 80 },
  { id: 'trail_fire',    slot: 'trail', price: 120 },
  { id: 'trail_rainbow', slot: 'trail', price: 200 },
  { id: 'pet_slime',     slot: 'pet',   price: 100 },
  { id: 'pet_cat',       slot: 'pet',   price: 150 },
  { id: 'pet_dog',       slot: 'pet',   price: 150 },
  { id: 'death_confetti',slot: 'death', price: 60 },
  { id: 'death_ghost',   slot: 'death', price: 80 },
  { id: 'glow_rgb',      slot: 'glow',  price: 300 },
  { id: 'nick_gold',     slot: 'nick',  price: 120 },
  { id: 'nick_glow',     slot: 'nick',  price: 200 },
  /* Реактивный ранец (идея «Add jetpack. You can fly when you buy this»):
     слот gear. Купил — в игре держи «вверх» в воздухе, и ранец тянет вверх,
     пока не кончится топливо; на земле оно снова наполняется. Золотой
     держит вдвое больше топлива. Рисует cosmDraw.js, летает game.html. */
  { id: 'jetpack',      slot: 'gear',  price: 400 },
  { id: 'jetpack_gold', slot: 'gear',  price: 900 },
  /* Гитара и усилитель (фото IMG_3207: электрогитара с молнией за 75 монет,
     усилитель FREE). Гитара — на спине за гитарный ремень; усилитель
     стоит за спиной и «играет» вместе с игроком. Рисует cosmDraw.js. */
  { id: 'guitar',  slot: 'gear',  price: 75 },
  { id: 'speaker', slot: 'gear',  price: 0 },
  /* Оружие с фото игрока (IMG_3160): четыре карточки, у каждой цена 200 монет —
     фиолетовый П90 с «печатными дорожками», снайперская винтовка с синей
     полосой, розовый П90 и «зефирная» винтовка с сердечками. Носится в слоте
     gear за спиной, как гитара. Рисует cosmDraw.js. */
  { id: 'wpn_p90_violet',    slot: 'gear', price: 200 },
  { id: 'wpn_sniper_arctic', slot: 'gear', price: 200 },
  { id: 'wpn_p90_bubble',    slot: 'gear', price: 200 },
  { id: 'wpn_sniper_sweet',  slot: 'gear', price: 200 },
  /* Большой пак образов с фото игрока (IMG_3200–IMG_3206): рыцарь, ведьма,
     солдат, астронавт, фараон, викинг, волшебник, гриб, берет, шляпа-коробка,
     свеча, оленьи рога, заячьи уши, динозавр, акула, призрак, пират, капитан,
     клоун, волк, кошка-худи, медуза, сова, очки, три зимних набора «шапка+шарф»,
     аквариум с рыбками и скелет (последние два — прямо с фото карточек магазина,
     где цена 50 монет). Плюс крылья моли и орла в слот back. */
  { id: 'hat_knight',    slot: 'hat', price: 80 },
  { id: 'hat_ghostface', slot: 'hat', price: 70 },
  { id: 'hat_witch',     slot: 'hat', price: 50 },
  { id: 'hat_soldier',   slot: 'hat', price: 60 },
  { id: 'hat_astronaut', slot: 'hat', price: 90 },
  { id: 'hat_pharaoh',   slot: 'hat', price: 120 },
  { id: 'hat_viking',    slot: 'hat', price: 60 },
  { id: 'hat_wizard',    slot: 'hat', price: 50 },
  { id: 'hat_mushroom',  slot: 'hat', price: 50 },
  { id: 'hat_beret',     slot: 'hat', price: 40 },
  { id: 'hat_explorer',  slot: 'hat', price: 50 },
  { id: 'hat_box',       slot: 'hat', price: 45 },
  { id: 'hat_candle',    slot: 'hat', price: 55 },
  { id: 'hat_antlers',   slot: 'hat', price: 60 },
  { id: 'hat_rabbit',    slot: 'hat', price: 55 },
  { id: 'hat_dino',      slot: 'hat', price: 80 },
  { id: 'hat_shark',     slot: 'hat', price: 80 },
  { id: 'hat_ghost',     slot: 'hat', price: 65 },
  { id: 'hat_pirate',    slot: 'hat', price: 50 },
  { id: 'hat_captain',   slot: 'hat', price: 70 },
  { id: 'hat_clown',     slot: 'hat', price: 60 },
  { id: 'hat_wolf',      slot: 'hat', price: 80 },
  { id: 'hat_cathood',   slot: 'hat', price: 70 },
  { id: 'hat_jelly',     slot: 'hat', price: 70 },
  { id: 'hat_owl',       slot: 'hat', price: 75 },
  { id: 'hat_sunglasses',slot: 'hat', price: 45 },
  { id: 'hat_winter_red',   slot: 'hat', price: 55 },
  { id: 'hat_winter_green', slot: 'hat', price: 55 },
  { id: 'hat_winter_blue',  slot: 'hat', price: 55 },
  { id: 'hat_fishbowl',  slot: 'hat', price: 100 },
  { id: 'hat_skeleton',  slot: 'hat', price: 100 },
  { id: 'wings_moth', slot: 'back', price: 160 },
  { id: 'wings_eagle', slot: 'back', price: 180 },
  /* Одежда-ткань (фото IMG_3150: экран CLOTH — превью персонажа и карточки
     тканей 2×2; фото IMG_3151: красное тело вместо чёрного = «OSA ADDED
     CLOTHES!»). Ткань красит тело фигурки, голова остаётся чёрной.
     Синяя с жёлтой звездой и надписью — как на превью с фото. */
  { id: 'cloth_lavender', slot: 'cloth', price: 40 },
  { id: 'cloth_teal',     slot: 'cloth', price: 40 },
  { id: 'cloth_red',      slot: 'cloth', price: 40 },
  { id: 'cloth_berry',    slot: 'cloth', price: 50 },
  { id: 'cloth_fur',      slot: 'cloth', price: 80 },
  { id: 'cloth_star',     slot: 'cloth', price: 100 }
];
const BY_ID = {};
CATALOG.forEach(c => { BY_ID[c.id] = c; });
const SLOTS = ['hat', 'back', 'trail', 'pet', 'death', 'glow', 'nick', 'gear', 'cloth'];
const MERGE_PRICE = 200;   // слияние двух своих вещей одной категории — платное, чтобы не заспамили

/* Слияние (идея #775 «Ability to merge skins»): две купленные вещи ОДНОГО
   слота складываются в одну новую — id 'merge_<a>__<b>'. Носится как один
   предмет в том же слоте, рисуются обе сразу (см. cosmDraw.js). Каталог
   merged — это часть каталога игрока, не общий: у каждого свои сочетания. */
function mergedId(a, b) {
  const s = [a, b].sort();
  return 'merge_' + s[0] + '__' + s[1];
}
function partsOfMerged(id) {
  const m = /^merge_(.+)__(.+)$/.exec(String(id || ''));
  if (!m || !BY_ID[m[1]] || !BY_ID[m[2]] || BY_ID[m[1]].slot !== BY_ID[m[2]].slot) return null;
  return [m[1], m[2]];
}
/* Слот вещи: у merged — слот её частей, у обычной — из каталога. */
function slotOf(id) {
  const parts = partsOfMerged(id);
  if (parts) return BY_ID[parts[0]].slot;
  return BY_ID[id] ? BY_ID[id].slot : null;
}

function equippedOf(u) {
  const out = {};
  const c = u && u.cosm && typeof u.cosm === 'object' ? u.cosm : {};
  SLOTS.forEach(s => { if (c[s] && slotOf(c[s]) === s) out[s] = c[s]; });
  return out;
}

function register(app, acc) {
  const userOf = name => acc.getDb().users[acc.key(name)];
  app.get('/cosm/shop', (req, res) => {
    const u = acc.currentUser(req);
    /* Слитые вещи (см. /cosm/merge) — в каталоге самого игрока: отдаём их
       вместе с общим каталогом, чтобы магазин показывал их как обычные
       вещи (цены у них нет — они получаются слиянием, а не покупкой). */
    const items = CATALOG.slice();
    const owned = Array.isArray(u && u.cosmOwned) ? u.cosmOwned : [];
    owned.forEach(id => {
      const parts = partsOfMerged(id);
      if (parts) items.push({ id: id, slot: slotOf(id), price: 0, merged: parts });
    });
    res.json({ items: items, owned: owned, equipped: equippedOf(u), coins: u ? u.coins || 0 : 0, signed: !!u, mergePrice: MERGE_PRICE });
  });
  app.get('/cosm/my', (req, res) => res.json(equippedOf(acc.currentUser(req))));
  app.get('/cosm/many', (req, res) => {
    const names = String(req.query.names || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 60);
    const out = {};
    names.forEach(n => { const u = userOf(n); if (u) { const e = equippedOf(u); if (Object.keys(e).length) out[n] = e; } });
    res.json({ cosm: out });
  });
  app.post('/cosm/buy', (req, res) => {
    const u = acc.currentUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const it = BY_ID[String(req.body.id || '')];
    if (!it) return res.json({ status: 'error', message: 'No such item' });
    if (!Array.isArray(u.cosmOwned)) u.cosmOwned = [];
    if (u.cosmOwned.indexOf(it.id) !== -1) return res.json({ status: 'error', message: 'You already have it' });
    if ((u.coins || 0) < it.price) return res.json({ status: 'error', message: 'You need ' + (it.price - (u.coins || 0)) + ' more coins' });
    u.coins -= it.price;
    u.cosmOwned.push(it.id);
    if (!u.cosm || typeof u.cosm !== 'object') u.cosm = {};
    u.cosm[it.slot] = it.id;                 // купил — сразу надето
    acc.save();
    res.json({ status: 'success', coins: u.coins, owned: u.cosmOwned, equipped: equippedOf(u) });
  });
  // «Случайный образ» (идея «случайный скин кнопкой»): в каждом слоте — случайная из купленных вещей или ничего
  app.post('/cosm/random', (req, res) => {
    const u = acc.currentUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const owned = Array.isArray(u.cosmOwned) ? u.cosmOwned.filter(id => BY_ID[id]) : [];
    if (!owned.length) return res.json({ status: 'error', message: 'Buy some accessories first' });
    u.cosm = {};
    SLOTS.forEach((sl) => {
      const mine = owned.filter(id => BY_ID[id].slot === sl);
      const pick = Math.floor(Math.random() * (mine.length + 1));
      if (pick < mine.length) u.cosm[sl] = mine[pick];
    });
    if (!Object.keys(u.cosm).length) u.cosm[BY_ID[owned[0]].slot] = owned[0];
    acc.save();
    res.json({ status: 'success', equipped: equippedOf(u) });
  });
  app.post('/cosm/equip', (req, res) => {
    const u = acc.currentUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const slot = String(req.body.slot || ''), id = String(req.body.id || '');
    if (SLOTS.indexOf(slot) === -1) return res.json({ status: 'error', message: 'No such slot' });
    if (!u.cosm || typeof u.cosm !== 'object') u.cosm = {};
    if (!id) delete u.cosm[slot];
    else {
      if (slotOf(id) !== slot || !Array.isArray(u.cosmOwned) || u.cosmOwned.indexOf(id) === -1)
        return res.json({ status: 'error', message: 'Buy it first' });
      u.cosm[slot] = id;
    }
    acc.save();
    res.json({ status: 'success', equipped: equippedOf(u) });
  });

  /* Слияние двух купленных вещей одного слота в одну (см. mergedId выше).
     Обе должны быть у игрока; повторное слияние той же пары — та же вещь,
     второй раз монеты не берём. */
  app.post('/cosm/merge', (req, res) => {
    const u = acc.currentUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const a = String(req.body.a || ''), b = String(req.body.b || '');
    if (!BY_ID[a] || !BY_ID[b]) return res.json({ status: 'error', message: 'No such item' });
    if (BY_ID[a].slot !== BY_ID[b].slot) return res.json({ status: 'error', message: 'Different slots' });
    if (a === b) return res.json({ status: 'error', message: 'Pick two different items' });
    if (!Array.isArray(u.cosmOwned) || u.cosmOwned.indexOf(a) === -1 || u.cosmOwned.indexOf(b) === -1)
      return res.json({ status: 'error', message: 'Buy both items first' });
    const id = mergedId(a, b);
    const isNew = u.cosmOwned.indexOf(id) === -1;
    if (isNew) {
      if ((u.coins || 0) < MERGE_PRICE) return res.json({ status: 'error', message: 'You need ' + (MERGE_PRICE - (u.coins || 0)) + ' more coins' });
      u.coins -= MERGE_PRICE;
      u.cosmOwned.push(id);
    }
    if (!u.cosm || typeof u.cosm !== 'object') u.cosm = {};
    u.cosm[BY_ID[a].slot] = id;               // слил — новая вещь сразу надета
    acc.save();
    res.json({ status: 'success', coins: u.coins, owned: u.cosmOwned, equipped: equippedOf(u), merged: id });
  });
}

module.exports = { register, CATALOG, equippedOf, mergedId, partsOfMerged, slotOf, MERGE_PRICE };

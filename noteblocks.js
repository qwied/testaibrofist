/* Ноты-блоки (идеи #463/#714 «Note blocks» из messages.txt): WebAudio-
   синтезатор для блоков-нот редактора. Файл отдельный НАМЕРЕННО: sound.js
   — общие эффекты игры, его по решению владельца не трогаем; здесь свой
   AudioContext и своя полифония, ничего общего.

   Плита ноты задаётся названием высоты тона ("C4"…"B5", см. NOTE_PITCHES
   в движке). Звук — мягкий «колокольчик» (треугольная волна + огибающая
   затухания), чтобы ноты по карте складывались в мелодию, а не в гул. */
(function () {
  'use strict';
  /* Полная таблица частот C4..B5 (равномерно темперированный строй, A4=440). */
  var FREQ = {
    'C4':261.63, 'C#4':277.18, 'D4':293.66, 'D#4':311.13, 'E4':329.63, 'F4':349.23,
    'F#4':369.99, 'G4':392.00, 'G#4':415.30, 'A4':440.00, 'A#4':466.16, 'B4':493.88,
    'C5':523.25, 'C#5':554.37, 'D5':587.33, 'D#5':622.25, 'E5':659.25, 'F5':698.46,
    'F#5':739.99, 'G5':783.99, 'G#5':830.61, 'A5':880.00, 'A#5':932.33, 'B5':987.77
  };
  var ac = null, lastAt = 0;

  function ctx() {
    if (ac) return ac;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ac = new AC(); } catch (e) { return null; }
    return ac;
  }

  /* Одна нота: треугольная волна с быстрым мягким затуханием. Слишком
     частые вызовы (игрок стоит на плите) глушим — 60 мс между нотами. */
  function play(note) {
    var f = FREQ[note] || FREQ.C4;
    var a = ctx();
    if (!a) return;
    var now = Date.now();
    if (now - lastAt < 60) return;
    lastAt = now;
    try {
      if (a.state === 'suspended') a.resume();
      var t = a.currentTime;
      var osc = a.createOscillator();
      var gain = a.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.22, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(gain).connect(a.destination);
      osc.start(t);
      osc.stop(t + 0.45);
      osc.onended = function () { try { osc.disconnect(); gain.disconnect(); } catch (e) {} };
    } catch (e) { /* звук не должен ронять игру */ }
  }

  window.BFNotes = { play: play, freq: function (n) { return FREQ[n] || 0; }, pitches: Object.keys(FREQ) };
})();

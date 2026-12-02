/* AIBROFIST — цензура мата (идея «Profanity filter» из messages.txt:
   «swears auto-censored with asterisks»). Работает на показе текста:
   в игре, в лобби-чате и в истории чата. Список слов общий, замена —
   звёздочки той же длины, чтобы реплики не «плясали». Переключатель
   живёт в Settings → Chat (localStorage bfCensor, по умолчанию включён
   — идея игрока была именно «мат сам себя цензурирует»). */
(function () {
  'use strict';

  /* Слова заданы с точками вместо гласных вариантов и без окончаний:
     регэксп ловит основу с любыми суффиксами. Латиница и кириллица. */
  var STEMS = [
    // английский
    'fuck', 'sh[i1]t', 'bitch', 'whore', 'slut', 'cunt', 'dick', 'cock',
    'asshole', 'bastard', 'motherfuck', 'n[i1]gg', 'f4gg', 'retard', 'cumm',
    // русский
    'х[уy][йяиеё]', 'бл[яy]', 'п[иi]зд', 'хер', 'елд', 'муд[аоиеу]', 'др[ао]ч',
    'е[б6][аоиыеу]', 'ёб', 'шлюх', 'сук', 'гандон', 'гондон', 'пидор', 'пидар',
    'пидорaс', 'залуп', 'срак', 'мраз', 'долбо', 'гнид'
  ];

  var RE = null;
  function re() {
    if (RE) return RE;
    RE = new RegExp('(' + STEMS.join(')|(') + ')', 'gi');
    return RE;
  }

  function on() {
    try { return localStorage.getItem('bfCensor') !== '0'; } catch (e) { return true; }
  }

  function set(v) {
    try { localStorage.setItem('bfCensor', v ? '1' : '0'); } catch (e) {}
  }

  function clean(text) {
    var s = String(text == null ? '' : text);
    if (!on() || !s) return s;
    return s.replace(re(), function (m) {
      return m[0] + '*'.repeat(Math.max(3, m.length - 1));
    });
  }

  window.BFProfanity = { clean: clean, on: on, set: set };
})();

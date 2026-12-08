/* «Көксерек» — тапсырмалар конфигурациясы.
 * Бір файл: клиент (window.KokConfig) да, сервер (require) да осыны пайдаланады.
 * ES2017-ден аспайтын синтаксис (ескі интерактивті тақталар үшін).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.KokConfig = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * РЕДАКТОРЛАУҒА БОЛАТЫН БӨЛІК
   * ------------------------------------------------------------------ */

  // 3-тапсырма («Композициялық құрылым») кілті ӘЗІРГЕ АЛДЫН АЛА: бастапқы скриншотта
  // ашылмалы тізімдердің нұсқалары мен авторлық кілт көрінбейді. Тапсырыс берушімен
  // келіскеннен кейін массивті түзетіп, COMPOSITION_KEY_CONFIRMED мәнін true етіңіз.
  var COMPOSITION_PARTS = ['Басталуы', 'Дамуы', 'Шиеленісуі', 'Шешімі'];
  var COMPOSITION_KEY = ['Басталуы', 'Дамуы', 'Шиеленісуі', 'Шешімі'];
  var COMPOSITION_KEY_CONFIRMED = false;

  // Финалдық сурет. Әдепкіде public/img/final.webp (+ final.jpg резерві) — бұл фото емес, кодпен салынған
  // иллюстрация. Рұқсат етілген нағыз фото болса, сол атаумен файлдарды алмастырыңыз (WebP және JPEG).
  // null қойсаңыз немесе файл ашылмаса — /img/steppe.svg көрсетіледі.
  var FINAL_IMAGE = { webp: '/img/final.webp', jpg: '/img/final.jpg', alt: 'Дала, таулар және далада тұрған сұр қасқыр' };

  /* ------------------------------------------------------------------ */

  var LIMITS = {
    nameMax: 60,
    textMax: 3000,       // ашық мәтіндер үшін қатаң емес жоғарғы шек (мәтін қиылмайды, тек сервер қабылдамайды)
    feedbackMax: 500,
    wordsMin: 5,
    monologMin: 80,
    monologMax: 100,
    participantsMax: 200
  };

  var TASKS = [
    {
      id: 1,
      title: 'Із кесуші',
      context: '«Көксерек» атауын алғаш көрген оқушы шығарманың мазмұнын толық білмей тұрып, шығарма туралы қандай болжам жасай алады? Сөздер арқылы ойлау — әдеби талдаудың бірінші қадамы.',
      instruction: 'Төмендегі сөздерден кемінде 5 ассоциация таңдап, содан кейін шығарманың тақырыбы туралы болжамыңызды жазыңыз.',
      words: ['еркіндік', 'дала', 'қауіп', 'табиғат', 'жалғыздық', 'күш', 'адам', 'қасқыр', 'мейірім', 'қақтығыс', 'сағыныш', 'тағдыр'],
      emptyPicked: 'Кемінде 5 сөз таңдаңыз',
      guessLabel: 'Болжамыңыз:',
      guessPlaceholder: 'Осы ассоциацияларға сүйеніп, шығарманың тақырыбы туралы алғашқы болжамыңызды жазыңыз...',
      hint: 'Атауды дауыстап оқып көріңіз: көз алдыңызға қандай көрініс, сезім немесе дыбыс келеді? Алдымен сөздерді таңдап, содан кейін олардың арасындағы байланысты өз сөзіңізбен жазыңыз.'
    },
    {
      id: 2,
      title: 'Тақырып пен идея',
      context: 'Тақырып — шығармада не туралы айтылғаны. Идея — автордың ойы. Мәселе — шешілмеген қайшылық. Осы үшеуін ажырата білу — терең талдаудың негізі.',
      instruction: 'Тұжырымдарды дұрыс санатқа орналастырыңыз:',
      selectPlaceholder: 'Таңдаңыз',
      options: ['Тақырып', 'Идея', 'Мәселе'],
      items: [
        'Адам мен табиғаттың қарым-қатынасы',
        'Жабайы жануарды қолға үйрету мүмкін емес',
        'Адамның табиғатты бағындыруға тырысуы'
      ],
      key: ['Тақырып', 'Идея', 'Мәселе'],
      keyConfirmed: true,
      textLabel: 'Шығарманың негізгі идеясын өз сөзіңмен тұжырымда:',
      textPlaceholder: '2-3 сөйлеммен жазыңыз...',
      hint: 'Үш сұрақ қойып көріңіз: шығарма не туралы? Автор не айтқысы келеді? Шешілмеген қайшылық қайда жатыр? Әр тұжырым осы сұрақтардың қайсысына жауап беретінін салыстырыңыз.'
    },
    {
      id: 3,
      title: 'Композициялық құрылым',
      context: 'Шығарма композициясы — оқиғалардың орналасу тәртібі. Әр оқиғаны тиісті композициялық бөлікке сәйкестендіріңіз.',
      instruction: '',
      selectPlaceholder: 'Таңдаңыз',
      options: COMPOSITION_PARTS,
      items: [
        'Құрмаш қасқыр баласын тапқан',
        'Көксерек өсіп, жабайыланады',
        'Көксерек малға шабуыл жасайды',
        'Көксеректі өлтіреді'
      ],
      key: COMPOSITION_KEY,
      keyConfirmed: COMPOSITION_KEY_CONFIRMED,
      textLabel: 'Композиция шығарманың идеясын ашуға қалай көмектеседі?',
      textPlaceholder: 'Ойыңызды жазыңыз...',
      hint: 'Оқиғаларды шығармада болған ретімен қойып шығыңыз. Әр оқиға іс-әрекеттің қай кезеңіне жататынын — басталып жатыр ма, өрбіп жатыр ма, шиеленісіп жатыр ма, аяқталып жатыр ма — салыстырыңыз.'
    },
    {
      id: 4,
      title: 'Көксеректің ішкі дауысы',
      context: 'Шығармашылық жазылым: Көксеректің атынан ішкі монолог жазыңыз. Кейіпкердің сезімін, ішкі қайшылығын, табиғи инстинктін және адаммен қарым-қатынасын көрсетіңіз.',
      instruction: 'Көксеректің атынан 80–100 сөздік ішкі монолог жазыңыз',
      textPlaceholder: 'Мен — Көксерекпін. Бүгін түнде...',
      selfTitle: 'Өзін-өзі бағалау:',
      selfItems: [
        'Кейіпкердің сезімі көрсетілген',
        'Ішкі қайшылық бар',
        'Табиғи инстинкт сезіледі',
        'Адаммен қарым-қатынас бар',
        'Шығарма атмосферасына сәйкес'
      ],
      hint: 'Көксеректің орнына өзіңізді қойыңыз: ол түнде не сезеді? Адамға қалай қарайды? Оның ішінде қандай екі түрлі тілек тартысады? Бірінші жақтан («мен») жазыңыз.'
    }
  ];

  var RATINGS = [
    { v: 5, label: 'Өте ұнады' },
    { v: 4, label: 'Ұнады' },
    { v: 3, label: 'Орташа' },
    { v: 2, label: 'Қиындықтар болды' },
    { v: 1, label: 'Ұнамады' }
  ];

  var FEEDBACK = {
    question: 'Бүгінгі жұмыс сізге ұнады ма?',
    textLabel: 'Бүгінгі жұмыстан қандай әсер алдыңыз?',
    textPlaceholder: 'Ойыңызды сөзбен немесе сөйлеммен жазыңыз...',
    submit: 'Жіберу',
    thanks: 'Пікіріңізге рақмет!'
  };

  var FINAL = {
    kicker: 'Мұхтар Әуезов • Көксерек',
    title: 'Назарларыңызға рақмет!',
    sub: 'Белсенді қатысқандарыңыз үшін алғыс білдіреміз!'
  };

  /* ---------------------------- көмекшілер --------------------------- */

  var WORD_CHAR = /[A-Za-z0-9À-ɏЀ-ԯ]/;

  // Сөз саны (таңбалар емес): бос орындармен бөлінген, ең болмаса бір әрпі/цифры бар бөліктер.
  function countWords(s) {
    if (typeof s !== 'string') { return 0; }
    var parts = s.trim().split(/\s+/);
    var n = 0;
    for (var i = 0; i < parts.length; i++) {
      if (parts[i] && WORD_CHAR.test(parts[i])) { n++; }
    }
    return n;
  }

  // Басқару таңбаларын алып тастап, жолдарды нормалайды; шектен асса null қайтарады (қимайды).
  function cleanText(s, max) {
    if (typeof s !== 'string') { return ''; }
    var t = s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩﻿]/g, '').trim();
    if (max && t.length > max) { return null; }
    return t;
  }

  function cleanName(s) {
    if (typeof s !== 'string') { return ''; }
    return s.replace(/[\u0000-\u001F\u007F​-‏‪-‮⁦-⁩﻿]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function taskById(id) {
    for (var i = 0; i < TASKS.length; i++) { if (TASKS[i].id === id) { return TASKS[i]; } }
    return null;
  }

  function indexOf(arr, v) { return arr.indexOf(v); }

  // Жауапты тазалап, форматын тексереді. Қайтарады: { ok, answer, errors[], warnings[], score }.
  // errors — жіберуге кедергі; warnings — ескерту (жіберуге болады).
  function validate(taskId, raw) {
    var t = taskById(taskId);
    var res = { ok: false, answer: null, errors: [], warnings: [], score: { correct: null, total: 0 } };
    if (!t || !raw || typeof raw !== 'object') { res.errors.push('Жауап форматы дұрыс емес.'); return res; }
    var a, i;

    if (taskId === 1) {
      var words = [];
      var src = Array.isArray(raw.words) ? raw.words : [];
      for (i = 0; i < src.length; i++) {
        if (indexOf(t.words, src[i]) !== -1 && indexOf(words, src[i]) === -1) { words.push(src[i]); }
      }
      var guess = cleanText(raw.guess, LIMITS.textMax);
      if (guess === null) { res.errors.push('Болжам тым ұзын.'); guess = ''; }
      if (words.length < LIMITS.wordsMin) {
        res.errors.push('Кемінде ' + LIMITS.wordsMin + ' сөз таңдаңыз. Қазір: ' + words.length + '.');
      }
      if (!guess) { res.errors.push('Болжамыңызды жазыңыз.'); }
      a = { words: words, guess: guess };
    } else if (taskId === 2 || taskId === 3) {
      var n = t.items.length;
      var cats = [];
      var srcCats = Array.isArray(raw.cats) ? raw.cats : (Array.isArray(raw.parts) ? raw.parts : []);
      var missing = 0;
      for (i = 0; i < n; i++) {
        var c = srcCats[i];
        if (typeof c === 'string' && indexOf(t.options, c) !== -1) { cats.push(c); }
        else { cats.push(''); missing++; }
      }
      var txt = cleanText(taskId === 2 ? raw.idea : raw.explain, LIMITS.textMax);
      if (txt === null) { res.errors.push('Мәтін тым ұзын.'); txt = ''; }
      if (missing) { res.errors.push('Барлық тұжырымға санат таңдаңыз. Таңдалмағаны: ' + missing + '.'); }
      if (!txt) { res.errors.push(taskId === 2 ? 'Негізгі идеяны өз сөзіңізбен жазыңыз.' : 'Композицияның рөлі туралы ойыңызды жазыңыз.'); }
      a = taskId === 2 ? { cats: cats, idea: txt } : { parts: cats, explain: txt };
      if (!missing) {
        var ok = 0;
        for (i = 0; i < n; i++) { if (cats[i] === t.key[i]) { ok++; } }
        res.score = { correct: ok, total: n };
      }
    } else {
      var text = cleanText(raw.text, LIMITS.textMax);
      if (text === null) { res.errors.push('Монолог тым ұзын.'); text = ''; }
      var checks = [];
      var srcChecks = Array.isArray(raw.checks) ? raw.checks : [];
      for (i = 0; i < t.selfItems.length; i++) { checks.push(srcChecks[i] === true); }
      var wc = countWords(text);
      if (wc === 0) { res.errors.push('Ішкі монологты жазыңыз.'); }
      else if (wc < LIMITS.monologMin || wc > LIMITS.monologMax) {
        res.warnings.push('Көлемі ' + LIMITS.monologMin + '–' + LIMITS.monologMax + ' сөз аралығында болуы керек. Қазір: ' + wc + ' сөз.');
      }
      a = { text: text, checks: checks };
    }
    res.answer = a;
    res.ok = res.errors.length === 0;
    return res;
  }

  return {
    COMPOSITION_KEY_CONFIRMED: COMPOSITION_KEY_CONFIRMED,
    FINAL_IMAGE: FINAL_IMAGE,
    LIMITS: LIMITS,
    TASKS: TASKS,
    RATINGS: RATINGS,
    FEEDBACK: FEEDBACK,
    FINAL: FINAL,
    countWords: countWords,
    cleanText: cleanText,
    cleanName: cleanName,
    taskById: taskById,
    validate: validate
  };
});

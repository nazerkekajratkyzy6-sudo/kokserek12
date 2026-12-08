/* Жауапты оқуға ыңғайлы түрде көрсету (қатысушының өз нәтижелері және мұғалімнің жеке карточкасы үшін ортақ). */
(function (g) {
  'use strict';
  var C = g.KokConfig, U = g.KokUtil, h = U.h;

  // o.self — өзін-өзі бағалау тізімін де көрсету
  function body(t, a, o) {
    o = o || {};
    if (!a) { return h('p', { class: 'lead', text: 'Жіберілген жауап жоқ.' }); }
    if (t.id === 1) {
      return h('div', null, [
        h('div', { class: 'q', text: 'Таңдалған сөздер' }),
        h('div', { class: 'tags' }, (a.words || []).map(function (w) { return h('span', { class: 'tag', text: w }); })),
        h('div', { class: 'q', text: 'Болжам' }), h('div', { class: 'a', text: a.guess || '' })
      ]);
    }
    if (t.id === 4) {
      var kids = [h('div', { class: 'q', text: 'Ішкі монолог · ' + C.countWords(a.text) + ' сөз' }), h('div', { class: 'a', text: a.text || '' })];
      if (o.self) {
        kids.push(h('div', { class: 'q', text: 'Өзін-өзі бағалау (қатысушының өз белгісі, объективті баға емес)' }));
        t.selfItems.forEach(function (label, i) {
          kids.push(h('div', { class: 'kv' }, [h('span', { text: label }), h('b', { text: a.checks && a.checks[i] ? '✓' : '—' })]));
        });
      }
      return h('div', null, kids);
    }
    var arr = a.cats || a.parts || [];
    var rows = t.items.map(function (item, i) {
      var good = arr[i] === t.key[i];
      return h('div', { class: 'kv' }, [h('span', { text: item }), h('b', { text: (arr[i] || '—') + (good ? ' ✓' : ' ✕') })]);
    });
    var cap = 'Сәйкестендіру' + (t.keyConfirmed ? '' : ' (✓/✕ — алдын ала кілт бойынша)');
    return h('div', null, [h('div', { class: 'q', text: cap }), h('div', null, rows),
      h('div', { class: 'q', text: t.textLabel }), h('div', { class: 'a', text: a.idea || a.explain || '' })]);
  }

  g.KokView = { body: body };
})(window);

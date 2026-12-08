'use strict';
const assert = require('assert');
const cfg = require('../lib/config');
const T = require('../public/js/teacher-data.js');

let n = 0;
function t(name, fn) { fn(); n++; console.log('  ✓', name); }

t('countWords саны сөзді санайды, таңбаны емес', () => {
  assert.strictEqual(cfg.countWords(''), 0);
  assert.strictEqual(cfg.countWords('   '), 0);
  assert.strictEqual(cfg.countWords('Мен — Көксерекпін.'), 2);
  assert.strictEqual(cfg.countWords('қарым-қатынас'), 1);
  assert.strictEqual(cfg.countWords('бір\nекі   үш'), 3);
});
t('1-тапсырма: 5 сөз және болжам міндетті; дубликат/бөтен сөз есептелмейді', () => {
  const w = cfg.TASKS[0].words;
  assert.strictEqual(cfg.validate(1, { words: w.slice(0, 4), guess: 'x' }).ok, false);
  assert.strictEqual(cfg.validate(1, { words: w.slice(0, 5), guess: '  ' }).ok, false);
  assert.strictEqual(cfg.validate(1, { words: [w[0], w[0], w[0], w[0], w[0], w[1]], guess: 'x' }).ok, false);
  assert.strictEqual(cfg.validate(1, { words: w.slice(0, 4).concat(['жасанды']), guess: 'x' }).ok, false);
  const ok = cfg.validate(1, { words: w.slice(0, 5), guess: ' Менің болжамым ' });
  assert.strictEqual(ok.ok, true); assert.strictEqual(ok.answer.guess, 'Менің болжамым');
});
t('2-тапсырма: 3 санат + мәтін; нәтиже кілт бойынша', () => {
  assert.strictEqual(cfg.validate(2, { cats: ['Тақырып', '', 'Мәселе'], idea: 'x' }).ok, false);
  assert.strictEqual(cfg.validate(2, { cats: ['Тақырып', 'Идея', 'Мәселе'], idea: '' }).ok, false);
  const a = cfg.validate(2, { cats: ['Тақырып', 'Идея', 'Мәселе'], idea: 'x' });
  assert.deepStrictEqual(a.score, { correct: 3, total: 3 });
  const b = cfg.validate(2, { cats: ['Идея', 'Идея', 'Тақырып'], idea: 'x' });
  assert.deepStrictEqual(b.score, { correct: 1, total: 3 });
  assert.strictEqual(cfg.validate(2, { cats: ['Басқа', 'Идея', 'Мәселе'], idea: 'x' }).ok, false);
});
t('3-тапсырма: 4 бөлік; алдын ала кілт', () => {
  const k = cfg.TASKS[2].key;
  const r = cfg.validate(3, { parts: k.slice(), explain: 'ой' });
  assert.deepStrictEqual(r.score, { correct: 4, total: 4 });
  assert.strictEqual(cfg.COMPOSITION_KEY_CONFIRMED, false);
  assert.strictEqual(cfg.TASKS[2].keyConfirmed, false);
  assert.strictEqual(cfg.TASKS[2].items.length, 4);
});
t('4-тапсырма: бос емес мәтін; ауқым ескерту, қате емес; мәтін қиылмайды', () => {
  assert.strictEqual(cfg.validate(4, { text: '', checks: [] }).ok, false);
  const short = cfg.validate(4, { text: 'Мен — Көксерекпін.', checks: [true, false, true, false, true] });
  assert.strictEqual(short.ok, true); assert.strictEqual(short.warnings.length, 1);
  assert.deepStrictEqual(short.answer.checks, [true, false, true, false, true]);
  const long = new Array(150).join('сөз ');
  const lv = cfg.validate(4, { text: long, checks: [] });
  assert.strictEqual(lv.ok, true); assert.strictEqual(lv.warnings.length, 1);
  assert.strictEqual(lv.answer.text.length, long.trim().length);
});
t('Монолог үлгісі 80–100 сөз', () => {
  const n = cfg.countWords(T.SAMPLES[4].text);
  assert.ok(n >= 80 && n <= 100, 'сөз саны: ' + n);
});
t('cleanName/cleanText: басқару таңбалары мен шектеу', () => {
  assert.strictEqual(cfg.cleanName('  Аян\u0000  ‮қызы  '), 'Аян қызы');
  assert.strictEqual(cfg.cleanText('a'.repeat(501), 500), null);
  assert.strictEqual(cfg.cleanText('<b>x</b>', 500), '<b>x</b>');
});
t('Тапсырмалар саны = 4, 7 жабық сәйкестендіру', () => {
  assert.strictEqual(cfg.TASKS.length, 4);
  assert.strictEqual(cfg.TASKS[1].items.length + cfg.TASKS[2].items.length, 7);
});
console.log('unit: ' + n + ' тест өтті');

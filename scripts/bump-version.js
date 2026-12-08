'use strict';
// CSS/JS өзгерткеннен кейін іске қосыңыз: барлық HTML-дағы ?v=... мәнін жаңартады (кэшті жаңарту үшін).
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'public');
const v = process.argv[2] || Date.now().toString(36);
fs.readdirSync(dir).filter((f) => /\.html$/.test(f)).forEach((f) => {
  const p = path.join(dir, f);
  const s = fs.readFileSync(p, 'utf8');
  fs.writeFileSync(p, s.replace(/\?v=[A-Za-z0-9_.-]+/g, '?v=' + v));
});
console.log('Нұсқа:', v);

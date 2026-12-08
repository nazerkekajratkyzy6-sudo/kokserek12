'use strict';
// Клиент кодының ES2017-ден аспауын тексереді (ескі интерактивті тақталар/Chrome 69 үшін).
const fs = require('fs');
const path = require('path');
const acorn = require('acorn');
const dir = path.join(__dirname, '..', 'public', 'js');
let bad = 0;
fs.readdirSync(dir).filter((f) => /\.js$/.test(f)).forEach((f) => {
  try { acorn.parse(fs.readFileSync(path.join(dir, f), 'utf8'), { ecmaVersion: 2017, sourceType: 'script' }); console.log('OK  ', f); }
  catch (e) { bad++; console.error('FAIL', f, e.message); }
});
const vend = path.join(__dirname, '..', 'public', 'vendor', 'qrcode.min.js');
try { acorn.parse(fs.readFileSync(vend, 'utf8'), { ecmaVersion: 2017, sourceType: 'script' }); console.log('OK   vendor/qrcode.min.js'); }
catch (e) { bad++; console.error('FAIL vendor/qrcode.min.js', e.message); }
process.exit(bad ? 1 : 0);

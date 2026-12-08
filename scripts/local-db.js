'use strict';
// Жергілікті сынақ үшін PGlite (WASM PostgreSQL) — тек dev/test. Өндірісте Neon қолданылады.
const fs = require('fs');
const path = require('path');

function norm(v) {
  if (typeof v === 'bigint') { return Number(v); }
  if (Array.isArray(v)) { return v.map(norm); }
  if (v && typeof v === 'object' && !(v instanceof Date)) {
    const o = {}; Object.keys(v).forEach((k) => { o[k] = norm(v[k]); }); return o;
  }
  return v;
}

async function createLocalDb(dataDir) {
  const { PGlite } = require('@electric-sql/pglite');
  const pg = dataDir ? new PGlite(dataDir) : new PGlite();
  await pg.waitReady;
  const sql = fs.readFileSync(path.join(__dirname, '..', 'db', '001_init.sql'), 'utf8');
  await pg.exec(sql);
  // Neon драйверіне ұқсас: int8 -> string болып келетінін қайталамаймыз, Number береміз.
  const executor = async (text, params) => {
    const r = await pg.query(text, params || []);
    return norm(r.rows);
  };
  return { pg, executor };
}

module.exports = { createLocalDb };

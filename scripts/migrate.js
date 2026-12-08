'use strict';
// Қосымша жол: db/*.sql файлдарын DATABASE_URL арқылы қолданады (негізгі жол — Neon SQL Editor).
const fs = require('fs');
const path = require('path');
const { neon } = require('@neondatabase/serverless');

(async () => {
  if (!process.env.DATABASE_URL) { console.error('DATABASE_URL орнатылмаған.'); process.exit(1); }
  const sql = neon(process.env.DATABASE_URL);
  const dir = path.join(__dirname, '..', 'db');
  const files = fs.readdirSync(dir).filter((f) => /\.sql$/.test(f)).sort();
  for (const f of files) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8').replace(/^\s*--.*$/gm, '');
    const stmts = text.split(/;\s*(?:\n|$)/).map((s) => s.trim()).filter(Boolean);
    for (const st of stmts) { await sql.query(st, []); }
    console.log('Қолданылды:', f, '(' + stmts.length + ' оператор)');
  }
})().catch((e) => { console.error('Қате:', e && e.message ? e.message : e); process.exit(1); });

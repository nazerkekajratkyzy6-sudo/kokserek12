'use strict';
const db = require('../lib/db');
const { handler } = require('../lib/http');

// Орналастыруды тексеру: деректер қорына қосылу және кестелердің болуы. Құпия мәліметтер қайтарылмайды.
module.exports = handler(['GET'], async () => {
  const rows = await db.query("select to_regclass('public.sessions') is not null as schema_ok", []);
  return { db: true, schema: !!(rows[0] && rows[0].schema_ok) };
});

'use strict';
const db = require('./db');
const { HttpError, clientIp } = require('./http');
const { sha256 } = require('./auth');

// Жиілікті шектеу: Postgres кестесінде терезе бойынша есептегіш. IP хэштеліп қана сақталады.
async function limit(req, bucket, max, windowSec, subject) {
  const who = subject || sha256((process.env.RATE_PEPPER || 'kokserek') + '|' + clientIp(req)).slice(0, 24);
  const now = Math.floor(Date.now() / 1000);
  const w = Math.floor(now / windowSec);
  const rows = await db.query(
    'insert into rate_limits (k, w, n, exp) values ($1, $2, 1, $3) ' +
    'on conflict (k, w) do update set n = rate_limits.n + 1 returning n',
    [bucket + ':' + who, w, now + windowSec * 2]
  );
  if (Math.random() < 0.02) { db.query('delete from rate_limits where exp < $1', [now]).catch(() => {}); }
  if (Number(rows[0].n) > max) {
    throw new HttpError(429, 'rate_limited', 'Сұраныс тым жиі. Бір сәттен кейін қайталаңыз.', { retryAfter: windowSec });
  }
}

module.exports = { limit };

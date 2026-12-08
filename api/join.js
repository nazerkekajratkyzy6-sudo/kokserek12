'use strict';
const db = require('../lib/db');
const { HttpError, handler, setCookie } = require('../lib/http');
const auth = require('../lib/auth');
const { limit } = require('../lib/rate');
const cfg = require('../lib/config');
const crypto = require('crypto');

// POST /api/join {code, name, joinKey} — қатысушы тек атын енгізеді.
// joinKey — құрылғы жасаған кездейсоқ кілт: жауап жоғалып, сұраныс қайталанса, қосарланған қатысушы пайда болмайды.
module.exports = handler(['POST'], async (req, res) => {
  await limit(req, 'join', 150, 60);
  const code = auth.normCode(req.body.code);
  const name = cfg.cleanName(req.body.name);
  if (!name) { throw new HttpError(400, 'name_required', 'Аты-жөніңізді енгізіңіз.'); }
  if (name.length > cfg.LIMITS.nameMax) { throw new HttpError(400, 'name_long', 'Аты-жөні ' + cfg.LIMITS.nameMax + ' таңбадан аспауы керек.'); }
  const joinKey = String(req.body.joinKey || '');
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(joinKey)) { throw new HttpError(400, 'bad_key', 'Қосылу кілті дұрыс емес. Бетті жаңартып көріңіз.'); }

  const s = await auth.loadSession(code);
  if (s.state !== 'open') { throw new HttpError(409, 'closed', 'Сессия аяқталған. Қосылу мүмкін емес.'); }

  const secret = auth.randomToken(32);
  const rows = await db.query(
    'with bump as (' +
    "  update sessions set rev = rev + 1 where id = $1::uuid and state = 'open' " +
    '  and (select count(*) from participants where session_id = $1::uuid) < $6::int returning rev' +
    ') ' +
    'insert into participants (id, session_id, name, secret_hash, join_key, rev) ' +
    'select $2::uuid, $1::uuid, $3::text, $4::text, $5::text, bump.rev from bump ' +
    'on conflict (session_id, join_key) do update set secret_hash = excluded.secret_hash ' +
    'returning id, name',
    [s.id, crypto.randomUUID(), name, auth.sha256(secret), joinKey, cfg.LIMITS.participantsMax]
  );
  if (!rows.length) { throw new HttpError(409, 'full', 'Қатысушылар саны шектен асты.'); }
  const token = rows[0].id + '.' + secret;
  setCookie(req, res, auth.participantCookieName(code), token, auth.COOKIE_MAX_AGE);
  return { participant: { id: rows[0].id, name: rows[0].name }, token, state: 'open' };
});

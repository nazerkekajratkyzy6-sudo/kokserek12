'use strict';
const db = require('../lib/db');
const { HttpError, handler } = require('../lib/http');
const auth = require('../lib/auth');
const { limit } = require('../lib/rate');
const cfg = require('../lib/config');

const KEY_RE = /^[A-Za-z0-9_-]{8,64}$/;

// POST /api/feedback {code, rating(1..5), text(≤500), idemKey} — әр қатысушыға бір пікір, жаңартуға болады.
module.exports = handler(['POST'], async (req) => {
  const code = auth.normCode(req.body.code);
  const rating = Number(req.body.rating);
  const idemKey = String(req.body.idemKey || '');
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) { throw new HttpError(422, 'bad_rating', 'Бағаны таңдаңыз.'); }
  const text = cfg.cleanText(req.body.text == null ? '' : req.body.text, cfg.LIMITS.feedbackMax);
  if (text === null) { throw new HttpError(422, 'text_long', 'Пікір ' + cfg.LIMITS.feedbackMax + ' таңбадан аспауы керек.'); }
  if (!KEY_RE.test(idemKey)) { throw new HttpError(400, 'bad_key', 'Жіберу кілті дұрыс емес.'); }

  const ctx = await auth.loadParticipantContext(req, code);
  await limit(req, 'feedback', 20, 60, ctx.participant.id);
  if (ctx.session.state !== 'open') { throw new HttpError(409, 'closed', 'Сессия аяқталды. Пікір қабылданбады.'); }

  const rows = await db.query(
    'with op as (' +
    '  insert into idempotency_keys (participant_id, key) values ($1::uuid, $2::text) on conflict do nothing returning 1' +
    '), bump as (' +
    "  update sessions set rev = rev + 1 where id = $3::uuid and state = 'open' and exists (select 1 from op) returning rev" +
    ') ' +
    'insert into feedback (session_id, participant_id, rating, body, rev) ' +
    'select $3::uuid, $1::uuid, $4::smallint, $5::text, bump.rev from bump ' +
    'on conflict (participant_id) do update set rating = excluded.rating, body = excluded.body, ' +
    '  hidden = case when feedback.body = excluded.body then feedback.hidden else false end, ' +
    '  rev = excluded.rev, updated_at = now() ' +
    'returning id',
    [ctx.participant.id, idemKey, ctx.session.id, rating, text]
  );
  return { applied: rows.length > 0 };
});

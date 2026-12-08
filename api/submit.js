'use strict';
const db = require('../lib/db');
const { HttpError, handler } = require('../lib/http');
const auth = require('../lib/auth');
const { limit } = require('../lib/rate');
const cfg = require('../lib/config');

const KEY_RE = /^[A-Za-z0-9_-]{8,64}$/;

// POST /api/submit {code, taskId, kind:'submit'|'progress', answer?, idemKey, clientTs}
//  kind=progress — оқушы «Тексеру» түймесін басқанда ғана жіберілетін бір реттік белгі («Орындалуда»);
//  kind=submit   — «Жауапты жіберу»: жауап қайта валидацияланады, нәтиже серверде есептеледі.
// Сессия revision-ы мен жауап бір SQL-операторда атомарлы өзгереді.
module.exports = handler(['POST'], async (req) => {
  const code = auth.normCode(req.body.code);
  const taskId = Number(req.body.taskId);
  const kind = req.body.kind;
  const idemKey = String(req.body.idemKey || '');
  if (!Number.isInteger(taskId) || taskId < 1 || taskId > 4) { throw new HttpError(400, 'bad_task', 'Тапсырма нөмірі дұрыс емес.'); }
  if (kind !== 'submit' && kind !== 'progress') { throw new HttpError(400, 'bad_kind', 'Сұраныс түрі дұрыс емес.'); }
  if (!KEY_RE.test(idemKey)) { throw new HttpError(400, 'bad_key', 'Жіберу кілті дұрыс емес.'); }
  let clientTs = Number(req.body.clientTs);
  if (!Number.isFinite(clientTs) || clientTs < 0 || clientTs > 4e12) { clientTs = Date.now(); }
  clientTs = Math.floor(clientTs);

  let answerJson = null; let correct = null; let total = 0;
  if (kind === 'submit') {
    const v = cfg.validate(taskId, req.body.answer);
    if (!v.ok) { throw new HttpError(422, 'invalid', v.errors[0] || 'Жауап толық емес.', { errors: v.errors }); }
    answerJson = JSON.stringify(v.answer);
    correct = v.score.correct; total = v.score.total;
  }

  const ctx = await auth.loadParticipantContext(req, code);
  await limit(req, 'submit', 40, 60, ctx.participant.id);
  if (ctx.session.state !== 'open') { throw new HttpError(409, 'closed', 'Сессия аяқталды. Жауап қабылданбады.'); }

  const rows = await db.query(
    'with op as (' +
    '  insert into idempotency_keys (participant_id, key) values ($1::uuid, $2::text) on conflict do nothing returning 1' +
    '), bump as (' +
    "  update sessions set rev = rev + 1 where id = $3::uuid and state = 'open' and exists (select 1 from op) returning rev" +
    ') ' +
    'insert into submissions (session_id, participant_id, task_id, status, answer, correct, total, client_ts, rev, submitted_at, updated_at) ' +
    "select $3::uuid, $1::uuid, $4::smallint, $5::text, $6::jsonb, $7::smallint, $8::smallint, $9::bigint, bump.rev, " +
    "  case when $5::text = 'submitted' then now() else null end, now() from bump " +
    'on conflict (participant_id, task_id) do update set ' +
    '  status = excluded.status, answer = excluded.answer, correct = excluded.correct, total = excluded.total, ' +
    '  client_ts = excluded.client_ts, rev = excluded.rev, submitted_at = now(), updated_at = now() ' +
    "  where excluded.status = 'submitted' and submissions.client_ts <= excluded.client_ts " +
    'returning task_id, status, rev',
    [ctx.participant.id, idemKey, ctx.session.id, taskId, kind === 'submit' ? 'submitted' : 'in_progress',
      answerJson, correct, total, clientTs]
  );
  // rows.length === 0: сұраныс бұрын өңделген (қайталану), немесе одан жаңа жауап бар — қате емес.
  return { applied: rows.length > 0, taskId, status: rows.length ? rows[0].status : null };
});

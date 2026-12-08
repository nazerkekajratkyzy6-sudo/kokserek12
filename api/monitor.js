'use strict';
const db = require('../lib/db');
const { HttpError, handler } = require('../lib/http');
const auth = require('../lib/auth');
const { limit } = require('../lib/rate');

const SNAPSHOT_SQL =
  'select s.rev, s.state, ' +
  "coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name, 'joinedAt', p.joined_at, 'rev', p.rev) order by p.rev) " +
  "  from participants p where p.session_id = s.id and p.rev > $2::bigint), '[]'::json) as participants, " +
  "coalesce((select json_agg(json_build_object('id', x.id, 'participantId', x.participant_id, 'taskId', x.task_id, 'status', x.status, " +
  "  'answer', x.answer, 'correct', x.correct, 'total', x.total, 'updatedAt', x.updated_at, 'rev', x.rev) order by x.rev) " +
  "  from submissions x where x.session_id = s.id and x.rev > $2::bigint), '[]'::json) as submissions, " +
  "coalesce((select json_agg(json_build_object('id', f.id, 'rating', f.rating, 'text', f.body, 'hidden', f.hidden, 'updatedAt', f.updated_at, 'rev', f.rev) order by f.rev) " +
  "  from feedback f where f.session_id = s.id and f.rev > $2::bigint), '[]'::json) as feedback " +
  'from sessions s where s.id = $1::uuid';

// GET  /api/monitor?code=XXXXXX&since=REV — мұғалімнің жалғыз жиынтық сұранысы.
//   since=0 немесе сервердегі revision-нан үлкен болса — толық снимок (full:true), әйтпесе тек өзгерген жолдар.
//   Өзгерген жазбалар (жасырылған пікір, жаңартылған жауап) да revision арқылы келеді.
// POST /api/monitor {code, action:'hide_feedback', id, hidden:boolean} — пікірді көрсету/жасыру.
module.exports = handler(['GET', 'POST'], async (req) => {
  if (req.method === 'GET') {
    const code = auth.normCode(req.query && req.query.code);
    const s = await auth.loadSession(code);
    auth.requireTeacher(req, s);
    await limit(req, 'monitor', 90, 60, s.id);
    let since = parseInt(req.query.since, 10);
    if (!Number.isFinite(since) || since < 0) { since = 0; }
    const first = await db.query(SNAPSHOT_SQL, [s.id, since]);
    if (!first.length) { throw new HttpError(404, 'not_found', 'Сессия табылмады.'); }
    let r = first[0];
    let full = since === 0;
    if (since > Number(r.rev)) {  // клиент серверден "алға" кетсе — компактты толық снимок
      r = (await db.query(SNAPSHOT_SQL, [s.id, 0]))[0];
      full = true;
    }
    return {
      rev: Number(r.rev), state: r.state, full, serverTime: Date.now(),
      participants: r.participants, submissions: r.submissions, feedback: r.feedback
    };
  }

  const code = auth.normCode(req.body.code);
  const s = await auth.loadSession(code);
  auth.requireTeacher(req, s);
  await limit(req, 'monitor_w', 90, 60, s.id);
  if (req.body.action !== 'hide_feedback') { throw new HttpError(400, 'bad_action', 'Белгісіз әрекет.'); }
  if (!auth.UUID_RE.test(String(req.body.id || '')) || typeof req.body.hidden !== 'boolean') {
    throw new HttpError(400, 'bad_params', 'Параметрлер дұрыс емес.');
  }
  const rows = await db.query(
    'with bump as (update sessions set rev = rev + 1 where id = $1::uuid returning rev) ' +
    'update feedback f set hidden = $3::boolean, rev = bump.rev, updated_at = now() from bump ' +
    'where f.id = $2::uuid and f.session_id = $1::uuid returning f.id, f.hidden',
    [s.id, req.body.id, req.body.hidden]
  );
  if (!rows.length) { throw new HttpError(404, 'not_found', 'Пікір табылмады.'); }
  return { id: rows[0].id, hidden: rows[0].hidden };
});

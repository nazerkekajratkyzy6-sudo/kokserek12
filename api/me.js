'use strict';
const db = require('../lib/db');
const { handler } = require('../lib/http');
const auth = require('../lib/auth');
const { limit } = require('../lib/rate');
const cfg = require('../lib/config');

// GET /api/me?code=XXXXXX — қатысушының ӨЗ жауаптары мен нәтижелері. Тек cookie/токен арқылы анықталады.
module.exports = handler(['GET'], async (req) => {
  await limit(req, 'me', 240, 60);
  const code = auth.normCode(req.query && req.query.code);
  const ctx = await auth.loadParticipantContext(req, code);
  const pid = ctx.participant.id;
  const [subs, fb] = await Promise.all([
    db.query('select task_id, status, answer, correct, total, updated_at from submissions where participant_id = $1::uuid order by task_id', [pid]),
    db.query('select rating, body, updated_at from feedback where participant_id = $1::uuid', [pid])
  ]);
  return {
    state: ctx.session.state,
    participant: ctx.participant,
    compositionKeyConfirmed: cfg.COMPOSITION_KEY_CONFIRMED,
    submissions: subs.map((r) => ({
      taskId: Number(r.task_id), status: r.status, answer: r.answer,
      correct: r.correct === null ? null : Number(r.correct), total: r.total === null ? 0 : Number(r.total), updatedAt: r.updated_at
    })),
    feedback: fb.length ? { rating: Number(fb[0].rating), text: fb[0].body, updatedAt: fb[0].updated_at } : null
  };
});

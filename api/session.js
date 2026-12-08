'use strict';
const db = require('../lib/db');
const { HttpError, handler, setCookie } = require('../lib/http');
const auth = require('../lib/auth');
const { limit } = require('../lib/rate');

// GET  /api/session?code=XXXXXX     — көпшілікке ашық мәлімет: бар-жоғы, күйі, сұраушы мұғалім бе
// POST /api/session {}              — жаңа сессия (мұғалім құпиясы HttpOnly cookie-де)
// POST /api/session {action:'close'|'delete', code, confirm:true} — тек мұғалімге
module.exports = handler(['GET', 'POST'], async (req, res) => {
  if (req.method === 'GET') {
    await limit(req, 'sinfo', 240, 60);
    const code = auth.normCode(req.query && req.query.code);
    const s = await auth.loadSession(code);
    return { code: s.code, state: s.state, teacher: auth.isTeacher(req, s) };
  }

  const action = req.body.action || 'create';

  if (action === 'create') {
    await limit(req, 'create', 15, 60);
    const secret = auth.randomToken(32);
    const hash = auth.sha256(secret);
    for (let i = 0; i < 8; i++) {
      const code = auth.newCode();
      try {
        await db.query('insert into sessions (code, teacher_secret_hash) values ($1, $2)', [code, hash]);
        setCookie(req, res, auth.teacherCookieName(code), secret, auth.COOKIE_MAX_AGE);
        return { code, state: 'open', teacher: true };
      } catch (e) {
        if (e && e.code === '23505') { continue; }  // код қайталанды — жаңасын жасаймыз
        throw e;
      }
    }
    throw new HttpError(503, 'code_exhausted', 'Сессия кодын жасау мүмкін болмады. Қайталап көріңіз.');
  }

  if (action === 'close' || action === 'delete') {
    await limit(req, 'sadm', 60, 60);
    const code = auth.normCode(req.body.code);
    const s = await auth.loadSession(code);
    auth.requireTeacher(req, s);
    if (action === 'close') {
      await db.query(
        "update sessions set state = 'closed', closed_at = now(), rev = rev + 1 where id = $1::uuid and state = 'open'",
        [s.id]
      );
      return { code, state: 'closed' };
    }
    if (req.body.confirm !== true) { throw new HttpError(400, 'confirm_required', 'Жою үшін растау қажет.'); }
    await db.query('delete from sessions where id = $1::uuid', [s.id]);  // қатысушылар, жауаптар, пікірлер — каскадпен
    setCookie(req, res, auth.teacherCookieName(code), '', 0);
    return { code, deleted: true };
  }

  throw new HttpError(400, 'bad_action', 'Белгісіз әрекет.');
});

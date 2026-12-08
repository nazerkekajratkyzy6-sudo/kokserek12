'use strict';
const crypto = require('crypto');
const db = require('./db');
const { HttpError, parseCookies } = require('./http');

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 таңба, ұқсас таңбасыз
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COOKIE_MAX_AGE = 7 * 24 * 3600;

function randomToken(bytes) { return crypto.randomBytes(bytes || 32).toString('base64url'); }
function sha256(s) { return crypto.createHash('sha256').update(String(s)).digest('hex'); }
function safeEqual(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function newCode() {
  let c = '';
  for (let i = 0; i < 6; i++) { c += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]; }
  return c;
}
function normCode(v) {
  const c = String(v || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(c)) { throw new HttpError(400, 'bad_code', 'Сессия коды дұрыс емес.'); }
  return c;
}

function teacherCookieName(code) { return 'kok_t_' + code; }
function participantCookieName(code) { return 'kok_p_' + code; }

// Сессияны (және қажет болса қатысушыны) бір сұраныспен жүктейді.
async function loadSession(code, participantId) {
  const pid = participantId && UUID_RE.test(participantId) ? participantId : null;
  const rows = await db.query(
    'select s.id, s.code, s.state, s.rev, s.teacher_secret_hash, p.id as pid, p.name as pname, p.secret_hash as psecret ' +
    'from sessions s left join participants p on p.id = $2::uuid and p.session_id = s.id ' +
    'where s.code = $1',
    [code, pid]
  );
  if (!rows.length) { throw new HttpError(404, 'not_found', 'Сессия табылмады. Кодты тексеріңіз.'); }
  const r = rows[0];
  return { id: r.id, code: r.code, state: r.state, rev: Number(r.rev), teacherHash: r.teacher_secret_hash, pid: r.pid, pname: r.pname, psecret: r.psecret };
}

function isTeacher(req, session) {
  const tok = parseCookies(req)[teacherCookieName(session.code)];
  return !!tok && safeEqual(sha256(tok), session.teacherHash);
}
function requireTeacher(req, session) {
  if (!isTeacher(req, session)) { throw new HttpError(403, 'forbidden', 'Бұл әрекет тек сессияны ашқан мұғалімге қолжетімді.'); }
}

// Қатысушы токені: HttpOnly cookie, не құрылғыда сақталған токен (X-Kok-Token) — "<uuid>.<құпия>".
function participantToken(req, code) {
  const c = parseCookies(req)[participantCookieName(code)];
  const h = req.headers && req.headers['x-kok-token'];
  return String(c || h || '');
}
function splitToken(tok) {
  const i = tok.indexOf('.');
  if (i < 0) { return null; }
  const id = tok.slice(0, i);
  if (!UUID_RE.test(id)) { return null; }
  return { id: id.toLowerCase(), secret: tok.slice(i + 1) };
}

// Қатысушыны тексеретін сессия жүктеуі: {session, participant}
async function loadParticipantContext(req, code) {
  const parts = splitToken(participantToken(req, code));
  const s = await loadSession(code, parts && parts.id);
  if (!parts || !s.pid || !s.psecret || !safeEqual(sha256(parts.secret), s.psecret)) {
    throw new HttpError(401, 'no_participant', 'Бұл құрылғы танылмады. Қосылған құрылғыда ашыңыз немесе қайта қосылыңыз.');
  }
  return { session: s, participant: { id: s.pid, name: s.pname } };
}

module.exports = {
  randomToken, sha256, safeEqual, newCode, normCode, UUID_RE, COOKIE_MAX_AGE,
  teacherCookieName, participantCookieName, loadSession, isTeacher, requireTeacher, loadParticipantContext
};

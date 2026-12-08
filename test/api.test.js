'use strict';
const assert = require('assert');
const { start } = require('../scripts/dev-server');
const { Jar, rid } = require('./helpers');
const cfg = require('../lib/config');

let passed = 0;
async function t(name, fn) {
  try { await fn(); passed++; console.log('  ✓', name); }
  catch (e) { console.error('  ✗', name, '\n   ', e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n    ') : e); process.exitCode = 1; }
}

const W = cfg.TASKS[0].words;
const ans1 = { words: W.slice(0, 5), guess: 'Менің болжамым' };
const ans2 = { cats: ['Тақырып', 'Идея', 'Мәселе'], idea: 'Негізгі идея' };
const ans2bad = { cats: ['Идея', 'Идея', 'Мәселе'], idea: 'Негізгі идея' };
const ans3 = { parts: ['Басталуы', 'Дамуы', 'Дамуы', 'Шешімі'], explain: 'Композиция идеяны ашады' };
const ans4 = { text: 'Мен — Көксерекпін. Бүгін түнде жел соғып тұр.', checks: [true, false, true, false, true] };

(async () => {
  const srv = await start(0);
  const base = 'http://localhost:' + srv.port;
  const mk = () => new Jar(base);
  const T = {}; // мұғалім A
  const TB = {}; // мұғалім B

  async function newSession(jar) { const r = await jar.post('/api/session', {}); assert.strictEqual(r.status, 200); return r.json.code; }
  async function join(jar, code, name, key) {
    return jar.post('/api/join', { code, name, joinKey: key || rid() });
  }
  async function submit(jar, code, taskId, answer, extra) {
    return jar.post('/api/submit', Object.assign({ code, taskId, kind: 'submit', answer, idemKey: rid(), clientTs: Date.now() }, extra || {}));
  }

  const tA = mk(); const tB = mk();
  const codeA = await newSession(tA); const codeB = await newSession(tB);

  await t('сессия коды: 6 таңба, екі сессия әртүрлі', () => { assert.ok(/^[A-Z0-9]{6}$/.test(codeA)); assert.notStrictEqual(codeA, codeB); });

  await t('мұғалім cookie: HttpOnly, SameSite, Path=/api; QR-ға түсетін код құпияны қамтымайды', async () => {
    const r = await mk().post('/api/session', {});
    const c = r.setCookie[0];
    assert.ok(/HttpOnly/i.test(c) && /SameSite=Lax/i.test(c) && /Path=\/api/i.test(c));
    assert.ok(!JSON.stringify(r.json).includes(c.split('=')[1].split(';')[0]));
  });

  await t('GET /api/session: ашық ақпарат; teacher=true тек иесіне', async () => {
    const pub = await mk().get('/api/session?code=' + codeA);
    assert.strictEqual(pub.json.state, 'open'); assert.strictEqual(pub.json.teacher, false);
    assert.strictEqual((await tA.get('/api/session?code=' + codeA)).json.teacher, true);
    assert.strictEqual((await tB.get('/api/session?code=' + codeA)).json.teacher, false);
    assert.strictEqual((await mk().get('/api/session?code=ZZZZZZ')).status, 404);
    assert.strictEqual((await mk().get('/api/session?code=abc')).status, 400);
  });

  // ---- қосылу
  const p1 = mk(); const p2 = mk(); const p3 = mk();
  let id1, id2; const key1 = rid();
  await t('қосылу: тек аты; cookie беріледі; бірдей аттар біріктірілмейді', async () => {
    const a = await join(p1, codeA, '  Айгерім   Н.  ', key1);
    const b = await join(p2, codeA, 'Айгерім Н.');
    assert.strictEqual(a.status, 200); assert.strictEqual(b.status, 200);
    assert.strictEqual(a.json.participant.name, 'Айгерім Н.');
    assert.notStrictEqual(a.json.participant.id, b.json.participant.id);
    id1 = a.json.participant.id; id2 = b.json.participant.id;
    assert.ok(/HttpOnly/i.test(a.setCookie[0]));
  });
  await t('қосылу сұранысы қайталанса (жауап жоғалса) қосарланған қатысушы жасалмайды', async () => {
    const again = mk();
    const r = await again.post('/api/join', { code: codeA, name: 'Айгерім Н.', joinKey: key1 });
    assert.strictEqual(r.json.participant.id, id1);
    const mon = await tA.get('/api/monitor?code=' + codeA + '&since=0');
    assert.strictEqual(mon.json.participants.length, 2);
    // ескі токен енді жарамсыз (айналдырылды), жаңасы жарайды
    assert.strictEqual((await again.get('/api/me?code=' + codeA)).status, 200);
    assert.strictEqual((await p1.get('/api/me?code=' + codeA)).status, 401);
    // p1 құрылғысына тағы бір кіру арқылы қайта тіркелеміз
    p1.cookies = Object.assign({}, again.cookies);
    assert.strictEqual((await p1.get('/api/me?code=' + codeA)).status, 200);
  });
  await t('қосылу валидациясы: бос ат, ұзын ат, жарамсыз код, жабық емес сессияға ғана', async () => {
    assert.strictEqual((await join(mk(), codeA, '   ')).status, 400);
    assert.strictEqual((await join(mk(), codeA, 'а'.repeat(61))).status, 400);
    assert.strictEqual((await join(mk(), 'QQQQQQ', 'Аян')).status, 404);
    assert.strictEqual((await mk().post('/api/join', { code: codeA, name: 'Аян', joinKey: 'short' })).status, 400);
  });
  await t('қайта кіру: токен cookie жоғалса да X-Kok-Token арқылы (құрылғыда сақталған) жұмыс істейді', async () => {
    const j = mk(); const r = await join(j, codeA, 'Токен Тест');
    const token = r.json.token;
    const other = mk();
    assert.strictEqual((await other.get('/api/me?code=' + codeA)).status, 401);
    const viaHeader = await other.req('GET', '/api/me?code=' + codeA, undefined, { 'x-kok-token': token });
    assert.strictEqual(viaHeader.status, 200);
    assert.strictEqual(viaHeader.json.participant.name, 'Токен Тест');
  });

  // ---- жіберу
  await t('жіберу: валидация 422; жарамды жауап қабылданады; нәтиже серверде есептеледі', async () => {
    assert.strictEqual((await submit(p1, codeA, 1, { words: W.slice(0, 4), guess: 'x' })).status, 422);
    assert.strictEqual((await submit(p1, codeA, 2, { cats: ['Идея', '', ''], idea: 'x' })).status, 422);
    assert.strictEqual((await submit(p1, codeA, 5, ans1)).status, 400);
    assert.strictEqual((await submit(p1, codeA, 1, ans1)).status, 200);
    // клиент өзі "correct" жібергенімен серверде қайта есептеледі
    assert.strictEqual((await submit(p1, codeA, 2, ans2bad, { correct: 3 })).status, 200);
    const me = await p1.get('/api/me?code=' + codeA);
    const s2 = me.json.submissions.find((s) => s.taskId === 2);
    assert.deepStrictEqual([s2.correct, s2.total], [2, 3]);
  });
  await t('идемпотенттілік: бірдей idemKey екі рет — қосарланбайды, қате жоқ', async () => {
    const key = rid(); const ts = Date.now();
    const a = await p1.post('/api/submit', { code: codeA, taskId: 3, kind: 'submit', answer: ans3, idemKey: key, clientTs: ts });
    const b = await p1.post('/api/submit', { code: codeA, taskId: 3, kind: 'submit', answer: ans3, idemKey: key, clientTs: ts });
    assert.strictEqual(a.json.applied, true); assert.strictEqual(b.status, 200); assert.strictEqual(b.json.applied, false);
    const rows = await srv.local.pg.query("select count(*)::int as n from submissions where participant_id = $1 and task_id = 3", [id1]);
    assert.strictEqual(rows.rows[0].n, 1);
  });
  await t('ескі (кешіккен) жіберу жаңа жауапты қайта жазбайды', async () => {
    const t1 = Date.now() + 1000;
    await p1.post('/api/submit', { code: codeA, taskId: 4, kind: 'submit', answer: ans4, idemKey: rid(), clientTs: t1 });
    const older = Object.assign({}, ans4, { text: 'ескі нұсқа' });
    const r = await p1.post('/api/submit', { code: codeA, taskId: 4, kind: 'submit', answer: older, idemKey: rid(), clientTs: t1 - 500 });
    assert.strictEqual(r.json.applied, false);
    const me = await p1.get('/api/me?code=' + codeA);
    assert.strictEqual(me.json.submissions.find((s) => s.taskId === 4).answer.text, ans4.text);
  });
  await t('«Орындалуда» белгісі: progress жіберілген жауапты төмендетпейді; жаңа жолды in_progress жасайды', async () => {
    const r1 = await p2.post('/api/submit', { code: codeA, taskId: 1, kind: 'progress', idemKey: rid(), clientTs: Date.now() });
    assert.strictEqual(r1.json.status, 'in_progress');
    await p2.post('/api/submit', { code: codeA, taskId: 1, kind: 'submit', answer: ans1, idemKey: rid(), clientTs: Date.now() });
    const r2 = await p2.post('/api/submit', { code: codeA, taskId: 1, kind: 'progress', idemKey: rid(), clientTs: Date.now() });
    assert.strictEqual(r2.json.applied, false);
    const me = await p2.get('/api/me?code=' + codeA);
    assert.strictEqual(me.json.submissions.find((s) => s.taskId === 1).status, 'submitted');
  });
  await t('жаңарту: қайта жіберу сол жолды жаңартады (қосарланбайды)', async () => {
    await submit(p2, codeA, 1, Object.assign({}, ans1, { guess: 'Жаңартылған болжам' }), { clientTs: Date.now() + 5 });
    const me = await p2.get('/api/me?code=' + codeA);
    assert.strictEqual(me.json.submissions.filter((s) => s.taskId === 1).length, 1);
    assert.strictEqual(me.json.submissions[0].answer.guess, 'Жаңартылған болжам');
  });

  // ---- қорғау
  await t('басқа қатысушының нәтижесін көру мүмкін емес; cookie-сіз — 401', async () => {
    const me2 = await p2.get('/api/me?code=' + codeA);
    assert.strictEqual(me2.json.participant.id, id2);
    assert.ok(!JSON.stringify(me2.json).includes(id1));
    assert.ok(!JSON.stringify(me2.json).includes('Менің болжамым'));
    assert.strictEqual((await mk().get('/api/me?code=' + codeA)).status, 401);
    assert.strictEqual((await mk().post('/api/submit', { code: codeA, taskId: 1, kind: 'submit', answer: ans1, idemKey: rid() })).status, 401);
  });
  await t('сессиялар оқшауланған: A-ның токені B-де жарамсыз; B-ның мұғалімі A-ны көре алмайды', async () => {
    const tok = [...Object.values(p1.cookies)][0];
    const cross = mk(); cross.cookies['kok_p_' + codeB] = tok;
    assert.strictEqual((await cross.get('/api/me?code=' + codeB)).status, 401);
    assert.strictEqual((await tB.get('/api/monitor?code=' + codeA + '&since=0')).status, 403);
    assert.strictEqual((await p1.get('/api/monitor?code=' + codeA + '&since=0')).status, 403);
    assert.strictEqual((await mk().get('/api/monitor?code=' + codeA + '&since=0')).status, 403);
    const monB = await tB.get('/api/monitor?code=' + codeB + '&since=0');
    assert.strictEqual(monB.json.participants.length, 0); assert.strictEqual(monB.json.submissions.length, 0);
    // мұғалім cookie-сін қатысушы ретінде қолдану
    assert.strictEqual((await tA.get('/api/me?code=' + codeA)).status, 401);
  });
  await t('мұғалім әрекеттері: жабу/жою/пікірді жасыру тек иесіне', async () => {
    assert.strictEqual((await tB.post('/api/session', { action: 'close', code: codeA })).status, 403);
    assert.strictEqual((await p1.post('/api/session', { action: 'delete', code: codeA, confirm: true })).status, 403);
    assert.strictEqual((await p1.post('/api/monitor', { code: codeA, action: 'hide_feedback', id: id1, hidden: true })).status, 403);
  });
  await t('CSRF/формат: бөтен Origin — 403, JSON емес — 415, қате JSON — 400', async () => {
    assert.strictEqual((await mk().req('POST', '/api/session', {}, { origin: 'https://evil.example' })).status, 403);
    assert.strictEqual((await mk().req('POST', '/api/session', '{}', { 'content-type': 'text/plain' })).status, 415);
    const j = mk(); j.headers = {};
    const r = await fetch(base + '/api/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' });
    assert.strictEqual(r.status, 400);
    assert.strictEqual((await mk().req('POST', '/api/session', {}, { origin: base })).status, 200);
  });
  await t('API жауаптары кэштелмейді (no-store)', async () => {
    const r = await p1.get('/api/me?code=' + codeA);
    assert.strictEqual(r.headers.get('cache-control'), 'no-store');
  });
  await t('қатысушы аты/пікір мәтіні қайтарылғанда JSON ретінде сақталады (экрандау клиентте textContent)', async () => {
    const j = mk(); const r = await join(j, codeA, '<img src=x onerror=alert(1)>');
    assert.strictEqual(r.json.participant.name, '<img src=x onerror=alert(1)>');
  });

  // ---- мониторинг және revision
  let rev0;
  await t('мониторинг: толық снимок, содан кейін тек өзгерген жолдар (revision)', async () => {
    const full = await tA.get('/api/monitor?code=' + codeA + '&since=0');
    assert.strictEqual(full.json.full, true);
    assert.ok(full.json.participants.length === 4 && full.json.submissions.length === 5);
    rev0 = full.json.rev;
    const none = await tA.get('/api/monitor?code=' + codeA + '&since=' + rev0);
    assert.strictEqual(none.json.full, false);
    assert.strictEqual(none.json.participants.length + none.json.submissions.length + none.json.feedback.length, 0);
    await submit(p1, codeA, 1, Object.assign({}, ans1, { guess: 'жаңа' }), { clientTs: Date.now() + 100 });
    const d = await tA.get('/api/monitor?code=' + codeA + '&since=' + rev0);
    assert.strictEqual(d.json.submissions.length, 1); assert.strictEqual(d.json.submissions[0].answer.guess, 'жаңа');
    assert.ok(d.json.rev > rev0);
    // сервер revision-ынан үлкен since — компактты толық снимок
    const resync = await tA.get('/api/monitor?code=' + codeA + '&since=' + (d.json.rev + 1000));
    assert.strictEqual(resync.json.full, true); assert.strictEqual(resync.json.submissions.length, 5);
  });
  await t('мониторинг жауабында жабық бөлік нәтижесі бар (2: x/3), 7 сәйкестендіру құрылымы', async () => {
    const full = await tA.get('/api/monitor?code=' + codeA + '&since=0');
    const sub2 = full.json.submissions.find((s) => s.participantId === id1 && s.taskId === 2);
    assert.deepStrictEqual([sub2.correct, sub2.total], [2, 3]);
    const sub3 = full.json.submissions.find((s) => s.participantId === id1 && s.taskId === 3);
    assert.strictEqual(sub3.total, 4);
  });

  // ---- пікір
  let fbId;
  await t('пікір: бір қатысушыға бір жазба, жаңартылады; 500 таңбадан артық қабылданбайды; аты жоқ', async () => {
    assert.strictEqual((await p1.post('/api/feedback', { code: codeA, rating: 6, text: '', idemKey: rid() })).status, 422);
    assert.strictEqual((await p1.post('/api/feedback', { code: codeA, rating: 4, text: 'я'.repeat(501), idemKey: rid() })).status, 422);
    const long = 'Өте ұзақ ' + 'сөйлем '.repeat(50);
    assert.strictEqual((await p1.post('/api/feedback', { code: codeA, rating: 5, text: long, idemKey: rid() })).status, 200);
    assert.strictEqual((await p1.post('/api/feedback', { code: codeA, rating: 4, text: 'Бүгін ұнады, бірақ қиын болды.', idemKey: rid() })).status, 200);
    assert.strictEqual((await p2.post('/api/feedback', { code: codeA, rating: 2, text: '', idemKey: rid() })).status, 200);
    const me = await p1.get('/api/me?code=' + codeA);
    assert.strictEqual(me.json.feedback.rating, 4);
    const mon = await tA.get('/api/monitor?code=' + codeA + '&since=0');
    assert.strictEqual(mon.json.feedback.length, 2);
    const f = mon.json.feedback.find((x) => x.rating === 4); fbId = f.id;
    assert.ok(!('participantId' in f) && !('name' in f));
  });
  await t('пікірді жасыру/көрсету; мәтін өзгерсе қайта көрінеді', async () => {
    const h = await tA.post('/api/monitor', { code: codeA, action: 'hide_feedback', id: fbId, hidden: true });
    assert.strictEqual(h.json.hidden, true);
    let mon = await tA.get('/api/monitor?code=' + codeA + '&since=0');
    assert.strictEqual(mon.json.feedback.find((x) => x.id === fbId).hidden, true);
    // сол мәтінмен қайта жіберу жасырынды сақтайды
    await p1.post('/api/feedback', { code: codeA, rating: 4, text: 'Бүгін ұнады, бірақ қиын болды.', idemKey: rid() });
    mon = await tA.get('/api/monitor?code=' + codeA + '&since=0');
    assert.strictEqual(mon.json.feedback.find((x) => x.id === fbId).hidden, true);
    await p1.post('/api/feedback', { code: codeA, rating: 4, text: 'Өзгертілген пікір', idemKey: rid() });
    mon = await tA.get('/api/monitor?code=' + codeA + '&since=0');
    assert.strictEqual(mon.json.feedback.find((x) => x.id === fbId).hidden, false);
    assert.strictEqual((await tA.post('/api/monitor', { code: codeA, action: 'hide_feedback', id: '00000000-0000-4000-8000-000000000000', hidden: true })).status, 404);
  });

  // ---- жиілік шектеуі
  await t('жиілікті шектеу: қатысушыға жіберу 40/мин; артылса 429 + Retry-After', async () => {
    const j = mk(); await join(j, codeA, 'Тест жиілік');
    let limited = null;
    for (let i = 0; i < 50 && !limited; i++) {
      const r = await j.post('/api/submit', { code: codeA, taskId: 1, kind: 'progress', idemKey: rid(), clientTs: Date.now() });
      if (r.status === 429) { limited = r; }
    }
    assert.ok(limited, '429 алынбады'); assert.ok(limited.headers.get('retry-after'));
  });

  // ---- жабу және жою
  await t('сессияны аяқтау: жіберу/қосылу/пікір 409, ал өз нәтижелерін көру жалғасады', async () => {
    const c = await tA.post('/api/session', { action: 'close', code: codeA });
    assert.strictEqual(c.json.state, 'closed');
    assert.strictEqual((await submit(p1, codeA, 1, ans1)).status, 409);
    assert.strictEqual((await p1.post('/api/feedback', { code: codeA, rating: 3, text: '', idemKey: rid() })).status, 409);
    assert.strictEqual((await join(mk(), codeA, 'Кеш келген')).status, 409);
    const me = await p1.get('/api/me?code=' + codeA);
    assert.strictEqual(me.status, 200); assert.strictEqual(me.json.state, 'closed');
    assert.strictEqual((await tA.get('/api/monitor?code=' + codeA + '&since=0')).status, 200);
  });
  await t('деректерді жою: растау міндетті; барлық деректер каскадпен жойылады; B-ға әсер етпейді', async () => {
    await join(mk(), codeB, 'Б сессиясы');
    assert.strictEqual((await tA.post('/api/session', { action: 'delete', code: codeA })).status, 400);
    const d = await tA.post('/api/session', { action: 'delete', code: codeA, confirm: true });
    assert.strictEqual(d.json.deleted, true);
    assert.strictEqual((await tA.get('/api/monitor?code=' + codeA + '&since=0')).status, 404);
    assert.strictEqual((await p1.get('/api/me?code=' + codeA)).status, 404);
    for (const tbl of ['participants', 'submissions', 'feedback']) {
      const n = await srv.local.pg.query('select count(*)::int as n from ' + tbl + ' where session_id = (select id from sessions where code = $1)', [codeA]);
      assert.strictEqual(n.rows[0].n, 0);
    }
    const left = await srv.local.pg.query("select count(*)::int as n from submissions s join participants p on p.id = s.participant_id where p.name = 'Айгерім Н.'", []);
    assert.strictEqual(left.rows[0].n, 0);
    const monB = await tB.get('/api/monitor?code=' + codeB + '&since=0');
    assert.strictEqual(monB.json.participants.length, 1);
  });
  await t('деректер қорының шектеулері: бір қатысушы+тапсырма бойынша бір ғана жол (unique)', async () => {
    let failed = false;
    const sid = await srv.local.pg.query('select id from sessions where code = $1', [codeB]);
    const pid = await srv.local.pg.query('select id from participants where session_id = $1 limit 1', [sid.rows[0].id]);
    const ins = () => srv.local.pg.query("insert into submissions (session_id, participant_id, task_id, status, rev) values ($1,$2,1,'in_progress',1)", [sid.rows[0].id, pid.rows[0].id]);
    await ins();
    try { await ins(); } catch (e) { failed = /duplicate|unique/i.test(e.message); }
    assert.ok(failed);
  });

  console.log('api: ' + passed + ' тест өтті' + (process.exitCode ? ' (бар сәтсіздері)' : ''));
  srv.server.close(); process.exit(process.exitCode || 0);
})().catch((e) => { console.error(e); process.exit(1); });

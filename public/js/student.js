/* Оқушы беті (/tasks): төрт тапсырма бір рет жүктеледі, ауысу бет жаңартылмай жүреді.
 * Оқушы тұрақты сұраныс (polling) жасамайды: деректер кіргенде, жібергенде және нәтижені ашқанда ғана алынады. */
(function () {
  'use strict';
  var C = window.KokConfig, U = window.KokUtil, api = window.KokApi, h = U.h;
  var app = document.getElementById('app');
  var code = (U.qs('session') || '').toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) { code = U.store.get('kok:last', ''); }

  function message(title, text, actions) {
    U.clear(app);
    app.appendChild(h('div', { class: 'wrap' }, h('div', { class: 'card center-card' }, [
      h('h1', { text: title }), h('p', { class: 'lead', text: text }), h('div', null, actions || [])
    ])));
  }
  function joinLink() { return h('a', { class: 'btn btn-primary', href: '/join?session=' + encodeURIComponent(code), text: 'Қосылу' }); }

  function boot() {
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      message('Қосылу қажет', 'Мұғалімнің тақтадағы QR кодын сканерлеңіз.', []); return;
    }
    U.store.set('kok:last', code);
    api.get('/api/me?code=' + code, { token: U.store.get(api.tokenKey(code), '') }).then(function (me) {
      U.store.set('kok:me:' + code, me.participant);
      init(me);
    }, function (err) {
      if (err.status === 401) { location.replace('/join?session=' + encodeURIComponent(code)); return; }
      if (err.status === 404) { message('Сессия табылмады', 'Кодты тексеріңіз немесе мұғалімнен жаңа QR сұраңыз.', []); return; }
      if (err.network) {
        var cached = U.store.get('kok:me:' + code, null);
        if (cached) { init({ participant: cached, submissions: [], state: 'open', offline: true }); return; }
        message('Байланыс жоқ', 'Алғаш қосылу үшін интернет қажет. Байланыс қалпына келгенде қайталаңыз.', [
          h('button', { type: 'button', class: 'btn btn-primary', text: 'Қайталау', onclick: function () { location.reload(); } })
        ]);
        return;
      }
      message('Қате', err.message, []);
    });
  }

  function init(me) {
    var pid = me.participant.id;
    var DK = 'kok:d:' + code + ':' + pid, SK = 'kok:s:' + code + ':' + pid, PK = 'kok:p:' + code + ':' + pid, CK = 'kok:c:' + code;
    var drafts = U.store.get(DK, {}), sentTs = U.store.get(SK, {}), pinged = U.store.get(PK, {});
    var closed = me.state === 'closed';
    var serverHas = {};   // сервердегі жіберілген жауаптар
    var resetNote = {}; var hintOpen = {};

    (me.submissions || []).forEach(function (s) {
      if (s.status === 'submitted') {
        serverHas[s.taskId] = true;
        if (!drafts[s.taskId]) {
          var ts = Date.parse(s.updatedAt) || Date.now();
          drafts[s.taskId] = { a: s.answer, ts: ts }; sentTs[s.taskId] = ts;
        } else if (!sentTs[s.taskId]) { sentTs[s.taskId] = 0; }
      } else if (s.status === 'in_progress') { pinged[s.taskId] = true; }
    });

    function isEmpty(id, a) {
      if (!a) { return true; }
      if (id === 1) { return !(a.words && a.words.length) && !String(a.guess || '').trim(); }
      if (id === 4) { return !String(a.text || '').trim() && !(a.checks || []).some(Boolean); }
      var c = a.cats || a.parts || [];
      return !c.some(Boolean) && !String(a.idea || a.explain || '').trim();
    }
    var saveAll = U.debounce(function () { U.store.set(DK, drafts); U.store.set(SK, sentTs); U.store.set(PK, pinged); }, 500);

    var ui = KokTasks.build({ onInput: onInput });
    var cur = Math.max(0, Math.min(3, parseInt(U.store.get(CK, 0), 10) || 0));
    var q = null;
    q = KokQueue.create(code, { onChange: function () { if (q) { renderStatus(); } }, onSent: onSent, onFailed: onFailed });

    // ---------- DOM ----------
    var banner = h('div', { class: 'net-banner', role: 'status', hidden: '' });
    var bannerText = h('span');
    var bannerBtn = h('button', { type: 'button', class: 'btn btn-sm', text: 'Қайта жіберу', onclick: function () { q.retry(); } });
    banner.appendChild(bannerText); banner.appendChild(document.createTextNode(' ')); banner.appendChild(bannerBtn);

    var steps = C.TASKS.map(function (t, i) {
      return h('button', { type: 'button', class: 'step', 'aria-label': 'Тапсырма ' + (i + 1), onclick: function () { go(i); } },
        [h('span', { class: 'bar' }), '0' + (i + 1)]);
    });
    var kicker = h('div', { class: 'kicker task-no' });
    var title = h('h2');
    var statusEl = h('span', { class: 'status' });
    var statusLine = h('div', { class: 'status-line', 'aria-live': 'polite' });
    var hintBox = h('div', { class: 'hint', role: 'note', hidden: '' });
    var noteEl = h('div', { class: 'note', hidden: '' });
    var panelsHost = h('div', null, ui.panels.map(function (p) { return p.wrap; }));

    var btnHint = h('button', { type: 'button', class: 'btn btn-sm', onclick: toggleHint }, [U.icon('bulb'), 'Көмек']);
    var btnCheck = h('button', { type: 'button', class: 'btn btn-primary', text: 'Тексеру', onclick: doCheck });
    var btnReset = h('button', { type: 'button', class: 'btn', text: 'Қайта орындау', onclick: doReset });
    var btnSend = h('button', { type: 'button', class: 'btn btn-green', text: 'Жауапты жіберу', onclick: doSubmit });
    var btnPrev = h('button', { type: 'button', class: 'btn', onclick: function () { go(cur - 1); } }, [U.icon('prev'), 'Алдыңғы тапсырма']);
    var btnNext = h('button', { type: 'button', class: 'btn btn-gold btn-right', onclick: function () { go(cur + 1); } }, ['Келесі тапсырма', U.icon('next')]);
    var btnRes = h('a', { class: 'btn btn-gold btn-right', href: '/results?session=' + encodeURIComponent(code) }, ['Менің жетістігім', U.icon('next')]);

    var card = h('div', { class: 'card' }, [
      h('div', { class: 'task-head' }, [kicker, title, statusEl]),
      statusLine, panelsHost, hintBox,
      h('div', { class: 'actions' }, [
        h('div', { class: 'row-btns' }, [btnHint]),
        h('div', { class: 'row-btns' }, [btnCheck, btnReset, btnSend]),
        noteEl
      ])
    ]);
    var foot = h('div', { class: 'foot-links' }, [
      h('a', { href: '/results?session=' + encodeURIComponent(code), text: 'Менің жетістігім' }),
      document.createTextNode('  ·  '),
      h('button', { type: 'button', class: 'linklike', text: 'Басқа қатысушы ретінде кіру', onclick: switchUser })
    ]);
    U.clear(app);
    app.appendChild(h('div', { class: 'wrap' }, [
      h('div', { class: 'topbar' }, [h('span', { class: 'brand', text: 'Көксерек' }), h('span', { class: 'spacer' }), h('span', { class: 'chip-user', text: me.participant.name })]),
      banner, h('div', { class: 'stepper' }, steps), card,
      h('div', { class: 'nav-row' }, [btnPrev, btnNext, btnRes]), foot
    ]));

    // ---------- күй ----------
    function statusOf(id) {
      var it = q.find('submit', id);
      if (it) {
        if (it.state === 'sending' || (it.state === 'queued' && !it.error)) { return { k: 'sending', t: 'Жіберілуде' }; }
        if (it.state === 'failed') { return { k: 'failed', t: it.error || 'Жіберу қатесі', retry: true }; }
        return { k: 'offline', t: 'Байланыс жоқ. Жауап құрылғыда сақталды', retry: true };
      }
      var d = drafts[id];
      if (d && sentTs[id] !== undefined && sentTs[id] !== null && d.ts <= sentTs[id]) { return { k: 'sent', t: 'Жіберілді' }; }
      if (d && !isEmpty(id, d.a)) { return { k: 'draft', t: 'Сақталды' }; }
      return { k: 'empty', t: 'Басталмаған' };
    }
    function renderStatus() {
      var id = cur + 1, st = statusOf(id);
      statusEl.className = 'status s-' + st.k; statusEl.textContent = st.t;
      U.clear(statusLine);
      if (st.retry) { statusLine.appendChild(h('button', { type: 'button', class: 'btn btn-sm', text: 'Қайта жіберу', onclick: function () { q.retry(); } })); }
      steps.forEach(function (b, i) {
        var s = statusOf(i + 1).k;
        b.className = 'step' + (s === 'sent' ? ' is-sent' : (s === 'draft' || s === 'sending' || s === 'offline' ? ' is-draft' : '')) + (i === cur ? ' is-active' : '');
        if (i === cur) { b.setAttribute('aria-current', 'step'); } else { b.removeAttribute('aria-current'); }
      });
      var pending = q.all().filter(function (x) { return x.state !== 'failed'; });
      var offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (closed) { bannerText.textContent = 'Сессия аяқталды. Жаңа жауап жіберу мүмкін емес.'; bannerBtn.setAttribute('hidden', ''); banner.removeAttribute('hidden'); }
      else if (offlineNow || pending.some(function (x) { return x.error === 'offline'; })) {
        bannerText.textContent = 'Байланыс жоқ. Жауап құрылғыда сақталды';
        if (pending.length) { bannerBtn.removeAttribute('hidden'); } else { bannerBtn.setAttribute('hidden', ''); }
        banner.removeAttribute('hidden');
      } else { banner.setAttribute('hidden', ''); }
    }

    function go(i) {
      if (i < 0 || i > 3) { return; }
      saveAll.flush();
      ui.panels[cur].wrap.className = 'panel';
      cur = i; U.store.set(CK, cur);
      ui.panels[cur].wrap.className = 'panel is-on';
      var t = C.TASKS[cur];
      kicker.textContent = (cur + 1 < 10 ? '0' : '') + (cur + 1) + ' / 04';
      title.textContent = t.title;
      document.title = t.title + ' — Көксерек';
      hintBox.setAttribute('hidden', ''); hintOpen[cur] = false;
      if (resetNote[cur + 1] && sentTs[cur + 1] !== undefined) { noteEl.textContent = 'Бұрын жіберілген жауап сақтаулы. Жаңасын жіберсеңіз, ол жаңартылады.'; noteEl.removeAttribute('hidden'); }
      else { noteEl.setAttribute('hidden', ''); }
      if (cur === 0) { btnPrev.setAttribute('hidden', ''); } else { btnPrev.removeAttribute('hidden'); }
      if (cur === 3) { btnNext.setAttribute('hidden', ''); btnRes.removeAttribute('hidden'); } else { btnNext.removeAttribute('hidden'); btnRes.setAttribute('hidden', ''); }
      renderStatus();
      try { window.scrollTo(0, 0); } catch (e) { /* ештеңе */ }
    }

    // ---------- әрекеттер ----------
    function onInput(taskId) {
      drafts[taskId] = { a: ui.p(taskId).get(), ts: Date.now() };
      resetNote[taskId] = false; noteEl.setAttribute('hidden', '');
      saveAll(); renderStatus();
    }
    function toggleHint() {
      var open = !hintOpen[cur]; hintOpen[cur] = open;
      U.clear(hintBox);
      hintBox.appendChild(h('b', { text: 'Көмек: ' })); hintBox.appendChild(document.createTextNode(C.TASKS[cur].hint));
      if (open) { hintBox.removeAttribute('hidden'); } else { hintBox.setAttribute('hidden', ''); }
    }
    function doCheck() {
      var id = cur + 1, p = ui.p(id), v = p.check();
      if (v.ok) {
        var st = statusOf(id).k;
        if (st !== 'sent' && st !== 'sending') {
          p.msg.el.appendChild(h('p', { class: 'note', text: 'Жауап әлі жіберілген жоқ. «Жауапты жіберу» түймесін басыңыз.' }));
        }
      }
      // «Орындалуда» белгісі: тек осы нақты әрекетте, бір рет, қате болса үнсіз өтеді
      if (!pinged[id] && !serverHas[id] && !closed) {
        pinged[id] = true; saveAll();
        api.post('/api/submit', { code: code, taskId: id, kind: 'progress', idemKey: U.rid(20), clientTs: Date.now() }, { token: U.store.get(api.tokenKey(code), '') })
          .then(null, function (e) { if (e.status !== 409) { pinged[id] = false; } });
      }
    }
    function doReset() {
      var id = cur + 1;
      U.confirmDialog({ title: 'Жауапты тазалау', text: 'Осы тапсырмадағы жазғандарыңыз бен таңдауларыңыз тазаланады. Жалғастырасыз ба?', ok: 'Иә, тазалау' }).then(function (yes) {
        if (!yes) { return; }
        ui.p(id).clear(); delete drafts[id]; saveAll.flush(); U.store.set(DK, drafts);
        resetNote[id] = true;
        if (sentTs[id] !== undefined) { noteEl.textContent = 'Бұрын жіберілген жауап сақтаулы. Жаңасын жіберсеңіз, ол жаңартылады.'; noteEl.removeAttribute('hidden'); }
        renderStatus();
      });
    }
    function doSubmit() {
      var id = cur + 1, p = ui.p(id), v = C.validate(id, p.get());
      if (!v.ok) { p.check(); return; }
      if (!drafts[id]) { drafts[id] = { a: p.get(), ts: Date.now() }; }
      saveAll.flush(); U.store.set(DK, drafts);
      p.msg.show('info', 'Жауап жіберілуде…');
      q.add({ kind: 'submit', taskId: id, payload: v.answer });
      renderStatus();
    }
    function onSent(it) {
      if (it.kind !== 'submit') { return; }
      sentTs[it.taskId] = it.ts; serverHas[it.taskId] = true; saveAll.flush(); U.store.set(SK, sentTs);
      var p = ui.p(it.taskId);
      p.msg.show('ok', 'Жауап жіберілді.', cur < 3 && it.taskId === cur + 1 ? ['Келесі тапсырмаға өтуге болады.'] : []);
      renderStatus();
    }
    function onFailed(it, err) {
      var p = ui.p(it.taskId);
      if (err.code === 'closed') { closed = true; lockAll(); }
      var lines = [];
      if (err.code === 'no_participant') { lines.push('Қайта қосылу үшін QR кодты қайта сканерлеңіз. Жауабыңыз құрылғыда сақталған.'); }
      p.msg.show('bad', err.message || 'Жауап жіберілмеді', lines);
      renderStatus();
    }
    function lockAll() { ui.panels.forEach(function (p) { p.lock(true); }); btnCheck.disabled = btnReset.disabled = btnSend.disabled = true; }
    function switchUser() {
      U.confirmDialog({ title: 'Басқа қатысушы ретінде кіру', text: 'Бұл құрылғыдағы қатысушы сеансы жабылады. Жіберілген жауаптар сақталады. Жалғастырасыз ба?', ok: 'Иә' }).then(function (yes) {
        if (!yes) { return; }
        U.store.del(api.tokenKey(code)); U.store.del('kok:me:' + code); U.store.del('kok:q:' + code);
        location.href = '/join?session=' + encodeURIComponent(code);
      });
    }

    // ---------- бастау ----------
    ui.panels.forEach(function (p, i) { var d = drafts[i + 1]; if (d && d.a) { p.set(d.a); } });
    if (closed) { lockAll(); }
    window.addEventListener('online', renderStatus); window.addEventListener('offline', renderStatus);
    document.addEventListener('visibilitychange', function () { if (document.hidden) { saveAll.flush(); U.store.set(DK, drafts); U.store.set(SK, sentTs); } });
    window.addEventListener('pagehide', function () { U.store.set(DK, drafts); U.store.set(SK, sentTs); U.store.set(PK, pinged); });
    go(cur);
  }

  boot();
})();

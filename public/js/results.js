/* «Менің жетістігім» (/results): қатысушы тек өз нәтижесін көреді; кім екенін сервер cookie/токен арқылы анықтайды. */
(function () {
  'use strict';
  var C = window.KokConfig, U = window.KokUtil, api = window.KokApi, h = U.h;
  var app = document.getElementById('app');
  var code = (U.qs('session') || '').toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) { code = U.store.get('kok:last', ''); }
  var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };

  function shell(kids) {
    U.clear(app);
    app.appendChild(h('div', { class: 'wrap' }, kids));
  }
  function msgCard(title, text, actions) {
    shell(h('div', { class: 'card center-card' }, [h('h1', { text: title }), h('p', { class: 'lead', text: text }), h('div', null, actions || [])]));
  }
  function reveal(el, i) { el.style.animation = 'fadeUp .5s ease both'; el.style.animationDelay = (i * 90) + 'ms'; return el; }

  function load() {
    if (!/^[A-Z0-9]{6}$/.test(code)) { msgCard('Сессия көрсетілмеген', 'Тақтадағы «Менің жетістігім» QR кодын сканерлеңіз.'); return; }
    api.get('/api/me?code=' + code, { token: U.store.get(api.tokenKey(code), '') }).then(render, function (err) {
      if (err.status === 401) {
        msgCard('Құрылғы танылмады', 'Нәтижені көру үшін жұмыс істеген құрылғыдағы браузерде ашыңыз. Басқа адамның нәтижелері көрсетілмейді.', [
          h('a', { class: 'btn btn-primary', href: '/join?session=' + encodeURIComponent(code), text: 'Қосылу' })
        ]);
      } else if (err.status === 404) { msgCard('Сессия табылмады', 'Кодты тексеріңіз немесе мұғалімнен жаңа QR сұраңыз.'); }
      else {
        msgCard(err.network ? 'Байланыс жоқ' : 'Қате', err.network ? 'Нәтижені алу үшін интернет қажет.' : err.message, [
          h('button', { type: 'button', class: 'btn btn-primary', text: 'Қайталау', onclick: load })
        ]);
      }
    });
  }

  function render(me) {
    var subs = {}; (me.submissions || []).forEach(function (s) { subs[s.taskId] = s; });
    var done = 0; C.TASKS.forEach(function (t) { if (subs[t.id] && subs[t.id].status === 'submitted') { done++; } });
    var pct = Math.round(done / 4 * 100);
    var prelim = !me.compositionKeyConfirmed;
    var idx = 0;

    var meter = h('i');
    var hero = h('div', { class: 'card hero-stat' }, [
      h('div', { class: 'kicker', text: 'МЕНІҢ ЖЕТІСТІГІМ' }),
      h('h1', { class: 'page-title', text: me.participant.name }),
      h('div', { class: 'big-num' }, [String(done), h('small', { text: ' / 4' })]),
      h('div', { class: 'lead', text: 'орындалған тапсырма' }),
      h('div', { class: 'meter', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct) }, meter),
      h('div', { class: 'note', text: 'Орындалу: ' + pct + '%. Бұл — жіберілген тапсырмалардың үлесі, жауаптың дұрыстығы емес.' })
    ]);

    // жабық бөліктер
    var closedKids = [h('h3', { text: 'Жабық бөліктердің нәтижесі' })];
    var sum = 0, any = false;
    [2, 3].forEach(function (id) {
      var s = subs[id]; var t = C.taskById(id);
      var ok = s && s.status === 'submitted' && s.correct !== null;
      if (ok) { sum += s.correct; any = true; }
      closedKids.push(h('div', { class: 'kv' }, [
        h('span', { text: id + '-тапсырма · ' + t.title + (id === 3 && prelim ? ' (алдын ала кілт бойынша)' : '') }),
        h('b', { text: ok ? s.correct + ' / ' + s.total : '—' })
      ]));
    });
    closedKids.push(h('div', { class: 'kv' }, [h('span', { text: 'Барлығы (7 сәйкестендіру)' }), h('b', { text: any ? sum + ' / 7' : '—' })]));
    if (prelim) { closedKids.push(h('p', { class: 'note', text: '3-тапсырма кілті әзірше алдын ала нұсқа: бұл нәтиже ресми баға емес.' })); }
    var closedCard = h('div', { class: 'card sect' }, closedKids);

    // өзін-өзі бағалау
    var selfKids = [h('h3', { text: 'Өзін-өзі бағалау' })];
    var s4 = subs[4];
    if (s4 && s4.status === 'submitted' && s4.answer) {
      C.TASKS[3].selfItems.forEach(function (label, i) {
        selfKids.push(h('div', { class: 'kv' }, [h('span', { text: label }), h('b', { text: s4.answer.checks && s4.answer.checks[i] ? '✓' : '—' })]));
      });
      selfKids.push(h('p', { class: 'note', text: 'Бұл — өзіңіздің бағаңыз, жұмыстың объективті бағасы емес.' }));
    } else { selfKids.push(h('p', { class: 'lead', text: '4-тапсырма жіберілгеннен кейін көрсетіледі.' })); }
    var selfCard = h('div', { class: 'card sect' }, selfKids);

    // жауаптар
    function statusTag(s) {
      if (s && s.status === 'submitted') { return h('span', { class: 'status s-sent', text: 'Жіберілді' }); }
      if (s && s.status === 'in_progress') { return h('span', { class: 'status s-draft', text: 'Орындалуда' }); }
      return h('span', { class: 'status', text: 'Басталмаған' });
    }
    function body(t, s) {
      if (!s || s.status !== 'submitted' || !s.answer) { return h('p', { class: 'lead', text: 'Жіберілген жауап жоқ.' }); }
      return KokView.body(t, s.answer, {});
    }
    var ansKids = [h('h3', { text: 'Менің жауаптарым' })];
    C.TASKS.forEach(function (t) {
      var s = subs[t.id];
      ansKids.push(h('details', { class: 'ans-item' }, [
        h('summary', null, [h('span', { class: 't', text: '0' + t.id + ' · ' + t.title }), statusTag(s)]),
        h('div', { class: 'ans-body' }, body(t, s))
      ]));
    });
    var ansCard = h('div', { class: 'sect' }, ansKids);

    // кері байланыс
    var fbHost = h('div', { class: 'card sect', hidden: '', id: 'feedback' });
    var btnFb = h('button', { type: 'button', class: 'btn btn-gold', text: 'Кері байланыс', onclick: function () {
      if (fbHost.hasAttribute('hidden')) { fbHost.removeAttribute('hidden'); buildFeedback(); } try { fbHost.scrollIntoView({ behavior: 'smooth' }); } catch (e) { fbHost.scrollIntoView(); }
    } });
    var btns = h('div', { class: 'row-btns sect' }, [btnFb, h('a', { class: 'btn', href: '/tasks?session=' + encodeURIComponent(code), text: 'Тапсырмаларға оралу' })]);

    var q;
    function buildFeedback() {
      if (fbHost.firstChild) { return; }
      var chosen = me.feedback ? me.feedback.rating : 0;
      var stateEl = h('div', { class: 'fb-state', 'aria-live': 'polite' });
      var list = h('div', { class: 'rate-list', role: 'radiogroup', 'aria-label': C.FEEDBACK.question });
      var labels = [];
      C.RATINGS.forEach(function (r) {
        var inp = h('input', { type: 'radio', name: 'rating', value: String(r.v) });
        if (r.v === chosen) { inp.checked = true; }
        var lab = h('label', { class: 'rate' + (r.v === chosen ? ' is-on' : '') }, [inp, h('span', { text: r.label })]);
        inp.addEventListener('change', function () { chosen = r.v; labels.forEach(function (l) { l.el.className = 'rate' + (l.v === chosen ? ' is-on' : ''); }); stateEl.textContent = ''; });
        labels.push({ el: lab, v: r.v }); list.appendChild(lab);
      });
      var ta = h('textarea', { class: 'field', id: 'fb-text', rows: '4', maxlength: String(C.LIMITS.feedbackMax), placeholder: C.FEEDBACK.textPlaceholder });
      ta.value = me.feedback ? me.feedback.text : '';
      var cnt = h('div', { class: 'counter' });
      function upd() { cnt.textContent = ta.value.length + ' / ' + C.LIMITS.feedbackMax; }
      ta.addEventListener('input', upd); upd();
      var retry = h('button', { type: 'button', class: 'btn btn-sm', text: 'Қайта жіберу', hidden: '', onclick: function () { q.retry(); } });
      var send = h('button', { type: 'button', class: 'btn btn-primary', text: C.FEEDBACK.submit, onclick: function () {
        if (!chosen) { stateEl.textContent = 'Бағаны таңдаңыз.'; return; }
        stateEl.textContent = 'Жіберілуде'; retry.setAttribute('hidden', '');
        q.add({ kind: 'feedback', payload: { rating: chosen, text: ta.value } });
      } });
      q = KokQueue.create(code, {
        onChange: function (items) {
          var it = null; items.forEach(function (x) { if (x.kind === 'feedback') { it = x; } });
          if (!it) { return; }
          if (it.state === 'failed') { stateEl.textContent = it.error || 'Жіберілмеді'; retry.removeAttribute('hidden'); }
          else if (it.error === 'offline') { stateEl.textContent = 'Байланыс жоқ. Жауап құрылғыда сақталды'; retry.removeAttribute('hidden'); }
          else { stateEl.textContent = 'Жіберілуде'; retry.setAttribute('hidden', ''); }
        },
        onSent: function (it) { if (it.kind === 'feedback') { stateEl.textContent = C.FEEDBACK.thanks; retry.setAttribute('hidden', ''); } },
        onFailed: function () { retry.removeAttribute('hidden'); }
      });
      fbHost.appendChild(h('h3', { text: C.FEEDBACK.question }));
      fbHost.appendChild(list);
      fbHost.appendChild(h('label', { class: 'lab-text', for: 'fb-text', text: C.FEEDBACK.textLabel }));
      fbHost.appendChild(ta); fbHost.appendChild(cnt);
      fbHost.appendChild(h('div', { class: 'row-btns sect' }, [send, retry]));
      fbHost.appendChild(stateEl);
    }

    shell([
      h('div', { class: 'topbar' }, [h('span', { class: 'brand', text: 'Көксерек' }), h('span', { class: 'spacer' }), h('span', { class: 'chip-user', text: me.participant.name })]),
      reveal(hero, idx++), reveal(closedCard, idx++), reveal(selfCard, idx++), reveal(ansCard, idx++), btns, fbHost
    ]);
    raf(function () { raf(function () { meter.style.width = pct + '%'; }); });
    document.title = 'Менің жетістігім — Көксерек';
    if (me.state === 'closed') { btnFb.setAttribute('hidden', ''); }
    if (U.qs('fb') === '1') { btnFb.click(); }
  }

  load();
})();

/* Мұғалім экраны (/): сессия, QR, тапсырмалар (көрсету режимі), мониторинг, пікірлер/бұлт, финал.
 * Тұрақты сұраныс (15 с) ТЕК «Қош келдіңіздер», «Жетістіктер», «Кері байланыс» экрандарында жүреді,
 * қойынды жасырын болса тоқтайды, қате болса 30–60 с-қа ұзарады. Бір мезгілде тек бір сұраныс. */
(function () {
  'use strict';
  var C = window.KokConfig, U = window.KokUtil, T = window.KokTeacherData, api = window.KokApi, h = U.h;
  var app = document.getElementById('app');
  var POLL_MS = 15000;
  var STATUS_TEXT = { n: 'Басталмаған', p: 'Орындалуда', s: 'Жіберілді' };

  var S = {
    code: null, state: 'open', screen: 'start', task: 0, rev: 0,
    parts: {}, order: [], subs: {}, fb: {},
    hideNames: !!U.store.get('kok:t:hn', false), hideAns: !!U.store.get('kok:t:ha', false),
    lastFetch: 0, inflight: false, fails: 0, timer: null, loaded: false, fatal: false,
    cloudPage: 0, answersOpen: false, sampleOpen: false, hintOpen: false
  };

  /* ================= жалпы көмекшілер ================= */
  function joinUrl() { return location.origin + '/join?session=' + S.code; }
  function resultsUrl() { return location.origin + '/results?session=' + S.code; }
  function dispName(pid) {
    var p = S.parts[pid];
    if (!p) { return '—'; }
    return S.hideNames ? 'Қатысушы ' + (S.order.indexOf(pid) + 1) : p.name;
  }
  function sub(pid, tid) { return S.subs[pid + ':' + tid] || null; }
  function st(pid, tid) { var s = sub(pid, tid); return s ? (s.status === 'submitted' ? 's' : 'p') : 'n'; }
  function progress(pid) { var n = 0; for (var i = 1; i <= 4; i++) { if (st(pid, i) === 's') { n++; } } return n; }
  function closedScore(pid) {
    var sum = 0, any = false, prelim = false;
    [2, 3].forEach(function (tid) {
      var s = sub(pid, tid);
      if (s && s.status === 'submitted' && s.correct !== null) { sum += s.correct; any = true; if (tid === 3 && !C.TASKS[2].keyConfirmed) { prelim = true; } }
    });
    return { sum: sum, any: any, prelim: prelim };
  }
  function copyText(text, input) {
    function fallback() {
      try { input.removeAttribute('readonly'); input.select(); input.setSelectionRange(0, 9999); document.execCommand('copy'); input.setAttribute('readonly', ''); U.toast('Сілтеме көшірілді'); }
      catch (e) { U.toast('Сілтемені қолмен көшіріңіз'); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(function () { U.toast('Сілтеме көшірілді'); }, fallback); }
    else { fallback(); }
  }
  function tag(text, cls) { return h('span', { class: 'tag' + (cls ? ' ' + cls : ''), text: text }); }

  /* ================= қаңқа ================= */
  var screens = {}; var tabsEl, tabBtns = {}, headEl, bannerEl, toggleNames, toggleAns, menuPop, stateChip;
  var rootEl = h('div', { class: 'wrap' });
  var screenHost = h('div', { id: 'screens' });
  bannerEl = h('div', { class: 'net-banner', role: 'status', hidden: '' });

  var TABS = [
    ['welcome', 'Қош келдіңіздер'], ['tasks', 'Тапсырмалар'], ['monitor', 'Жетістіктер'], ['feedback', 'Кері байланыс'], ['final', 'Финал']
  ];
  function buildHeader() {
    tabsEl = h('div', { class: 'tabs', role: 'tablist' });
    TABS.forEach(function (t) {
      var b = h('button', { type: 'button', class: 'tab', role: 'tab', text: t[1], onclick: function () { show(t[0]); } });
      tabBtns[t[0]] = b; tabsEl.appendChild(b);
    });
    toggleNames = h('button', { type: 'button', class: 'toggle', 'aria-pressed': 'false', onclick: function () { S.hideNames = !S.hideNames; U.store.set('kok:t:hn', S.hideNames); syncToggles(); renderAll(true); } }, [U.icon('eye'), ' Аттарды жасыру']);
    toggleAns = h('button', { type: 'button', class: 'toggle', 'aria-pressed': 'false', onclick: function () { S.hideAns = !S.hideAns; U.store.set('kok:t:ha', S.hideAns); syncToggles(); renderAll(true); } }, [U.icon('eye'), ' Жауаптарды жасыру']);
    stateChip = h('span', { class: 'status s-failed', text: 'Сессия аяқталды', hidden: '', style: 'margin:0 0 0 8px' });
    var menuBtn = h('button', { type: 'button', class: 'toggle', 'aria-haspopup': 'true', 'aria-label': 'Сессия мәзірі', onclick: function (e) { e.stopPropagation(); toggleMenu(); } }, [U.icon('more'), ' Сессия']);
    menuPop = h('div', { class: 'menu-pop', role: 'menu', hidden: '' });
    headEl = h('div', { class: 'board-head', hidden: '' }, [
      h('span', { class: 'brand', text: 'Көксерек' }), tabsEl, stateChip, h('span', { class: 'spacer' }),
      h('div', { class: 'tools' }, [toggleNames, toggleAns, menuBtn, menuPop])
    ]);
    document.addEventListener('click', function (e) { if (!menuPop.hasAttribute('hidden') && !menuPop.contains(e.target)) { menuPop.setAttribute('hidden', ''); } });
  }
  function toggleMenu() {
    U.clear(menuPop);
    menuPop.appendChild(h('div', { class: 'note', style: 'padding:6px 10px', text: 'Сессия коды: ' + S.code }));
    if (S.state === 'open') { menuPop.appendChild(h('button', { type: 'button', class: 'btn', role: 'menuitem', text: 'Сессияны аяқтау', onclick: function () { menuPop.setAttribute('hidden', ''); endSession(); } })); }
    menuPop.appendChild(h('button', { type: 'button', class: 'btn', role: 'menuitem', text: 'Деректерді жою', onclick: function () { menuPop.setAttribute('hidden', ''); deleteData(); } }));
    menuPop.appendChild(h('button', { type: 'button', class: 'btn', role: 'menuitem', text: 'Жаңа сессия', onclick: function () { menuPop.setAttribute('hidden', ''); newSessionAsk(); } }));
    if (menuPop.hasAttribute('hidden')) { menuPop.removeAttribute('hidden'); } else { menuPop.setAttribute('hidden', ''); }
  }
  function syncToggles() {
    toggleNames.className = 'toggle' + (S.hideNames ? ' is-on' : ''); toggleNames.setAttribute('aria-pressed', S.hideNames ? 'true' : 'false');
    toggleAns.className = 'toggle' + (S.hideAns ? ' is-on' : ''); toggleAns.setAttribute('aria-pressed', S.hideAns ? 'true' : 'false');
    toggleNames.lastChild.textContent = S.hideNames ? ' Аттар жасырылған' : ' Аттарды жасыру';
    toggleAns.lastChild.textContent = S.hideAns ? ' Жауаптар жасырылған' : ' Жауаптарды жасыру';
  }

  /* ================= бастау экраны ================= */
  function buildStart() {
    var el = h('div', { class: 'hero' });
    var resume = h('div', { hidden: '' });
    el.appendChild(h('div', { class: 'kicker', text: 'МҰХТАР ӘУЕЗОВ' }));
    el.appendChild(h('h1', { text: 'Көксерек' }));
    el.appendChild(h('div', { style: 'margin-top:26px' }, [
      h('button', { type: 'button', class: 'btn btn-primary btn-lg', id: 'btn-new', text: 'Жаңа сессия', onclick: createSession })
    ]));
    el.appendChild(resume);
    el.appendChild(h('p', { class: 'note', id: 'start-err', role: 'alert' }));
    screens.start = { el: el, resume: resume };
    var last = U.store.get('kok:t:code', '');
    if (/^[A-Z0-9]{6}$/.test(last)) {
      api.get('/api/session?code=' + last).then(function (r) {
        if (r.teacher) {
          resume.appendChild(h('button', { type: 'button', class: 'btn btn-lg', text: 'Сессияны жалғастыру · ' + last, onclick: function () { resumeSession(last, r.state); } }));
          resume.removeAttribute('hidden');
        }
      }, function () { /* ештеңе: жалғастыру ұсынылмайды */ });
    }
  }
  function createSession() {
    var btn = document.getElementById('btn-new'); var err = document.getElementById('start-err');
    btn.disabled = true; err.textContent = '';
    api.post('/api/session', {}).then(function (r) {
      btn.disabled = false;
      startSession(r.code, 'open');
    }, function (e) { btn.disabled = false; err.textContent = e.message; });
  }
  function resumeSession(code, state) { startSession(code, state); }
  function resetData() { S.parts = {}; S.order = []; S.subs = {}; S.fb = {}; S.rev = 0; S.loaded = false; S.lastFetch = 0; S.fails = 0; S.fatal = false; S.cloudPage = 0; }
  function startSession(code, state) {
    resetData(); S.code = code; S.state = state; U.store.set('kok:t:code', code);
    headEl.removeAttribute('hidden'); syncToggles(); buildSessionScreens(); updateState();
    show('welcome');
  }
  function newSessionAsk() {
    U.confirmDialog({ title: 'Жаңа сессия', text: 'Қазіргі сессия ашық күйінде қалады, бірақ осы экран жаңа сессияға ауысады. Жалғастырасыз ба?', ok: 'Иә, жаңа сессия' }).then(function (y) {
      if (y) { leaveToStart(); }
    });
  }
  function leaveToStart() { clearTimeout(S.timer); location.reload(); }
  function updateState() {
    if (S.state === 'closed') { stateChip.removeAttribute('hidden'); } else { stateChip.setAttribute('hidden', ''); }
  }

  /* ================= қосылу (Қош келдіңіздер) ================= */
  var W = {};
  function refreshBar() {
    var upd = h('span', { class: 'upd-line' });
    var btn = h('button', { type: 'button', class: 'btn btn-sm', onclick: function () { refresh(true); } }, [U.icon('refresh'), ' Жаңарту']);
    return { el: h('span', null, [btn, upd]), upd: upd, btn: btn };
  }
  var bars = [];
  function makeBar() { var b = refreshBar(); bars.push(b); return b; }
  function setBusy(on) { bars.forEach(function (b) { b.btn.disabled = on; }); }
  function setUpdText() {
    var txt = S.lastFetch ? 'Жаңартылды: ' + U.fmtTime(new Date(S.lastFetch)) : '';
    bars.forEach(function (b) { b.upd.textContent = txt; });
  }

  function buildWelcome() {
    var qrHost = h('div', { class: 'qr', role: 'img', 'aria-label': 'Қосылу QR коды' });
    qrHost.appendChild(KokQR.svg(joinUrl(), 'Қосылу QR коды'));
    var linkInput = h('input', { type: 'text', readonly: '', value: joinUrl(), 'aria-label': 'Қосылу сілтемесі', onclick: function () { this.select(); } });
    var bar = makeBar();
    var count = h('span', { class: 'count-badge', 'aria-live': 'polite' });
    var names = h('div', { class: 'names', 'aria-live': 'polite' });
    var empty = h('div', { class: 'empty-note', text: 'Әзірше ешкім қосылған жоқ.' });
    W = { names: names, count: count, empty: empty, nodes: {}, rendered: false };
    var el = h('div', null, [
      h('div', { style: 'text-align:center;margin-bottom:22px' }, h('h1', { style: 'font-size:3rem', text: 'Қош келдіңіздер!' })),
      h('div', { class: 'welcome' }, [
        h('div', { class: 'card qr-box' }, [
          qrHost, h('div', { class: 'code-big', text: S.code }),
          h('div', { class: 'linkbox' }, [linkInput, h('button', { type: 'button', class: 'btn', text: 'Көшіру', onclick: function () { copyText(joinUrl(), linkInput); } })])
        ]),
        h('div', { class: 'card' }, [
          h('div', { style: 'display:flex;align-items:center;flex-wrap:wrap' }, [h('h2', { text: 'Қатысушылар' }), count, h('span', { class: 'spacer' }), bar.el]),
          names, empty,
          h('div', { class: 'start-bar' }, h('button', { type: 'button', class: 'btn btn-gold btn-lg', text: 'Бастау', onclick: function () { show('tasks'); } }))
        ])
      ])
    ]);
    screens.welcome = { el: el };
  }
  function renderWelcome(rename) {
    if (!screens.welcome) { return; }
    W.count.textContent = String(S.order.length);
    if (S.order.length) { W.empty.setAttribute('hidden', ''); } else { W.empty.removeAttribute('hidden'); }
    S.order.forEach(function (pid) {
      var node = W.nodes[pid]; var label = dispName(pid);
      if (!node) {
        node = h('span', { class: 'name-pill', text: label }); W.nodes[pid] = node; W.names.appendChild(node);
        if (W.rendered) { U.enter(node); }   // кейінгі жаңартуда — жұмсақ пайда болу
      } else if (node.textContent !== label) { node.textContent = label; }
    });
    W.rendered = true;
  }

  /* ================= тапсырмалар (көрсету режимі) ================= */
  var K = {};
  function buildTasks() {
    var ui = KokTasks.build({ onInput: function () { S.hintOpen = false; hintBox.setAttribute('hidden', ''); } });
    var kicker = h('div', { class: 'kicker task-no' });
    var title = h('h2');
    var hintBox = h('div', { class: 'hint', role: 'note', hidden: '' });
    var sampleBox = h('div', { class: 'side-panel', hidden: '' });
    var ansBox = h('div', { class: 'side-panel', hidden: '' });
    var steps = C.TASKS.map(function (t, i) {
      return h('button', { type: 'button', class: 'step', 'aria-label': 'Тапсырма ' + (i + 1), onclick: function () { goTask(i); } }, [h('span', { class: 'bar' }), '0' + (i + 1)]);
    });
    var bHint = h('button', { type: 'button', class: 'btn', onclick: function () {
      S.hintOpen = !S.hintOpen; U.clear(hintBox);
      hintBox.appendChild(h('b', { text: 'Көмек: ' })); hintBox.appendChild(document.createTextNode(C.TASKS[S.task].hint));
      if (S.hintOpen) { hintBox.removeAttribute('hidden'); } else { hintBox.setAttribute('hidden', ''); }
    } }, [U.icon('bulb'), 'Көмек']);
    var bCheck = h('button', { type: 'button', class: 'btn btn-primary', text: 'Тексеру', onclick: function () { ui.p(S.task + 1).check(); } });
    var bReset = h('button', { type: 'button', class: 'btn', text: 'Қайта орындау', onclick: function () { ui.p(S.task + 1).clear(); } });
    var bSample = h('button', { type: 'button', class: 'btn', onclick: function () { S.sampleOpen = !S.sampleOpen; renderSample(); } });
    var bAns = h('button', { type: 'button', class: 'btn', text: 'Қатысушылар жауаптары', onclick: function () {
      S.answersOpen = !S.answersOpen; renderAnswersPanel();
      if (S.answersOpen && !S.loaded) { refresh(true); }
    } });
    var bPrev = h('button', { type: 'button', class: 'btn', onclick: function () { goTask(S.task - 1); } }, [U.icon('prev'), 'Алдыңғы тапсырма']);
    var bNext = h('button', { type: 'button', class: 'btn btn-gold btn-right', onclick: function () { if (S.task < 3) { goTask(S.task + 1); } else { show('monitor'); } } });
    var bar = makeBar();
    var el = h('div', null, [
      h('span', { class: 'demo-badge', text: 'Көрсету режимі: жауаптар жазылмайды' }),
      h('div', { class: 'stepper' }, steps),
      h('div', { class: 'card' }, [
        h('div', { class: 'task-head' }, [kicker, title]),
        h('div', null, ui.panels.map(function (p) { return p.wrap; })),
        hintBox,
        h('div', { class: 'tool-row' }, [bHint, bCheck, bReset, bSample, bAns]),
        sampleBox, ansBox
      ]),
      h('div', { class: 'nav-row', style: 'margin-top:14px' }, [bPrev, bNext])
    ]);
    K = { ui: ui, kicker: kicker, title: title, hintBox: hintBox, sampleBox: sampleBox, ansBox: ansBox, steps: steps, bSample: bSample, bPrev: bPrev, bNext: bNext, bar: bar, bAns: bAns };
    screens.tasks = { el: el };
    goTask(S.task);
  }
  function goTask(i) {
    if (i < 0 || i > 3) { return; }
    K.ui.panels[S.task].wrap.className = 'panel'; S.task = i; K.ui.panels[i].wrap.className = 'panel is-on';
    K.kicker.textContent = '0' + (i + 1) + ' / 04'; K.title.textContent = C.TASKS[i].title;
    K.steps.forEach(function (b, j) { b.className = 'step' + (j === i ? ' is-active' : ''); });
    S.hintOpen = false; K.hintBox.setAttribute('hidden', '');
    K.bPrev.style.display = i === 0 ? 'none' : '';
    K.bNext.textContent = ''; K.bNext.appendChild(document.createTextNode(i < 3 ? 'Келесі тапсырма' : 'Жетістіктер')); K.bNext.appendChild(U.icon('next'));
    renderSample(); renderAnswersPanel();
    try { window.scrollTo(0, 0); } catch (e) { /* ештеңе */ }
  }
  function renderSample() {
    var t = C.TASKS[S.task], box = K.sampleBox;
    var hasKey = t.id === 2 || t.id === 3;
    K.bSample.textContent = hasKey ? (S.sampleOpen ? 'Кілтті жасыру' : 'Дұрыс жауаптар') : (S.sampleOpen ? 'Үлгіні жасыру' : T.SAMPLE_LABEL);
    if (!S.sampleOpen) { box.setAttribute('hidden', ''); return; }
    U.clear(box);
    var smp = T.SAMPLES[t.id];
    if (hasKey) {
      box.appendChild(h('span', { class: 'tagline', text: t.keyConfirmed ? 'Кілт' : 'Алдын ала кілт' }));
      var rows = t.items.map(function (item, i) { return h('tr', null, [h('td', { text: item }), h('td', { text: t.key[i] })]); });
      box.appendChild(h('table', { class: 'key-tbl' }, h('tbody', null, rows)));
      if (t.id === 3) { box.appendChild(h('p', { class: 'note', text: t.keyConfirmed ? T.COMPOSITION_NOTE_OK : T.COMPOSITION_NOTE })); }
    }
    if (smp) {
      box.appendChild(h('span', { class: 'tagline', text: T.SAMPLE_LABEL }));
      if (t.id === 1) {
        box.appendChild(h('div', { class: 'tags' }, smp.words.map(function (w) { return tag(w); })));
        box.appendChild(h('p', { style: 'margin-top:8px', text: smp.guess }));
      } else if (t.id === 2) { box.appendChild(h('p', { text: smp.idea })); }
      else { box.appendChild(h('p', { style: 'white-space:pre-wrap', text: smp.text })); box.appendChild(h('p', { class: 'note', text: C.countWords(smp.text) + ' сөз' })); }
    }
    box.removeAttribute('hidden');
  }
  function renderAnswersPanel() {
    var box = K.ansBox; K.bAns.className = 'btn' + (S.answersOpen ? ' btn-primary' : '');
    if (!S.answersOpen) { box.setAttribute('hidden', ''); return; }
    var t = C.TASKS[S.task];
    U.clear(box);
    box.appendChild(h('div', { style: 'display:flex;align-items:center;flex-wrap:wrap' }, [h('h3', { text: 'Қатысушылар жауаптары', style: 'margin-right:12px' }), K.bar.el]));
    if (S.hideAns) { box.appendChild(h('p', { class: 'lead', text: 'Жауаптар көрсетілмейді («Жауаптарды жасыру» қосулы).' })); box.removeAttribute('hidden'); return; }
    var n = 0;
    S.order.forEach(function (pid) {
      var s = sub(pid, t.id);
      if (!s || s.status !== 'submitted') { return; }
      n++;
      box.appendChild(h('div', { class: 'resp' }, [h('div', { class: 'who', text: dispName(pid) }), KokView.body(t, s.answer, { self: false })]));
    });
    if (!n) { box.appendChild(h('p', { class: 'lead', text: S.loaded ? 'Бұл тапсырма бойынша жіберілген жауап әлі жоқ.' : 'Деректер жүктелуде…' })); }
    box.removeAttribute('hidden');
  }

  /* ================= жетістіктер (мониторинг) ================= */
  var M = {};
  function buildMonitor() {
    var bar = makeBar();
    var tiles = { joined: h('div', { class: 'v' }), done: h('div', { class: 'v' }), avg: h('div', { class: 'v' }) };
    var grid = h('div', { class: 'pcards' });
    var empty = h('div', { class: 'empty-note', text: 'Әзірше ешкім қосылған жоқ.' });
    var el = h('div', null, [
      h('div', { style: 'display:flex;align-items:center;flex-wrap:wrap;margin-bottom:12px' }, [h('h1', { style: 'font-size:2.2rem;margin-right:14px', text: 'Қатысушылардың жетістіктері' }), bar.el]),
      h('div', { class: 'stats' }, [
        h('div', { class: 'stat' }, [tiles.joined, h('div', { class: 'l', text: 'Қосылғандар' })]),
        h('div', { class: 'stat' }, [tiles.done, h('div', { class: 'l', text: 'Аяқтағандар' })]),
        h('div', { class: 'stat' }, [tiles.avg, h('div', { class: 'l', text: 'Орташа орындау' })])
      ]),
      h('div', { class: 'legend' }, [
        h('span', null, [h('span', { class: 'tchip', text: 'Басталмаған' })]),
        h('span', null, [h('span', { class: 'tchip p', text: 'Орындалуда' })]),
        h('span', null, [h('span', { class: 'tchip s', text: 'Жіберілді' })]),
        h('span', { class: 'note', text: 'Орындау — жіберілген тапсырмалар саны / 4, жауаптың дұрыстығы емес.' })
      ]),
      grid, empty,
      h('div', { class: 'card qr-card' }, [
        h('div', { class: 'qr' }, KokQR.svg(resultsUrl(), 'Менің жетістігім QR коды')),
        h('div', null, [
          h('h2', { text: 'Менің жетістігім' }),
          h('p', { class: 'note', text: 'Қатысушы өз құрылғысында өз нәтижесін ашады.' }),
          h('button', { type: 'button', class: 'btn', text: 'QR кодты үлкейту', onclick: function () {
            var m = U.openModal([h('button', { type: 'button', class: 'btn btn-sm dlg-x', 'aria-label': 'Жабу', onclick: function () { m.close(); } }, U.icon('close')),
              h('h2', { text: 'Менің жетістігім' }), h('div', { class: 'qr', style: 'max-width:520px;margin:12px auto;background:#fff;padding:12px;border-radius:14px;line-height:0' }, KokQR.svg(resultsUrl(), 'Менің жетістігім QR коды'))], { label: 'Менің жетістігім QR коды' });
          } })
        ])
      ])
    ]);
    M = { tiles: tiles, grid: grid, empty: empty, nodes: {} };
    screens.monitor = { el: el };
  }
  function renderMonitor() {
    if (!screens.monitor) { return; }
    var n = S.order.length, done = 0, sum = 0;
    S.order.forEach(function (pid) { var p = progress(pid); sum += p; if (p === 4) { done++; } });
    M.tiles.joined.textContent = String(n); M.tiles.done.textContent = String(done);
    M.tiles.avg.textContent = (n ? Math.round(sum / (n * 4) * 100) : 0) + '%';
    if (n) { M.empty.setAttribute('hidden', ''); } else { M.empty.removeAttribute('hidden'); }
    S.order.forEach(function (pid) {
      var p = progress(pid), cs = closedScore(pid), name = dispName(pid);
      var chips = [1, 2, 3, 4].map(function (tid) { return tid + ' · ' + STATUS_TEXT[st(pid, tid)]; });
      var sig = [name, p, cs.sum, cs.any, cs.prelim, chips.join('|')].join('#');
      var node = M.nodes[pid];
      if (!node) {
        node = h('button', { type: 'button', class: 'pcard', onclick: function () { openDetail(pid); } });
        M.nodes[pid] = node; M.grid.appendChild(node); if (M.rendered) { U.enter(node); }
      }
      if (node.getAttribute('data-sig') === sig) { return; }
      node.setAttribute('data-sig', sig); U.clear(node);
      node.appendChild(h('div', { class: 'pn', text: name }));
      node.appendChild(h('div', { class: 'pm' }, [h('span', { text: 'Орындалды: ' + p + ' / 4' }),
        h('span', { text: 'Жабық: ' + (cs.any ? cs.sum + ' / 7' + (cs.prelim ? '*' : '') : '—') })]));
      node.appendChild(h('div', { class: 'zbar', 'aria-hidden': 'true' }, [0, 1, 2, 3].map(function (i) { return h('i', { class: i < p ? 'f' : '' }); })));
      node.appendChild(h('div', { class: 'tchips' }, [1, 2, 3, 4].map(function (tid, i) { return h('span', { class: 'tchip ' + st(pid, tid), text: chips[i] }); })));
    });
    M.rendered = true;
  }
  function openDetail(pid) {
    var p = S.parts[pid]; if (!p) { return; }
    var kids = [h('button', { type: 'button', class: 'btn btn-sm dlg-x', 'aria-label': 'Жабу', onclick: function () { m.close(); } }, U.icon('close')),
      h('h2', { text: dispName(pid) }),
      h('p', { class: 'note', text: 'Орындалды: ' + progress(pid) + ' / 4' })];
    if (S.hideAns) { kids.push(h('p', { class: 'lead', text: 'Жауаптар көрсетілмейді («Жауаптарды жасыру» қосулы).' })); }
    else {
      var cs = closedScore(pid);
      kids.push(h('p', { class: 'note', text: 'Жабық бөліктер: ' + (cs.any ? cs.sum + ' / 7' : '—') + (cs.prelim ? ' (3-тапсырма — алдын ала кілт бойынша)' : '') + '. Ашық тапсырмалар үшін балл қойылмайды.' }));
      C.TASKS.forEach(function (t) {
        var s = sub(pid, t.id);
        var head = h('div', { style: 'display:flex;align-items:center;flex-wrap:wrap;margin-top:16px' }, [
          h('h3', { style: 'margin-right:10px', text: '0' + t.id + ' · ' + t.title }),
          h('span', { class: 'status ' + (st(pid, t.id) === 's' ? 's-sent' : (st(pid, t.id) === 'p' ? 's-draft' : '')), text: STATUS_TEXT[st(pid, t.id)] })
        ]);
        kids.push(head);
        if (s && s.status === 'submitted') {
          var line = '';
          if (s.total) { line = 'Дұрыс: ' + s.correct + ' / ' + s.total + (t.id === 3 && !t.keyConfirmed ? ' (алдын ала кілт)' : ''); }
          if (line) { kids.push(h('p', { class: 'note', text: line })); }
          kids.push(h('div', { class: 'ans-body', style: 'padding:0' }, KokView.body(t, s.answer, { self: true })));
        }
      });
    }
    var m = U.openModal(kids, { wide: true, label: 'Қатысушы жауаптары' });
  }

  /* ================= кері байланыс және Ойлар бұлты ================= */
  var F = {};
  var PAGE = 12;
  function buildFeedback() {
    var bar = makeBar();
    var dist = h('div');
    var cloud = h('div', { class: 'cloud', 'aria-live': 'polite' });
    var pager = h('div', { class: 'pager' });
    var hiddenBox = h('div', { class: 'hidden-list', hidden: '' });
    var emptyNote = h('div', { class: 'empty-note', text: 'Пікірлер әзірше жоқ.' });
    var el = h('div', null, [
      h('div', { style: 'display:flex;align-items:center;flex-wrap:wrap;margin-bottom:12px' }, [h('h1', { style: 'font-size:2.2rem;margin-right:14px', text: 'Кері байланыс' }), bar.el]),
      h('div', { class: 'fb-grid' }, [
        h('div', { class: 'card' }, [h('h2', { style: 'margin-bottom:14px', text: C.FEEDBACK.question }), dist]),
        h('div', { class: 'card' }, [h('h2', { text: 'Ойлар бұлты' }), cloud, emptyNote, pager, hiddenBox])
      ])
    ]);
    F = { dist: dist, cloud: cloud, pager: pager, hiddenBox: hiddenBox, emptyNote: emptyNote, nodes: {}, bars: {}, rendered: false };
    C.RATINGS.forEach(function (r) {
      var fill = h('i'); var n = h('span', { class: 'n' });
      F.bars[r.v] = { fill: fill, n: n };
      dist.appendChild(h('div', { class: 'dist-row' }, [h('span', { class: 'lb', text: r.label }), h('span', { class: 'tr' }, fill), n]));
    });
    screens.feedback = { el: el };
  }
  function fbList() { var a = []; for (var k in S.fb) { if (S.fb.hasOwnProperty(k)) { a.push(S.fb[k]); } } return a; }
  function renderFeedback() {
    if (!screens.feedback) { return; }
    var all = fbList(), counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    all.forEach(function (f) { counts[f.rating]++; });
    var total = all.length || 1;
    C.RATINGS.forEach(function (r) {
      var b = F.bars[r.v]; var c = counts[r.v];
      b.n.textContent = c + (all.length ? ' · ' + Math.round(c / total * 100) + '%' : '');
      b.fill.style.width = (all.length ? Math.round(c / total * 100) : 0) + '%';
    });
    var shown = all.filter(function (f) { return f.text && !f.hidden; }).sort(function (a, b) { return b.rev - a.rev; });
    var hid = all.filter(function (f) { return f.text && f.hidden; }).sort(function (a, b) { return b.rev - a.rev; });
    var pages = Math.max(1, Math.ceil(shown.length / PAGE));
    if (S.cloudPage >= pages) { S.cloudPage = pages - 1; }
    var slice = shown.slice(S.cloudPage * PAGE, S.cloudPage * PAGE + PAGE);
    var keep = {};
    slice.forEach(function (f, i) {
      keep[f.id] = true;
      var node = F.nodes[f.id];
      if (!node) {
        var len = f.text.length;
        var cls = 'cloud-card v' + (U.hash(f.id) % 3) + ' sz' + (len <= 40 ? 1 : (len <= 140 ? 2 : 3));
        node = h('div', { class: cls }, [
          h('div', { text: f.text }),
          h('button', { type: 'button', class: 'hide', text: 'Жасыру', onclick: function () { hideFeedback(f.id, true); } })
        ]);
        F.nodes[f.id] = node;
        if (F.rendered && S.cloudPage === 0) { U.enter(node); }
      }
      if (F.cloud.children[i] !== node) { F.cloud.insertBefore(node, F.cloud.children[i] || null); }
    });
    Object.keys(F.nodes).forEach(function (id) {
      if (!keep[id]) { var n = F.nodes[id]; if (n.parentNode) { n.parentNode.removeChild(n); } delete F.nodes[id]; }
    });
    if (shown.length) { F.emptyNote.setAttribute('hidden', ''); } else { F.emptyNote.removeAttribute('hidden'); }
    U.clear(F.pager);
    if (pages > 1) {
      F.pager.appendChild(h('button', { type: 'button', class: 'btn btn-sm', text: '‹ Алдыңғы', disabled: S.cloudPage === 0 ? '' : null, onclick: function () { S.cloudPage--; clearCloudNodes(); renderFeedback(); } }));
      F.pager.appendChild(h('span', { text: (S.cloudPage + 1) + ' / ' + pages }));
      F.pager.appendChild(h('button', { type: 'button', class: 'btn btn-sm', text: 'Келесі ›', disabled: S.cloudPage >= pages - 1 ? '' : null, onclick: function () { S.cloudPage++; clearCloudNodes(); renderFeedback(); } }));
    }
    U.clear(F.hiddenBox);
    if (hid.length) {
      F.hiddenBox.appendChild(h('div', { class: 'note', text: 'Жасырылған пікірлер: ' + hid.length }));
      hid.forEach(function (f) {
        F.hiddenBox.appendChild(h('div', { class: 'resp' }, [h('span', { text: S.hideAns ? '•••' : f.text }), h('button', { type: 'button', class: 'btn btn-sm', text: 'Көрсету', onclick: function () { hideFeedback(f.id, false); } })]));
      });
      F.hiddenBox.removeAttribute('hidden');
    } else { F.hiddenBox.setAttribute('hidden', ''); }
    F.rendered = true;
  }
  function clearCloudNodes() { Object.keys(F.nodes).forEach(function (id) { var n = F.nodes[id]; if (n.parentNode) { n.parentNode.removeChild(n); } }); F.nodes = {}; F.rendered = false; }
  function hideFeedback(id, hidden) {
    var node = F.nodes[id];
    api.post('/api/monitor', { code: S.code, action: 'hide_feedback', id: id, hidden: hidden }).then(function (r) {
      if (S.fb[id]) { S.fb[id].hidden = r.hidden; }
      if (node && hidden) { node.style.opacity = '0'; setTimeout(renderFeedback, 260); } else { renderFeedback(); }
    }, function (e) { U.toast(e.message); });
  }

  /* ================= финал ================= */
  function buildFinal() {
    var art = h('div', { class: 'final-art' });
    var img = C.FINAL_IMAGE;
    if (img && (img.webp || img.jpg)) {
      var fb = h('img', { src: img.jpg || img.webp, alt: img.alt || 'Далада тұрған сұр қасқыр', decoding: 'async' });
      var pic = h('picture', null, [img.webp ? h('source', { srcset: img.webp, type: 'image/webp' }) : null, fb]);
      fb.addEventListener('error', function () { U.clear(art); art.appendChild(h('img', { src: '/img/steppe.svg', alt: 'Дала, таулар және қасқыр' })); });
      art.appendChild(pic);
    } else { art.appendChild(h('img', { src: '/img/steppe.svg', alt: 'Дала, таулар және қасқыр', width: '1200', height: '675' })); }
    screens.final = { el: h('div', { class: 'final' }, [art, h('div', { class: 'final-body' }, [
      h('div', { class: 'k', text: C.FINAL.kicker }), h('h1', { text: C.FINAL.title }), h('p', { text: C.FINAL.sub })
    ])]) };
  }

  /* ================= экран ауыстыру ================= */
  function buildSessionScreens() {
    ['welcome', 'tasks', 'monitor', 'feedback', 'final'].forEach(function (n) { if (screens[n] && screens[n].el.parentNode) { screens[n].el.parentNode.removeChild(screens[n].el); } });
    bars = [];
    buildWelcome(); buildTasks(); buildMonitor(); buildFeedback(); buildFinal();
    ['welcome', 'tasks', 'monitor', 'feedback', 'final'].forEach(function (n) { screens[n].el.style.display = 'none'; screenHost.appendChild(screens[n].el); });
  }
  function show(name) {
    S.screen = name;
    Object.keys(screens).forEach(function (n) { screens[n].el.style.display = n === name ? '' : 'none'; });
    Object.keys(tabBtns).forEach(function (n) { tabBtns[n].className = 'tab' + (n === name ? ' is-on' : ''); if (n === name) { tabBtns[n].setAttribute('aria-selected', 'true'); } else { tabBtns[n].setAttribute('aria-selected', 'false'); } });
    var s = screens[name];
    if (s && s.el.className.indexOf('screen-in') === -1) { s.el.className += ' screen-in'; }
    if (s) { s.el.style.animation = 'none'; void s.el.offsetWidth; s.el.style.animation = 'fadeUp .3s ease both'; }
    document.title = (TABS.filter(function (t) { return t[0] === name; })[0] || ['', 'Көксерек'])[1] + ' — Көксерек';
    renderAll(true);
    try { window.scrollTo(0, 0); } catch (e) { /* ештеңе */ }
    if (pollingScreen()) {
      var age = Date.now() - S.lastFetch;
      if (!S.loaded || age >= POLL_MS) { refresh(false); } else { schedule(POLL_MS - age); }
    } else { clearTimeout(S.timer); }
  }
  function renderAll() {
    if (!S.code) { return; }
    if (S.screen === 'welcome') { renderWelcome(); }
    else if (S.screen === 'monitor') { renderMonitor(); }
    else if (S.screen === 'feedback') { renderFeedback(); }
    else if (S.screen === 'tasks' && S.answersOpen) { renderAnswersPanel(); }
    if (S.code) { renderWelcome(); }  // аттар ауысқанда қатар жаңартылады
    setUpdText();
  }

  /* ================= сұраныс (polling) ================= */
  function pollingScreen() { return !!S.code && !S.fatal && !document.hidden && (S.screen === 'welcome' || S.screen === 'monitor' || S.screen === 'feedback'); }
  function delayNow() { return S.fails === 0 ? POLL_MS : (S.fails === 1 ? 30000 : 60000); }
  function schedule(ms) {
    clearTimeout(S.timer);
    if (!pollingScreen()) { return; }
    S.timer = setTimeout(function () { refresh(false); }, ms == null ? delayNow() : ms);
  }
  function applyData(d) {
    if (d.full) { S.parts = {}; S.order = []; S.subs = {}; S.fb = {}; }
    d.participants.forEach(function (p) { if (!S.parts[p.id]) { S.order.push(p.id); } S.parts[p.id] = p; });
    d.submissions.forEach(function (s) { S.subs[s.participantId + ':' + s.taskId] = s; });
    d.feedback.forEach(function (f) { S.fb[f.id] = f; });
    S.rev = d.rev; S.state = d.state; S.loaded = true; S.lastFetch = Date.now(); S.fails = 0;
    bannerEl.setAttribute('hidden', ''); updateState(); renderAll();
  }
  function onErr(e) {
    if (e.status === 403) {
      S.fatal = true; clearTimeout(S.timer);
      bannerEl.textContent = 'Мұғалім құқығы танылмады: бұл құрылғыда сессия ашылмаған немесе cookie жойылған. Қолжетімділікті қалпына келтіру мүмкін емес — жаңа сессия ашыңыз.';
      bannerEl.removeAttribute('hidden'); return;
    }
    if (e.status === 404) {
      S.fatal = true; clearTimeout(S.timer); U.store.del('kok:t:code'); U.toast('Сессия табылмады (жойылған болуы мүмкін).'); setTimeout(function () { location.reload(); }, 1200); return;
    }
    S.fails++;
    bannerEl.textContent = 'Байланыс жоқ. Соңғы алынған мәліметтер көрсетіліп тұр. Қайта әрекет: ' + Math.round(delayNow() / 1000) + ' с-тан кейін.';
    bannerEl.removeAttribute('hidden');
  }
  function refresh() {
    if (S.inflight || !S.code || S.fatal) { return Promise.resolve(); }   // параллель сұраныс жоқ
    S.inflight = true; setBusy(true); clearTimeout(S.timer);
    return api.get('/api/monitor?code=' + S.code + '&since=' + S.rev).then(applyData, onErr).then(function () {
      S.inflight = false; setBusy(false); schedule();
    });
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { clearTimeout(S.timer); return; }
    if (pollingScreen()) { var age = Date.now() - S.lastFetch; if (age >= POLL_MS) { refresh(false); } else { schedule(POLL_MS - age); } }
  });

  /* ================= сессияны аяқтау / жою ================= */
  function endSession() {
    U.confirmDialog({ title: 'Сессияны аяқтау', text: 'Сессия аяқталса, қатысушылар жаңа жауап пен пікір жібере алмайды. Жіберілген деректер сақталады.', ok: 'Аяқтау' }).then(function (y) {
      if (!y) { return; }
      api.post('/api/session', { action: 'close', code: S.code }).then(function () { S.state = 'closed'; updateState(); U.toast('Сессия аяқталды'); }, function (e) { U.toast(e.message); });
    });
  }
  function deleteData() {
    U.confirmDialog({ title: 'Деректерді жою', text: 'Осы сессияның барлық қатысушылары, жауаптары мен пікірлері біржола жойылады. Бұл әрекетті қайтару мүмкін емес.', ok: 'Біржола жою', danger: true }).then(function (y) {
      if (!y) { return; }
      api.post('/api/session', { action: 'delete', code: S.code, confirm: true }).then(function () {
        U.store.del('kok:t:code'); clearTimeout(S.timer); S.fatal = true; U.toast('Деректер жойылды'); setTimeout(function () { location.reload(); }, 900);
      }, function (e) { U.toast(e.message); });
    });
  }

  /* ================= іске қосу ================= */
  U.clear(app);
  buildHeader();
  rootEl.appendChild(headEl); rootEl.appendChild(bannerEl); rootEl.appendChild(screenHost);
  app.appendChild(rootEl);
  document.body.className = 'board';
  buildStart();
  screenHost.appendChild(screens.start.el);
  screens.start.el.style.display = '';
  S.screen = 'start';
})();

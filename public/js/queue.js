/* Жіберу кезегі: желі үзілсе жауап құрылғыда сақталады; әр элементтің бірегей id-і (idempotency key)
 * бар, сондықтан қайталап жіберу сервер жағында қосарланбайды. */
(function (g) {
  'use strict';
  var U = g.KokUtil, api = g.KokApi;
  var DELAYS = [8000, 15000, 30000, 60000];

  function create(code, hooks) {
    hooks = hooks || {};
    var key = 'kok:q:' + code;
    var items = U.store.get(key, []);
    if (!Array.isArray(items)) { items = []; }
    items.forEach(function (it) { if (it.state === 'sending') { it.state = 'queued'; } });
    var running = false; var timer = null; var fails = 0;

    function save() { U.store.set(key, items); }
    function changed() { if (hooks.onChange) { hooks.onChange(items.slice()); } }
    function token() { return U.store.get(api.tokenKey(code), '') || ''; }

    function sendOne(it) {
      var opts = { token: token() };
      if (it.kind === 'submit') {
        return api.post('/api/submit', { code: code, taskId: it.taskId, kind: 'submit', answer: it.payload, idemKey: it.id, clientTs: it.ts }, opts);
      }
      return api.post('/api/feedback', { code: code, rating: it.payload.rating, text: it.payload.text, idemKey: it.id }, opts);
    }
    function nextQueued() { for (var i = 0; i < items.length; i++) { if (items[i].state === 'queued') { return items[i]; } } return null; }
    function remove(it) { items = items.filter(function (x) { return x !== it; }); }

    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(flush, DELAYS[Math.min(Math.max(fails - 1, 0), DELAYS.length - 1)]);
    }
    function flush() {
      if (running) { return; }
      var it = nextQueued();
      if (!it) { return; }
      clearTimeout(timer);
      running = true; it.state = 'sending'; it.error = null; save(); changed();
      sendOne(it).then(function (resp) {
        remove(it); fails = 0; save();
        try { if (hooks.onSent) { hooks.onSent(it, resp); } } catch (e) { /* UI қатесі кезекті тоқтатпауы керек */ }
        return 'next';
      }, function (err) {
        if (err.retryable) { it.state = 'queued'; it.error = 'offline'; fails++; save(); return 'wait'; }
        it.state = 'failed'; it.error = err.message || 'Қате'; it.code = err.code || ''; save();
        try { if (hooks.onFailed) { hooks.onFailed(it, err); } } catch (e) { /* ештеңе */ }
        return 'next';
      }).then(function (what) {
        running = false; changed();
        if (what === 'wait') { schedule(); } else { flush(); }
      });
    }

    function add(item) {
      item.id = U.rid(22); item.ts = Date.now(); item.state = 'queued'; item.error = null;
      items = items.filter(function (x) {
        if (x.state === 'sending') { return true; }
        if (item.kind === 'submit') { return !(x.kind === 'submit' && x.taskId === item.taskId); }
        return !(x.kind === item.kind);
      });
      items.push(item); save(); changed(); flush();
      return item;
    }
    function retry(id) {
      items.forEach(function (x) { if ((!id || x.id === id) && (x.state === 'failed' || x.state === 'queued')) { x.state = 'queued'; x.error = null; } });
      fails = 0; save(); changed(); flush();
    }
    function wake() { if (nextQueued()) { fails = Math.max(0, fails - 1); flush(); } }

    g.addEventListener('online', wake);
    g.addEventListener('pageshow', wake);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { wake(); } });

    changed();
    if (nextQueued()) { flush(); }
    return {
      add: add, retry: retry, all: function () { return items.slice(); },
      find: function (kind, taskId) {
        for (var i = 0; i < items.length; i++) { if (items[i].kind === kind && (kind !== 'submit' || items[i].taskId === taskId)) { return items[i]; } }
        return null;
      }
    };
  }
  g.KokQueue = { create: create };
})(window);

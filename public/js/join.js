/* Қатысушының қосылу беті: тек «Аты-жөніңіз». */
(function () {
  'use strict';
  var C = window.KokConfig, U = window.KokUtil, api = window.KokApi, h = U.h;
  var app = document.getElementById('app');
  var code = (U.qs('session') || '').toUpperCase();

  function msg(title, text) {
    U.clear(app);
    app.appendChild(h('div', { class: 'wrap' }, h('div', { class: 'card center-card' }, [h('h1', { text: title }), h('p', { class: 'lead', text: text })])));
  }
  if (!/^[A-Z0-9]{6}$/.test(code)) { msg('Қосылу қажет', 'Мұғалімнің тақтадағы QR кодын сканерлеңіз.'); return; }

  function form() {
    var err = h('p', { class: 'form-err', role: 'alert', 'aria-live': 'assertive' });
    var input = h('input', { class: 'input', type: 'text', id: 'name', maxlength: String(C.LIMITS.nameMax), autocomplete: 'name', placeholder: 'Аты-жөніңіз', 'aria-label': 'Аты-жөніңіз' });
    var btn = h('button', { type: 'submit', class: 'btn btn-primary btn-lg', text: 'Қосылу' });
    var f = h('form', { novalidate: '' }, [h('label', { class: 'sr-only', for: 'name', text: 'Аты-жөніңіз' }), input, err, btn]);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = C.cleanName(input.value);
      if (!name) { err.textContent = 'Аты-жөніңізді енгізіңіз.'; input.focus(); return; }
      err.textContent = ''; btn.disabled = true; btn.textContent = 'Қосылуда…';
      var jk = U.store.get('kok:jk:' + code, null);
      if (!jk || jk.name !== name) { jk = { key: U.rid(24), name: name }; U.store.set('kok:jk:' + code, jk); }
      api.post('/api/join', { code: code, name: name, joinKey: jk.key }).then(function (res) {
        U.store.set(api.tokenKey(code), res.token);
        U.store.set('kok:me:' + code, res.participant);
        U.store.set('kok:last', code);
        U.store.del('kok:jk:' + code);
        location.replace('/tasks?session=' + encodeURIComponent(code));
      }, function (e2) {
        err.textContent = e2.message; btn.disabled = false; btn.textContent = 'Қосылу';
      });
    });
    U.clear(app);
    app.appendChild(h('div', { class: 'wrap' }, h('div', { class: 'card center-card' }, [
      h('div', { class: 'kicker', text: 'МҰХТАР ӘУЕЗОВ' }),
      h('h1', { text: 'Көксерек' }),
      h('p', { class: 'lead', text: 'Атыңызды енгізіп, жұмысқа қосылыңыз.' }),
      f
    ])));
    input.focus();
  }

  // Осы құрылғыдан бұрын қосылған болса — прогресс қалпына келтіріледі.
  api.get('/api/me?code=' + code, { token: U.store.get(api.tokenKey(code), '') }).then(function () {
    location.replace('/tasks?session=' + encodeURIComponent(code));
  }, function (e) {
    if (e.status === 404) { msg('Сессия табылмады', 'Кодты тексеріңіз немесе мұғалімнен жаңа QR сұраңыз.'); return; }
    form();
  });
})();

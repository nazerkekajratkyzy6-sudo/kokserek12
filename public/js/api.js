/* Желілік қабат: тайм-аут, қатені жіктеу (желі / уақытша / тұрақты). */
(function (g) {
  'use strict';
  var NET = 'Байланыс жоқ. Интернетті тексеріңіз.';

  function mkErr(o) {
    var e = new Error(o.message || NET);
    e.network = !!o.network; e.status = o.status || 0; e.code = o.code || ''; e.data = o.data || null;
    e.retryable = !!o.network || o.status === 429 || o.status === 408 || o.status >= 500;
    return e;
  }

  function request(method, url, body, opts) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      var done = false;
      var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var timer = setTimeout(function () {
        if (done) { return; } done = true;
        if (ctrl) { try { ctrl.abort(); } catch (e) { /* ештеңе */ } }
        reject(mkErr({ network: true, message: 'Сервер жауап бермеді. Байланысты тексеріңіз.' }));
      }, opts.timeout || 20000);
      var headers = { 'Accept': 'application/json' };
      if (body !== undefined) { headers['Content-Type'] = 'application/json'; }
      if (opts.token) { headers['X-Kok-Token'] = opts.token; }
      fetch(url, {
        method: method, headers: headers, credentials: 'same-origin', cache: 'no-store',
        body: body === undefined ? undefined : JSON.stringify(body), signal: ctrl ? ctrl.signal : undefined
      }).then(function (r) {
        return r.text().then(function (t) { var d = null; try { d = JSON.parse(t); } catch (e) { d = null; } return { status: r.status, data: d }; });
      }).then(function (res) {
        if (done) { return; } done = true; clearTimeout(timer);
        if (res.status >= 200 && res.status < 300 && res.data && res.data.ok) { resolve(res.data); return; }
        reject(mkErr({
          status: res.status, data: res.data, code: res.data && res.data.code,
          message: (res.data && res.data.message) || 'Сервермен байланыс орнатылмады. Кейінірек қайталаңыз.'
        }));
      }).catch(function () {
        if (done) { return; } done = true; clearTimeout(timer);
        reject(mkErr({ network: true }));
      });
    });
  }

  g.KokApi = {
    get: function (url, opts) { return request('GET', url, undefined, opts); },
    post: function (url, body, opts) { return request('POST', url, body, opts); },
    tokenKey: function (code) { return 'kok:tok:' + code; }
  };
})(window);

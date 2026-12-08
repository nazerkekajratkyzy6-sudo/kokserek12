/* Ортақ көмекші функциялар. ES2017-ден аспайды (ескі тақталар үшін). */
(function (g) {
  'use strict';

  var ICONS = {
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v15H5.5C4.7 19 4 18.3 4 17.5v-12z"/><path d="M20 5.5c0-.8-.7-1.5-1.5-1.5H13v15h5.5c.8 0 1.5-.7 1.5-1.5v-12z"/></svg>',
    bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 0 0-14.3-4.5L4 8.5"/><path d="M4 4v4.5h4.5"/><path d="M4 13a8 8 0 0 0 14.3 4.5L20 15.5"/><path d="M20 20v-4.5h-4.5"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 5.3a3 3 0 0 1 0 5.4M18 14c2 .6 3.3 2.3 3.3 5"/></svg>'
  };

  function append(el, kids) {
    if (kids == null || kids === false) { return; }
    if (!Array.isArray(kids)) { kids = [kids]; }
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (k == null || k === false) { continue; }
      if (Array.isArray(k)) { append(el, k); }
      else if (typeof k === 'string' || typeof k === 'number') { el.appendChild(document.createTextNode(String(k))); }
      else { el.appendChild(k); }
    }
  }
  // Пайдаланушы мәтіні ТЕК textContent/текст түйіні арқылы қойылады — HTML ешқашан интерпретацияланбайды.
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) { continue; }
        var v = attrs[k];
        if (v == null || v === false) { continue; }
        if (k === 'class') { el.className = v; }
        else if (k === 'text') { el.textContent = v; }
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') { el.addEventListener(k.slice(2), v); }
        else if (k === 'value') { el.value = v; }
        else { el.setAttribute(k, v === true ? '' : String(v)); }
      }
    }
    append(el, kids);
    return el;
  }
  function icon(name, cls) {
    var s = document.createElement('span');
    s.className = 'ico' + (cls ? ' ' + cls : '');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name] || '';   // тек жоғарыдағы тұрақты SVG жолдары
    return s;
  }
  function clear(el) { while (el.firstChild) { el.removeChild(el.firstChild); } return el; }

  function qs(name) {
    var m = new RegExp('[?&]' + name + '=([^&#]*)').exec(location.search);
    if (!m) { return ''; }
    try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (e) { return ''; }
  }

  var mem = {};
  var store = {
    get: function (k, d) {
      try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); }
      catch (e) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : d; }
    },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { mem[k] = v; } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { delete mem[k]; } }
  };

  var ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  function rid(len) {
    var out = ''; var buf = null; len = len || 20;
    try { if (g.crypto && g.crypto.getRandomValues) { buf = new Uint8Array(len); g.crypto.getRandomValues(buf); } } catch (e) { buf = null; }
    for (var i = 0; i < len; i++) { out += ALPHA.charAt((buf ? buf[i] : Math.floor(Math.random() * 256)) % ALPHA.length); }
    return out;
  }
  function debounce(fn, ms) {
    var t = null;
    var w = function () { var a = arguments; var self = this; clearTimeout(t); t = setTimeout(function () { t = null; fn.apply(self, a); }, ms); };
    w.flush = function () { if (t) { clearTimeout(t); t = null; fn(); } };
    return w;
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(d) { d = d || new Date(); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()); }
  function hash(s) { var x = 0; for (var i = 0; i < s.length; i++) { x = ((x << 5) - x + s.charCodeAt(i)) | 0; } return Math.abs(x); }

  // Модал: Esc және артқы фонды басу арқылы жабылады; фокус диалогта қалады.
  function openModal(content, opts) {
    opts = opts || {};
    var prev = document.activeElement;
    var overlay = h('div', { class: 'overlay', role: 'presentation' });
    var dlg = h('div', { class: 'dialog' + (opts.wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', tabindex: '-1' }, content);
    if (opts.label) { dlg.setAttribute('aria-label', opts.label); }
    overlay.appendChild(dlg);
    function onKey(e) { if (e.key === 'Escape' || e.keyCode === 27) { close(); } }
    function close() {
      document.removeEventListener('keydown', onKey);
      if (overlay.parentNode) { overlay.parentNode.removeChild(overlay); }
      if (prev && prev.focus) { try { prev.focus(); } catch (e) { /* ештеңе */ } }
      if (opts.onClose) { opts.onClose(); }
    }
    overlay.addEventListener('mousedown', function (e) { if (e.target === overlay) { close(); } });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    var first = dlg.querySelector('[data-autofocus]') || dlg;
    try { first.focus(); } catch (e) { /* ештеңе */ }
    return { close: close, el: dlg };
  }
  function confirmDialog(o) {
    return new Promise(function (resolve) {
      var done = false;
      var m;
      function fin(v) { if (done) { return; } done = true; m.close(); resolve(v); }
      var kids = [
        h('h2', { text: o.title }),
        h('p', { text: o.text }),
        h('div', { class: 'row-btns' }, [
          h('button', { type: 'button', class: 'btn', 'data-autofocus': '1', text: o.cancel || 'Болдырмау', onclick: function () { fin(false); } }),
          h('button', { type: 'button', class: 'btn ' + (o.danger ? 'btn-danger' : 'btn-primary'), text: o.ok || 'Иә', onclick: function () { fin(true); } })
        ])
      ];
      m = openModal(kids, { label: o.title, onClose: function () { if (!done) { done = true; resolve(false); } } });
    });
  }
  var toastTimer = null;
  function toast(text) {
    var old = document.getElementById('kok-toast'); if (old) { old.parentNode.removeChild(old); }
    var w = h('div', { class: 'toast-wrap', id: 'kok-toast', role: 'status', 'aria-live': 'polite' }, h('div', { class: 'toast', text: text }));
    document.body.appendChild(w);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { if (w.parentNode) { w.parentNode.removeChild(w); } }, 2600);
  }
  // Келесі кадрда қосылатын "in" класы: жұмсақ пайда болу (opacity/transform).
  function enter(el) {
    el.className += ' enter';
    var raf = g.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
    raf(function () { raf(function () { el.className += ' in'; }); });
  }

  g.KokUtil = {
    h: h, icon: icon, clear: clear, qs: qs, store: store, rid: rid, debounce: debounce, fmtTime: fmtTime, hash: hash,
    openModal: openModal, confirmDialog: confirmDialog, toast: toast, enter: enter
  };
})(window);

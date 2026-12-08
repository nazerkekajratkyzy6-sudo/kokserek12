/* Төрт тапсырманың бір рет жасалатын панельдері (оқушы да, мұғалім де осыны қолданады).
 * Панельдер бір рет DOM-ға салынады, ауысу кезінде тек көрсетіледі/жасырылады — жауаптар жоғалмайды. */
(function (g) {
  'use strict';
  var C = g.KokConfig, U = g.KokUtil, h = U.h;

  function ctxBox(text, label) {
    return h('div', { class: 'ctx' }, [label ? h('span', { class: 'lab' }, [U.icon('book'), ' ' + label]) : null, text]);
  }

  // Тексеру нәтижесі көрсетілетін аймақ (aria-live)
  function msgBox() {
    var el = h('div', { class: 'msg', role: 'status', 'aria-live': 'polite', hidden: '' });
    return {
      el: el,
      show: function (kind, title, lines) {
        U.clear(el); el.className = 'msg msg-' + kind; el.removeAttribute('hidden');
        el.appendChild(h('b', { text: title }));
        if (lines && lines.length) { el.appendChild(h('ul', null, lines.map(function (l) { return h('li', { text: l }); }))); }
      },
      hide: function () { el.setAttribute('hidden', ''); }
    };
  }

  function textareaField(id, placeholder, rows, onInput) {
    return h('textarea', { class: 'field', id: id, rows: rows, placeholder: placeholder, oninput: onInput });
  }

  /* ----------------------------- 1-тапсырма ----------------------------- */
  function buildWords(t, opts) {
    var picked = []; var chipEls = {};
    var msg = msgBox();
    var pool = h('div', { class: 'chips', role: 'group', 'aria-label': 'Ассоциация сөздері' });
    var pickedBox = h('div', { class: 'picked', 'aria-live': 'polite' });
    var counter = h('div', { class: 'counter' });
    var ta = textareaField('t1-guess', t.guessPlaceholder, 4, function () { msg.hide(); opts.onInput(); });
    ta.setAttribute('aria-labelledby', 't1-guess-lab');

    function renderPicked() {
      U.clear(pickedBox);
      if (!picked.length) { pickedBox.appendChild(h('span', { class: 'picked-empty', text: t.emptyPicked })); }
      picked.forEach(function (w) {
        pickedBox.appendChild(h('button', { type: 'button', class: 'pill', 'aria-label': w + ': алып тастау', text: w, onclick: function () { toggle(w); } }));
      });
      t.words.forEach(function (w) {
        var on = picked.indexOf(w) !== -1;
        chipEls[w].className = 'chip' + (on ? ' is-on' : '');
        chipEls[w].setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      counter.textContent = 'Таңдалды: ' + picked.length + ' · кемінде ' + C.LIMITS.wordsMin;
      counter.className = 'counter' + (picked.length >= C.LIMITS.wordsMin ? ' is-ok' : '');
    }
    function toggle(w) {
      var i = picked.indexOf(w);
      if (i === -1) { picked.push(w); } else { picked.splice(i, 1); }
      msg.hide(); renderPicked(); opts.onInput();
    }
    t.words.forEach(function (w) {
      var b = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', text: w, onclick: function () { toggle(w); } });
      chipEls[w] = b; pool.appendChild(b);
    });
    renderPicked();

    var el = h('div', null, [
      ctxBox(t.context, 'Контекст:'),
      h('p', { text: t.instruction }),
      pool, pickedBox, counter,
      h('label', { class: 'lab-text', id: 't1-guess-lab', for: 't1-guess', text: t.guessLabel }), ta,
      msg.el
    ]);
    return {
      el: el, msg: msg,
      get: function () { return { words: picked.slice(), guess: ta.value }; },
      set: function (a) {
        picked = (a && Array.isArray(a.words) ? a.words : []).filter(function (w) { return t.words.indexOf(w) !== -1; });
        ta.value = (a && a.guess) || ''; renderPicked();
      },
      clear: function () { picked = []; ta.value = ''; msg.hide(); renderPicked(); },
      lock: function (on) { Array.prototype.forEach.call(el.querySelectorAll('button, textarea'), function (x) { x.disabled = on; }); },
      check: function () {
        var v = C.validate(1, this.get());
        if (v.ok) { msg.show('ok', 'Жарайсыз! ' + v.answer.words.length + ' сөз таңдалды, болжам жазылды.'); }
        else { msg.show('bad', 'Тапсырма әлі толық емес', v.errors); }
        return v;
      }
    };
  }

  /* ------------------------- 2- және 3-тапсырма ------------------------- */
  function buildMatching(t, opts) {
    var msg = msgBox(); var selects = []; var rows = []; var marks = [];
    var ta = textareaField('t' + t.id + '-text', t.textPlaceholder, 3, function () { msg.hide(); opts.onInput(); });
    ta.setAttribute('aria-labelledby', 't' + t.id + '-lab');
    var list = h('div', null, t.items.map(function (item, i) {
      var sel = h('select', { 'aria-label': item }, [h('option', { value: '', text: t.selectPlaceholder })].concat(
        t.options.map(function (o) { return h('option', { value: o, text: o }); })));
      sel.addEventListener('change', function () { clearMarks(); msg.hide(); opts.onInput(); });
      var mark = h('span', { class: 'mark', 'aria-hidden': 'true' });
      var row = h('div', { class: 'pair' }, [h('span', { class: 'stmt', text: item }), sel, mark]);
      selects.push(sel); rows.push(row); marks.push(mark);
      return row;
    }));
    function clearMarks() { rows.forEach(function (r, i) { r.className = 'pair'; marks[i].textContent = ''; }); }
    function cats() { return selects.map(function (s) { return s.value; }); }

    var el = h('div', null, [
      ctxBox(t.context),
      t.instruction ? h('p', { text: t.instruction }) : null,
      list,
      h('label', { class: 'lab-text', id: 't' + t.id + '-lab', for: 't' + t.id + '-text', text: t.textLabel }), ta,
      msg.el
    ]);
    return {
      el: el, msg: msg,
      get: function () { return t.id === 2 ? { cats: cats(), idea: ta.value } : { parts: cats(), explain: ta.value }; },
      set: function (a) {
        var arr = a && (a.cats || a.parts) || [];
        selects.forEach(function (s, i) { s.value = t.options.indexOf(arr[i]) !== -1 ? arr[i] : ''; });
        ta.value = a ? (t.id === 2 ? a.idea : a.explain) || '' : ''; clearMarks();
      },
      clear: function () { selects.forEach(function (s) { s.value = ''; }); ta.value = ''; clearMarks(); msg.hide(); },
      lock: function (on) { selects.concat([ta]).forEach(function (x) { x.disabled = on; }); },
      check: function () {
        var v = C.validate(t.id, this.get());
        var chosen = cats(); var complete = chosen.every(function (c) { return !!c; });
        clearMarks();
        var prelim = !t.keyConfirmed ? ' (алдын ала кілт бойынша)' : '';
        if (complete) {
          var okN = 0;
          chosen.forEach(function (c, i) {
            var good = c === t.key[i]; if (good) { okN++; }
            rows[i].className = 'pair ' + (good ? 'is-ok' : 'is-bad');
            marks[i].textContent = good ? '✓' : '✕';
          });
          var all = okN === t.items.length;
          var head = (all ? 'Керемет! Барлық сәйкестендіру дұрыс: ' : 'Дұрыс сәйкестендіру: ') + okN + ' / ' + t.items.length + prelim;
          if (v.ok) { msg.show(all ? 'ok' : 'warn', head, all ? [] : ['Қате белгіленген жолдарды қайта қарап шығыңыз.']); }
          else { msg.show('bad', head, v.errors); }
        } else { msg.show('bad', 'Тапсырма әлі толық емес', v.errors); }
        return v;
      }
    };
  }

  /* ----------------------------- 4-тапсырма ----------------------------- */
  function buildMonolog(t, opts) {
    var msg = msgBox();
    var counter = h('div', { class: 'counter', 'aria-live': 'polite' });
    var warnLine = h('div', { class: 'counter is-warn', hidden: '' });
    var ta = textareaField('t4-text', t.textPlaceholder, 9, function () { upd(); msg.hide(); opts.onInput(); });
    ta.setAttribute('aria-label', t.instruction);
    var boxes = t.selfItems.map(function (label) {
      var cb = h('input', { type: 'checkbox' });
      cb.addEventListener('change', function () { msg.hide(); opts.onInput(); });
      return { cb: cb, row: h('label', { class: 'check' }, [cb, h('span', { text: label })]) };
    });
    function upd() {
      var n = C.countWords(ta.value);
      counter.textContent = n + ' / ' + C.LIMITS.monologMax + ' сөз';
      var bad = n > 0 && (n < C.LIMITS.monologMin || n > C.LIMITS.monologMax);
      counter.className = 'counter' + (n >= C.LIMITS.monologMin && n <= C.LIMITS.monologMax ? ' is-ok' : '');
      if (bad) { warnLine.textContent = 'Көлем ' + C.LIMITS.monologMin + '–' + C.LIMITS.monologMax + ' сөз аралығында болуы керек.'; warnLine.removeAttribute('hidden'); }
      else { warnLine.setAttribute('hidden', ''); }
    }
    upd();
    var el = h('div', null, [
      ctxBox(t.context),
      h('div', { class: 'wolf-row' }, [
        h('img', { src: '/img/wolf-avatar.svg', width: '56', height: '56', alt: '' }),
        h('em', { text: t.instruction })
      ]),
      ta, counter, warnLine,
      h('div', { class: 'self', role: 'group', 'aria-label': t.selfTitle }, [h('b', { text: t.selfTitle })].concat(boxes.map(function (b) { return b.row; }))),
      msg.el
    ]);
    return {
      el: el, msg: msg,
      get: function () { return { text: ta.value, checks: boxes.map(function (b) { return b.cb.checked; }) }; },
      set: function (a) {
        ta.value = (a && a.text) || '';
        boxes.forEach(function (b, i) { b.cb.checked = !!(a && a.checks && a.checks[i]); });
        upd();
      },
      clear: function () { ta.value = ''; boxes.forEach(function (b) { b.cb.checked = false; }); msg.hide(); upd(); },
      lock: function (on) { ta.disabled = on; boxes.forEach(function (b) { b.cb.disabled = on; }); },
      check: function () {
        var v = C.validate(4, this.get());
        var n = C.countWords(ta.value);
        if (!v.ok) { msg.show('bad', 'Тапсырма әлі толық емес', v.errors); }
        else if (v.warnings.length) { msg.show('warn', 'Монолог жазылған: ' + n + ' сөз', v.warnings); }
        else { msg.show('ok', 'Монолог көлемі сәйкес: ' + n + ' сөз.'); }
        return v;
      }
    };
  }

  // opts.onInput(taskId) — кез келген өзгерісте шақырылады
  function build(opts) {
    var panels = C.TASKS.map(function (t) {
      var po = { onInput: function () { if (opts.onInput) { opts.onInput(t.id); } } };
      var p = t.id === 1 ? buildWords(t, po) : (t.id === 4 ? buildMonolog(t, po) : buildMatching(t, po));
      p.task = t;
      p.wrap = h('section', { class: 'panel', id: 'panel-' + t.id, 'aria-label': t.title }, p.el);
      return p;
    });
    return {
      panels: panels,
      el: function (i) { return panels[i].wrap; },
      p: function (taskId) { return panels[taskId - 1]; }
    };
  }

  g.KokTasks = { build: build };
})(window);

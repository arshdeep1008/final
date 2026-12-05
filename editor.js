/* Small dependency-free Java editor: line numbers, syntax colours, auto-indent, brackets, Tab. */
(function () {
  'use strict';
  var KW = ('abstract assert boolean break byte case catch char class const continue default do double else enum extends final ' +
    'finally float for if implements import instanceof int interface long native new package private protected public return ' +
    'short static super switch synchronized this throw throws try void volatile while var record').split(' ');
  var KWSET = {}; KW.forEach(function (k) { KWSET[k] = 1; });
  var LIT = { 'true': 1, 'false': 1, 'null': 1 };
  var TOKEN = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(\b\d[\d_]*(?:\.\d+)?[LlFfDd]?\b)|(@\w+)|(\b[A-Za-z_$][\w$]*\b)/g;

  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function highlight(src) {
    var out = '', last = 0, m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(src))) {
      out += esc(src.slice(last, m.index));
      var t = m[0], cls = null;
      if (m[1]) cls = 'c'; else if (m[2]) cls = 's'; else if (m[3]) cls = 'n'; else if (m[4]) cls = 'a';
      else if (KWSET[t]) cls = 'k'; else if (LIT[t]) cls = 'n';
      else if (/^[A-Z]/.test(t)) cls = 't';
      out += cls ? '<span class="tk-' + cls + '">' + esc(t) + '</span>' : esc(t);
      last = m.index + t.length;
      if (m[0].length === 0) TOKEN.lastIndex++;
    }
    return out + esc(src.slice(last));
  }

  function Editor(root, opts) {
    opts = opts || {};
    root.classList.add('ed');
    root.innerHTML = '<div class="ed-gutter" aria-hidden="true"></div><div class="ed-body">' +
      '<pre class="ed-hl" aria-hidden="true"><code></code></pre>' +
      '<textarea class="ed-ta" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" ' +
      'aria-label="Java code editor" wrap="off"></textarea></div>';
    var gut = root.querySelector('.ed-gutter'), pre = root.querySelector('.ed-hl'),
        code = pre.firstChild, ta = root.querySelector('textarea');
    var lines = 0;

    function paint() {
      var v = ta.value;
      code.innerHTML = highlight(v) + '\n';
      var n = v.split('\n').length;
      if (n !== lines) {
        lines = n; var g = '';
        for (var i = 1; i <= n; i++) g += i + '\n';
        gut.textContent = g;
      }
      syncScroll();
    }
    function syncScroll() {
      pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; gut.scrollTop = ta.scrollTop;
    }
    function changed() { paint(); if (opts.onChange) opts.onChange(ta.value); }

    function insert(text) {
      ta.focus();
      var ok = false;
      try { ok = document.execCommand('insertText', false, text); } catch (e) {}
      if (!ok) {
        var s = ta.selectionStart, e2 = ta.selectionEnd;
        ta.value = ta.value.slice(0, s) + text + ta.value.slice(e2);
        ta.selectionStart = ta.selectionEnd = s + text.length;
        changed();
      }
    }
    function lineStart(v, i) { return v.lastIndexOf('\n', i - 1) + 1; }

    var PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"' };
    ta.addEventListener('keydown', function (e) {
      var v = ta.value, s = ta.selectionStart, en = ta.selectionEnd;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault(); if (opts.onRun) opts.onRun(e.shiftKey ? 'tests' : 'run'); return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        if (s !== en && v.slice(s, en).indexOf('\n') !== -1 || e.shiftKey) {
          var a = lineStart(v, s), block = v.slice(a, en), res;
          if (e.shiftKey) res = block.replace(/^( {1,4}|\t)/gm, ''); else res = block.replace(/^/gm, '    ');
          ta.setSelectionRange(a, en);
          insert(res);
          ta.setSelectionRange(a, a + res.length);
        } else insert('    ');
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        var ls = lineStart(v, s), line = v.slice(ls, s), ind = (line.match(/^[ \t]*/) || [''])[0];
        var before = v.slice(0, s).trimEnd().slice(-1), after = v.charAt(en);
        e.preventDefault();
        if (before === '{' && after === '}') {
          insert('\n' + ind + '    \n' + ind);
          var p = s + 1 + ind.length + 4; ta.setSelectionRange(p, p);
        } else insert('\n' + ind + (/\{\s*$/.test(line) ? '    ' : ''));
        return;
      }
      if (e.key === '}' && s === en) {
        var ls2 = lineStart(v, s), seg = v.slice(ls2, s);
        if (v.charAt(s) === '}') { e.preventDefault(); ta.setSelectionRange(s + 1, s + 1); return; }
        if (/^ {4,}$/.test(seg) || /^\t$/.test(seg)) {
          e.preventDefault(); ta.setSelectionRange(s - 4 >= ls2 ? s - 4 : ls2, s); insert('}'); return;
        }
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (PAIRS[e.key] && s === en) {
          var nx = v.charAt(s);
          if (e.key === '"') {
            if (nx === '"') { e.preventDefault(); ta.setSelectionRange(s + 1, s + 1); return; }
            if (/\w/.test(v.charAt(s - 1))) return;
          } else if (nx && /\w/.test(nx)) return;
          e.preventDefault(); insert(e.key + PAIRS[e.key]); ta.setSelectionRange(s + 1, s + 1); return;
        }
        if ((e.key === ')' || e.key === ']') && s === en && v.charAt(s) === e.key) {
          e.preventDefault(); ta.setSelectionRange(s + 1, s + 1); return;
        }
        if (e.key === 'Backspace' && s === en && s > 0 && PAIRS[v.charAt(s - 1)] === v.charAt(s)) {
          e.preventDefault(); ta.setSelectionRange(s - 1, s + 1); insert(''); return;
        }
      }
    });
    ta.addEventListener('input', changed);
    ta.addEventListener('scroll', syncScroll);

    var api = {
      get value() { return ta.value; },
      set value(v) { ta.value = v; paint(); },
      focus: function () { ta.focus(); },
      setReadOnly: function (b) { ta.readOnly = !!b; },
      goToLine: function (n) {
        var idx = 0, ls = ta.value.split('\n');
        for (var i = 0; i < n - 1 && i < ls.length; i++) idx += ls[i].length + 1;
        ta.focus(); ta.setSelectionRange(idx, idx + (ls[n - 1] || '').length);
        var lh = parseFloat(getComputedStyle(ta).lineHeight) || 20;
        ta.scrollTop = Math.max(0, (n - 4) * lh); syncScroll();
      }
    };
    paint();
    return api;
  }
  window.Editor = Editor;
  window.hlJava = highlight;
})();

(function () {
  'use strict';
  var QB = window.QB, Q = QB.questions, byNum = {};
  Q.forEach(function (q) { byNum[q.num] = q; });
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  var app = $('#app');

  /* ---------------- storage ---------------- */
  var KEY = 'jpb.v1', memStore = null;
  function loadStore() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return memStore || {}; } }
  var S = loadStore();
  ['code', 'status', 'mark', 'peek'].forEach(function (k) { S[k] = S[k] || {}; });
  S.hist = S.hist || [];
  var saveT;
  function save(now) {
    clearTimeout(saveT);
    var go = function () { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { memStore = S; } };
    if (now) go(); else saveT = setTimeout(go, 400);
  }
  window.addEventListener('beforeunload', function () { save(true); });

  var STARTER = 'import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        \n    }\n}\n';

  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }
  function solvedCount() { return Q.filter(function (q) { return S.status[q.num] === 'solved'; }).length; }
  function statusOf(n) { return S.status[n] || ''; }
  function updateTop() { $('#topProg').textContent = solvedCount() + ' / ' + Q.length + ' solved'; }

  /* theme */
  function setTheme(t) { document.documentElement.dataset.theme = t; S.theme = t; save(true); }
  $('#themeBtn').addEventListener('click', function () {
    setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  });

  /* engine pill */
  Runner.onStatus(function (s) {
    var el = $('#engine'); el.dataset.state = s.state; $('span', el).textContent = s.text;
  });
  (window.requestIdleCallback || function (f) { setTimeout(f, 400); })(function () { Runner.warmUp(); });

  /* ---------------- helpers ---------------- */
  function norm(s) {
    return String(s).replace(/\r/g, '').split('\n').map(function (l) { return l.replace(/\s+$/, ''); }).join('\n').replace(/^\n+|\n+$/g, '');
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec));
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function topicStats(topic) {
    var qs = Q.filter(function (q) { return q.topic === topic; });
    return { qs: qs, solved: qs.filter(function (q) { return statusOf(q.num) === 'solved'; }).length };
  }
  function nextUnsolved(from) {
    var order = Q.slice(); var start = from ? Q.indexOf(byNum[from]) + 1 : 0;
    order = order.slice(start).concat(order.slice(0, start));
    return order.filter(function (q) { return statusOf(q.num) !== 'solved'; })[0];
  }
  function chipClass(n) { return 'qchip ' + statusOf(n) + (S.mark[n] ? ' mark' : ''); }

  /* ---------------- router ---------------- */
  var examTimer = null;
  function route() {
    clearInterval(examTimer);
    var parts = location.hash.replace(/^#\/?/, '').split('/');
    var page = parts[0] || 'home';
    $$('.nav a').forEach(function (a) {
      var on = a.dataset.nav === page || (page === 'q' && a.dataset.nav === 'home');
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var ex = $('.nav a[data-nav="exam"]');
    ex.textContent = S.exam && !S.exam.finished ? 'Mock exam ●' : 'Mock exam';
    updateTop();
    document.title = 'Java Practice Question Bank';
    window.scrollTo(0, 0);
    if (page === 'q' && byNum[+parts[1]]) practiceView(+parts[1]);
    else if (page === 'exam') examView();
    else if (page === 'revise') reviseView();
    else homeView();
  }
  window.addEventListener('hashchange', route);

  /* ---------------- home ---------------- */
  var homeFilter = 'all', homeSearch = '';
  function homeView() {
    var solved = solvedCount(), pct = Math.round(solved / Q.length * 100);
    var cont = S.last && byNum[S.last] ? byNum[S.last] : null;
    var rnd = nextUnsolved();
    app.innerHTML =
      '<div class="page">' +
      '<div class="hero"><div><h1>Practise Java the way the exam asks it.</h1>' +
      '<p>' + Q.length + ' coding questions across ' + QB.topics.length + ' topics. Write code, run it in the browser, and check it against the sample and extra test cases. Every question has hints and a worked solution.</p></div>' +
      '<div class="ring" style="--p:' + pct + '"><div><span><b>' + solved + '</b><small>of ' + Q.length + ' solved</small></span></div></div></div>' +
      '<div class="actions">' +
      (cont ? '<a class="card action" href="#/q/' + cont.num + '"><b>Continue Q' + cont.num + '</b><span>' + esc(cont.title) + '</span></a>' : '') +
      (rnd ? '<a class="card action" href="#/q/' + rnd.num + '"><b>Next unsolved</b><span>Q' + rnd.num + ' · ' + esc(rnd.title) + '</span></a>' : '<div class="card action"><b>All solved 🎉</b><span>Try a mock exam to test yourself under time.</span></div>') +
      '<a class="card action" href="#/exam"><b>' + (S.exam && !S.exam.finished ? 'Resume mock exam' : 'Mock exam') + '</b><span>Timed paper, random questions, no solutions.</span></a>' +
      '<a class="card action" href="#/revise"><b>Revise</b><span>Marked questions, weak spots, cheat sheet.</span></a>' +
      '</div>' +
      '<div class="toolbar"><input class="search" id="hs" type="search" placeholder="Search questions, topics or concepts…   ( press / )" value="' + esc(homeSearch) + '" aria-label="Search questions">' +
      '<div class="seg" role="group" aria-label="Filter">' +
      [['all', 'All'], ['todo', 'Unsolved'], ['done', 'Solved'], ['mark', '★ Marked']].map(function (f) {
        return '<button data-f="' + f[0] + '" aria-pressed="' + (homeFilter === f[0]) + '">' + f[1] + '</button>';
      }).join('') + '</div></div>' +
      '<p class="legend"><span class="l-s">Solved</span><span class="l-t">Attempted</span><span>Not started</span></p>' +
      '<div class="topics" id="topics"></div></div>';
    var draw = function () {
      var term = homeSearch.trim().toLowerCase(), html = '';
      QB.topics.forEach(function (t) {
        var st = topicStats(t);
        var list = st.qs.filter(function (q) {
          if (homeFilter === 'todo' && statusOf(q.num) === 'solved') return false;
          if (homeFilter === 'done' && statusOf(q.num) !== 'solved') return false;
          if (homeFilter === 'mark' && !S.mark[q.num]) return false;
          if (term && (q.title + ' ' + q.topic + ' ' + q.concept + ' Q' + q.num).toLowerCase().indexOf(term) < 0) return false;
          return true;
        });
        if (!list.length) return;
        var first = st.qs.filter(function (q) { return statusOf(q.num) !== 'solved'; })[0] || st.qs[0];
        html += '<section class="card topic"><h3>' + esc(t) + '</h3>' +
          '<div class="muted" style="font-size:13px">' + st.solved + ' / ' + st.qs.length + ' solved</div>' +
          '<div class="bar"><i style="width:' + Math.round(st.solved / st.qs.length * 100) + '%"></i></div>' +
          '<div class="qchips">' + list.map(function (q) {
            return '<a class="' + chipClass(q.num) + '" href="#/q/' + q.num + '" title="' + esc(q.title) + '">Q' + q.num + '</a>';
          }).join('') + '</div>' +
          '<div style="margin-top:12px"><a class="btn sm" href="#/q/' + first.num + '">' + (st.solved ? 'Continue topic' : 'Start topic') + ' →</a></div></section>';
      });
      $('#topics').innerHTML = html || '<p class="empty">No questions match.</p>';
    };
    draw();
    $('#hs').addEventListener('input', function (e) { homeSearch = e.target.value; draw(); });
    $$('.seg button', app).forEach(function (b) {
      b.addEventListener('click', function () {
        homeFilter = b.dataset.f; $$('.seg button', app).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); draw();
      });
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && !/input|textarea/i.test((document.activeElement || {}).tagName || '')) {
      var s = $('#hs') || $('#sq'); if (s) { e.preventDefault(); s.focus(); }
    }
  });

  /* ---------------- practice ---------------- */
  function practiceView(num) {
    var q = byNum[num];
    S.last = num; save();
    document.title = 'Q' + num + ' · ' + q.title + ' · Java Practice';
    app.innerHTML = '<div class="shell"><aside class="side collapsed" id="side">' +
      '<input class="search" id="sq" type="search" placeholder="Search…" aria-label="Search questions">' +
      '<div class="side-list" id="sideList"></div></aside><div id="ws" style="min-width:0;min-height:0;display:flex;flex-direction:column"></div></div>';
    var fill = function () {
      var term = $('#sq').value.trim().toLowerCase(), html = '';
      QB.topics.forEach(function (t) {
        var st = topicStats(t);
        var list = st.qs.filter(function (x) { return !term || (x.title + ' ' + x.concept + ' Q' + x.num + ' ' + t).toLowerCase().indexOf(term) >= 0; });
        if (!list.length) return;
        var open = term || st.qs.indexOf(q) >= 0;
        html += '<details' + (open ? ' open' : '') + '><summary><span>' + esc(t) + '</span><small>' + st.solved + '/' + st.qs.length + '</small></summary>' +
          list.map(function (x) {
            return '<a class="qitem" href="#/q/' + x.num + '"' + (x.num === num ? ' aria-current="true"' : '') + '><span class="dot ' + statusOf(x.num) + '"></span><span class="n">Q' + x.num + '</span><span class="t">' + esc(x.title) + '</span>' + (S.mark[x.num] ? '<span title="Marked">★</span>' : '') + '</a>';
          }).join('') + '</details>';
      });
      $('#sideList').innerHTML = html || '<p class="empty">No match</p>';
    };
    fill(); $('#sq').addEventListener('input', fill);
    var cur = $('.qitem[aria-current="true"]'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
    workspace($('#ws'), q, {
      exam: false,
      getCode: function (n) { return S.code[n] != null ? S.code[n] : STARTER; },
      setCode: function (n, v) { S.code[n] = v; save(); },
      onTests: function (n, p, t) {
        var prev = S.status[n];
        if (p === t) { S.status[n] = 'solved'; if (prev !== 'solved') toast('✓ Solved! All ' + t + ' tests passed.'); }
        else if (prev !== 'solved') S.status[n] = 'tried';
        save(true); updateTop(); fill();
      },
      onRan: function (n) { if (!S.status[n] && S.code[n] != null && S.code[n] !== STARTER) { S.status[n] = 'tried'; save(); fill(); } },
      onMark: function () { fill(); },
      toggleSide: function () { $('#side').classList.toggle('collapsed'); }
    });
  }

  function workspace(root, q, ctx) {
    var tests = q.tests, st = { tab: 'problem', ctab: 'input', hint: 0, busy: false };
    var prev = Q[Q.indexOf(q) - 1], next = Q[Q.indexOf(q) + 1];
    var exam = ctx.exam;
    root.innerHTML =
      '<div class="mobile-switch"><div class="seg" id="mv">' +
      (exam ? '' : '<button id="sideBtn" aria-pressed="false">☰ Questions</button>') +
      '<button data-v="problem" aria-pressed="true">Problem</button><button data-v="code" aria-pressed="false">Code</button></div></div>' +
      '<div class="work" id="work" data-view="problem" style="flex:1;min-height:0">' +
      '<section class="pane problem" id="probPane"></section>' +
      '<section class="pane coding">' +
      '<div class="coding-top">' +
      '<button class="btn primary" id="runBtn" title="Ctrl/⌘ + Enter">▶ Run</button>' +
      '<button class="btn" id="testBtn" title="Ctrl/⌘ + Shift + Enter">✓ Run all tests (' + tests.length + ')</button>' +
      '<button class="btn ghost sm" id="resetBtn">Reset</button>' +
      (exam ? '' : '<button class="btn ghost sm" id="markBtn"></button>') +
      '<span class="muted" id="runState" style="font-size:12px;margin-left:auto"></span></div>' +
      '<div id="edRoot"></div>' +
      '<div class="console"><div class="tabs" role="tablist" id="ctabs">' +
      '<button role="tab" data-c="input" aria-selected="true">Input</button>' +
      '<button role="tab" data-c="output" aria-selected="false">Output</button>' +
      '<button role="tab" data-c="tests" aria-selected="false">Tests</button></div>' +
      '<div class="console-body" id="cbody"></div></div></section></div>';

    var ed = Editor($('#edRoot'), {
      onChange: function (v) { ctx.setCode(q.num, v); },
      onRun: function (mode) { if (mode === 'tests') runTests(); else runOnce(); }
    });
    ed.value = ctx.getCode(q.num);
    var stdin = tests[0] ? tests[0].input : '';
    var lastOut = '<div class="empty">Press <b>Run</b> to execute your program with the input you typed.</div>';
    var lastTests = '<div class="empty">Press <b>Run all tests</b> to check your code against ' + tests.length + ' test case' + (tests.length > 1 ? 's' : '') + '.</div>';

    /* problem pane */
    function sample(t, i) {
      return '<div class="sample"><div class="io"><div><label>' + esc(t.kind) + ' input <button class="linkish" data-use="' + i + '">use as input</button></label><pre class="box">' + esc(t.input || '(empty)') + '</pre></div>' +
        '<div><label>Expected output</label><pre class="box">' + esc(t.output) + '</pre></div></div></div>';
    }
    function problemTab() {
      var samples = tests.filter(function (t) { return t.kind === 'Sample'; }), extras = tests.filter(function (t) { return t.kind !== 'Sample'; });
      var h = '<div class="sec"><div class="prose">' + esc(q.problem) + '</div></div>';
      if (q.input) h += '<div class="sec"><h4>Input format</h4><div class="prose">' + esc(q.input) + '</div></div>';
      if (q.output) h += '<div class="sec"><h4>Output format</h4><div class="prose">' + esc(q.output) + '</div></div>';
      if (q.constraints.length) h += '<div class="sec"><h4>Constraints</h4><ul>' + q.constraints.map(function (c) { return '<li class="mono" style="font-size:13px">' + esc(c) + '</li>'; }).join('') + '</ul></div>';
      h += '<div class="sec"><h4>Examples</h4>' + samples.map(function (t) { return sample(t, tests.indexOf(t)); }).join('') + '</div>';
      if (extras.length) h += '<details class="sec"><summary style="cursor:pointer;font-weight:600">More test cases (' + extras.length + ')</summary><div style="margin-top:10px">' + extras.map(function (t) { return sample(t, tests.indexOf(t)); }).join('') + '</div></details>';
      h += '<p class="muted" style="font-size:13px">Keep the class name <b class="mono">Main</b> and match the output format exactly, including spaces and decimal places.</p>';
      return h;
    }
    function hintsTab() {
      if (exam) return '';
      var hints = [];
      var plan = (q.concept ? '<p style="margin:0 0 6px"><b>Concept:</b> ' + esc(q.concept) + '</p>' : '<p style="margin:0 0 6px"><b>Topic:</b> ' + esc(q.topic) + '</p>');
      plan += q.algo.length ? '<ul>' + q.algo.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' : '<p style="margin:0">Re-read the input and output format, then write the steps in plain English before coding.</p>';
      hints.push(['Hint 1 · Plan', plan]);
      hints.push(['Hint 2 · Key ideas', '<ul>' + q.expl.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>']);
      var h = '<p class="muted">Reveal hints one at a time. Try after each before opening the solution.</p>';
      for (var i = 0; i < st.hint && i < hints.length; i++) h += '<div class="hint"><b>' + hints[i][0] + '</b>' + hints[i][1] + '</div>';
      if (st.hint < hints.length) h += '<button class="btn" id="moreHint">Reveal hint ' + (st.hint + 1) + '</button>';
      else h += '<p class="muted">No more hints. The next step is the <button class="linkish" data-goto="solution">worked solution</button>.</p>';
      return h;
    }
    function solutionTab() {
      if (exam) return '';
      if (!S.peek[q.num]) {
        return '<div class="lock"><p>Try the question first. Looking at the solution is recorded in your progress so you can come back to it.</p><button class="btn primary" id="reveal">Show solution</button></div>';
      }
      return '<div class="sec"><div class="row spread"><h4 style="margin:0">Solution</h4><span class="row"><button class="btn sm" id="copySol">Copy</button><button class="btn sm" id="loadSol">Load into editor</button></span></div>' +
        '<pre class="box" style="margin-top:8px"><code>' + window.hlJava(q.solution) + '</code></pre></div>' +
        '<div class="sec"><h4>Explanation' + (q.explAdded ? ' <span class="chip">added to this bank</span>' : '') + '</h4>' +
        (q.expl.length ? '<ul>' + q.expl.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' : '<p class="muted">No explanation provided.</p>') + '</div>';
    }
    function renderProblem() {
      var s = statusOf(q.num);
      var h = '<div class="qhead"><div class="row"><span class="qno">Q' + q.num + '</span><span class="chip">' + esc(q.topic) + '</span>' +
        (q.concept ? '<span class="chip accent">' + esc(q.concept) + '</span>' : '') +
        (!exam && s === 'solved' ? '<span class="chip ok">Solved' + (S.peek[q.num] ? ' · solution viewed' : '') + '</span>' : '') +
        (!exam && s === 'tried' ? '<span class="chip warn">Attempted</span>' : '') + '</div><h2>' + esc(q.title) + '</h2></div>';
      if (!exam) {
        h += '<div class="tabs" role="tablist">' + [['problem', 'Problem'], ['hints', 'Hints'], ['solution', 'Solution']].map(function (t) {
          return '<button role="tab" data-t="' + t[0] + '" aria-selected="' + (st.tab === t[0]) + '">' + t[1] + '</button>';
        }).join('') + '</div>';
      } else h += '<div style="height:10px"></div>';
      h += st.tab === 'problem' || exam ? problemTab() : st.tab === 'hints' ? hintsTab() : solutionTab();
      if (!exam) h += '<div class="qnav">' + (prev ? '<a class="btn" href="#/q/' + prev.num + '">← Q' + prev.num + '</a>' : '<span></span>') + (next ? '<a class="btn" href="#/q/' + next.num + '">Q' + next.num + ' →</a>' : '<span></span>') + '</div>';
      $('#probPane').innerHTML = h;
      bindProblem();
    }
    function bindProblem() {
      var pp = $('#probPane');
      $$('[data-t]', pp).forEach(function (b) { b.addEventListener('click', function () { st.tab = b.dataset.t; renderProblem(); }); });
      $$('[data-goto]', pp).forEach(function (b) { b.addEventListener('click', function () { st.tab = b.dataset.goto; renderProblem(); }); });
      $$('[data-use]', pp).forEach(function (b) {
        b.addEventListener('click', function () {
          stdin = tests[+b.dataset.use].input; setC('input'); toast('Input copied to the Input tab');
          if (window.innerWidth <= 900) setView('code');
        });
      });
      var mh = $('#moreHint', pp); if (mh) mh.addEventListener('click', function () { st.hint++; renderProblem(); });
      var rv = $('#reveal', pp); if (rv) rv.addEventListener('click', function () { S.peek[q.num] = true; save(true); renderProblem(); });
      var cp = $('#copySol', pp); if (cp) cp.addEventListener('click', function () {
        (navigator.clipboard ? navigator.clipboard.writeText(q.solution) : Promise.reject()).then(function () { toast('Solution copied'); }, function () { toast('Could not copy'); });
      });
      var ls = $('#loadSol', pp); if (ls) ls.addEventListener('click', function () {
        if (confirm('Replace the code in the editor with the solution?')) { ed.value = q.solution; ctx.setCode(q.num, q.solution); toast('Solution loaded'); }
      });
    }

    /* console */
    function setC(c) {
      st.ctab = c;
      $$('#ctabs button').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.c === c); });
      var body = $('#cbody');
      if (c === 'input') {
        body.innerHTML = '<textarea class="stdin" id="stdin" spellcheck="false" aria-label="Program input (stdin)" placeholder="Type the program input here"></textarea>';
        var ta = $('#stdin'); ta.value = stdin;
        ta.addEventListener('input', function () { stdin = ta.value; });
        ta.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runOnce(); } });
      } else if (c === 'output') { body.innerHTML = lastOut; bindErr(); }
      else { body.innerHTML = lastTests; }
    }
    $$('#ctabs button').forEach(function (b) { b.addEventListener('click', function () { setC(b.dataset.c); }); });
    function bindErr() { $$('.err-line', $('#cbody')).forEach(function (e) { e.addEventListener('click', function () { ed.goToLine(+e.dataset.line); }); }); }
    function setBusy(b, msg) {
      st.busy = b; $('#runBtn').disabled = b; $('#testBtn').disabled = b;
      $('#runState').innerHTML = b ? '<span class="spin"></span> ' + esc(msg || 'Running…') : '';
    }
    function engineName(e) { return e === 'browser' ? 'in-browser Java' : 'online compiler'; }
    function errBox(text) {
      return '<pre class="out err">' + esc(text).replace(/(Main\.java:)(\d+)(:)/g, '<span class="err-line" data-line="$2">$1$2$3</span>') + '</pre>';
    }

    function runOnce() {
      if (st.busy) return;
      var code = ed.value;
      if (!code.trim()) { toast('Write some code first'); return; }
      setC('output'); lastOut = '<div class="empty"><span class="spin"></span> Compiling and running…</div>'; $('#cbody').innerHTML = lastOut;
      setBusy(true, 'Compiling…');
      var inp = stdin.replace(/\r/g, ''); if (inp && !/\n$/.test(inp)) inp += '\n';
      Runner.run(code, [inp]).then(function (res) {
        if (res.compileError) {
          lastOut = '<div class="runmeta"><span class="chip bad">Compilation error</span></div>' + errBox(res.compileError);
        } else {
          var r = res.results[0], h = '<div class="runmeta">' + (r.timedOut ? '<span class="chip bad">Timed out</span> ' : '') + (r.ms != null ? r.ms + ' ms · ' : '') + engineName(res.engine) + '</div>';
          if (r.timedOut) h += '<pre class="out err">Your program ran for more than a few seconds and was stopped. Check for an infinite loop or a Scanner waiting for more input than you gave it.</pre>';
          if (r.stdout) h += '<pre class="out">' + esc(r.stdout) + '</pre>';
          if (r.stderr) h += errBox(r.stderr);
          if (!r.stdout && !r.stderr && !r.timedOut) h += '<div class="muted">(no output)</div>';
          lastOut = h;
        }
        ctx.onRan && ctx.onRan(q.num);
      }).catch(function (e) {
        lastOut = '<pre class="out err">' + esc(e.message || e) + '</pre>';
      }).then(function () { setBusy(false); if (st.ctab === 'output') { $('#cbody').innerHTML = lastOut; bindErr(); } });
    }

    function compare(t, r) {
      if (r.timedOut) return { pass: false, why: 'Timed out' };
      var got = norm(r.stdout), exp = norm(t.output);
      if (got === exp && !r.stderr) return { pass: true };
      if (got === exp) return { pass: false, why: 'Runtime exception' };
      var why = 'Wrong answer';
      if (got.replace(/\s+/g, '') === exp.replace(/\s+/g, '')) why = 'Only spacing / line breaks differ';
      else if (got.toLowerCase() === exp.toLowerCase()) why = 'Capitalisation differs';
      else if (r.stderr) why = 'Runtime exception';
      return { pass: false, why: why };
    }
    function lines(actual, expected) {
      var a = actual.split('\n'), e = expected.split('\n'), idx = -1;
      for (var i = 0; i < Math.max(a.length, e.length); i++) if ((a[i] || '') !== (e[i] || '')) { idx = i; break; }
      return a.map(function (l, i) { return '<span class="ln' + (i === idx ? ' diff' : '') + '">' + esc(l || ' ') + '</span>'; }).join('') + (idx >= a.length ? '<span class="ln diff"> </span>' : '');
    }
    function testsHTML(results) {
      var pass = results.filter(function (x) { return x.c.pass; }).length;
      var h = '<div class="summary ' + (pass === results.length ? 'ok' : 'bad') + '">' + (pass === results.length ? '✓ All ' + results.length + ' tests passed' : pass + ' / ' + results.length + ' tests passed') + '</div>';
      results.forEach(function (x, i) {
        h += '<details class="tcase"' + (x.c.pass ? '' : ' open') + '><summary><span>' + esc(x.t.kind) + ' ' + (i + 1) + '</span><span class="muted" style="font-weight:400">' + (x.r.ms != null ? x.r.ms + ' ms' : '') + '</span>' +
          '<span class="st chip ' + (x.c.pass ? 'ok' : 'bad') + '">' + (x.c.pass ? 'Passed' : esc(x.c.why)) + '</span></summary><div class="detail">' +
          '<div><label>Input</label><pre class="box">' + esc(x.t.input || '(empty)') + '</pre></div>' +
          '<div><label>Expected output</label><pre class="box">' + esc(x.t.output) + '</pre></div>' +
          (x.c.pass ? '' : '<div><label>Your output</label><pre class="box">' + (norm(x.r.stdout) ? lines(norm(x.r.stdout), norm(x.t.output)) : '<span class="muted">(no output)</span>') + '</pre>' +
            (x.r.stderr ? errBox(x.r.stderr) : '') + '</div>') + '</div></details>';
      });
      return h;
    }
    function runTests(done) {
      if (st.busy) return;
      var code = ed.value;
      if (!code.trim()) { toast('Write some code first'); return; }
      setC('tests'); lastTests = '<div class="empty"><span class="spin"></span> Compiling and running ' + tests.length + ' tests…</div>'; $('#cbody').innerHTML = lastTests;
      setBusy(true, 'Running tests…');
      var inputs = tests.map(function (t) { var s = t.input.replace(/\r/g, ''); return s && !/\n$/.test(s) ? s + '\n' : s; });
      Runner.run(code, inputs).then(function (res) {
        if (res.compileError) {
          lastTests = '<div class="summary bad">Compilation error</div>' + errBox(res.compileError);
          ctx.onTests && ctx.onTests(q.num, 0, tests.length);
        } else {
          var rs = tests.map(function (t, i) { var r = res.results[i] || { stdout: '', stderr: '', timedOut: true }; return { t: t, r: r, c: compare(t, r) }; });
          lastTests = testsHTML(rs);
          var p = rs.filter(function (x) { return x.c.pass; }).length;
          ctx.onTests && ctx.onTests(q.num, p, tests.length);
          if (!exam) renderProblem();
        }
      }).catch(function (e) {
        lastTests = '<pre class="out err">' + esc(e.message || e) + '</pre>';
      }).then(function () { setBusy(false); if (st.ctab === 'tests') { $('#cbody').innerHTML = lastTests; bindErr(); } });
    }

    $('#runBtn').addEventListener('click', runOnce);
    $('#testBtn').addEventListener('click', function () { runTests(); });
    $('#resetBtn').addEventListener('click', function () {
      if (ed.value === STARTER || confirm('Reset your code to the empty template? This cannot be undone.')) { ed.value = STARTER; ctx.setCode(q.num, STARTER); }
    });
    var mb = $('#markBtn');
    if (mb) {
      var paintMark = function () { mb.textContent = S.mark[q.num] ? '★ Marked for revision' : '☆ Mark for revision'; mb.classList.toggle('on', !!S.mark[q.num]); };
      paintMark();
      mb.addEventListener('click', function () { S.mark[q.num] = !S.mark[q.num]; if (!S.mark[q.num]) delete S.mark[q.num]; save(true); paintMark(); ctx.onMark && ctx.onMark(); });
    }
    function setView(v) {
      $('#work').dataset.view = v;
      $$('#mv button[data-v]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === v); });
    }
    $$('#mv button[data-v]').forEach(function (b) { b.addEventListener('click', function () { setView(b.dataset.v); }); });
    var sb = $('#sideBtn'); if (sb) sb.addEventListener('click', function () { ctx.toggleSide && ctx.toggleSide(); });
    renderProblem(); setC('input');
    return { run: runTests, editor: ed };
  }

  /* ---------------- mock exam ---------------- */
  var examPick = null;
  function examView() {
    var e = S.exam;
    if (!e) return examSetup();
    if (e.finished) return examResult();
    examRun();
  }
  function examSetup() {
    if (!examPick) examPick = { n: 3, mins: 60, topics: QB.topics.slice(), fresh: true };
    var p = examPick;
    var h = '<div class="page"><div class="setup"><h1>Mock exam</h1><p class="muted">A timed paper made of random questions from the bank. Solutions and hints are locked until you finish. Your code is saved, so a refresh will not lose it.</p>' +
      '<div class="card pad"><div class="field"><label>Number of questions</label><div class="pills" data-k="n">' + [1, 2, 3, 4, 5, 6, 8, 10].map(function (n) { return '<button data-v="' + n + '" aria-pressed="' + (p.n === n) + '">' + n + '</button>'; }).join('') + '</div></div>' +
      '<div class="field"><label>Time limit</label><div class="pills" data-k="mins">' + [15, 30, 45, 60, 90, 120, 180].map(function (n) { return '<button data-v="' + n + '" aria-pressed="' + (p.mins === n) + '">' + (n >= 60 ? n / 60 + ' h' : n + ' min') + '</button>'; }).join('') + '</div></div>' +
      '<div class="field"><label>Topics</label><div class="pills" id="tp">' + QB.topics.map(function (t) { return '<button data-t="' + esc(t) + '" aria-pressed="' + (p.topics.indexOf(t) >= 0) + '">' + esc(t) + '</button>'; }).join('') + '</div>' +
      '<div class="row" style="margin-top:8px"><button class="linkish" id="allT">Select all</button><button class="linkish" id="noT">Clear</button></div></div>' +
      '<div class="field"><label>Question choice</label><div class="pills" data-k="fresh"><button data-v="1" aria-pressed="' + p.fresh + '">Unsolved first</button><button data-v="0" aria-pressed="' + !p.fresh + '">Any question</button></div></div>' +
      '<div class="row spread"><span class="muted" id="poolInfo"></span><button class="btn primary" id="startExam">Start exam →</button></div></div>';
    var hist = S.hist.slice().reverse().slice(0, 6);
    if (hist.length) {
      h += '<h3 style="margin:28px 0 10px">Previous attempts</h3><div class="card"><table class="t"><thead><tr><th>Date</th><th>Score</th><th>Questions</th><th>Time used</th></tr></thead><tbody>' +
        hist.map(function (x) { return '<tr><td>' + new Date(x.at).toLocaleString() + '</td><td><b>' + x.score + '%</b></td><td>' + x.n + '</td><td>' + fmtTime(x.used) + ' of ' + fmtTime(x.mins * 60) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    }
    app.innerHTML = h + '</div></div>';
    var pool = function () { return Q.filter(function (q) { return p.topics.indexOf(q.topic) >= 0; }); };
    var info = function () { var n = pool().length; $('#poolInfo').textContent = n + ' questions in the pool'; $('#startExam').disabled = n === 0; };
    info();
    $$('.pills[data-k]', app).forEach(function (g) {
      $$('button', g).forEach(function (b) {
        b.addEventListener('click', function () {
          var k = g.dataset.k, v = +b.dataset.v; p[k] = k === 'fresh' ? !!v : v;
          $$('button', g).forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        });
      });
    });
    $$('#tp button', app).forEach(function (b) {
      b.addEventListener('click', function () {
        var i = p.topics.indexOf(b.dataset.t); if (i >= 0) p.topics.splice(i, 1); else p.topics.push(b.dataset.t);
        b.setAttribute('aria-pressed', i < 0); info();
      });
    });
    $('#allT').addEventListener('click', function () { p.topics = QB.topics.slice(); examSetup(); });
    $('#noT').addEventListener('click', function () { p.topics = []; examSetup(); });
    $('#startExam').addEventListener('click', function () {
      var cand = shuffle(pool());
      if (p.fresh) cand.sort(function (a, b) { return (statusOf(a.num) === 'solved') - (statusOf(b.num) === 'solved'); });
      var chosen = [], usedT = {};
      cand.forEach(function (q) { if (chosen.length < p.n && !usedT[q.topic]) { chosen.push(q); usedT[q.topic] = 1; } });
      cand.forEach(function (q) { if (chosen.length < p.n && chosen.indexOf(q) < 0) chosen.push(q); });
      var now = Date.now();
      S.exam = { id: now, start: now, end: now + p.mins * 60000, mins: p.mins, qs: chosen.map(function (q) { return q.num; }), cur: 0, code: {}, score: {}, finished: false };
      save(true); route();
    });
  }

  function examRun() {
    var e = S.exam;
    app.innerHTML = '<div class="exam-wrap"><div class="exambar"><span class="timer" id="timer" role="timer" aria-label="Time remaining"></span>' +
      '<div class="examtabs" id="etabs"></div><span style="margin-left:auto" class="row"><span class="muted" style="font-size:13px" id="eAns"></span><button class="btn" id="finish">Finish exam</button></span></div>' +
      '<div class="shell exam"><div id="ws" style="min-width:0;min-height:0;display:flex;flex-direction:column"></div></div></div>';
    var tick = function () {
      var left = (e.end - Date.now()) / 1000, t = $('#timer');
      if (!t) return;
      t.textContent = fmtTime(left); t.classList.toggle('low', left < 300);
      if (left <= 0) { clearInterval(examTimer); toast("Time's up! Submitting your answers…"); finishExam(); }
    };
    tick(); examTimer = setInterval(tick, 1000);
    var tabs = function () {
      $('#etabs').innerHTML = e.qs.map(function (n, i) {
        var sc = e.score[n], ok = sc && sc.p === sc.t;
        return '<button data-i="' + i + '" aria-pressed="' + (i === e.cur) + '" class="' + (ok ? 'ok' : '') + '" title="' + esc(byNum[n].title) + '">Q' + (i + 1) + '</button>';
      }).join('');
      $$('#etabs button').forEach(function (b) { b.addEventListener('click', function () { e.cur = +b.dataset.i; save(true); show(); }); });
      var done = e.qs.filter(function (n) { return e.score[n] && e.score[n].p === e.score[n].t; }).length;
      $('#eAns').textContent = done + ' / ' + e.qs.length + ' passing';
    };
    var show = function () {
      var n = e.qs[e.cur]; tabs();
      workspace($('#ws'), byNum[n], {
        exam: true,
        getCode: function (m) { return e.code[m] != null ? e.code[m] : STARTER; },
        setCode: function (m, v) { e.code[m] = v; save(); },
        onTests: function (m, p, t) { e.score[m] = { p: p, t: t }; save(true); tabs(); }
      });
    };
    show();
    $('#finish').addEventListener('click', function () {
      var left = e.qs.filter(function (n) { return !(e.score[n] && e.score[n].p === e.score[n].t); }).length;
      if (confirm(left ? left + ' question(s) are not fully passing. Finish the exam now?' : 'Finish the exam?')) finishExam();
    });
  }

  function finishExam() {
    var e = S.exam; if (!e || e.finished || e.finishing) return;
    e.finishing = true;
    app.innerHTML = '<div class="page"><div class="setup card pad" style="text-align:center"><h2>Marking your paper…</h2><p class="muted" id="mk"><span class="spin"></span> Running every test on every question.</p></div></div>';
    var chain = Promise.resolve();
    e.qs.forEach(function (n, i) {
      chain = chain.then(function () {
        var q = byNum[n], code = e.code[n];
        $('#mk') && ($('#mk').innerHTML = '<span class="spin"></span> Question ' + (i + 1) + ' of ' + e.qs.length);
        if (!code || code.trim() === STARTER.trim()) { e.score[n] = { p: 0, t: q.tests.length, blank: true }; return; }
        var ins = q.tests.map(function (t) { return t.input && !/\n$/.test(t.input) ? t.input + '\n' : t.input; });
        return Runner.run(code, ins).then(function (res) {
          if (res.compileError) { e.score[n] = { p: 0, t: q.tests.length, cerr: true }; return; }
          var p = 0;
          q.tests.forEach(function (t, k) { var r = res.results[k]; if (r && !r.timedOut && !r.stderr && norm(r.stdout) === norm(t.output)) p++; });
          e.score[n] = { p: p, t: q.tests.length };
        }).catch(function () { e.score[n] = e.score[n] || { p: 0, t: q.tests.length }; });
      });
    });
    chain.then(function () {
      var avg = e.qs.reduce(function (s, n) { return s + e.score[n].p / e.score[n].t; }, 0) / e.qs.length;
      e.finished = true; e.finishing = false; e.pct = Math.round(avg * 100); e.used = Math.min((Date.now() - e.start) / 1000, e.mins * 60);
      S.hist.push({ at: Date.now(), score: e.pct, n: e.qs.length, mins: e.mins, used: e.used });
      save(true); route();
    });
  }

  function examResult() {
    var e = S.exam, grade = e.pct >= 80 ? 'Strong result' : e.pct >= 50 ? 'Getting there' : 'Needs more practice';
    var h = '<div class="page"><div class="setup"><h1>Exam finished</h1>' +
      '<div class="card pad row spread" style="margin:16px 0"><div><div class="score">' + e.pct + '%</div><div class="muted">' + grade + ' · ' + fmtTime(e.used) + ' of ' + fmtTime(e.mins * 60) + '</div></div>' +
      '<div class="row"><button class="btn primary" id="again">New exam</button></div></div>' +
      '<div class="card"><table class="t"><thead><tr><th>#</th><th>Question</th><th>Tests</th><th>Result</th><th></th></tr></thead><tbody>' +
      e.qs.map(function (n, i) {
        var s = e.score[n], q = byNum[n], full = s.p === s.t;
        var chip = s.blank ? '<span class="chip">Not attempted</span>' : s.cerr ? '<span class="chip bad">Did not compile</span>' : full ? '<span class="chip ok">Passed</span>' : s.p ? '<span class="chip warn">Partial</span>' : '<span class="chip bad">Failed</span>';
        return '<tr><td>' + (i + 1) + '</td><td><b>Q' + n + '</b> ' + esc(q.title) + '<div class="muted" style="font-size:12px">' + esc(q.topic) + '</div></td><td class="mono">' + s.p + '/' + s.t + '</td><td>' + chip + '</td><td><a class="btn sm" href="#/q/' + n + '">' + (full ? 'View' : 'Review') + '</a></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="muted" style="margin-top:14px">Questions you did not fully pass can be marked for revision from their page. Solutions are now unlocked.</p></div></div>';
    app.innerHTML = h;
    // questions failed in the exam are added to the revision list automatically
    e.qs.forEach(function (n) { var s = e.score[n]; if (s.p !== s.t && !e.marked) S.mark[n] = true; });
    e.marked = true; save(true);
    $('#again').addEventListener('click', function () { S.exam = null; save(true); route(); });
  }

  /* ---------------- revise ---------------- */
  function reviseView() {
    var marked = Q.filter(function (q) { return S.mark[q.num]; });
    var weak = Q.filter(function (q) { return statusOf(q.num) === 'tried'; });
    var peeked = Q.filter(function (q) { return S.peek[q.num] && statusOf(q.num) === 'solved'; });
    var list = function (arr, empty) {
      return arr.length ? '<div class="qchips">' + arr.map(function (q) { return '<a class="' + chipClass(q.num) + '" href="#/q/' + q.num + '" title="' + esc(q.title) + '">Q' + q.num + '</a>'; }).join('') + '</div>' : '<p class="muted" style="margin:0">' + empty + '</p>';
    };
    var cheat = QB.cheat;
    var h = '<div class="page"><h1>Revise</h1><p class="muted" style="margin:6px 0 20px">Everything you need the night before the exam.</p><div class="grid2">' +
      '<section class="card pad"><h3>★ Marked for revision</h3><div style="height:10px"></div>' + list(marked, 'Nothing marked yet. Use “Mark for revision” on any question.') + '</section>' +
      '<section class="card pad"><h3>Attempted, not solved</h3><div style="height:10px"></div>' + list(weak, 'No unfinished attempts. 👏') + '</section>' +
      '<section class="card pad"><h3>Solved after viewing the solution</h3><div style="height:10px"></div>' + list(peeked, 'None. Everything you solved was done on your own.') + '<p class="muted" style="font-size:13px;margin:10px 0 0">Worth redoing from a blank editor.</p></section>' +
      '<section class="card pad"><h3>Exam-hall checklist</h3><ul class="tips" style="margin:10px 0 0;padding-left:18px">' +
      '<li>Keep the class name <b class="mono">Main</b> and read input with <span class="mono">Scanner(System.in)</span>.</li>' +
      '<li>Print exactly what the question asks. Extra words or spaces fail a test.</li>' +
      '<li><span class="mono">%.2f</span> in <span class="mono">printf</span> gives two decimals; add <span class="mono">%n</span> for a new line.</li>' +
      '<li>After <span class="mono">nextInt()</span>, call <span class="mono">nextLine()</span> once before reading a full line.</li>' +
      '<li>Use <span class="mono">long</span> for big products such as factorials, and <span class="mono">equals()</span> for strings.</li>' +
      '<li>Check the smallest and largest values from the constraints.</li></ul></section></div>' +
      '<section class="card pad" style="margin-top:14px"><h3>' + esc(cheat.title.replace(/^Quick Reference:\s*/, 'Quick reference: ')) + '</h3><div style="overflow:auto;margin-top:8px"><table class="t"><thead><tr>' +
      cheat.rows[0].map(function (c) { return '<th>' + esc(c.replace(/\*/g, '')) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      cheat.rows.slice(1).map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td' + (i === 0 || i === 2 ? ' class="mono" style="font-size:13px"' : '') + '>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div></section>' +
      '<section class="card pad" style="margin-top:14px"><h3>Concepts by topic</h3><div class="grid2" style="margin-top:10px">' +
      QB.topics.map(function (t) {
        var cs = []; Q.filter(function (q) { return q.topic === t; }).forEach(function (q) { if (q.concept && cs.indexOf(q.concept) < 0) cs.push(q.concept); });
        return '<div><b>' + esc(t) + '</b><div class="muted" style="font-size:13px;margin-top:4px">' + (cs.length ? cs.map(esc).join(' · ') : Q.filter(function (q) { return q.topic === t; }).map(function (q) { return esc(q.title.split(/ [–-] /).pop()); }).join(' · ')) + '</div></div>';
      }).join('') + '</div></section>' +
      '<section class="card pad" style="margin-top:14px"><h3>Your data</h3><p class="muted" style="margin:6px 0 12px">Progress and code are stored in this browser only. Export a backup to move to another device.</p>' +
      '<div class="row"><button class="btn" id="exp">Export progress</button><label class="btn" style="cursor:pointer">Import<input type="file" id="imp" accept="application/json" hidden></label><button class="btn ghost" id="wipe" style="color:var(--bad)">Reset everything</button></div></section>' +
      '<section class="card pad" style="margin-top:14px"><h3>Notes on this question bank</h3><ul class="tips" style="margin:10px 0 0;padding-left:18px">' +
      QB.notes.map(function (n) { return '<li><b>Q' + n.q + ':</b> ' + esc(n.what) + '</li>'; }).join('') +
      '<li>Q1 and Q23–Q29 had no written explanation in the source file; short ones were added.</li>' +
      '<li>Extra test cases come from the source file’s tables, with expected output confirmed by running the reference solution.</li></ul></section></div>';
    app.innerHTML = h;
    $('#exp').addEventListener('click', function () {
      var blob = new Blob([JSON.stringify({ code: S.code, status: S.status, mark: S.mark, peek: S.peek, hist: S.hist })], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'java-practice-progress.json'; a.click();
    });
    $('#imp').addEventListener('change', function (ev) {
      var f = ev.target.files[0]; if (!f) return;
      f.text().then(function (t) {
        var d = JSON.parse(t);
        if (!d || typeof d !== 'object') throw new Error('bad');
        ['code', 'status', 'mark', 'peek'].forEach(function (k) { S[k] = d[k] || {}; }); S.hist = d.hist || [];
        save(true); toast('Progress imported'); route();
      }).catch(function () { toast('That file is not a progress backup'); });
    });
    $('#wipe').addEventListener('click', function () {
      if (confirm('Delete all saved code, progress and exam history from this browser?')) {
        var th = S.theme; S = { code: {}, status: {}, mark: {}, peek: {}, hist: [], theme: th }; save(true); toast('Progress reset'); route();
      }
    });
  }

  route();
})();

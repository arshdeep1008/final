/* Java runner.
 *
 * Engine 1 (default, fastest after warm-up): real javac + JVM in the browser via CheerpJ.
 *   - needs /tools.jar (javac from a JDK 8) next to index.html, see README.md
 *   - starts loading in the background as soon as the page opens
 *   - one compile per code version; every test case then only runs the JVM
 * Engine 2 (fallback, also used while engine 1 is still warming up): POST /api/run
 *
 * Public API:
 *   Runner.onStatus(fn)               fn({engine, state, text})
 *   Runner.run(code, [stdin, ...])    -> Promise<{compileError, results:[{stdout, stderr, ms, timedOut}], engine}>
 */
(function () {
  'use strict';
  var CJ_URL = 'https://cjrtnc.leaningtech.com/3.0/cheerpj.js';
  var RUN_TIMEOUT = 12000;      // ms per program run
  var REMOTE_TIMEOUT = 15000;
  var forced = (location.search.match(/[?&]engine=(\w+)/) || [])[1] || 'auto';

  var listeners = [];
  var status = { engine: null, state: 'idle', text: 'Java engine idle' };
  function setStatus(engine, state, text) {
    status = { engine: engine, state: state, text: text };
    listeners.forEach(function (f) { try { f(status); } catch (e) {} });
  }

  var RUNNER_SRC =
    'import java.io.*;\n' +
    'public class CjRunner {\n' +
    '  public static void main(String[] a) throws Exception {\n' +
    '    PrintStream out = new PrintStream(new FileOutputStream(a[1]), false, "UTF-8");\n' +
    '    PrintStream err = new PrintStream(new FileOutputStream(a[2]), false, "UTF-8");\n' +
    '    System.setOut(out); System.setErr(err);\n' +
    '    System.setIn(new BufferedInputStream(new FileInputStream(a[0])));\n' +
    '    try {\n' +
    '      Class.forName(a[3]).getMethod("main", String[].class).invoke(null, (Object) new String[0]);\n' +
    '    } catch (java.lang.reflect.InvocationTargetException e) {\n' +
    '      Throwable t = e.getCause() == null ? e : e.getCause();\n' +
    '      System.err.print("Exception in thread \\"main\\" "); t.printStackTrace();\n' +
    '    } catch (Throwable t) { t.printStackTrace(); }\n' +
    '    out.flush(); err.flush();\n' +
    '  }\n' +
    '}\n';

  /* ---------------- in-browser engine ---------------- */
  var cj = { promise: null, ready: false, failed: false, seq: 0, lastCode: null, lastClass: null };

  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = function () { rej(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
  }
  function blobText(path) {
    return window.cjFileBlob(path).then(function (b) { return b.text(); }).catch(function () { return ''; });
  }
  function withTimeout(p, ms) {
    var t;
    return Promise.race([p, new Promise(function (_, rej) { t = setTimeout(function () { rej(new Error('timeout')); }, ms); })])
      .then(function (v) { clearTimeout(t); return v; }, function (e) { clearTimeout(t); throw e; });
  }

  function initCJ() {
    if (cj.promise) return cj.promise;
    if (forced === 'remote') { cj.failed = true; setStatus('cloud', 'ready', 'Java ready (online compiler)'); cj.promise = Promise.reject(new Error('disabled')); cj.promise.catch(function () {}); return cj.promise; }
    setStatus('browser', 'loading', 'Starting Java engine…');
    cj.promise = fetch('tools.jar', { method: 'HEAD' })
      .then(function (r) { if (!r.ok) throw new Error('tools.jar not found'); })
      .then(function () { return loadScript(CJ_URL); })
      .then(function () { return window.cheerpjInit({ version: 8 }); })
      .then(function () {
        window.cheerpOSAddStringFile('/str/CjRunner.java', RUNNER_SRC);
        return window.cheerpjRunMain('com.sun.tools.javac.Main', '/app/tools.jar',
          '/str/CjRunner.java', '-d', '/files/', '-Xstdout', '/files/cjrunner.log');
      })
      .then(function (code) {
        if (code !== 0) return blobText('/files/cjrunner.log').then(function (t) { throw new Error('runner compile failed: ' + t); });
        cj.ready = true;
        setStatus('browser', 'ready', 'Java ready (in your browser)');
      })
      .catch(function (e) {
        cj.failed = true;
        if (typeof console !== 'undefined') console.warn('[runner] in-browser engine unavailable:', e && e.message);
        setStatus('cloud', 'ready', 'Java ready (online compiler)');
        throw e;
      });
    cj.promise.catch(function () {});
    return cj.promise;
  }

  function stripPkg(s) { return s.replace(/\br\d+\.(?=[A-Z])/g, ''); }

  function cjCompile(code) {
    if (cj.lastCode === code && cj.lastClass) return Promise.resolve({ cls: cj.lastClass });
    var n = ++cj.seq, pkg = 'r' + n, src = '/str/s' + n + '/Main.java', log = '/files/javac' + n + '.log';
    // 'package rN;' goes on the same first line so reported line numbers stay correct
    var body = code.replace(/^\s*package\s+[\w.]+\s*;/m, '');
    window.cheerpOSAddStringFile(src, 'package ' + pkg + '; ' + body);
    return window.cheerpjRunMain('com.sun.tools.javac.Main', '/app/tools.jar',
      src, '-d', '/files/', '-encoding', 'UTF-8', '-nowarn', '-Xstdout', log)
      .then(function (exit) {
        if (exit === 0) { cj.lastCode = code; cj.lastClass = pkg + '.Main'; return { cls: cj.lastClass }; }
        return blobText(log).then(function (t) {
          return { error: stripPkg(t.replace(/\/str\/s\d+\//g, '')).trim() || 'Compilation failed' };
        });
      });
  }

  function cjExec(cls, stdin) {
    var k = ++cj.seq, inp = '/str/in' + k + '.txt', o = '/files/out' + k + '.txt', e = '/files/err' + k + '.txt';
    window.cheerpOSAddStringFile(inp, stdin);
    var t0 = performance.now();
    return withTimeout(window.cheerpjRunMain('CjRunner', '/files/', inp, o, e, cls), RUN_TIMEOUT)
      .then(function () {
        return Promise.all([blobText(o), blobText(e)]).then(function (r) {
          return { stdout: r[0], stderr: stripPkg(r[1]), ms: Math.round(performance.now() - t0), timedOut: false };
        });
      }, function (err) {
        if (err.message === 'timeout') return { stdout: '', stderr: '', ms: RUN_TIMEOUT, timedOut: true };
        throw err;
      });
  }

  function runBrowser(code, stdins) {
    return cjCompile(code).then(function (c) {
      if (c.error) return { compileError: c.error, results: [], engine: 'browser' };
      var out = [], chain = Promise.resolve();
      stdins.forEach(function (s) {
        chain = chain.then(function () {
          if (out.length && out[out.length - 1].timedOut) { out.push({ stdout: '', stderr: '', ms: 0, timedOut: true, skipped: true }); return; }
          return cjExec(c.cls, s).then(function (r) { out.push(r); });
        });
      });
      return chain.then(function () {
        if (out.some(function (r) { return r.timedOut; })) {
          // a stuck program cannot be killed inside the page: restart the engine on next load
          setStatus('browser', 'loading', 'Restarting Java engine…');
          setTimeout(function () { location.reload(); }, 2500);
        }
        return { compileError: null, results: out, engine: 'browser' };
      });
    });
  }

  /* ---------------- online compiler (Judge0, called straight from the browser) ---------------- */
  var CFG = window.JPB_CONFIG || {};
  var qs = function (k) { return (location.search.match(new RegExp('[?&]' + k + '=([^&]*)')) || [])[1]; };
  var J0 = qs('judge0') != null ? decodeURIComponent(qs('judge0')) : (CFG.judge0Url || 'https://ce.judge0.com');
  var LANG = CFG.languageId || 62;               // 62 = Java (OpenJDK 13); 91 = Java 17 on newer Judge0 servers
  var J0_HEADERS = CFG.headers || {};
  function b64(s) { return btoa(unescape(encodeURIComponent(s))); }
  function unb64(s) { try { return s ? decodeURIComponent(escape(atob(s))) : ''; } catch (e) { return ''; } }

  function remoteOne(code, stdin) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, REMOTE_TIMEOUT * 2), t0 = performance.now();
    var headers = { 'content-type': 'application/json' };
    Object.keys(J0_HEADERS).forEach(function (k) { headers[k] = J0_HEADERS[k]; });
    return fetch(J0.replace(/\/$/, '') + '/submissions?base64_encoded=true&wait=true', {
      method: 'POST', headers: headers, signal: ctl.signal,
      body: JSON.stringify({ language_id: LANG, source_code: b64(code), stdin: b64(stdin), cpu_time_limit: 5 })
    }).then(function (r) {
      if (r.status === 429) throw new Error('The online compiler is busy (too many requests). Wait a few seconds and try again.');
      if (!r.ok) throw new Error('Online compiler error (HTTP ' + r.status + ')');
      return r.json();
    }).then(function (j) {
      clearTimeout(t);
      var id = j.status && j.status.id, out = { ms: Math.round(performance.now() - t0) };
      if (id === 6) return { compileError: (unb64(j.compile_output) || 'Compilation failed').trim(), ms: out.ms };
      out.compileError = null; out.stdout = unb64(j.stdout);
      out.timedOut = id === 5;
      out.stderr = id === 3 ? '' : (unb64(j.stderr) || unb64(j.message) || (j.status && j.status.description) || '');
      if (out.timedOut) out.stderr = '';
      return out;
    }, function (e) {
      clearTimeout(t);
      throw new Error(e.name === 'AbortError' ? 'The online compiler took too long to answer.' : (e.message === 'Failed to fetch' ? 'Could not reach the online compiler. Check your internet connection.' : e.message));
    });
  }
  function runRemote(code, stdins) {
    // first request also reports compile errors; the rest run in parallel
    return remoteOne(code, stdins[0] || '').then(function (first) {
      if (first.compileError) return { compileError: first.compileError, results: [], engine: 'cloud' };
      var results = [first], i = 1;
      function worker() {
        if (i >= stdins.length) return Promise.resolve();
        var k = i++;
        return remoteOne(code, stdins[k]).then(function (r) { results[k] = r; return worker(); });
      }
      return Promise.all([worker(), worker(), worker()]).then(function () {
        return { compileError: null, results: results, engine: 'cloud' };
      });
    });
  }

  /* ---------------- public ---------------- */
  var Runner = {
    onStatus: function (fn) { listeners.push(fn); fn(status); },
    warmUp: function () { initCJ(); },
    run: function (code, stdins) {
      if (!stdins || !stdins.length) stdins = [''];
      var usable = function () { return !cj.failed && forced !== 'remote'; };
      initCJ();
      if (cj.ready) return runBrowser(code, stdins);
      if (forced === 'browser') return cj.promise.then(function () { return runBrowser(code, stdins); });
      // engine still warming up: use the cloud runner right away instead of waiting
      setStatus(status.engine, status.state, status.text);
      return runRemote(code, stdins).catch(function (remoteErr) {
        if (!usable()) throw new Error('No Java runner available. ' + remoteErr.message);
        return cj.promise.then(function () { return runBrowser(code, stdins); });
      });
    }
  };
  window.Runner = Runner;
})();

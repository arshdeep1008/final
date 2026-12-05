// Local development server:  node server.js   ->  http://localhost:3000
// Serves the site and implements /api/run with the javac/java installed on your machine (JDK 11+).
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { execFile } = require('child_process');
const root = __dirname, port = process.env.PORT || 3000;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jar': 'application/java-archive' };

function run(code, stdin) {
  return new Promise((resolve) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jrun-'));
    const done = (v) => { fs.rm(dir, { recursive: true, force: true }, () => {}); resolve(v); };
    fs.writeFileSync(path.join(dir, 'Main.java'), code);
    execFile('javac', ['-encoding', 'UTF-8', '-nowarn', 'Main.java'], { cwd: dir, timeout: 15000 }, (err, so, se) => {
      if (err) return done({ compileError: (se || String(err)).replace(/Picked up .*\n/g, '').trim() });
      const p = execFile('java', ['-Xshare:auto', '-XX:TieredStopAtLevel=1', 'Main'], { cwd: dir, timeout: 6000, maxBuffer: 1 << 20 }, (e2, o2, e3) => {
        done({ compileError: null, stdout: o2, stderr: e2 ? (e3 || '').replace(/Picked up .*\n/g, '') : '', timedOut: !!(e2 && e2.killed) });
      });
      p.stdin.on('error', () => {}); p.stdin.end(stdin);
    });
  });
}
http.createServer((req, res) => {
  if (req.method === 'POST' && req.url.startsWith('/submissions')) {   // Judge0-compatible, for local testing
    let b = ''; req.on('data', (c) => (b += c));
    return req.on('end', async () => {
      const j = JSON.parse(b), dec = (s) => Buffer.from(s || '', 'base64').toString('utf8'), enc = (s) => Buffer.from(s || '').toString('base64');
      const r = await run(dec(j.source_code), dec(j.stdin));
      res.setHeader('content-type', 'application/json');
      if (r.compileError) return res.end(JSON.stringify({ status: { id: 6, description: 'Compilation Error' }, compile_output: enc(r.compileError) }));
      res.end(JSON.stringify({ status: { id: r.timedOut ? 5 : r.stderr ? 11 : 3, description: 'x' }, stdout: enc(r.stdout), stderr: enc(r.stderr) }));
    });
  }
  if (req.method === 'POST' && req.url === '/api/run') {
    let b = ''; req.on('data', (c) => (b += c));
    return req.on('end', async () => {
      try { const j = JSON.parse(b); res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(await run(j.code, j.stdin || ''))); }
      catch (e) { res.statusCode = 400; res.end('{}'); }
    });
  }
  let f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root)) { res.statusCode = 403; return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  fs.readFile(f, (err, data) => {
    if (err) { res.statusCode = 404; return res.end('Not found'); }
    res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); res.end(data);
  });
}).listen(port, () => console.log('http://localhost:' + port));

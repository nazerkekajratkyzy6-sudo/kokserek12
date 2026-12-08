'use strict';
// Жергілікті сынақ сервері: public/ статикасы + api/*.js функциялары + PGlite.
// Vercel/Neon-ның орнына ЖЕРГІЛІКТІ ҒАНА қолданылады:  npm run dev  →  http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const db = require('../lib/db');
const { createLocalDb } = require('./local-db');

const ROOT = path.join(__dirname, '..');
const PUB = path.join(ROOT, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8'
};
const PAGES = { '/': 'index.html', '/join': 'join.html', '/tasks': 'tasks.html', '/results': 'results.html' };
const SEC = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
};

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = []; req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

async function start(port, opts) {
  opts = opts || {};
  const local = await createLocalDb(opts.dataDir);
  db.setExecutor(local.executor);

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://localhost');
    try {
      if (u.pathname.indexOf('/api/') === 0) {
        const name = u.pathname.slice(5).replace(/[^a-z0-9-]/gi, '');
        const file = path.join(ROOT, 'api', name + '.js');
        if (!name || !fs.existsSync(file)) { res.statusCode = 404; res.setHeader('Content-Type', 'application/json'); return res.end('{"ok":false,"code":"not_found"}'); }
        req.query = Object.fromEntries(u.searchParams.entries());
        if (req.method !== 'GET') {
          const raw = await readBody(req);
          if (String(req.headers['content-type'] || '').indexOf('application/json') !== -1 && raw) {
            try { req.body = JSON.parse(raw); } catch (e) { req.body = raw; }
          } else { req.body = raw; }
        }
        return require(file)(req, res);
      }
      let rel = PAGES[u.pathname] || u.pathname.replace(/^\/+/, '');
      const full = path.normalize(path.join(PUB, rel));
      if (full.indexOf(PUB) !== 0 || !fs.existsSync(full) || fs.statSync(full).isDirectory()) { res.statusCode = 404; return res.end('Not found'); }
      Object.keys(SEC).forEach((k) => res.setHeader(k, SEC[k]));
      res.setHeader('Content-Type', MIME[path.extname(full)] || 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-cache');
      fs.createReadStream(full).pipe(res);
    } catch (e) { console.error(e); res.statusCode = 500; res.end('error'); }
  });
  await new Promise((r) => server.listen(port, r));
  return { server, port: server.address().port, local };
}

module.exports = { start };

if (require.main === module) {
  start(Number(process.env.PORT) || 3000).then((s) => {
    console.log('Жергілікті сынақ сервері: http://localhost:' + s.port + '  (PGlite, деректер жадта)');
  });
}

'use strict';
const MAX_BODY = 64 * 1024;

class HttpError extends Error {
  constructor(status, code, message, extra) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra || null;
  }
}

function parseCookies(req) {
  const out = {};
  const h = req.headers && req.headers.cookie;
  if (!h) { return out; }
  h.split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i < 0) { return; }
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k && !(k in out)) { try { out[k] = decodeURIComponent(v); } catch (e) { out[k] = v; } }
  });
  return out;
}

function isHttps(req) {
  const p = String((req.headers && req.headers['x-forwarded-proto']) || '').split(',')[0].trim();
  return p === 'https' || (!!process.env.VERCEL && p !== 'http');
}

// HttpOnly + SameSite=Lax (+ Secure https кезінде). Path=/api: cookie тек API-ға барады.
function setCookie(req, res, name, value, maxAgeSec) {
  let c = name + '=' + encodeURIComponent(value) + '; Path=/api; HttpOnly; SameSite=Lax; Max-Age=' + maxAgeSec;
  if (isHttps(req)) { c += '; Secure'; }
  const prev = res.getHeader('Set-Cookie');
  const list = prev ? (Array.isArray(prev) ? prev.slice() : [String(prev)]) : [];
  list.push(c);
  res.setHeader('Set-Cookie', list);
}

function clientIp(req) {
  const h = req.headers || {};
  const xr = h['x-real-ip'];
  if (xr) { return String(xr).split(',')[0].trim(); }
  const xf = h['x-forwarded-for'];
  if (xf) { return String(xf).split(',')[0].trim(); }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

// handler(methods, fn): әдісті, JSON-ды, Origin-ді тексереді, қателерді қазақша JSON-ға айналдырады.
function handler(methods, fn) {
  return async function (req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      if (methods.indexOf(req.method) === -1) {
        res.setHeader('Allow', methods.join(', '));
        throw new HttpError(405, 'method', 'Бұл әдіске рұқсат жоқ.');
      }
      if (req.method !== 'GET') {
        const ct = String((req.headers && req.headers['content-type']) || '');
        if (ct.indexOf('application/json') === -1) { throw new HttpError(415, 'content_type', 'Сұраныс форматы дұрыс емес.'); }
        const origin = req.headers.origin;
        if (origin) {
          let oh = '';
          try { oh = new URL(origin).host; } catch (e) { oh = ''; }
          const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
          if (!oh || oh !== host) { throw new HttpError(403, 'origin', 'Сұраныс басқа сайттан келді.'); }
        }
        if (Number(req.headers['content-length'] || 0) > MAX_BODY) { throw new HttpError(413, 'too_large', 'Деректер тым көп.'); }
        let body = req.body;
        if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { throw new HttpError(400, 'bad_json', 'Сұраныс форматы дұрыс емес.'); } }
        if (!body || typeof body !== 'object' || Array.isArray(body)) { throw new HttpError(400, 'bad_json', 'Сұраныс форматы дұрыс емес.'); }
        req.body = body;
      }
      const out = await fn(req, res);
      if (!res.writableEnded) { send(res, 200, Object.assign({ ok: true }, out || {})); }
    } catch (err) {
      if (err instanceof HttpError) {
        if (err.extra && err.extra.retryAfter) { res.setHeader('Retry-After', String(err.extra.retryAfter)); }
        send(res, err.status, Object.assign({ ok: false, code: err.code, message: err.message }, err.extra || {}));
      } else {
        // Құпия мәліметтерді (қосылу жолын) логқа шығармаймыз: тек қысқа хабар.
        console.error('API error:', req.url && String(req.url).split('?')[0], err && err.code, err && err.message ? String(err.message).slice(0, 200) : '');
        send(res, 500, { ok: false, code: 'server', message: 'Сервер қатесі. Кейінірек қайталап көріңіз.' });
      }
    }
  };
}

module.exports = { HttpError, handler, parseCookies, setCookie, clientIp };

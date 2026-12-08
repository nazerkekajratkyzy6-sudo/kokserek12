'use strict';
// Кішкентай cookie-jar: әр "құрылғы"/"браузер" өз cookie-лерін сақтайды.
class Jar {
  constructor(base) { this.base = base; this.cookies = {}; this.headers = {}; }
  async req(method, path, body, extraHeaders) {
    const h = Object.assign({}, this.headers);
    if (body !== undefined) { h['content-type'] = 'application/json'; }
    Object.assign(h, extraHeaders || {});
    const ck = Object.keys(this.cookies).map((k) => k + '=' + this.cookies[k]).join('; ');
    if (ck) { h.cookie = ck; }
    const r = await fetch(this.base + path, { method, headers: h, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
    const sc = typeof r.headers.getSetCookie === 'function' ? r.headers.getSetCookie() : [];
    sc.forEach((c) => {
      const first = c.split(';')[0]; const i = first.indexOf('=');
      const k = first.slice(0, i); const v = first.slice(i + 1);
      if (/Max-Age=0/i.test(c)) { delete this.cookies[k]; } else { this.cookies[k] = v; }
    });
    let json = null; const text = await r.text();
    try { json = JSON.parse(text); } catch (e) { json = null; }
    return { status: r.status, json, headers: r.headers, setCookie: sc };
  }
  get(p) { return this.req('GET', p); }
  post(p, b, h) { return this.req('POST', p, b === undefined ? {} : b, h); }
}
const rid = () => Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2) + 'xx';
module.exports = { Jar, rid };

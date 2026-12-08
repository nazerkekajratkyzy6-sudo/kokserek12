/* QR кодты жергілікті (vendor/qrcode.min.js) салып, бір ғана <path> SVG ретінде береді. CDN жоқ. */
(function (g) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  function svg(text, label) {
    var qr = g.qrcode(0, 'M');
    qr.addData(text); qr.make();
    var n = qr.getModuleCount(), m = 2, d = '';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) { if (qr.isDark(r, c)) { d += 'M' + (c + m) + ' ' + (r + m) + 'h1v1h-1z'; } }
    }
    var size = n + m * 2;
    var s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    s.setAttribute('shape-rendering', 'crispEdges');
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', label || 'QR код');
    var bg = document.createElementNS(NS, 'rect');
    bg.setAttribute('width', size); bg.setAttribute('height', size); bg.setAttribute('fill', '#FFFFFF');
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d); p.setAttribute('fill', '#2F2616');
    s.appendChild(bg); s.appendChild(p);
    s.style.width = '100%'; s.style.height = 'auto'; s.style.display = 'block';
    return s;
  }
  g.KokQR = { svg: svg };
})(window);

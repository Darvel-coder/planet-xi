/* PLANET XI - everything painted on a 2D canvas: planet heads, shirts, boards, small sprites. */
(function (G) {
  'use strict';
  const INK = '#1b1a3a', TAU = Math.PI * 2;
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  function rng(s) { return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

  // A lumpy flat shape, drawn twice so that it wraps round the back of a head.
  function blob(g, W, x, y, r, rough, R, sx = 1.25) {
    const n = 14, a = []; for (let i = 0; i < n; i++) a.push(r * (1 - rough / 2 + R() * rough));
    for (const o of [-W, 0, W]) {
      g.beginPath(); for (let i = 0; i <= n; i++) { const k = i % n, t = k / n * TAU, t2 = (k + 1) % n / n * TAU, r1 = a[k], r2 = a[(k + 1) % n], x1 = x + o + Math.cos(t) * r1 * sx, y1 = y + Math.sin(t) * r1, x2 = x + o + Math.cos(t2) * r2 * sx, y2 = y + Math.sin(t2) * r2, mx = (x1 + x2) / 2, my = (y1 + y2) / 2; i ? g.quadraticCurveTo(x1, y1, mx, my) : g.moveTo(mx, my); }
      g.fill();
    }
  }
  function bands(g, W, H, list, wav = 5, R = Math.random) {
    let y = 0; list.forEach(([c, h], i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); g.lineTo(0, y); const p = Math.floor(R() * 3) + 2, ph = R() * 6; for (let x = 0; x <= W; x += 8) g.lineTo(x, y + (i ? Math.sin(x / W * TAU * p + ph) * wav : 0)); g.lineTo(W, H); g.fill(); y += h * H; });
  }
  function crater(g, W, x, y, r, dark, light) { for (const o of [-W, 0, W]) { g.fillStyle = light; g.beginPath(); g.ellipse(x + o, y, r * 1.35, r * 1.12, 0, 0, TAU); g.fill(); g.fillStyle = dark; g.beginPath(); g.ellipse(x + o + r * .1, y + r * .1, r * 1.1, r * .9, 0, 0, TAU); g.fill(); } }

  /* Planet skins, painted flat round the head. x = W/4 is the middle of the face. */
  const SKIN = {
    earth(g, W, H, R) { g.fillStyle = '#3d9bff'; g.fillRect(0, 0, W, H); g.fillStyle = '#6fbcff'; for (let i = 0; i < 6; i++) blob(g, W, R() * W, H * (.25 + R() * .5), 16 + R() * 18, .5, R, 2.2); g.fillStyle = '#5ccf6b'; [[.06, .34, 44], [.13, .66, 30], [.45, .36, 40], [.52, .62, 34], [.74, .4, 50], [.86, .7, 24], [.36, .74, 18]].forEach(([x, y, r]) => blob(g, W, x * W, y * H, r, .8, R)); g.fillStyle = '#3fae58'; [[.05, .32, 16], [.46, .38, 14], [.75, .42, 20]].forEach(([x, y, r]) => blob(g, W, x * W, y * H, r, .8, R)); g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H * .09); g.fillRect(0, H * .92, W, H * .08); for (let i = 0; i < 7; i++) blob(g, W, R() * W, H * (.1 + R() * .14), 12 + R() * 9, .4, R, 2.4); },
    mars(g, W, H, R) { g.fillStyle = '#e8693f'; g.fillRect(0, 0, W, H); g.fillStyle = '#c64c2b'; for (let i = 0; i < 9; i++) blob(g, W, R() * W, H * (.2 + R() * .62), 18 + R() * 30, .7, R, 1.9); g.fillStyle = '#f58d5e'; for (let i = 0; i < 6; i++) blob(g, W, R() * W, H * (.25 + R() * .5), 12 + R() * 14, .6, R, 1.8); for (let i = 0; i < 6; i++) crater(g, W, W * (.42 + R() * .7), H * (.3 + R() * .45), 7 + R() * 9, '#a83a22', '#f79a70'); g.fillStyle = '#fff3ea'; g.fillRect(0, 0, W, H * .07); for (let i = 0; i < 6; i++) blob(g, W, i / 6 * W, H * .07, 16, .5, R, 2.6); },
    saturn(g, W, H, R) { bands(g, W, H, [['#c99a55', .14], ['#e9c07a', .12], ['#f7dda0', .16], ['#e7b766', .1], ['#f9e4b4', .18], ['#dca557', .1], ['#efcb85', .2]], 3, R); },
    jupiter(g, W, H, R) { bands(g, W, H, [['#b5623c', .12], ['#f0cfa5', .1], ['#cf7f4d', .11], ['#fbe6c8', .16], ['#c46a3f', .12], ['#f3d3a8', .13], ['#a9523a', .1], ['#e2ab78', .16]], 7, R); const x = W * .47, y = H * .64; for (const o of [-W, 0]) { g.fillStyle = '#fbe6c8'; g.beginPath(); g.ellipse(x + o, y, 46, 27, 0, 0, TAU); g.fill(); g.fillStyle = '#e03a2a'; g.beginPath(); g.ellipse(x + o, y, 36, 19, 0, 0, TAU); g.fill(); g.fillStyle = '#ff6a4d'; g.beginPath(); g.ellipse(x + o, y, 18, 8, 0, 0, TAU); g.fill(); } },
    neptune(g, W, H, R) { bands(g, W, H, [['#2b45c4', .16], ['#3b62e6', .2], ['#4c7bf5', .18], ['#3a5fe0', .18], ['#2f4bcc', .28]], 8, R); g.fillStyle = '#22339c'; blob(g, W, W * .5, H * .56, 30, .3, R, 1.8); g.fillStyle = '#c9efff'; for (let i = 0; i < 9; i++) blob(g, W, R() * W, H * (.2 + R() * .62), 5 + R() * 4, .4, R, 7); },
    moon(g, W, H, R) { g.fillStyle = '#d3d5e0'; g.fillRect(0, 0, W, H); g.fillStyle = '#b3b6c8'; [[.03, .4, 44], [.42, .3, 34], [.6, .6, 46], [.82, .38, 36], [.33, .78, 22]].forEach(([x, y, r]) => blob(g, W, x * W, y * H, r, .5, R, 1.5)); for (let i = 0; i < 15; i++) { const x = W * R(), y = H * (.16 + R() * .7); if (Math.abs(x - W * .25) < 62 && y < H * .72 && y > H * .3) continue; crater(g, W, x, y, 6 + R() * 13, '#9a9db3', '#f1f2f8'); } },
    sun(g, W, H, R) { g.fillStyle = '#ffc824'; g.fillRect(0, 0, W, H); g.fillStyle = '#ffdf5e'; for (let i = 0; i < 16; i++) blob(g, W, R() * W, R() * H, 12 + R() * 20, .7, R, 1.6); g.fillStyle = '#ff9d1c'; for (let i = 0; i < 12; i++) blob(g, W, W * (.42 + R() * .66), H * R(), 8 + R() * 14, .8, R, 1.7); },
    pluto(g, W, H, R) { g.fillStyle = '#dcb48c'; g.fillRect(0, 0, W, H); g.fillStyle = '#9b5f45'; for (let i = 0; i < 6; i++) blob(g, W, i / 6 * W + R() * 40, H * .74, 26 + R() * 14, .6, R, 2.2); g.fillStyle = '#efd0ad'; for (let i = 0; i < 5; i++) blob(g, W, R() * W, H * (.15 + R() * .2), 18 + R() * 14, .5, R, 2); for (const o of [-W, 0]) { const x = W * .46 + o, y = H * .5, s = 44; g.fillStyle = '#fff6ea'; g.beginPath(); g.moveTo(x, y + s); g.bezierCurveTo(x - s * 1.7, y - s * .2, x - s * .9, y - s * 1.25, x, y - s * .45); g.bezierCurveTo(x + s * .9, y - s * 1.25, x + s * 1.7, y - s * .2, x, y + s); g.fill(); } },
    mercury(g, W, H, R) { // silver, with many small craters and one bright splash with rays on the side
      g.fillStyle = '#b4bfd0'; g.fillRect(0, 0, W, H); g.fillStyle = '#98a5bb'; for (let i = 0; i < 9; i++) blob(g, W, R() * W, H * (.15 + R() * .7), 16 + R() * 24, .6, R, 1.8); g.fillStyle = '#d5deea'; for (let i = 0; i < 8; i++) blob(g, W, R() * W, H * (.12 + R() * .75), 8 + R() * 12, .6, R, 1.9);
      const x0 = W * .52, y0 = H * .45; g.fillStyle = '#eef4fb'; for (const o of [-W, 0]) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .2, l = 40 + R() * 34; g.beginPath(); g.moveTo(x0 + o + Math.cos(a - .16) * 12, y0 + Math.sin(a - .16) * 12); g.lineTo(x0 + o + Math.cos(a) * l, y0 + Math.sin(a) * l); g.lineTo(x0 + o + Math.cos(a + .16) * 12, y0 + Math.sin(a + .16) * 12); g.fill(); } crater(g, W, x0, y0, 12, '#7f8da6', '#ffffff');
      for (let i = 0; i < 34; i++) { const x = W * R(), y = H * (.12 + R() * .76), r = 3 + R() * 6; if (Math.abs(x - W * .25) < 66 && y < H * .74 && y > H * .3) continue; crater(g, W, x, y, r, '#8290a8', '#dfe7f1'); }
    },
    venus(g, W, H, R) { // thick cream clouds, stirred into swirls
      bands(g, W, H, [['#e3bd7c', .13], ['#f6e2b5', .15], ['#ecca8e', .11], ['#fbeccb', .2], ['#efd09a', .12], ['#f8e6bd', .13], ['#d9ab6c', .16]], 13, R); g.lineCap = 'round';
      const swirl = (x, y, r, c, w, s) => { g.strokeStyle = c; g.lineWidth = w; for (const o of [-W, 0, W]) { g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU * 1.9 * s, q = r * i / 40; g.lineTo(x + o + Math.cos(a) * q * 1.35, y + Math.sin(a) * q); } g.stroke(); } };
      for (const [x, y, r, c, s] of [[.5, .5, 40, '#b98ae6', 1], [.74, .34, 27, '#fff6e0', -1], [.78, .7, 30, '#c79b5e', 1], [.98, .55, 26, '#fff6e0', 1], [.41, .8, 22, '#fff6e0', -1], [.61, .8, 17, '#c79b5e', -1], [.07, .8, 19, '#c9a2ee', 1], [.43, .22, 20, '#c79b5e', 1]]) swirl(W * x, H * y, r, c, 7, s);
    },
    uranus(g, W, H, R) { // pale and smooth; its bands lean over, like the planet does
      g.fillStyle = '#b3eef0'; g.fillRect(0, 0, W, H); const lean = (x, w, c) => { g.fillStyle = c; for (const o of [-W, 0, W]) { g.beginPath(); g.moveTo(x + o + 95, 0); g.lineTo(x + o + 95 + w, 0); g.lineTo(x + o - 95 + w, H); g.lineTo(x + o - 95, H); g.fill(); } };
      for (const [x, w, c] of [[.02, 34, '#c9f7f6'], [.13, 20, '#a2e4e9'], [.25, 46, '#c3f5f4'], [.4, 30, '#93dbe4'], [.5, 44, '#7fcddb'], [.62, 22, '#d6fbfa'], [.7, 40, '#93dbe4'], [.84, 26, '#7fcddb'], [.92, 18, '#d6fbfa']]) lean(W * x, w, c);
      g.fillStyle = '#eafffe'; for (let i = 0; i < 7; i++) blob(g, W, W * (.42 + R() * .66), H * (.2 + R() * .6), 5 + R() * 5, .4, R, 3.4);
    },
    titan(g, W, H, R) { // thick orange mist in soft layers, with dark dunes and lakes showing through
      bands(g, W, H, [['#c86a1c', .12], ['#ee9a3a', .13], ['#f9b75a', .14], ['#f2a445', .16], ['#fbc271', .12], ['#e98f31', .14], ['#b95d18', .19]], 9, R); g.fillStyle = '#a4501a'; for (const [x, y, r] of [[.47, .6, 24], [.62, .42, 20], [.8, .62, 26], [.94, .4, 17]]) blob(g, W, W * x, H * y, r, .6, R, 2);
      g.fillStyle = '#4a2a22'; for (const [x, y, r] of [[.55, .36, 9], [.72, .72, 11], [.88, .3, 8]]) blob(g, W, W * x, H * y, r, .7, R, 1.7); g.fillStyle = '#ffe0a8'; for (let i = 0; i < 10; i++) blob(g, W, W * R(), H * (.16 + R() * .68), 4 + R() * 4, .4, R, 6.5);
    },
    io(g, W, H, R) { // sulfur yellow, with rust patches and lava lakes that have a glowing rim; the middle of the face stays clean
      g.fillStyle = '#f9cb3a'; g.fillRect(0, 0, W, H); g.fillStyle = '#ffe37a'; for (let i = 0; i < 9; i++) blob(g, W, R() * W, H * (.12 + R() * .76), 14 + R() * 20, .7, R, 1.9); g.fillStyle = '#ec8a24'; for (let i = 0; i < 9; i++) blob(g, W, W * (.42 + R() * .66), H * (.12 + R() * .76), 14 + R() * 18, .8, R, 1.7); blob(g, W, W * .1, H * .78, 22, .7, R, 1.8); blob(g, W, W * .4, H * .24, 20, .7, R, 1.7);
      for (const [x, y, r] of [[.03, .4, 17], [.45, .62, 20], [.56, .3, 13], [.66, .6, 23], [.8, .34, 18], [.88, .7, 15], [.12, .2, 10], [.38, .82, 13]]) { g.fillStyle = '#d7301f'; blob(g, W, W * x, H * y, r * 1.35, .5, R, 1.4); g.fillStyle = '#43201c'; blob(g, W, W * x, H * y, r * .86, .5, R, 1.4); g.fillStyle = '#ff9a1f'; blob(g, W, W * x, H * y, r * .3, .4, R, 1.6); }
      g.fillStyle = '#c8431c'; g.fillRect(0, 0, W, H * .07); for (let i = 0; i < 6; i++) blob(g, W, i / 6 * W, H * .07, 15, .6, R, 2.4);
    },
    void(g, W, H, R) { // black, with purple light bending round the face in flat rings
      g.fillStyle = '#17111f'; g.fillRect(0, 0, W, H); const x = W * .25, y = H * .52; for (const [r, c] of [[116, '#2a1257'], [99, '#17111f'], [92, '#4a1fa0'], [78, '#6b3bc6'], [62, '#7f52d8']]) for (const o of [0, W]) { g.fillStyle = c; g.beginPath(); g.ellipse(x + o, y, r * 1.02, r * .98, 0, 0, TAU); g.fill(); }
      g.lineCap = 'round'; const sw = (cx, cy, r, c, w, s) => { g.strokeStyle = c; g.lineWidth = w; for (const o of [-W, 0]) { g.beginPath(); for (let i = 0; i <= 44; i++) { const a = i / 44 * TAU * 1.6 * s, q = r * (.16 + i / 52); g.lineTo(cx + o + Math.cos(a) * q * 1.3, cy + Math.sin(a) * q); } g.stroke(); } };
      sw(W * .75, H * .5, 66, '#6b2bff', 9, 1); sw(W * .75, H * .5, 54, '#b98cff', 4, 1); g.fillStyle = '#e6d4ff'; for (let i = 0; i < 26; i++) { const a = W * (.5 + R() * .5), b = H * (.08 + R() * .84); for (const o of [-W, 0]) { g.beginPath(); g.arc(a + o, b, 1.6 + R() * 1.8, 0, TAU); g.fill(); } }
    }
  };
  function planet(id, W = 512, H = 256) { const c = cv(W, H), g = c.getContext('2d'); g.scale(W / 512, H / 256); SKIN[id](g, 512, 256, rng(id.length * 7919 + id.charCodeAt(0) * 31)); return c; }

  /* One shirt cell: u runs round the body, front at a quarter, back at three quarters. */
  function shirt(g, x, y, w, h, kit, num, name, gkCol) {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.scale(w / 384, h / 192); const A = gkCol || kit.a, B = gkCol ? INK : kit.b; g.fillStyle = A; g.fillRect(0, 0, 384, 192); g.fillStyle = B;
    if (!gkCol) switch (kit.pat) {
      case 'stripes': for (let i = 0; i < 12; i++) g.fillRect(i * 32 + 8, 0, 14, 192); g.fillStyle = A; g.fillRect(232, 0, 112, 192); break;
      case 'hoops': for (let i = 0; i < 4; i++) g.fillRect(0, 22 + i * 46, 384, 22); break;
      case 'halves': g.fillRect(96, 0, 96, 192); g.fillRect(288, 0, 96, 192); g.fillStyle = A; g.fillRect(232, 0, 112, 192); break;
      case 'sash': g.beginPath(); g.moveTo(26, 0); g.lineTo(74, 0); g.lineTo(166, 192); g.lineTo(118, 192); g.fill(); g.fillRect(0, 0, 384, 16); break;
      case 'chevron': for (const o of [-96, 96, 288, 480]) { g.beginPath(); g.moveTo(o - 96, 46); g.lineTo(o, 118); g.lineTo(o + 96, 46); g.lineTo(o + 96, 84); g.lineTo(o, 156); g.lineTo(o - 96, 84); g.fill(); } g.fillStyle = A; g.fillRect(230, 0, 116, 192); break;
      case 'band': g.fillRect(0, 74, 384, 46); g.fillStyle = A; g.fillRect(230, 0, 116, 192); break;
      case 'burst': for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; g.beginPath(); g.moveTo(96, 100); g.lineTo(96 + Math.cos(a) * 190, 100 + Math.sin(a) * 190); g.lineTo(96 + Math.cos(a + .2) * 190, 100 + Math.sin(a + .2) * 190); g.fill(); } g.beginPath(); g.arc(96, 100, 26, 0, TAU); g.fill(); g.fillStyle = A; g.fillRect(226, 0, 124, 192); break;
      case 'bolt': g.beginPath(); [[112, 8], [58, 104], [92, 104], [70, 186], [138, 80], [102, 80], [134, 8]].forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.fill(); g.fillRect(0, 0, 14, 192); g.fillRect(178, 0, 28, 192); g.fillRect(370, 0, 14, 192); break;
      case 'swirl': g.strokeStyle = B; g.lineCap = 'round'; g.lineWidth = 15; g.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU * 2.1, q = 4 + i * 1.12; g.lineTo(96 + Math.cos(a) * q, 98 + Math.sin(a) * q); } g.stroke(); g.fillRect(0, 0, 384, 15); g.fillRect(0, 178, 384, 14); break;
      case 'ring': g.save(); g.translate(96, 100); g.rotate(-.62); g.strokeStyle = B; g.lineWidth = 13; g.beginPath(); g.ellipse(0, 0, 74, 25, 0, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 33, 0, TAU); g.fill(); g.strokeStyle = A; g.lineWidth = 23; g.beginPath(); g.ellipse(0, 0, 74, 25, 0, .5, Math.PI - .5); g.stroke(); g.strokeStyle = B; g.lineWidth = 13; g.beginPath(); g.ellipse(0, 0, 74, 25, 0, .2, Math.PI - .2); g.stroke(); g.restore(); g.fillRect(0, 0, 384, 14); break;
      case 'thunder': for (const o of [0, 192]) { g.beginPath(); [[0, 74], [40, 104], [72, 62], [112, 108], [146, 66], [192, 96], [192, 140], [146, 110], [112, 152], [72, 106], [40, 148], [0, 118]].forEach(([x, y], i) => i ? g.lineTo(o + x, y) : g.moveTo(o + x, y)); g.fill(); } g.fillStyle = A; g.fillRect(226, 0, 124, 192); g.fillStyle = B; g.fillRect(0, 0, 384, 18); break;
      case 'lava': g.beginPath(); g.moveTo(0, 0); for (let i = 0; i <= 12; i++) { const h = [30, 86, 34, 118, 40, 66, 28, 104, 34, 78, 30, 96, 30][i], x = i * 32; if (i) g.bezierCurveTo(x - 20, [30, 86, 34, 118, 40, 66, 28, 104, 34, 78, 30, 96, 30][i - 1], x - 12, h, x, h); else g.lineTo(0, h); } g.lineTo(384, 0); g.fill(); g.fillStyle = A; g.fillRect(230, 36, 116, 156); g.fillStyle = B; for (const [x, y, r] of [[96, 142, 7], [160, 104, 6], [34, 128, 6]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } break;
      case 'horizon': g.strokeStyle = B; g.lineCap = 'round'; for (const [r, w, a, e] of [[62, 11, .3, 4.9], [44, 8, 2.2, 7.3], [82, 6, 3.4, 8.2]]) { g.lineWidth = w; g.beginPath(); g.ellipse(96, 100, r, r * .92, 0, a, e); g.stroke(); } g.beginPath(); g.arc(96, 100, 27, 0, TAU); g.fill(); g.fillStyle = A; g.beginPath(); g.arc(96, 100, 18, 0, TAU); g.fill(); g.fillStyle = B; g.fillRect(0, 0, 384, 13); g.fillRect(0, 181, 384, 11); break;
      case 'heart': { const X = 96, Y = 104, s = 40; g.beginPath(); g.moveTo(X, Y + s); g.bezierCurveTo(X - s * 1.7, Y - s * .2, X - s * .9, Y - s * 1.2, X, Y - s * .4); g.bezierCurveTo(X + s * .9, Y - s * 1.2, X + s * 1.7, Y - s * .2, X, Y + s); g.fill(); g.fillRect(0, 0, 384, 14); break; }
    } else { g.fillRect(0, 0, 384, 20); }
    const lum = parseInt(A.slice(1, 3), 16) * .3 + parseInt(A.slice(3, 5), 16) * .59 + parseInt(A.slice(5, 7), 16) * .11; g.fillStyle = lum > 150 ? INK : '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 86px Unbounded, Arial Black, sans-serif'; g.fillText(num, 288, 118); g.font = '800 23px Unbounded, Arial, sans-serif'; let n = name.toUpperCase(); const mw = g.measureText(n).width; if (mw > 108) g.font = `800 ${Math.floor(23 * 108 / mw)}px Unbounded, Arial, sans-serif`; g.fillText(n, 288, 52);
    g.restore();
  }

  const ADS = [['Comet Cola', '#ff5136', '#ffffff'], ['Black Hole Pizza', '#1b1a3a', '#ffc72e'], ['Rocket Boots', '#ffc72e', '#1b1a3a'], ['Lunar Cheese', '#ffffff', '#2f6bff'], ['Asteroid Belts', '#2f6bff', '#ffffff'], ['Space Taxi', '#14b8a0', '#ffffff'], ['Meteor Shower Gel', '#ffffff', '#ff5136'], ['Alien Airlines', '#8b5cf6', '#ffffff']];
  function boards() { // a long strip with all adverts
    const c = cv(4096, 128), g = c.getContext('2d'), w = 512; ADS.forEach(([t, a, b], i) => { g.fillStyle = a; g.fillRect(i * w, 0, w, 128); g.fillStyle = b; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 58; g.font = `900 ${s}px Unbounded, Arial Black, sans-serif`; const m = g.measureText(t).width; if (m > w - 60) { s = s * (w - 60) / m; g.font = `900 ${s}px Unbounded, Arial Black, sans-serif`; } g.fillText(t, i * w + w / 2, 68); }); return c;
  }
  // Comic star used when somebody gets kicked.
  function star(txt, col, sub) { const c = cv(256, 256), g = c.getContext('2d'); g.translate(128, 128); g.beginPath(); for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, r = i % 2 ? 76 : 118 - (i % 4) * 6; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.lineJoin = 'round'; g.lineWidth = 14; g.strokeStyle = INK; g.stroke(); g.fillStyle = col; g.fill(); g.scale(.68, .68); g.beginPath(); for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + .1, r = i % 2 ? 76 : 116; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = sub; g.fill(); if (txt) { g.scale(1.47, 1.47); g.rotate(-.12); g.font = '900 50px Unbounded, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 12; g.strokeText(txt, 0, 4); g.fillStyle = '#fff'; g.fillText(txt, 0, 4); } return c; }
  function ballSkin() { const c = cv(256, 128), g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 128); g.fillStyle = INK; const pt = [[0, .5], [.2, .27], [.4, .5], [.6, .27], [.8, .5], [.1, .78], [.3, .73], [.5, .78], [.7, .73], [.9, .78], [.02, .2]]; for (const [u, v] of pt) for (const o of [-256, 0, 256]) { g.beginPath(); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](u * 256 + o + Math.cos(a) * 17, v * 128 + Math.sin(a) * 13); } g.fill(); } g.fillRect(0, 0, 256, 7); g.fillRect(0, 121, 256, 7); return c; }

  G.ART = { INK, planet, shirt, boards, star, ballSkin, cv, rng, ADS };
})(window);

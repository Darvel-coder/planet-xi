/* PLANET XI - which shirts the two teams wear. No pictures here, so it can be tested on its own.
   Colours are compared the way eyes see them (OKLab): how light they are, and which colour they have. */
(function (G) {
  'use strict';
  const D = typeof module !== 'undefined' ? require('./data.js') : G.PXI, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  // How much of the shirt is the main colour, measured on the real shirts.
  const SHARE = { sash: .8, stripes: .66, hoops: .54, halves: .64, chevron: .86, band: .81, burst: .67, heart: .88, bolt: .78, swirl: .74, ring: .84, thunder: .75, lava: .7, horizon: .77 };
  const NAME = ['Home', 'Away', 'Third'], memo = {};
  const lab = h => memo[h] || (memo[h] = (() => { const [r, g, b] = [1, 3, 5].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; })());
  const far = (p, q) => Math.hypot((p[0] - q[0]) * 1.1, (p[1] - q[1]) * 1.7, (p[2] - q[2]) * 1.35), mix = (p, q, t) => p.map((v, i) => v * t + q[i] * (1 - t));
  // From the TV camera a player is one small shape: mostly shirt, then shorts and socks.
  const body = k => mix(mix(lab(k.a), lab(k.b), SHARE[k.pat] || .75), mix(lab(k.c), lab(k.s), .6), .72);
  // 0: the same. About 0.3 and more: nobody mixes them up.
  const diff = (k, q) => .5 * far(lab(k.a), lab(q.a)) + .5 * far(body(k), body(q));
  const turf = st => st ? mix(lab(st.turf[0]), lab(st.turf[1]), .5) : null, seen = (k, st) => st ? .6 * far(lab(k.a), turf(st)) + .4 * far(body(k), turf(st)) : 1;
  const of = (t, n) => n === 2 && t.third || (n === 1 ? t.alt : t.kit), all = t => t.third ? [0, 1, 2] : [0, 1];
  const CLASH = .3, PALE = .2;
  /* Chooses both kits. want: [n or null, n or null], what a person picked; that one is never changed.
     host: which side plays at home (it keeps its first kit if it can). Everybody wears the home kit unless there is a reason. */
  function pick(a, b, st, want = [null, null], host = 0) {
    let best = null; const need = CLASH + (a.skin && a !== b ? .16 * Math.max(0, 1 - far(lab(a.skin), lab(b.skin)) / .25) : 0); // heads of the same colour need shirts that differ more
    for (const i of want[0] == null ? all(a) : [want[0]]) for (const j of want[1] == null ? all(b) : [want[1]]) {
      const x = of(a, i), y = of(b, j), d = diff(x, y), s = Math.min(seen(x, st), seen(y, st)), change = n => [0, 1, 1.6][n], cost = Math.max(0, need - d) * 60 + Math.max(0, PALE - s) * 30 + change(i) * (host ? 1 : 1.25) + change(j) * (host ? 1.25 : 1);
      if (!best || cost < best.cost - 1e-9) best = { kits: [i, j], d, s, cost, clash: d < CLASH * .8 };
    } return best;
  }
  // The keepers: different from both teams, and from each other if possible.
  const SPARE = ['#39e07a', '#ff5fd0', '#ffe14d', '#2ab7ff', '#ff6a2b', '#8b5cf6', '#f2f4ff', '#1c1a2c'];
  function keepers(a, b, ks, st) {
    const X = [of(a, ks[0]), of(b, ks[1])], out = []; for (const t of [a, b]) { const ok = c => Math.min(...X.map(k => Math.min(far(lab(c), lab(k.a)), far(lab(c), body(k)) + .06)), out.length ? far(lab(c), lab(out[0])) + .12 : 9, st ? far(lab(c), turf(st)) + .12 : 9); out.push(ok(t.gk) >= .24 ? t.gk : SPARE.reduce((m, c) => ok(c) > ok(m) + .001 ? c : m, t.gk)); } return out;
  }
  const K = { pick, keepers, diff, seen, of, all, lab, far, NAME, CLASH, PALE }; D.KIT = K; if (G.PXI) G.PXI.KIT = K;
  if (typeof module !== 'undefined') module.exports = K; void clamp;
})(typeof window !== 'undefined' ? window : globalThis);

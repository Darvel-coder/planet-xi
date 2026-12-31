/* PLANET XI - penalties: what a good one is. Only numbers, so a test can play thousands of them.
   Nothing here is luck that a person cannot see: the mark, the power bar and the moment of the press decide where the ball goes. */
(function (G) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), sg = v => (v < 0 ? -1 : 1);
  const POW = [.36, .64, .84]; // the power bar: weak, good, best, and above the last one too much
  const sk = sho => 1.42 - sho; // about 0.5 for a star striker, 1 for a defender
  // How exact the press must be, in seconds. A better shooter gets more time. [perfect, good]
  const win = sho => [.03 + .032 * sho, .078 + .058 * sho];
  const grade = (e, sho) => { const a = Math.abs(e), w = win(sho); return a <= w[0] ? 2 : a <= w[1] ? 1 : -1; };
  // The mark never stands quite still: nerves. More for weak shooters, while the power goes up, and late in a shoot-out.
  const sway = (t, sho, load, tense) => { const A = (.07 + .24 * (1 - sho)) * (load ? 1.35 : 1) * (1 + .35 * clamp(tense, 0, 1)); return [A * (Math.sin(t * 2.3) + .5 * Math.sin(t * 3.7 + 1)), A * .55 * Math.sin(t * 2.9 + 2)]; };
  // The yellow patch round the mark: half sizes in metres of what a normal press can do.
  const spread = (pw, sho) => { const o = clamp((pw - POW[2]) / .16, 0, 1); return [(.2 + pw * .42) * sk(sho), (.14 + pw * .3 + o * .7) * sk(sho)]; };
  /* Where the ball really goes. e: seconds beside the right moment (plus is late), null when nobody pressed.
     Late: it flies outside and high. Early: it drops towards the middle, and slower. */
  function miss(a, e, sho) {
    const pw = clamp(a.power, 0, 1), s = sg(a.tz), k = sk(sho), over = clamp((pw - POW[2]) / .16, 0, 1); let dz = 0, dy = 0, boost = 1;
    if (e == null) { dz = -a.tz * .24; boost = .9; } else { const w = win(sho), r = clamp((Math.abs(e) - w[0]) / .2, 0, 1); if (r <= 0) { boost = 1.06; } else if (e > 0) { dz = s * r * (.7 + pw * 1.5) * k; dy = r * (.5 + pw * 1.7) * k; } else { dz = -s * r * Math.min(Math.abs(a.tz), 2.6) * .8 * Math.sqrt(k); dy = (.75 - a.ty) * r * .7; boost = 1 - .32 * r; } }
    dz += s * over * .95 * k; // too much power drags it outside too
    return { dz, dy: dy + over * over * (.4 + .95 * k), boost };
  }
  /* The keeper's chance to go the right way. lv: 0 easy to 2 hard. tell: how long the mark showed the same corner (0 to 1).
     same: how many of the last shots went there. q: how clean the kick was. */
  function read(o) {
    const base = o.mid ? [.24, .3, .36][o.lv] : [.24, .34, .43][o.lv];
    return clamp(base + (o.tell || 0) * [.16, .24, .32][o.lv] + Math.min(2, o.same || 0) * [.05, .09, .13][o.lv] + (o.q === -1 ? .12 : o.q === 2 ? -.07 : o.q === 0 ? .05 : 0), .08, .88);
  }
  const soft = (pw, lv) => (pw < POW[0] ? [.45, .6, .75][lv] : 0); // a weak shot: the keeper simply waits for it
  const P = { POW, win, grade, sway, spread, miss, read, soft, sk }; G.PEN = P; if (typeof module !== 'undefined') module.exports = P;
})(typeof window !== 'undefined' ? window : globalThis);

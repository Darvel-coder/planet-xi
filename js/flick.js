/* PLANET XI - the free-kick flick: pull back for power, to the side for curl, then flick forward when the ring meets the ball.
   Only numbers in here, so mouse, finger and right stick all behave the same, and a test can play it without a page.
   Everything is measured against `full` (a share of the screen) and against time, never in raw mouse speed: a fast hand gets no bonus. */
(function (G) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), hyp = Math.hypot;
  const MIN = .16, WIN = [.055, .13], BEATS = [1, 1.95, 2.8, 3.55]; // the ring closes at these seconds, then every .7 s: waiting gets harder
  const beat = i => i < 4 ? BEATS[i] : 3.55 + (i - 3) * .7;
  class Flick {
    // sg: +1 when forward is up the screen, -1 for the person on the other side of the table. now in ms.
    constructor(x, y, now, full, sg = 1) { this.x = x; this.y = y; this.full = full; this.sg = sg; this.p = [[x, y, now]]; this.t0 = 0; this.turn = { x, y, t: now, i: 0 }; this.go = false; this.done = null; }
    len(q) { return hyp(q[0] - this.x, q[1] - this.y); }
    get pulled() { return hyp(this.turn.x - this.x, this.turn.y - this.y) / this.full; }
    get ready() { return this.pulled >= MIN; }
    get power() { return clamp((this.pulled - MIN) / (1 - MIN), 0, 1); }
    // How far to the side it was pulled: -1 left to 1 right, as the kicker sees it. The ball swings out on that side.
    get side() { const dx = (this.turn.x - this.x) * this.sg, dy = (this.turn.y - this.y) * this.sg, a = Math.atan2(dx, Math.max(dy, .001)), m = Math.abs(a) - .16; return m <= 0 ? 0 : clamp(m / .75, 0, 1) * Math.sign(a) * clamp(this.pulled / .35, 0, 1); }
    // The ring: 1 far out, 0 on the ball. e: seconds from the nearest meeting point (minus is early).
    ring(now) { if (!this.t0) return null; const s = (now - this.t0) / 1000; let i = 0; while (s > beat(i) + .13) i++; const from = i ? beat(i - 1) + .13 : 0; let e = s - beat(i), n = i; if (i) { const l = s - beat(i - 1); if (Math.abs(l) < Math.abs(e)) { e = l; n = i - 1; } } return { k: clamp((beat(i) - s) / (beat(i) - from), 0, 1), e, i, n }; }
    grade(e) { const a = Math.abs(e); return a <= WIN[0] ? 2 : a <= WIN[1] ? 1 : a <= .26 ? 0 : -1; }
    // Feeds one point. Returns the kick once the pointer comes back through the start.
    move(x, y, now) {
      if (this.done) return null; const P = this.p, last = P[P.length - 1]; if (!this.go && now - last[2] > 27) { P.push([last[0], last[1], now - 25]); this.turn.t = now - 25; this.turn.i = P.length - 1; return this.move(x, y, now); } /* a hand that holds still sends nothing: it was here until just now */ P.push([x, y, now]); if (P.length > 400) { P.splice(1, 100); this.turn.i = Math.max(1, this.turn.i - 100); }
      let k = P.length - 2; while (k > 0 && now - P[k][2] < 24) k--; const q = P[k], d = this.len(P[P.length - 1]), T = this.turn, tl = hyp(T.x - this.x, T.y - this.y), ux = tl ? (T.x - this.x) / tl : 0, uy = tl ? (T.y - this.y) / tl : 0, at = c => (c[0] - this.x) * ux + (c[1] - this.y) * uy, line = tl * .12, v = (at(q) - at([x, y])) / Math.max(.008, (now - q[2]) / 1000) / this.full;
      if (tl / this.full >= MIN && at([x, y]) <= line && now - T.t <= 500 && this.go | v > 1.1) { const a = at(last), b = at([x, y]), f = a > b ? clamp((a - line) / (a - b), 0, 1) : 1; return this.kick([last[0] + (x - last[0]) * f, last[1] + (y - last[1]) * f, last[2] + (now - last[2]) * f], true); }
      if (v > 1.1 && now - T.t <= 500) { this.go = true; return null; } // on its way forward
      this.go = false; const l = d / this.full, m = l > 1 ? 1 / l : 1; this.turn = { x: this.x + (x - this.x) * m, y: this.y + (y - this.y) * m, t: now, i: P.length - 1 }; if (!this.t0 && l >= MIN) this.t0 = now; if (l < MIN * .6) this.t0 = 0; return null;
    }
    // The button or the finger comes up. Still pulled: the ball goes like from a slingshot, but only a real flick can be perfect.
    up(now) { if (this.done || !this.ready) return null; const c = this.p[this.p.length - 1]; return this.kick([c[0], c[1], now], this.go); }
    kick(c, flick) {
      const T = this.turn, r = this.ring(c[2]) || { e: -1 }, sg = this.sg; let q = this.grade(r.e), bow = 0, off = 0; if (!flick) q = Math.min(q, 1);
      else { // the shape of the flick: an arc adds curl, a crooked one pushes the ball that way
        const dx = c[0] - T.x, dy = c[1] - T.y, L = hyp(dx, dy) || 1, bx = this.x - T.x, by = this.y - T.y, B = hyp(bx, by) || 1; for (const q of this.p.slice(T.i)) { if (q[2] > c[2]) break; const w = ((q[0] - T.x) * -dy + (q[1] - T.y) * dx) / L / L; if (Math.abs(w) > Math.abs(bow)) bow = w; } const a = Math.asin(clamp((bx * dy - by * dx) / (L * B), -1, 1)); off = L > B * .4 ? Math.sign(a) * clamp((Math.abs(a) - .21) / .6, 0, 1) : 0; }
      const arc = Math.abs(bow) < .07 ? 0 : clamp((Math.abs(bow) - .07) / .28, 0, 1) * Math.sign(bow); void sg; // both already are as the kicker sees them: a half turn changes nothing
      return this.done = { power: this.power, curl: clamp(this.side + arc * .8, -1, 1), off, q, e: r.e, flick, arc };
    }
  }
  Flick.beat = beat; Flick.MIN = MIN; Flick.WIN = WIN; G.Flick = Flick; if (typeof module !== 'undefined') module.exports = Flick;
})(typeof window !== 'undefined' ? window : globalThis);

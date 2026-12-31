/* PLANET XI - the drive to an away match: the road and how the van moves. No pictures here, so it can be tested on its own.
   Metres and seconds. A heading h looks along (cos h, sin h), like in the match engine. */
(function (G) {
  'use strict';
  const PI = Math.PI, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, hyp = Math.hypot, wrap = d => Math.atan2(Math.sin(d), Math.cos(d)), sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const ROAD = 5, EDGE = 13.5, YARD = 24, STEP = 2; // half the road, how far you may leave it, the same at both ends, metres between two road points

  /* The way there is about 40 seconds long, the way back about half of that. mir: the same road, mirrored. */
  const OUT = [[-14, 0], [0, 0], [60, 0], [125, 22], [172, 78], [235, 104], [300, 72], [352, 14], [420, 2], [482, 44], [520, 108], [584, 140], [650, 132], [700, 128], [716, 127]], HOME = [[-14, 0], [0, 0], [55, 0], [118, -24], [176, -14], [226, 34], [286, 56], [350, 44], [402, 40], [418, 40]];
  class Road {
    constructor(back, mir = false) {
      const P = (back ? HOME : OUT).map(([x, z]) => [x, mir ? -z : z]), raw = []; this.back = !!back; this.p = [];
      for (let i = 1; i < P.length - 2; i++) { const [a, b, c, d] = [P[i - 1], P[i], P[i + 1], P[i + 2]], n = 60; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, f = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3); raw.push([f(0), f(1)]); } } raw.push(P[P.length - 2]);
      let need = 0, len = 0; for (let i = 1; i < raw.length; i++) { const a = raw[i - 1], b = raw[i], d = hyp(b[0] - a[0], b[1] - a[1]); while (need <= len + d && d > 0) { const t = (need - len) / d; this.p.push({ x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t), s: need }); need += STEP; } len += d; }
      const n = this.n = this.p.length; this.L = (n - 1) * STEP; this.p.forEach((q, i) => { const a = this.p[Math.max(0, i - 1)], b = this.p[Math.min(n - 1, i + 1)], l = hyp(b.x - a.x, b.z - a.z); q.tx = (b.x - a.x) / l; q.tz = (b.z - a.z) / l; q.h = Math.atan2(q.tz, q.tx); }); this.p.forEach((q, i) => { const a = this.p[Math.max(0, i - 4)], b = this.p[Math.min(n - 1, i + 4)]; q.k = wrap(b.h - a.h) / Math.max(STEP, b.s - a.s); }); // k: how sharp the bend is, plus or minus
      this.hump = (back ? [.36] : [.3, .66]).map(f => this.p[Math.round(n * f)]);
    }
    // The nearest point of the road: { i, s, d } where d is to the right of it. from: where it was last time.
    near(x, z, from = -1) {
      let a = 0, b = this.n - 1, bi = 0, bd = 1e9; if (from >= 0) { a = Math.max(0, from - 14); b = Math.min(b, from + 14); } for (let i = a; i <= b; i++) { const q = this.p[i], d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < bd) { bd = d; bi = i; } }
      const q = this.p[bi], f = (x - q.x) * q.tx + (z - q.z) * q.tz, side = (z - q.z) * q.tx - (x - q.x) * q.tz; return { i: bi, q, s: clamp(q.s + f, 0, this.L), d: side, far: Math.sqrt(bd) };
    }
    wide(s) { return s > this.L / 2 ? lerp(15, EDGE, sm((this.L - s) / 34 - .25)) : lerp(YARD, EDGE, sm(s / 34 - .25)); } // more room at the club and at the stadium
    // Long, soft waves in the land: the road goes over them.
    land(x, z) { return 2.3 * Math.sin(x * .0135 + 1) * Math.cos(z * .017) + 1.1 * Math.sin(x * .029 + z * .021); }
    // Two humps to jump over.
    bump(x, z) { let y = 0; for (const q of this.hump) { const a = (x - q.x) * q.tx + (z - q.z) * q.tz, b = (z - q.z) * q.tx - (x - q.x) * q.tz; if (Math.abs(a) < 16 && Math.abs(b) < 9) y += 1.25 * Math.exp(-a * a / 26) * (1 - sm((Math.abs(b) - 5) / 4)); } return y; }
    h(x, z) { return this.land(x, z) + this.bump(x, z); }
  }

  /* An arcade van: it always goes where you point it, slides when you pull the handbrake, and cannot fall over. */
  const TOP = 27, REV = -8, BUS = { f: 6.2, r: 4.4, w: 1.28 }; // the coach: metres in front of and behind the point it turns around, half its width
  class Van {
    constructor(road, o = {}) { this.r = road; this.g = 21 * (o.g || 1); this.ice = !!o.ice; this.cones = o.cones || []; this.ev = []; this.t = 0; this.stuck = 0; this.resets = 0; this.i = 0; this.air = false; this.airT = 0; this.drift = 0; this.st = this.pitch = this.roll = this.spin = this.bob = 0; this.put(road.p[Math.min(4, road.n - 1)]); }
    put(q) { this.x = q.x; this.z = q.z; this.a = q.h; this.i = this.r.p.indexOf(q); this.vx = this.vz = this.vy = 0; this.y = this.r.h(q.x, q.z); this.yaw = 0; this.v = this.side = 0; this.stuck = 0; this.air = false; this.airT = 0; this.drift = 0; this.nr = this.r.near(this.x, this.z, this.i, this.a); }
    // Back on the road, looking the right way.
    reset() { const q = this.r.spot ? this.r.spot(this) : this.r.p[clamp(this.nr.i, 2, this.r.n - 8)]; this.put(q); this.resets++; this.ev.push({ t: 'reset' }); }
    // I: { gas, brake, steer (-1 left to 1 right), hand }
    step(I, dt) {
      const r = this.r; this.t += dt; const nr = this.nr = r.near(this.x, this.z, this.i, this.a), R = nr.r || r; this.i = nr.i; let c = Math.cos(this.a), s = Math.sin(this.a), f = this.vx * c + this.vz * s, l = this.vz * c - this.vx * s; // f: forwards, l: to the right
      const off = nr.r ? nr.off : Math.abs(nr.d) > ROAD + .6 && nr.s > 14 && nr.s < r.L - 14, gas = clamp(I.gas || 0, 0, 1), br = clamp(I.brake || 0, 0, 1), hand = !!I.hand && !this.air, top = off ? 15 : nr.top || TOP; this.off = off;
      let want = clamp(I.steer || 0, -1, 1); if (!nr.free) { const q = R.p[Math.min(R.n - 1, nr.i + 5)], e = wrap(q.h - this.a), help = Math.abs(want) < .1 ? .3 : .1; if (f > 5 && Math.abs(e) < 1.5) want = clamp(want + clamp(e * 1.3 - clamp((nr.d - (nr.lane || 0)) / 9, -.8, .8) * .4, -1, 1) * help, -1, 1); } /* a little help: the wheel leans towards the road, more when you let go of it */ this.st += clamp(want - this.st, -(Math.abs(want) < Math.abs(this.st) ? 7.5 : 4.6) * dt, (Math.abs(want) < Math.abs(this.st) ? 7.5 : 4.6) * dt);
      const f0 = f; if (!this.air) {
        if (gas > 0) f += (f < 0 ? 24 : 12.5 * (1 - Math.max(0, f) / top)) * gas * dt; if (br > 0) f += f > .6 ? -Math.min(f, 25 * br * dt) : f > REV ? -9 * br * dt : 0; if (!gas && !br) f -= Math.sign(f) * Math.min(Math.abs(f), (2.4 + Math.abs(f) * .09) * dt); if (f > top) f -= (off ? 13 : 5) * dt; if (hand) f -= Math.sign(f) * Math.min(Math.abs(f), (gas ? 5.5 : 9) * dt);
        const v = Math.abs(f), turn = lerp(.142, .044, clamp(v / TOP, 0, 1)) * (hand ? 1.45 : 1), y = f * this.st * turn; this.yaw += (y - this.yaw) * Math.min(1, dt * (hand ? 7 : 11)); const grip = (hand ? 1.5 : this.ice ? 3.6 : 7.5) * (off ? .8 : 1); l *= Math.exp(-grip * dt);
      } else this.yaw *= Math.exp(-1.2 * dt);
      this.vx = c * f - s * l; this.vz = s * f + c * l; this.a = wrap(this.a + this.yaw * dt); c = Math.cos(this.a); s = Math.sin(this.a); this.x += this.vx * dt; this.z += this.vz * dt;
      // the edge of the world is soft: it pushes back along the rocks and never holds on
      const n2 = r.near(this.x, this.z, this.i, this.a), lim = n2.lim || r.wide(n2.s), ox = this.x - n2.q.x, oz = this.z - n2.q.z, od = hyp(ox, oz); if (od > lim) { const nx = ox / od, nz = oz / od, w = this.vx * nx + this.vz * nz; this.x = n2.q.x + nx * lim; this.z = n2.q.z + nz * lim; if (w > 0) { this.vx -= nx * w * 1.25; this.vz -= nz * w * 1.25; if (w > 3) this.ev.push({ t: 'hit', v: w }); const tq = wrap(Math.atan2(this.vz, this.vx) - this.a); if (f > 3 && Math.abs(tq) < 1.4) this.a = wrap(this.a + tq * Math.min(1, dt * 6)); } }
      if (r.net) for (const q of [BUS.f - .6, -BUS.r + .6]) { const C = Math.cos(this.a), Z = Math.sin(this.a), x = this.x + C * q, z = this.z + Z * q, m = r.near(x, z, 0, this.a), L = m.lim + .9, d = m.d; if (m.node || m.far <= L || Math.abs(d) < L) continue; const nx = -m.q.tz * Math.sign(d), nz = m.q.tx * Math.sign(d), o = Math.min(1, Math.abs(d) - L), w = this.vx * nx + this.vz * nz; this.x -= nx * o * .7; this.z -= nz * o * .7; this.a = wrap(this.a - Math.sign(q) * (nz * C - nx * Z) * Math.min(.05, o * .06)); if (w > 0) { this.vx -= nx * w * 1.1; this.vz -= nz * w * 1.1; if (w > 3) this.ev.push({ t: 'hit', v: w }); } }
      // up and down
      const gy = r.h(this.x, this.z), vg = (gy - (this.gy ?? gy)) / dt; this.gy = gy; if (this.air) { this.vy -= this.g * dt; this.y += this.vy * dt; this.airT += dt; if (this.y <= gy) { this.y = gy; this.air = false; this.bob = -Math.min(.32, Math.max(0, vg - this.vy) * .035); if (this.airT > .22) this.ev.push({ t: 'land', air: this.airT }); this.vy = vg; this.airT = 0; } } else { if (this.vy - this.g * dt > vg + .35 && this.y > gy - .02 && hyp(this.vx, this.vz) > 9) { this.air = true; this.vy -= this.g * dt; this.y += this.vy * dt; } else { this.vy = clamp(vg, -14, 14); this.y = gy; } }
      f = this.vx * c + this.vz * s; l = this.vz * c - this.vx * s; this.v = f; this.side = l; this.spin += f * dt / .52;
      // body: it leans out of the bend, dips when braking and follows the ground
      const ga = r.h(this.x + c * 3.3, this.z + s * 3.3), gb = r.h(this.x - c * 2, this.z - s * 2), gl = r.h(this.x + s * 1.1, this.z - c * 1.1), gr = r.h(this.x - s * 1.1, this.z + c * 1.1), tp = this.air ? clamp(this.vy * .03, -.22, .2) : Math.atan2(ga - gb, 5.3) + clamp((f - f0) / dt * .0026, -.05, .036), tr = (this.air ? 0 : Math.atan2(gl - gr, 2.2)) + clamp(this.yaw * f * .0044, -.095, .095); this.pitch += (tp - this.pitch) * Math.min(1, dt * 9); this.roll += (tr - this.roll) * Math.min(1, dt * 8); this.bob += -this.bob * Math.min(1, dt * 7);
      // a slide counts when it is long and fast
      if (!this.air && Math.abs(l) > 3.2 && f > 7) { this.drift += dt; if (this.drift > .55 && !this.said) { this.said = 1; this.ev.push({ t: 'drift' }); } } else if (Math.abs(l) < 1.5) { this.drift = 0; this.said = 0; }
      for (const k of this.cones) { if (k.on) { k.vy -= this.g * dt; k.x += k.vx * dt; k.z += k.vz * dt; k.y += k.vy * dt; k.r += k.w * dt; const q = r.h(k.x, k.z); if (k.y < q) { k.y = q; k.vy = Math.abs(k.vy) > 2 ? -k.vy * .35 : 0; k.vx *= .6; k.vz *= .6; k.w *= .5; if (hyp(k.vx, k.vz) < .4 && !k.vy) k.on = 0; } continue; }
        const dx = k.x - this.x, dz = k.z - this.z, a = dx * c + dz * s, b = dz * c - dx * s; if (!k.hit && a < BUS.f + .3 && a > -BUS.r - .2 && Math.abs(b) < 1.5 && this.y - k.y < 1 && hyp(this.vx, this.vz) > 1) { k.on = k.hit = 1; const w = hyp(this.vx, this.vz); k.vx = this.vx * .75 - s * Math.sign(b) * 3; k.vz = this.vz * .75 + c * Math.sign(b) * 3; k.vy = 3 + w * .2; k.w = 6 + w * .3; k.ax = Math.atan2(k.vz, k.vx); this.ev.push({ t: 'cone' }); } }
      // stuck: gas, but nothing moves
      this.stuck = (gas > .3 || br > .3) && hyp(this.vx, this.vz) < .9 ? this.stuck + dt : 0; if (this.stuck > 2.6) this.reset();
      if (!nr.r) { this.wrong = f > 4 && Math.cos(this.a - nr.q.h) < -.3 ? (this.wrong || 0) + dt : 0; this.left = Math.max(0, r.L - 6 - nr.s); }
    }
  }

  // A pose on the road: s metres along it, d metres to the right of the middle.
  const pose = (r, s, d) => { const f = clamp(s / (r.st || STEP), 0, r.n - 1.001), i = Math.floor(f), t = f - i, a = r.p[i], b = r.p[i + 1], h = a.h + wrap(b.h - a.h) * t, x = lerp(a.x, b.x, t) - Math.sin(h) * d, z = lerp(a.z, b.z, t) + Math.cos(h) * d; return { x, z, h, y: r.h(x, z) }; };
  /* A fan in a small car who wants a photo. Happens at most once in a journey.
     wait - come (catches up) - ask (drives beside you) - pull (the van stops by itself, and the clock stands still) - photo - go (drives on) - bye - end. */
  const SIDE = 7, ASK = 10, SHOT = 3.5, LONG = 6.2; // where the van stands, seconds to answer, when the camera clicks, length of the stop
  class Fan {
    constructor(trip, at) { this.T = trip; this.at = at; this.st = 'wait'; this.t = 0; this.s = this.d = this.v = 0; this.near = 0; this.on = false; }
    get hold() { return this.busy; } // the kick-off waits while the van stands. While he only asks you are still driving, so the clock runs
    get busy() { return this.st === 'pull' || this.st === 'photo'; } // the van drives itself
    get r() { return this.rd || this.T.road; }
    get side0() { return this.rd ? this.rd.type === 'hw' ? this.rd.half - 1 : this.rd.half + 2 : SIDE; }
    get last() { const L = this.r.L; return this.T.back ? L - 130 : L - 210; } // too close to the end: no time for a stop
    go(st) { this.st = st; this.t = 0; this.T.van.ev.push({ t: 'fan', st }); }
    // yes or no, only while he asks
    answer(yes) { if (this.st !== 'ask') return false; if (yes) { this.want = 1; } else this.go('bye'); return true; }
    skip() { if (this.st === 'photo' && this.t < LONG - .9) this.t = LONG - .9; }
    // A good place to stop: flat, no hump, no flag pole in the picture.
    place(from) { const r = this.r; let b = from, bc = 1e9; for (let s = from; s < Math.min(from + 46, r.L - 60); s += 2) { const f = Math.abs(((s - 20) % 30 + 30) % 30 - 15), h = Math.min(...r.hump.map(q => Math.abs(q.s - s))), c = (s - from) * .05 + (f < 7 ? 0 : (f - 7) * .6) + (h < 20 ? 30 : 0) + (this.T.signs || []).reduce((a, [w, q]) => a + (w === r && Math.abs(q - s) < 17 ? 40 : 0), 0) + Math.abs(r.p[Math.min(r.n - 1, Math.round(s / (r.st || STEP)))].k) * 90; if (c < bc) { bc = c; b = s; } } return b; }
    step(dt) {
      const T = this.T, v = T.van, n = v.nr; this.t += dt; if (this.st === 'end') return; if (T.net && this.st === 'wait') { if (T.done) this.st = 'end'; else if ((n.r.type === 'hw' || n.r.type === 'out') && !n.free && n.s > 24 && n.r.L - n.s > 225 && v.v > 9 && (this.now || T.t > this.at)) { this.rd = n.r; this.on = true; this.s = Math.max(4, n.s - 44); this.d = -2.6; this.v = Math.max(8, v.v); this.go('come'); } return; }
      const r = this.r; if (T.net && n.r !== r && (this.st === 'come' || this.st === 'ask')) this.go('bye');
      if (this.st === 'wait') { if (T.done || n.s > this.last) { this.st = 'end'; return; } if (n.s > Math.max(48, this.at) && (v.v > 6 || this.now)) { this.on = true; this.s = Math.max(4, n.s - 44); this.d = -2.6; this.v = Math.max(8, v.v); this.go('come'); } return; }
      if (T.done && this.st !== 'bye' && this.st !== 'photo') { this.go('bye'); }
      const side = this.side = this.side || (n.d > 0 ? -1 : 1);
      if (this.st === 'come' || this.st === 'ask') { // beside the van, on the freer side
        if (Math.abs(n.d) > 1.2 && Math.sign(n.d) === side) this.side = -side; const ds = n.s + 1.2 - this.s, want = Math.max(0, v.v + clamp(ds * .9, -12, 12)); this.v += clamp(want - this.v, -26 * dt, 22 * dt); this.s += this.v * dt; const tg = Math.abs(ds) > 12 ? -2.6 : clamp(n.d + this.side * 3.7, -ROAD - 2.5, ROAD + 2.5); this.d += (tg - this.d) * Math.min(1, dt * 3.2);
        const gap = this.d - n.d; if (n.s - this.s < 7.5 && n.s - this.s > -9 && Math.abs(gap) < 2.7) this.d = n.d + (Math.sign(gap) || this.side) * 2.7; // never into the van
        this.near = Math.abs(ds) < 4 ? this.near + dt : 0; if (this.st === 'come') { if (this.near > .5) this.go('ask'); else if (this.t > 16) this.go('bye'); } else { if (n.s > r.L - (T.back ? 90 : 150) || this.t > ASK && !this.want) this.go('bye'); else if (this.want && !v.air) this.pull(); }
      } else if (this.st === 'pull') {
        const q = this.q, u = clamp(this.t / q.T, 0, 1), u2 = u * u, u3 = u2 * u, s = q.s + q.D * (3 * u2 - 2 * u3) + q.v * q.T * (u - 2 * u2 + u3), d = lerp(q.d, this.side0, sm(u * 1.1)); this.van(s, d, dt, q.e * (1 - sm(this.t / .7))); this.follow(s - 9, dt); if (u >= 1) this.go('photo');
      } else if (this.st === 'photo') { this.van(this.q.s + this.q.D, this.side0, dt, 0); this.follow(this.q.s + this.q.D - 9, dt); if (!this.clicked && this.t >= SHOT) { this.clicked = 1; v.ev.push({ t: 'click' }); } if (this.t > LONG) { v.vx = v.vz = v.vy = 0; v.v = 0; v.gy = v.y; v.stuck = 0; if (!T.back && !T.late) T.clock += 2.5; /* getting up to speed again */ this.go('go'); } }
      else if (this.st === 'go') { this.v = 0; if (hyp(v.x - pose(r, this.s, this.d).x, v.z - pose(r, this.s, this.d).z) > 90 || this.t > 25) { this.on = false; this.st = 'end'; } }
      else if (this.st === 'bye') { this.v += clamp(Math.max(0, v.v * .55 - 2) - this.v, -9 * dt, 6 * dt); this.s += this.v * dt; this.d += (clamp(this.d, -ROAD - 1, ROAD + 1) - this.d) * dt; if (n.s - this.s > 75 || this.t > 9) { this.on = false; this.st = 'end'; } }
    }
    pull() { const v = this.T.van, n = v.nr, v0 = Math.max(0, v.vx * Math.cos(n.q.h) + v.vz * Math.sin(n.q.h)), to = this.place(n.s + Math.max(20, v0 * 1.75)), D = to - n.s; this.q = { s: n.s, d: n.d, v: v0, D, T: clamp(2.2 * D / (v0 + 6), 2.2, 6.5), e: wrap(v.a - n.q.h) }; this.go('pull'); }
    // The van on its own: like the neat parking at the end.
    van(s, d, dt, e) { const v = this.T.van, r = this.r, p = pose(r, s, d), x = v.x, z = v.z, m = hyp(p.x - x, p.z - z), a = m > .03 ? Math.atan2(p.z - z, p.x - x) : v.a; v.x = p.x; v.z = p.z; const to = m > .03 ? wrap(a - v.a) : wrap(p.h - v.a) * Math.min(1, dt * 3); v.a = wrap(v.a + to * Math.min(1, m > .03 ? dt * 9 : 1)); void e; v.v = m / dt; v.spin += m / .52; v.y = p.y; v.gy = v.y; v.vy = 0; v.air = false; v.vx = Math.cos(v.a) * v.v; v.vz = Math.sin(v.a) * v.v; v.side = 0; v.yaw = 0; v.st *= .9; v.pitch *= .92; v.roll *= .92; v.bob *= .9; v.nr = this.T.road.near(v.x, v.z, v.i, v.a); v.i = v.nr.i; if (!this.T.net) v.left = Math.max(0, r.L - 6 - v.nr.s); }
    follow(to, dt) { const ds = to - this.s; this.v += clamp(clamp(ds * 1.3, 0, 24) - this.v, -24 * dt, 14 * dt); this.v = Math.max(0, this.v); this.s += this.v * dt; const t = this.T.van.nr.s - this.s > 6.6 ? this.side0 + .3 : this.d; this.d += (t - this.d) * Math.min(1, dt * 1.9); }
    where() { return pose(this.r, this.s, this.d); }
  }

  /* One trip. Rules: get into the box at the end and stop. Nothing is lost by being late. */
  class Trip {
    constructor(o = {}) {
      if (o.city) return; this.back = !!o.back; this.road = new Road(o.back, o.mir); const r = this.road, cones = []; for (const [s, d] of (o.back ? [[34, -6.4], [38, -6.4], [42, -6.4], [r.L - 40, 6.4], [r.L - 36, 6.4], [r.L - 32, 6.4]] : [[34, 6.4], [38, 6.4], [42, 6.4], [46, 6.4], [r.L * .5, -6.6], [r.L * .5 + 5, -6.6], [r.L * .5 + 10, -6.6], [r.L - 46, -6.4], [r.L - 42, -6.4], [r.L - 38, -6.4], [r.L - 34, -6.4], [r.L - 46, 6.4], [r.L - 42, 6.4], [r.L - 38, 6.4]])) { const q = r.p[Math.round(s / STEP)], x = q.x - q.tz * d, z = q.z + q.tx * d; cones.push({ x, z, y: r.h(x, z), vx: 0, vz: 0, vy: 0, r: 0, w: 0, ax: 0, on: 0, hit: 0 }); }
      const e = r.p[r.n - 4]; this.box = { x: e.x, z: e.z, h: e.h }; this.van = new Van(r, { g: o.g, ice: o.ice, cones }); this.clock = o.back ? 0 : 70; this.t = 0; this.done = 0; this.late = false; this.inBox = false; this.ready = 3; this.far = this.van.left = r.L - 6 - this.van.nr.s; this.fan = o.fan ? new Fan(this, r.L * (this.back ? .2 : .2 + .3 * (o.fanAt ?? .5))) : null;
    }
    // From the Admin panel: he comes right now. False when the end of the road is too close.
    callFan() { const f = new Fan(this, 0); if (this.done || this.van.nr.s > f.last - 20) return false; if (this.fan && ['come', 'ask', 'pull', 'photo'].includes(this.fan.st)) return false; f.now = 1; this.fan = f; return true; }
    atEnd() { const v = this.van; return v.nr.s > v.r.L - 24; }
    step(I, dt) {
      this.t += dt; const v = this.van; if (this.done) this.done += dt; else if (!this.back && !(this.fan && this.fan.hold)) { this.clock -= dt; if (this.clock <= 0 && !this.late) { this.late = true; v.ev.push({ t: 'late' }); } }
      if (this.law && this.law.drives) { v.t += dt; return; } if (this.fan && !this.done && !(this.law && this.law.busy && this.fan.st === 'wait')) { this.fan.step(dt); if (this.fan.busy) { v.t += dt; return; } }
      const b = this.box, d = hyp(v.x - b.x, v.z - b.z); this.inBox = d < 5.5; this.rest = this.atEnd() && Math.abs(v.v) < 1.2 ? (this.rest || 0) + dt : 0; if (!this.done && (this.inBox && Math.abs(v.v) < 9.5 || this.rest > .9)) { /* standing still anywhere in the car park counts too */ this.done = dt; this.from = [v.x, v.z, v.a, Math.abs(v.v)]; v.ev.push({ t: 'parked' }); }
      if (this.done) { const q = this.from, t = sm(this.done / 1.1), x = v.x, z = v.z; v.x = lerp(q[0], b.x, t); v.z = lerp(q[1], b.z, t); v.a = q[2] + wrap(b.h - q[2]) * t; v.y = v.r.h(v.x, v.z); v.gy = v.y; v.vx = v.vz = v.vy = 0; v.yaw = 0; v.air = false; v.spin += hyp(v.x - x, v.z - z) / .52; v.v = hyp(v.x - x, v.z - z) / dt; v.pitch *= .9; v.roll *= .9; v.bob *= .9; v.st *= .9; v.left = 0; return; } /* close and slow enough: he parks it neatly himself */
      v.step(I, dt);
    }
  }
  G.DRIVE = { BUS, wrap, Fan, pose, SHOT, LONG, Road, Van, Trip, ROAD, EDGE, STEP, TOP };
  if (typeof module !== 'undefined') module.exports = G.DRIVE;
})(typeof window !== 'undefined' ? window : globalThis);

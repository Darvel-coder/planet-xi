/* PLANET XI - the space police: what counts as an offence, how a stop goes, what the officer says. No pictures here, so it can be tested on its own.
   One stop: call (they come from behind) - follow (you look for a place at the side) - park - out (the officer walks to your window) - talk - reply - ticket - back (you may drive on) - off. */
(function (G) {
  'use strict';
  const D = G.DRIVE, C = G.CITY, { NODE, TYPE } = C, BUS = D.BUS, hyp = Math.hypot, wrap = D.wrap, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const LIMIT = { start: 60, gate: 60, city: 80, link: 80, out: 90, hw: 120 }, OVER = 10; // km/h, and how much more is still fine
  /* what: [on the ticket, coins, can it be only a warning] */
  const LAW = { red: ['Running a red light', 100, 1], minor: ['Minor accident', 75, 1], serious: ['Serious accident', 250, 0], speed: ['Driving much too fast', 100, 1], wrong: ['Driving against the traffic', 150, 0], danger: ['Dangerous driving', 125, 1], ignore: ['Ignoring the police', 300, 0] };
  const pick = (R, l) => l[Math.floor(R() * l.length)];
  /* The officers: different people in the same uniform. kind: how likely a warning is. Each answers A (sorry), B (late), C (our team?) in his own way. */
  const COPS = [
    { id: 'strict', name: 'Captain Vork', no: 'SP-1077', kind: .15, hi: ['Engine off, please.', 'Good evening. Papers... never mind.'], A: ['Sorry does not repair a planet.', 'Good. Then you will also pay politely.'], B: ['Being late does not change the colour of a traffic light.', 'Then leave earlier. I always leave earlier.'], C: ['I support the traffic rules.', 'My team is the law. We never lose.'], bye: ['Drive carefully. I have eyes on four sides.', 'Follow the signs. All of them.'], warn: 'Only a warning. I do not do this often.' },
    { id: 'kind', name: 'Officer Mimi', no: 'SP-2240', kind: .5, hi: ['Hello, hello! Nice coach!', 'Hi there. Everybody all right?'], A: ['Oh, that is nice of you to say.', 'I know, I know. It happens.'], B: ['A match tonight? Then be careful AND quick.', 'I understand. But nobody plays football from a hospital.'], C: ['My son is a huge fan of your goalkeeper.', 'I like every team. Do not tell anybody.'], bye: ['Good luck tonight. Drive carefully!', 'Score one for me!'], warn: 'I will leave it at a warning this time.' },
    { id: 'rival', name: 'Sergeant Blip', no: 'SP-3318', kind: .22, hi: ['Well, well. A football team.', 'I know this coach from television.'], A: ['Sorry? Say that to our defenders last season.', 'Fine, fine. Sign here.'], B: ['Late? What a pity. A real pity.', 'Do not worry, they start without you.'], C: ['I support your rivals, actually.', 'Your team? Ha! No.'], bye: ['Good luck. You will need it.', 'See you at the match. On the other side.'], warn: 'Take the warning before I remember my team.' },
    { id: 'tired', name: 'Officer Ogg', no: 'SP-0042', kind: .36, hi: ['My shift ends in five minutes...', 'Of course. A bus. Of course.'], A: ['Everybody is always sorry.', 'All right. Let us make this short.'], B: ['Everybody is late today. Even me.', 'I have been late since Tuesday.'], C: ['I like chess.', 'Is that the one with the ball?'], bye: ['Please do not make me stop you again.', 'Drive slowly. I am tired of running.'], warn: 'Too much paper. Just a warning.' },
    { id: 'proud', name: 'Inspector Quill', no: 'SP-5150', kind: .28, hi: ['Space police. Do not touch anything.', 'You are transporting an entire football team. Be responsible.'], A: ['Accepted. The ticket stays.', 'A polite driver. That is rare here.'], B: ['Physics does not care about kick-off.', 'Thirty people, one driver. Think about it.'], C: ['I once played on the left wing. Then the wing broke.', 'On duty I am neutral. Off duty you do not want to know.'], bye: ['The galaxy is watching. So am I.', 'You may go. Slowly.'], warn: 'I write it down as a warning. In bold letters.' }
  ];
  const ASK = ['Do you know why I stopped you?', 'Any idea why we are standing here?'], TELL = { red: 'That light was red. Very red.', minor: 'You hit somebody back there.', serious: 'That was a big crash. Everybody all right?', speed: 'My radar nearly melted.', wrong: 'You were on the wrong side of the road.', danger: 'That was not driving. That was chaos.', ignore: 'I have been behind you for a long time!' };

  class Law {
    // T: the journey. rec: { n } how often this club was stopped before, squad: [{ n, o }] names and ratings
    constructor(T, R, o = {}) { this.T = T; this.R = R; this.o = o; this.st = 'off'; this.t = 0; this.cool = 5; this.trail = []; this.len = 0; this.log = []; this.stops = []; this.sum = 0; this.wait = 0; this.car = { x: 0, z: 0, h: 0, v: 0, u: 0, o: 0, br: 0, door: 0, lights: 0, on: false }; this.cop = { x: 0, z: 0, h: 0, on: false, walk: 0, tab: 0 }; this.hot = {}; this.say = []; this.seen = 0; this.near = 999; }
    get busy() { return this.st !== 'off' && this.st !== 'back' && this.st !== 'leave'; }
    get hold() { return this.st === 'park' || this.st === 'out' || this.st === 'talk' || this.st === 'reply' || this.st === 'ticket'; } // the coach stands
    get film() { return this.st === 'out' || this.st === 'talk' || this.st === 'reply' || this.st === 'ticket'; }
    ev(k, d = {}) { this.T.van.ev.push(Object.assign({ t: 'law', k }, d)); }
    go(st) { this.st = st; this.t = 0; this.ev(st); }

    /* ---------- what is an offence ---------- */
    add(k) {
      const T = this.T; if (this.hold) return; const now = T.t, last = this.log[this.log.length - 1]; if (last && last.k === k && now - last.at < 4) return; const x = { k, at: now }; this.log.push(x); this.ev('did', { what: k });
      if (this.st === 'follow' || this.st === 'call') { if (this.case.length < 3 && !this.case.some(q => q.k === k)) this.case.push(x); return; } if (this.st !== 'off' || this.cool > 0 || this.stops.length >= 2 || T.done || T.van.nr.r.type === 'gate' || T.fan && T.fan.on || T.gps.dist < 170) return; this.case = [x]; x.stop = true; this.go('call'); this.delay = 1.2; this.warned = 0; this.ig = 0;
    }
    // js/city.js tells about a crash: e.own how fast you drove into the other, e.oth how fast the other came to you
    crash(e) { if (e.own < 5 || e.own < e.oth * 1.15) return; this.bad = (this.bad || 0) + 1; this.add(e.own > 11.5 ? 'serious' : 'minor'); }
    watch(dt) {
      const T = this.T, v = T.van, n = v.nr, H = this.hot, w = n.r, km = v.v * 3.6, run = (k, on, s) => { H[k] = on ? (H[k] || 0) + dt : Math.max(0, (H[k] || 0) - dt * 2); if (H[k] > s) { H[k] = -6; return true; } return false; }; if (T.fan && T.fan.busy) return;
      // too fast only counts when a police car can see you
      let near = 999, ahead = false; for (const c of T.traffic.C) if (c.k === 'cop') { const d = hyp(c.x - v.x, c.z - v.z); if (d < near) { near = d; ahead = (c.x - v.x) * Math.cos(v.a) + (c.z - v.z) * Math.sin(v.a) > 0; } } this.near = near; this.lim = LIMIT[w.type]; this.over = km > this.lim + OVER; if (near < 125 && ahead && km > this.lim + 2 && T.t - this.seen > 30 && this.st === 'off') { this.seen = T.t; this.ev('see'); }
      if (run('speed', this.over && near < 62 && w.type !== 'start' && w.type !== 'gate', .9)) this.add('speed');
      if (run('wrong', !n.free && v.v > 6 && n.d < (w.lanes > 1 ? -1.6 : -1.7) && n.s > w.c0 + 8, w.lanes > 1 ? 3 : 5.5)) this.add('wrong');
      if (run('danger', (w.type === 'city' || w.type === 'link') && !n.free && n.d > w.half + .8 && v.v > 11 && !this.busy, 2.6)) this.add('danger');
    }

    /* ---------- the police car follows your track ---------- */
    mark() { const v = this.T.van, l = this.trail[this.trail.length - 1]; if (l && hyp(l.x - v.x, l.z - v.z) < 1) return; this.len += l ? hyp(l.x - v.x, l.z - v.z) : 0; this.trail.push({ x: v.x, z: v.z, s: this.len }); if (this.trail.length > 420) this.trail.shift(); }
    at(u) { const L = this.trail; let a = 0, b = L.length - 1; if (b < 1) return { x: this.T.van.x, z: this.T.van.z, h: this.T.van.a }; while (b - a > 1) { const m = (a + b) >> 1; if (L[m].s <= u) a = m; else b = m; } const p = L[a], q = L[b], f = clamp((u - p.s) / Math.max(.01, q.s - p.s), 0, 1); return { x: lerp(p.x, q.x, f), z: lerp(p.z, q.z, f), h: Math.atan2(q.z - p.z, q.x - p.x) }; }
    // One of the cars on patrol takes the call: the one that is near and behind you, or it comes from far behind.
    // Not before the car can come from a place you do not see: far behind on your own track, or from a patrol that is already behind you.
    ready() { const T = this.T, v = T.van, ca = Math.cos(v.a), sa = Math.sin(v.a); this.take = null; let b = 1e9; for (const c of T.traffic.C) { if (c.k !== 'cop' || c.fix || c.gone || c.t) continue; const dx = c.x - v.x, dz = c.z - v.z, d = hyp(dx, dz); if (dx * ca + dz * sa > -20 || d > 150 || Math.cos(c.h - v.a) < .7 || d > b) continue; for (const p of this.trail) if (hyp(p.x - c.x, p.z - c.z) < 5) { this.take = c; this.from = p.s; b = d; break; } } if (this.take) return true; if (this.trail.length < 2 || this.len - this.trail[0].s < 196) return false; const u = this.len - 194, p = this.at(u); if (!T.traffic.hid(p.x, p.z) && (this.late = (this.late || 0) + 1) < 900) return false; this.take = T.traffic.C.find(c => c.k === 'cop' && !c.fix && !c.gone && T.traffic.hid(c.x, c.z)) || null; if (!this.take && (this.late = (this.late || 0) + 1) < 900) return false; this.from = u; this.late = 0; return true; }
    start() {
      const v = this.T.van, k = this.car, u = this.from; this.unit = this.take; if (this.unit) this.unit.gone = true; Object.assign(k, { u, v: Math.max(this.unit ? this.unit.v : 18, v.v, 14), o: 0, on: true, lights: 1, door: 0, br: 0 }); this.pose();
    }
    pose() { const k = this.car, p = this.at(k.u); k.x = p.x + Math.sin(p.h) * -k.o; k.z = p.z + Math.cos(p.h) * k.o; k.h += wrap(p.h - k.h) * (k.set ? .25 : 1); k.set = true; }
    chase(dt) {
      const T = this.T, v = T.van, k = this.car, gap = this.len + hyp(v.x - this.trail[this.trail.length - 1].x, v.z - this.trail[this.trail.length - 1].z) - k.u, g0 = 9.6 + Math.max(0, v.v) * .1, want = clamp(Math.max(0, v.v) + (gap - g0) * (gap > 40 ? .8 : 1), 0, Math.max(30, Math.max(0, v.v) + 13)); k.br = want < k.v - .8 ? 1 : 0; k.v += clamp(want - k.v, -20 * dt, 13 * dt); if (gap < 8.6) k.v = Math.min(k.v, Math.max(0, v.v)); k.u = Math.min(k.u + k.v * dt, this.len);
      let to = gap < 30 ? -1.2 : -.6; const p = this.at(k.u), c = Math.cos(p.h), s = Math.sin(p.h); for (const o of T.traffic.C) { if (o.fix && o.k === 'cop' || o.gone) continue; const a = (o.x - p.x) * c + (o.z - p.z) * s, b = (o.z - p.z) * c - (o.x - p.x) * s; if (a > -5 && a < 10 + k.v * 1.05 && Math.abs(b - to) < 2.5) to = b > -.4 ? b - 2.6 : b + 2.7; } k.o += clamp(clamp(to, -4.4, 4) - k.o, -7.5 * dt, 7.5 * dt); this.pose(); this.gap = gap;
    }

    /* ---------- the stop ---------- */
    // Beside the road, and not in the middle of a crossing.
    side() { const n = this.T.van.nr; return !n.free && Math.abs(n.d) > n.r.half - 1.25; }
    step(dt) {
      const T = this.T, v = T.van, R = this.R, k = this.car; this.t += dt; if (!this.hold) this.mark(); if (this.cool > 0 && this.st === 'off') this.cool -= dt; if (T.done) { if (this.st === 'call' || this.st === 'follow') { this.post(); this.ev('post'); if (k.on && !T.traffic.hid(k.x, k.z)) { this.where = v.nr.r; this.n0 = null; k.lights = 0; this.case = []; this.go('leave'); } /* you have arrived: it drives on, it does not vanish */ else { this.st = 'off'; k.on = false; this.free(); } } }
      if (!T.done && !this.hold && this.st !== 'back') this.watch(dt); const Z = T.traffic; Z.law = k.on ? k : null;
      if (this.st === 'call') { if (!k.on) { this.delay -= dt; if (this.delay <= 0 && this.ready()) { this.start(); this.ev('siren'); } return; } this.chase(dt); if (this.gap < 26) this.go('follow'); }
      else if (this.st === 'follow') {
        this.chase(dt); const slow = Math.abs(v.v) < .6; this.ig += dt * (v.v > 9 ? 1 : v.v > 3 ? .5 : 0); this.wait = slow && this.gap < 30 ? this.wait + dt : 0;
        if (this.wait > .5 && this.side() || this.wait > 4.5 && !v.nr.free) return this.halt(); if (this.wait > 1.6 && !this.side() && !this.told) { this.told = 1; this.ev('aside'); }
        if (this.ig > 12 && !this.warned) { this.warned = 1; const x = { k: 'ignore', at: T.t }; this.log.push(x); this.case.push(x); this.ev('warn2'); } if (this.ig > 19 && !this.pull) this.brake();
        if (this.pull) { const q = this.pull, u = clamp(this.t2 / q.T, 0, 1), s = q.s + q.D * (3 * u * u - 2 * u * u * u) + q.v * q.T * (u - 2 * u * u + u * u * u); this.t2 += dt; q.f.van(s, lerp(q.d, q.to, sm(u * 1.15)), dt, 0); if (u >= 1) { this.pull = null; v.vx = v.vz = v.v = 0; this.halt(); } }
      } else if (this.st === 'park') { const u = sm(this.t / 1.5), a = this.from, b = this.to; const x = lerp(a.x, b.x, u), z = lerp(a.z, b.z, u); k.v = hyp(x - k.x, z - k.z) / dt; k.x = x; k.z = z; k.h = a.h + wrap(b.h - a.h) * u; k.br = 1; if (this.t > 1.5) { k.v = 0; this.go('out'); } }
      else if (this.st === 'out') { k.door = clamp(this.t / .5, 0, 1); if (this.t > .45 && !this.cop.on) { this.cop.on = true; this.leg = 0; } if (this.cop.on && this.walk(this.way, 4, dt)) { this.cop.h = this.face; this.go('talk'); this.speak(); } }
      else if (this.st === 'talk') { this.cop.walk = 0; this.cop.tab = clamp(this.t / .6, 0, 1); if (this.ask ? this.t > 14 : this.t > 2.1) this.answer(this.ask ? 0 : -1); }
      else if (this.st === 'reply') { this.cop.tab = 1; if (this.t > (this.rare ? 3.6 : 2.3)) { if (this.warn) { this.close(0); } else this.go('ticket'); } }
      else if (this.st === 'ticket') { if (this.t > 25) this.accept(); }
      else if (this.st === 'back') { this.cop.tab = Math.max(0, 1 - this.t * 2); if (this.cop.on && this.t > .35 && this.walk(this.home, 4.4, dt)) { this.cop.on = false; this.t = 0; } if (!this.cop.on) { k.door = clamp(1 - this.t / .5, 0, 1); k.lights = this.t > .5 ? 0 : 1; if (this.t > .8) this.go('leave'); } }
      else if (this.st === 'leave') this.off(dt);
      if (this.hold) this.time = (this.time || 0) + dt;
    }
    // Nobody stops the coach? Then your driver does, at the next good place.
    brake() { const T = this.T, v = T.van, n = v.nr, w = n.r; if (n.free || v.air || w.L - w.c1 - n.s < 34 + v.v * 1.9 || w.type === 'gate' && w.L - n.s < 70 || Math.cos(v.a - n.q.h) < .7) return; const f = Object.create(D.Fan.prototype); f.T = T; f.rd = w; const v0 = Math.max(2, v.v), D0 = Math.max(16, v0 * 1.6); this.pull = { f, s: n.s, d: n.d, v: v0, D: D0, to: w.half - .2, T: clamp(2.2 * D0 / (v0 + 6), 2, 6) }; this.t2 = 0; this.ev('auto'); }
    get drives() { return !!this.pull; }
    halt() {
      const v = this.T.van, k = this.car, c = Math.cos(v.a), s = Math.sin(v.a), W = (a, b) => ({ x: v.x + c * a - s * b, z: v.z + s * a + c * b }); v.vx = v.vz = v.v = 0; this.from = { x: k.x, z: k.z, h: k.h }; const p = W(-BUS.r - 5.2, -.25); this.to = { x: p.x, z: p.z, h: v.a }; const y = -(BUS.w + .62), door = W(-BUS.r - 5, -.25 - 1.75); this.way = [door, W(-BUS.r - 1.6, y - .5), W(-BUS.r + .8, y), W(4.75, y)]; this.home = [...this.way].reverse(); this.face = v.a + Math.PI / 2; Object.assign(this.cop, { x: door.x, z: door.z, h: v.a - Math.PI / 2, walk: 0, tab: 0, on: false }); this.where = v.nr.r; this.who = pick(this.R, COPS.filter(q => q.id !== this.met)); this.met = this.who.id; this.zone(true); this.wait = 0; this.stops.push({ at: this.T.t }); this.go('park');
    }
    // Everybody passes slowly and with some room while the coach stands there.
    zone(on) { const Z = this.T.traffic, n = this.T.van.nr; Z.pass = on ? { e: n.r, a: n.s - 34, b: n.s + 12, d: n.d } : null; }
    walk(P, sp, dt) { const c = this.cop, q = P[Math.min(P.length - 1, (this.leg || 0) + 1)], d = hyp(q.x - c.x, q.z - c.z), m = sp * dt; if (d <= m) { c.x = q.x; c.z = q.z; if ((this.leg = (this.leg || 0) + 1) >= P.length - 1) { c.walk = 0; this.leg = 0; return true; } return false; } c.x += (q.x - c.x) / d * m; c.z += (q.z - c.z) / d * m; c.h += wrap(Math.atan2(q.z - c.z, q.x - c.x) - c.h) * Math.min(1, dt * 12); c.walk += m; return false; }
    speak() {
      const R = this.R, o = this.who, star = (this.o.squad || []).slice().sort((a, b) => b.o - a.o)[0]; this.rare = star && star.o >= 80 && R() < .14 ? star : null; this.ask = R() < .78; const main = this.main = this.case.slice().sort((a, b) => LAW[b.k][1] - LAW[a.k][1])[0]; this.ev('line', { txt: this.ask ? `${R() < .5 ? pick(R, o.hi) + ' ' : ''}${pick(R, ASK)}` : `${pick(R, o.hi)} ${TELL[main.k]}`, who: o, ask: this.ask });
    }
    // i: 0 sorry, 1 late, 2 our team. The answer changes what he says, and only a little what he does.
    answer(i) {
      if (this.st !== 'talk') return false; const R = this.R, o = this.who, small = this.case.every(x => LAW[x.k][2]) && this.case.length < 3, first = !(this.o.rec && this.o.rec.n) && this.stops.length === 1; let p = small ? o.kind * (first ? 1.15 : .35) : 0; p += p ? [.1, -.05, o.id === 'kind' || o.id === 'proud' ? .06 : -.08][i] ?? 0 : 0; this.warn = R() < p; this.fine = this.warn ? 0 : this.case.reduce((a, x) => a + LAW[x.k][1], 0); const line = i < 0 ? '' : pick(R, o['ABC'[i]]);
      this.ev('line', { txt: this.rare ? `${line} Wait... is that ${this.rare.n}? Can I have an autograph?` : `${line}${i >= 0 && this.ask && !this.warn ? ' ' + TELL[this.main.k] : ''}`.trim() || TELL[this.main.k], who: o, reply: true, rare: !!this.rare }); this.go('reply'); return true;
    }
    accept() { if (this.st !== 'ticket') return false; this.close(this.fine); return true; }
    close(fine) { const s = this.stops[this.stops.length - 1], o = this.who; s.fine = fine; s.warn = this.warn; this.sum += fine; this.ev('paid', { fine }); this.ev('line', { txt: this.warn ? o.warn : pick(this.R, o.bye), who: o, bye: true }); this.leg = 0; const v = this.T.van; v.vx = v.vz = v.vy = v.v = 0; v.gy = v.y; v.stuck = 0; this.go('back'); }
    // You are gone before they could stop you: the ticket goes to the club.
    post() { const f = (this.case || []).reduce((a, x) => a + LAW[x.k][1], 0); if (!f) return 0; this.stops.push({ at: this.T.t, fine: f, mail: true }); this.sum += f; this.case = []; this.ev('paid', { fine: f, mail: true }); return f; }
    // The journey ends in the middle of a stop, for example with Skip travel.
    end() { const s = this.st; this.st = 'off'; this.zone(false); if (s === 'call' || s === 'follow') return this.post(); if (this.busy || ['park', 'out', 'talk', 'reply', 'ticket'].includes(s)) { const q = this.stops[this.stops.length - 1]; if (q && q.fine === undefined) { const f = this.warn && s === 'reply' ? 0 : this.case.reduce((a, x) => a + LAW[x.k][1], 0); q.fine = f; q.mail = true; this.sum += f; if (f) this.ev('paid', { fine: f, mail: true }); return f; } } return 0; }
    free() { if (this.unit) { this.unit.lost = true; this.unit = null; } this.zone(false); this.cool = 38; this.case = []; this.told = 0; this.pull = null; }
    // Back into the traffic, as one of the cars on patrol again.
    off(dt) {
      const T = this.T, k = this.car, w = this.where, n = this.n0 = this.n0 && this.t > dt * 1.5 ? this.n0 : (() => { const q = w.near(k.x, k.z); return { s: q.s, d: q.d }; })(), v = T.van, dx = v.x - k.x, dz = v.z - k.z, c = Math.cos(k.h), s = Math.sin(k.h), a = dx * c + dz * s, b = dz * c - dx * s; let vt = 15; if (a > 0 && a < 9 + k.v && Math.abs(b) < 2.6 && Math.abs(v.nr.d - (w.off[0] - .6)) < 2.5) vt = Math.max(0, v.v - 1); let d1 = w.off[0]; if (Math.abs(a) < 15 && !v.nr.free) d1 = Math.min(d1, Math.max(v.nr.d - 3.1, w.off[0] - 3.2)); let up = 6; if (!v.nr.free && a > -13 && a < 13 && this.t < 9) { if (a > 1.5 && v.v > 1.2) vt = 0; else if (vt > 10 && a < 9) { vt = 21; up = 13; } } for (const o of T.traffic.C) { if (o.e !== w || o.t || o.stop || o.gone) continue; const g = o.s - n.s; if (g > 0 && g < 8 + k.v * 1.2) vt = Math.min(vt, o.v); if (g < 0 && g > -14 - o.v && this.t < 5 && k.v < 3) vt = 0; }
      k.v += clamp(vt - k.v, -12 * dt, up * dt); n.s += k.v * dt; n.d += clamp(d1 - n.d, -3 * dt, 2.2 * dt) * Math.min(1, k.v / 4); if (Math.abs(a) < 9.6 && !v.nr.free && Math.abs(v.nr.d - n.d) < 2.7) n.d = Math.max(n.d - 7 * dt, w.off[0] - 3.4, v.nr.d - 2.7); const p = D.pose(w, clamp(n.s, 0, w.L), n.d); k.h += wrap(p.h - k.h) * Math.min(1, dt * 6); k.x = p.x; k.z = p.z; k.br = 0;
      const end = n.s > w.L - w.c1 - 13, far = T.traffic.hid(k.x, k.z); if (end && !far) k.v = Math.max(0, k.v - 16 * dt); if (end || far || Math.abs(n.d - w.off[0]) < .15 && this.t > 3) { let ok = true; const Z = T.traffic, u = this.unit; for (const o of Z.C) if (o !== u && !o.fix && o.e === w && !o.t && o.ln === 0 && Math.abs(o.s - n.s) < 6.5) ok = false; if (ok && u || far) { k.on = false; this.n0 = null; this.st = 'off'; if (u && !far && ok) { u.gone = false; Z.set(u, w, 0, Math.min(n.s, w.L - w.c1 - 7), false); u.v = k.v; this.unit = null; } this.free(); } }
    }
  }
  G.LAW = { Law, LAW, LIMIT, COPS, ASK, TELL }; if (typeof module !== 'undefined') module.exports = G.LAW; void NODE; void TYPE;
})(typeof window !== 'undefined' ? window : globalThis);

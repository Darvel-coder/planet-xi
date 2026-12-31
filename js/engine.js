/* PLANET XI - match engine.
   No drawing and no DOM in here: main.js calls step(inputs) 60 times a second, view.js draws what the match holds.
   Pitch: x runs from goal to goal, z runs across, y is up. Team 0 attacks +x, team 1 attacks -x.
   A player's heading h points to (cos h, sin h) on the (x, z) plane. */
(function (G) {
  'use strict';
  const D = G.PXI || require('./data.js');
  const { SIZES, NUMS } = D;
  const DT = 1 / 60, TAU = Math.PI * 2, R = .26;
  const PEN = G.PEN || require('./pens.js');
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, hyp = Math.hypot;
  const wrap = d => { d %= TAU; return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d; };

  /* What a player's body is doing. The view picks the pose from it. */
  const ST = { RUN: 0, KICK: 1, POKE: 2, SLIDE: 3, TUMBLE: 4, GETUP: 5, DIVE: 6, HOLD: 7, HEAD: 8, JOY: 9, SAD: 10, TRICK: 11, THROWIN: 12, THROW: 13, WALL: 14, READY: 15, STUN: 16, STUMBLE: 17, CROQ: 18, DRAG: 19, FLICK: 20, FAKE: 21, VOLLEY: 22, BIKE: 23, SHIELD: 24, LIE: 25 };

  /* Bot strength: easy, normal, hard. */
  const LV = [
    { spd: .9, think: .36, passErr: .1, shotErr: 1.45, rate: 1.5, tac: -.12, react: .25, gv: 7, gr: .46, guess: .22, wit: .5 },
    { spd: .965, think: .22, passErr: .055, shotErr: 1, rate: 2.5, tac: 0, react: .165, gv: 8.2, gr: .52, guess: .36, wit: .75 },
    { spd: 1.02, think: .14, passErr: .032, shotErr: .72, rate: 3.6, tac: .09, react: .105, gv: 9.4, gr: .58, guess: .5, wit: 1 }
  ];
  const S0 = new Set([7, 11]); // sizes with a midfield that can join the attack
  const FOULS = [.5, 1, 1.75], FILL = { 4: 1, 7: 1.150, 11: 1.250 }; // there are fewer moments per player on a big pitch
  const REACH = { swing: .75, bend: .85, skip: .85, flash: .85, float: .85, tiny: .85, vortex: .9, launch: .9 }; // bots go closer with shots that lose their bite from far away
  const NOBTN = { d: false, p: false, r: false, t: false, f: false, hold: false, x: 0, z: 0, m: 0 }, NOIN = { x: 0, z: 0, m: 0, run: false, a: NOBTN, b: NOBTN, c: NOBTN, y: NOBTN };

  const GP = { first: .3, zone: 1.7, tight: .85, read: .03, step: 1.5, duel: 1.6 }; // a studied man: how early he is picked up, how far they follow him, how close, how soon a pass to him is seen (seconds), how far his marker stands on the side of the ball, how surely they go for it when he has it
  const HURTS = .3; // injuries: the same rule for every club, also in the matches nobody watches (js/life.js)
  class Match {
    constructor(o) {
      this.o = o = Object.assign({ size: 7, half: 120, level: 1, fouls: 1, stadium: D.STADIUMS[0], offside: false, users: [], teams: [D.TEAMS[0], D.TEAMS[1]], seed: (Math.random() * 1e9) | 0, only: null, kits: [0, 0] }, o);
      const S = this.S = SIZES[o.size];
      this.HL = S.L / 2; this.HW = S.W / 2; this.k = S.L / 92;
      this.g = 14 * (o.stadium.g || 1); this.ice = !!o.stadium.ice;
      this.c0 = this.ice ? .55 : 1.2; this.c1 = this.ice ? .17 : .32; this.ck = this.c0 / this.c1;
      this.seed = o.seed >>> 0; this.ev = []; this.t = 0; this.clock = 0; this.half = 1; this.tick = 0; this.sto = this.newSto();
      this.foulK = FOULS[o.fouls];
      this.T = [0, 1].map(i => ({ i, dir: i ? -1 : 1, data: o.teams[i], att: .5, pow: 0, score: 0, press: 0, chaser: null, presser: null, tk: i * .08, bot: true, lv: LV[1], pl: [],
        st: { shots: 0, on: 0, poss: 0, fouls: 0, corners: 0, saves: 0, pass: 0, passOk: 0, yel: 0, red: 0, tackles: 0, pens: 0, fks: 0 }, goals: [] }));
      this.users = o.users.map((u, i) => ({ i, team: u.team, p: null, chg: 0, chgK: '', buf: null, sw: 0, idle: 0, assist: 1, dive: null, opp: 0, sug: null, sugC: 0, sugA: null, seen: [], seenT: -9, lock: 0, man: false, need: 0, wait: null, blend: 0, act: -9 }));
      for (const T of this.T) { T.bot = !this.users.some(u => u.team === T.i); T.lv = T.bot ? (o.train ? Object.assign({}, LV[0], { spd: .74, think: .5, rate: .3, tac: -.2, wit: .1 }) : LV[o.level]) : LV[1]; }
      this.P = [];
      this.T.forEach(T => S.form.forEach((f, i) => { const p = this.newPlayer(T, i, f); T.pl.push(p); this.P.push(p); }));
      this.ball = { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, sp: 0, owner: null, held: false, last: null, lt: 0, kicker: null, kt: 9, kid: 0, shot: null, target: null, tt: 0, sup: null, tiny: 1, net: 0, idle: 0, roll: 0, lob: false, skip: 0, sty: 0, vort: null, ts: 0, tt: 0, tT: 1, la: 0, hole: null, lava: 0, offT: -1, offX: 0 };
      if (o.subs) this.T.forEach(T => { T.left = o.subs; T.q = []; T.gone = []; const on = D.PICK[o.size], sq = T.data.squad; T.bench = [...(T.data.bench || []), ...sq.filter((c, i) => !on.includes(i)).map(c => c)]; }); for (const p of this.P) p.spd0 = p.spd;
      this.pred = []; this.cross = null; this.poss = 0; this.set = null; this.so = null; this.koTeam = this.rnd() < .5 ? 0 : 1; this.koFirst = this.koTeam;
      this.live = 0; this.over = false; this.lastGoal = null; this.dtPlay = 0; this.slow = 1;
      if (o.train) this.trainSpot(); else if (o.only) this.startShootout(o.only); else this.kickoff(this.koTeam);
    }

    /* ---------- small helpers ---------- */
    rnd() { let t = (this.seed = (this.seed + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    gauss() { return (this.rnd() + this.rnd() + this.rnd() + this.rnd() - 2) * 1.05; }
    emit(t, d) { this.ev.push(Object.assign({ t, x: this.ball.x, z: this.ball.z }, d)); }
    newPlayer(T, i, f) {
      const c = T.data.squad[D.PICK[this.o.size][i]], [a0, a1, a2, a3, a4, a5] = c.s, gk = i === 0, r = f[0]; // the ratings on his card, turned into what the engine needs
      return {
        id: T.i * this.S.n + i, team: T.i, i, gk, role: r, fx: f[1], fz: f[2], num: NUMS[this.o.size][i], name: c.name,
        fit: c.f ?? 1, hurt: null, hurtT: 0, slot: c.pos, card: c, pos: c.pos, mr: 6, spd: gk ? 1 + (a4 - 50) * .001 : 1.004 + (a0 - 77) * .0027, sho: gk ? .5 : clamp(.765 + (a1 - 79) * .0075, .3, .95), tec: gk ? .6 : clamp(.7 + (a3 - 72) * .0095, .4, .95), def: gk ? .745 + ((a1 + a5) / 2 - 78) * .005 : clamp(.765 + (a4 - 80) * .0042, .5, .95),
        perr: clamp(1 + (76 - a2) * .04, .4, 2.2), phy: gk ? 74 : a5, reach: gk ? (a0 - 78) * .001 : 0, slow: gk ? (78 - a3) * .0014 : 0,
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, h: T.dir > 0 ? 0 : Math.PI, fa: null, wx: 0, wz: 0, st: ST.RUN, stt: 0, sdur: 0, ph: this.rnd() * 6, sa: 0, sb: 0, sc: 0,
        en: 1, tired: false, cool: 0, inv: 0, boost: 0, act: null, user: -1, thk: this.rnd() * .3, tx: 0, tz: 0, run: false, runT: 0, hold: 0, own: 0, re: 0, ok: -1, okv: false, trickCd: 0, yel: 0, off: false, offT: 0, goals: 0, jump: 0, mark: null, dvd: false, fool: 0, ghost: 0, ole: null, shield: false, sore: 0, leap: 0
      };
    }
    say(p) { return p.name; }
    owns(p) { return this.ball.owner === p; }
    goalX(team) { return this.T[team].dir * this.HL; }          // the goal this team shoots at
    u(team, x) { return x * this.T[team].dir; }                  // how far up the pitch, seen by this team
    outfield(team) { return this.T[team].pl.filter(p => !p.off && !p.gk); }
    gk(team) { return this.T[team].pl[0]; }
    nearest(list, x, z, skip) { let b = null, bd = 1e9; for (const p of list) { if (p.off || p === skip) continue; const d = hyp(p.x - x, p.z - z); if (d < bd) { bd = d; b = p; } } return b && { p: b, d: bd }; }
    oppDist(team, x, z) { let bd = 1e9; for (const p of this.T[1 - team].pl) { if (p.off) continue; const d = hyp(p.x - x, p.z - z); if (d < bd) bd = d; } return bd; }
    inBox(team, x, z) { return this.u(team, x) < -this.HL + this.S.bd && Math.abs(z) < this.S.bw / 2; } // inside this team's own box
    setSt(p, st, dur = 0) { p.st = st; p.stt = 0; p.sdur = dur; }
    busy(p) { return p.st === ST.SLIDE || p.st === ST.TUMBLE || p.st === ST.GETUP || p.st === ST.DIVE || p.st === ST.STUN || p.st === ST.STUMBLE || p.st === ST.POKE || p.st === ST.BIKE || p.st === ST.LIE; }
    moving(p) { return p.st === ST.TRICK || p.st === ST.CROQ || p.st === ST.DRAG || p.st === ST.FLICK || p.st === ST.FAKE; } // in the middle of a skill
    // how good it is for a team to have the ball at a place, 0 to 1
    val(team, x, z) { const dx = this.goalX(team) - x, d = hyp(dx, z * .9), q = d / (this.S.L * .2 + 3); const tight = Math.abs(dx) < 3 && Math.abs(z) > this.S.gw * .8 ? .55 : 1; return tight / (1 + q * q); }

    /* ---------- ball flight ---------- */
    // Moves a ball b by dt with gravity, side spin, bounces and rolling friction.
    fly(b, dt, real) {
      if (b.skip) { // Mercury Skip: it races along just over the grass, until one sudden bounce at the penalty spot
        if (real && !b.sup) b.skip = 0;
        else if (b.skip > 1e3 || Math.abs(b.x) < b.skip) { b.x += b.vx * dt; b.z += b.vz * dt; b.y = R + .03; b.vy = 0; return; }
        else { b.skip = 0; const t = Math.max(.12, (this.HL - Math.abs(b.x)) / Math.max(6, Math.abs(b.vx))); b.vy = Math.min(7.5, (b.sty - b.y + .5 * this.g * t * t) / t); b.y = R + .03; if (real) { this.emit('skip', {}); this.predict(); const g = this.gk(1 - b.lt); g.re = Math.max(g.re || 0, .06); } }
      }
      if (b.vort && real) { // Vortex Bend: straight at one side of the goal, and half way it turns sharply to the other
        if (!b.sup) b.vort = null;
        else if ((b.x - b.vort.x) * Math.sign(b.vx) >= 0) { const q = b.vort, v = hyp(b.vx, b.vz), gx = Math.sign(b.vx) * this.HL, dx = gx - b.x, dz = q.z - b.z, turn = clamp(wrap(Math.atan2(dz, dx) - Math.atan2(b.vz, b.vx)), -.8, .8); const L = Math.max(2, hyp(dx, dz)), t = L * turn / (Math.sin(turn) || 1) / v || L / v; b.vort = null; b.sp = 2 * v * Math.sin(turn) / L; b.vy = clamp((q.y - b.y + .5 * this.g * t * t) / t, -4, 6); this.emit('vortex', {}); this.predict(); const g = this.gk(1 - b.lt); g.re = Math.max(g.re || 0, .27); }
      }
      if (b.hole && real) { // Event Horizon: a small black hole catches the ball in front of the goal, swings it round once and throws it at the corner
        const h = b.hole; if (!b.sup) b.hole = null;
        else if (h.on) {
          h.t += dt; const q = Math.min(1, h.t / h.T), a = h.a + h.s * TAU * 1.25 * q, r = lerp(h.r, .5, q), x = b.x, y = b.y, z = b.z; b.x = h.x + Math.cos(a) * r; b.z = h.z + Math.sin(a) * r; b.y = h.y + Math.sin(a * 1.3) * .22; b.vx = (b.x - x) / dt; b.vy = (b.y - y) / dt; b.vz = (b.z - z) / dt;
          if (q >= 1) { const v = this.arc(b.x, b.y, b.z, h.gx, h.ty, h.tz, 27, 0); b.vx = v.vx; b.vy = v.vy; b.vz = v.vz; b.hole = null; this.emit('horizon', {}); this.predict(); const g = this.gk(1 - b.lt); g.re = g.slow + this.T[g.team].lv.react * .5 + .04 + this.rnd() * .1; }
          return;
        } else if ((b.x - h.x) * Math.sign(b.vx) >= 0) { h.on = 1; h.t = 0; h.a = Math.atan2(b.z - h.z, b.x - h.x); h.r = Math.max(.5, hyp(b.x - h.x, b.z - h.z)); h.y = Math.max(1.5, b.y); this.emit('hole', { x: h.x, y: h.y, z: h.z }); this.cross = null; this.pred.length = 0; for (let i = 0; i < 60; i++) this.pred.push(h.x, h.y, h.z); this.predT = this.t; return; }
      }
      if (b.lava && real) { if (!b.sup) b.lava = 0; else if (b.vy <= 0) { b.lava = 0; this.emit('erupt', {}); } } // Eruption Strike: the top of its flight, from here it falls like a lava bomb
      if (b.la) { // Heavy Launch: it leaves the boot slowly and gets faster all the way to the goal, in a straight line
        const rem = this.HL - Math.abs(b.x); if ((real && !b.sup) || rem < .5) b.la = 0;
        else { const v = hyp(b.vx, b.vz), n = Math.min(37, v * (1 + b.la * dt)), k = n / (v || 1); b.vx *= k; b.vz *= k; b.vy = (b.sty - b.y) / rem * Math.abs(b.vx); b.x += b.vx * dt; b.y = Math.max(R, b.y + b.vy * dt); b.z += b.vz * dt; if (real) for (const g of [18, 27]) if (v < g && n >= g) this.emit('launch', { n: g > 20 ? 2 : 1 }); return; }
      }
      if (b.ts) { // Tilt Strike: it starts out sideways, turns less and less, and flies dead straight for the rest
        if (real && !b.sup) b.ts = 0; else { b.tt += dt; const q = 1 - b.tt / b.tT; if (q <= 0) { b.ts = 0; if (real) this.emit('straight', {}); } else { const a = b.ts * q * dt, c = Math.cos(a), s = Math.sin(a), vx = b.vx; b.vx = vx * c - b.vz * s; b.vz = vx * s + b.vz * c; } }
      }
      const air = b.y > R + .002 || b.vy > .02;
      if (air) {
        if (b.wob) { b.wt = (b.wt || 0) + dt; const a = Math.cos(b.wt * 9.5) * b.wob * dt, c = Math.cos(a), s = Math.sin(a), vx = b.vx; b.vx = vx * c - b.vz * s; b.vz = vx * s + b.vz * c; } // a hard shot without spin wobbles
        if (b.sp) { const c = Math.cos(b.sp * dt), s = Math.sin(b.sp * dt), vx = b.vx; b.vx = vx * c - b.vz * s; b.vz = vx * s + b.vz * c; }
        b.x += b.vx * dt; b.z += b.vz * dt; const g = this.g * (1 + (b.dip || 0)); b.y += b.vy * dt - .5 * g * dt * dt; b.vy -= g * dt;
        if (b.y < R) {
          b.y = R; const hit = -b.vy;
          if (hit > 1.5) { b.vy = hit * (this.ice ? .42 : .56); b.vx *= .84; b.vz *= .84; b.sp *= .35; b.dip = 0; if (real) this.emit('bounce', { p: hit }); } else { b.vy = 0; b.sp *= .2; }
        }
      } else {
        const v = hyp(b.vx, b.vz); b.y = R; b.vy = 0;
        if (b.sp) { const c = Math.cos(b.sp * dt * .5), s = Math.sin(b.sp * dt * .5), vx = b.vx; b.vx = vx * c - b.vz * s; b.vz = vx * s + b.vz * c; b.sp *= Math.exp(-2.5 * dt); }
        const nv = Math.max(0, v - (this.c0 + this.c1 * v) * dt), k = v > 1e-4 ? nv / v : 0;
        b.vx *= k; b.vz *= k; b.x += b.vx * dt; b.z += b.vz * dt;
      }
    }
    // Speed the ball needs now to still roll at v1 after d, and how long that takes.
    roll(d, v1) {
      const { c1, ck } = this; let v = v1 + d * c1 * 1.4;
      for (let i = 0; i < 7; i++) { const f = (v - v1) / c1 - ck / c1 * Math.log((v + ck) / (v1 + ck)) - d, g = 1 / c1 - ck / c1 / (v + ck); v = Math.max(v1 + .01, v - f / g); }
      return { v, t: Math.log((v + ck) / (v1 + ck)) / c1 };
    }
    // Start velocity for a ball that leaves (x,y,z), flies at level speed v with spin sp, and passes through the target.
    arc(x, y, z, tx, ty, tz, v, sp, dip = 0) {
      const dx = tx - x, dz = tz - z, d = hyp(dx, dz) || .01, A = Math.atan2(dz, dx); let t = d / v, a = A;
      if (Math.abs(sp) > .01) { const s = clamp(d * sp / (2 * v), -.93, .93), th = 2 * Math.asin(s); a = A - th / 2; t = th / sp; }
      return { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (ty - y + .5 * this.g * (1 + dip) * t * t) / t, t };
    }
    // Where the ball will be over the next 3 seconds, and whether it is heading into a goal.
    predict() {
      const b = this.ball, c = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, sp: b.sp, wob: b.wob, wt: b.wt, dip: b.dip, skip: b.skip ? 1e9 : 0, ts: b.ts, tt: b.tt, tT: b.tT, la: b.la, sty: b.sty }, P = this.pred, dt = .05; this.cross = null; P.length = 0;
      for (let i = 0; i < 60; i++) {
        P.push(c.x, c.y, c.z);
        const px = c.x, py = c.y, pz = c.z; this.fly(c, dt, false);
        if (!this.cross && Math.abs(px) < this.HL && Math.abs(c.x) >= this.HL) { const f = (this.HL - Math.abs(px)) / (Math.abs(c.x) - Math.abs(px)); this.cross = { side: Math.sign(c.x), z: lerp(pz, c.z, f), y: lerp(py, c.y, f), t: (i + f) * dt, at: this.t }; }
        this.bounds(c, false);
      }
      this.predT = this.t;
    }
    // Where and when the free ball crosses the line x = X (used by keepers standing off their line).
    crossAt(X) {
      const P = this.pred, b = this.ball, s = Math.sign(b.vx), el = this.t - this.predT; let px = b.x, py = b.y, pz = b.z, pt = 0;
      for (let i = 0; i < P.length; i += 3) { const t = i / 3 * .05 - el; if (t <= 0) continue; if ((P[i] - X) * s >= 0) { const f = clamp((X - px) / (P[i] - px || 1), 0, 1); return { z: lerp(pz, P[i + 2], f), y: lerp(py, P[i + 1], f), t: lerp(pt, t, f) }; } px = P[i]; py = P[i + 1]; pz = P[i + 2]; pt = t; }
      return null;
    }
    // First moment player p can reach the free ball: { t, x, z, y }.
    eta(p, top = 1.6, sp = 7.7) {
      const P = this.pred, v = sp * p.spd, late = this.busy(p) ? Math.max(0, p.sdur - p.stt) + .25 : 0, el = this.t - this.predT;
      for (let i = 0; i < P.length; i += 3) {
        const t = i / 3 * .05 - el; if (t < 0) continue;
        if (P[i + 1] > top) continue; if (Math.abs(P[i]) > this.HL + .3 || Math.abs(P[i + 2]) > this.HW + .3) break;
        const d = hyp(P[i] - p.x, P[i + 2] - p.z);
        if (d < .75 + v * Math.max(0, t - .1 - late)) return { t, x: P[i], z: P[i + 2], y: P[i + 1] };
      }
      const n = P.length - 3; return { t: 3 + hyp(P[n] - p.x, P[n + 2] - p.z) / v, x: clamp(P[n], -this.HL, this.HL), z: clamp(P[n + 2], -this.HW, this.HW), y: P[n + 1] };
    }
    /* A through ball: he does not come back for it, he keeps running and meets it as far forward as he safely can. With an opponent close to the ball he takes it earlier. */
    meet(p, e) {
      const b = this.ball, h = b.thr; if (b.ld && b.target === p && !b.owner && b.kt < b.ld.t - .03) return { x: b.ld.x, z: b.ld.z, y: R, t: Math.max(.06, b.ld.t - b.kt - .25) }; /* a high ball: he is there a moment before it */ if (!h || b.target !== p || b.owner || b.lob) return e; if (h.at > this.t && h.e) return h.e; const P = this.pred, dir = this.T[p.team].dir, el = this.t - this.predT, v = 7.75 * p.spd, ops = this.T[1 - p.team].pl; let r = e; h.at = this.t + .07;
      for (let i = 0; i < P.length; i += 3) { const t = i / 3 * .05 - el; if (t <= e.t) continue; const x = P[i], z = P[i + 2]; if (Math.abs(x) > this.HL - 2 || Math.abs(z) > this.HW - 1.2 || (x - h.x) * dir > 2.5) break; if (hyp(x - p.x, z - p.z) > .5 + v * Math.max(0, t - .05)) continue;
        let safe = true; for (const o of ops) { if (o.off || o.gk && !this.inBox(o.team, x, z)) continue; if (hyp(o.x + o.vx * .15 - x, o.z + o.vz * .15 - z) < (o.gk ? 1.3 : .95) + 7.9 * o.spd * Math.max(0, t - .02)) { safe = false; break; } } if (!safe) break; if ((x - r.x) * dir > 0) r = { t, x, z, y: P[i + 1] }; if (i > 3 && hyp(P[i] - P[i - 3], P[i + 2] - P[i - 1]) < .13) break; } // hardly rolling any more
      return h.e = r;
    }
    // Chance that a ball played along a line gets past the other team.
    lane(team, ax, az, bx, bz, v) {
      const dx = bx - ax, dz = bz - az, L = hyp(dx, dz) || .01, ux = dx / L, uz = dz / L; let ok = 1;
      for (const o of this.T[1 - team].pl) {
        if (o.off) continue; const s = clamp((o.x - ax) * ux + (o.z - az) * uz, 0, L + 1); if (s < .8) continue;
        const q = hyp(o.x - ax - ux * s, o.z - az - uz * s), reach = .9 + 6 * Math.max(0, s / v - .22); ok *= 1 - .92 * clamp((reach - q) / 1.7 + .35, 0, 1);
      }
      return ok;
    }

    /* ---------- kicking ---------- */
    kick(p, v, o = {}) {
      const b = this.ball; b.owner = null; b.held = false; b.vx = v.vx; b.vy = v.vy || 0; b.vz = v.vz; b.sp = o.sp || 0; b.kicker = p; b.kt = 0; b.kid++; b.last = p; b.lt = p.team; this.poss = p.team;
      b.shot = o.shot || null; b.target = o.to || null; b.tx = o.tx; b.tz = o.tz; b.tt = v.t || 1; b.sup = o.sup || null; b.lob = !!o.lob; b.net = 0; b.idle = 0; b.pass = !!o.to && !o.self; b.slowed = false; b.wob = o.wob || 0; b.wt = 0; b.dip = o.dip || 0; b.skip = o.skip || 0; b.sty = o.sty || 0; b.vort = o.vort || null; b.ts = o.ts || 0; b.tt = 0; b.tT = o.tT || 1; b.la = o.la || 0; b.hole = null; b.lava = 0; b.thr = b.hd = b.ld = null; p.own = 0;
      this.predict(); const sp = hyp(b.vx, b.vy, b.vz);
      this.emit(o.shot ? 'shot' : 'pass', { p, v: sp, sup: o.sup, lob: o.lob, q: o.q, kind: o.kind });
      if (o.to && !o.self) this.T[p.team].st.pass++;
      const gk = this.gk(1 - p.team); if (!gk.off) gk.re = gk.slow + this.T[gk.team].lv.react + this.rnd() * .26 + (o.late || 0) + (this.S.n === 11 && o.shot && !o.shot.set && !o.sup ? 0.07 : 0);
      this.offMark(p);
      if (o.to && o.to !== p) this.follow(p, o.to);
    }
    // Control goes with the pass: the person who passed is the receiver at once, and the passer runs on for a one-two.
    follow(from, to) {
      const us = this.users.filter(q => q.team === to.team); if (!us.length || to.gk) return; const u = this.userOf(from), k = .45 + .55 * this.k;
      if (u) { from.runT = 1.3; from.gx = clamp(from.x + this.T[from.team].dir * 10 * k, -this.HL + 2.5, this.HL - 2.5); from.gz = clamp(lerp(from.z, 0, .2), -this.HW + 1.5, this.HW - 1.5); }
      const v = u || (us.length > 1 ? this.closest(us, to) : us[0]); if (to.user >= 0) return; v.wait = null; if (this.o.sw === 'manual' && this.ph === 'play') return; // Manual: you get him when he has the ball
      if (this.ph !== 'play' || this.clearFor(to)) { this.setUser(v, to); v.man = false; v.lock = 0; } else v.wait = { to, kid: this.ball.kid, t: 0 }; // somebody may cut it out: wait and see
    }
    // Will this player get the free ball, ahead of every opponent?
    clearFor(p) { const top = this.ball.lob ? 1.5 : 1.3, e = this.eta(p, top).t; if (e < .3) return true; for (const q of this.outfield(1 - p.team)) if (this.eta(q, top).t < e + .1) return false; return true; }
    closest(us, p) { let b = us[0], bd = 1e9; for (const u of us) { const d = u.p ? hyp(u.p.x - p.x, u.p.z - p.z) : 99; if (d < bd) { bd = d; b = u; } } return b; }
    /* Offside, only in 11 v 11. Who stands in an offside position is decided at the moment the ball is played, and stays true until
       a team-mate plays it again or an opponent controls it. A save, a block or the post does not wipe it out. */
    offs() { return !!this.o.offside && this.S.n === 11 && !this.so && !this.o.train; }
    // In the other half, and nearer to the goal line than both the ball and the second-last opponent. Level is onside, and a third of a metre is not punished.
    offAt(team, x, bx = this.ball.x) { return this.u(team, x) > Math.max(this.offLine(team), this.u(team, bx), 0) + .3; }
    offMark(p) {
      const b = this.ball, from = this.from; this.from = ''; b.offT = -1; if (!this.offs() || this.ph !== 'play' || from === 'throwin' || from === 'corner' || from === 'goalkick') return; // nobody is offside from these three
      let any = false; for (const q of this.T[p.team].pl) { q.offs = !q.off && q !== p && this.offAt(p.team, q.x); any = any || q.offs; } if (any) { b.offT = p.team; b.offX = Math.max(this.offLine(p.team), this.u(p.team, b.x), 0) * this.T[p.team].dir; }
    }
    isOff(p) { return this.ball.offT === p.team && p.offs; }
    // He takes part in the game: whistle, and a free kick for the others where he did it.
    offCall(p) {
      const b = this.ball, line = b.offX; if (!this.isOff(p) || this.ph !== 'play') return false; b.offT = -1; b.sup = null; const x = clamp(p.x, -this.HL + .8, this.HL - .8), z = clamp(p.z, -this.HW + .8, this.HW - .8); this.emit('offside', { p, line, px: x, pz: z }); this.out('far', 1 - p.team, x, z, true); if (this.next) this.next.offs = true; return true;
    }
    offLine(team) { const a = this.T[1 - team].pl.filter(p => !p.off).map(p => this.u(team, p.x)).sort((m, n) => n - m); return a[1] ?? this.HL; }
    // Rolls the ball to a place (or a runner).
    passTo(p, x, z, to, err = 0, free, vk = 1) {
      const b = this.ball, d0 = hyp(x - b.x, z - b.z), a = Math.atan2(z - b.z, x - b.x) + this.gauss() * err * p.perr, d = Math.max(1.5, d0), r = this.roll(d, this.pace(d) * vk), v = Math.min(r.v, 27);
      this.kick(p, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 0, t: r.t }, { to, tx: x, tz: z, free }); p.h = a;
    }
    lobTo(p, x, z, to, err = 0, o = {}) {
      const b = this.ball, d = hyp(x - b.x, z - b.z), gs = 1 / Math.sqrt(this.g / 14), t = clamp(.52 + d * .027, .6, 1.75) * (o.flat || 1) * gs, e = err * d * p.perr, tx = x + this.gauss() * e, tz = z + this.gauss() * e, ty = o.ty ?? R, sp = o.sp || 0;
      const v = this.arc(b.x, b.y, b.z, tx, ty, tz, d / t, sp); this.kick(p, v, { to, tx, tz, lob: true, sp, free: o.free }); b.tt0 = v.t; if (this.S.n === 11 && to && o.ld) b.ld = { x: tx, z: tz, t: v.t }; p.h = Math.atan2(v.vz, v.vx);
    }
    // Shot at the goal: tz across the goal, ty height, v speed, sp bend.
    shootAt(p, tz, ty, v, sp, o = {}) {
      const b = this.ball, gx = this.goalX(p.team), a = this.arc(b.x, b.y, b.z, gx, ty, tz, v, sp), d = hyp(gx - b.x, tz - b.z);
      if (o.ground) { const r = this.roll(d, Math.max(6, v * .75)), vv = Math.min(r.v, v * 1.15), an = Math.atan2(tz - b.z, gx - b.x); a.vx = Math.cos(an) * vv; a.vz = Math.sin(an) * vv; a.vy = 0; }
      this.kick(p, a, { sp, shot: { p, d, tz, ty, u: p.user, why: o.why, fine: o.fine || 0, x: b.x, z: b.z, tr: o.kind === 'power' || v > 26.5 ? 3 : 0 }, skip: o.skip, sty: o.sty, vort: o.vort, ts: o.ts, tT: o.tT, la: o.la, sup: o.sup, late: o.late, wob: o.wob, to: null, q: o.q, kind: o.kind }); p.h = Math.atan2(a.vz, a.vx);
      if (!o.quiet) this.T[p.team].st.shots++;
    }

    /* ---------- what players can do ---------- */
    mates(p) { return this.T[p.team].pl.filter(q => q !== p && !q.off && q.st !== ST.TUMBLE); }
    // Best team-mate in the direction a person points. hold 0..1: short tap to long hold.
    /* A: where the aim comes from. src 'mouse' (pt is the point under the cursor), 'stick', 'keys' (only eight directions, so more generous) or 'face' (nothing pressed).
       lv: assist, semi or manual. prev: who is marked now. only: it has to be him. */
    findMate(p, ang, hold, lob, A = {}) {
      const K = .5 + .5 * this.k, man = A.lv === 'manual', ea = A.lv === 'assist', pt = A.pt, dead = pt ? .07 : A.src === 'keys' ? .32 : A.src === 'face' ? .4 : .15, wide = man ? .34 : ea ? 1.45 : A.src === 'face' ? 1.5 : 1.15, fast = this.S.n === 11 && !lob && !A.feet, long = lob || !A.thr && hold > (fast ? .26 : .3), vk = lob ? 1 : 1 + hold * .4;
      const pref = lob ? lerp(13, 40, hold) * (.45 + .55 * this.k) : lerp(8, 34, hold) * K, back = Math.cos(ang) * this.T[p.team].dir < -.3, offs = this.offs() && (this.ph === 'play' || this.set && this.set.type === 'far') ? Math.max(this.offLine(p.team), this.u(p.team, this.ball.x), 0) : 1e9; let best = null, bc = 1e9;
      for (const q of this.mates(p)) {
        if (A.only && q !== A.only) continue; let x = q.x, z = q.z, d = hyp(x - p.x, z - p.z), t = 0; if (d < 1.6 && !A.only) continue;
        for (let i = 0; i < 2; i++) { t = lob ? .1 + clamp(.52 + d * .027, .6, 1.75) : .06 + this.roll(Math.max(1.5, d), this.pace(d) * vk).t; x = clamp(q.x + q.vx * t * .85, -this.HL + .8, this.HL - .8); z = clamp(q.z + q.vz * t * .85, -this.HW + .8, this.HW - .8); d = hyp(x - p.x, z - p.z); } // where he will be when the ball arrives
        const a = Math.min(Math.abs(wrap(Math.atan2(z - p.z, x - p.x) - ang)), Math.abs(wrap(Math.atan2(q.z - p.z, q.x - p.x) - ang))); if (a > wide && !A.only) continue; const e = Math.max(0, a - dead);
        let c = e * e * (ea ? 19 : 30) + a * 1.3 + (q.gk ? (back && a < .35 ? 2.5 : 9) : 0) + (d < 3.2 ? 3 : 0); if (pt) c += Math.min(9, Math.min(hyp(pt.x - x, pt.z - z), hyp(pt.x - q.x, pt.z - q.z)) * .5 / K); else c += long ? (fast ? Math.max(0, d - 30) * .2 + Math.max(0, 9 - d) * .2 + Math.abs(d - pref) * .05 : Math.abs(d - pref) * .2) : Math.max(0, d - 15 * K) * .13;
        if (!man) { if (!lob) c += (1 - this.lane(p.team, p.x, p.z, x, z, 15)) * (ea ? 6.5 : 3.6); c += Math.max(0, 1.7 - this.oppDist(p.team, x, z)) * (ea ? 1.6 : .8); if (this.busy(q) && q.sdur - q.stt > t) c += 6; if (this.u(p.team, q.x) > offs + .3) c += 5; } // can it get there, and can he take it?
        if (A.thr && !man && !this.through(p, { q }, ang, hold)) c += 3.5; /* the through button looks for a man with space first */
        if (long && !lob && !man && !A.feet && this.S.n === 11 && !q.gk && a < .6 && Math.cos(ang) * this.T[p.team].dir > -.2) { const s = this.space(p, q, { ang, hold }); if (s && s.ok > .6) c -= 2.4 * s.ok + s.beh * .8; }
        if (lob && !man && this.S.n === 11 && !q.gk && a < .7) { const s = this.drop(p, q, { ang, hold, pt }); c += s ? 2.2 * (1 - s.ok) : 2.6; }
        if (q === A.prev) c -= A.go ? 4 : A.calm ? 4.5 : 1.5; if (c < bc) { bc = c; best = { q, x, z, d, vk }; }
      }
      return best;
    }
    pace(d) { return clamp(6.5 + d * .17, 6.5, 12) * (this.ice ? .85 : 1); } // how fast a ground pass should still be when it arrives
    /* 11 v 11: the best place in front of runner q for a ball from p. The passer uses it to aim, the bots to decide, and the runners to see where to go, so everybody has the same idea.
       It tries places ahead of him in several directions. For each it asks: when is he there, how hard must the ball roll to be there at that moment, and can an opponent
       reach the ball anywhere on its way? The keeper only counts inside his box. o.ang, o.hold: what a person asked for. Gives { q, x, z, d, vk, ok (0..1), v (how good the place is) }. */
    space(p, q, o = {}) {
      const T = this.T[p.team], dir = T.dir, b = this.ball, from = b.owner === p || this.ph === 'dead' ? b : p, qv = hyp(q.vx, q.vz), vm = 7.75 * q.spd, L0 = o.hold != null ? 6 + (o.hold - .26) * 16 : 0, ops = this.T[1 - p.team].pl, { c1, ck } = this, line = this.offLine(p.team);
      if (this.offs() && !o.run && this.ph === 'play' && this.offAt(p.team, q.x + q.vx * .06, from.x)) return null; let best = null, bs = -9; const own = qv > 2.5 && q.vx * dir > -1 ? wrap(Math.atan2(q.vz, q.vx * dir)) : null;
      const A = own != null && Math.abs(own) > .16 ? [0, own, -.4, .4, -.85, .85] : [0, -.4, .4, -.85, .85]; for (let i = 0; i < A.length; i++) for (let j = 0; j < 5; j++) {
        const L = 4 + j * 3.5, ux = Math.cos(A[i]) * dir, uz = Math.sin(A[i]), x = q.x + ux * L, z = q.z + uz * L; if (Math.abs(x) > this.HL - 4 || Math.abs(z) > this.HW - 1.8) continue;
        const d = hyp(x - from.x, z - from.z); if (d < 5 || d > 42) continue; let s = 0; if (o.ang != null) { const w = Math.abs(wrap(Math.atan2(z - p.z, x - p.x) - o.ang)); if (w > .8) continue; s -= w * .5 + (L0 ? Math.abs(L - L0) * .012 : 0); }
        const va = q.vx * ux + q.vz * uz, side = Math.abs(q.vz * ux - q.vx * uz), tq = .06 + (o.run ? .1 : 0) + L / vm + (vm - va) * (vm - va) / (2 * 34 * vm) + side * .02; // when he is there: he has to speed up first, or turn
        let r = null, v1 = 0; for (const v of [10, 8.2, 6.6, 5.2]) { const e = this.roll(d, this.ice ? v * .85 : v); if (e.v > 26 || e.t < tq - (v < 7 ? .42 : .15)) { r = v < 6 && e.v <= 26 ? e : null; v1 = v; continue; } r = e; v1 = v; break; } if (!r || r.t < tq - .6) continue; // the hardest ball that does not run away from him
        const dx = (x - from.x) / d, dz = (z - from.z) / d, tx = Math.max(r.t, tq); let mg = 2; for (const e of ops) {
          if (e.off) continue; const ex = e.x + e.vx * .2, ez = e.z + e.vz * .2, late = (e.st === ST.TUMBLE || e.st === ST.GETUP ? .9 : .27) + (e.gk ? .08 : 0), v = 7.8 * e.spd; if (e.gk && !this.inBox(e.team, x, z)) continue;
          for (let k = e.gk ? 6 : 1; k <= 6; k++) { const t = r.t * k / 6, S = Math.min(d, (r.v + ck) / c1 * (1 - Math.exp(-c1 * t)) - ck * t); if (S < 1.2) continue; const g = (hyp(ex - from.x - dx * S, ez - from.z - dz * S) - (e.gk ? 1.3 : .95)) / v + late - (k === 6 ? tx : t); if (g < mg) mg = g; } if (mg < -.35) break; }
        const ok = 1 / (1 + Math.exp(-1.65 - 5.2 * mg)); /* measured: this is how often such a ball really arrives */ if (ok < .55) continue; const v = this.val(p.team, x, z), beh = x * dir > line ? 1 : 0; s += ok * (o.ang != null ? 1.1 + v * .5 + beh * .22 : v * 1.15 + beh * .05) - Math.max(0, r.t - tq - .35) * .15; if (q.spc === i * 5 + j && q.spp === p && this.t - q.spt < .3) s += o.ang != null ? .2 : .05; // stay with one idea
        if (s > bs) { bs = s; best = { q, x, z, d, vk: v1 / clamp(6.5 + d * .17, 6.5, 12), thr: true, ok, v, beh, tq, key: i * 5 + j }; }
      }
      if (best && !o.run) { q.spc = best.key; q.spp = p; q.spt = this.t; } return best;
    }
    // How long runner q needs to a place: he has to speed up first, or turn.
    away(q, x, z) { const dx = x - q.x, dz = z - q.z, L = hyp(dx, dz), vm = 7.75 * q.spd; if (L < .5) return 0; const ux = dx / L, uz = dz / L, va = q.vx * ux + q.vz * uz; return .06 + Math.max(0, L - .45) / vm + (vm - va) * (vm - va) / (2 * 34 * vm) + Math.abs(q.vz * ux - q.vx * uz) * .02; }
    /* 11 v 11: where should a high ball for q come down? He must be there in time, and the opponents later than him. A higher ball gives him more time, but them too.
       Gives { q, x, z, d, hi (how high: 1 is normal), ok (0..1) }. */
    drop(p, q, o = {}) {
      const T = this.T[p.team], dir = T.dir, b = this.ball, gs = 1 / Math.sqrt(this.g / 14), ops = this.T[1 - p.team].pl; if (this.offs() && !o.free && this.ph === 'play' && this.offAt(p.team, q.x + q.vx * .06, b.x)) return null; let best = null, bs = -9; const h0 = hyp(q.vx, q.vz) > 2 ? Math.atan2(q.vz, q.vx) : dir > 0 ? 0 : Math.PI;
      for (let i = 0; i < 25; i++) {
        const L = i ? 2.4 + ((i - 1) >> 3) * 3.1 : 0, a = h0 + (i - 1) % 8 * Math.PI / 4, x = q.x + Math.cos(a) * L, z = q.z + Math.sin(a) * L; if (Math.abs(x) > this.HL - 3 || Math.abs(z) > this.HW - 2) continue; const d = hyp(x - b.x, z - b.z); if (d < 8 || d > 48) continue;
        let s = 0; if (o.ang != null) { const w = Math.abs(wrap(Math.atan2(z - p.z, x - p.x) - o.ang)); if (w > .7) continue; s -= w * .5; if (o.pt) s -= Math.min(6, hyp(x - o.pt.x, z - o.pt.z)) * .05; s += Math.min(0, (x - q.x) * dir) * .02; if (o.hold > .45) s += (o.hold - .45) * (x - q.x) * dir * .05; } const tq = this.away(q, x, z);
        for (const hi of [1, 1.22]) {
          const t = clamp(.52 + d * .027, .6, 1.75) * gs * hi, tc = t - .1; if (tq > t) continue; let mg = 1.2; const ux = (x - b.x) / d, uz = (z - b.z) / d; let bl = 1;
          for (const e of ops) { if (e.off || e.gk && !this.inBox(e.team, x, z)) continue; const ex = e.x + e.vx * .25, ez = e.z + e.vz * .25, g = (e.st === ST.TUMBLE || e.st === ST.GETUP ? .9 : .3) + Math.max(0, hyp(ex - x, ez - z) - (e.gk ? 1.5 : .95)) / (7.8 * e.spd) - Math.max(tc, tq); if (g < mg) mg = g; const k = (e.x - b.x) * ux + (e.z - b.z) * uz; if (k > .3 && k < 3.2 / hi && Math.abs((e.x - b.x) * -uz + (e.z - b.z) * ux) < 1) bl = .6; } /* a man right in front of him can still block it */
          const ok = bl / (1 + Math.exp(-(1.1 + 2.6 * mg))); /* measured */ if (ok < .42) continue; const v = s + ok * (1 + this.val(p.team, x, z) * .5) - (hi > 1 ? .04 : 0) - Math.max(0, tq - tc) * .4 + (q.dpk === i && q.dpp === p && this.t - q.dpt < .3 ? .06 : 0); if (v > bs) { bs = v; best = { q, x, z, d, vk: 1, hi, ok, mg, tq, t, key: i }; }
        }
      }
      if (best) { q.dpk = best.key; q.dpp = p; q.dpt = this.t; } return best;
    }
    /* 11 v 11: a cross goes to a man, not to a spot. For every attacker near the goal: where can he be when the ball is at head height, before the defenders and out of reach of the keeper? */
    head_(p, wz) {
      const S = this.S, b = this.ball, dir = this.T[p.team].dir, gs = 1 / Math.sqrt(this.g / 14), ops = this.T[1 - p.team].pl; let best = null, bs = .22;
      for (const q of this.mates(p)) { if (q.gk || this.u(p.team, q.x) < this.HL - S.bd * 1.7 || Math.abs(q.z) > S.bw * .6 || this.offs() && this.ph === 'play' && this.offAt(p.team, q.x, b.x)) continue;
        for (let i = 0; i < 4; i++) for (let j = -3; j <= 3; j++) { const x = dir * (this.HL - 5 - i * 2.3), z = j * S.gw * .36, d = hyp(x - b.x, z - b.z); if (d < 6) continue; const tq = this.away(q, x, z);
          for (const hi of [.92, 1.12]) { const t = clamp(.52 + d * .027, .6, 1.75) * gs * hi; if (tq > t + .04) continue; let mg = .8; for (const e of ops) { if (e.off) continue; const g = (e.gk ? .28 : .3) + Math.max(0, hyp(e.x + e.vx * .25 - x, e.z + e.vz * .25 - z) - (e.gk ? 1.5 : .95)) / (7.8 * e.spd) - Math.max(t, tq); if (g < mg) mg = g; }
            const ok = 1 / (1 + Math.exp(.25 - 2.5 * mg)), s = ok * (1.1 - i * .1 - Math.abs(z) * .03) - Math.abs(z - wz) * .035; if (s > bs) { bs = s; best = { q, x, z, hi, ok, mg, t }; } } } }
      return best;
    }
    // Pass held longer: is there space in front of him where he is first? Then the ball goes there.
    through(p, m, ang, hold) {
      if (this.S.n === 11) { /* a tap is enough when he is already on his way: then only the safe ones. A short hold asks for it from anybody */
        const q = m.q, dir = this.T[p.team].dir, tap = hold < .26, on = p.thQ === q && this.t - (p.thT || 0) < .15; if (q.gk || q.role === 'D' && tap || Math.cos(ang) * dir < (tap ? .1 : -.45) || tap && !(q.vx * dir > 4.2 && (q.x - p.x) * dir > 2)) return null;
        const s = this.space(p, q, { ang, hold: tap ? null : hold }); if (!s || s.ok < (tap ? on ? .72 : .78 : on ? .55 : .62)) return null; p.thQ = m.q; p.thT = this.t; return s; }
      if (hold < .34 || m.q.gk) return null; const q = m.q, b = this.ball, K = .5 + .5 * this.k, dir = this.T[p.team].dir, v = hyp(q.vx, q.vz), f = v > 2.2 ? .3 : .55; let ux = (v > 2.2 ? q.vx / v : Math.cos(ang)) * (1 - f) + dir * f, uz = (v > 2.2 ? q.vz / v : Math.sin(ang)) * (1 - f); const l = hyp(ux, uz); if (l < .25) return null; ux /= l; uz /= l; if (ux * dir < -.35) return null; // not back towards my own goal
      const L = (4 + (hold - .34) * 12) * K; for (const k of [1, .7, .45]) { const x = q.x + ux * L * k, z = q.z + uz * L * k; if (Math.abs(x) > this.HL - 2 || Math.abs(z) > this.HW - 1.4) continue; const db = hyp(x - b.x, z - b.z), tb = this.roll(Math.max(1.5, db), this.pace(db) * .72).t, tq = .12 + hyp(x - q.x - q.vx * .1, z - q.z - q.vz * .1) / (7.9 * q.spd); if (tq > tb + .7) continue; let to = 9; for (const o of this.T[1 - p.team].pl) { if (o.off) continue; to = Math.min(to, .28 + hyp(o.x - x, o.z - z) / (o.gk ? 7 : 7.8)); } if (to < Math.max(tb, tq) - .05 || this.lane(p.team, b.x, b.z, x, z, 15) < .4) continue; return { q, x, z, d: db, vk: .72, thr: true }; } return null;
    }
    // One plan for the ring on the grass and for the kick itself.
    passPlan(p, ang, hold, lob, A = {}) {
      const m = this.findMate(p, ang, hold, lob, A), K = .5 + .5 * this.k, HL = this.HL - .8, HW = this.HW - .8;
      if (A.lv === 'manual') { const far = lob ? 34 : 30, d = A.pt ? clamp(hyp(A.pt.x - p.x, A.pt.z - p.z), 3, far * K + 6) : (lob ? lerp(12, 34, hold) : lerp(8, 27, hold)) * K; return { q: m && m.q, x: clamp(p.x + Math.cos(ang) * d, -HL, HL), z: clamp(p.z + Math.sin(ang) * d, -HW, HW), d, vk: 1 + hold * .3 }; } // exactly there, whoever comes
      if (!m) return null; if (!lob) return !A.feet && this.through(p, m, ang, hold) || m; if (this.S.n === 11 && !m.q.gk) { const s = this.drop(p, m.q, { ang, hold, pt: A.pt }); if (s) return s; }
      const deep = hold > .45 ? (hold - .3) * 9 * K : 0, dir = this.T[p.team].dir; return { q: m.q, d: m.d, vk: 1, thr: deep > 1.5, x: clamp(m.x + (Math.cos(ang) * .6 + dir * .4) * deep, -HL, HL), z: clamp(m.z + Math.sin(ang) * .6 * deep, -HW, HW) }; // hold = into space
    }
    humanPass(p, ang, hold, lob, free, A) {
      const S = this.S, dir = this.T[p.team].dir, u = this.u(p.team, p.x), us = this.userOf(p); A = A || (us ? this.aimOf(us, p, null, ang) : {});
      if (lob && u > this.HL - S.bd * 1.55 && Math.abs(p.z) > S.gw * .9) { // a cross: tap for the near post, hold for the far post
        const s = Math.sign(p.z), z = s * lerp(S.gw * .55, -S.gw * .95, hold), x = dir * (this.HL - S.spot * .62); return this.cross_(p, x, z, .012, free);
      }
      let m = this.passPlan(p, ang, hold, lob, A); if (!m && A.only) m = this.passPlan(p, ang, hold, lob, Object.assign({}, A, { only: null })); if (us) us.pq = null;
      const near = this.oppDist(p.team, p.x, p.z), turn = Math.abs(wrap(ang - p.h)), err = .012 + clamp(1.9 - near, 0, 1) * .022 + clamp(turn - 1.6, 0, 1.5) * .014; // a man on his back, or a ball played behind him: less exact
      if (!m) { const HL = this.HL - .8, HW = this.HW - .8, d = (lob ? lerp(12, 34, hold) : lerp(8, 24, hold)) * (.5 + .5 * this.k), x = clamp(p.x + Math.cos(ang) * d, -HL, HL), z = clamp(p.z + Math.sin(ang) * d, -HW, HW); return lob ? this.lobTo(p, x, z, null, .01, { free }) : this.passTo(p, x, z, null, .01, free); }
      if (lob) this.lobTo(p, m.x, m.z, m.q, .012, { free, flat: m.hi, ld: m.hi }); else { this.passTo(p, m.x, m.z, m.q, err, free, m.vk); if (m.thr && m.q && m.q.user < 0) { m.q.runT = 1.4; m.q.gx = m.x; m.q.gz = m.z; } if (m.thr) { if (this.S.n === 11 && m.q) this.ball.thr = { x: m.x, z: m.z, at: 0, e: null }; this.emit('thru', { p, q: m.q }); } }
    }
    // Where does this person aim? A swipe on the button, the mouse, the stick or keys, and with nothing pressed the way he faces.
    aimOf(u, p, B, ang) {
      const I = (this.inp && this.inp[u.i]) || NOIN, A = { lv: this.o.ps || 'semi', prev: u.pq, feet: !!I.tk && this.S.n === 11 && this.ph === 'play' && !this.ball.held }; /* feet: he has a button for through balls, so Pass always goes to the man */ if (B && B.m > .55) return Object.assign(A, { ang: Math.atan2(B.z, B.x), src: 'stick' });
      if (I.pt && hyp(I.pt.x - p.x, I.pt.z - p.z) > 1) return Object.assign(A, { ang: Math.atan2(I.pt.z - p.z, I.pt.x - p.x), src: 'mouse', pt: I.pt });
      if (I.m > .18) { u.la = Math.atan2(I.z, I.x); u.laT = this.t; } const k = I.keys ? 'keys' : 'stick'; if (I.m > .18 || this.t - (u.laT ?? -9) < .16) return Object.assign(A, { ang: u.la, src: k }); // the thumb may be off the stick a moment early
      return Object.assign(A, { ang: ang ?? p.h, src: 'face' });
    }
    // Ball into the box: finds the attacker who gets there first.
    cross_(p, x, z, err, free) {
      if (this.S.n === 11) { const m = this.head_(p, z); if (!free && (!m || m.ok < .32)) { let g = null; for (const q of this.mates(p)) { if (q.gk || this.u(p.team, q.x) < this.HL - this.S.bd * 2.3) continue; const s = this.drop(p, q, { free }); if (s && s.ok > .62 && (!g || s.ok > g.ok)) g = s; } if (g) return this.lobTo(p, g.x, g.z, g.q, err, { free, flat: g.hi, ld: g.hi }); } /* nobody can head it: to a free man near the box instead of to the keeper */ if (m) { this.lobTo(p, m.x, m.z, m.q, err, { ty: 1.75, flat: m.hi, sp: -(Math.sign(p.z) || 1) * this.T[p.team].dir * .22, free }); this.ball.hd = { x: m.x, z: m.z, t: this.ball.tt0 }; return; } }
      const s = Math.sign(p.z) || 1; let to = null, bt = 1e9; for (const q of this.mates(p)) { if (q.gk) continue; const d = hyp(q.x - x, q.z - z); if (d < bt) { bt = d; to = q; } }
      const d = hyp(x - this.ball.x, z - this.ball.z); this.lobTo(p, x, z, to, err, { ty: 1.75, flat: d > 18 ? .92 : 1, sp: -s * this.T[p.team].dir * .22, free });
    }
    /* How hard is this shot? 0 is a tap-in, 1 is a bad idea. Distance, how much of the goal he sees, a defender on him, and his balance: turned away,
       at full speed or first time. why: the biggest reason. The same for people and bots (11 v 11 for now). */
    hard(p, o = {}) {
      const S = this.S, gx = this.goalX(p.team), dx = Math.max(.5, Math.abs(gx - p.x)), d = hyp(dx, p.z), near = this.oppDist(p.team, p.x, p.z), open = Math.abs(Math.atan2(p.z + S.gw / 2, dx) - Math.atan2(p.z - S.gw / 2, dx)), flat = 2 * Math.atan(S.gw / 2 / d);
      const w = { far: .6 * Math.pow(clamp((d - 7) / 17, 0, 1.4), 1.15), angle: .34 * clamp((.86 - open / flat) / .5, 0, 1), press: .36 * clamp((2.3 - near) / 1.4, 0, 1) * clamp(d / 12, .45, 1), body: .22 * clamp((o.turn || 0) / .9, 0, 1) + (hyp(p.vx, p.vz) > 6.8 ? .1 : 0) + (o.first ? .16 : 0) };
      const v = w.far + w.angle + w.press + w.body; return { v, why: Object.keys(w).sort((a, b) => w[b] - w[a])[0] };
    }
    // Metres beside the place he aims at, one time in three more than that. A good striker makes a hard shot easier; nobody misses a tap-in.
    spray(p, v) { return (.12 + 4.5 * v) * (1.62 - p.sho * .85); }
    // The best power for a shot from here: the green part of the power bar.
    sweet(p) { if (this.S.n === 11) { const h = this.hard(p); return { c: clamp(.3 + hyp(this.goalX(p.team) - p.x, p.z) / this.S.fk * .46, .36, .8), w: clamp(.106 - .062 * h.v, .045, .1) }; } const d = hyp(this.goalX(p.team) - p.x, p.z), near = this.oppDist(p.team, p.x, p.z); return { c: clamp(.3 + d / this.S.fk * .46, .36, .8), w: .092 - .032 * clamp((2.6 - near) / 1.5, 0, 1) }; } // with a man on you the green part gets smaller
    /* Where in the goal? The mouse: right there. Up or down on the stick or keys: the corner on that side, from every place on the pitch.
       Straight ahead: the side the keeper leaves open. A little help towards the corner, never to the other side. */
    corner(p, ang, pt) {
      const b = this.ball, dir = this.T[p.team].dir, gx = this.goalX(p.team), hw = this.S.gw / 2, D = Math.max(1, Math.abs(gx - b.x)); let q;
      if (pt) { const dx = (pt.x - b.x) * dir; if (dx > 1.5) { q = clamp((b.z + (pt.z - b.z) / dx * Math.abs(gx - b.x)) / hw, -1.6, 1.6); if (Math.abs(pt.x) > this.HL - 4 && Math.abs(pt.z) < hw * 2.2) q = clamp(pt.z / hw, -1.6, 1.6); return clamp(Math.sign(q) * lerp(Math.abs(q), .84, Math.abs(q) > .3 ? .25 : 0), -.95, .95) * hw; } }
      const s = ang == null ? 0 : Math.sin(ang), f = ang == null ? 0 : Math.cos(ang) * dir; if (ang != null && f < -.8) q = 0; else if (Math.abs(s) > .32) { const r = f > .12 ? (b.z + s / f * D) / hw : 9; q = Math.sign(s) * (r * s > .25 && Math.abs(r) < .95 ? Math.abs(r) : .88); } else q = 0;
      if (Math.abs(q) < .3) { const g = this.gk(1 - p.team).z - b.z * .12; q = Math.abs(g) < .25 && Math.abs(s) > .1 ? Math.sign(s) * .62 : g > 0 ? -.62 : .62; } return clamp(Math.sign(q) * lerp(Math.abs(q), .84, .55), -.93, .93) * hw;
    }
    tuck(z, hw) { return Math.abs(z) > hw * .4 ? Math.sign(z) * Math.max(Math.abs(z), hw * .84) : z; } // perfect timing finds the corner he aims at, not the other one
    // How was the timing? 3 perfect, 2 good, 1 weak, 0 too much.
    grade(pow, z) { const e = pow - z.c, a = Math.abs(e); return a < z.w ? 3 : a < z.w + GOOD ? 2 : e < 0 ? 1 : 0; }
    // The mark in the goal while a person loads a shot: { x, y, z, on } where on means the power is right.
    shotMark(u) {
      const p = u.p; if (this.ph !== 'play' || !p || u.chgK !== 'b' || this.ball.owner !== p || !u.zone) return null; const gx = this.goalX(p.team), d = hyp(gx - p.x, p.z); if (d > this.S.fk * 1.15) return null;
      const I = this.inp && this.inp[u.i], ang = I && I.m > .18 ? Math.atan2(I.z, I.x) : null, k = I ? this.kindOf(u.team, I.b) : { kind: '' }, kind = k.kind || u.kind, hw = this.S.gw / 2; let z = this.corner(p, ang, I && !(I.b.m > .55) ? I.ps : null), g = this.grade(u.chg, u.zone), on = g === 3 || !!u.arm, y = u.arm ? this.S.gh * .55 : lerp(.4, this.S.gh * .7, clamp(u.chg / u.zone.c, 0, 1)) + Math.max(0, u.chg - u.zone.c - u.zone.w) * 4; if (u.arm) { z = this.tuck(z, hw); g = 3; } else if (kind) { on = true; if (kind === 'curl') { z = (k.side || Math.sign(z)) * hw * .85; y = this.S.gh * .7; } else if (kind === 'low') y = .35; else { z *= .6; y = this.S.gh * .56; } } else if (on) z = this.tuck(z, hw);
      return { x: gx, y, z, on, g: kind ? 3 : g, r: S11(this) && !u.arm ? .85 + this.hard(p).v : 1 }; // a hard shot has a big mark: it may land anywhere inside
    }
    // A person's shot. ang: where the stick points, pow: how long the button was held.
    // o.kind: normal, curl (bends to o.side), low (hard along the grass) or chip (over the keeper). o.air: head, volley, bike.
    humanShot(p, ang, pow, o = {}) {
      const S = this.S, b = this.ball, T = this.T[p.team], dir = T.dir, gx = this.goalX(p.team), hw = S.gw / 2, d = hyp(gx - b.x, b.z), kind = o.air ? '' : o.kind || '', gs = Math.sqrt(this.g / 14);
      let tz = this.corner(p, ang, o.pt);
      const near = this.oppDist(p.team, p.x, p.z), press = clamp(1.6 - near, 0, 1), me = this.userOf(p), sup = o.sup && T.pow >= 1 && (!me || me.arm) ? T.data.power : null;
      if (sup) { this.spend(T); if (me) me.arm = false; this.emit('super', { p, sup }); return this.superShot(p, tz, sup); }
      const { c, w } = o.zone || this.sweet(p), e = pow - c, perfect = Math.abs(e) < w && !o.air, over = clamp((e - w) / Math.max(.05, 1 - c - w), 0, 1), under = clamp((-e - w) / Math.max(.05, c - w), 0, 1); const g = o.air ? 2 : this.grade(pow, { c, w }), v0 = hyp(p.vx, p.vz), turn = Math.max(0, Math.abs(wrap(Math.atan2(tz - b.z, gx - b.x) - (o.h0 ?? p.h))) - .9), run = !!o.run && v0 > 6 && !kind && !o.air && g > 1; /* body: turned away from the goal is harder. Arriving at full speed: a power shot, straight and hard */
      let sig = (.2 + d * .018 + press * .3 + over * .45 + turn * .2 + (run ? .1 : v0 > 6.5 ? .05 : 0)) * (1.35 - p.sho * .5) * (perfect ? .42 : g === 2 ? .78 : 1), late = 0, h = null; if (S.n === 11) { h = this.hard(p, { turn }); p.miss = h; sig = this.spray(p, h.v) * (perfect ? .4 : g === 2 ? .8 : 1.15) + over * .5 + (run ? .08 : 0); }
      if (kind === 'chip') { const t = (.8 + d * .033) / gs; this.emit('kind', { p, k: 'chip' }); return this.shootAt(p, tz * .6 + this.gauss() * sig, S.gh * .56 + this.gauss() * sig * .5, d / t, 0, { late: .04, q: 2, kind: 'chip' }); }
      if (kind === 'low') { this.emit('kind', { p, k: 'low' }); return this.shootAt(p, tz + this.gauss() * (sig * .9 + .22), .3, 21 + pow * 7 + p.sho * 2, 0, { ground: true, late: -.09, q: 2, kind: 'low' }); }
      let v = clamp(18.5 + d * .3 + p.sho * 2, 19, 28) * (1 - under * .36 + over * .1) * (1 - turn * .12) * (run ? 1.1 : 1), ty = perfect ? S.gh * lerp(.6, .79, this.rnd()) : lerp(1.3, .3, under) + over * 1.9, k = run ? .03 : clamp(d / 30, .05, .55) * (.5 + p.tec * .5); if (run) { ty = Math.min(ty, S.gh * .58) + over * .6; late += .02; }
      if (kind === 'curl') { tz = (o.side || Math.sign(tz)) * hw * .85; v *= .86; ty = S.gh * lerp(.62, .8, this.rnd()); k = clamp(d / 18 - .12, .3, .82); sig *= .6 + clamp((d - 15) / 26, 0, .4); late = .08; this.emit('kind', { p, k: 'curl' }); }
      if (o.air) { v = o.air === 'head' ? 12 + pow * 5 : o.air === 'bike' ? 18.5 + pow * 7 : 18 + pow * 9; ty = o.air === 'head' ? .5 + pow * 1.3 : .5 + pow * 1.5; const tm = o.air === 'head' ? 1 : o.lead == null ? 1 : o.lead < .22 ? .6 : o.lead < .6 ? .85 : 1.1; sig = (sig + .5) * (o.air === 'bike' ? 1.5 : o.air === 'head' ? 1 : 1.35) * tm; if (tm < .7) { v *= 1.06; o.vq = 3; this.emit('sweetvolley', { p }); } else if (tm > 1) o.vq = 1; /* pressed just before the ball arrives: clean. Long before: scuffed */ k = 0; late = o.air === 'bike' ? .14 : .05; }
      if (perfect) { tz = this.tuck(tz, hw); v = Math.min(30.5, v + 1.6); late += .03; this.emit('perfect', { p }); }
      const sp = -Math.sign(tz - b.z * .3 || 1) * dir * k * v / Math.max(d, 9) * .9;
      this.shootAt(p, tz + this.gauss() * sig, Math.max(.28, ty + this.gauss() * sig * .7), v, sp, { why: h && (over > .25 ? 'power' : h.v > .34 ? h.why : ''), late: late - (o.air ? 0 : READ), fine: perfect ? 1 : kind === 'curl' ? .8 : g === 2 ? .35 : .2, q: o.vq ?? (kind && !perfect ? 2 : g), kind: kind || (run ? 'power' : o.air || '') });
    }
    superShot(p, tz, sup) {
      const b = this.ball, dir = this.T[p.team].dir, sgn = Math.sign(tz || 1), sp = sgn * dir * sup.curve * -1, g = this.gk(1 - p.team); b.tiny = sup.fx === 'tiny' ? .45 : 1;
      if (sup.fx === 'skip') { const X = Math.abs(b.x); this.shootAt(p, tz * .92, R + .03, sup.speed, 0, { sup, late: .12, skip: Math.min(this.HL - 1.5, Math.max(X + 1.2, this.HL - this.S.spot)), sty: this.S.gh * lerp(.42, .66, this.rnd()) }); this.slow = .35; return; }
      if (sup.fx === 'launch') { // slow at first, so the keeper sees it early; the speed at the goal is the same from any distance
        const gx = this.goalX(p.team), hw = this.S.gw / 2, to = clamp(tz, -hw * .84, hw * .84), D0 = Math.max(4, hyp(gx - b.x, to - b.z)), an = Math.atan2(to - b.z, gx - b.x), ty = this.S.gh * lerp(.4, .7, this.rnd());
        this.shootAt(p, to, ty, 20, 0, { sup, late: .3, la: (sup.top - sup.speed) / D0, sty: ty }); b.vx = Math.cos(an) * sup.speed; b.vz = Math.sin(an) * sup.speed; b.vy = 0; this.predict(); this.slow = .35; return;
      }
      if (sup.fx === 'erupt') { // steep up, and down again even steeper
        const gx = this.goalX(p.team), hw = this.S.gw / 2, to = clamp(tz * .9, -hw * .78, hw * .78), ty = this.S.gh * lerp(.3, .6, this.rnd()), D0 = Math.max(3, hyp(gx - b.x, to - b.z)), T1 = Math.max(.42, D0 / sup.speed), top = clamp(2 + D0 * .11, 2.6, 4.6), dip = Math.max(0, 8 * (top - ty / 2) / (this.g * T1 * T1) - 1);
        this.shootAt(p, to, ty, sup.speed, 0, { sup, late: .1 }); const v = this.arc(b.x, b.y, b.z, gx, ty, to, D0 / T1, 0, dip); b.vx = v.vx; b.vy = v.vy; b.vz = v.vz; b.dip = dip; b.lava = 1; this.predict(); this.slow = .35; return;
      }
      if (sup.fx === 'hole') { // straight at the black hole, which waits between the ball and the middle of the goal
        const gx = this.goalX(p.team), hw = this.S.gw / 2, D0 = Math.max(2, Math.abs(gx - b.x)), left = clamp(D0 * .5, 2.6, 8.5), f = Math.max(.12, 1 - left / D0), x = lerp(b.x, gx, f), z = lerp(b.z, 0, f), y = 1.75, to = clamp(tz * .9, -hw * .76, hw * .76);
        this.shootAt(p, 0, 1.2, sup.speed, 0, { sup }); const v = this.arc(b.x, b.y, b.z, x, y, z, sup.speed, 0); b.vx = v.vx; b.vy = v.vy; b.vz = v.vz; b.hole = { x, y, z, gx, tz: to, ty: this.S.gh * lerp(.35, .66, this.rnd()), s: this.rnd() < .5 ? -1 : 1, T: .42, t: 0, on: 0, a: 0, r: .5 }; this.predict(); this.slow = .35; return;
      }
      if (sup.fx === 'tilt') { // first wide on the side it is aimed at, then straight in; the start is turned until the end fits
        const gx = this.goalX(p.team), hw = this.S.gw / 2, to = clamp(tz * .85, -hw * .72, hw * .72), v = sup.speed, D0 = hyp(gx - b.x, to - b.z); let side = Math.sign(to || 1); if (b.z * side > this.HW * .4) side = -side; const th = .75 * clamp((D0 - 4) / 9, .25, 1) * side * dir, tT = Math.max(.12, D0 / v * .56), ts = -2 * th / tT; let an = Math.atan2(to - b.z, gx - b.x) + th * .6;
        for (let n = 0; n < 7; n++) { let x = b.x, z = b.z, a = an, t = 0; while ((gx - x) * dir > 0 && t < 3) { t += DT; a += ts * Math.max(0, 1 - t / tT) * DT; x += Math.cos(a) * v * DT; z += Math.sin(a) * v * DT; } an -= (z - to) / D0 * dir; }
        this.shootAt(p, b.z + Math.tan(an) * (gx - b.x), this.S.gh * lerp(.42, .66, this.rnd()), v, 0, { sup, late: .32, ts, tT }); const h = hyp(b.vx, b.vz); b.vx = Math.cos(an) * h; b.vz = Math.sin(an) * h; const T1 = D0 / h * 1.06, ty = this.S.gh * lerp(.42, .66, this.rnd()); b.vy = (ty - b.y + .5 * this.g * T1 * T1) / T1; this.predict(); this.slow = .35; return;
      }
      if (sup.fx === 'vortex') { // the first half goes to the other side; from close by it swings less wide
        const gx = this.goalX(p.team), hw = this.S.gw / 2, to = clamp(tz * .94, -hw * .8, hw * .8), mx = lerp(b.x, gx, .54); let k = .85, side = 0; for (; k > -.7; k -= .08) { side = -Math.sign(to || 1) * hw * k; const mz = lerp(b.z, side, .54), turn = wrap(Math.atan2(to - mz, gx - mx) - Math.atan2(side - b.z, gx - b.x)); if (Math.abs(turn) < .5) break; }
        this.shootAt(p, side, .75, sup.speed, 0, { sup, late: .42, vort: { x: mx, z: to, y: this.S.gh * lerp(.4, .68, this.rnd()) } }); this.slow = .35; return;
      }
      this.shootAt(p, tz * (sup.fx === 'bend' || sup.fx === 'swing' ? .64 : .97), sup.fx === 'float' ? this.S.gh * .8 : 1.35, sup.speed, sup.fx === 'bend' || sup.fx === 'swing' ? -sp : sp * .4, { sup, late: { bend: .5, swing: .6, ice: .06, flash: .3, float: .32, tiny: .32, fire: .12, bowl: .14 }[sup.fx] || .1 });
      if (sup.fx === 'ice' && !g.off) { this.setSt(g, ST.STUN, .42); g.sa = 0; g.vx = g.vz = 0; } this.slow = .35;
    }
    /* Skill moves. how: 'tap' (spin, or what the stick asks for), 'flick' (swipe on the button towards a), 'fake' (cancelled shot).
       Forward flicks pick the move that fits: through the legs, over the head, or a long touch into space. */
    skill(p, how, a) {
      const b = this.ball, T = this.T[p.team]; if (this.ph !== 'play' || b.owner !== p || b.held || p.trickCd > 0 || p.en < .1 || p.act || this.busy(p) || this.moving(p)) return false;
      const rel = a == null ? 0 : wrap(a - p.h), ar = Math.abs(rel); let k = how === 'fake' ? 'fake' : how === 'tap' ? (ar > 2.2 ? 'back' : ar > .95 ? 'side' : 'spin') : ar < .85 ? 'go' : ar < 2.25 ? 'side' : 'back'; if (a == null) a = p.h;
      let o = null, od = 4.2; for (const q of this.T[1 - p.team].pl) { if (q.off || q.gk && how !== 'fake' || q.st === ST.TUMBLE) continue; const dx = q.x - p.x, dz = q.z - p.z, d = hyp(dx, dz); if (d < od && (dx * Math.cos(p.h) + dz * Math.sin(p.h)) / (d || 1) > .25) { od = d; o = q; } } // who is in the way
      if (k === 'go') { k = o && od < 2.2 ? 'meg' : o ? 'over' : 'push'; if (o && k !== 'push') a = lerp(0, 1, .7) * wrap(Math.atan2(o.z - p.z, o.x - p.x) - a) + a; }
      const cx = Math.cos(a), cz = Math.sin(a), sp = p.spd, trick = t => { if (ok) o.fool = Math.max(o.fool, o.user >= 0 ? t * .5 : t); }, lv = o && o.user < 0 ? this.T[o.team].lv.wit : .6, L = T.moves || (T.moves = []), rep = L.filter(q => q === k).length, pr = clamp(1.08 - lv * .26 - rep * .24 - (k === 'over' ? .08 : 0), .2, 1), ok = o && (o.user >= 0 || this.rnd() < pr); L.push(k); if (L.length > 3) L.shift(); /* the same move again and again is easy to read */ p.trickCd = (.8) * (this.T[p.team].data.style === 'tilt' ? .75 : 1); p.sa = rel >= 0 ? 1 : -1; p.sb = a; p.sc = p.h;
      if (k === 'spin') { if (how === 'tap' && o && ar < .5) { const s = wrap(Math.atan2(o.z - p.z, o.x - p.x) - p.h) > 0 ? -1 : 1; a = p.h + s * .62; } p.en -= .12; p.inv = .3; p.boost = .4; this.setSt(p, ST.TRICK, .4); p.sa = this.rnd() < .5 ? 1 : -1; p.vx = Math.cos(a) * 8.2 * sp; p.vz = Math.sin(a) * 8.2 * sp; p.h = a; trick(.26); }
      else if (k === 'side') { p.en -= .08; p.inv = .36; p.boost = .55; const f = p.h; this.setSt(p, ST.CROQ, .24); p.vx = cx * 8.8 * sp + Math.cos(f) * 2.4; p.vz = cz * 8.8 * sp + Math.sin(f) * 2.4; trick(.42); }
      else if (k === 'back') { p.en -= .07; p.inv = .38; p.boost = .5; this.setSt(p, ST.DRAG, .38); p.dvd = false; trick(.55); }
      else if (k === 'fake') { p.en -= .06; p.inv = .24; p.boost = .55; this.setSt(p, ST.FAKE, .3); for (const q of this.T[1 - p.team].pl) { if (q.off || q.user >= 0 || this.busy(q)) continue; const d = hyp(q.x - p.x, q.z - p.z), w = this.T[q.team].lv.wit; if (q.gk) { if (hyp(this.goalX(p.team) - p.x, p.z) < this.S.fk * .6 && this.rnd() < .5 - w * .32) this.dive(q, (this.rnd() < .5 ? -1 : 1) * 2.2, .9, .35, 6); } else if (d < 4.6 && this.rnd() < pr) { if (d > 1.7 && this.rnd() < .45) this.slide(q, Math.atan2(p.z - q.z, p.x - q.x) + (this.rnd() - .5) * .5); else q.fool = .6; } } }
      else if (k === 'meg') { p.en -= .13; p.inv = .3; p.ghost = .6; p.boost = .8; const r = this.roll(5.4, 5.4); this.kick(p, { vx: cx * r.v, vz: cz * r.v, vy: 0, t: r.t }, { to: p, self: true, tx: p.x + cx * 5.4, tz: p.z + cz * 5.4 }); if (ok) o.fool = Math.max(o.fool, o.user >= 0 ? .4 : .8); this.setSt(p, ST.KICK, .2); p.sa = .5; }
      else if (k === 'over') { p.en -= .15; p.ghost = .5; p.boost = 1.15; const D = clamp(od + 4.3, 6.2, 8.6), t = 1.08 / Math.sqrt(this.g / 14), x = clamp(p.x + cx * D, -this.HL + 1, this.HL - 1), z = clamp(p.z + cz * D, -this.HW + 1, this.HW - 1), v = this.arc(b.x, b.y, b.z, x, R, z, hyp(x - b.x, z - b.z) / t, 0); this.kick(p, v, { to: p, self: true, tx: x, tz: z, lob: true }); if (ok) o.fool = Math.max(o.fool, o.user >= 0 ? .35 : .55); else o.leap = .75; /* he saw it coming and jumps */ this.setSt(p, ST.FLICK, .34); }
      else { p.en -= .09; p.boost = .95; let q = null, qd = 9, D = 6.4 * (.7 + .3 * this.k); for (const e of this.T[1 - p.team].pl) { if (e.off || e.gk) continue; const dx = e.x - p.x, dz = e.z - p.z, d = hyp(dx, dz), w = wrap(Math.atan2(dz, dx) - a); if (d < qd && Math.abs(w) < .34) { qd = d; q = w; } } if (q != null) { a += (q > 0 ? -1 : 1) * (.42 + .25 * clamp(1 - qd / 9, 0, 1)); D += 1; } const ux = Math.cos(a), uz = Math.sin(a), r = this.roll(D, 5.8); this.kick(p, { vx: ux * r.v, vz: uz * r.v, vy: 0, t: r.t }, { to: p, self: true, tx: p.x + ux * D, tz: p.z + uz * D }); this.setSt(p, ST.KICK, .22); p.sa = .55; }
      if (o || k === 'fake') p.ole = { o, k, t: k === 'over' ? 1.35 : .85 }; this.emit('trick', { p, k }); return true;
    }
    // Did the move work? Then the crowd says so and the power line grows.
    oleTick(p, dt) { const q = p.ole; if (!q || (q.t -= dt) > 0) return; p.ole = null; const b = this.ball, T = this.T[p.team], ok = b.owner ? b.owner.team === p.team : b.target && b.target.team === p.team; if (!ok || this.ph !== 'play') return; if (q.o && hyp(q.o.x - p.x, q.o.z - p.z) < 1.5 && this.u(p.team, q.o.x) > this.u(p.team, p.x)) return; this.fill(T, q.k === 'meg' || q.k === 'over' ? .1 : .055); this.emit('ole', { p, k: q.k }); }
    windup(p, k, t, a) { if (p.act) return; p.act = Object.assign({ k, t }, a); this.setSt(p, ST.KICK, k === 'shot' ? .5 : .38); p.sa = k === 'shot' ? 1 : .55; }
    doAct(p) {
      const a = p.act; p.act = null; if (!this.owns(p)) return;
      if (a.k === 'pass') a.ai ? (this.passTo(p, a.x, a.z, a.to, a.err, false, a.vk || 1), a.thr && (this.ball.thr = { x: a.x, z: a.z, at: 0, e: null })) : this.humanPass(p, a.ang, a.hold, false, false, a.A);
      else if (a.k === 'lob') a.ai ? (a.cross ? this.cross_(p, a.x, a.z, a.err) : this.lobTo(p, a.x, a.z, a.to, a.err, { flat: a.hi, ld: a.hi })) : this.humanPass(p, a.ang, a.hold, true, false, a.A);
      else if (a.k === 'shot') a.ai ? (a.sup ? this.superShot(p, a.tz, a.sup) : this.shootAt(p, a.tz, a.ty, a.v, a.sp, { ground: a.ground })) : this.humanShot(p, a.ang, a.pow, a);
    }
    poke(p, ang) { if (p.cool > 0 || this.busy(p)) return; this.setSt(p, ST.POKE, .3); p.sa = 1; p.cool = .62; p.dvd = false; p.h = ang; p.vx = Math.cos(ang) * 8.4; p.vz = Math.sin(ang) * 8.4; this.emit('poke', { p }); }
    slide(p, ang) { if (p.cool > 0 || this.busy(p)) return; this.setSt(p, ST.SLIDE, .62); p.cool = 1.15; p.dvd = false; p.h = ang; const v = Math.max(9.6, hyp(p.vx, p.vz) * 1.15); p.vx = Math.cos(ang) * v; p.vz = Math.sin(ang) * v; this.emit('slide', { p }); }

    /* ---------- tackles, fouls, cards ---------- */
    // Runs while a player is lunging or sliding.
    tackleHits(p) {
      if (p.dvd || this.ph !== 'play') return; const b = this.ball, sl = p.st === ST.SLIDE, o = b.owner, cx = Math.cos(p.h), cz = Math.sin(p.h), fx = p.x + cx * (sl ? .75 : .55), fz = p.z + cz * (sl ? .75 : .55);
      if (!o) { if (b.y < .9 && hyp(b.x - fx, b.z - fz) < .8 && b.kt > .08) { p.dvd = true; const v = sl ? 9 : 6; this.kick(p, { vx: cx * v + this.gauss() * 1.5, vz: cz * v + this.gauss() * 1.5, vy: sl ? 1.6 : 0 }, {}); return; } }
      if (o && o.team !== p.team && !b.held) {
        const db = hyp(b.x - fx, b.z - fz), dp = hyp(o.x - fx, o.z - fz);
        if (db < (sl ? .82 : .78) || dp < .72) { p.dvd = true; return this.tackle(p, o, sl, db); }
      }
      if (sl && p.stt > .06) for (const q of this.T[1 - p.team].pl) { // wiped out somebody who did not even have the ball
        if (q === o || q.off || q.st === ST.TUMBLE || hyp(q.x - fx, q.z - fz) > .6) continue; p.dvd = true;
        if (this.rnd() < .6 * this.foulK) this.foul(p, q, true, .55, 'He did not have the ball'); else this.setSt(q, ST.STUMBLE, .5); return;
      }
    }
    tackle(p, o, sl, db) {
      const b = this.ball, dx = o.x - p.x, dz = o.z - p.z, d = hyp(dx, dz) || .01, from = (dx * Math.cos(o.h) + dz * Math.sin(o.h)) / d; // 1: from behind, -1: from the front
      const lv = this.T[p.team].lv, sk = (p.def - .7) * .5 - (o.tec - .7) * .85 + (p.phy - o.phy) * .0015 + (this.T[p.team].data.ovr - this.T[o.team].data.ovr) * .016 + (p.user < 0 ? lv.tac : .06); let win = (from > .35 ? .3 : from > -.3 ? .56 : .7) + (sl ? .08 : 0) + sk; if (this.T[o.team].data.style === 'hold') win *= .88; if (db < .45) win += .12; if (hyp(o.vx, o.vz) > 7) win += .05;
      let foul = (from > .35 ? .72 : from > -.3 ? .42 : .24) + (sl ? .16 : 0); if (o.inv > 0) { win *= .12; foul += .25; } if (o.shield) win *= clamp(.38 - (o.phy - 74) * .008, .18, .6); foul *= .55 + .45 * this.foulK; const far = hyp(this.goalX(o.team) - o.x, o.z) > this.S.fk; if (far) foul *= .42; if (o.shield) foul *= .62;
      if (o.user >= 0 && p.user < 0) foul += (far ? .02 : this.S.n === 11 ? .15 : .13) * this.foulK; if (p.user < 0) foul *= (p.yel ? .6 : 1) * (this.inBox(p.team, o.x, o.z) ? .55 : 1); // bots are a little clumsy against people, so people win free kicks. Somebody with a yellow card is careful
      const sev = clamp((from > .35 ? .42 : .15) + (sl ? .3 : 0) + this.rnd() * .3 + (hyp(p.vx, p.vz) - 7) * .03, 0, 1);
      if (this.rnd() < clamp(win, .04, .93)) {
        if (sl && this.rnd() < .13 * this.foulK) return this.foul(p, o, sl, sev * .7);
        this.T[p.team].st.tackles++; this.fill(this.T[p.team], .03); o.act = null; this.setSt(o, ST.STUMBLE, .5); this.emit('win', { p }); b.last = p; if (sl) this.risk(o, .004); b.lt = p.team; b.kid++;
        if (!sl && this.rnd() < .72) { this.give(p); this.setSt(p, ST.RUN); } else { const a = p.h + this.gauss() * .5, v = sl ? 8.5 : 5; this.kick(p, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: sl ? 1.8 : 0 }, {}); }
      } else if (this.rnd() < clamp(foul, 0, .96)) this.foul(p, o, sl, sev);
      else { p.cool = .9; if (!sl) this.setSt(p, ST.STUMBLE, .5); if (o.inv <= 0 && this.rnd() < .3) { o.vx *= .55; o.vz *= .55; } this.emit('miss', { p }); }
    }
    /* The referee. What he saw decides the card, not luck: how hard it was, whether it stopped a clear chance, and how often this player did it already.
       First a word, then yellow, and a second yellow is red. */
    judge(p, o, sl, sev, last) {
      const k = (this.foulK - 1) * .12, s = sev + (last ? .22 : 0); p.fl = (p.fl || 0) + 1; if (this.o.train) return null;
      const y = s > .92 - k || (p.fl > 2 && !p.yel && sev > .3) || (p.fl > 1 && sev > .72 - k); if (last && sl && s > 1.14 - k) return 'r'; if (!y) return !p.yel && (p.fl > 1 || sev > .6) ? 'w' : null; return p.yel ? 'r' : 'y';
    }
    // Is his team better off if play goes on? Then the referee waits a moment before he decides.
    canPlayOn(o, type) {
      if (type === 'pen' || this.so || this.o.train) return null; const b = this.ball, near = (l, x, z) => l.reduce((a, q) => { const d = hyp(q.x - x, q.z - z); return q !== o && q.st === ST.RUN && d < a.d ? { p: q, d } : a; }, { p: null, d: 99 }), m = near(this.outfield(o.team), b.x, b.z); if (!m.p || m.d > 7) return null;
      const e = near(this.outfield(1 - o.team), (m.p.x + b.x) / 2, (m.p.z + b.z) / 2); return e.d > m.d * .75 + 1.6 && this.u(o.team, m.p.x) > this.u(o.team, o.x) - (type === 'fk' ? 1 : 3.5) ? m.p : null;
    }
    advTick(dt) {
      const a = this.adv, b = this.ball, w = b.owner; if (!a) return; a.t -= dt; if (w && w.team !== a.set.team) return this.advBack(); if (b.shot && b.lt === a.set.team) return this.advOver(); if (a.t > 0) return; if (w) return this.advOver(); const n = this.nearest(this.P.filter(q => !q.off && q.st === ST.RUN), b.x, b.z); n && n.p.team === a.set.team ? this.advOver() : this.advBack();
    }
    advOver() { const a = this.adv; this.adv = null; this.emit('adv', { k: 'good', p: a.set.off }); if (a.set.card) this.emit('booked', { p: a.set.off, card: a.set.card }); }
    advBack() { const a = this.adv; if (!a) return false; this.adv = null; const s = a.set; this.stop(s, a.e, true); return true; }
    stop(s, e, back) { this.set = s; this.ball.shot = null; this.ph = 'foul'; this.pt = 0; this.wiped = false; this.slow = .32; this.emit('foul', Object.assign(e, { back })); }
    foul(p, o, sl, sev, why) {
      if (this.adv) return;
      this.risk(o, .006 + sev * .011);
      if (this.ph !== 'play') return; const T = this.T[o.team], S = this.S, dir = T.dir, b = this.ball; this.T[p.team].st.fouls++; this.fill(T, .045); o.act = null;
      this.setSt(o, ST.TUMBLE, 1.05 + sev * .5); const a = Math.atan2(p.vz, p.vx), v = 3 + sev * 4.5; o.vx = o.vx * .45 + Math.cos(a) * v; o.vz = o.vz * .45 + Math.sin(a) * v; o.vy = 3.4 + sev * 3.4; o.y = .05; o.sa = this.rnd() < .5 ? 1 : -1; o.sb = this.rnd() * .8; o.boost = 0; o.inv = 0;
      const x = clamp(o.x, -this.HL + .6, this.HL - .6), z = clamp(o.z, -this.HW + .6, this.HW - .6), pen = this.inBox(p.team, x, z), dg = hyp(dir * this.HL - x, z), type = pen ? 'pen' : dg < S.fk ? 'fk' : 'far';
      let card = null; const last = !pen && dg < S.fk && !this.outfield(p.team).some(q => q !== p && this.u(o.team, q.x) > this.u(o.team, o.x)); const at = ((o.x - p.x) * Math.cos(o.h) + (o.z - p.z) * Math.sin(o.h)) / (hyp(o.x - p.x, o.z - p.z) || 1); why = why || (last ? 'He stopped a clear chance' : at > .35 ? (sl ? 'Slide from behind' : 'Tackle from behind') : sl ? 'Late slide' : 'Late tackle');
      card = this.judge(p, o, sl, sev, last); const warn = card === 'w'; if (warn) card = null; if (card === 'r' && this.outfield(p.team).length <= Math.max(2, S.n - 4)) card = 'y'; if (card) { p.yel++; this.T[p.team].st[card === 'r' ? 'red' : 'yel']++; }
      if (b.owner === o) { b.owner = null; b.vx = Math.cos(a) * 4; b.vz = Math.sin(a) * 4; b.vy = 2.5; b.kicker = o; b.kt = 0; b.shot = null; b.target = null; }
      const s = { type, team: o.team, x, z, off: p, vic: o, card, dg }, e = { p, o, card, warn, why, type, sl, sev, x, z }, go = card === 'r' ? null : this.canPlayOn(o, type);
      if (go) { const d = hyp(go.x - b.x, go.z - b.z) || 1, v = Math.min(11, 5 + d); const pt = T.st.pass; this.kick(o, { vx: (go.x - b.x) / d * v, vz: (go.z - b.z) / d * v, vy: .8, t: d / v }, { to: go, tx: go.x, tz: go.z }); T.st.pass = pt; p.cool = 1.4; this.adv = { t: 1.3, set: s, e }; return this.emit('adv', { k: 'on', p, o, x, z }); }
      this.stop(s, e, false);
    }

    /* ---------- restarts ---------- */
    clearAll() { this.adv = null; this.ball.offT = -1; for (const p of this.P) { p.vx = p.vz = p.vy = p.y = 0; p.act = null; p.wx = p.wz = 0; p.cool = 0; p.inv = 0; p.boost = 0; p.mark = p.cut = null; p.runT = p.ckT = p.lapse = 0; p.fool = p.ghost = 0; p.ole = null; p.shield = false; if (p.st !== ST.RUN) this.setSt(p, ST.RUN); p.dvd = false; } const b = this.ball; b.owner = null; b.held = false; b.vx = b.vy = b.vz = b.sp = 0; b.shot = null; b.target = null; b.tiny = 1; b.sup = null; b.y = R; b.net = 0; b.idle = 0; this.cross = null; for (const u of this.users) { u.chg = 0; u.chgK = ''; u.buf = null; u.dive = null; u.assist = 1; } this.slow = 1; }
    put(p, x, z, h) { p.x = x; p.z = z; p.y = 0; if (h != null) p.h = h; p.tx = x; p.tz = z; p.vx = p.vz = 0; }
    kickoff(team) {
      this.clearAll(); this.ph = 'kickoff'; this.pt = 0; this.poss = team; const b = this.ball; b.x = b.z = 0; b.last = null; b.lt = team; b.kicker = null;
      for (const T of this.T) for (const p of T.pl) { if (p.off) continue; const u = p.gk ? -this.HL + 1 : -this.HL * .5 + p.fx * this.HL * .42 - 1; let x = Math.min(u, -1.2), z = p.fz * this.HW * .82; if (hyp(x, z) < this.S.cr + .4 && T.i !== team) x = -Math.sqrt(Math.max(0, (this.S.cr + .5) ** 2 - z * z)); this.put(p, x * T.dir, z, T.dir > 0 ? 0 : Math.PI); }
      const T = this.T[team], f = this.outfield(team).sort((a, c) => c.fx - a.fx); const a = f[0], c = f[1]; this.put(a, -T.dir * .75, 0, T.dir > 0 ? 0 : Math.PI); if (c) this.put(c, -T.dir * 2.6, 3.4, Math.atan2(-3.4, T.dir * 2.6)); this.taker = a; this.set = { type: 'kickoff', team, taker: a };
      this.pickUsers(a); this.emit('kickoff', { team });
    }
    // Hands each person a player after a restart.
    pickUsers(taker) {
      const used = new Set(); for (const p of this.P) p.user = -1;
      const us = this.users.slice().sort((a, b) => (a.team === (taker && taker.team) ? 0 : 1) - (b.team === (taker && taker.team) ? 0 : 1) || a.opp - b.opp);
      for (const u of us) { let p = null; if (taker && taker.team === u.team && !used.has(taker)) { p = taker; u.opp++; } else { const n = this.nearest(this.outfield(u.team).filter(q => !used.has(q)), this.ball.x, this.ball.z); p = n && n.p; } if (p) { used.add(p); this.setUser(u, p); } }
    }
    setUser(u, p) { if (!p || u.p === p && p.user === u.i) return; if (p.user >= 0 && p.user !== u.i) return; if (u.p && u.p.user === u.i) { u.p.user = -1; u.p.thk = .05; } u.p = p; p.user = u.i; u.sw = 0; u.idle = 0; u.fresh = 0; u.need = 0; u.sug = null; u.blend = .2; }
    userOf(p) { return p && p.user >= 0 ? this.users[p.user] : null; }
    teamUser(team) { return this.users.find(u => u.team === team) || null; }

    // Throw-ins, corners, goal kicks and far free kicks.
    dead(type, team, x, z, cut) {
      const S = this.S, T = this.T[team], b = this.ball, dir = T.dir; this.clearAll(); b.x = x; b.z = z; b.y = R; b.lt = team; this.poss = team; let tk;
      if (type === 'goalkick') tk = this.gk(team); else tk = this.nearest(this.outfield(team), x, z).p;
      const s = { type, team, x, z, taker: tk, ready: false, wait: 0 }; this.set = s; this.ph = 'dead'; this.pt = 0; this.taker = tk;
      if (type === 'corner') {
        const gx = dir * this.HL, sz = Math.sign(z), up = q => S.n === 11 && q.role === 'D' && Math.abs(q.fz) < .5 && q.user < 0 ? .7 : q.fx, /* the two centre-backs come up for a header */ att = this.outfield(team).filter(p => p !== tk).sort((a, c) => up(c) - up(a)), def = this.outfield(1 - team).sort((a, c) => a.fx - c.fx), n = S.n === 11 ? 5 : 3;
        const spots = [[S.spot * .62, sz * S.gw * .5], [S.spot * .8, -sz * S.gw * .35], [S.spot * .55, -sz * S.gw * .85], [S.spot * 1.15, sz * S.gw * .1], [S.bd * .95, -sz * S.gw * 1.1]];
        att.forEach((p, i) => { if (i < n) { const q = spots[i]; this.put(p, gx - dir * (q[0] + 1.6), q[1] + (this.rnd() - .5) * 1.4, dir > 0 ? 0 : Math.PI); p.tx = p.x; p.tz = p.z; } else { const k = i - n; this.put(p, gx - dir * (S.bd * 1.5 + k * 7 * this.k + 3), sz * (6 - k * 7) * this.k * 1.2, dir > 0 ? 0 : Math.PI); } });
        def.forEach((p, i) => { if (i < n) { const m = att[i]; if (m) this.put(p, m.x + dir * .9, m.z + (this.rnd() - .5) * .8, dir > 0 ? Math.PI : 0); else this.put(p, gx - dir * 3, 0, dir > 0 ? Math.PI : 0); } else if (i === n) this.put(p, gx - dir * 1, sz * S.gw * .5, dir > 0 ? Math.PI : 0); else this.put(p, gx - dir * (S.bd * 1.25 + (i - n) * 6 * this.k), (i % 2 ? 1 : -1) * 6 * this.k, dir > 0 ? Math.PI : 0); });
        this.put(this.gk(1 - team), gx - dir * .7, 0, dir > 0 ? Math.PI : 0); this.put(this.gk(team), -gx + dir * 4, 0); cut = true; T.st.corners++;
      } else if (type === 'goalkick') {
        for (const TT of this.T) for (const p of TT.pl) { if (p.off) continue; const own = TT.i === team, u = p.gk ? -this.HL + (own ? 0 : 3) : own ? p.fx * this.HL * .62 - this.HL * .08 : p.fx * this.HL * .55 - this.HL * .06; this.put(p, u * TT.dir, p.fz * this.HW * (own ? .95 : .8), TT.dir > 0 ? 0 : Math.PI); }
        for (const p of this.outfield(1 - team)) if (this.inBox(team, p.x, p.z)) p.x = -dir * (this.HL - S.bd - 1.5); cut = true;
      }
      const ang = type === 'throwin' ? Math.atan2(-z, dir * 4) : type === 'corner' ? Math.atan2(-z, dir * -this.HL * 0 - dir * .6) : dir > 0 ? 0 : Math.PI; s.ang = ang;
      const back = type === 'throwin' ? -.35 : .85; s.px = x - Math.cos(ang) * back * (type === 'throwin' ? -1 : 1); s.pz = z - Math.sin(ang) * back * (type === 'throwin' ? -1 : 1);
      if (cut) { this.put(tk, s.px, s.pz, ang); s.ready = true; }
      if (type === 'far') for (const q of this.outfield(1 - team)) { const d = hyp(q.x - x, q.z - z), D = 5.5 * (.5 + .5 * this.k); if (d < D) { const h = d > .3 ? Math.atan2(q.z - z, q.x - x) : dir > 0 ? 0 : Math.PI; this.put(q, clamp(x + Math.cos(h) * D, -this.HL + 1, this.HL - 1), clamp(z + Math.sin(h) * D, -this.HW + 1, this.HW - 1), Math.atan2(z - q.z, x - q.x)); } } // the others step back
      this.pickUsers(tk); this.emit('restart', { type, team, x, z, cut });
    }
    // Free kick near goal: wall, keeper, and a kicker who waits for a swipe.
    freeKick(team, x, z, want) {
      const S = this.S, T = this.T[team], O = this.T[1 - team], dir = T.dir, gx = dir * this.HL, b = this.ball; this.clearAll(); if (!this.so) T.st.fks++;
      const lim = this.HL - 1.2; x = clamp(x, -lim, lim); if (this.inBox(1 - team, x, z)) x = dir * (this.HL - S.bd - .4); b.x = x; b.z = z; b.lt = team; this.poss = team;
      const dg = hyp(gx - x, z), sd = Math.sign(z) || 1, ax = gx, az = sd * S.gw * .24, ux0 = ax - x, uz0 = az - z, m = hyp(ux0, uz0), ux = ux0 / m, uz = uz0 / m, wd = clamp(dg * .42, 3.2, 6.6);
      const tk = this.setTaker(team), h = Math.atan2(-z, gx - x), hx = Math.cos(h), hz = Math.sin(h); this.put(tk, x - hx * 2.3 - hz * 1.05, z - hz * 2.3 + hx * 1.05, h); this.setSt(tk, ST.READY);
      const def = this.outfield(1 - team).sort((a, c) => c.fx - a.fx), nW = Math.min(S.wall + (dg < S.fk * .55 && S.n > 4 ? 1 : 0), def.length - (S.n === 4 ? 0 : 1)); const wall = def.slice(S.n === 4 ? 0 : 1, (S.n === 4 ? 0 : 1) + nW), hd = this.users.some(u => u.team !== team), jump = want ?? (hd ? 'user' : this.rnd() < .5); /* a wall that will jump gives itself away */
      wall.forEach((p, i) => { const o = (i - (wall.length - 1) / 2) * .82; this.put(p, clamp(x + ux * wd - uz * o, -lim, lim), z + uz * wd + ux * o, Math.atan2(z - (z + uz * wd), x - (x + ux * wd))); this.setSt(p, ST.WALL); p.sa = jump === true ? 1 : 0; });
      const att = this.outfield(team).filter(p => p !== tk).sort((a, c) => c.fx - a.fx), nB = Math.min(att.length - (S.n > 4 ? 1 : 0), S.n === 11 ? 5 : S.n === 7 ? 3 : 2), lineX = Math.max(Math.min(dg * .5, S.bd * .9), S.spot * .7);
      att.forEach((p, i) => { if (i < nB) { const q = (i - (nB - 1) / 2) / Math.max(1, nB - 1), zz = -sd * S.gw * .75 + q * S.bw * .56; let xx = gx - dir * (lineX + (i % 2) * 1.1); if (hyp(xx - x, zz - z) < 3) xx = gx - dir * (lineX * .7); this.put(p, xx, zz, dir > 0 ? 0 : Math.PI); } else this.put(p, clamp(x - dir * (3 + (i - nB) * 7 * this.k), -lim, lim), clamp(z - sd * (9 + (i - nB) * 3) * (.4 + .6 * this.k), -this.HW + 1, this.HW - 1), dir > 0 ? 0 : Math.PI); });
      const rest = def.filter(p => !wall.includes(p)); rest.forEach((p, i) => { const mk = att[i % Math.max(1, nB)]; if (i === rest.length - 1 && S.n > 4) this.put(p, dir * this.HL * .1, 0, dir > 0 ? Math.PI : 0); else if (mk) this.put(p, mk.x + dir * 1, mk.z + .5, dir > 0 ? Math.PI : 0); });
      const g = this.gk(1 - team); this.put(g, gx - dir * .55, -sd * S.gw * .07 + (hd ? 0 : this.gauss() * S.gw * .09), dir > 0 ? Math.PI : 0); this.put(this.gk(team), -gx + dir * 5, 0, dir > 0 ? 0 : Math.PI);
      if (this.so) [...att, ...rest].forEach((p, i) => this.put(p, -dir * 2 - dir * (i % 2), (i - (att.length + rest.length) / 2) * 1.2, dir > 0 ? 0 : Math.PI)); // only the wall and the keeper stay
      this.ph = 'aim'; this.pt = 0; this.set = { type: 'fk', team, x, z, taker: tk, h, wall, jump, dg, limit: 18, bot: tk.user < 0, wait: 1.6 + this.rnd() * .8, so: !!this.so }; this.emit('set', { type: 'fk', team, so: !!this.so });
    }
    // Picks who shoots: for people it takes turns, for bots it is the best shooter.
    setTaker(team) { if (this.force) { const p = this.force; this.force = null; this.pickUsers(p); return p; } const l = this.outfield(team).sort((a, b) => b.sho - a.sho); this.soIdx = this.soIdx || [0, 0]; const tk = this.so ? l[this.soIdx[team]++ % l.length] : l[0]; this.pickUsers(tk); return tk; }
    penalty(team) {
      const S = this.S, T = this.T[team], dir = T.dir, gx = dir * this.HL, b = this.ball; this.clearAll(); if (!this.so) T.st.pens++;
      b.x = gx - dir * S.spot; b.z = 0; b.lt = team; this.poss = team; const tk = this.setTaker(team); this.put(tk, b.x - dir * 2.9, dir * 1.15, dir > 0 ? 0 : Math.PI); this.setSt(tk, ST.READY);
      const g = this.gk(1 - team); this.put(g, gx - dir * .25, 0, dir > 0 ? Math.PI : 0);
      if (this.so) { for (const T2 of this.T) T2.pl.forEach((p, i) => { if (p === tk || p === g || p.off) return; if (p.gk) this.put(p, gx - dir * (S.bd * .7), S.bw * .5 + 2.5, dir > 0 ? 0 : Math.PI); else this.put(p, -dir * 1.5 + (T2.i ? .5 : -.5), (i - T2.pl.length / 2) * 1.15, dir > 0 ? 0 : Math.PI); }); }
      else { const rest = this.P.filter(p => !p.off && !p.gk && p !== tk), ex = gx - dir * (S.bd + 1.1); rest.forEach((p, i) => { const s = i % 2 ? 1 : -1, k = (i / 2) | 0; this.put(p, ex - dir * ((k % 2) * .9 + (p.role === 'D' && p.team === team ? 5 * this.k + 2 : 0)), s * (3.1 + k * (S.bw * .5 - 2.6) / Math.max(1, rest.length / 2 - 1)), dir > 0 ? 0 : Math.PI); }); /* a gap in the middle for the run-up */ this.put(this.gk(team), -gx + dir * 5, 0); }
      this.ph = 'aim'; this.pt = 0; this.set = { type: 'pen', team, x: b.x, z: 0, taker: tk, h: dir > 0 ? 0 : Math.PI, wall: [], dg: S.spot, limit: 18, bot: tk.user < 0, wait: 1.5 + this.rnd() * .8, so: !!this.so }; this.emit('set', { type: 'pen', team, so: !!this.so });
    }
    /* A shot from a set piece. a: { tz, ty } the point in the goal, curve -1..1, power 0..1, ground: along the turf, human,
       or { pass: player, lob } for a ball to a team-mate. After a person has drawn it, the kicker runs up and a ring closes on the ball. */
    aimShot(a) {
      const s = this.set; if (this.ph !== 'aim' || !s || s.shot) return false; s.shot = a; this.ph = 'runup'; this.pt = 0; const k = s.taker, hd = this.users.some(u => u.team !== s.team); k.sb = k.x; k.sc = k.z; this.setSt(k, ST.RUN);
      s.ring = !!a.human && !a.pass && !a.flick; if (s.type === 'pen' && s.bot && hd) s.look = (this.rnd() < [.78, .66, .56][this.o.level] ? 1 : -1) * (Math.abs(a.tz) < .6 ? 0 : Math.sign(a.tz)); if (a.flick) s.q = a.q; s.T = a.pass ? .5 : a.flick ? (hd ? .74 : .34) : s.ring ? 1.06 : hd ? (s.type === 'pen' ? 1.05 : .78) : s.type === 'pen' ? .52 : .46; s.Tp = s.ring ? .95 : 9; if (s.ring && k.user >= 0) s.T += this.users[k.user].lag || 0; /* a phone over the air answers a little later */ s.lean = s.ring && s.type === 'pen' && !hd && this.rnd() < [.42, .3, .2][this.o.level] ? (this.rnd() < .55 ? 1 : -1) * (Math.sign(a.tz) || 1) : 0; // some keepers cannot wait
      this.emit('runup', { ring: s.ring }); if (a.flick) this.emit('strike', { q: a.q, late: a.e > 0, p: k, fl: 1 }); return true;
    }
    // While the shot is pulled back the kicker takes a few steps back too. f: 0 to 1.
    stepBack(f) { const s = this.set; if (this.ph !== 'aim' || !s || !s.taker) return; const p = s.taker; if (s.wx == null) { s.wx = p.x; s.wz = p.z; s.wf = 0; } s.wf += (f - s.wf) * .16; p.x = s.wx - Math.cos(s.h) * s.wf * 1.5; p.z = s.wz - Math.sin(s.h) * s.wf * 1.5; }
    // The person taps when the ring meets the ball. 2 perfect, 1 good, -1 too early or too late. No tap at all is a normal kick.
    strike(ui) { const s = this.set; if (this.ph !== 'runup' || !s || !s.ring || s.q != null || s.taker.user !== ui) return null; const e = this.pt - s.Tp - (this.users[ui].lag || 0), a = Math.abs(e); if (e < -.6) return null; s.hit = e; s.q = s.type === 'pen' ? PEN.grade(e, s.taker.sho) : a <= .05 ? 2 : a <= .115 ? 1 : -1; this.emit('strike', { q: s.q, late: e > 0, p: s.taker }); return s.q; }
    // A swipe instead of a tap: he changes his mind and shoots to the other side. Never perfect.
    swap(ui) { const s = this.set; if (this.ph !== 'runup' || !s || !s.ring || s.swap || s.taker.user !== ui) return false; s.swap = true; s.q = s.hit != null && (s.type === 'pen' ? PEN.grade(s.hit, s.taker.sho) > 0 : Math.abs(s.hit) <= .115) ? 1 : 0; this.emit('swap', { p: s.taker }); return true; }
    // How the ball leaves the foot. Used for the kick and for the dotted line, so what a person sees is what he gets.
    setKick(s, a, tz, ty, boost = 1) {
      const pw = clamp(a.power, 0, 1), gx = this.T[s.team].dir * this.HL, v = (s.type === 'pen' ? lerp(17, 28, pw) : lerp(clamp(s.dg * .84, 12, 19), 27, pw)) * boost, d = hyp(gx - s.x, tz - s.z), sp = clamp(a.curve, -1.2, 1.2) * v / Math.max(d, 8) * .95;
      const dip = s.type === 'fk' ? clamp((pw - .3) / .5, 0, 1) * .95 : 0; if (!a.ground) return Object.assign(this.arc(s.x, R, s.z, gx, ty, tz, v, sp, dip), { sp, v, d, dip }); // struck hard, the ball dips behind the wall
      const vv = Math.min(this.roll(d, Math.max(8, v * .84)).v, v * 1.25); let an = Math.atan2(tz - s.z, gx - s.x); // along the turf: turn the start until the end fits
      for (let n = 0; n < 4; n++) { const c = { x: s.x, y: R, z: s.z, vx: Math.cos(an) * vv, vy: 0, vz: Math.sin(an) * vv, sp }; let i = 0; while (i++ < 200 && Math.abs(c.x) < this.HL && hyp(c.vx, c.vz) > .5) this.fly(c, DT, false); const e = c.z - tz; if (Math.abs(e) < .03) break; an -= e / d * Math.sign(gx - s.x); }
      return { vx: Math.cos(an) * vv, vz: Math.sin(an) * vv, vy: 0, t: d / vv, sp, v: vv, d, dip: 0 };
    }
    // The way a drawn shot will fly: p is x, y, z for every tick, hit is where it crosses the goal line.
    preview(a) {
      const s = this.set, k = this.setKick(s, a, a.tz, a.ty), pw = clamp(a.power, 0, 1), sk = (1.42 - s.taker.sho) * .61, c = { x: s.x, y: R, z: s.z, vx: k.vx, vy: k.vy, vz: k.vz, sp: k.sp, dip: k.dip }, p = [c.x, c.y, c.z]; let hit = null, block = -1;
      for (let i = 0; i < 170 && !hit; i++) { const x = c.x, y = c.y, z = c.z; this.fly(c, DT, false); if (Math.abs(c.x) >= this.HL) { const f = (this.HL - Math.abs(x)) / (Math.abs(c.x) - Math.abs(x) || 1); hit = { z: lerp(z, c.z, f), y: lerp(y, c.y, f), t: i * DT }; p.push(lerp(x, c.x, f), hit.y, hit.z); } else p.push(c.x, c.y, c.z); if (block < 0 && c.y < 3) { const e = (i + 1) * DT + .08, up = s.jump === true ? Math.max(0, 4.5 * e - 6.5 * e * e) : 0; if (c.y < up + 2.08 && c.y + R > up + .04) for (const w of s.wall) if (hyp(w.x - c.x, w.z - c.z) < .5) { block = p.length / 3 - 1; break; } } }
      const S = this.S; return { p, hit, v: k.v, block, in: !!hit && Math.abs(hit.z) < S.gw / 2 - .1 && hit.y < S.gh - .1, err: s.type === 'pen' ? PEN.spread(pw, s.taker.sho) : [(.3 + pw * .5) * sk, (.22 + pw * .4) * sk] };
    }
    // Tapped by the person who defends a free kick.
    wallJump(ui) { const u = this.users[ui], s = this.set || this.lastSet; if (!u || !s || s.type !== 'fk' || s.team === u.team || s.jump !== 'user' || s.jd || !(this.ph === 'runup' && this.pt > s.T - .5 || this.ph === 'play' && this.ball.kt < .3)) return false; this.hop(s); return true; }
    hop(s) { s.jd = 1; for (const w of s.wall) if (w.st === ST.WALL) { w.vy = 4.5; w.y = Math.max(w.y, .01); } this.emit('hop', {}); }
    botAim(s) {
      const S = this.S, lv = this.T[s.team].lv, hw = S.gw / 2, side = this.rnd() < .5 ? -1 : 1;
      if (s.type === 'pen') { const c = this.rnd() < .1, er = .34 * lv.shotErr * PEN.sk(s.taker.sho); const ax = c ? 0 : side * hw * lerp(.55, .86, this.rnd()), ex = this.gauss() * er, ay = c ? 1.4 : lerp(.35, 1.9, this.rnd()); return { ax, ay, tz: c ? 0 : ax + ex, ty: ay + this.gauss() * er, curve: 0, power: .4 + this.rnd() * .45 }; }
      const sd = Math.sign(s.z) || 1, near = this.rnd() < .55, tz = (near ? sd : -sd) * hw * .8, over = near ? 0 : (this.rnd() - .5) * .8;
      if (s.jump === true && this.rnd() < .45 * lv.wit || s.jump === 'user' && this.rnd() < .16) { const ax = (this.rnd() < .5 ? 1 : -1) * hw * lerp(.5, .9, this.rnd()); return { ax, ay: .3, tz: ax + this.gauss() * .3 * lv.shotErr, ty: .3, curve: 0, power: .5 + this.rnd() * .4, ground: true }; } // under the wall
      const q = (this.so ? .42 : .85) * clamp((1.42 - s.taker.sho) / .62, .72, 1.6); /* a good shooter is a good free-kick taker */ return { ax: tz, ay: 1.8, tz: tz + this.gauss() * q * lv.shotErr, ty: 1.8 + this.gauss() * q * .85 * lv.shotErr, curve: near ? sd * -this.T[s.team].dir * (.3 + this.rnd() * .5) : over, power: .12 + this.rnd() * .35 };
    }
    /* A person guards the goal: z is where to dive, y how high (both in metres). Before the run-up it only moves the keeper along his line,
       during the run-up he dives at once (the kicker may still change his mind), after the kick it is a normal dive. */
    keeperDive(ui, z, y) {
      const u = this.users[ui], s = this.set || this.lastSet; if (!u || !s || (s.type !== 'pen' && s.type !== 'fk') || s.team === u.team) return false; const g = this.gk(u.team), hw = this.S.gw / 2;
      if (this.ph === 'aim') { s.gz = clamp(z, -hw, hw) * (s.type === 'pen' ? .3 : .5); return true; }
      if (this.ph === 'runup') { if (this.pt < .1 || g.st === ST.DIVE) return false; const dz = z - g.z; s.early = Math.sign(dz) || 1; if (s.type === 'fk') { u.dive = { z, y, t: this.t }; s.step = s.early; return true; } this.dive(g, dz, y, .36, 9.4, true); g.pen = 'done'; return true; }
      if (this.ph !== 'play' || !this.ball.shot || !this.ball.shot.set || this.ball.kt > .6) return false; u.dive = { z, y, t: this.t }; return true;
    }
    // Between the whistle and the kick: a person's keeper shuffles along the line.
    aimTick(dt) { const s = this.set, g = this.gk(1 - s.team); if (s.type === 'pen' && !s.bot && !this.users.some(u => u.team === g.team) && this.pt > (s.gt || .6)) { s.gt = this.pt + .7 + this.rnd() * 1.1; s.gz = (this.rnd() - .5) * [.8, 1.1, 1.4][this.o.level]; } if (s.gz != null && g.st === ST.RUN) { const d = s.gz - g.z; g.wz = Math.abs(d) < .06 ? 0 : clamp(d * 5, -3.2, 3.2); g.wx = 0; g.fa = this.T[g.team].dir > 0 ? 0 : Math.PI; } }

    /* ---------- goals, half-time, shoot-out ---------- */
    scored(side) {
      const team = side > 0 ? 0 : 1, T = this.T[team], b = this.ball, s = b.shot && b.shot.p, p = s && s.team === team ? s : b.last && b.last.team === team ? b.last : null, og = !p; b.net = 1;
      if (this.so) return this.soEnd(true);
      T.score++; T.goals.push({ p: p || b.last, n: (p || b.last || {}).name, og, min: this.minute(), at: this.when() }); if (this.due()) this.sto.done = true; else this.lose(5.5, 'goal'); /* the same for everybody, skipped celebration or not */ if (p) p.goals++; if (b.shot && s && s.team === team && !b.shot.on) { T.st.on++; b.shot.on = true; }
      this.fill(this.T[1 - team], .13); this.ph = 'goal'; this.pt = 0; this.lastGoal = { team, p: p || b.last, og }; this.koTeam = 1 - team; this.set = null; this.slow = .4;
      for (const q of this.P) { q.act = null; if (q.off || this.busy(q)) continue; if (q.team === team && !q.gk) { this.setSt(q, ST.JOY, 9); q.sa = (this.rnd() * 4) | 0; q.sb = this.rnd() * 6; } else if (q.team !== team) { this.setSt(q, ST.SAD, 9); q.sb = this.rnd() * 6; } }
      for (const u of this.users) { u.page = (this.rnd() * 3) | 0; u.flk = 1; } const kg = this.T[team].pl[0]; if (!kg.off && !this.busy(kg)) { this.setSt(kg, ST.JOY, 9); kg.sa = 12; }
      this.emit('goal', { team, p: p || b.last, og, side });
    }
    /* A goal celebration picked with the buttons, in three sets of four. 1 plane, 4 knee slide, 5 backflip, 6 float | 7 dizzy spin, 8 tiny trophy, 9 team crash, 10 moon jump |
       11 the hat flies off, 13 robot, 14 rocket, 15 nap. (0, 2, 3 are simple cheers and 12 is the keeper's dance.) Trophy and rocket are for the scorer alone, the others watch. */
    party(G, w) { for (const q of this.T[G.team].pl) { if (q.off || q.gk || q.st !== ST.JOY) continue; if (q.sa === w && q.stt < 1) return; const solo = (w === 8 || w === 14) && q !== G.p; this.setSt(q, ST.JOY, 9); q.sa = solo ? 0 : w; q.sb = q === G.p ? 0 : this.rnd() * 6; if (w === 4) { q.vx = Math.cos(q.h) * 8.5; q.vz = Math.sin(q.h) * 8.5; } } G.w = w; G.wt = this.pt; this.emit('party', { w, p: G.p }); }
    // Practice: the ball comes back to the person, defenders wait ahead, nothing counts.
    trainSpot() {
      this.clearAll(); this.ph = 'play'; this.set = null; this.live = 0; this.lost = 0; this.koHold = 0; const A = this.outfield(0).sort((a, c) => a.fx - c.fx), D = this.outfield(1).sort((a, c) => a.fx - c.fx), H = this.HL; this.put(this.gk(0), -H + 2, 0, 0); this.put(this.gk(1), H - 1, 0, Math.PI);
      A.forEach((p, i) => this.put(p, i ? 1 : -8, i ? (i % 2 ? -8 : 8) : 0, 0)); D.forEach((p, i) => this.put(p, i === 2 ? 0 : i ? 8 : 12, i === 1 ? -4.5 : i ? 0 : 3.5, Math.PI)); this.give(A[0]); this.pickUsers(A[0]); this.emit('spot', {});
    }
    minute() { const m = this.o.half, q = clamp(this.clock / m, 0, 1.2) * 45; return Math.min(this.half === 1 ? 45 : 90, Math.floor(q + (this.half - 1) * 45) + 1); }
    // kind 'pens' or 'fks'. With free kicks both teams shoot from the same place in every round.
    startShootout(kind) { this.so = { k: [[], []], turn: this.o.gk ? 1 : this.rnd() < .5 ? 0 : 1, first: 0, done: false, fk: kind === 'fks' }; this.so.first = this.so.turn; for (const p of this.P) p.off = false; this.emit('shootout', {}); this.soKick(); }
    soKick() {
      const so = this.so, S = this.S, Q = this.o.queue; if (Q) { const q = Q.shift(); so.turn = q.t; so.first = q.n === 0 ? q.t : 9; if (q.n === 0) so.spot = null; this.force = this.T[q.t].pl[q.i]; } /* a trial: these people, in this order, all from the same place */ if (!so.fk) return this.penalty(so.turn); if (so.turn === so.first || !so.spot) { const d = S.fk * lerp(.55, .95, this.rnd()), a = (this.rnd() - .5) * 1.5; so.spot = { d: Math.max(S.bd + 1.5, d * Math.cos(a)), z: clamp(d * Math.sin(a), -this.HW + 2, this.HW - 2) }; }
      const dir = this.T[so.turn].dir; this.freeKick(so.turn, dir * (this.HL - so.spot.d), so.spot.z * dir);
    }
    soEnd(ok) {
      const so = this.so; if (!so || so.res) return; so.res = ok ? 'goal' : 'miss'; so.k[so.turn].push(ok ? 1 : 0); this.ph = 'sores'; this.pt = 0; const tk = this.lastSet.taker, g = this.gk(1 - so.turn);
      if (ok) { if (!this.busy(tk)) { this.setSt(tk, ST.JOY, 9); tk.sa = (this.rnd() * 4) | 0; } } else { this.setSt(tk, ST.SAD, 9); if (!this.busy(g) && g.st !== ST.HOLD) { this.setSt(g, ST.JOY, 9); g.sa = 12; } }
      this.emit('sokick', { ok, team: so.turn, p: tk });
      const a = so.k[0], c = so.k[1], n = 5, sa = a.reduce((x, y) => x + y, 0), sc = c.reduce((x, y) => x + y, 0); let w = -1;
      if (a.length <= n && c.length <= n) { if (sa > sc + (n - c.length)) w = 0; else if (sc > sa + (n - a.length)) w = 1; if (a.length === n && c.length === n && sa !== sc) w = sa > sc ? 0 : 1; } else if (a.length === c.length && sa !== sc) w = sa > sc ? 0 : 1;
      if (this.o.gk) { const n2 = c.length, sv = n2 - sc; w = sv >= 3 ? 0 : sc >= 3 || n2 >= 5 ? 1 : -1; } // keeper challenge: only the other team shoots
      if (this.o.queue) { so.done = !this.o.queue.length; so.win = 0; } else if (w >= 0) { so.done = true; so.win = w; }
    }

    /* ---------- one tick ---------- */
    step(inp) {
      const dt = DT, b = this.ball; this.inp = inp || []; this.t += dt; this.pt += dt; this.tick++;
      this.slow += (1 - this.slow) * .035;
      switch (this.ph) {
        case 'kickoff':
          if (this.pt > .9) { this.ph = 'play'; this.set = null; this.live = 0; this.give(this.taker); this.koHold = .75; this.emit('whistle', { k: 1 }); }
          break;
        case 'foul': { const s = this.set, w = 1.45 + (s.card ? .95 : 0); if (!this.wiped && this.pt > w - .3) { this.wiped = true; this.emit('wipe', {}); } if (this.pt > w) this.afterFoul(); break; }
        case 'out': { const s = this.next; if (s.cut && !this.wiped && this.pt > .55) { this.wiped = true; this.emit('wipe', {}); } if (this.pt > (s.cut ? .85 : .42)) this.dead(s.type, s.team, s.x, s.z, s.cut); break; }
        case 'dead': this.deadTick(dt); break;
        case 'aim': { const s = this.set; this.aimTick(dt); if (s.bot ? this.pt > s.wait : this.pt > s.limit) this.aimShot(this.botAim(s)); break; }
        case 'runup': this.runupTick(dt); break;
        case 'goal': { const G = this.lastGoal; if (!G.w && !G.og && this.pt > 1.05 && !this.o.train) this.party(G, [1, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15][(this.rnd() * 12) | 0]); } if (this.pt > Math.min(5.4, Math.max(3.1, (this.lastGoal.wt || 0) + 3))) { this.ph = 'regoal'; this.pt = 0; this.emit('replay', {}); } break;
        case 'regoal': break; // the UI shows the replay, then calls resume()
        case 'sores': if (this.pt > 1.9 && !this.wiped) { this.wiped = true; this.emit('wipe', {}); } if (this.pt > 2.2) { const so = this.so; so.res = null; this.wiped = false; if (so.done) { this.finish(); } else { if (!this.o.queue) so.turn = this.o.gk ? 1 : 1 - so.turn; this.soKick(); } } break;
        case 'half': break;
        case 'end': break;
      }
      const sv = this.saver; if (sv && (this.ph === 'out' || this.ph === 'dead') && this.t - sv.t < 4 && !sv.p.off && sv.p.st === ST.RUN && sv.p.user < 0 && !(this.set && this.set.taker === sv.p)) { this.setSt(sv.p, ST.JOY, 1.3); sv.p.sa = 12; this.saver = null; } // a good save is worth a little dance
      this.stoTick(dt); if (this.ph === 'play') { if (this.adv) this.advTick(dt); if (this.ph === 'play') this.playTick(dt); } else this.adv = null;
      if (this.lab) this.lab(this); else this.think(dt); /* lab: a test in a trial moves the players itself */ this.usersTick(dt);
      for (const p of this.P) if (!p.off) this.move(p, dt); else if (p.offT > 0 && this.ph === 'play' && (p.offT -= dt) <= 0) this.comeBack(p);
      this.collide(); this.ballTick(dt); if (this.o.subs && !this.so && !this.show) this.benchTick(dt); /* show: fans are on the pitch, nothing in the match may move on */ if (this.brawls) this.brawlTick(dt);
      for (const T of this.T) { T.pow = clamp(T.pow, 0, 1); T.fullT = T.pow >= 1 ? (T.fullT || 0) + (this.ph === 'play' ? dt : 0) : 0; }
      if (this.show) { const e = this.show.en || (this.show = { en: this.P.map(p => p.en) }).en; this.P.forEach((p, i) => { p.en = e[i]; }); }
    }
    /* ---------- admin joke: two players disappear in a cloud of dust ---------- */
    // Nobody gets hurt: both come out dizzy. With one name it picks who fights him.
    brawl(p, q) {
      const free = k => k && !k.off && !k.gk && k.st !== ST.TUMBLE && !(this.brawls || []).some(w => w.a === k || w.b === k); if (this.ph !== 'play' || this.so) return null;
      if (!free(p)) p = this.P.filter(free).sort((a, b) => hyp(a.x - this.ball.x, a.z - this.ball.z) - hyp(b.x - this.ball.x, b.z - this.ball.z))[0]; if (!p) return null;
      if (!free(q) || q === p) q = this.P.filter(k => free(k) && k !== p).sort((a, b) => hyp(a.x - p.x, a.z - p.z) + (a.team === p.team ? 30 : 0) + (a.user >= 0 ? 60 : 0) - hyp(b.x - p.x, b.z - p.z) - (b.team === p.team ? 30 : 0) - (b.user >= 0 ? 60 : 0))[0]; if (!q) return null;
      if (this.ball.owner === p || this.ball.owner === q) { const o = this.ball.owner; this.kick(o, { vx: Math.cos(o.h) * 5, vz: Math.sin(o.h) * 5, vy: 3 }, {}); }
      for (const k of [p, q]) { k.act = null; this.setSt(k, ST.STUN, 9); k.sa = 7; k.sb = this.rnd() * 6; k.y = 0; k.vx = k.vz = 0; } const w = { a: p, b: q, t: 0, n: 0, x: p.x, z: p.z, ax: p.x, az: p.z, bx: q.x, bz: q.z }; (this.brawls = this.brawls || []).push(w); this.emit('brawl0', { p, q }); return w;
    }
    brawlTick(dt) {
      this.brawls = this.brawls.filter(w => {
        const { a, b } = w; w.t += dt; const bad = k => k.off || k.st !== ST.STUN || k.sa !== 7; if (this.ph !== 'play' || bad(a) || bad(b)) { for (const k of [a, b]) if (!bad(k)) this.setSt(k, ST.RUN); return false; }
        const run = Math.min(.9, hyp(w.bx - w.ax, w.bz - w.az) / 16), e = clamp(w.t / (run || .01), 0, 1), th = w.t * 11, r = .42; for (const [k, s, x0, z0] of [[a, 1, w.ax, w.az], [b, -1, w.bx, w.bz]]) { const tx = w.x + Math.cos(th) * r * s, tz = w.z + Math.sin(th) * r * s; k.x = lerp(x0, tx, e); k.z = lerp(z0, tz, e); k.vx = k.vz = 0; k.h = e < 1 ? Math.atan2(w.z - k.z, w.x - k.x) : th + (s > 0 ? Math.PI : 0); }
        if (e >= 1 && w.t - run > w.n * .11) { w.n++; this.emit('brawl', { x: w.x, z: w.z, n: w.n }); }
        if (w.t > run + 3.4) { const g = this.rnd() * 6.28; for (const [k, s] of [[a, 1], [b, -1]]) { this.setSt(k, ST.TUMBLE, 1.3); k.vx = Math.cos(g) * 5.5 * s; k.vz = Math.sin(g) * 5.5 * s; k.vy = 5; k.sa = s; } this.emit('brawl1', { p: a, q: b, x: w.x, z: w.z }); return false; } return true;
      }); if (!this.brawls.length) this.brawls = null;
    }

    /* ---------- tired legs, injuries and substitutes ---------- */
    // fit goes from 1 to about .6 in a whole match. A tired player is a little slower and gets less of his sprint back.
    // How the team comes onto the pitch: w is one of LIFE.WARM. Warm legs (fresh) tire more slowly for a while. Cold legs are a little slower and have less sprint, for the first minutes only.
    warm(t, w) { const T = this.T[t]; for (const p of T.pl) p.fit = clamp(p.fit + (w.fit || 0), .3, 1); T.cap = w.cap || 1; T.cold = (w.cold || 0) * this.o.half; T.fresh = (w.fresh || 0) * this.o.half; }
    /* The manager's plan: the team has studied one man, g.n. His numbers stay what they are. What changes is what my team does about him (GP):
       somebody goes to him earlier, stays closer and stands in the way of the pass, nobody forgets him, his first touch does not surprise them, they see his next step instead of the last one, and the pass to him is read sooner. When he is taken off, it is over. */
    prep(t, g) { const q = g.k === 'mark' && this.T[1 - t].pl.find(p => p.name === g.n); this.T[t].gp = q ? { n: g.n, q } : null; }
    knows(t, q) { const g = this.T[t].gp; return !!g && g.q === q && q.name === g.n; }
    benchTick(dt) {
      const live = this.ph === 'play', o = this.o, whole = o.half * 2, stop = !live && this.ph !== 'aim' && this.ph !== 'runup' && this.ph !== 'end';
      if (live) for (const p of this.P) { if (p.off) continue; const v = hyp(p.vx, p.vz) / 7.5; p.fit = Math.max(.3, p.fit - dt / whole * (this.T[p.team].fresh > 0 ? .65 : 1) * (p.gk ? .08 : .16 + .42 * Math.min(1, v * v) * clamp(1 + (74 - p.phy) * .012, .7, 1.4))); p.spd = p.spd0 * (1 - .08 * (1 - p.fit)) * (this.T[p.team].cold > 0 ? .98 : 1) * (p.hurt ? .62 : 1); if (p.hurt) p.hurtT += dt; }
      if (live) for (const T of this.T) { if (T.cold > 0) T.cold -= dt; if (T.fresh > 0) T.fresh -= dt; }
      if (live && o.inj && this.tick % 60 === 0) for (const p of this.P) this.risk(p, (p.gk ? .2 : 1) * HURTS / this.S.n / whole * (p.en < .2 ? 3 : 1) * (p.fit < .55 ? 2 : 1));
      for (const T of this.T) {
        for (const p of T.pl) if (p.hurt && !p.off && (stop || p.hurtT > 9)) { const q = T.q.find(k => k.p === p); this.swapIn(p, q ? q.c : this.standIn(T, p), true); if (q) T.q = T.q.filter(k => k !== q); }
        if (!stop) continue; for (const k of T.q) if (!k.p.off && T.left > 0) { T.left--; this.swapIn(k.p, k.c); } T.q.length = 0;
        if (T.bot && T.left > 0 && this.half === 2 && this.clock > o.half * .15 && T.asked !== this.live) { T.asked = this.live; let w = null, c = null, best = 0; for (const p of T.pl) { if (p.off || p.gk || p.fit > .72) continue; for (const x of T.bench) { if (x.pos === 'GK') continue; const g = D.rate(p.slot, x.s) - D.rate(p.slot, p.card.s) + (.95 - p.fit) * 18; if (g > best) { best = g; w = p; c = x; } } } if (w && this.rnd() < .5) { T.left--; this.swapIn(w, c); } }
      }
    }
    risk(p, k) { if (!this.o.inj || !this.o.subs || p.hurt || p.off || this.so || this.rnd() > k * (this.o.inj > 1 ? 3 : 1) * clamp(1 + (74 - p.phy) * .02, .5, 1.6) * (p.card.sore ? 1.6 : 1)) return; let r = this.rnd() * 100, n = 0; while (n < 9 && (r -= D.HURT[n][1]) > 0) n++; p.hurt = { n, w: D.HURT[n][2] }; p.hurtT = 0; this.emit('injury', { p, k: D.HURT[n][0] }); this.addMin(.7, 'injury'); }
    // The best one on the bench for this place; without one, somebody from the stands.
    standIn(T, p) { const l = T.bench.filter(c => (c.pos === 'GK') === p.gk && !T.q.some(k => k.c === c)).sort((a, b) => D.rate(p.slot, b.s) - D.rate(p.slot, a.s)); return l[0] || { i: 99, id: 0, name: 'Reserve', pos: p.slot, num: 99, s: p.card.s.map(v => Math.max(30, v - 14)), ovr: 0 }; }
    swapIn(p, c, hurt) {
      const T = this.T[p.team], was = p.name; T.gone.push({ gone: true, card: p.card, name: p.name, num: p.num, pos: p.pos, team: p.team, gk: p.gk, role: p.role, mr: p.mr, goals: p.goals, goalN: p.goalN, assN: p.assN, saveN: p.saveN, winN: p.winN, fit: p.fit, hurt: p.hurt }); T.bench = T.bench.filter(x => x !== c);
      const n = this.newPlayer({ i: T.i, dir: T.dir, data: { squad: { [D.PICK[this.o.size][p.i]]: c } } }, p.i, this.S.form[p.i]); for (const k of ['card', 'name', 'pos', 'spd', 'sho', 'tec', 'def', 'perr', 'phy', 'reach', 'slow', 'fit']) p[k] = n[k]; p.num = c.num || NUMS[11][c.i] || 99; p.spd0 = p.spd; p.en = p.mr = 1; p.mr = 6; p.tired = false; p.hurt = null; p.hurtT = 0; p.yel = p.goals = p.goalN = p.assN = p.saveN = p.winN = 0; this.emit('sub', { p, out: was, in: p.name, hurt: !!hurt }); this.addMin(.2, 'sub');
    }
    resume() { if (this.o.train) return this.trainSpot(); if (this.sto.done && !this.flat()) { this.clearAll(); this.set = null; return this.halfEnd(); } this.kickoff(this.koTeam); }
    comeBack(p) { p.off = false; p.yel = 1; this.put(p, 0, this.HW - .6); this.setSt(p, ST.RUN); this.emit('back', { p }); }
    afterFoul() {
      const s = this.set, p = s.off; if (s.card === 'r') { p.off = true; p.offT = this.S.n === 4 ? 30 : 0; p.x = 0; p.z = this.HW + 30; const u = this.userOf(p); if (u) { p.user = -1; u.p = null; } }
      if (!this.mayTake(s.type)) { this.set = null; return this.halfEnd(); } this.again(); if (s.type === 'pen') this.penalty(s.team); else if (s.type === 'fk') this.freeKick(s.team, s.x, s.z); else this.dead('far', s.team, s.x, s.z, true);
    }
    playTick(dt) {
      this.clock += dt; this.live += dt; if (this.koHold > 0) this.koHold -= dt; const b = this.ball, T = this.T[this.poss]; T.st.poss += dt; this.fill(T, dt * .0016); this.fill(this.T[1 - this.poss], dt * .0012);
      if (this.so) { // shoot-out kick: over when the ball stops, goes out or is caught
        if (b.kt > .2 && (b.held || b.owner || b.kt > 2.4 || (b.kt > .6 && hyp(b.vx, b.vz) < 1.2) || (b.vx * this.T[this.so.turn].dir < -.5 && b.kt > .5))) this.soEnd(false); return;
      }
      if (this.o.train) { this.clock = 0; this.lost = b.owner && b.owner.team === 1 ? (this.lost || 0) + dt : 0; if (this.lost > 1.3) { this.lost = 0; this.trainSpot(); return; } }
      if (b.owner) b.idle = 0; else if ((b.idle += dt) > 8) { const n = this.nearest(this.P, b.x, b.z); if (n) this.give(n.p); }
      if (!this.flat()) { if (this.endNow) { this.endNow = false; return this.halfEnd(); } const s = this.sto; if (!s.n && this.clock >= this.o.half) { s.n = clamp(Math.round(s.m), 1, 9); this.emit('added', { n: s.n }); } if (this.due()) this.lastPlay(dt); return; }
      if (this.clock > this.o.half) { const own = b.owner, dg = this.HL - Math.abs(b.x), hot = dg < this.S.bd * 2.2 && (own ? this.u(own.team, b.x) > 0 : b.shot); if (!hot || this.clock > this.o.half + 7) this.halfEnd(); }
    }
    /* ---------- added time ----------
       Every stop is measured in real seconds and turned into minutes of this match (a half is always 45 of them), so it works the same for halves of 1 and of 5 minutes.
       Goals, fouls, free kicks, penalties and slow restarts count by the clock; a substitution and an injury have a fixed price; time-wasting is given back in full. */
    newSto() { return { m: 0, n: 0, why: {}, at: -1, team: -1, best: 1e9, stall: 0, hotT: -9, sets: 0, extra: 0, done: false, told: false, held: 0 }; }
    minSec() { return this.o.half / 45; }
    flat() { return !!(this.o.flat || this.o.train || this.so || this.o.only); }
    addMin(m, why) {
      const s = this.sto; if (this.flat() || s.done) return; s.m += m; s.why[why] = (s.why[why] || 0) + m; if (!s.n || this.due()) return;
      const n = clamp(Math.round(s.m), s.n, 9); if (n > s.n) { s.n = n; this.emit('added', { n, more: true }); } // something happened in the added time itself
    }
    lose(sec, why, full) { this.addMin(sec * (full ? 1 : { 4: .16, 7: .24, 11: .32 }[this.S.n]) / this.minSec(), why); }
    endAt() { return this.o.half + this.sto.n * this.minSec(); }
    due() { return !this.flat() && this.sto.n > 0 && this.clock >= this.endAt(); }
    // Slow restarts, and holding on to the ball without playing.
    stoTick(dt) {
      if (this.flat()) return; const s = this.sto, b = this.ball, o = b.owner, set = this.set;
      if (this.ph === 'foul') this.lose(dt, set && set.type === 'pen' ? 'penalty' : 'foul'); else if (this.ph === 'aim' || this.ph === 'runup') { if (this.pt < 6) this.lose(dt, set.type === 'pen' ? 'penalty' : 'foul'); } else if (this.ph === 'dead' && this.pt > 3) this.lose(dt, 'waste', true);
      if (this.ph !== 'play' || !o) { s.held = 0; return; } const lead = this.T[o.team].score > this.T[1 - o.team].score, idle = b.held ? 1.5 : lead && hyp(o.vx, o.vz) < 1.2 && this.oppDist(o.team, o.x, o.z) > 2.5 ? 2.5 : 0; if (!idle) { s.held = 0; return; } s.held += dt; if (s.held > idle) this.lose(dt, 'waste', true);
    }
    // Is somebody about to score? The same question for people and bots. '' means the referee may blow.
    danger() {
      const b = this.ball, o = b.owner, S = this.S, s = this.sto, R1 = Math.min(S.bd * 1.9, this.HL * .75), gd = (t, x, z) => hyp(this.goalX(t) - x, z * .8);
      if (o && o.act && o.act.k === 'shot') return { k: 'shot', team: o.team }; if (!o && b.shot) { const t = b.shot.p.team; if (b.kt < 3.5 && b.vx * this.T[t].dir > 2) return { k: 'shot', team: t }; }
      if (b.held) return null; const side = b.x > 0 === this.T[0].dir > 0 ? 0 : 1; // whose attack it would be on this half
      if (!o) { if (this.t - s.hotT < 1.5 && gd(side, b.x, b.z) < S.bd * 1.35) return { k: 'rebound', team: side }; const t = b.lt; if ((b.pass || b.lob) && b.tx != null && b.kt < 3 && gd(t, b.tx, b.tz) < R1 && this.T[t].pl.includes(b.kicker)) return { k: 'cross', team: t, d: gd(t, b.tx, b.tz) }; return null; }
      if (o.gk) return null; const t = o.team, u = this.u(t, b.x), d = gd(t, b.x, b.z); if (d < R1) return { k: 'attack', team: t, d }; if (u > 0 && this.outfield(1 - t).filter(q => this.u(t, q.x) > u - .5).length < 1) return { k: 'attack', team: t, d }; return null; // near the goal, or alone in front of the keeper
    }
    // The added time is over. A chance may be finished, but it has to go forward: no passing around in front of the box.
    lastPlay(dt) {
      const s = this.sto, b = this.ball, q = this.danger(); if (s.at < 0) { s.at = this.t; s.team = q ? q.team : -1; } if (!q) return this.halfEnd(); if (q.team !== s.team) { if (q.k !== 'shot') return this.halfEnd(); s.team = q.team; }
      if (!s.told) { s.told = true; this.emit('lastplay', { team: q.team }); } const late = this.t - s.at > 10; if (q.k === 'shot') { if (late && b.kid !== s.kid) s.extra++; s.kid = b.kid; s.hotT = this.t; s.stall = 0; return; } if (q.k === 'rebound') { if (late && s.extra > 2) this.halfEnd(); return; }
      if (q.d < s.best - .7) { s.best = q.d; s.stall = 0; } else s.stall += dt; s.hotT = Math.max(s.hotT, this.t - .5); const load = b.owner && this.userOf(b.owner) && this.userOf(b.owner).chgK === 'b' ? .9 : 0; if (late || s.stall > (q.d < this.S.bd ? 2.6 : 2) + load) this.halfEnd();
    }
    // May this free kick or corner still be taken after the end? A penalty always; the others twice at most.
    mayTake(type) { if (!this.due() || type === 'pen') return true; const s = this.sto; if (type !== 'fk' && type !== 'corner' || s.sets >= 2) return false; s.sets++; return true; }
    again() { const s = this.sto; if (!this.due()) return; s.at = -1; s.best = 1e9; s.stall = 0; } // a set piece starts a new last attack
    when() { const m = this.half === 1 ? 45 : 90; return this.sto.n && this.clock >= this.o.half ? `${m}+${Math.floor((this.clock - this.o.half) / this.minSec()) + 1}` : String(this.minute()); }
    halfEnd() {
      this.emit('whistle', { k: 3 });
      if (this.half === 1) { this.ph = 'half'; this.pt = 0; this.emit('half', {}); } else if (this.T[0].score === this.T[1].score && this.o.draw !== 'draw') { this.ph = 'half'; this.pt = 0; this.emit('draw', {}); } else this.finish();
    }
    nextHalf() { if (this.half === 1) { this.half = 2; this.clock = 0; this.sto = this.newSto(); this.kickoff(1 - this.koFirst); } else this.startShootout(); }
    finish() {
      this.ph = 'end'; this.pt = 0; this.over = true; const w = this.so ? this.so.win : this.T[0].score > this.T[1].score ? 0 : this.T[0].score < this.T[1].score ? 1 : -1; this.winner = w; this.ball.owner = null;
      for (const p of this.P) { if (p.off) continue; p.act = null; this.setSt(p, p.team === w ? ST.JOY : ST.SAD, 99); p.sa = [0, 1, 2, 3, 7, 11, 12, 13, 5][(this.rnd() * 9) | 0]; p.sb = this.rnd() * 6; } if (w >= 0 && this.o.trophy) { const h = this.T[w].pl.find(p => !p.off && !p.gk); if (h) h.sa = 8; } this.emit('end', { w });
    }
    give(p) {
      const b = this.ball, from = b.last; b.offT = -1; b.owner = p; b.held = false; b.shot = null; b.sup = null; b.sp = 0; b.tiny = 1; if (b.pass && from && from !== p) { if (from.team === p.team) { this.T[p.team].st.passOk++; this.fill(this.T[p.team], .0065); } } b.pass = false; b.target = null; b.last = p; b.lt = p.team; this.poss = p.team; p.own = 0; p.thk = .1 + this.rnd() * .12; p.runT = 0; if (this.T[p.team].data.style === 'counter' && from && from.team !== p.team && !p.gk && this.ph === 'play' && this.u(p.team, p.x) < 0) p.boost = Math.max(p.boost, 1);
      if (p.user < 0 && !p.gk) { const us = this.users.filter(u => u.team === p.team); if (us.length) { const u = us.length > 1 ? this.closest(us, p) : us[0]; this.setUser(u, p); u.man = false; u.lock = 0; u.blend = 0; } }
      for (const u of this.users) { u.wait = null; if (u.team !== p.team && (!from || from.team === u.team)) { u.lostT = this.t; u.need = 0; } }
    }

    /* ---------- dead ball: throw-in, corner, goal kick, far free kick ---------- */
    deadTick(dt) {
      const s = this.set, p = s.taker, b = this.ball; if (p.off) return this.dead(s.type, s.team, s.x, s.z, true); b.x = s.x; b.z = s.z; b.vx = b.vy = b.vz = 0; b.y = R;
      if (!s.ready) { p.tx = s.px; p.tz = s.pz; const d = hyp(p.x - s.px, p.z - s.pz); if (d < .35 || this.pt > 2.2) { this.put(p, s.px, s.pz, s.ang); s.ready = true; s.at = this.pt; } else { const v = Math.min(9.5, d * 7); p.wx = (s.px - p.x) / d * v; p.wz = (s.pz - p.z) / d * v; } return; }
      p.x = s.px; p.z = s.pz; p.vx = p.vz = p.wx = p.wz = 0; s.wait += dt; if (s.type === 'throwin') { if (p.st !== ST.THROWIN) this.setSt(p, ST.THROWIN); b.x = p.x + Math.cos(p.h) * .1; b.z = p.z + Math.sin(p.h) * .1; b.y = 2.35; }
      const u = this.userOf(p); p.h += clamp(wrap(s.ang - p.h), -8 * dt, 8 * dt);
      if (!u) { if (s.wait > (s.type === 'corner' ? 1.25 : .7)) this.botDead(s); } else if (s.wait > 8) this.botDead(s);
    }
    startPlay() { this.from = this.set ? this.set.type : ''; this.ph = 'play'; this.live = 0; this.set = null; }
    throwBall(p, x, z, to, long) { const b = this.ball, d = hyp(x - b.x, z - b.z), t = (.42 + d * .034) / Math.sqrt(this.g / 14), v = this.arc(b.x, b.y, b.z, x, .9, z, d / t, 0); this.startPlay(); this.setSt(p, ST.THROW, .4); this.kick(p, v, { to, tx: x, tz: z, lob: true, free: true }); this.emit('throw', {}); }
    takeDead(p, lob, ang, hold) { // a person takes it
      const s = this.set, b = this.ball;
      if (s.type === 'throwin') { const m = this.findMate(p, ang, hold * (lob ? 1 : .35), lob); const d = lerp(6, 17, hold), x = m && m.d < 20 ? m.x : clamp(p.x + Math.cos(ang) * d, -this.HL + 1, this.HL - 1), z = m && m.d < 20 ? m.z : clamp(p.z + Math.sin(ang) * d, -this.HW + 1, this.HW - 1); return this.throwBall(p, x, z, m && m.q, lob); }
      this.startPlay(); this.setSt(p, ST.KICK, .45); p.sa = lob ? 1 : .6;
      if (s.type === 'corner' && lob) { const S = this.S, dir = this.T[p.team].dir, sz = Math.sign(s.z); return this.cross_(p, dir * (this.HL - S.spot * .58), sz * lerp(S.gw * .5, -S.gw * 1, hold), .014, true); }
      this.humanPass(p, ang, hold, lob, true);
    }
    botDead(s) {
      const p = s.taker, S = this.S, dir = this.T[p.team].dir, lv = this.T[p.team].lv;
      if (s.type === 'corner') { if (this.rnd() < .82) { this.startPlay(); this.setSt(p, ST.KICK, .45); p.sa = 1; const sz = Math.sign(s.z); return this.cross_(p, dir * (this.HL - S.spot * lerp(.45, .85, this.rnd())), sz * lerp(S.gw * .6, -S.gw * .9, this.rnd()), .02 * lv.shotErr, true); } }
      const o = this.passOptions(p, s.type === 'throwin' ? 17 : 40, true).sort((a, b) => b.sc - a.sc)[0];
      if (s.type === 'throwin') { const q = o ? o.q : this.nearest(this.outfield(p.team), p.x, p.z, p).p; return this.throwBall(p, o ? o.x : q.x, o ? o.z : q.z, q); }
      this.startPlay(); this.setSt(p, ST.KICK, .45); p.sa = 1;
      if (o && o.ok > .5 && (s.type !== 'goalkick' || this.rnd() < .6)) return o.lob ? this.lobTo(p, o.x, o.z, o.q, lv.passErr * .5, { free: true, flat: o.hi, ld: o.hi }) : this.passTo(p, o.x, o.z, o.q, lv.passErr * .5, true);
      const f = this.outfield(p.team).filter(q => q !== p && !(s.type === 'far' && this.offs() && this.offAt(p.team, q.x, s.x))).sort((a, b) => this.u(p.team, b.x) - this.u(p.team, a.x)), q = f[(this.rnd() * Math.min(3, f.length)) | 0]; this.lobTo(p, q.x + dir * 2, q.z, q, lv.passErr * .6, { free: true });
    }
    runupTick(dt) {
      const s = this.set, p = s.taker, b = this.ball, a = s.shot, rt = a.flick && s.T < .5 ? s.T : .5, f = clamp((this.pt - (s.T - rt)) / rt, 0, 1), hx = Math.cos(s.h), hz = Math.sin(s.h), ex = b.x - hx * .55 - hz * .12, ez = b.z - hz * .55 + hx * .12, e = f * f * (3 - 2 * f), ox = p.x, oz = p.z;
      p.x = lerp(p.sb, ex, e); p.z = lerp(p.sc, ez, e); p.vx = (p.x - ox) / dt; p.vz = (p.z - oz) / dt; p.ph += (hyp(p.vx, p.vz) * 2 + (f <= 0 ? 5 : 0)) * dt; p.wx = p.wz = 0; p.h = Math.atan2(b.z - p.z, b.x - p.x); if (s.look && f > 0) p.h += s.look * Math.cos(s.h) * .62 * clamp(f * 1.6, 0, 1);
      if (s.jump === true && !s.jd && this.pt > s.T - .08) this.hop(s);
      if (s.step) { const g = this.gk(1 - s.team); if (g.st === ST.RUN) { g.vz = s.step * 1.3; g.wz = g.vz; } } /* a keeper who has made up his mind gives it away */
      if (s.lean && this.pt > s.Tp - .45) { const g = this.gk(1 - s.team); if (g.st === ST.RUN) { g.vz = s.lean * 1.9; g.wz = g.vz; } }
      if (this.pt < s.T) return; if (a.pass) return this.setPass(s, p, a);
      const hum = !!a.human, q = s.q ?? 0, K = !hum ? 0 : q === 2 ? .14 : q === 1 ? .7 : q === -1 ? (a.flick ? 1.8 : 2.1) : 1.25, pw = clamp(a.power, 0, 1), sk = 1.42 - p.sho, o = Object.assign({}, a); let { tz, ty } = a;
      if (s.swap) { tz = -tz; o.curve = -a.curve; } if (s.bot && s.early && this.rnd() < [.2, .5, .8][this.o.level]) { tz = -s.early * this.S.gw * (.24 + this.rnd() * .18); ty = .4 + this.rnd(); o.curve = 0; } // the keeper went too soon
      let boost = q === 2 ? 1.06 : 1; const own = hum && s.type === 'pen' && s.ring; if (own) { const w = PEN.miss({ tz, ty, power: pw }, s.hit ?? null, p.sho); tz += w.dz + this.gauss() * .05 * sk; ty += w.dy + this.gauss() * .04 * sk; boost = w.boost * (s.swap ? .94 : 1); if (o.ground && w.dy > .3) o.ground = false; } // a penalty: what you did, not luck
      else { tz += this.gauss() * (.3 + pw * .5) * sk * K; ty += this.gauss() * (.22 + pw * .4) * sk * K; } if (!own && q === -1) { if (a.flick) { if (a.e > 0) ty += .3; else boost = .93; } else if (s.hit > 0) ty += .75; else { boost = .8; ty -= .3; } } // too late: over the bar, too early: weak
      this.lastSet = s; this.startPlay(); this.setSt(p, ST.KICK, .5); p.sa = 1; b.x = s.x; b.z = s.z; b.y = R; const v = this.setKick(s, o, tz, Math.max(R, ty), boost), kn = s.type === 'fk' && !a.ground && pw > .7 && Math.abs(o.curve) < .14 && q >= 0; // hard and straight: the ball wobbles
      this.kick(p, v, { sp: v.sp, dip: v.dip, wob: kn ? (this.rnd() < .5 ? -1 : 1) * .95 : 0, shot: { p, d: v.d, tz, ty, u: -1, x: s.x, z: s.z, set: s.type, pen: s.type === 'pen', q, fine: hum ? [.3, .6, 1][Math.max(0, q)] : .3 }, late: s.type === 'fk' ? .05 + clamp(s.dg * .42, 3.2, 6.6) / v.v * .5 + (this.rnd() < .3 ? .15 : 0) + (kn ? .05 : 0) + (a.ground ? .1 : 0) : 0 }); p.h = Math.atan2(v.vz, v.vx); this.T[p.team].st.shots++;
      const g = this.gk(1 - p.team), du = this.users.find(u => u.team === g.team), lv = this.T[g.team].lv, was = g.pen; g.pen = null; g.byUser = !!du;
      if (s.type === 'pen') { g.re = .05 + this.rnd() * .1; const r = Math.sign(tz) === s.lean, mid = Math.abs(tz) < this.S.gw * .16, L = this.o.level, side = mid ? 0 : Math.sign(tz), H = (this.penS = this.penS || [[], []])[s.team], same = H.length && H[H.length - 1] === side ? H.length > 1 && H[H.length - 2] === side ? 2 : 1 : 0; if (hum) H.push(side);
        if (du) g.pen = was === 'done' && s.early ? 'done' : 'user'; else if (s.lean) { g.pen = r ? 'right' : 'wrong'; s.why = 'lean'; } else if (this.rnd() < PEN.soft(pw, L)) { g.pen = 'right'; g.re += .1; s.why = 'soft'; } else { const c = { lv: L, mid, same, tell: hum ? a.tell ?? .3 : .3, q: hum ? q : 1 }; g.pen = this.rnd() < PEN.read(c) ? 'right' : !mid && this.rnd() < .14 ? 'stay' : 'wrong'; s.why = (a.tell || 0) > .55 ? 'tell' : same > 1 ? 'same' : ''; } } else if (du) g.re += .26; // without a swipe he reacts late
      if (q === 2) this.slow = .3; this.emit('setshot', { type: s.type, p, q, kn, pw, curl: o.curve, low: !!a.ground, fl: !!a.flick });
    }
    setPass(s, p, a) { // a free kick played to a team-mate instead
      const b = this.ball, q = a.pass, HL = this.HL - 1, HW = this.HW - 1; this.lastSet = s; this.startPlay(); this.setSt(p, ST.KICK, .45); p.sa = a.lob ? 1 : .6; b.x = s.x; b.z = s.z; b.y = R; const x = clamp(q.x + q.vx * .4, -HL, HL), z = clamp(q.z + q.vz * .4, -HW, HW);
      if (a.lob) this.lobTo(p, x, z, q, .01, { ty: hyp(this.goalX(p.team) - x, z) < this.S.bd * 1.25 ? 1.7 : R, free: true }); else this.passTo(p, x, z, q, .01, true); this.emit('setpass', { p });
    }

    /* ---------- people ---------- */
    usersTick(dt) { for (const u of this.users) { const I = this.inp[u.i] || NOIN; if (!u.p || u.p.off) { const l = this.rank(u, null); if (l.length) this.setUser(u, l[0].q); else continue; } this.userTick(u, I, dt); } }
    // 'att' while my team has the ball (or last touched it), 'def' otherwise: decides what the buttons do.
    mode(u) { const b = this.ball; if (this.ph === 'dead') return this.set.taker === u.p ? 'set' : this.set.team === u.team ? 'att' : 'def'; if (this.ph === 'aim' || this.ph === 'runup') return this.set.team === u.team ? (this.set.taker === u.p ? 'kick' : 'att') : 'keep'; if (b.owner) return b.owner.team === u.team ? 'att' : 'def'; if (b.target && b.target.team === u.team) return 'att'; return b.lt === u.team ? 'att' : 'def'; }
    // The super shot is armed with its own button. The next shot is the special one; the button again puts it away, and the full bar stays.
    arm(u) { const T = this.T[u.team]; if (u.arm) { u.arm = false; this.emit('arm', { u: u.i, p: u.p, on: 0 }); } else if (T.pow >= 1 && !this.so) { u.arm = true; this.emit('arm', { u: u.i, p: u.p, on: 1, sup: T.data.power }); } else this.emit('armno', { u: u.i, p: u.p, v: T.pow }); }
    userTick(u, I, dt) {
      if (I.sup && this.ph !== 'goal' && this.ph !== 'regoal' && this.ph !== 'end') this.arm(u); if (u.arm && this.T[u.team].pow < 1) u.arm = false;
      const p = u.p, b = this.ball, m = this.mode(u), on = I.m > .18, ang = on ? Math.atan2(I.z, I.x) : null, drag = q => (q.m > .55 ? Math.atan2(q.z, q.x) : null); // a swipe on a button aims it
      u.sw += dt; u.mode = m; if (on) u.idle = 0; else u.idle += dt; if (u.buf && (u.buf.t -= dt) <= 0) u.buf = null; u.fresh = (u.fresh || 0) + dt; if (u.blend > 0) u.blend -= dt; if (u.lock > 0) u.lock -= dt;
      if (this.ph === 'dead' && this.set.taker === p && this.set.ready) {
        const s = this.set, dr = u.chgK ? drag(I[u.chgK]) : null; if (dr != null) s.ang = dr; else if (on) s.ang = ang; const a = s.type === 'corner' && !on && dr == null ? Math.atan2(-s.z, -s.x * .02) : s.ang;
        const go = this.charge(u, I, dt, { a: .5, c: .62, b: .62 }); if (go) this.takeDead(p, go.k !== 'a', a, go.h); return;
      }
      if (this.ph === 'goal') { const G = this.lastGoal; u.chg = 0; u.chgK = ''; if (G && G.team === u.team && this.pt > .3) { const f = Math.abs(I.x) > .55 ? Math.sign(I.x) : 0; if (f && !u.flk) u.page = ((u.page || 0) + f + 3) % 3; u.flk = f; ['a', 'b', 'c', 'y'].forEach((k, i) => { if (I[k].p) this.party(G, [[1, 4, 5, 6], [7, 8, 9, 10], [11, 13, 14, 15]][u.page || 0][i]); }); } return; }
      if (this.ph !== 'play') { u.chg = 0; u.chgK = ''; p.shield = false; return; }
      if (this.so) return;
      const mine = b.owner === p; if (p.gk && !mine) { const l = this.rank(u, null); if (l.length) this.setUser(u, l[0].q); return; }
      if (mine && b.held) { // my keeper has it in his hands
        const go = this.charge(u, I, dt, { a: .5, c: .62, b: .62 }), dr = go ? drag(I[go.k]) : null; if (on) p.fa = ang; if (go) { const A = dr ?? ang ?? (this.T[u.team].dir > 0 ? 0 : Math.PI); this.keeperOut(p, go.k !== 'a', A, go.h); } return;
      }
      const aim = ang ?? p.h, sk = this.moving(p); if (I.b.d || I.c.d || I.y.d) u.act = this.t; u.stick = ang; if (!((I.a.p || I.sw) && u.sug && u.sug.user < 0 && !u.sug.off && u.sug !== p)) this.suggest(u, ang); // the press takes exactly the one who is marked
      // bend a shot that has just left the foot
      if (on && b.shot && b.shot.u === u.i && !b.sup && b.kt > .03 && b.kt < .5) { const k = Math.sin(ang - Math.atan2(b.vz, b.vx)) * .34 * dt, c = Math.cos(k), s = Math.sin(k), vx = b.vx; b.vx = vx * c - b.vz * s; b.vz = vx * s + b.vz * c; }
      // moving
      let top = 0; const sprint = I.run && !p.tired, sh = mine && !!I.y.hold && !p.act && !sk && !this.busy(p) && u.chgK !== 'b'; p.shield = sh;
      if (on && !this.busy(p) && !sk) { top = sprint ? 8.35 : lerp(2.2, 6.3, clamp((I.m - .18) / .5, 0, 1)); if (mine) top *= .955; if (p.boost > 0) top *= 1.14; if (u.chgK === 'b' && mine) top *= .82; if (sh) top = Math.min(top, 3.4); if (p.fool > 0) top *= .4; p.wx = Math.cos(ang) * top * p.spd; p.wz = Math.sin(ang) * top * p.spd; p.auto = false; if (u.blend > 0 && !mine) { const k = 1 - u.blend / .2; p.wx = lerp(p.vx, p.wx, k); p.wz = lerp(p.vz, p.wz, k); } } else if (!this.busy(p) && !sk) { p.wx = p.wz = 0; p.auto = !mine && u.idle > .2; }
      p.fa = null; if (sprint && on) p.en -= dt * .085 * (this.T[p.team].fresh > 0 ? .85 : 1) * (this.T[p.team].data.style === 'erupt' ? 1.2 : 1) * clamp(1 + (74 - p.phy) * .014, .65, 1.5); else p.en += dt * .075;
      if (sh) { const n = this.nearest(this.T[1 - u.team].pl, p.x, p.z); if (p.st !== ST.SHIELD) { this.setSt(p, ST.SHIELD); this.emit('shield', { p }); } p.fa = n && n.d < 5 ? Math.atan2(p.z - n.p.z, p.x - n.p.x) : ang; p.en += dt * .04; } else if (p.st === ST.SHIELD) this.setSt(p, ST.RUN); // body between the ball and the nearest opponent
      // the ball is on its way to me: help me meet it
      if (!mine && !b.owner && !this.busy(p) && (b.target === p || (b.lt === u.team && this.T[u.team].chaser === p))) {
        if (u.buf && u.buf.k === 'b' && this.tryBike(p)) return;
        const e = b.hd && b.target === p && b.kt < b.hd.t - .02 && (u.chgK === 'b' || u.buf && u.buf.k === 'b') ? { x: b.hd.x, z: b.hd.z, t: b.hd.t - b.kt } : this.meet(p, this.eta(p, b.lob ? 1.5 : 1.3)), dx = e.x - p.x, dz = e.z - p.z, d = hyp(dx, dz), need = d / Math.max(.12, e.t - .05), v = clamp(need, 0, 8.6) * p.spd, w = on && b.ld && b.target === p ? (Math.cos(ang - Math.atan2(dz, dx)) < -.8 && u.fresh > .9 && d > 1.5 ? 0 : .93) : on ? (Math.cos(ang - Math.atan2(dz, dx)) < -.4 && u.fresh > .45 && b.kicker !== p ? 0 : .72) : 1;
        if (d > .25) { p.wx = lerp(p.wx, dx / d * v, w); p.wz = lerp(p.wz, dz / d * v, w); } else if (w) { p.wx *= 1 - w; p.wz *= 1 - w; p.fa = Math.atan2(b.z - p.z, b.x - p.x); } p.auto = false;
      }
      // buttons
      if (m === 'att') {
        if (mine) {
          if (I.y.p && u.chgK === 'b') { u.chg = 0; u.chgK = ''; this.skill(p, 'fake', ang); } // Trick while loading a shot: a dummy
          else if (I.y.f) this.skill(p, 'flick', Math.atan2(I.y.z, I.y.x));
          else if (I.y.p && I.y.key && on && (I.run || Math.abs(wrap(ang - p.h)) > .95)) this.skill(p, Math.abs(wrap(ang - p.h)) > .95 ? 'tap' : 'flick', ang); // laptop: a direction or sprint together with the key
          else if (I.y.t) this.skill(p, 'tap', ang);
          const T = I.thr && u.chgK !== 'b'; if (T) { u.chg = 0; u.chgK = ''; } let go = T ? this.thrGo() : this.charge(u, I, dt, { a: .5, b: .85, c: .62 }); if (!go && this.S.n === 11 && u.chgK === 'a' && u.chg >= .6 && !p.act && !this.busy(p)) { const m = this.passPlan(p, this.aimOf(u, p, I.a, p.h).ang, u.chg, false, Object.assign(this.aimOf(u, p, I.a, p.h), { prev: u.pq })); if (m && m.thr) { go = { k: 'a', h: u.chg, kind: '' }; u.chgK = ''; u.chg = 0; } } /* a through ball does not wait for the finger */ if (go) go = this.order(u, p, I, go, on ? ang : null); else if (u.next && (u.next.t -= dt) > 0) go = u.next; else u.next = null;
          if (go) { if (p.act || this.moving(p) || this.busy(p)) { if (go !== u.next) { u.next = go; go.t = .45; } } else { u.next = null; if (go.k === 'a') this.windup(p, 'pass', Math.max(0, .05 - go.h * .5), { ang: go.ang ?? p.h, hold: go.h, A: go.A }); /* the foot already swings while the button is down */ else if (go.k === 'c') this.windup(p, 'lob', Math.max(.02, .08 - go.h * .62), { ang: go.ang ?? p.h, hold: go.h, A: go.A }); else this.windup(p, 'shot', .09, { ang: go.ang, pow: go.h, sup: go.sup, kind: go.kind, side: go.side, zone: go.zone, pt: go.pt, run: go.run, h0: p.h }); } }
        } else {
          u.next = null; const go = I.thr ? this.thrGo() : this.charge(u, I, dt, { a: .5, b: .85, c: .62 }); if (go) { u.buf = this.order(u, p, I, go, ang); u.buf.t = b.lob ? 1.7 : .8; } // pressed early: done on the first touch
          if (I.y.f) u.buf = { k: 'y', ang: Math.atan2(I.y.z, I.y.x), t: .8 };
          if (I.a.p && b.owner && b.owner !== p && b.owner.user < 0) this.setUser(u, b.owner); else if (I.sw) this.nextPlayer(u);
        }
        this.T[u.team].press = 0;
      } else {
        u.chg = 0; u.chgK = ''; u.next = null; const o = b.owner, tx = o ? b.x : b.x + b.vx * .12, tz = o ? b.z : b.z + b.vz * .12, da = Math.atan2(tz - p.z, tx - p.x), dd = hyp(tx - p.x, tz - p.z);
        if (I.a.p) this.nextPlayer(u); else if (I.a.f) this.nextPlayer(u, Math.atan2(I.a.z, I.a.x));
        else if (p.fool > .1) { /* sent the wrong way */ }
        else if (I.b.p) this.poke(p, dd < 3.4 && (!on || Math.abs(wrap(da - ang)) < 1.25) ? da : aim);
        else if (I.c.p) this.slide(p, dd < 5 && (!on || Math.abs(wrap(da - ang)) < 1) ? da : aim);
        this.T[u.team].press = I.y.d ? 1 : 0;
        if (I.y.d && !this.busy(p) && o && p.fool <= 0) { const lead = .28, gx = -this.T[u.team].dir * this.HL, ex = o.x + o.vx * lead, ez = o.z + o.vz * lead, ga = Math.atan2(-ez, gx - ex), px = ex + Math.cos(ga) * 1, pz = ez + Math.sin(ga) * 1, d = hyp(px - p.x, pz - p.z); if (d > .3) { const v = Math.min(8.3, d * 5) * p.spd; p.wx = lerp(p.wx, (px - p.x) / d * v, on ? .7 : 1); p.wz = lerp(p.wz, (pz - p.z) / d * v, on ? .7 : 1); } p.fa = da; p.auto = false; p.en -= dt * .03; }
      }
      if (!mine) this.autoSwitch(u, dt);
    }
    // The through button: no holding, the game chooses the distance. In the small games the old rule wants a longer hold.
    thrGo() { return { k: 'a', h: this.S.n === 11 ? .3 : .55, kind: '', thr: true }; }
    // Turns a released button into an order: { k, h, ang } plus, for shots, kind and side. A swipe on Shoot picks the kind:
    // sideways curls to that corner, towards the goal chips the keeper, backwards is low and hard.
    order(u, p, I, go, ang) {
      const B = I[go.k], a = B.m > .55 ? Math.atan2(B.z, B.x) : null; if (go.k !== 'b') { const A = this.aimOf(u, p, B, null); A.go = true; if (go.thr) { A.thr = true; A.feet = false; } const m = this.ball.owner === p ? this.passPlan(p, A.ang, go.h, go.k === 'c', A) : null; A.only = m && m.q; A.prev = null; return { k: go.k, h: go.h, ang: A.ang, A }; } /* the one who is marked gets it */
      const w = this.kindOf(u.team, B); let kind = w.kind || go.kind || ''; if (!kind && go.h < .15) kind = 'low'; /* a quick tap: low and hard */ let h = go.h; const q = u.zone || this.sweet(p); if (kind) h = Math.max(h, q.c - q.w - .01); return { k: 'b', h, ang, kind, side: w.side, sup: !!u.arm, zone: this.ball.owner === p ? q : null, pt: !w.kind && I.ps || null, run: !!I.run, at: this.t };
    }
    kindOf(team, B) { if (!(B.m > .55)) return { kind: '', side: 0 }; const f = B.x * this.T[team].dir, s = B.z; return Math.abs(s) > Math.abs(f) ? { kind: 'curl', side: Math.sign(s) } : { kind: f > 0 ? 'chip' : 'low', side: 0 }; }
    // Buttons that charge while held. Returns { k, h } once, when let go or full.
    charge(u, I, dt, len) {
      for (const k of ['a', 'b', 'c']) if (I[k].p && len[k]) { if (u.chgK === 'b' && k !== 'b' && u.chg > 0 && I.b.d) { u.kind = k === 'c' ? 'chip' : 'curl'; continue; } u.chgK = k; u.chg = 0; u.kind = ''; if (k === 'b') u.zone = this.sweet(u.p); } // Lob or Pass while Shoot is held: a chip or a curler
      const k = u.chgK; if (!k) return null; if (k === 'b' && I.b.kd) u.kind = I.b.kd; if (I[k].d || I[k].p) { u.chg += dt / len[k]; if (u.chg < 1.12) return null; } const h = clamp(u.chg < 1.12 ? u.chg - (u.lag || 0) / len[k] : u.chg, 0, 1); u.chgK = ''; u.chg = 0; return { k, h, kind: k === 'b' ? u.kind : '' };
    }
    // Who would get the pass right now, and where (the view draws it). The kick uses the same plan.
    hint(u) {
      const p = u.p, b = this.ball, set = this.ph === 'dead' && this.set.taker === p && this.set.ready, early = this.ph === 'play' && b.target === p && !b.owner && (u.chgK === 'a' || u.chgK === 'c' || u.buf && u.buf.k !== 'b' && u.buf.k !== 'y'); if (!p || u.chgK === 'b' || p.act || !(this.ph === 'play' && b.owner === p || set || early)) { if (p && !p.act) u.pq = null; return null; }
      const I = this.inp && this.inp[u.i], lob = u.chgK === 'c' || early && !u.chgK && u.buf.k === 'c', B = I && u.chgK && I[u.chgK], A = early && !u.chgK ? Object.assign({}, u.buf.A, { prev: u.pq }) : this.aimOf(u, p, B, set ? this.set.ang : p.h), calm = A.calm = u.pq && this.t - (u.pqT || 0) < .5 && Math.abs(wrap(A.ang - (u.pqA || 0))) < .5, m = this.passPlan(p, A.ang, early && !u.chgK ? u.buf.h : clamp(u.chg, 0, 1), lob, A), nq = m && m.q; if (nq !== u.pq || !calm && Math.abs(wrap(A.ang - (u.pqA || 0))) >= .5) { u.pqT = this.t; u.pqA = A.ang; } u.pq = nq; /* same aim, same man: no jumping about */ return m && (m.q || A.lv === 'manual') ? { q: m.q, id: m.q ? m.q.id : -1, x: m.x, z: m.z, thr: !!m.thr, lob, hot: !!u.chgK || early, ang: A.ang, src: A.src } : null;
    }
    /* ---------- choosing players ----------
       One list decides everything: the preview above a head, the Switch button and the automatic switching. Lower is better, roughly in metres of running. */
    // A pass on its way to an opponent is not a loose ball: act as if he had it already, unless somebody can cut it out.
    theirPass(u) { const b = this.ball, t = b.target; if (b.owner || !t || t.team === u.team || t.off || b.shot) return null; if (this._tpK !== b.kid || this.t - this._tpT > .12) { this._tpK = b.kid; this._tpT = this.t; const e = this.eta(t, b.lob ? 1.5 : 1.3); this._tp = { x: e.x, z: e.z, vx: 0, vz: 0, t: e.t, q: t }; } return this._tp; }
    worth(u, q, ang) {
      const b = this.ball, tp = this.theirPass(u); let o = b.owner || tp; if (tp) { const e = this.eta(q, b.lob ? 1.5 : 1.3); if (e.t < tp.t - .08) return e.t * 7.5 - 9 + (this.busy(q) ? 4 : 0) + (ang != null && u.p && q !== u.p && Math.abs(wrap(Math.atan2(q.z - u.p.z, q.x - u.p.x) - ang)) < .8 ? -2 : 0); }
      const k = .5 + .5 * this.k, T = this.T[u.team], up = x => x * T.dir; let c = (q.st === ST.TUMBLE || q.st === ST.STUN ? 9 : this.busy(q) ? 4 : 0) + (q.hurt ? 4 : 0);
      if (o && o.team === u.team) { // we have it, but I do not: who could really get a pass
        const d = hyp(q.x - o.x, q.z - o.z), open = this.oppDist(u.team, q.x, q.z), L = d || 1, cut = this.outfield(1 - u.team).some(e => { const t = ((e.x - o.x) * (q.x - o.x) + (e.z - o.z) * (q.z - o.z)) / L; return t > .5 && t < d - .8 && Math.abs((e.x - o.x) * (q.z - o.z) - (e.z - o.z) * (q.x - o.x)) / L < 1; });
        c += Math.abs(d - 11 * k) * .6 - Math.min(open, 7) * 1.1 - clamp(up(q.x - o.x), -8, 12) * .3 + (cut ? 4 : 0) + (q === o ? -20 : 0);
      } else if (!o) { // loose or in the air: who gets there first, on the path it will take
        const e = this.eta(q, b.lob ? 1.5 : 1.3); c += e.t * 7.5 + hyp(e.x - q.x, e.z - q.z) * .12 + (b.target === q ? -2.5 : 0) + (q === b.kicker && b.kt < .5 ? 8 : 0);
      } else { // they have it: step into the way, on the goal side, or cut the most dangerous pass
        const gx = -T.dir * this.HL, ax = o.x + o.vx * .45, az = o.z + o.vz * .45, gl = hyp(gx - ax, az) || 1, bx = ax + (gx - ax) / gl * 1.6, bz = az - az / gl * 1.6, d = hyp(q.x - bx, q.z - bz), late = up(q.x) > up(ax) + .8; c += d + (late ? 3 + Math.min(6, (up(q.x) - up(ax)) * .5) : 0);
        let cov = 0; for (const e of this.outfield(1 - u.team)) { if (e === o || e === o.q) continue; const g = hyp(gx - e.x, e.z), n = hyp(q.x - e.x, q.z - e.z); if (g < 24 * k && g < gl + 3) { const L = hyp(e.x - o.x, e.z - o.z) || 1, t = ((q.x - o.x) * (e.x - o.x) + (q.z - o.z) * (e.z - o.z)) / L, w = Math.abs((q.x - o.x) * (e.z - o.z) - (q.z - o.z) * (e.x - o.x)) / L; if (n < 3.5 || (t > 1 && t < L && w < 1.6)) cov = Math.max(cov, 3 * (1 - g / (24 * k)) + 1); } } c -= Math.min(cov, 3.5);
      }
      if (ang != null && u.p && q !== u.p) { const w = Math.abs(wrap(Math.atan2(q.z - u.p.z, q.x - u.p.x) - ang)); c += w < .6 ? -3.5 * k : w < 1.2 ? -1 : w > 2.2 ? 4 * k : 1.5; } // the way I push the stick counts, but a useless player stays useless
      return c;
    }
    // Everybody I could have now, best first. Never the keeper, never somebody else's player.
    rank(u, ang, all) {
      const b = this.ball, far = 27 * (.45 + .55 * this.k), l = this.outfield(u.team).filter(q => q !== u.p && q.user < 0 && q.st !== ST.TUMBLE && q.st !== ST.STUN).map(q => ({ q, c: this.worth(u, q, ang), d: hyp(q.x - b.x, q.z - b.z) })).sort((x, y) => x.c - y.c); if (all || l.length < 3) return l;
      const n = l.filter((x, i) => i < 2 || (x.d < far && x.c < l[0].c + 16)); return n.slice(0, 4);
    }
    // Who Switch would give me. Repeated presses walk down the list; the choice only changes for a clearly better one, so the marker stays calm.
    suggest(u, ang) {
      const b = this.ball; if (this.ph !== 'play' || b.owner === u.p) { u.sug = null; return; } if (this.t - u.seenT > 1.5) u.seen.length = 0;
      let l = this.rank(u, ang).filter(x => !u.seen.includes(x.q)); if (!l.length || u.seen.length > 4) { u.seen = [u.p]; l = this.rank(u, ang); } for (const v of this.users) if (v !== u && v.team === u.team && v.sug && v.sug !== u.sug && l.length > 1) l = l.filter(x => x.q !== v.sug); const w = l[0]; if (!w) { u.sug = null; return; }
      const turn = (ang == null) !== (u.sugA == null) || (ang != null && Math.abs(wrap(ang - u.sugA)) > .8), old = u.sug && !u.seen.includes(u.sug) && this.rank(u, ang, true).find(x => x.q === u.sug); if (old && old.q === w.q) { if (turn) u.sugA = ang; return; } if (old) { const g = old.c - w.c, age = this.t - u.sugC; if (g < (turn ? 1.5 : w.q === u.sugP && this.t - u.sugPT < 1.2 ? 9 : 4) || age < (turn ? .25 : g > 9 ? .3 : .8)) return; } u.sugP = u.sug; u.sugPT = this.t; u.sug = w.q; u.sugA = ang; u.sugC = this.t;
    }
    // The Switch button, always obeyed at once. With an angle (a flick, the right stick): the one in that direction, seen from where I was.
    nextPlayer(u, ang) {
      const from = ang != null && u.sw < .5 && u.prev ? u.prev : u.p; let best = null;
      if (ang != null) for (const wide of [1.1, 1.75]) { if (best) break; let bc = 1e9; for (const q of this.outfield(u.team)) { if (q === from || (q.user >= 0 && q !== u.p) || q.st === ST.TUMBLE) continue; const dx = q.x - from.x, dz = q.z - from.z, d = hyp(dx, dz), w = Math.abs(wrap(Math.atan2(dz, dx) - ang)); if (w > wide) continue; const c = d * (1 + w * 1.6) + clamp(this.worth(u, q, null), 0, 30) * .25; if (c < bc) { bc = c; best = q; } } }
      else { if (this.t - u.seenT > 1.5) u.seen.length = 0; if (!u.sug || u.sug.user >= 0 || u.sug.off || u.sug === u.p) { u.sug = null; this.suggest(u, u.stick ?? null); } best = u.sug; if (!best) { const l = this.rank(u, null, true); best = l[0] && l[0].q; } if (!best) { const l = this.nearest(this.outfield(u.team).filter(q => q !== u.p && q.user < 0), this.ball.x, this.ball.z); best = l && l.p; } /* even one who is on the ground: a press always does something */ }
      if (!best || best === u.p) return; u.prev = from; if (!u.seen.includes(from)) u.seen.push(from); u.seenT = this.t; this.setUser(u, best); u.seen.push(best); u.blend = 0; u.man = true; u.wait = null; u.lock = { smart: 2.5, assist: 1.2 }[this.o.sw] || 1e9; this.emit('switch', { u: u.i });
    }
    // Automatic help. It acts in clear situations, waits until they last a moment, and leaves a player I chose alone.
    autoSwitch(u, dt) {
      const b = this.ball, p = u.p, mode = this.o.sw || 'smart', o = b.owner, easy = mode === 'assist'; if (mode === 'manual' || this.ph !== 'play') return;
      if (u.wait) { const w = u.wait; w.t += dt; if (w.kid !== b.kid || o || w.to.off) u.wait = null; else { if (w.to.user < 0 && w.t > .08 && this.tick % 4 === 0 && this.clearFor(w.to)) { u.wait = null; this.setUser(u, w.to); u.man = false; } return; } }
      if (o && o.team === u.team) { u.need = 0; return; } // a teammate has it: he is mine only if I ask, or if he is a bot (see give)
      if (u.kidW !== b.kid) { u.kidW = b.kid; u.need = Math.min(u.need, 0); } if (this.t - (u.act ?? -9) < (easy ? .12 : .3) && hyp(p.x - b.x, p.z - b.z) < 5) { u.need = 0; return; } // busy with a tackle
      if (b.target === p || (u.lock > 0 && u.man)) { u.need = 0; return; }
      const l = this.rank(u, null), w = l[0]; if (!w) return; const me = this.worth(u, p, null), fresh = this.t - (u.lostT ?? -9) < 1, k = .5 + .5 * this.k; let gap, hold, cool;
      const tp = this.theirPass(u); if (tp && fresh) { gap = 3.2; hold = .06; cool = .25; } else if (tp) { gap = w.c < -1 && me > 2 ? 3 : (easy ? 5 : 9) * k; hold = .1; cool = .6; } else if (!o) { gap = easy ? 2 : 3.2; hold = easy ? .08 : .14; cool = .45; } else if (fresh) { gap = easy ? 2 : 3.2 * k; hold = .06; cool = .25; } else { gap = (easy ? 4 : 8) * k; hold = easy ? .15 : .35; cool = easy ? .45 : .65; }
      if (u.man) gap *= easy ? 1.2 : 1.7; if (w.q === u.prev && u.sw < 1.3) gap += fresh ? 5 : 8; if (me - w.c > gap) u.need += dt; else u.need = Math.max(0, u.need - dt * 2);
      if (u.need >= hold && u.sw > cool) { u.prev = p; this.setUser(u, w.q); u.man = false; u.seen.length = 0; }
    }
    keeperOut(p, lob, ang, hold) { // keeper throws or kicks the ball out
      const b = this.ball, m = this.findMate(p, ang, hold, lob); if (!lob && m && m.d < 24) { this.setSt(p, ST.THROW, .4); const d = m.d, t = (.4 + d * .036) / Math.sqrt(this.g / 14); const v = this.arc(b.x, b.y, b.z, m.x, .7, m.z, d / t, 0); this.kick(p, v, { to: m.q, tx: m.x, tz: m.z, lob: true }); } else { this.setSt(p, ST.KICK, .5); p.sa = 1; b.y = .8; const dir = this.T[p.team].dir, x = m ? m.x : p.x + Math.cos(ang) * 30 * this.k + dir * 6, z = m ? m.z : p.z + Math.sin(ang) * 18; this.lobTo(p, clamp(x, -this.HL + 2, this.HL - 2), clamp(z, -this.HW + 2, this.HW - 2), m && m.q, .02); }
    }

    /* ---------- bots ---------- */
    think(dt) {
      if (this.ph !== 'play' && this.ph !== 'dead') return; const b = this.ball; if (!b.owner && this.ph === 'play' && this.tick % 5 === 0) this.predict();
      for (const T of this.T) { T.att += clamp((this.poss === T.i ? 1 : 0) - T.att, -dt * 1.5, dt * 1.5); if ((T.tk -= dt) <= 0) { T.tk = .13; this.teamThink(T); } }
      for (const p of this.P) { if (p.off || (this.ph === 'dead' && p === this.set.taker)) continue; if (p.gk) { this.keeper(p, dt); continue; } if (this.so) { p.wx = p.wz = 0; continue; } if (p.user >= 0 && !p.auto) continue; if (p.user >= 0 && this.owns(p)) continue; this.bot(p, dt); }
    }
    home(p) {
      const T = this.T[p.team], S = this.S, L = S.L, b = this.ball, a = T.att, bx = clamp(b.x + (b.owner ? b.owner.vx * .5 : b.vx * .35), -this.HL, this.HL), ub = bx * T.dir;
      const F = S.n === 11 && p.role === 'F', mid = F && Math.abs(p.fz) < .3; let u = p.fx * (F ? lerp(1, mid ? 0.74 : 1.24, a) : 1) * L * .37 * lerp(.72, .97, a) + ub * lerp(.55, .6, a) + lerp(-.055, .075, a) * L;
      const lo = -this.HL + (p.role === 'D' ? S.bd * .5 : S.bd * .85), hi = this.HL - (p.role === 'F' ? 3.2 : p.role === 'M' ? S.bd * .75 : S.bd * 1.7); u = clamp(u, lo, hi); if (S.n === 4 && p.role === 'D') u = Math.min(u, this.HL * .3);
      const z = clamp(p.fz * (F ? lerp(1, 0.78, a) : 1) * this.HW * .94 * lerp(.7, 1, a) + b.z * lerp(.36, .16, a), -this.HW + 1.2, this.HW - 1.2); return { x: u * T.dir, z };
    }
    teamThink(T) {
      const b = this.ball, me = this.outfield(T.i), op = this.outfield(1 - T.i), o = b.owner; T.presser = T.cover = null; T.chaser = null; if (!me.length) return;
      if (!o && this.ph === 'play') { // loose ball: who gets there first
        let bt = 1e9; for (const p of me) { if (p === b.kicker && b.kt < .5 || p.offs && b.offT === p.team && b.target !== p && p.user < 0) continue; /* he knows he is offside and leaves it to the others */ const e = this.eta(p, b.lob ? 1.5 : 1.3); let t = e.t; if (b.target === p) t -= .35; p.e = e; if (t < bt) { bt = t; T.chaser = p; } } T.eta = bt;
      }
      if (this.poss !== T.i || !o) { this.plan(T, me, op, o); if (this.poss !== T.i) T.box = null; } else if (S0.has(this.S.n)) this.boxRuns(T, me, o);
    }
    /* Defending as a team. Everybody owns a zone (home() moves it with the ball). One man goes to the ball, one covers behind him,
       a dangerous attacker inside a zone is picked up by the man of that zone and handed over when he leaves it, all others are left alone for now. */
    reach(p) { return (p.role === 'D' ? 10.5 : p.role === 'M' ? 11 : 9) * (.45 + .55 * this.k); }
    threat(T, q) { // how dangerous is this attacker for team T? 0 harmless, 1 alone in front of goal
      const b = this.ball, d = 1 - T.i, v = this.val(d, q.x, q.z), run = clamp((q.vx * this.T[d].dir - 3.5) / 4, 0, 1), box = this.inBox(T.i, q.x, q.z), wide = Math.abs(b.z) > this.S.gw * 1.3 && this.u(d, b.x) > this.HL - this.S.bd * 1.7;
      return clamp(v * 1.5 + (Math.abs(q.z) < this.S.bw * .42 ? .06 : 0) + run * (this.u(d, q.x) > 0 ? .24 : .08) + (box ? (wide ? .4 : .2) : 0), 0, 1); // a runner, and in the box a man who waits for a cross
    }
    plan(T, me, op, o) {
      const b = this.ball, K = .45 + .55 * this.k, lv = T.lv, gx = -T.dir * this.HL, to = !o && b.pass && b.target && b.target.team !== T.i && b.kt > (this.knows(T.i, b.target) ? GP.read : .16 + .2 * (1.3 - lv.wit)) ? b.target : null, cx = to ? to.x : b.x, cz = to ? to.z : b.z, gl = hyp(gx - cx, cz) || 1, nx = (gx - cx) / gl, nz = -cz / gl, near = gl < this.S.bd * 2.5, H = new Map(me.map(p => [p, this.home(p)]));
      if (o !== T.seeO) { T.seeO = o; T.seeT = this.t + (o ? .04 + (.08 + this.rnd() * .2) * (1.5 - lv.wit) : 0); } // the ball has a new owner: it takes a moment to see that
      const cost = p => { const h = H.get(p), z = Math.max(0, hyp(h.x - cx, h.z - cz) - this.reach(p)); return hyp(p.x - cx - nx * 1.2, p.z - cz - nz * 1.2) + (this.u(T.i, p.x) > this.u(T.i, cx) + 1 ? 3 : 0) + (this.busy(p) ? 4 : 0) + z * .3 + (1 - p.en) * 3.5 + (p.user < 0 && p.lapse > this.t ? 2 : 0) - (p === T.lastPress ? 1.3 : 0); };
      const s = me.slice().map(p => [cost(p), p]).sort((a, c) => a[0] - c[0]).map(a => a[1]); T.presser = s[0]; T.lastPress = s[0]; T.cover = s[1] || null;
      // Press or wait? Close to goal always; further out it depends on the distance, on his legs, and on how the man on the ball is standing.
      if (o && s[0]) { const p = s[0], d = hyp(p.x - o.x, p.z - o.z), back = (o.x - gx) * Math.cos(o.h) * T.dir > 0 ? 1 : 0, line = Math.abs(o.z) > this.HW * .72 ? 1 : 0, far = clamp((gl - this.HL * .9) / this.HL, 0, 1), hold = T.go ? 3 : 0; T.go = near || this.S.n === 4 && gl < this.HL * 1.25 || d < (8.5 * K + 2.5) * (.55 + .45 * p.en) * (1 - far * .45) + back * 3 + line * 2.5 + hold;
        const c = s[1]; T.duo = !!c && T.bot && this.t < (T.duoT || 0) && c.en > .35 && hyp(c.x - o.x, c.z - o.z) < 7; if (!(this.t < (T.duoT || 0)) && this.t > (T.duoN || 0)) { T.duoN = this.t + 1; if (this.S.n > 4 && T.bot && (near || back && line || line && p.en > .6) && this.rnd() < .16 + .24 * lv.wit) T.duoT = this.t + 1.1 + this.rnd() * .7; } } else T.duo = false; // now and then two men at once: at the line, or close to goal
      // Who marks whom? The most dangerous first, one man each, and only a man whose zone he is in.
      T.next = to; const free = new Set(s.slice(1).filter(p => p !== T.cover || this.S.n === 4)), was = new Map(me.map(p => [p, p.mark])), lim = near ? .13 : .26; for (const p of me) p.mark = null;
      const th = op.filter(q => q !== o).map(q => [this.threat(T, q) + (this.knows(T.i, q) ? GP.first : 0) + (me.some(p => was.get(p) === q) ? .05 : 0), q]).filter(a => a[0] > lim).sort((a, c) => c[0] - a[0]);
      for (const [w, q] of th) { let bp = null, bd = 1e9; for (const p of free) { if (p.lapse > this.t && p.user < 0) continue; const h = H.get(p), dz = hyp(h.x - q.x, h.z - q.z), old = was.get(p) === q; if (dz > this.reach(p) * (this.knows(T.i, q) ? GP.zone : old ? 1.2 : 1) + (w > .5 ? 3 * K : 0)) continue; const d = dz * .5 + hyp(p.x - q.x, p.z - q.z) * .5 - (old ? 2 : 0); if (d < bd) { bd = d; bp = p; } } if (bp) { bp.mark = q; bp.tight = Math.max(w, this.knows(T.i, q) ? GP.tight : 0, near && hyp(q.x - gx, q.z) < this.S.bd * 1.5 ? .62 : 0); free.delete(bp); } }
      // Midfielders without a man stand in the way of the best pass into their zone. Each lane has one of them.
      const taken = new Set(); for (const p of me) p.cut = null; if (o) for (const p of free) { if (p.role === 'D' || p === T.presser) continue; const h = H.get(p); let bq = null, bv = 0; for (const q of op) { if (q === o || taken.has(q)) continue; const x = lerp(b.x, q.x, .5), z = lerp(b.z, q.z, .5); if (hyp(x - h.x, z - h.z) > this.reach(p) * .75 || hyp(q.x - b.x, q.z - b.z) < 7 * K) continue; const v = this.val(1 - T.i, q.x, q.z) - hyp(x - p.x, z - p.z) * .006; if (v > bv) { bv = v; bq = q; } } if (bq) { p.cut = bq; taken.add(bq); } }
    }
    // What a defender knows about his man is a little old, and now and then he loses him for a moment.
    watch(p, q) {
      if (this.knows(p.team, q)) { p.eyeQ = q; p.eyeT = 0; p.ex = q.x + q.vx * .18; p.ez = q.z + q.vz * .18; p.evx = q.vx; p.evz = q.vz; return p; }
      const lv = this.T[p.team].lv; if (p.eyeQ !== q || this.t >= (p.eyeT || 0) || p.eyeT > this.t + 2) { p.eyeT = this.t + (p.eyeQ !== q ? .22 : .1) + this.rnd() * (.42 - .2 * lv.wit - .1 * p.def); p.eyeQ = q; p.ex = q.x; p.ez = q.z; p.evx = q.vx; p.evz = q.vz; } return p;
    }
    go(p, x, z, v, near) { // run to a place and slow down on arrival
      const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz); p.tx = x; p.tz = z; if (d < .3) { p.wx = p.wz = 0; } else { const s = Math.min(v, d * 3 + .6) * p.spd * (p.user < 0 ? this.T[p.team].lv.spd : 1); p.wx = dx / d * s; p.wz = dz / d * s; } p.fa = d < (near || 2) ? Math.atan2(this.ball.z - p.z, this.ball.x - p.x) : null;
    }
    bot(p, dt) {
      const b = this.ball, T = this.T[p.team], o = b.owner; if (this.busy(p) || this.moving(p)) return; if (p.fool > 0) { p.wx = p.vx * .55; p.wz = p.vz * .55; p.fa = null; p.sore = 1; return; } /* sold a dummy: he keeps going the wrong way for a moment */ if (p.sore) { p.sore = 0; if (o && o.team !== p.team && o.user >= 0 && p.cool <= 0 && this.ph === 'play' && hyp(o.x - p.x, o.z - p.z) < 3.6 && hyp(this.goalX(o.team) - o.x, o.z) < this.S.fk && !p.yel && this.rnd() < (this.S.n === 4 ? .16 : .2) * this.foulK) return this.slide(p, Math.atan2(o.z + o.vz * .18 - p.z, o.x + o.vx * .18 - p.x)); } /* beaten and angry: he may kick the man from behind */ p.thk -= dt; if (p.runT > 0) p.runT -= dt;
      if (this.ph === 'dead') return this.botWait(p);
      if (o === p) return this.carry(p, dt); if (!o && b.lob && p.runT <= 0 && this.rnd() < .02 && this.tryBike(p)) return;
      if (!o) { if (b.lt !== p.team && b.pass) { if (p.rk !== b.kid) { p.rk = b.kid; p.rt = T.lv.think * .8 + (this.T[1 - p.team].data.style === 'warp' ? .13 : .07) + this.rnd() * (.26 - .14 * T.lv.wit); p.rn = this.rnd() < .1 + .16 * (1 - T.lv.wit); } if (b.kt < p.rt) return; if (T.chaser === p && b.kt < 1.2 && b.target && !b.target.off && (p.rn || T.eta > this.eta(b.target, b.lob ? 1.5 : 1.3).t + .3)) return this.defend(p, dt); } /* everybody needs his own moment to read a pass, sometimes he reads it wrong, and nobody runs after a ball he cannot get */ if (T.chaser === p || b.target === p) { if (b.lob && this.aerial(p)) return; const e = this.meet(p, this.eta(p, b.lob ? 1.5 : 1.3)), d = hyp(e.x - p.x, e.z - p.z), v = b.target === p ? clamp(d / Math.max(.1, e.t - .08), 2.5, 8.35) : 8.35; if (d < .3) { p.wx = p.wz = 0; p.fa = Math.atan2(b.z - p.z, b.x - p.x); } else { this.go(p, e.x + (e.x - p.x) / d * .4, e.z + (e.z - p.z) / d * .4, v, .1); } return; } if (b.lob && this.aerial(p)) return; }
      if (this.poss === p.team) return this.support(p);
      this.defend(p, dt);
    }
    botWait(p) {
      const s = this.set, own = s.team === p.team, h = this.home(p); if (s.type === 'corner') { if (p.thk <= 0) { p.thk = .5 + this.rnd() * .5; p.jx = p.x + this.gauss() * .8; p.jz = p.z + this.gauss() * .8; } return this.go(p, p.jx ?? p.x, p.jz ?? p.z, 3, 9); }
      let x = h.x, z = h.z; if (own && s.type === 'throwin') { const d = hyp(p.x - s.x, p.z - s.z); if (d < 16 * this.k + 5) { x = lerp(h.x, s.x + this.T[p.team].dir * (p.i % 3 - 1) * 5, .5); z = lerp(h.z, s.z - Math.sign(s.z) * (4 + (p.i % 2) * 4), .6); } }
      if (!own) { const d = hyp(x - s.x, z - s.z), m = 4.5; if (d < m) { x = s.x + (x - s.x) / (d || 1) * m; z = s.z + (z - s.z) / (d || 1) * m; if (d < .1) x = s.x - this.T[p.team].dir * m; } } this.go(p, x, z, 6.4, 3);
    }
    /* Close to their goal: who arrives in the box? The striker goes to the near post when the ball is wide, the winger from the other side to the
       far post, one midfielder runs late to the penalty spot and another waits at the edge. The deepest midfielder and the defence stay behind the ball. */
    boxRuns(T, me, o) {
      const S = this.S, b = this.ball, dir = T.dir, ub = this.u(T.i, b.x), from = this.HL - S.bd * (S.n === 11 ? 2 : 1.7); if (ub < from - 4) { T.box = null; return; } if (ub < from || T.box && T.boxN > this.t && T.box.o === o) return;
      const wide = Math.abs(b.z) > S.gw * .9, s = Math.sign(b.z) || 1, M = me.filter(q => q.role === 'M' && q !== o).sort((x, y) => y.fx - x.fx || Math.abs(x.z) - Math.abs(y.z)), F = me.filter(q => q.role === 'F' && q !== o).sort((x, y) => (x.z - y.z) * s), J = v => v + this.gauss() * .9, box = { o, m: new Map() }, put = (q, d, z) => q && box.m.set(q, [this.HL - J(S.bd * d), J(z)]);
      if (wide) { const far = F.length > 1 ? F.shift() : null; put(far, .4, -s * S.gw * .72); const st = F.sort((x, y) => Math.abs(x.z) - Math.abs(y.z))[0]; put(st, .4, s * S.gw * .3); }
      if (S.n === 11) { const run = M.filter(q => q.fz !== 0), a = this.rnd() < .5 ? 1 : 0; put(run[a] || run[0], wide ? .72 : .85, wide ? -s * 1.2 : -s * S.gw * .8); put(run[1 - a], 1.18, wide ? s * 2 : s * S.gw * .7); } else if (M.length > 1) put(M.sort((x, y) => Math.abs(y.z - b.z) - Math.abs(x.z - b.z))[0], .75, -s * 1.5);
      T.box = box; T.boxN = this.t + 1.6;
    }
    // Attackers without the ball look for space and make runs behind the defence.
    support(p) {
      const b = this.ball, T = this.T[p.team], S = this.S, dir = T.dir, c = b.owner || b.target || b.kicker; if (p.runT > 0) return S.n === 11 && p.smart ? this.runOn(p) : this.go(p, p.gx, p.gz, 8.3, .5); const bx = T.box && T.box.m.get(p); if (bx) { let u = bx[0]; if (this.offs()) u = Math.min(u, Math.max(this.offLine(p.team) - .3, this.u(p.team, b.x) - .4, 0)); p.ckT = 0; return this.go(p, u * dir, bx[1], 8, 1.2); } if (p.ckT > 0) { p.ckT -= DT; return this.go(p, p.gx, p.gz, 7.9, .5); }
      if (c && c !== p && c.team === p.team && p.thk <= .2 && this.rnd() < DT * 1.6) { // a defender is on him: get away from him, or run round the outside
        const K = .45 + .55 * this.k, u = this.u(p.team, p.x), cu = this.u(p.team, c.x); let m = null, md = 3; for (const q of this.T[1 - p.team].pl) { if (q.off || q.gk) continue; const d = hyp(q.x - p.x, q.z - p.z); if (d < md) { md = d; m = q; } } const dc = hyp(c.x - p.x, c.z - p.z);
        if (m && dc < 24 * K + 4 && dc > 5) { const a = Math.atan2(p.z - m.z, p.x - m.x), t = Math.atan2(c.z - p.z, c.x - p.x); let bx = 0, bz = 0, bs = -9; for (const e of [a, a + .9, a - .9, t, t + .8, t - .8]) { const r = (4 + this.rnd() * 3) * K + 1, x = clamp(p.x + Math.cos(e) * r, -this.HL + 2, this.HL - 2), z = clamp(p.z + Math.sin(e) * r, -this.HW + 1.2, this.HW - 1.2), v = Math.min(5, this.oppDist(p.team, x, z)) * .3 + this.lane(p.team, b.x, b.z, x, z, 15) * 2 + this.val(p.team, x, z) * 3; if (v > bs) { bs = v; bx = x; bz = z; } } p.ckT = .55 + this.rnd() * .45; p.gx = bx; p.gz = bz; p.thk = p.ckT + .3; return; }
        if (S.n > 4 && Math.abs(c.z) > this.HW * .4 && cu > 0 && u < cu + 2 && u > cu - 16 * K && Math.sign(p.z) === Math.sign(c.z) && p.role !== 'F' && this.rnd() < .5 && !T.pl.some(q => q !== p && (q.lapT || 0) > this.t)) { p.lapT = this.t + 4; p.runT = 1.5; p.gx = clamp(c.x + dir * 11 * K, -this.HL + 2.5, this.HL - 2.5); p.gz = Math.sign(c.z) * (this.HW - 2); return; } // the overlap
      }
      if (p.thk <= 0) {
        p.thk = .4 + this.rnd() * .45; const h = this.home(p), line = this.offLine(p.team), k = .45 + .55 * this.k; let bs = -1e9, bx = h.x, bz = h.z;
        // The two nearest men make a triangle with the ball: not too far, not in one line, on two different sides.
        const by = c && c.team === p.team ? T.pl.filter(q => q !== c && !q.off && !q.gk).sort((m, n) => hyp(m.x - c.x, m.z - c.z) - hyp(n.x - c.x, n.z - c.z)) : [], tri = by.indexOf(p), two = tri === 0 ? by[1] : tri === 1 ? by[0] : null, ta = two ? Math.atan2(two.tz - b.z, two.tx - b.x) : 0;
        for (let i = 0; i < (two ? 11 : 7); i++) {
          const a = this.rnd() * TAU, r = i ? (2 + this.rnd() * 9) * k : 0, tr = i > 6, rr = (7 + this.rnd() * 6) * k + 1; let x = clamp(tr ? b.x + Math.cos(a) * rr : h.x + Math.cos(a) * r, -this.HL + 2, this.HL - 2), z = clamp(tr ? b.z + Math.sin(a) * rr : h.z + Math.sin(a) * r, -this.HW + 1.2, this.HW - 1.2); if (tr && hyp(x - h.x, z - h.z) > 13 * k) continue; if (this.offs()) { const u = Math.min(x * dir, Math.max(line - .4, 0)); x = u * dir; }
          const op = Math.min(6, this.oppDist(p.team, x, z)), ln = this.lane(p.team, b.x, b.z, x, z, 15), dB = hyp(x - b.x, z - b.z); let cr = 0; for (const q of T.pl) if (q !== p && !q.off) { const d = hyp(q.tx - x, q.tz - z); if (d < 6 * k) cr += (6 * k - d) / k; }
          const s = op * .5 + ln * 2.6 + this.val(p.team, x, z) * 6 - r * .05 / k - cr * .5 - (dB < 4 ? 3 : 0) - (dB > 26 * k ? (dB - 26 * k) * .08 : 0) + (two ? 1.1 * Math.abs(Math.sin((Math.atan2(z - b.z, x - b.x) - ta) / 2)) - Math.max(0, dB - 15 * k) * .06 : 0); if (s > bs) { bs = s; bx = x; bz = z; }
        }
        p.gx = bx; p.gz = bz; const up = p.role === 'F' ? .3 : p.role === 'M' ? .16 : .03; // a run in behind
        if (S.n === 11 && c && this.runStart(p, c)) return;
        if (c && this.rnd() < (S.n === 11 ? up * .4 : up) && this.u(p.team, p.x) > -this.HL * .15 && this.u(p.team, p.x) < this.HL - S.bd * .6 && hyp(p.x - b.x, p.z - b.z) < 30 * k) { p.runT = 1 + this.rnd() * .8; let u = Math.min(this.HL - 3, Math.max(line, this.u(p.team, p.x)) + (3 + this.rnd() * 6) * k); if (this.offs() && (!b.kicker || b.owner)) u = Math.min(u, Math.max(line, this.u(p.team, b.x), 0) - .2); p.gx = u * dir; p.gz = clamp(lerp(p.z, 0, .35) + this.gauss() * 4 * k, -this.HW + 2, this.HW - 2); }
      }
      const d = hyp((p.gx ?? p.x) - p.x, (p.gz ?? p.z) - p.z); this.go(p, p.gx ?? p.x, p.gz ?? p.z, d > 9 ? 7.8 : 6, 2.5);
    }
    /* 11 v 11: he goes when there is really space and the man on the ball can play it. Two at a time, three on a counter, so that the shape stays. */
    runStart(p, c) {
      const T = this.T[p.team], b = this.ball, u = this.u(p.team, p.x), d = hyp(p.x - c.x, p.z - c.z); if (b.owner !== c || c.gk || p.role === 'D' || (p.runN || 0) > this.t || u < -this.HL * .3 || u > this.HL - 9 || d < 6 || d > 36 || u < this.u(p.team, c.x) - 6) return false;
      const ahead = this.outfield(1 - p.team).filter(q => this.u(p.team, q.x) > this.u(p.team, c.x)).length, fast = ahead <= 5, near = this.oppDist(p.team, c.x, c.z); if (near < 1.3 || c.user < 0 && c.own > 3.2 || T.pl.filter(q => q !== p && q.runT > 0).length >= (fast ? 3 : 2)) return false;
      if (this.rnd() > (p.role === 'F' ? .62 : p.fz ? .3 : .08) * (fast ? 1.4 : 1) * (c.user >= 0 ? 1.35 : .5 + .4 * T.lv.wit)) return false; /* a person cannot see everybody at once, so his men offer more */ const s = this.space(c, p, { run: true }); if (!s || s.ok < .66 || s.v < this.val(p.team, p.x, p.z) + .015 && !s.beh) { p.runN = this.t + .5; return false; }
      p.runT = clamp(s.tq + .35, .9, 2.1); p.gx = s.x; p.gz = s.z; p.smart = true; p.runN = this.t + p.runT + 1.1 + this.rnd() * 1.2; return true;
    }
    // The run itself. With offside on he bends it: along the line until the ball is played, never over it too early.
    runOn(p) {
      const b = this.ball, dir = this.T[p.team].dir; if (this.offs() && b.owner && b.owner.team === p.team) { const L = Math.max(this.offLine(p.team), this.u(p.team, b.x), 0), u = this.u(p.team, p.x), room = L + .1 - u - Math.max(0, p.vx * dir) * .16; if (this.u(p.team, p.gx) > L && room < .5) { const s = Math.sign(p.gz - p.z) || 1; p.fa = null; p.wx = dir * clamp(room * 5, -4, 4); p.wz = Math.abs(p.gz - p.z) > .8 ? s * 5.5 * p.spd : 0; return; } }
      this.go(p, p.gx + (p.gx - p.x) * .3, p.gz, 8.35, .5);
    }
    defend(p, dt) {
      const b = this.ball, T = this.T[p.team], o = b.owner, S = this.S, gx = -T.dir * this.HL, lv = T.lv, K = .5 + .5 * this.k; if (o && o.gk && b.held) { const h = this.home(p); return this.go(p, h.x, h.z, 6, 3); }
      const us = this.users.filter(u => u.team === p.team), helper = us.length && !us.some(u => u.p === T.presser), hum = us.some(u => u.p && hyp(u.p.x - b.x, u.p.z - b.z) < 7);
      const press = p === T.presser || (p === T.cover && (T.press || T.duo)) || (p === T.cover && us.some(u => u.p === T.presser) && T.press);
      if (press && o && this.koHold > 0) return this.go(p, p.x, p.z, 1, 9);
      if ((p.lapN || 0) < this.t) { if (p.lapN) p.lapse = this.rnd() < .3 * (1.45 - lv.wit) * (1.5 - p.def) ? this.t + .7 + this.rnd() * .8 : 0; p.lapN = this.t + 3 + this.rnd() * 4; p.lx = this.gauss() * 1.6 * K; p.lz = this.gauss() * 2.2 * K; } // a mistake: for a moment he only watches the ball, or stands in the wrong place
      if (p.mark && p.lapse > this.t && this.knows(p.team, p.mark)) p.lapse = 0; const off = p.lapse > this.t ? 1 : 0;
      if (press && o && (!us.length || !hum || T.press || helper)) {
        const d = hyp(o.x - p.x, o.z - p.z), lead = clamp(d * .07, 0, .5), ex = o.x + o.vx * lead, ez = o.z + o.vz * lead, gl = hyp(gx - ex, ez) || 1, side = this.u(p.team, p.x) > this.u(p.team, o.x) + .4, late = this.t < (T.seeT || 0) && d > 2.2, db = hyp(b.x - p.x, b.z - p.z);
        if (late) { this.go(p, p.x + p.vx * .4, p.z + p.vz * .4, 5, 9); return; } // he has not seen it yet
        const stand = !T.go && !T.press && !side, gap = stand ? Math.min(5 * K, gl * .4) : d < 3 ? .75 : 1.5; // far from goal: stay in front of him and wait
        this.go(p, ex + (gx - ex) / gl * gap, ez - ez / gl * gap, stand ? 6.6 : (d > 2.2 || hyp(o.vx, o.vz) > 5 ? 8.3 : 5.2) * (.86 + .14 * Math.min(1, p.en * 1.6)), 3.2);
        if (db < 2.05 && p.cool <= 0 && o.st !== ST.TUMBLE) {
          const from = ((o.x - p.x) * Math.cos(o.h) + (o.z - p.z) * Math.sin(o.h)) / (d || 1), box = this.inBox(p.team, o.x, o.z); let r = lv.rate * (S.n === 4 ? .9 : S.n === 7 ? 1.35 : 1.75) * (us.length ? .45 : 1) * (from > .35 ? .6 + .5 * this.foulK : 1) * (box ? (S.n === 4 ? .5 : .72) + .22 * this.foulK : 1) * (o.user >= 0 ? 1.15 : 1) * (db > 1.5 ? .6 : 1); if (this.knows(p.team, o)) r *= GP.duel; else if (o.own < .35) r *= .5; if (side && this.u(o.team, o.x) > 0) r *= 1.2 + .3 * this.foulK; // beaten near goal: pull him down
          if (o.inv > 0) r *= 1.5; if (p.yel) r *= .65; if (this.rnd() < r * dt) { const a = Math.atan2(b.z + b.vz * .1 - p.z, b.x + b.vx * .1 - p.x); if ((from > .1 || db > 1.55) && this.rnd() < (from > .35 ? .26 : .46) + .1 * this.foulK && !(p.yel && from > .1)) this.slide(p, a); else this.poke(p, a); }
        }
        return;
      }
      if (p === T.presser && !o && T.next && !us.some(u => u.p === p)) { const q = T.next, gl = hyp(gx - q.x, q.z) || 1; return this.go(p, q.x + q.vx * .2 + (gx - q.x) / gl * 1.3, q.z + q.vz * .2 - q.z / gl * 1.3, 7.9, 3); } // the ball is on its way to somebody: go and meet him
      const h = this.home(p); if (off) { h.x += p.lx; h.z += p.lz; }
      if (p === T.cover && o && !p.mark) { const gl = hyp(gx - o.x, o.z) || 1, d = Math.min(5.8 * K, gl * .45), w = clamp(1.35 - gl / (this.HL * 1.5), .5, 1); return this.go(p, lerp(h.x, o.x + (gx - o.x) / gl * d, w), lerp(h.z, o.z - o.z / gl * d, w), 7.4, 4); } // behind the man who presses, the more so the closer to goal
      if (p.mark && !p.mark.off && !off) { // goal side of him: close when he is dangerous, otherwise only near enough to be there in time
        const q = this.watch(p, p.mark), w = clamp((p.tight - .25) / .45, 0, 1), ex = q.ex + q.evx * .25, ez = q.ez + q.evz * .25, gl = hyp(gx - ex, ez) || 1, bl = hyp(b.x - ex, b.z - ez) || 1, kn = this.knows(p.team, p.mark), d = Math.min(lerp(4.4, 1.5, w) * K, gl * .4) * (kn ? .75 : 1), z = lerp(.5, 1, w), sd = kn ? Math.min(GP.step, bl * .3) : .6, tx = ex + (gx - ex) / gl * d + (b.x - ex) / bl * sd, tz = ez - ez / gl * d + (b.z - ez) / bl * sd;
        return this.go(p, lerp(h.x, tx, z), lerp(h.z, tz, z), hyp(q.evx, q.evz) > 6 && w > .4 ? 8.1 : 6.8, 3);
      }
      if (p.cut && o && !off) { const q = this.watch(p, p.cut), x = lerp(b.x, q.ex, .52), z = lerp(b.z, q.ez, .52); return this.go(p, lerp(h.x, x, .5), lerp(h.z, z, .5), 6, 3); }
      this.go(p, h.x, h.z, hyp(h.x - p.x, h.z - p.z) > 8 ? 7.6 : 5.6, 3);
    }
    // Every sensible pass from here, with its chance to arrive and what it is worth.
    passOptions(p, far, free) { const L = this.passOpts(p, far, free); if (this.feat) for (const o of L) if (this.feat.includes(o.q)) o.sc *= o.q.role === 'D' ? 2.4 : 1.45; return L; } // feat: players who should see the ball more often (a trial)
    passOpts(p, far, free) {
      const b = this.ball, dir = this.T[p.team].dir, out = [], S = this.S, k = .45 + .55 * this.k, offs = this.offs() && (!free || this.set && this.set.type === 'far') ? Math.max(this.offLine(p.team), 0) : 1e9;
      for (const q of this.mates(p)) {
        if (q.gk && !free && this.u(p.team, p.x) > -this.HL * .4) continue; const d0 = hyp(q.x - p.x, q.z - p.z); if (d0 < 3 || d0 > far * (.4 + .6 * this.k) + 6) continue; if (this.u(p.team, q.x) > Math.max(offs, this.u(p.team, b.x)) + .05) continue; const t = .1 + d0 / 15, x = clamp(q.x + q.vx * t * .85, -this.HL + .8, this.HL - .8), z = clamp(q.z + q.vz * t * .85, -this.HW + .8, this.HW - .8), op = clamp(this.oppDist(p.team, x, z) / 3.2, 0, 1), v = this.val(p.team, x, z) * (q.gk ? .3 : 1);
        const ok = this.lane(p.team, b.x, b.z, x, z, 15) * lerp(.72, 1, op); out.push({ q, x, z, d: d0, ok, v: v * lerp(this.S.n === 11 ? .5 : .7, 1, op), sc: ok * v * lerp(.6, 1, op), lob: false });
        if (S.n === 11 && ok < .55 && d0 > 9) { const s = q.gk ? null : this.drop(p, q, { free }); if (s) { const v2 = this.val(p.team, s.x, s.z); out.push({ q, x: s.x, z: s.z, d: s.d, ok: s.ok * .72, v: v2, sc: s.ok * .72 * v2 * .8, lob: true, hi: s.hi }); } }
        else if (ok < .55 && d0 > 9 * k) { const o2 = clamp(this.oppDist(p.team, x, z) / 5, 0, 1) * clamp(.86 - d0 * .011, .35, .8) * (this.S.n === 11 ? .93 : 1); out.push({ q, x, z, d: d0, ok: o2, v, sc: o2 * v * .8, lob: true }); }
        if (S.n === 11 && !free) { if (q.gk || q.role === 'D' && !(q.runT > 0) || this.u(p.team, q.x) < -this.HL * .35 || (q.x - p.x) * dir < -5) continue; if (p.spK !== b.kid) { p.spK = b.kid; p.spS = this.rnd() < .22 + .33 * this.T[p.team].lv.wit; } /* he does not see every chance */ if (!p.spS) continue; const s = this.space(p, q); if (s && s.ok > .7) { const o3 = s.ok * .92; out.push({ q, x: s.x, z: s.z, d: s.d, ok: o3, v: s.v * 1.08, sc: o3 * s.v * 1.08, lob: false, thru: true, vk: s.vk }); } }
        else if ((q.runT > 0 || q.vx * dir > 4.5) && this.u(p.team, q.x) > -this.HL * .3) { const r = (4 + this.rnd() * 5) * k, tx = clamp(q.x + dir * r, -this.HL + 2.5, this.HL - 2.5), tz = clamp(q.z + q.vz * .5, -this.HW + 1.5, this.HW - 1.5), dq = hyp(tx - q.x, tz - q.z), od = this.oppDist(p.team, tx, tz), o3 = this.lane(p.team, b.x, b.z, tx, tz, 16) * clamp((od - dq * .75) / 3 + .5, 0, 1); out.push({ q, x: tx, z: tz, d: hyp(tx - p.x, tz - p.z), ok: o3, v: this.val(p.team, tx, tz) * 1.15, sc: o3 * this.val(p.team, tx, tz) * 1.15, lob: false, thru: true }); }
      }
      return out;
    }
    shotValue(p, b = this.ball) {
      const S = this.S, gx = this.goalX(p.team), dx = Math.abs(gx - b.x), d = hyp(dx, b.z), range = S.n === 4 ? 11.5 : S.n === 7 ? 18 : 25, a1 = Math.atan2(b.z + S.gw / 2, dx), a2 = Math.atan2(b.z - S.gw / 2, dx), open = Math.abs(a1 - a2); if (d > range * 1.15) return 0; let bl = 0;
      for (const o of this.T[1 - p.team].pl) { if (o.off || o.gk) continue; const s = ((o.x - b.x) * (gx - b.x) + (o.z - b.z) * -b.z) / (d * d); if (s > .03 && s < .9) { const q = Math.abs((o.x - b.x) * -b.z - (o.z - b.z) * (gx - b.x)) / d; if (q < .5 + s * 1.3) bl += s < .35 ? .4 : .25; } }
      const g = this.gk(1 - p.team), out = hyp(g.x - gx, g.z) > 4 ? .15 : 0; return clamp(open / .62, 0, 1.25) * clamp(1.3 - d / range, .06, 1) * (1 - Math.min(.8, bl)) + out;
    }
    // Is this a good moment for a bot's super shot? Not for a tap-in, not from far away or a bad angle, not with a crowd in the way or a tackle coming.
    // The longer the bar has been full, and the more the team needs a goal, the less picky it gets.
    /* The super bar. It fills from what a team does, much more than from waiting, for about one super shot per team in a normal match.
       A longer half fills it more slowly, but not that much more slowly: a long match has a few more. Every super shot makes the next one take longer.
       Practice and challenges are short and about the shot itself, so there it fills fast. Bots and people follow the same rules. */
    fill(T, v) { T.pow += v * (this.o.train || this.o.flat ? 2.5 : (this.fk ??= FILL[this.S.n] * Math.pow(120 / this.o.half, this.o.half < 120 ? .85 : .55)) / (1 + .35 * (T.used || 0))); }
    spend(T) { T.pow = 0; T.used = (T.used || 0) + 1; }
    wise(p) {
      const S = this.S, b = this.ball, T = this.T[p.team]; if (!T.bot || T.pow < 1) return false; const gx = this.goalX(p.team), dx = Math.abs(gx - b.x), d = hyp(dx, b.z), R1 = (S.n === 4 ? 16 : S.n === 7 ? 22 : 27) * (REACH[T.data.power.fx] || 1), g = this.gk(1 - p.team), wit = T.lv.wit;
      if (d > R1 || d < 3.5 || dx < 2 || hyp(g.x - gx, g.z) > 5) return false; const open = Math.abs(Math.atan2(b.z + S.gw / 2, dx) - Math.atan2(b.z - S.gw / 2, dx)); if (open < .15 || this.oppDist(p.team, p.x, p.z) < .95) return false; if (this.shotValue(p) > 1.02 && d < S.bd * .8) return false; // an easy chance: a normal shot will do
      let bl = 0; if (T.data.power.fx !== 'fire' && T.data.power.fx !== 'bowl') for (const o of this.T[1 - p.team].pl) { if (o.off || o.gk) continue; const s = ((o.x - b.x) * (gx - b.x) + (o.z - b.z) * -b.z) / (d * d); if (s < .04 || s > .85) continue; if (Math.abs((o.x - b.x) * -b.z - (o.z - b.z) * (gx - b.x)) / d < .75) bl += s < .4 ? .45 : .25; }
      const lead = T.score - this.T[1 - p.team].score, end = this.half === 2 ? this.clock / this.o.half : 0, thr = .8 - Math.min(.3, (T.fullT || 0) * .9 / this.o.half) + (lead > 2 ? .16 : lead < 0 ? -.1 : 0) - (end > .7 && lead < 2 ? .15 : 0) - (end > .88 ? .12 : 0) + (this.rnd() - .5) * (1 - wit) * .7;
      return clamp(1.12 - Math.max(0, d - R1 * .45) / (R1 * .62), 0, 1) * clamp(open / .42, .45, 1) * (1 - Math.min(.9, bl)) > thr;
    }
    botShot(p, first, sp1) {
      const S = this.S, b = this.ball, T = this.T[p.team], lv = T.lv, dir = T.dir, gx = this.goalX(p.team), d = hyp(gx - b.x, b.z), g = this.gk(1 - p.team), near = this.oppDist(p.team, p.x, p.z), hw = S.gw / 2, side = this.rnd() < .72 ? (g.z > b.z * .14 ? -1 : 1) : this.rnd() < .5 ? -1 : 1, press = clamp(1.7 - near, 0, 1), sig = (.3 + d * .042 + press * .42 + (first ? .35 : 0)) * lv.shotErr * (1.4 - p.sho * .5), h11 = S.n === 11 ? this.spray(p, this.hard(p, { first }).v) * lv.shotErr : 0;
      const e = h11 || sig, tz = side * hw * (h11 ? lerp(.74, .93, this.rnd()) : lerp(.62, .98, this.rnd())) + this.gauss() * e, lift = g => g * e * (h11 && g > 0 ? 1.15 : .75), ty = Math.max(.28, lerp(.3, 2.2, this.rnd() * this.rnd() + .2 * this.rnd()) + lift(this.gauss())), v = lerp(18, 26, clamp(d / 25, 0, 1)) * (.88 + p.sho * .16) + this.rnd() * 2, sup = (sp1 ?? this.wise(p)) ? T.data.power : null;
      if (sup) { this.spend(T); this.emit('super', { p, sup }); } const sp = side * dir * -clamp(d / 34, 0, .5) * this.rnd() * -1; if (!sup && !first && d > 8 && hyp(g.x - gx, g.z) > 4 && this.rnd() < .5 * lv.wit) return { tz: tz * .5, ty: S.gh * .55, v: d / ((.6 + d * .03) / Math.sqrt(this.g / 14)), sp: 0 }; /* over a keeper who came out */ return { tz: sup ? side * hw * .82 : tz, ty, v, sp, sup, ground: !sup && !first && d < 17 && this.rnd() < .24 };
    }
    carry(p, dt) {
      const b = this.ball, T = this.T[p.team], S = this.S, dir = T.dir, lv = T.lv, gx = this.goalX(p.team), u = this.u(p.team, p.x); p.own += dt; if (p.act) return; const k = .45 + .55 * this.k;
      if (p.thk <= 0) {
        p.thk = lv.think * (.7 + this.rnd() * .6); let near = 1e9, front = 1e9; for (const o of this.T[1 - p.team].pl) { if (o.off || o.st === ST.TUMBLE) continue; const dx = o.x - p.x, dz = o.z - p.z, d = hyp(dx, dz); if (d < near) near = d; if ((dx * Math.cos(p.h) + dz * Math.sin(p.h)) / (d || 1) > .35 && d < front) front = d; }
        const sv = this.shotValue(p) * (T.data.style === 'erupt' ? 1.06 : 1) * (S.n === 11 && front > 2.4 ? p.role === 'M' ? 1.7 : p.pos !== 'ST' ? 1.2 : 1 : 1) * (S.n === 11 ? 1 - 0.3 * lv.wit * Math.max(0, this.hard(p).v - .45) : 1), /* a midfielder with space at the edge of the box has a go */ dg = hyp(gx - p.x, p.z), here = this.val(p.team, p.x, p.z);
        const sw = this.wise(p);
        if (S.n === 11 && !sw && sv > .25 && dg > S.spot && p.own < 2.2 && p.ask !== b.kid) { // before he shoots: is somebody in a clearly better place, and free?
          p.ask = b.kid; let m = null, ms = sv * 1.12; if (this.rnd() < .25 + .35 * lv.wit) for (const o of this.passOptions(p, 26)) { if (o.lob || o.ok < .6 || o.q === p.from || o.q.gk) continue; const s = this.shotValue(p, o) * Math.min(1, o.ok + .15) * lerp(.7, 1.1, clamp(this.oppDist(p.team, o.x, o.z) / 3, 0, 1)); if (s > ms) { ms = s; m = o; } }
          if (m) { m.q.from = p; m.q.fin = this.t + 2.5; return this.windup(p, 'pass', .06, { ai: true, x: m.x, z: m.z, to: m.q, err: lv.passErr, vk: m.vk, thr: m.vk }); }
        }
        if (sw || sv > (p.fin > this.t ? .4 : .56) || (sv > .3 && this.rnd() < .12 + sv * .5)) { const s = this.botShot(p, false, sw); return this.windup(p, 'shot', .13, Object.assign({ ai: true }, s)); }
        const wide = Math.abs(p.z) > S.gw * 1.15 && u > this.HL - S.bd * 1.25; if (wide && (p.own > .5 || near < 2.5)) { // cross or cut back
          const f = this.mates(p).filter(q => !q.gk && this.u(p.team, q.x) > this.HL - S.bd * 1.35 && Math.abs(q.z) < S.bw * .4); if (f.length && this.rnd() < .7) { const fr = q => Math.min(4, this.oppDist(p.team, q.x, q.z)) + this.rnd() * 2.5, q = f.map(q => [fr(q), q]).sort((m, n) => n[0] - m[0])[0][1], ok = this.lane(p.team, b.x, b.z, q.x, q.z, 15); if (ok > .5) return this.windup(p, 'pass', .06, { ai: true, x: q.x + q.vx * .3, z: q.z + q.vz * .3, to: q, err: lv.passErr }); return this.windup(p, 'lob', .09, { ai: true, cross: true, x: lerp(q.x, gx - dir * S.spot * .7, .4), z: q.z * .8, err: .03 * lv.shotErr }); }
        }
        const opt = this.passOptions(p, 34); let best = null, bs = -1; for (const o of opt) { let s = o.ok * o.v - (1 - o.ok) * (.13 + this.val(1 - p.team, o.x, o.z) * .6); if (o.lob) s -= .05; if (o.q === p.from && p.own < 1.4) s *= .7; s += this.rnd() * .035; if (s > bs) { bs = s; best = o; } }
        const pr = near < 2.7 ? .1 : near < 4.2 ? .045 : 0, tired = Math.max(0, p.own - 1.7) * .035, deep = u < -this.HL + S.bd ? .06 : 0; if (best && best.ok > (near < 2 ? .45 : .58) && bs + pr + tired + deep > here * .97 + .012 && (p.own > .28 || near < 2)) { best.q.from = p; return this.windup(p, best.lob ? 'lob' : 'pass', .06, { ai: true, x: best.x, z: best.z, to: best.q, hi: best.hi, vk: best.vk, thr: best.vk, err: lv.passErr * (near < 2 ? 1.5 : 1) }); }
        if (near < 2.1 && u < -this.HL * .45 && (!best || best.ok < .45)) { const f = this.outfield(p.team).filter(q => q !== p).sort((a, c) => c.fx - a.fx)[0], x = f ? f.x + dir * 3 : p.x + dir * 25 * k; return this.windup(p, 'lob', .06, { ai: true, x: clamp(x, -this.HL + 3, this.HL - 3), z: f ? f.z : p.z * .5, to: f, err: .07 }); } // under pressure at the back: clear it
        if (front < 2.5 && p.trickCd <= 0 && p.en > .2 && this.rnd() < (.14 + .2 * lv.wit * p.tec) * (T.data.style === 'tilt' ? 1.25 : 1)) { const q = this.rnd(), s = p.z * dir * Math.sign(Math.cos(p.h) * dir) > 0 ? -1 : 1, w = this.rnd() < .7 ? s : -s; if (q < .32) this.skill(p, 'flick', p.h); else if (q < .72) this.skill(p, 'flick', p.h + w * 1.45); else if (q < .84) this.skill(p, 'flick', p.h + Math.PI); else this.skill(p, 'tap', p.h + w * .8); return; }
        // dribble: the best of 13 directions
        const ga = Math.atan2(-p.z * (dg < S.bd * 2.4 ? 1 : .35), gx - p.x); let ba = ga, bq = -1e9;
        for (let i = -6; i <= 6; i++) { const a = ga + i * .36, cx = Math.cos(a), cz = Math.sin(a); let q = Math.cos(i * .36) * 1.5 - Math.abs(wrap(a - p.h)) * .16; for (const o of this.T[1 - p.team].pl) { if (o.off || o.st === ST.TUMBLE) continue; const dx = o.x + o.vx * .25 - p.x, dz = o.z + o.vz * .25 - p.z, d = hyp(dx, dz); if (d > 8.5) continue; const c = (dx * cx + dz * cz) / (d || 1); if (c > .2) q -= c * c * (8.5 - d) * .36; } const ex = p.x + cx * 4, ez = p.z + cz * 4; if (Math.abs(ez) > this.HW - 1) q -= 1.4; if (Math.abs(ex) > this.HL - .8) q -= 1.6; if (q > bq) { bq = q; ba = a; } }
        p.da = ba; p.fast = front > 4.2 || near > 5;
      }
      const a = p.da ?? p.h, v = (p.fast ? 8 : 6.2) * p.spd * lv.spd * (p.boost > 0 ? 1.12 : 1); p.wx = Math.cos(a) * v; p.wz = Math.sin(a) * v; p.fa = null;
    }
    // High ball near goal: attackers go for a header or volley, defenders for a clearance.
    aerial(p) {
      const b = this.ball; if (b.hd && b.target === p && b.kt < b.hd.t - .02) { this.go(p, b.hd.x, b.hd.z, clamp(hyp(b.hd.x - p.x, b.hd.z - p.z) / Math.max(.1, b.hd.t - b.kt - .06), 2, 8.35), .15); return true; } if (!b.lob || b.kt < .15) return false; const e = this.eta(p, 2.35), u = Math.abs(e.x); if (e.y < .9 || e.t > 1.5 || u < this.HL - this.S.bd * 1.2 || Math.abs(e.z) > this.S.bw * .5) return false; const near = this.outfield(p.team).map(q => ({ q, t: q === p ? e.t : this.eta(q, 2.35).t })).sort((a, c) => a.t - c.t); if (near[0].q !== p && !(near[1] && near[1].q === p)) return false; this.go(p, e.x, e.z, 8.3, 1); return true;
    }

    /* ---------- keepers ---------- */
    keeper(p, dt) {
      const T = this.T[p.team], b = this.ball, S = this.S, dir = T.dir, gx = -dir * this.HL, o = b.owner, lv = T.lv; if (p.st === ST.DIVE || p.st === ST.GETUP || p.st === ST.TUMBLE || p.st === ST.STUN || p.st === ST.STUMBLE) return;
      if (o === p) { p.own += dt; p.wx = p.wz = 0; if (!b.held) { if (b.y < 1) b.held = true; } if (p.st === ST.KICK || p.st === ST.THROW) return; const u = this.userOf(p); if (this.so) return; if (p.own > (u ? 4 : .75 + p.sb)) this.botKeeperOut(p); return; }
      if (this.ph === 'dead') return this.go(p, gx + dir * 1.6, clamp(b.z * .12, -S.gw * .3, S.gw * .3), 5, 9);
      const c = this.cross, coming = !o && c && !this.wide() && c.side === -dir && b.vx * -dir > 3 && Math.abs(c.z) < S.gw / 2 + .55 && c.y < S.gh + .5, left = c ? c.t - (this.t - c.at) : 9;
      const du = this.users.find(u => u.team === p.team && u.dive) || this.users.find(u => u.team === p.team), man = p.pen === 'user' || (p.byUser && b.shot && b.shot.set); if (man && b.shot && b.kt < 1.2) { // a person dives for the keeper
        if (du && du.dive && b.kt > -.01) { const v = du.dive; du.dive = null; const dz = v.z - p.z; if (b.shot.set === 'fk') { p.guess = { s: Math.sign(dz) || 1, y: v.y, k: b.kid }; p.re = 0; } else { p.pen = 'done'; if (Math.abs(dz) < .5 && v.y > 0) { p.pen = 'stay'; } else return this.dive(p, dz, v.y, .36, 9.4, true); } } if (p.pen === 'user') { p.wx = p.wz = 0; return; }
      }
      if (p.guess) { // free kick: the person chose a side, the keeper takes his steps and dives when it is time
        const q = p.guess, at = coming && this.crossAt(p.x) || c; if (q.k !== b.kid || !coming) p.guess = null; else { const dz = at.z - p.z, tl = Math.max(.02, at === c ? left : at.t), ok = Math.sign(dz) === q.s || Math.abs(dz) < .45; p.fa = Math.atan2(b.z - p.z, b.x - p.x); if (tl > .37) { p.wx = 0; p.wz = ok ? clamp(dz / Math.max(.1, tl - .22), -5.2, 5.2) : q.s * 3; return; } p.guess = null; return ok ? this.dive(p, dz, at.y, tl, lv.gv * 1.12) : this.dive(p, q.s * 2.2, q.y, .34, 8, true); }
      }
      if (coming && left < 1.7) {
        p.wx = p.wz = 0; p.fa = Math.atan2(b.z - p.z, b.x - p.x); if (p.re > 0) { p.re -= dt; return; } const at = this.crossAt(p.x) || c, tz = at.z + this.gkErr(p), dz = tz - p.z, tl = Math.max(.02, at === c ? left : at.t);
        if (p.pen === 'wrong') { p.pen = 'done'; return this.dive(p, -Math.sign(c.z || 1) * S.gw * .4, .8 + this.rnd(), .4, lv.gv, true); } if (p.pen === 'stay') { if (Math.abs(dz) < .9) return; return; }
        if (at.y > (left > .45 ? 2.3 : 2.62) && left > .3 && Math.abs(gx - p.x) > .7) { const X = gx + dir * .35, dx = X - p.x, dq = c.z - p.z, dd = hyp(dx, dq) || 1, v = Math.min(6.1, dd * 8) * lv.spd; p.wx = dx / dd * v; p.wz = dq / dd * v; return; } if (Math.abs(dz) < .55 && at.y < 2.2) return; const need = (Math.abs(dz) - .75) / tl; if (tl < .3 || need > 4.6 || p.pen) return this.dive(p, dz, at.y, tl, lv.gv * (p.pen === 'right' ? .54 : b.shot && b.shot.set ? .74 : 1)); const sh = b.shot ? (b.shot.set ? 2.6 : 3.1) : 5.4; p.wz = clamp(dz / Math.max(.1, tl * .8), -sh, sh); return;
      }
      p.pen = p.pen && b.shot && b.kt < 1 ? p.pen : null; if (this.so) { p.wx = p.wz = 0; return; }
      if (!o) { // loose ball in the box
        const e = this.eta(p, 2.1, 8), mine = this.inBox(p.team, e.x, e.z), ot = this.T[1 - p.team]; if (mine && e.t < (ot.eta ?? 9) - .05 && e.t < (T.eta ?? 9) + .5) return this.go(p, e.x, e.z, 8.4, .5);
      }
      const bx = b.x + b.vx * .12, bz = b.z + b.vz * .12, dx = bx - gx, d = hyp(dx, bz) || 1; let out = clamp(d * .15, .7, S.n === 4 ? 2.6 : 3.8);
      if (o && o.team !== p.team && d < S.bd * (S.n === 11 ? 1.6 : S.n === 7 ? 1.4 : 1.25)) { const def = this.outfield(p.team).some(q => q.st !== ST.TUMBLE && (q.x - gx) * dir > -1 && hyp(q.x - gx, q.z) < d - .3 && Math.abs((q.x - gx) * bz - q.z * dx) / d < 1.6); if (!def) out = Math.min(d * .62, d - .9); const db = hyp(b.x - p.x, b.z - p.z); if (db < 1.75 && p.cool <= 0 && this.ph === 'play') { p.cool = .9; if (this.rnd() < .4 + p.def * .22 + lv.tac && o.inv <= 0) { this.give(p); b.held = true; this.T[p.team].st.saves++; this.emit('catch', { p }); p.sb = this.rnd() * .5; return; } if (this.rnd() < .2 * this.foulK) return this.foul(p, o, true, .3 + this.rnd() * .3); this.setSt(p, ST.STUMBLE, .55); return; } }
      this.go(p, gx + dx / d * out, clamp(bz / d * out, -S.gw / 2, S.gw / 2), d < S.bd * 2 ? 6.6 : 4.5, 99);
    }
    gkErr(p) { const b = this.ball; if (p.ek !== b.kid) { p.ek = b.kid; p.ev = this.gauss() * .3 * (this.T[p.team].bot ? this.T[p.team].lv.shotErr : 1); } return p.ev; }
    dive(p, dz, y, tl, vmax, full) { const reach = 1.08, need = Math.max(0, Math.abs(dz) - reach), v = full ? Math.min(vmax, Math.max(5, need / Math.max(.14, tl))) : Math.min(vmax, need / Math.max(.1, tl)); this.setSt(p, ST.DIVE, .95); p.sa = Math.sign(dz) || 1; p.vz = p.sa * (Math.abs(dz) < .9 && !full ? Math.abs(dz) / Math.max(.2, tl) : Math.max(2.2, v)); /* a high ball right above him: up, not sideways */ p.vx = 0; p.sb = clamp(y, .3, 2.05); p.sc = Math.max(.14, Math.min(.42, tl)); p.wx = p.wz = 0; p.h = this.T[p.team].dir > 0 ? 0 : Math.PI; this.emit('dive', { p }); }
    botKeeperOut(p) {
      const o = this.passOptions(p, 26, true).filter(q => !q.lob && q.ok > .72 && this.oppDist(p.team, q.x, q.z) > 3.4).sort((a, b) => b.sc - a.sc)[0], b = this.ball, dir = this.T[p.team].dir; if (o && this.rnd() < .72) { this.setSt(p, ST.THROW, .4); const d = Math.max(2, hyp(o.x - b.x, o.z - b.z)), t = (.4 + d * .036) / Math.sqrt(this.g / 14); return this.kick(p, this.arc(b.x, b.y, b.z, o.x, .7, o.z, d / t, 0), { to: o.q, tx: o.x, tz: o.z, lob: true }); }
      const f = this.outfield(p.team).filter(q => q.user < 0 || true).sort((a, c) => c.fx - a.fx), q = f[(this.rnd() * Math.min(3, f.length)) | 0]; if (!q) return; /* he is alone out there: a man who trains by himself */ this.setSt(p, ST.KICK, .5); p.sa = 1; b.y = .8; this.lobTo(p, clamp(q.x + dir * 2, -this.HL + 3, this.HL - 3), q.z, q, .05);
    }
    // A shot that is going out: the keeper sees it and leaves it. (11 v 11; free kicks and penalties keep their own rules.)
    wide() { const b = this.ball, c = this.cross, S = this.S; return S.n === 11 && !!b.shot && !b.shot.set && !b.sup && !!c && (Math.abs(c.z) > S.gw / 2 + .16 || c.y > S.gh + .14); }
    // Does the keeper get a hand on it?
    save(p) {
      const b = this.ball; if (b.owner || (b.kicker === p && b.kt < .5) || b.kid === p.ok || p.st === ST.TUMBLE || p.st === ST.STUN || this.wide()) return false; const dx = Math.abs(b.x - p.x), sp = hyp(b.vx, b.vy, b.vz); if (dx > .62 + sp * DT * .6) return false; const lv = this.T[p.team].lv, user = !this.T[p.team].bot; let d, r = lv.gr + p.reach;
      if (p.st === ST.DIVE) { const k = clamp(p.stt / .16, 0, 1), cy = this.diveY(p), hz = p.z + p.sa * (.3 + .82 * k), hy = lerp(cy, p.sb, .75 * k), t = clamp(((b.z - p.z) * (hz - p.z) + (b.y - cy) * (hy - cy)) / ((hz - p.z) ** 2 + (hy - cy) ** 2 || 1), 0, 1); d = hyp(b.z - lerp(p.z, hz, t), b.y - lerp(cy, hy, t)); r += .03; }
      else { const top = b.shot ? 1.95 : b.y > 1.7 ? 2.3 : 2; d = hyp(b.z - p.z, Math.max(0, b.y - top)); r += .13; if (b.shot && b.y < 1.6) r += .24 * clamp(1.35 - hyp(b.shot.x - p.x, b.shot.z - p.z) / 8, 0, 1); /* he makes himself big in front of a striker */ }
      if (b.shot) { const w = clamp((Math.abs(b.z) / this.S.gw * 2 - .5) / .36, 0, 1); r *= 1 - w * (.46 * clamp((b.y - 1.15) / .8, 0, 1) + .16 * clamp((.75 - b.y) / .35, 0, 1)); } // the corners are hard to reach, above all the top ones
      r *= .55 + .45 * b.tiny; if (d > r + R * .8) return false; p.ok = b.kid; const shot = b.shot && b.shot.p.team !== p.team, fx = b.sup && b.sup.fx, hard = clamp((sp - 15) / 13, 0, 1), edge = d / (r + R * .8);
      const cor = clamp((Math.abs(b.z) / this.S.gw * 2 - .5) / .36, 0, 1); let thru = shot ? .03 + hard * .15 + (edge > .75 ? .12 : 0) + cor * (b.shot.fine || 0) * (b.shot.pen ? .42 : .2) - (p.def - .6) * .2 : 0; if (b.sup) thru += { fire: .5, bowl: .6, bend: .42, swing: .42, ice: .3, flash: .2, float: .2, tiny: .25, vortex: .3, tilt: .18, launch: .4, erupt: .3, hole: .3 }[fx] || .2; if (this.rnd() < thru) { b.vx *= .82; b.vz += this.gauss() * 2; if (fx === 'vortex') b.sp = 0; b.ts = 0; b.la = 0; if (fx === 'fire' || fx === 'bowl') { this.setSt(p, ST.TUMBLE, 1.3); p.vx = Math.sign(b.vx) * 5; p.vy = 4; p.sa = 1; } this.emit('fumble', { p }); return true; }
      const big = shot && (cor > .55 || hard > .6 && edge > .5 || edge > .82) ? 1 : 0; // a save worth a cheer
      if (shot) { this.T[p.team].st.saves++; if (!b.shot.on) { b.shot.on = true; this.T[b.shot.p.team].st.on++; } this.fill(this.T[p.team], .025); }
      if (this.rnd() < (p.st === ST.DIVE ? .62 : .93) - hard * .62 - edge * .1) { this.give(p); b.held = true; p.sb = this.rnd() * .5; if (p.st !== ST.DIVE) this.setSt(p, ST.HOLD, 9); this.emit(shot ? 'save' : 'catch', { p, held: true, big, v: sp }); return true; }
      const dir = this.T[p.team].dir, s = Math.sign(b.z - p.z) || (this.rnd() < .5 ? 1 : -1), was = b.shot; if (was) this.saver = { p, t: this.t }; b.kid++; p.ok = b.kid; b.last = p; b.lt = p.team; b.kicker = p; b.kt = .2; const wide = Math.abs(b.z) > this.S.gw * .27 && this.rnd() < .62; b.vx = wide ? -dir * (1.2 + this.rnd() * 1.6) : dir * (2 + this.rnd() * 5); b.vz = (wide ? Math.sign(b.z) : s) * (wide ? 8 + this.rnd() * 4 : 4 + this.rnd() * 6); b.vy = 1.5 + this.rnd() * 3.5; b.sp = 0; b.shot = null; b.target = null; b.sup = null; b.tiny = 1; b.lob = false; b.pass = false; this.poss = p.team; this.predict(); this.emit(shot ? 'save' : 'catch', { p, held: false, was, big, v: sp, tip: wide }); return true;
    }
    diveY(p) { const t = p.stt, T = p.sc || .3; return t < T ? lerp(.85, Math.max(.45, p.sb - .15), Math.sin(t / T * 1.57)) : Math.max(.28, lerp(Math.max(.45, p.sb - .15), .28, clamp((t - T) / .3, 0, 1) ** 1.6)); }

    /* ---------- bodies ---------- */
    move(p, dt) {
      p.stt += dt; if (p.cool > 0) p.cool -= dt; if (p.inv > 0) p.inv -= dt; if (p.boost > 0) p.boost -= dt; if (p.trickCd > 0) p.trickCd -= dt; if (p.fool > 0) p.fool -= dt; if (p.ghost > 0) p.ghost -= dt; if (p.leap > 0) p.leap -= dt; if (p.ole) this.oleTick(p, dt); p.en = clamp(p.en + (p.user < 0 ? dt * .05 : 0), 0, (.45 + .55 * p.fit) * (this.T[p.team].cold > 0 ? this.T[p.team].cap : 1)); if (p.en < .03) p.tired = true; else if (p.en > .22) p.tired = false;
      const b = this.ball; if (p.act && (p.act.t -= dt) <= 0) this.doAct(p); const drag = k => { const e = Math.exp(-k * dt); p.vx *= e; p.vz *= e; };
      switch (p.st) {
        case ST.SLIDE: this.tackleHits(p); drag(2.1); if (p.stt > p.sdur) this.setSt(p, ST.GETUP, .42); break;
        case ST.POKE: this.tackleHits(p); drag(3); if (p.st === ST.POKE && p.stt > p.sdur) this.setSt(p, ST.RUN); break;
        case ST.TUMBLE: drag(p.y > 0 ? .6 : 3.2); p.y += p.vy * dt; p.vy -= 15 * dt; if (p.y < 0) { p.y = 0; if (p.vy < -3) { p.vy *= -.38; this.emit('thud', { x: p.x, z: p.z }); } else p.vy = 0; } if (p.stt > p.sdur && p.y <= 0) this.setSt(p, ST.GETUP, .45); break;
        case ST.GETUP: drag(7); if (p.stt > p.sdur) this.setSt(p, ST.RUN); break;
        case ST.STUMBLE: drag(3.4); if (p.stt > p.sdur) this.setSt(p, ST.RUN); break;
        case ST.STUN: drag(6); if (p.stt > p.sdur) this.setSt(p, ST.RUN); break;
        case ST.DIVE: if (p.stt > (p.sc || .3)) drag(5.5); if (p.stt > p.sdur) { if (this.owns(p)) this.setSt(p, ST.HOLD, 9); else this.setSt(p, ST.GETUP, .3); } break;
        case ST.TRICK: if (p.stt > p.sdur) this.setSt(p, ST.RUN); break;
        case ST.CROQ: drag(1); if (p.stt > p.sdur) this.setSt(p, ST.RUN); break;
        case ST.DRAG: { const f = p.stt / p.sdur; if (f < .42) drag(15); else { if (!p.dvd) { p.dvd = true; p.vx = Math.cos(p.sb) * 6.9 * p.spd; p.vz = Math.sin(p.sb) * 6.9 * p.spd; } const w = 18 * dt; p.h += clamp(wrap(p.sb - p.h), -w, w); } if (f > 1) this.setSt(p, ST.RUN); break; }
        case ST.FAKE: drag(4.5); if (p.stt > p.sdur) this.setSt(p, ST.RUN); break;
        case ST.BIKE: drag(.7); p.y += p.vy * dt; p.vy -= 12 * dt; if (p.y < 0) { p.y = 0; p.vy = 0; } if (p.stt > p.sdur) { this.setSt(p, ST.LIE, .45); this.emit('thud', { x: p.x, z: p.z }); } break;
        case ST.LIE: p.y = 0; drag(5); if (p.stt > p.sdur) this.setSt(p, ST.GETUP, .42); break;
        case ST.HOLD: drag(8); if (!this.owns(p)) this.setSt(p, ST.RUN); break;
        case ST.WALL: p.vx = p.vz = 0; if (this.ph === 'aim' && p.sa && p.y <= 0 && this.rnd() < dt * 2.4) { p.vy = 1.9; p.y = .001; } /* on their toes: this wall will jump */ if (p.vy || p.y > 0) { p.y += p.vy * dt; p.vy -= 13 * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; } } if (this.ph === 'play' && this.live > .75) this.setSt(p, ST.RUN); break;
        case ST.HEAD: p.y += p.vy * dt; p.vy -= 14 * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; if (p.stt > .2) this.setSt(p, ST.RUN); } drag(1); break;
        case ST.READY: p.vx = p.vz = 0; break;
        case ST.JOY: {
          const at = t => p.stt >= t && p.stt - dt < t, w = p.sa; if ((w === 14 && at(.55)) || (w === 10 && at(.28))) this.emit('lift', { p, k: w }); if ((w === 14 && at(2.55)) || (w === 10 && at(2.28)) || (w === 7 && at(2.3)) || (w === 15 && at(.45))) this.emit('thud', { x: p.x, z: p.z });
          if (w === 12 && (this.ph === 'play' || (p.stt > 1.3 && this.ph !== 'goal' && this.ph !== 'sores' && this.ph !== 'end'))) { this.setSt(p, ST.RUN); break; }
          if (w === 9 && this.lastGoal && this.ph === 'goal') { const h = this.lastGoal.p; if (p === h) { drag(6); break; } const dx = h.x - p.x, dz = h.z - p.z, d = hyp(dx, dz) || 1; if (d < 1.15 || p.stt > 2.3) { const fly = (q, s) => { this.setSt(q, ST.TUMBLE, 1.15); q.vx = dx / d * 3.4 * s; q.vz = dz / d * 3.4 * s; q.vy = 3.6; q.sa = s; }; if (d < 1.6) { if (h.st === ST.JOY) fly(h, 1); fly(p, -1); this.emit('bump', { p }); } else p.sa = 0; } else { p.wx = dx / d * 8.6; p.wz = dz / d * 8.6; this.steer(p, dt, 14); } break; }
        }
        if (p.sa > 3) { if (p.sa === 4) drag(1.15); else drag(5); break; } drag(1.6); if (this.lastGoal || this.ph === 'end') { const a = p.sb + this.t * .7 * p.sa; if (p.sa > 0) { p.wx = Math.cos(a) * 3; p.wz = Math.sin(a) * 3; } else p.wx = p.wz = 0; this.steer(p, dt, 12); } break;
        case ST.SAD: drag(4); break;
        case ST.THROWIN: break;
        default: { if (p.st === ST.KICK || p.st === ST.THROW || p.st === ST.FLICK || p.st === ST.VOLLEY) { if (p.stt > p.sdur) this.setSt(p, ST.RUN); } if (this.ph === 'play' || this.ph === 'dead') this.steer(p, dt, p.st === ST.KICK ? 14 : this.T[p.team].data.style === 'erupt' && !p.gk ? 37 : 34); else { p.wx = p.wz = 0; this.steer(p, dt, 12); } }
      }
      p.x += p.vx * dt; p.z += p.vz * dt; const m = this.S.cage ? .1 : 2.6, X = this.HL + (this.S.cage ? -.1 : 2), Z = this.HW + m - (this.S.cage ? .3 : 0); p.x = clamp(p.x, -X, X); p.z = clamp(p.z, -Z, Z);
      const v = hyp(p.vx, p.vz); if (p.st === ST.RUN || p.st === ST.KICK || p.st === ST.TRICK || p.st === ST.THROW || p.st === ST.FLICK || p.st === ST.FAKE || p.st === ST.SHIELD || p.st === ST.VOLLEY) { p.ph += v * dt * 1.75; let t = null; if (v > .7 && !(p.fa != null && v < 4.6)) t = Math.atan2(p.vz, p.vx); else if (p.fa != null) t = p.fa; if (t != null && !(p.st === ST.KICK && p.stt < .2)) { const w = (p.gk ? 9 : 13) * dt; p.h += clamp(wrap(t - p.h), -w, w); } }
      else if (p.st === ST.JOY) p.ph += v * dt * 1.75;
    }
    steer(p, dt, acc) { let ax = p.wx - p.vx, az = p.wz - p.vz; const m = hyp(ax, az), l = acc * (this.ice ? .5 : 1) * dt; if (m > l) { ax *= l / m; az *= l / m; } p.vx += ax; p.vz += az; }
    collide() {
      const P = this.P; for (let i = 0; i < P.length; i++) { const a = P[i]; if (a.off || a.st === ST.TUMBLE || a.st === ST.DIVE) continue; for (let j = i + 1; j < P.length; j++) { const c = P[j]; if (c.off || c.st === ST.TUMBLE || c.st === ST.DIVE) continue; if ((a.ghost > 0 || c.ghost > 0) && a.team !== c.team) continue; const dx = c.x - a.x, dz = c.z - a.z, d2 = dx * dx + dz * dz; if (d2 > .7 || d2 < 1e-6) continue; const d = Math.sqrt(d2), r = a.st === ST.WALL && c.st === ST.WALL ? .7 : .84, o = (r - d) * .5; if (o <= 0) continue; const nx = dx / d * o, nz = dz / d * o, fa = a.st === ST.WALL || a.st === ST.READY ? 0 : 1, fc = c.st === ST.WALL || c.st === ST.READY ? 0 : 1; a.x -= nx * fa; a.z -= nz * fa; c.x += nx * fc; c.z += nz * fc; } }
    }

    /* ---------- the ball ---------- */
    ballTick(dt) {
      const b = this.ball, o = b.owner; b.kt += dt; const px = b.x, py = b.y, pz = b.z;
      if (this.ph === 'dead' || this.ph === 'aim' || this.ph === 'runup' || this.ph === 'kickoff') { b.roll = 0; return; }
      if (o) {
        const v = hyp(o.vx, o.vz), c = Math.cos(o.h), s = Math.sin(o.h); let tx, tz, ty = R, k = 1 - Math.exp(-(o.own < .2 && !b.held ? 11 : 17) * dt); /* the first touch takes the pace off instead of catching it dead */
        if (b.held) { if (o.st === ST.DIVE) { tx = o.x + c * .3; tz = o.z + o.sa * .95; ty = Math.max(.3, this.diveY(o)); } else { tx = o.x + c * .46; tz = o.z + s * .46; ty = 1.12; } k = 1 - Math.exp(-22 * dt); }
        else { let l = .56 + (v > 6.7 ? .3 + .3 * Math.sin(o.ph * 1.0) : .1 * Math.sin(o.ph)); if (o.st === ST.TRICK) { const a = o.stt / o.sdur * TAU * o.sa; tx = o.x + Math.cos(o.h + a) * .5; tz = o.z + Math.sin(o.h + a) * .5; k = 1; }
          else if (o.st === ST.CROQ) { const q = lerp(-.36, .5, Math.min(1, o.stt / o.sdur * 1.35)) * o.sa; tx = o.x + c * .42 - s * q; tz = o.z + s * .42 + c * q; k = 1 - Math.exp(-46 * dt); }
          else if (o.st === ST.DRAG) { const f = o.stt / o.sdur, q = f < .42 ? lerp(.58, -.4, f / .42) : 0; tx = o.x + (f < .42 ? Math.cos(o.sc) * q : Math.cos(o.sb) * .55); tz = o.z + (f < .42 ? Math.sin(o.sc) * q : Math.sin(o.sb) * .55); k = 1 - Math.exp(-34 * dt); }
          else { tx = o.x + c * l; tz = o.z + s * l; } }
        b.x += (tx - b.x) * k + o.vx * dt * (1 - k); b.z += (tz - b.z) * k + o.vz * dt * (1 - k); b.y += (ty - b.y) * (b.held ? k : Math.min(1, dt * 14)); b.vx = (b.x - px) / dt; b.vz = (b.z - pz) / dt; b.vy = 0;
        if (this.ph === 'play' && !b.held) { this.bounds(b, true); if (o.st === ST.TUMBLE || o.st === ST.STUN) { b.owner = null; } }
        return;
      }
      this.fly(b, dt, true); if (b.net) return this.inNet(b); if (this.ph !== 'play') { this.bounds(b, true); return; }
      this.posts(b, px, py, pz); if (this.goalCheck(b, px, py, pz)) return; this.bounds(b, true); if (this.ph !== 'play') return; this.touches(b, dt);
    }
    inNet(b) { const s = Math.sign(b.x), back = this.HL + 1.75, hw = this.S.gw / 2 - .15; if (Math.abs(b.x) > back) { b.x = s * back; if (Math.abs(b.vx) > 3 && !b.hitNet) { b.hitNet = 1; this.emit('net', { v: Math.abs(b.vx), y: b.y, z: b.z, side: s }); } b.vx *= -.12; b.vz *= .4; } if (Math.abs(b.x) < this.HL + .3 && b.vx * s < 0) b.vx = 0; if (Math.abs(b.z) > hw) { b.z = Math.sign(b.z) * hw; b.vz *= -.2; } if (b.y > this.S.gh - .2 && b.vy > 0) b.vy *= -.2; b.vx *= .985; b.vz *= .985; }
    posts(b, px, py, pz) {
      const S = this.S, hw = S.gw / 2, gx = this.HL, ax = Math.abs(b.x); if (ax < gx - 1.2 || ax > gx + .8) return; const s = Math.sign(b.x), rr = R + .1;
      for (const z of [-hw, hw]) { const dx = b.x - s * gx, dz = b.z - z, d = hyp(dx, dz); if (d < rr && b.y < S.gh + .1) { const nx = dx / (d || 1), nz = dz / (d || 1), v = b.vx * nx + b.vz * nz; if (v < 0) { b.vx -= 1.62 * v * nx; b.vz -= 1.62 * v * nz; b.x = s * gx + nx * rr; b.z = z + nz * rr; b.sp = 0; b.kid++; this.emit('post', { v: -v }); this.predict(); } } }
      if (Math.abs(b.z) < hw + .1) { const dx = b.x - s * gx, dy = b.y - S.gh, d = hyp(dx, dy); if (d < rr) { const nx = dx / (d || 1), ny = dy / (d || 1), v = b.vx * nx + b.vy * ny; if (v < 0) { b.vx -= 1.6 * v * nx; b.vy -= 1.6 * v * ny; b.x = s * gx + nx * rr; b.y = S.gh + ny * rr; b.sp = 0; b.kid++; this.emit('post', { v: -v }); this.predict(); } } }
    }
    // An offside attacker right in front of the keeper, between him and the shot: the goal does not count.
    offView(att) { const b = this.ball, s = b.shot; if (b.offT !== att || !s) return null; const g = this.gk(1 - att); return this.T[att].pl.find(q => q.offs && !q.off && q !== s.p && hyp(q.x - g.x, q.z - g.z) < 1.7 && (() => { const dx = g.x - s.x, dz = g.z - s.z, l = hyp(dx, dz) || 1, t = ((q.x - s.x) * dx + (q.z - s.z) * dz) / l; return t > 0 && t < l + .1 && Math.abs((q.x - s.x) * -dz + (q.z - s.z) * dx) / l < .8; })()) || null; }
    goalCheck(b, px, py, pz) { const S = this.S, line = this.HL + R * .8, a = Math.abs(b.x); if (a < line || Math.abs(px) >= line + .6) return false; const f = clamp((line - Math.abs(px)) / (a - Math.abs(px) || 1), 0, 1), z = lerp(pz, b.z, f), y = lerp(py, b.y, f); if (Math.abs(z) < S.gw / 2 - .02 && y < S.gh) { b.hitNet = 0; const w = this.offView(b.x > 0 === this.T[0].dir > 0 ? 0 : 1); if (w && this.offCall(w)) return true; this.scored(Math.sign(b.x)); return true; } return false; }
    // Lines and walls. With real=false it only keeps the forecast inside a cage.
    bounds(b, real) {
      const S = this.S, HL = this.HL, HW = this.HW;
      if (S.cage) { const mouth = Math.abs(b.z) < S.gw / 2 && b.y < S.gh; if (Math.abs(b.z) > HW - R) { const s = Math.sign(b.z); b.z = s * (HW - R); if (b.vz * s > 0) { if (real && !b.owner) this.emit('wall', { v: Math.abs(b.vz), y: b.y, side: 'z' }); b.vz *= -.7; b.vx *= .92; b.sp = 0; if (real && !b.owner) this.predT = -9; } } if (Math.abs(b.x) > HL - R && !mouth) { const s = Math.sign(b.x); if (Math.abs(b.x) < HL + 1) { b.x = s * (HL - R); if (b.vx * s > 0) { if (real && !b.owner) { this.emit('wall', { v: Math.abs(b.vx), y: b.y, side: 'x' }); if (b.shot) b.shot = null; } b.vx *= -.62; b.vz *= .92; b.sp = 0; if (real && !b.owner) this.predT = -9; } } } return; }
      if (!real || this.ph !== 'play') return;
      if (Math.abs(b.z) > HW + R) { if (this.so) return this.soEnd(false); const t = 1 - b.lt; this.out('throwin', t, clamp(b.x, -HL + 1, HL - 1), Math.sign(b.z) * HW, false); }
      else if (Math.abs(b.x) > HL + R) { if (this.so) return this.soEnd(false); const s = Math.sign(b.x), att = s > 0 ? 0 : 1; if (b.shot && b.kt < 2.5) this.emit('miss_goal', { u: b.shot.u, why: b.shot.why, near: Math.abs(b.z) < S.gw / 2 + 1.6 && b.y < S.gh + 1.6 }); if (b.lt === att) this.out('goalkick', 1 - att, s * (HL - (S.ga ? S.ga[0] : S.bd * .45)), (b.z > 0 ? 1 : -1) * S.gw * .35, true); else this.out('corner', att, s * (HL - .35), (b.z > 0 ? 1 : -1) * (HW - .35), true); }
    }
    out(type, team, x, z, cut) { if (this.ph !== 'play') return; if (this.adv && this.advBack()) return; if (!this.mayTake(type)) { this.next = null; return this.halfEnd(); } this.again(); this.next = { type, team, x, z, cut }; this.ph = 'out'; this.pt = 0; this.wiped = false; const b = this.ball; if (b.owner) b.owner = null; b.shot = null; this.poss = team; this.emit('out', { type, team }); }
    touches(b, dt) {
      const near = []; for (const p of this.P) { if (p.off) continue; if (p === b.kicker && b.kt < .34) continue; const d = hyp(p.x - b.x, p.z - b.z); if (d < 1.6) near.push([d, p]); } if (!near.length) return; near.sort((a, c) => a[0] - c[0]); const v = hyp(b.vx, b.vz);
      for (const [d, p] of near) {
        if (this.isOff(p) && p.user < 0 && b.target !== p && p.st !== ST.BIKE) continue; // offside, and not his ball: he lets it run
        if (p.gk && this.inBox(p.team, p.x, p.z) && (b.lt !== p.team || b.shot || !b.pass)) { if (this.save(p)) return; if (b.shot) continue; }
        if (p.st === ST.TUMBLE || p.st === ST.GETUP || p.st === ST.STUN || p.st === ST.DIVE) continue; const top = p.y + (p.st === ST.WALL ? 2.08 : 1.95);
        if (p.st === ST.SLIDE || p.st === ST.POKE) continue; // handled by tackleHits
        // in the way of a hard ball
        if (b.shot && b.shot.p !== p && p.team === b.shot.p.team) continue; /* my own team gets out of the way */ if (b.shot && b.shot.p !== p && b.kt > .03) { if (d < (p.st === ST.WALL ? .5 : .52) && b.y < top && b.y + R > p.y + .04) { if (b.sup && (b.sup.fx === 'bowl' || b.sup.fx === 'fire')) { this.setSt(p, ST.TUMBLE, 1.3); p.vx = b.vx * .3; p.vz = b.vz * .3; p.vy = 5; p.sa = 1; b.vx *= .93; b.vz *= .93; this.emit('bowl', { p }); continue; } if (p.ok !== b.kid) { p.ok = b.kid; if (p.st === ST.WALL || this.rnd() < .7) { this.emit('block', { p, v }); b.kid++; b.last = p; b.lt = p.team; b.kicker = p; b.kt = .15; const n = Math.atan2(b.z - p.z, b.x - p.x) + this.gauss() * .8; b.vx = Math.cos(n) * v * .36; b.vz = Math.sin(n) * v * .36; b.vy = 2 + this.rnd() * 3; b.sp = 0; b.shot = null; b.sup = null; b.tiny = 1; b.lob = false; this.predict(); return; } } } continue; }
        if (b.y > 1.32 || p.st === ST.BIKE) { if (b.y < 2.75 && b.y > .7 && d < (p.st === ST.BIKE ? 1.15 : .95) && b.kt > .2 && this.header(p, d)) return; continue; }
        if (this.busy(p) || p.st === ST.WALL || p.fool > .12) continue; const reach = p.user >= 0 || b.target === p ? .92 : .8; if (d > reach) continue;
        if (b.kt < .12 && p.team === b.lt) continue;
        if (b.target && b.target !== p && p.team !== b.lt) { if (p.ok !== b.kid) { p.ok = b.kid; p.okv = this.rnd() < clamp(1.12 - v * .032 + (p.def - .6) * .4, .3, .97) * (p.user >= 0 ? 1.1 : .55 + .45 * this.T[p.team].lv.wit); } if (!p.okv) continue; }
        if (b.target && b.target !== p && p.team === b.lt && b.target.user >= 0 && hyp(b.target.x - b.x, b.target.z - b.z) < 6 && p.user < 0) continue; // leave it for the person it was meant for
        if (this.offCall(p)) return;
        const rv = hyp(b.vx - p.vx, b.vz - p.vz), max = 17 + 7 * p.tec + (b.target === p ? (b.lob ? 12 : 7) : 0); if (rv > max) { b.kid++; b.last = p; b.lt = p.team; b.kicker = p; b.kt = .12; const a = Math.atan2(b.vz, b.vx) + Math.PI + this.gauss() * 1.2; b.vx = Math.cos(a) * rv * .28; b.vz = Math.sin(a) * rv * .28; b.vy = 1.5; b.shot = null; b.pass = false; b.target = null; this.predict(); return; }
        const u = this.userOf(p), first = u && u.buf; const from = b.lt, hb = b.y; this.give(p); this.emit('touch', { p });
        if (first) { const q = u.buf; u.buf = null; if (q.k === 'b') { const air = hb > .55 ? 'volley' : ''; b.owner = p; this.setSt(p, air ? ST.VOLLEY : ST.KICK, .5); p.sa = 1; if (air) this.emit('volley', { p }); this.humanShot(p, q.ang, q.h, { sup: q.sup, kind: q.kind, side: q.side, air, pt: q.pt, lead: q.at == null ? null : this.t - q.at }); } else if (q.k === 'y') this.skill(p, 'flick', q.ang); else { this.setSt(p, ST.KICK, .38); p.sa = .6; this.humanPass(p, q.ang ?? p.h, q.h, q.k === 'c', false, q.A); } }
        else if (p.user < 0 && !p.gk && from === p.team) { const sv = this.shotValue(p); if (sv > .62 && this.rnd() < .35) { const s = this.botShot(p, true); this.setSt(p, ST.KICK, .5); p.sa = 1; if (s.sup) this.superShot(p, s.tz, s.sup); else this.shootAt(p, s.tz, s.ty, s.v, s.sp, {}); } }
        return;
      }
    }
    header(p, d) {
      const b = this.ball, u = this.userOf(p), T = this.T[p.team], S = this.S, over = p.st === ST.BIKE; if ((this.busy(p) && !over) || p.st === ST.HEAD || p.st === ST.VOLLEY || p.ok === b.kid) return false;
      if (over) { if (this.offCall(p)) return true; p.ok = b.kid; const q = u && u.buf; if (u) u.buf = null; if (q) this.humanShot(p, q.ang, q.h, { air: 'bike', pt: q.pt, sup: q.sup }); else { const s = this.botShot(p, true, false); this.shootAt(p, s.tz, Math.max(.5, s.ty), 20 + this.rnd() * 5, 0, { late: .12 }); } this.emit('bike', { p }); return true; }
      if (S.n === 11 && u && !u.buf && u.chgK === 'b') { u.buf = { k: 'b', ang: u.stick, h: clamp(u.chg, .3, .8), t: .8 }; u.chgK = ''; u.chg = 0; } /* still holding Shoot when the ball is there: he heads it now */
      const near = this.u(p.team, p.x) > this.HL - S.bd * 1.15 && Math.abs(p.z) < S.bw * .42, own = this.inBox(p.team, p.x, p.z), wants = u ? u.buf && u.buf.k !== 'a' && u.buf.k !== 'y' : near || own || p.leap > 0; if (!wants) { if (!u) return false; if (!(own && b.lt !== p.team)) return false; }
      if (u && u.buf && u.buf.k === 'b' && b.y < 1.5 && hyp(this.goalX(p.team) - p.x, p.z) < S.fk * .85) return false; // a moment later it is low enough to volley
      if (this.offCall(p)) return true;
      p.ok = b.kid; if (this.rnd() > .9 - d * .25) return false; this.setSt(p, ST.HEAD, .5); p.vy = Math.max(1.5, (b.y - 1.55) * 3.4); p.y = clamp(b.y - 1.75, 0, .7);
      if (near && (!u || (u.buf && u.buf.k === 'b'))) { if (u) { const q = u.buf; u.buf = null; b.owner = null; this.humanShot(p, q.ang, Math.min(.8, q.h), { air: 'head', sup: q.sup }); } else { const s = this.botShot(p, true, false), pr = S.n === 11 ? clamp(2.6 - this.oppDist(p.team, p.x, p.z), 0, 1.8) : 0; /* a defender next to him: the header is not so exact */ this.shootAt(p, s.tz * .9 + (pr ? this.gauss() * pr * 1.3 : 0), Math.max(.3, s.ty * .7 + (pr ? Math.abs(this.gauss()) * pr * .7 : 0)), 12 + this.rnd() * 4, 0, {}); } this.emit('head', { p }); return true; }
      if (u) u.buf = null; const a = own ? Math.atan2(p.z * .8 + this.gauss() * 6, T.dir * 10) : Math.atan2(this.gauss() * 4, T.dir * 8), v = 11 + this.rnd() * 4; this.kick(p, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 5 }, {}); this.emit('head', { p }); return true;
    }
    // Back to goal and a high ball coming down: the player throws himself into a bicycle kick just before it arrives.
    tryBike(p) {
      const b = this.ball; if (b.owner || b.kicker === p && b.kt < .3 || this.busy(p) || p.st === ST.HEAD || this.moving(p)) return false; const gx = this.goalX(p.team), d = hyp(gx - p.x, p.z); if (d > this.S.fk * .72 || Math.cos(p.h - Math.atan2(-p.z, gx - p.x)) > -.1) return false;
      const e = this.eta(p, 2.5); if (e.t > .24 || e.t < .1 || e.y < 1.15 || hyp(e.x - p.x, e.z - p.z) > .8) return false; this.setSt(p, ST.BIKE, .66); p.vy = 3.7; p.y = .01; p.sa = 1; return true;
    }
  }
  const S11 = m => m.S.n === 11, S4 = m => m.S.n === 4, GOOD = .13, READ = .05; // GOOD: width of the yellow part. READ: a keeper sees a wind-up coming

  G.PXI = Object.assign(D, { Match, ST, DT, BALL_R: R });
  if (typeof module !== 'undefined') module.exports = G.PXI;
})(typeof window !== 'undefined' ? window : globalThis);

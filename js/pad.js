/* PLANET XI - controllers. Real gamepads, and phones that open the same page and become a gamepad for the big screen.
   Both end up pressing the same buttons as thumbs and keys do. */
(function (G) {
  'use strict';
  const K = ['a', 'b', 'c', 'y'], hyp = Math.hypot, num = (v, a, b) => { v = +v || 0; return v < a ? a : v > b ? b : v; };
  const GLYPH = { ps: { a: '✕', b: '○', c: '□', y: '△', run: 'R2', s: 'R3', l2: 'L2' }, xb: { a: 'A', b: 'B', c: 'X', y: 'Y', run: 'RT', s: 'RS', l2: 'LT' } };

  class Devices {
    // api: menu() true while a menu is open, nav(x, y), ok(), back(), start(), any() returns true if the press was used up, info() what phones should show
    constructor(pads, api) { this.pads = pads; this.api = api; this.list = []; this.room = null; this.blocked = false; this.n = 1; this.sent = ''; this.sentT = 0; this.pg = 0; this.pgT = 0; this.born = Date.now(); this.link = null; this.out = ''; this.bz = 0; this.bms = 0; this.changed = () => {}; this.join(); }
    async join() { try { const c = G.claude; if (!c || !c.use) return; const r = await c.use('room'); if (!r) return; this.room = r; this.changed(); } catch (e) { /* the game works alone */ } }
    // Who drives which player, for n people. Every controller keeps its place; the keyboard takes what is left (two layouts if two places are free).
    assign(n = this.n) {
      this.n = n; const L = this.list, was = L.map(d => d.seat), used = new Set(); if (n < 2) { for (const d of L) this.seat(d, 0); this.pads.kb = [[0, 0]]; }
      else { const rest = []; for (const d of L) if (d.slot < n && !used.has(d.slot)) { used.add(d.slot); this.seat(d, d.slot); } else rest.push(d); for (const d of rest) { let k = 0; while (used.has(k)) k++; if (k < n) used.add(k); this.seat(d, k < n ? k : -1); }
        const free = [...Array(n).keys()].filter(k => !used.has(k)); this.pads.kb = free.length > 1 ? [[free[0], 1], [free[1], 2]] : free.map(k => [k, 0]); }
      this.pads.dev = [0, 1, 2, 3].map(i => L.find(q => q.seat === i) || null); this.pads.label(); return was;
    }
    seat(d, k) { if (d.seat !== k) { this.neutral(d); d.seat = k; } }
    // The next place for a controller; whoever sits there changes with it.
    move(d) { const n = this.n > 1 ? this.n : 4, from = this.n > 1 && d.seat >= 0 ? d.seat : d.slot, to = (from + 1) % n, o = this.list.find(q => q !== d && (this.n > 1 ? q.seat : q.slot) === to); if (o) o.slot = from; d.slot = to; this.assign(); }
    // The people who have nothing to play with yet.
    missing() { return [...Array(this.n).keys()].filter(k => !this.pads.dev[k] && !this.pads.kb.some(q => q[0] === k)); }
    add(d) { this.list.push(Object.assign({ x: 0, y: 0, m: 0, run: false, was: {}, seen: {}, lag: 0, rt: [], nav: 0, navT: 0, rs: false, seat: 0, slot: [0, 1, 2, 3].find(k => !this.list.some(q => q.slot === k)) ?? 9 }, d)); this.assign(); this.changed(this.list[this.list.length - 1]); return this.list[this.list.length - 1]; }
    drop(d) { this.neutral(d); this.list = this.list.filter(q => q !== d); this.assign(); this.changed(d, true); }
    neutral(d) { d.x = d.y = d.m = 0; d.run = false; const o = this.pads.u[d.seat]; if (!o) return; o.kd = ''; o.rx = o.sx = o.sy = 0; for (const k of K) if (o.btn[k].src === d) { o.btn[k].d = false; o.btn[k].src = null; o.btn[k].el.classList.remove('on', 'far'); } }
    down(d, k, key) { const o = this.pads.u[d.seat]; if (!o) return; const b = o.btn[k]; this.pads.press(b, key); b.src = d; }
    up(d, k) { const o = this.pads.u[d.seat], b = o && o.btn[k]; if (b && b.src === d) { this.pads.lift(b); b.src = null; } }
    // Stick in a menu: one step, then repeats while it is held.
    menuStick(d, now) { const x = Math.abs(d.x) > .55 ? Math.sign(d.x) : 0, y = !x && Math.abs(d.y) > .55 ? Math.sign(d.y) : 0, k = x * 3 + y; if (!k) { d.nav = 0; return; } if (k !== d.nav || now > d.navT) { d.navT = now + (k !== d.nav ? 380 : 130); d.nav = k; this.api.nav(x, y); } }
    poll(now) {
      let L = []; try { L = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(g => g && g.connected && g.buttons.length > 9); } catch (e) { this.blocked = true; }
      for (const d of this.list.filter(q => q.type === 'pad' && !L.some(g => g.index === q.gi))) this.drop(d);
      for (const g of L) {
        const B = i => !!g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > .4), A = i => g.axes[i] || 0; let d = this.list.find(q => q.type === 'pad' && q.gi === g.index);
        if (!d) { if (!g.buttons.some(b => b.pressed)) continue; const ps = /054c|dualsense|dualshock|playstation|wireless controller/i.test(g.id) && !/xbox/i.test(g.id); d = this.add({ type: 'pad', gi: g.index, fam: ps ? 'ps' : 'xb', name: ps ? 'PlayStation controller' : /xbox|xinput|045e/i.test(g.id) ? 'Xbox controller' : 'Controller' }); for (const k of K) d.was[k] = true; d.was.st = true; }
        let x = A(0), y = A(1), m = hyp(x, y); if (m < .2) x = y = m = 0; else { const q = Math.min(1, (m - .2) / .72) / m; x *= q; y *= q; m = Math.min(1, hyp(x, y)); }
        const px = (B(15) ? 1 : 0) - (B(14) ? 1 : 0), py = (B(13) ? 1 : 0) - (B(12) ? 1 : 0); if (px || py) { const q = hyp(px, py); x = px / q; y = py / q; m = 1; } d.x = x; d.y = y; d.m = m; d.run = B(7) || B(10); d.gp = g;
        const U = this.pads.u[d.seat], T = B(3) && !d.t3; d.t3 = B(3); if (!B(3)) d.tk = false; else if (T && !this.api.menu() && U && U.words.startsWith('att') && !U.btn.b.d) d.tk = true; /* the top button: through ball with the ball, a fake while Shoot is held, Press without the ball */
        const n = { a: B(0), b: B(1), c: B(2), y: B(3) && !d.tk || B(6), sw: B(4), st: B(9), sp: B(11) || B(8), r1: B(5) }, w = d.was; d.was = n;
        if (n.r1 && !w.r1 && !this.api.menu() && this.api.skip && this.api.skip()) continue;
        if (this.api.menu()) { this.neutralButtons(d); this.menuStick(d, now); if (n.a && !w.a) this.api.ok(); if (n.b && !w.b) this.api.back(); if (n.st && !w.st) this.api.start(); if (this.api.tab && (n.sw && !w.sw || n.r1 && !w.r1)) this.api.tab(n.r1 && !w.r1 ? 1 : -1); continue; }
        if (n.st && !w.st) { this.api.start(); continue; } if (K.some(k => n[k] && !w[k]) && this.api.any()) { for (const k of K) d.was[k] = true; continue; }
        if (T && d.tk && this.api.any()) continue; const o = this.pads.u[d.seat]; if (!o) continue; if (T && d.tk) this.pads.through(o); for (const k of K) { if (n[k] && !w[k]) this.down(d, k, true); else if (!n[k] && w[k]) this.up(d, k); }
        if (n.sp && !w.sp) this.pads.star(o); const def = o.words.startsWith('def'); if (n.sw && !w.sw && def) { this.down(d, 'a', true); this.up(d, 'a'); } if (n.sw && !w.sw && o.words.startsWith('att')) o.swp = true; o.kd = B(5) ? 'curl' : n.sw && !def ? 'chip' : '';
        const rx = A(2), ry = A(3), r = hyp(rx, ry), k = def ? 'a' : 'y', b = o.btn[k]; o.rx = Math.abs(rx) > .25 ? rx : 0; o.sx = rx; o.sy = ry; if (r > .66 && !d.rs && !b.d) { d.rs = k; b.src = d; b.d = b.far = b.f = true; b.key = false; b.t0 = now; b.dx = rx / r * o.R * 1.2; b.dy = ry / r * o.R * 1.2; } else if (d.rs && r < .35) { const q = o.btn[d.rs]; d.rs = false; if (q.src === d) { q.d = false; q.src = null; } }
      }
      this.phones(now);
    }
    neutralButtons(d) { const o = this.pads.u[d.seat]; if (o) for (const k of K) if (o.btn[k].src === d) { o.btn[k].d = false; o.btn[k].src = null; o.btn[k].el.classList.remove('on', 'far'); } }

    /* ---------- the big screen: phones that steer it ---------- */
    phones(now) {
      const r = this.room; if (!r || this.pads.touch) return; const P = r.connected() ? r.peers() : [], me = P.find(p => p.sameTab); let mine = null; if (me) mine = me.peer;
      for (const d of this.list.filter(q => q.type === 'phone' && !P.some(p => p.peer === q.peer && p.presence.pad && p.presence.to === mine))) { if (!d.gone) d.gone = now; this.neutral(d); if (now - d.gone > 2500) this.drop(d); }
      for (const p of P) {
        const s = p.presence; if (!s.pad || s.to !== mine || p.sameTab || !mine) continue; let d = this.list.find(q => q.peer === p.peer); if (!d) { if (this.list.length > 3) continue; d = this.add({ type: 'phone', peer: p.peer, name: 'Phone' }); for (const k of K) d.seen[k] = [this.arr(s, k)[0], this.arr(s, k)[1]]; d.pc = s.pc; d.z = num(s.z, 0, 1e9); } d.gone = 0;
        if (s.po === this.pg && d.pgSeen !== this.pg && this.pg) { d.pgSeen = this.pg; d.rt.push(now - this.pgT); if (d.rt.length > 7) d.rt.shift(); d.lag = Math.min(.2, [...d.rt].sort((a, b) => a - b)[d.rt.length >> 1] / 2000); }
        if (d.ref !== s) { d.ref = s; const st = Array.isArray(s.s) ? s.s : []; d.x = num(st[0], -1, 1); d.y = num(st[1], -1, 1); d.m = Math.min(1, hyp(d.x, d.y)); d.run = !!st[2];
          const menu = this.api.menu(), o = this.pads.u[d.seat]; if (s.pc !== d.pc) { d.pc = s.pc; this.api.start(); } const z = num(s.z, 0, 1e9); if (z !== d.z) { d.z = z; if (!menu && o) this.pads.star(o); }
          for (const k of ['y', 'a', 'b', 'c']) {
            const v = this.arr(s, k), q = d.seen[k] || [0, 0], fresh = v[0] !== q[0], let_ = v[1] !== q[1]; d.seen[k] = [v[0], v[1]]; if (menu) { if (fresh) { if (k === 'a') this.api.ok(); if (k === 'b') this.api.back(); } continue; }
            if (fresh && this.api.any()) continue; if (!o) continue; const b = o.btn[k]; if (fresh) this.down(d, k, false); if (b.src !== d) continue;
            b.dx = num(v[4], -4, 4) * o.R; b.dy = num(v[5], -4, 4) * o.R; if (v[3] && !b.far) b.far = b.f = true;
            if (!v[2]) { if (let_ || fresh) { this.pads.lift(b); b.t = !!v[6]; } else { b.d = b.r = b.t = false; b.el.classList.remove('on', 'far'); } b.src = null; }
          } }
        if (this.api.menu()) this.menuStick(d, now);
      }
      if (now - this.pgT > 1000 && this.list.some(d => d.type === 'phone')) { this.pg++; this.pgT = now; }
      if (now - this.sentT > 45) { const I = this.api.info(), p = {}; for (const d of this.list) if (d.type === 'phone') p[d.peer] = [d.seat, I.menu ? 'menu' : I.words[d.seat] || 'none', this.n > 1 ? 1 : 0]; const o = { h: this.born, on: document.hidden ? 0 : 1, p, sc: I.score, pg: this.pg, bz: this.bz, bms: this.bms }, k = JSON.stringify(o); if (k !== this.sent) { this.sent = k; this.sentT = now; r.presence(o).catch(() => {}); } }
    }
    arr(s, k) { return Array.isArray(s[k]) ? s[k] : [0, 0, 0, 0, 0, 0, 0]; }
    buzz(ms) { const t = Array.isArray(ms) ? ms.reduce((a, b) => a + b, 0) : ms; this.bz++; this.bms = t; for (const d of this.list) if (d.type === 'pad' && d.gp && d.gp.vibrationActuator) try { const q = d.gp.vibrationActuator.playEffect('dual-rumble', { duration: Math.min(600, t + 40), strongMagnitude: t > 90 ? .9 : .25, weakMagnitude: t > 90 ? .7 : .5 }); if (q && q.catch) q.catch(() => {}); } catch (e) { /* no motors */ } }

    /* ---------- the phone: a gamepad for the big screen ---------- */
    // The newest visible big screen, or null.
    host() { const r = this.room; if (!r || !r.connected()) return null; let b = null; for (const p of r.peers()) if (!p.sameTab && p.presence.h && p.presence.on && (!b || p.presence.h > b.presence.h)) b = p; return b; }
    connect(p) { this.link = p.peer; this.out = ''; this.pc = 0; this.lost = 0; this.hbz = p.presence.bz; }
    leave() { this.link = null; if (this.room) this.room.presence({ pad: null, to: null, s: null, a: null, b: null, c: null, y: null, z: null, po: null, pc: null }).catch(() => {}); }
    // Sends the thumbs, returns what the big screen says: { seat, set, two, score } or null when it is gone.
    send(quiet) {
      const r = this.room, p = r && r.peers().find(q => q.peer === this.link), h = p && p.presence.h ? p.presence : null, o = this.pads.u[0]; if (o && r) {
        const x = quiet ? 0 : o.dx / (o.J * .9), y = quiet ? 0 : o.dy / (o.J * .9), l = Math.max(1, hyp(x, y)), f = v => Math.round(v * 50) / 50, m = { pad: 1, to: this.link, s: [f(x / l), f(y / l), !quiet && hyp(o.dx, o.dy) > o.J * .86 ? 1 : 0], po: h ? num(h.pg, 0, 1e9) : 0, pc: this.pc, z: o.sb.n }; for (const k of K) { const b = o.btn[k]; m[k] = [b.n || 0, b.m || 0, b.d && !quiet ? 1 : 0, b.far ? 1 : 0, f(b.dx / o.R), f(b.dy / o.R), b.lt ? 1 : 0]; }
        const s = JSON.stringify(m); if (s !== this.out) { this.out = s; r.presence(m).catch(() => {}); }
      }
      if (!h || !r.connected()) return null; const q = h.p && Array.isArray(h.p[this.link && this.me()]) ? h.p[this.me()] : null; if (h.bz !== this.hbz) { this.hbz = h.bz; try { navigator.vibrate && navigator.vibrate(num(h.bms, 0, 400)); } catch (e) { /* optional */ } }
      return { seat: q ? num(q[0], -1, 3) : 0, set: q ? String(q[1]) : 'none', two: !!(q && q[2]), ready: !!q, score: String(h.sc || '').slice(0, 24) };
    }
    me() { const p = this.room.peers().find(q => q.sameTab); return p ? p.peer : ''; }
  }
  G.Devices = Devices; G.GLYPH = GLYPH;
})(window);

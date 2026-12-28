/* PLANET XI - thumbs and keys. Turns touches into one stick and four buttons per person, and collects swipes for free kicks.
   Everything works in stage pixels, so it does not matter whether the phone picture is turned. */
(function (G) {
  'use strict';
  const K = ['a', 'b', 'c', 'y'], clamp = (v, a, b) => (v < a ? a : v > b ? b : v), hyp = Math.hypot;
  // Keyboard layouts: one person, then the left and the right person when two share the keyboard. The person can change them.
  const LAY = [{ up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD', run: 'Space', a: 'KeyJ', b: 'KeyK', c: 'KeyL', y: 'KeyI' }, { up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD', run: 'ShiftLeft', a: 'KeyF', b: 'KeyG', c: 'KeyH', y: 'KeyT' }, { up: 'ArrowUp', left: 'ArrowLeft', down: 'ArrowDown', right: 'ArrowRight', run: 'ShiftRight', a: 'KeyK', b: 'KeyL', c: 'Semicolon', y: 'KeyO' }];
  /* Separate keys: a key for every action, so Pass and Switch need not be the same one. ATT and DEF say which of the four buttons an action presses. */
  const ATT = { pass: 'a', shoot: 'b', lob: 'c', trick: 'y' }, DEF = { swap: 'a', tackle: 'b', slide: 'c', press: 'y' }, BYB = { att: { a: 'pass', b: 'shoot', c: 'lob', y: 'trick' }, def: { a: 'swap', b: 'tackle', c: 'slide', y: 'press' } }, move = n => ({ up: LAY[n].up, left: LAY[n].left, down: LAY[n].down, right: LAY[n].right, run: LAY[n].run });
  const OWN = [{ ...move(0), pass: 'KeyJ', shoot: 'KeyK', lob: 'KeyL', trick: 'KeyI', swap: 'KeyQ', tackle: 'KeyE', slide: 'KeyR', press: 'KeyF' }, { ...move(1), pass: 'KeyF', shoot: 'KeyG', lob: 'KeyH', trick: 'KeyT', swap: 'KeyQ', tackle: 'KeyE', slide: 'KeyR', press: 'KeyC' }, { ...move(2), pass: 'KeyK', shoot: 'KeyL', lob: 'Semicolon', trick: 'KeyO', swap: 'KeyI', tackle: 'KeyU', slide: 'KeyM', press: 'KeyJ' }];
  const NAME = { Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Side button 1', Mouse4: 'Side button 2', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'L Shift', ShiftRight: 'R Shift', ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl', AltLeft: 'L Alt', AltRight: 'R Alt' }, keyName = c => NAME[c] || String(c || '').replace(/^(Key|Digit)/, '').replace('Numpad', 'Num ');
  const WORDS = { att: { a: 'Pass', b: 'Shoot', c: 'Lob', y: 'Trick' }, def: { a: 'Switch', b: 'Tackle', c: 'Slide', y: 'Press' }, set: { a: 'Pass', b: 'Kick', c: 'Lob', y: '' }, joy: { a: 'Plane', b: 'Slide', c: 'Flip', y: 'Float' }, joy2: { a: 'Dizzy', b: 'Trophy', c: 'Crash', y: 'Moon jump' }, joy3: { a: 'Hat off', b: 'Robot', c: 'Rocket', y: 'Nap' }, menu: { a: 'Select', b: 'Back', c: '', y: '' }, fk: { a: 'Pass', b: 'Shoot', c: 'Bend left', y: 'Bend right' }, pen: { a: '', b: 'Shoot', c: 'Bend left', y: 'Bend right' }, tap: { a: '', b: 'Now!', c: '', y: 'Other side' }, gkf: { a: 'Wall jump', b: 'Dive', c: '', y: '' }, gkp: { a: '', b: 'Dive', c: '', y: '' }, none: { a: '', b: '', c: '', y: '' } }, FLICK = .72; // how far a thumb has to slide on a button, in button sizes

  class Pads {
    constructor(box, toStage) {
      this.box = box; this.toStage = toStage; this.u = []; this.kind = 'solo'; this.on = false; this.swipeOn = false; this.swipes = []; this.touch = matchMedia('(pointer:coarse)').matches; this.keys = {}; this.kb = [[0, 0]]; this.dev = [null, null, null, null]; this.lay = LAY.map(l => Object.assign({}, l)); this.own = OWN.map(l => Object.assign({}, l)); this.sep = false; this.held = {}; this.z = 1; this.onSwipe = null; this.onTap = null;
      const el = box.parentNode; el.addEventListener('pointerdown', e => this.down(e)); addEventListener('pointermove', e => this.move(e), { passive: false }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => this.up(e, t === 'pointercancel')); el.addEventListener('contextmenu', e => e.preventDefault()); for (const t of ['touchstart', 'touchmove', 'gesturestart']) el.addEventListener(t, e => { if (this.on && !e.target.closest('button,.panel')) e.preventDefault(); }, { passive: false });
      addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false)); addEventListener('blur', () => { this.keys = {}; this.held = {}; });
      // Mouse buttons are keys too, so they can shoot and pass. The side buttons must not leave the page.
      const mouse = (e, d) => { const c = 'Mouse' + e.button, free = this.on && !(e.target.closest && e.target.closest('button,.panel')); if (e.button > 2 || e.button === 1 && free) e.preventDefault(); if (this.touch || d && !free) return; if (d || this.keys[c]) this.key({ code: c, repeat: false, preventDefault() {} }, d); };
      addEventListener('mousedown', e => mouse(e, true)); addEventListener('mouseup', e => mouse(e, false)); addEventListener('contextmenu', e => { if (!this.touch && this.on) e.preventDefault(); });
    }
    // kind: solo, side (two people next to each other) or table (face to face)
    build(kind, n, W, H) {
      this.kind = kind; this.n = n; this.W = W; this.H = H; this.box.textContent = ''; const old = this.u; this.u = []; this.box.className = kind; const shown = [...Array(n).keys()].filter(i => this.touch || this.by(i) !== 'phone'); /* a phone shows its own buttons */
      for (let i = 0; i < n; i++) {
        const two = n > 1, pc0 = !this.touch, r = n > 2 ? { x: 0, y: 0, w: W, h: H, rot: 0 } : pc0 && kind === 'side' ? { x: 0, y: 0, w: W, h: H, rot: 0 } : kind === 'table' ? { x: 0, y: i ? 0 : H - Math.max(188, H * .25), w: W, h: Math.max(188, H * .25), rot: i ? 1 : 0 } : kind === 'side' ? { x: i * W / 2, y: 0, w: W / 2, h: H, rot: 0 } : { x: 0, y: 0, w: W, h: H, rot: 0 };
        const small = kind === 'side', pc = !this.touch, R = kind === 'ctl' ? clamp(H * .125, 36, 64) : pc ? 33 * this.z : small ? clamp(H * .068, 25, 34) : kind === 'table' ? clamp(W * .072, 27, 36) : clamp(H * .088, 31, 44), g = R * 1.62, cx = r.w - g - R - (small ? 10 : 16), cy = r.h - g - R - (kind === 'table' ? 20 : 12), left = pc && small && shown.length > 1 && shown[0] === i, pos = left ? { a: [R + g + 16, cy + g], b: [R + g * 2 + 16, cy], c: [R + 16, cy], y: [R + g + 16, cy - g] } : { a: [cx, cy + g], b: [cx + g, cy], c: [cx - g, cy], y: [cx, cy - g] };
        const d = document.createElement('div'); d.className = 'pad p' + (i + 1); d.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;${r.rot ? 'transform:rotate(180deg)' : ''}`;
        const J = small ? R * 1.55 : R * 1.5, jx = J + (small ? 22 : 34), jy = r.h - J - (kind === 'table' ? 30 : 26), joy = document.createElement('div'); joy.className = 'joy'; joy.innerHTML = '<i></i>'; joy.style.width = joy.style.height = J * 2 + 'px'; d.append(joy);
        const btn = {}; for (const k of K) { const b = document.createElement('div'); b.className = 'btn ' + k; b.innerHTML = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46"/></svg><em></em><span></span>'; b.style.cssText = `left:${pos[k][0] - R}px;top:${pos[k][1] - R}px;width:${R * 2}px;height:${R * 2}px;font-size:${clamp(R * (kind === 'ctl' ? .36 : .43), 13, pc ? 34 : 21)}px`; d.append(b); btn[k] = { el: b, x: pos[k][0], y: pos[k][1], d: false, p: false, r: false, t: false, f: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0, t0: 0, far: false, key: false, arc: b.querySelector('circle'), tx: b.querySelector('span') }; }
        this.box.append(d); const o = { i, r, R, J, joy, knob: joy.firstChild, jx, jy, jid: null, ox: 0, oy: 0, dx: 0, dy: 0, btn, words: '', el: d, hide: shown.indexOf(i) > 1, kd: '', rx: 0 }; void two; this.u.push(o); this.rest(o);
      }
      this.box.classList.toggle('keys', !this.touch); void old; this.label();
    }
    // What is written on the on-screen buttons: keys, controller signs, or nothing at all when a phone is the controller.
    L(m) { return (this.sep ? this.own : this.lay)[m]; } // the keys in use
    act(i, k) { if (!this.sep || !BYB.att[k]) return k; const o = this.u[i]; return BYB[o && o.words.startsWith('def') ? 'def' : 'att'][k]; }
    glyph(i, k) { const d = this.dev[i]; if (d) return d.type === 'pad' ? G.GLYPH[d.fam][k] : ''; const m = this.kb.find(q => q[0] === i); return m ? keyName(this.L(m[1])[this.act(i, k)]) : ''; }
    clicks() { return !this.touch && this.kb.some(([, m]) => Object.values(this.L(m)).includes('Mouse0')); } // left click is a button of its own
    by(i) { const d = this.dev[i]; return d ? d.type : this.touch ? 'touch' : 'keys'; }
    moveName(i) { const d = this.dev[i]; if (d) return d.type === 'pad' ? 'the left stick' : 'the stick'; const m = this.kb.find(q => q[0] === i), l = m && this.L(m[1]); return l ? ['up', 'left', 'down', 'right'].map(k => keyName(l[k])).join(' ') : ''; }
    label() { this.u.forEach((o, i) => { for (const k of K) { const e = o.btn[k].el.querySelector('em'), t = this.glyph(i, k).replace(/^(\w)\w+ click$/, '$1 click').replace('Side button', 'Side'); e.textContent = t; e.classList.toggle('long', t.length > 2); } o.el.classList.toggle('away', !this.touch && (this.by(i) === 'phone' || o.hide)); }); }
    rest(o) { o.jid = null; o.dx = o.dy = 0; o.joy.classList.remove('live', 'run'); o.joy.style.left = o.jx - o.J + 'px'; o.joy.style.top = o.jy - o.J + 'px'; o.knob.style.transform = ''; }
    local(o, x, y) { const r = o.r; return r.rot ? [r.x + r.w - x, r.y + r.h - y] : [x - r.x, y - r.y]; }
    owner(x, y) { return this.n < 2 ? 0 : this.kind === 'table' ? (y < this.H / 2 ? 1 : 0) : x > this.W / 2 ? 1 : 0; }
    down(e) {
      if (!this.on || e.target.closest('button,.panel')) return; if (e.pointerType === 'touch' && !this.touch) { this.touch = true; this.box.classList.remove('keys'); } const [x, y] = this.toStage(e.clientX, e.clientY), i = this.owner(x, y), o = this.u[i]; if (this.onTap && this.onTap(i)) return;
      if (this.swipeOn) { const w = { id: e.pointerId, u: this.whose ? this.whose(x, y, i) : i, p: [[x, y, performance.now()]], live: true }; this.swipes.push(w); if (this.onStart) this.onStart(w); return; }
      if (!o || e.pointerType === 'mouse' && !this.touch) return; const [lx, ly] = this.local(o, x, y);
      if (lx < o.r.w * (this.kind === 'solo' || this.kind === 'ctl' ? .46 : .5)) { if (o.jid != null) return; o.jid = e.pointerId; o.ox = x; o.oy = y; o.dx = o.dy = 0; o.joy.classList.add('live'); o.joy.style.left = lx - o.J + 'px'; o.joy.style.top = ly - o.J + 'px'; }
      else { let b = null, bd = o.R * 2.1; for (const k of K) { const q = o.btn[k], d = hyp(q.x - lx, q.y - ly); if (d < bd && q.id == null) { bd = d; b = q; } } if (b) { b.id = e.pointerId; b.ox = x; b.oy = y; this.press(b, false); } }
    }
    press(b, key) { b.n = (b.n || 0) + 1; b.d = b.p = true; b.dx = b.dy = 0; b.far = b.f = b.t = false; b.key = key; b.t0 = performance.now(); b.el.classList.add('on'); }
    lift(b) { if (!b.d) return; b.m = (b.m || 0) + 1; b.lt = !b.far && performance.now() - b.t0 < 240; b.d = false; b.r = true; if (!b.far && performance.now() - b.t0 < 240) b.t = true; b.el.classList.remove('on', 'far'); }
    move(e) {
      if (!this.on) return; if (e.pointerType === 'mouse' && !this.touch) { const [x, y] = this.toStage(e.clientX, e.clientY), n = performance.now(); this.mvd = (n - (this.mt || 0) > 400 ? 0 : this.mvd || 0) + hyp(x - (this.mx ?? x), y - (this.my ?? y)); if (this.mvd > 14) this.mAt = n; this.mt = n; this.mx = x; this.my = y; } /* where the cursor is: it aims passes */ if (e.pointerType === 'mouse' && this.swipeOn && this.onHover && !this.swipes.some(q => q.live)) this.onHover(...this.toStage(e.clientX, e.clientY)); const s = this.swipes.find(q => q.live && q.id === e.pointerId); if (s) { const L = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; for (const c of L.length ? L : [e]) { const [x, y] = this.toStage(c.clientX, c.clientY); s.p.push([x, y, performance.now()]); } if (this.onDrag) this.onDrag(s); return; }
      for (const o of this.u) for (const k of K) { const b = o.btn[k]; if (b.id !== e.pointerId) continue; const [x, y] = this.toStage(e.clientX, e.clientY); b.dx = x - b.ox; b.dy = y - b.oy; if (k === 'b') { const [lx, ly] = this.local(o, x, y), t = o.btn.y; if (t.id == null && hyp(lx - t.x, ly - t.y) < o.R * .95) { b.id = null; b.on = false; b.d = b.r = b.t = false; b.dx = b.dy = 0; b.el.classList.remove('on', 'far'); t.id = e.pointerId; t.ox = x; t.oy = y; this.press(t, false); return; } } /* slid from Shoot onto Trick: a dummy */ const far = hyp(b.dx, b.dy) > o.R * FLICK; if (far) b.el.style.setProperty('--a', Math.atan2(b.dy, b.dx) + (o.r.rot ? Math.PI : 0) + 'rad'); if (far !== b.on) { b.on = far; b.el.classList.toggle('far', far); } if (far && !b.far) { b.far = true; b.f = true; } return; }
      for (const o of this.u) if (o.jid === e.pointerId) { const [x, y] = this.toStage(e.clientX, e.clientY); let dx = x - o.ox, dy = y - o.oy, d = hyp(dx, dy); const m = o.J * 1.25; if (d > m) { o.ox += dx * (1 - m / d); o.oy += dy * (1 - m / d); dx *= m / d; dy *= m / d; const [lx, ly] = this.local(o, o.ox, o.oy); o.joy.style.left = lx - o.J + 'px'; o.joy.style.top = ly - o.J + 'px'; } o.dx = dx; o.dy = dy; const k = Math.min(1, o.J * .82 / (d || 1)), f = o.r.rot ? -1 : 1; o.knob.style.transform = `translate(${dx * k * f}px,${dy * k * f}px)`; o.joy.classList.toggle('run', hyp(dx, dy) > o.J * .86); }
    }
    up(e, cancel) {
      const i = this.swipes.findIndex(q => q.live && q.id === e.pointerId); if (i >= 0) { const s = this.swipes[i]; s.live = false; s.end = performance.now(); if (!cancel && this.onSwipe) this.onSwipe(s); setTimeout(() => { this.swipes = this.swipes.filter(q => q !== s); }, 420); }
      for (const o of this.u) { if (o.jid === e.pointerId) this.rest(o); for (const k of K) { const b = o.btn[k]; if (b.id === e.pointerId) { b.id = null; b.on = false; this.lift(b); if (cancel) b.t = false; } } }
    }
    clear() { for (const o of this.u) { this.rest(o); for (const k of K) { const b = o.btn[k]; b.id = null; b.d = b.p = b.r = b.t = b.f = b.on = false; b.el.classList.remove('on', 'far'); } } this.swipes = []; }
    // The keyboard. kb says which layout steers which person.
    key(e, d) {
      const c = e.code; if (!d) this.keys[c] = false; if (!this.on || e.ctrlKey && !/Control/.test(c) || e.metaKey) return; const used = this.kb.some(([, m]) => Object.values(this.L(m)).includes(c)); if (used || /Arrow|Space/.test(c)) e.preventDefault(); if (d && e.repeat) return; this.keys[c] = d; if (d && this.swipeOn && this.onKey && /Space|Enter/.test(c)) this.onKey(c);
      if (this.sep) { // attack keys work with the ball, defence keys without it; in free kicks, goals and so on both do
        for (const [i, m] of this.kb) { const o = this.u[i], l = this.own[m]; if (!o) continue; if (!d) { const h = this.held[i + c]; if (h) { for (const k of h) this.lift(o.btn[k]); delete this.held[i + c]; } continue; }
          const w = o.words, S = new Set(); if (!w.startsWith('def')) for (const a in ATT) if (l[a] === c) S.add(ATT[a]); if (!w.startsWith('att')) for (const a in DEF) if (l[a] === c) S.add(DEF[a]); if (w.startsWith('att') && l.swap === c) o.swp = true; if (S.size) { this.held[i + c] = [...S]; for (const k of S) this.press(o.btn[k], true); } } return;
      }
      for (const [i, m] of this.kb) { const o = this.u[i], l = this.lay[m]; if (o) for (const k of K) if (l[k] === c) { if (d) this.press(o.btn[k], true); else this.lift(o.btn[k]); } }
    }
    // The cursor aims for the one person on the keyboard, while the mouse is really in use.
    aims(i) { if (this.touch || this.mx == null || !this.mAt) return false; const l = this.kb.filter(([s]) => !(this.ext || []).some(d => d.seat === s)); return l.length === 1 && l[0][0] === i && (this.clicks() || performance.now() - this.mAt < 5000); }
    // What person i is doing, in pitch directions. table: the picture is seen from above with +x up the screen.
    read(i, table) {
      const o = this.u[i], q = this.keys; if (!o) return null; let x = o.dx, y = o.dy, m = Math.min(1, hyp(x, y) / (o.J * .9)), run = hyp(x, y) > o.J * .86;
      for (const [seat, n] of this.kb) if (seat === i) { const l = this.L(n), one = n === 0, kx = (q[l.right] || one && q.ArrowRight ? 1 : 0) - (q[l.left] || one && q.ArrowLeft ? 1 : 0), ky = (q[l.down] || one && q.ArrowDown ? 1 : 0) - (q[l.up] || one && q.ArrowUp ? 1 : 0); if (kx || ky) { x = kx; y = ky; m = 1; run = !!(q[l.run] || one && l.run === 'Space' && (q.ShiftLeft || q.ShiftRight)); if (!run) m = .75; } }
      for (const d of this.ext || []) if (d.seat === i && d.m > .08) { x = d.x; y = d.y; m = d.m; run = d.run; }
      const l = hyp(x, y) || 1; x /= l; y /= l; const now = performance.now(), b = k => { const w = o.btn[k], q = hyp(w.dx, w.dy), m = q > o.R * .4 ? q / o.R : 0, X = m ? w.dx / q : 0, Y = m ? w.dy / q : 0; return { d: w.d, p: w.p, r: w.r, t: w.t, f: w.f, key: w.key, kd: k === 'b' ? o.kd : '', hold: w.d && !w.far && now - w.t0 > 200, m, x: table ? -Y : X, z: table ? X : Y }; };
      return { x: table ? -y : x, z: table ? x : y, m: m < .16 ? 0 : m, run, keys: !(this.ext || []).some(d => d.seat === i) && !this.touch, rx: o.rx, sx: o.sx || 0, sy: o.sy || 0, sw: !!o.swp, a: b('a'), b: b('b'), c: b('c'), y: b('y') };
    }
    flush() { for (const o of this.u) o.swp = false; for (const o of this.u) for (const k of K) { const b = o.btn[k]; b.p = b.r = b.t = b.f = false; } }
    words(i, set, sup) { const o = this.u[i], key = set + (sup ? '!' : ''); if (!o || o.words === key) return; const was = o.words; o.words = key; for (const k of K) o.btn[k].said = '';
      if (this.sep && was.startsWith('def') !== key.startsWith('def') && (was + key).includes('att')) { // the ball changed sides: a key that is still down must not turn into something else, but Press may be held ready
        for (const h in this.held) if (h[0] === String(i)) { for (const k of this.held[h]) { const b = o.btn[k]; b.d = b.p = b.r = b.t = b.f = false; b.id = null; b.el.classList.remove('on', 'far'); } delete this.held[h]; }
        const m = this.kb.find(q => q[0] === i), c = m && this.own[m[1]].press; if (c && key.startsWith('def') && this.keys[c]) { this.held[i + c] = ['y']; this.press(o.btn.y, true); } }
      if (this.sep) this.label(); const w = WORDS[set] || WORDS.att; for (const k of K) { const t = k === 'b' && sup && set === 'att' ? 'Super' : w[k]; o.btn[k].tx.textContent = t; o.btn[k].el.classList.toggle('off', !t); } o.el.classList.toggle('def', set === 'def'); o.btn.b.el.classList.toggle('sup', !!(sup && set === 'att')); }
    // Shows what a swipe on Shoot will do before the thumb lets go.
    say(i, k, t) { const o = this.u[i]; if (!o) return; const b = o.btn[k]; if (b.said === t) return; b.said = t; if (t) b.tx.textContent = t; else { o.words = ''; } }
    charge(i, k, v) { const o = this.u[i], s = k + Math.round(v * 40); if (!o || o.chg === s) return; o.chg = s; for (const q of K) o.btn[q].arc.style.strokeDashoffset = q === k ? 289 * (1 - Math.min(1, v)) : 289; }
  }
  G.Pads = Pads; G.LAY = LAY; G.OWN = OWN; G.keyName = keyName;
})(window);

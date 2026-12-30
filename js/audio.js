/* PLANET XI - all sound is made here in code: crowd, whistle, kicks. Nothing is loaded. */
(function (G) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), TAU = Math.PI * 2;
  class Sound {
    constructor() { this.on = true; this.c = null; this.hype = 0; }
    // Browsers only allow sound after a tap.
    wake() {
      if (this.c) { if (this.c.state === 'suspended') this.c.resume().catch(() => {}); return; } const AC = G.AudioContext || G.webkitAudioContext; if (!AC) return; try { this.c = new AC({ latencyHint: 'interactive' }); } catch (e) { return; }
      const c = this.c, m = this.master = c.createGain(), k = c.createDynamicsCompressor(); m.gain.value = this.on ? .9 : 0; k.threshold.value = -16; k.ratio.value = 5; k.attack.value = .004; k.release.value = .18; m.connect(k); k.connect(c.destination); this.fx = c.createGain(); this.fx.gain.value = .85; this.fx.connect(m);
      const n = this.noise = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      setTimeout(() => this.crowd(), 60);
    }
    set(on) { this.on = on; if (this.c) this.master.gain.setTargetAtTime(on ? .9 : 0, this.c.currentTime, .03); }
    sleep(z) { if (this.c) (z ? this.c.suspend() : this.c.resume()).catch(() => {}); }
    pause(p) { if (this.c && this.bed) this.bed.gain.setTargetAtTime(p ? .02 : .09, this.c.currentTime, .1); this.held = p; }

    /* Many voices singing a vowel: sawtooth waves through three resonances. */
    choir(secs, voices, f0, f1, form, glide, env) {
      const sr = 22050, n = Math.floor(secs * sr), L = new Float32Array(n), R = new Float32Array(n);
      for (let v = 0; v < voices; v++) { const f = f0 + Math.random() * (f1 - f0), pan = Math.random(), vib = 4 + Math.random() * 3, vd = .008 + Math.random() * .014, off = Math.random() * .12, a = .5 + Math.random() * .5; let ph = Math.random(); const o = Math.random() * 6; for (let i = 0; i < n; i++) { const t = i / sr - off; if (t < 0) continue; ph += f * glide(t / secs) * (1 + Math.sin(t * vib * TAU + o) * vd) / sr; if (ph > 1) ph -= 1; const s = (ph * 2 - 1) * a * env(t / secs, v); L[i] += s * (1 - pan * .7); R[i] += s * (.3 + pan * .7); } }
      for (const X of [L, R]) { const out = new Float32Array(n); for (const [fr, q, g] of form) { const w = TAU * fr / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < n; i++) { const x = X[i] + (Math.random() - .5) * .9 * Math.abs(X[i]), y = b0 * x - b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] += y * g; } } let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(out[i])); for (let i = 0; i < n; i++) X[i] = out[i] / (pk || 1); }
      const b = this.c.createBuffer(2, n, sr); b.copyToChannel(L, 0); b.copyToChannel(R, 1); return b;
    }
    crowd() {
      const c = this.c, aah = [[760, 5, 1], [1220, 7, .6], [2600, 8, .28]], ooh = [[430, 5, 1], [860, 7, .45], [2300, 8, .1]];
      // murmur, looped with its ends blended
      const b = this.choir(5, 15, 110, 270, [[520, 3, 1], [1050, 4, .55], [2300, 5, .22]], () => 1, (t, v) => .35 + .65 * Math.max(0, Math.sin(t * TAU * (1 + v % 4) + v * 1.7)) ** 2), sr = b.sampleRate, f = Math.floor(sr * .8), n = b.length - f, l = c.createBuffer(2, n, sr); for (let k = 0; k < 2; k++) { const s = b.getChannelData(k), d = l.getChannelData(k); for (let i = 0; i < n; i++) d[i] = s[i]; for (let i = 0; i < f; i++) { const q = i / f; d[i] = s[i] * Math.sqrt(q) + s[n + i] * Math.sqrt(1 - q); } }
      const g = this.bed = c.createGain(); g.gain.value = this.held ? .02 : .09; const lp = this.lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; const s = c.createBufferSource(); s.buffer = l; s.loop = true; s.connect(lp); lp.connect(g); g.connect(this.master); s.start();
      setTimeout(() => { this.roar = this.choir(3.4, 30, 170, 420, aah, t => .82 + .3 * Math.min(1, t * 6) - .22 * t, t => Math.min(1, t * 16) * Math.exp(-Math.max(0, t - .3) * 2.9) * Math.sqrt(Math.max(0, 1 - t))); }, 250); setTimeout(() => { this.oohB = this.choir(1.25, 22, 170, 380, ooh, t => 1.12 - .32 * t, t => Math.min(1, t * 9) * Math.exp(-t * 2.4) * Math.sqrt(Math.max(0, 1 - t))); }, 700);
      setTimeout(() => { this.o = this.choir(.34, 20, 180, 360, ooh, t => .94 + .08 * t, t => Math.min(1, t * 9) * Math.sqrt(Math.max(0, 1 - t))); this.le = this.choir(.75, 24, 200, 400, [[530, 6, 1], [1840, 8, .7], [2500, 9, .35]], t => 1.16 - .14 * t, t => Math.min(1, t * 14) * Math.exp(-t * 2.1) * Math.sqrt(Math.max(0, 1 - t))); }, 1150);
    }
    play(buf, g, rate = 1, at = 0) { if (!this.c || !buf) return; const s = this.c.createBufferSource(), v = this.c.createGain(); s.buffer = buf; s.playbackRate.value = rate; v.gain.value = g; s.connect(v); v.connect(this.master); s.start(this.c.currentTime + at); }
    excite(h) { if (!this.bed || this.held) return; this.hype += (h - this.hype) * .03; const t = this.c.currentTime; this.bed.gain.setTargetAtTime(.08 + this.hype * .13, t, .12); this.lp.frequency.setTargetAtTime(1300 + this.hype * 2400, t, .15); }

    /* ---------- small building blocks ---------- */
    tone(f0, f1, dur, g, type = 'sine', at = 0) { const c = this.c; if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), v = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(g, t + .004); v.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(v); v.connect(this.fx); o.start(t); o.stop(t + dur + .02); }
    hiss(f, q, dur, g, at = 0, type = 'bandpass', f1) { const c = this.c; if (!c) return; const t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain(); s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); if (f1) b.frequency.exponentialRampToValueAtTime(f1, t + dur); b.Q.value = q; v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(g, t + .006); v.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(b); b.connect(v); v.connect(this.fx); s.start(t, Math.random()); s.stop(t + dur + .02); }
    pea(at, dur, g = .2) { const c = this.c; if (!c) return; const t = c.currentTime + at, v = c.createGain(), am = c.createOscillator(), ag = c.createGain(); v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(g, t + .015); v.gain.setValueAtTime(g, t + dur - .03); v.gain.exponentialRampToValueAtTime(.0001, t + dur); am.frequency.value = 27; ag.gain.value = g * .45; am.connect(ag); ag.connect(v.gain); am.start(t); am.stop(t + dur - .03); for (const f of [2680, 2795]) { const o = c.createOscillator(); o.frequency.value = f; const q = c.createGain(); q.gain.value = .5; o.connect(q); q.connect(v); o.start(t); o.stop(t + dur + .02); } v.connect(this.fx); }

    /* ---------- what the match asks for ---------- */
    kick(v) { const p = clamp(v / 28, .15, 1); this.tone(190, 52, .1 + p * .05, .25 + p * .5); this.tone(520, 170, .045, .1 + p * .16, 'triangle'); this.hiss(900 + p * 1600, .8, .035, .12 + p * .25); }
    bounce(v) { this.tone(130, 60, .06, clamp(v * .02, .02, .16)); }
    whistle(k) { if (k === 1) this.pea(0, .34); else if (k === 2) { this.pea(0, .2, .24); this.pea(.26, .55, .24); } else { this.pea(0, .22); this.pea(.32, .22); this.pea(.64, .85); } }
    post() { [510, 1230, 1870, 2660].forEach((f, i) => this.tone(f, f * .995, .55 - i * .08, .2 / (i + 1))); this.tone(140, 60, .08, .4); }
    net() { this.hiss(2400, .5, .32, .26, 0, 'bandpass', 900); }
    wall(v) { this.tone(420, 230, .22, clamp(v * .014, .05, .22), 'triangle'); this.tone(840, 500, .16, .05, 'sine'); }
    slide() { this.hiss(1100, .7, .42, .32, 0, 'bandpass', 420); }
    whack(s) { this.tone(110, 42, .16, .75); this.hiss(700, .6, .08, .5); this.tone(980, 260, .5, .07 + s * .04, 'triangle', .05); }
    thud() { this.tone(90, 45, .1, .3); }
    // Somebody speaks: short sounds that go up and down. The referee has a high voice, the manager a deep and angry one.
    gab(ref) { const f = ref ? 430 + Math.random() * 190 : 120 + Math.random() * 90, d = .075 + Math.random() * .04; this.tone(f, f * (.82 + Math.random() * .4), d, ref ? .11 : .15, ref ? 'triangle' : 'sawtooth'); this.hiss(ref ? 2100 : 850 + Math.random() * 500, 4, d, ref ? .03 : .09); }
    poke() { this.hiss(1500, .8, .06, .1); }
    glove() { this.hiss(1400, .7, .06, .5); this.tone(170, 80, .07, .35); }
    trick() { this.tone(420, 880, .13, .09, 'triangle'); }
    ole() { this.play(this.o, .4); this.play(this.le, .5, 1, .2); }
    // How well the ring was hit: 2 perfect, 1 good, -1 bad.
    ping(q) { if (q === 2) { this.tone(95, 38, .22, .7); [1320, 1980, 2640].forEach((f, i) => this.tone(f, f, .34 - i * .07, .15 / (i + 1), 'triangle', i * .02)); } else if (q === 1) this.tone(880, 990, .13, .12, 'triangle'); else this.tone(230, 130, .2, .12, 'sawtooth'); }
    // Pulling back a free kick: a click for every step, a soft bell when the ring meets the ball.
    ratchet(p) { this.tone(180 + p * 420, 150 + p * 380, .035, .06, 'square'); }
    bell() { this.tone(1180, 1180, .1, .07, 'triangle'); }
    // The strike itself: a deep thump, a whip through the air and, when it curls, a longer whistle of wind.
    strike(q, p, curl) { this.kick(16 + p * 14); if (q > 0) this.tone(q === 2 ? 82 : 100, 34, .16 + p * .12, .35 + p * .35); this.hiss(700 + p * 500, .7, .22 + p * .14, .12 + p * .16, .02, 'bandpass', 2600 + p * 1800); if (Math.abs(curl) > .2) this.hiss(900, 5, .6, .16, .06, 'bandpass', 2100); }
    // A shot at goal. p: how hard, 0 to 1. q: 3 perfect, 2 good, 1 weak, 0 too much.
    shot(v, q, kind) { const p = clamp((v - 12) / 17, 0, 1); if (q === 1) { this.tone(150, 70, .09, .3); this.hiss(500, .8, .05, .12); return; } this.tone(190 - p * 40, 44, .12 + p * .08, .35 + p * .45); this.tone(560, 170, .04, .1 + p * .16, 'triangle'); this.hiss(1100 + p * 1500, .8, .04, .16 + p * .3); if (q === 3) this.tone(74, 32, .2, .5); if (kind === 'curl') this.hiss(850, 5, .5, .13, .04, 'bandpass', 2000); else if (kind === 'chip') this.tone(300, 620, .16, .07, 'sine', .02); else if (kind === 'low') this.hiss(420, .9, .24, .16, .02, 'bandpass', 900); else if (p > .55) this.hiss(800, .7, .2 + p * .1, .08 + p * .12, .02, 'bandpass', 3000); if (q === 0) this.tone(240, 150, .16, .07, 'sawtooth', .03); }
    zone() { this.tone(990, 1180, .06, .055, 'triangle'); }
    bigSave() { this.hiss(1100, .6, .1, .7); this.tone(140, 60, .12, .55); this.tone(660, 880, .16, .07, 'triangle', .05); }
    flash() { this.hiss(5200, .8, .07, .2); this.tone(2400, 5200, .3, .03, 'sine', .04); }
    // A silly little march while the fans are on the pitch. n: which beat.
    oompa(n) { const m = [392, 494, 587, 494, 440, 523, 659, 523][n % 8]; if (n % 2) this.tone(m, m, .1, .07, 'square'); else { this.tone(98 * [1, 1.5][n / 2 % 2 | 0], 92, .14, .24, 'triangle'); this.tone(m / 2, m / 2, .1, .05, 'square'); } }
    rise(d) { this.tone(240, 720, d, .045); }
    superShot() { this.tone(70, 32, .7, .8); this.hiss(500, .5, .6, .4, 0, 'lowpass', 90); this.tone(300, 1500, .28, .13, 'sawtooth'); }
    ready() { [660, 880, 1320].forEach((f, i) => this.tone(f, f, .16, .08, 'triangle', i * .07)); }
    tick() { this.tone(520, 640, .05, .09, 'triangle'); }
    go() { this.tone(440, 880, .16, .13, 'triangle'); }
    swish() { this.hiss(600, .6, .3, .13, 0, 'bandpass', 2600); }
    goal() { this.play(this.roar, .95); } ooh() { this.play(this.oohB, .6); } cheer(g = .4) { this.play(this.roar, g, 1.12); }
  }
  G.Sound = Sound;
})(window);

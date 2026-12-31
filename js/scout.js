/* PLANET XI - Cosmic Talent Trials: every season three young players come to your club for a trial.
   Who they are is decided once and saved (cfg.car.tt), so closing the game cannot change them. Nobody tells you how good they are: you watch, and decide.
   The ones you turn down go on living: in the squads of other clubs, without a club, or far away. cfg.car.px remembers them.
   Rules and the trial itself are here; js/main.js shows it. */
(function (G) {
  'use strict';
  const { TEAMS, POS, SIZES, Match, DT, rate, KIT } = G.PXI, CAR = G.CAR, LEA = G.LEA, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), pick = l => l[Math.floor(Math.random() * l.length)], hyp = Math.hypot, base = id => TEAMS.find(t => t.id === id), ovr = CAR.ovr;
  const LINES = [['LB', 'CB', 'RB'], ['CM', 'CDM', 'CAM'], ['LW', 'ST', 'RW']], LONG = { LB: 'Left back', CB: 'Centre back', RB: 'Right back', CM: 'Midfielder', CDM: 'Defensive midfielder', CAM: 'Playmaker', LW: 'Left wing', ST: 'Striker', RW: 'Right wing' };
  const TINT = ['#ffffff', '#ffffff', '#ffd3cf', '#cfffdc', '#ffe6a8', '#d2d8ff', '#ffc4ee', '#c2fff6', '#e6cfae'];
  /* What can walk in. [chance, rating now, best rating], both compared with my club. Most of them are nothing special, and that is the point. */
  const KIND = [['wonder', .035, [-9, -4], [11, 17]], ['star', .135, [-14, -8], [4, 10]], ['good', .3, [-15, -9], [-1, 4]], ['fair', .33, [-16, -10], [-8, -2]], ['poor', .2, [-21, -14], [-14, -9]]];

  /* ---------- the three of this season ---------- */
  function youngster(c, p) {
    let r = Math.random(), k = KIND[KIND.length - 1]; for (const q of KIND) if ((r -= q[1]) < 0) { k = q; break; } const lvl = base(c.me).ovr, a = k[0] === 'wonder' ? rnd(16, 17) : rnd(16, 20), o = clamp(lvl + rnd(...k[2]) + (a - 18), 50, 82), q = CAR.born(c, p, o, a); q.t = clamp(Math.max(lvl + rnd(...k[3]), ovr(q) + rnd(1, 3)), ovr(q), k[0] === 'wonder' ? 97 : 92);
    // Two strong sides and a weak one: there is something to see.
    for (let n = 0; n < 3; n++) { const i = rnd(0, 5), j = rnd(0, 5), was = ovr(q); if (i === j) continue; q.s[i] = clamp(q.s[i] + 6, 28, 95); q.s[j] = clamp(q.s[j] - 6, 28, 95); let g = 0; while (ovr(q) !== was && g++ < 12) { const d = Math.sign(was - ovr(q)); for (let m = 0; m < 6; m++) if (m !== i && m !== j) q.s[m] = clamp(q.s[m] + d, 28, 95); } }
    q.t = Math.max(q.t, ovr(q)); q.o = ovr(q); q.kid = 1; q.hp = 1; q.w = Math.round((.25 + Math.random() * .75) * 100) / 100; // w: how hard he works, so talent does not always arrive
    const f = pick(TEAMS).id; q.look = { f, h: Math.random() < .5 ? f : pick(TEAMS).id, c: pick(TINT) }; return q;
  }
  // The price says nothing about how good he is: agents always sound sure.
  const fee = c => Math.round((300 + (base(c.me).ovr - 70) * 12) * (.82 + Math.random() * .42) / 10) * 10;
  function make3(c) {
    const seen = [], pr = LINES.map(l => pick(l)).sort(() => Math.random() - .5).map(p => { let q, g = 0; do q = youngster(c, p); while (seen.includes(q.look.f + q.look.c) && g++ < 30); seen.push(q.look.f + q.look.c); return { q, fee: fee(c), note: '', mk: '', ob: null }; });
    return { no: c.lea.no, st: 'new', seed: rnd(1, 1e9), pr };
  }
  // Called whenever the career is opened. True when something changed and has to be saved.
  function ensure(c) { if (!c.px) c.px = []; if (!c.fa) c.fa = []; if (!c.nws) c.nws = []; if (c.lea.end || c.tt && c.tt.no === c.lea.no) return false; if (c.tt) close(c); c.tt = make3(c); return true; }
  /* A young player from outside comes to a trial: he takes the place of number n of the three, whom I chose, or a new trial starts for him when this season's is over.
     Only the newspaper uses this. He is a real prospect: hidden rating, notebook and contract work as for everybody else. */
  function invite(c, q, n = -1) {
    if (c.lea.end) return 'The season is over. He will not wait.'; if (c.tt && c.tt.no === c.lea.no && c.tt.st === 'seen') return 'First decide about the three from your last trial.'; const n0 = LINES.findIndex(l => l.includes(q.p)), open = c.tt && c.tt.no === c.lea.no && c.tt.st !== 'done'; if (open && !c.tt.pr[n]) return 'First choose who gives him his place.';
    if (!open) { if (c.tt) close(c); c.tt = make3(c); } const at = open ? n : c.tt.pr.findIndex(x => LINES[n0].includes(x.q.p)), old = c.tt.pr[at]; c.tt.pr[at] = { q, fee: Math.round(fee(c) * 1.25 / 10) * 10, note: '', mk: '', ob: null, news: 1 }; c.tt.seed = rnd(1, 1e9); const P = c.tt.pr; if (P[0].q.p === P[1].q.p) [P[1], P[2]] = [P[2], P[1]]; /* two for the same place play against each other */ if (open) { c.px.push({ i: old.q.i, n: old.q.n, p: old.q.p, look: old.q.look, no: c.tt.no, mk: old.mk, note: old.note.slice(0, 120) }); leave(c, old.q); } return '';
  }
  const waiting = c => !!(c.tt && c.tt.st !== 'done' && !c.lea.end);
  // Everybody who is still here goes his own way.
  function close(c, but = -1) { const T = c.tt; if (!T || T.st === 'done') return; T.pr.forEach((x, i) => { if (i !== but) { c.px.push({ i: x.q.i, n: x.q.n, p: x.q.p, look: x.q.look, no: T.no, mk: x.mk, note: x.note.slice(0, 120) }); leave(c, x.q); } }); T.st = 'done'; if (c.px.length > 45) c.px = c.px.slice(-45); }
  function sign(c, k) {
    const T = c.tt, x = T && T.pr[k], l = c.sq[c.me]; if (!x || T.st === 'done') return 'He is gone.'; if (l.length >= CAR.MAX) return `Your squad is full (${CAR.MAX}). Sell somebody first.`; if (c.coins < x.fee) return `You need ${x.fee - c.coins} more coins.`;
    c.coins -= x.fee; const q = x.q; q.o = ovr(q); q.pd = x.fee; q.pn = c.lea.no; l.push(q); T.pick = k; close(c, k); return '';
  }

  /* ---------- the ones you turned down ---------- */
  const news = (c, t) => { c.nws.unshift({ s: c.lea.no, t }); c.nws.length = Math.min(c.nws.length, 12); };
  const RES = 3; // how many youngsters a club keeps behind its first eleven
  // To a club: as a reserve, or straight into the team when he is already better than somebody there.
  function toClub(c, q, tell) {
    const L = TEAMS.filter(t => t.id !== c.me && c.sq[t.id] && c.sq[t.id].length < 11 + RES); if (!L.length) return false; const F = L.filter(t => !c.sq[t.id].some(x => { const k = known(c, x.i); return k && k.no === c.lea.no; })), t = pick(F.length ? F : L); // friends of one trial go to different clubs
    delete q.pd; delete q.pn; delete q.ls; c.sq[t.id].push(q); promote(c, t.id, tell); if (tell && c.sq[t.id].indexOf(q) > 10) news(c, `${q.n} signed for ${t.name}${tell === 1 ? '. You turned him down' : ''}.`); return true;
  }
  function leave(c, q) { const r = Math.random(); if (r < .6 && toClub(c, q, 1)) return; if (r < .82) { c.mk.push({ q, f: '', w: rnd(3, 6), k: .92, nw: 1 }); news(c, `${q.n} has no club yet. He is on the transfer market.`); return; } c.fa.push(q); news(c, `${q.n} went to a small club far away.`); }
  function promote(c, id, tell) {
    const l = c.sq[id]; for (const q of l.slice(11).filter(x => x.kid)) { const at = l.slice(0, 11).map((x, n) => n).filter(n => l[n].p === q.p).sort((a, b) => ovr(l[a]) - ovr(l[b]))[0]; if (at === undefined || ovr(q) <= ovr(l[at])) continue; if (c.life) (c.life.free = c.life.free || []).push({ q: l[at], from: id }); /* the man who lost his place looks for a new club */ l[at] = q; l.splice(l.lastIndexOf(q), 1); if (tell || known(c, q.i)) news(c, `${q.n} is now in the first team of ${base(id).name}.`); }
  }
  const known = (c, i) => c.px && c.px.find(x => x.i === i);
  // Where is he now? { at: mine, club, market, away or gone, id, q }
  function find(c, i) {
    for (const id of Object.keys(c.sq)) { const n = c.sq[id].findIndex(q => q.i === i); if (n >= 0) return { at: id === c.me ? 'mine' : 'club', id, q: c.sq[id][n], first: n < 11 }; }
    const m = c.mk.find(x => x.q.i === i); if (m) return { at: 'market', q: m.q }; const a = c.fa.find(q => q.i === i); return a ? { at: 'away', q: a } : { at: 'gone' };
  }
  const goals = (c, f, q) => c.lea.sc[f.id + '|' + q.n] || 0;
  // After every match of mine.
  function tick(c) {
    if (!c.px) return; for (const x of c.px) { const f = find(c, x.i); if (f.at === 'gone' && x.q) { const q = x.q; delete x.q; if (!toClub(c, q, 2)) c.fa.push(q); } else if (f.at === 'market') x.q = f.q; /* still without a club: remember him, because the market forgets */ else delete x.q; if (f.at === 'club') { const g = goals(c, f, f.q); if (g >= 5 && x.g5 !== c.lea.no) { x.g5 = c.lea.no; news(c, `${f.q.n} already has ${g} league goals for ${base(f.id).name}. You turned him down in season ${x.no}.`); } } }
    const e = c.lea.end; if (e) for (const s of [0, 1]) { const top = LEA.scorers(c.lea, s)[0]; if (!top) continue; for (const x of c.px) { const f = find(c, x.i); if (f.at === 'club' && f.id === top.id && f.q.n === top.name) { x.top = (x.top || 0) + 1; news(c, `${top.name} is the top scorer of Division ${s + 1} with ${top.n} goals. You turned him down in season ${x.no}.`); } } }
  }
  const lift = (q, n) => { const want = ovr(q) + n; let g = 0; while (ovr(q) < want && g++ < 60) { const o = [0, 1, 2, 3, 4, 5].sort(() => Math.random() - .5); for (const i of o) { if (ovr(q) >= want) break; q.s[i] = Math.min(97, q.s[i] + 1); } } };
  // Between two seasons, when everybody is a year older. Talent grows, faster with work and with matches.
  function season(c) {
    if (!c.px) return; const grow = (q, k) => { const gap = q.t - ovr(q); if (gap > 0 && q.a < 25) lift(q, Math.round(Math.min(7, gap * (.16 + .3 * (q.w || .5)) * k))); q.o = ovr(q); };
    for (const id of Object.keys(c.sq)) { for (const q of c.sq[id]) if (q.kid && id !== c.me) grow(q, c.sq[id].indexOf(q) < 11 ? 1.1 : .95); if (id !== c.me) { promote(c, id); for (const q of c.sq[id].slice(11)) if (q.a > 22) { c.sq[id].splice(c.sq[id].indexOf(q), 1); if (ovr(q) > 64 && Math.random() < .5) { if (!toClub(c, q, known(c, q.i) ? 2 : 0)) c.fa.push(q); } else if (Math.random() < .6) c.fa.push(q); } } }
    for (const q of c.sq[c.me]) if (q.kid && q.kp > 4 && q.a < 24) { const g = Math.min(2, q.t - ovr(q)); if (g > 0) { lift(q, g); q.o = ovr(q); if (c.rep && !c.rep.up.includes(q.n)) c.rep.up.push(q.n); } } // he played, so he learned
    for (const q of c.sq[c.me]) delete q.kp;
    for (const q of [...c.fa]) { q.a++; grow(q, .9); const r = Math.random(); if (q.a > 27) c.fa.splice(c.fa.indexOf(q), 1); else if (r < .4) { c.fa.splice(c.fa.indexOf(q), 1); if (r < .15) { c.mk.push({ q, f: '', w: rnd(3, 6), k: 1, nw: 1 }); if (known(c, q.i)) news(c, `${q.n} is back, and looks for a club. See the market.`); } else if (!toClub(c, q, known(c, q.i) ? 2 : 0)) c.fa.push(q); } }
    for (const x of c.px) if (x.q) { const q = x.q; delete x.q; if (find(c, x.i).at === 'gone') { grow(q, .8); q.a++; if (!toClub(c, q, 2)) c.fa.push(q); } }
  }

  /* ---------- the trial ---------- */
  const KEYS = () => ({ t: 0, pass: 0, ok: 0, fwd: 0, shot: 0, on: 0, goal: 0, win: 0, cut: 0, lost: 0, dist: 0, race: 0, long: [], drill: [], fk: [], pen: [] });
  const SPARE = ['Youth', 'Trialist'], PARTS = [['match', 'Trial match'], ['race', 'Sprint race'], ['long', 'Long passes'], ['drill', 'One against one'], ['fk', 'Free kicks'], ['pen', 'Penalties']], REPS = 3, KICKS = 3, RACE = 45, HALF = 150, NUM = [21, 22, 23];
  /* Two teams of youngsters with the same rating, so that only the three make the difference. Two play for one side, one for the other.
     The same seed gives the same trial: leaving and coming back shows the same match. */
  class Trial {
    // parts: another list of tests, for one man who trains alone (js/lost.js)
    constructor(c, st, parts) {
      this.c = c; this.T = c.tt; this.st = st; this.part = -1; this.parts = parts || PARTS; this.lone = !!parts; this.ob = this.T.pr.map(KEYS); const me = base(c.me), op = base(c.vs || c.me), lv = (c.lv || me.ovr) - 11, side = [0, 0, 1];
      const card = (i, n) => { const s = me.squad[i].s.map(v => v), k = (me.squad[i].ovr - lv) | 0, z = s.map(v => clamp(v - k, 30, 95)); return { i, id: 0, name: SPARE[n], pos: POS[i], num: i + 1, s: z, f: 1, ovr: rate(POS[i], z) }; };
      const sq = [0, 1].map(n => POS.map((p, i) => card(i, n))); this.at = this.T.pr.map((x, n) => { const t = side[n], i = POS.indexOf(x.q.p); sq[t][i] = { i, id: x.q.i, name: x.q.n, pos: x.q.p, num: NUM[n], s: x.q.s, f: 1, look: x.q.look, ovr: 0, pr: n }; return [t, i]; });
      this.teams = sq.map((s, n) => ({ ...(n ? op : me), name: n ? c.vs ? op.name : 'Whites' : me.name, squad: s, names: s.map(q => q.name), bench: [] })); const K = KIT.pick(me, op, st); this.kits = K.kits; this.gks = KIT.keepers(me, op, K.kits, st); this.next();
    }
    opts(o) { return Object.assign({ size: 11, level: 1, fouls: 0, half: HALF, flat: true, stadium: this.st, teams: this.teams, kits: this.kits, gks: this.gks, users: [], draw: 'draw', subs: 0, inj: 0, seed: this.T.seed + this.part * 977 }, o); }
    get part0() { return this.part < this.parts.length ? this.parts[this.part][0] : 'end'; } get kind() { const k = this.part0; return k === 'shoot' ? 'drill' : k; } get title() { return this.part < this.parts.length ? this.parts[this.part][1] : ''; }
    dress(m) { m.pr = this.at.map(([t, i], n) => { const p = m.T[t].pl[i]; p.num = NUM[n]; return p; }); return m; }
    // The next part. False when the trial is over.
    next() {
      this.part++; this.cur = -1; this.pend = null; this.lab = ''; const k = this.kind; if (k === 'end') { this.over = true; return false; }
      if (k === 'match') { const m = this.m = this.dress(new Match(this.opts())); m.feat = m.pr; }
      else if (k === 'race' || k === 'long' || k === 'drill') { this.m = this.dress(new Match(this.opts())); this.rep = -1; this[k === 'race' ? 'race0' : k === 'long' ? 'longs' : 'reps'](); }
      else { const list = []; for (let r = 0; r < KICKS; r++) this.at.forEach(([t, i], n) => list.push({ t, i, n, r })); this.m = this.dress(new Match(this.opts({ only: k === 'pen' ? 'pens' : 'fks', queue: list }))); }
      return true;
    }
    // An empty pitch, then only the people a test needs.
    clean() { const m = this.m; m.clearAll(); m.set = null; m.wiped = false; m.lab = null; for (const q of m.P) { q.off = true; q.offT = 0; q.x = 0; q.z = m.HW + 30; q.en = 1; q.fit = 1; q.tired = false; } m.ph = 'play'; m.pt = 0; m.live = 0; m.clock = 0; m.koHold = 0; m.endNow = false; this.tm = 0; this.res = null; this.idle = 0; return m; }
    // All three side by side over the same distance.
    race0() { const m = this.clean(), x0 = -RACE / 2; m.pr.forEach((p, n) => { p.off = false; m.put(p, x0, (n - 1) * 4, 0); }); m.ball.x = 0; m.ball.z = -m.HW + 1; this.cur = -1; this.lab = 'Ready'; this.fin = 0; m.lab = () => { const go = this.tm > 1.6; m.ball.idle = 0; for (const p of m.pr) { const out = p.x > RACE / 2 + 5; p.wz = 0; p.wx = go && !out ? 8.35 * p.spd * (p.x > RACE / 2 ? .5 : 1) : 0; p.h = 0; } }; }
    raceTick() { const m = this.m, t = this.tm - 1.6; this.lab = t < 0 ? 'Ready' : this.fin > 2 ? 'Finished' : 'Go!'; m.pr.forEach((p, n) => { const o = this.ob[n]; if (!o.race && p.x >= RACE / 2) { o.race = Math.round((t - (p.x - RACE / 2) / Math.max(1, p.vx)) * 100) / 100; this.fin++; } }); if (this.fin > 2 && !this.res) { this.res = 1; this.tm = 1.6; } return !!this.res && this.tm > 3.8; }
    // A long ball to a man who stands still. How far beside him does it come down?
    longs() {
      if (++this.rep >= this.T.pr.length * REPS) return false; const n = this.cur = Math.floor(this.rep / REPS), go = this.rep % REPS, m = this.clean(), p = m.pr[n], d = m.T[p.team].dir, to = [[25, -12], [31, 9], [36, -3]][go], q = m.T[p.team].pl.find((k, i) => i > 0 && !m.pr.includes(k)); p.off = q.off = false; m.put(p, -16 * d, 0, d > 0 ? 0 : Math.PI); this.spot = { x: (to[0] - 16) * d, z: to[1] }; m.put(q, this.spot.x, this.spot.z, d > 0 ? Math.PI : 0); m.give(p); this.lab = `Pass ${go + 1} of ${REPS}`; this.gone = 0; this.high = 0;
      m.lab = () => { for (const k of [p, q]) { k.wx = k.wz = 0; } const b = m.ball; if (!this.gone && this.tm > .8) { this.gone = 1; m.setSt(p, 1, .5); p.sa = 1; m.lobTo(p, this.spot.x, this.spot.z, q, .055, { free: true }); } else if (this.gone && !this.res) { if (b.y > 1) this.high = 1; if (this.high && b.y < .4 || b.owner && b.owner !== p || this.tm > 5) { const e = Math.round(hyp(b.x - this.spot.x, b.z - this.spot.z) * 10) / 10; this.ob[n].long.push(e); this.res = { txt: e < 1 ? 'Right to his feet' : `${e.toFixed(1)} m away`, good: e < 1.5 }; this.tm = 0; } } }; return true;
    }
    longTick() { return !!this.res && this.tm > 1.2 && !this.longs(); }
    // One against one: attackers and midfielders have to score, defenders have to stop a striker. Three goes each, from the same places.
    reps() {
      if (++this.rep >= this.T.pr.length * REPS) { return false; } const n = this.cur = Math.floor(this.rep / REPS), go = this.rep % REPS, m = this.clean(), p = m.pr[n], t = p.team, HL = m.HL, z = [-7, 7, 0][go]; this.def = !this.lone && LINES[0].includes(p.pos); this.sh = null;
      const on = (q, team, u, z2) => { const d = m.T[team].dir; q.off = false; m.put(q, u * d, z2, q.team === team ? (d > 0 ? 0 : Math.PI) : d > 0 ? Math.PI : 0); }, me = i => m.T[t].pl[i], op = i => m.T[1 - t].pl[i]; on(me(0), t, -HL + 1.5, 0); on(op(0), 1 - t, -HL + 1.5, 0); let b = p;
      if (this.def) { const k = [9, 8, 10].map(op).find(q => !m.pr.includes(q)); on(p, 1 - t, HL - 22, z * .6); b = k; on(b, 1 - t, HL - 31, z); } else { const k = [2, 3, 1].map(op).find(q => !m.pr.includes(q)); on(p, t, HL - 31, z); on(k, t, HL - 22, z * .6); }
      if (this.part0 === 'shoot') { for (const q of m.T[1 - t].pl) if (!q.gk) { q.off = true; q.z = m.HW + 30; } } m.give(b); this.lab = this.part0 === 'shoot' ? `Shot ${go + 1} of ${REPS}` : `${this.def ? 'Stop the striker' : 'Beat the defender'}, ${go + 1} of ${REPS}`; return true;
    }
    done(txt, good) { if (this.res) return; this.res = { txt, good }; this.tm = 0; const o = this.ob[this.cur]; (this.part0 === 'shoot' ? o.shoot = o.shoot || [] : o.drill).push([good ? 1 : 0, txt]); }
    // One sixtieth of a second. Gives the events for the screen; new: the picture has to be built again.
    step() {
      const m = this.m; if (this.over) return { ev: [] }; for (const T of m.T) T.pow = 0; /* no super shots here */ const own = m.ball.owner; if (!(this.kind === 'drill' && this.res && m.ph !== 'play' && m.ph !== 'goal')) m.step([]); /* a try that is over does not go on with a throw-in */ const L = m.ev.splice(0), out = []; let nw = false;
      for (const e of L) { this.see(e, own); if (e.t === 'replay') { m.resume(); continue; } if (e.t === 'half' || e.t === 'end' || e.t === 'draw') { nw = true; continue; } if (['drill', 'race', 'long'].includes(this.kind) && ['wipe', 'restart', 'kickoff', 'out', 'whistle'].includes(e.t)) continue; out.push(e); }
      if (this.kind === 'race' || this.kind === 'long') { this.tm += DT; nw = this.kind === 'race' ? this.raceTick() : this.longTick(); } else if (this.kind === 'drill') nw = this.drillTick() || nw; else if (this.kind !== 'match' && m.set) { const n = m.pr.indexOf(m.set.taker); if (n >= 0) this.cur = n; }
      if (m.ph === 'play') m.pr.forEach((p, n) => { if (p.off) return; const v = hyp(p.vx, p.vz), o = this.ob[n]; if (this.kind === 'match') o.dist += v * DT; });
      if (this.kind === 'match' && m.ph === 'play' && m.clock > m.o.half - .5 && m.o.half < HALF + 45 && Math.min(...this.ob.map(o => o.t)) < 6) m.o.half += 5; // somebody hardly had the ball: play a little longer
      return { ev: out, next: nw };
    }
    see(e, own) {
      const m = this.m, i = q => m.pr.indexOf(q), o = q => this.ob[i(q)], k = this.kind;
      if (e.t === 'touch') { const P = this.pend; if (o(e.p) && k === 'match') o(e.p).t++; if (P && P !== e.p) { const w = o(P); if (w && k === 'match') { if (P.team === e.p.team) { w.ok++; if (m.u(P.team, e.p.x) > this.pu + 4) w.fwd++; } } if (k === 'match' && o(e.p) && P.team !== e.p.team) o(e.p).cut++; this.pend = null; } }
      else if (e.t === 'pass') { this.pend = e.p; this.pu = m.u(e.p.team, e.p.x); if (o(e.p) && k === 'match') o(e.p).pass++; }
      else if (e.t === 'shot') { this.sh = e.p; this.pend = null; if (o(e.p) && k === 'match') o(e.p).shot++; }
      else if (e.t === 'save' && k === 'match') { if (o(this.sh)) o(this.sh).on++; this.sh = null; }
      else if (e.t === 'goal') { if (k === 'match') { if (!e.og && o(e.p)) { o(e.p).goal++; o(e.p).on++; } } else if (k === 'drill') this.def ? this.done('Beaten, goal', false) : this.done('Goal', true); }
      else if (e.t === 'win') { if (k === 'match') { if (o(e.p)) o(e.p).win++; if (own && own !== e.p && o(own)) o(own).lost++; } }
      else if (e.t === 'sokick' && o(e.p)) { const b = m.ball, saved = b.held || Math.abs(b.x) < m.HL - .1; o(e.p)[k].push([e.ok ? 1 : 0, e.ok ? 'Goal' : saved ? 'Saved' : 'Missed', this.off]); } else if (e.t === 'setshot' && o(e.p) && k !== 'match') { const a = m.lastSet.shot, w = m.ball.shot; this.off = a && a.ax != null && w ? Math.round(hyp(w.tz - a.ax, w.ty - a.ay) * 10) / 10 : null; }
    }
    drillTick() {
      const m = this.m, b = m.ball, p = m.pr[this.cur]; this.tm += DT; if (this.res) return this.tm > 1.5 && !this.reps(); const o = b.owner, s = b.shot;
      if (!this.def) { if (o && o.team !== p.team) { this.idle += DT; if (this.idle > .35) this.done(o.gk ? (this.sh ? 'Saved' : 'Keeper took it') : 'Lost the ball', false); } else if (o) this.idle = 0; if (m.ph === 'out') this.done(this.sh ? 'Shot wide' : 'Ran out', false); if (this.tm > 8) this.done('Too slow', false); }
      else { if (o && o.team === p.team) { this.idle += DT; if (this.idle > .3) this.done(o === p ? 'Won the ball' : this.sh ? 'Shot, saved' : 'No danger', o === p || !this.sh); } if (m.ph === 'out') this.done(this.sh ? 'Shot, wide' : 'Forced him out', !this.sh); if (this.tm > 8) this.done('Held him up', true); }
      if (s || m.ph === 'play') return false; if (m.ph === 'foul' || m.ph === 'dead' || m.ph === 'aim') this.done('Foul', false); return false;
    }
    // Without pictures to the end of this part. What happens is the same.
    rush() { const part = this.part; let g = 0; while (this.part === part && !this.over && g++ < 60000) if (this.step().next) this.next(); }
    save() { this.T.pr.forEach((x, n) => { x.ob = this.ob[n]; }); if (this.T.st === 'new') this.T.st = 'seen'; }
  }
  const mean = l => l.reduce((a, x) => a + x, 0) / l.length;
  // What anybody could write down who watched. Never a rating.
  function facts(o) {
    if (!o) return []; const yes = l => l.filter(x => x[0]).length, L = []; if (o.t || o.pass) L.push(['Touches', Math.max(o.t, o.pass + o.shot)], ['Passes that arrived', `${o.ok} of ${o.pass}`], ['Of those, forward', o.fwd], ['Shots, on target', `${o.shot}, ${o.on}`], ['Goals', o.goal], ['Balls won', o.win + o.cut], ['Balls lost', o.lost]); if (o.race) L.push([`Sprint, ${RACE} m`, `${o.race.toFixed(2)} s`]); if (o.long && o.long.length) L.push(['Long passes land', `${mean(o.long).toFixed(1)} m away`, o.long.map(x => `${x.toFixed(1)} m`).join(', ')]);
    for (const [k, n] of [['shoot', 'Shots'], ['drill', 'One against one'], ['fk', 'Free kicks'], ['pen', 'Penalties']]) if (o[k] && o[k].length) L.push([n, `${yes(o[k])} of ${o[k].length}`, o[k].map(x => x[1]).join(', ')]); const E = [...o.fk, ...o.pen].map(x => x[2]).filter(x => x != null); if (E.length) L.push(['Kicks miss his target by', `${mean(E).toFixed(1)} m`]); return L;
  }

  G.SCOUT = { invite, youngster, toClub, base, ensure, make3, waiting, sign, close, find, known, goals, tick, season, facts, Trial, LONG, PARTS, NUM, news, REPS, KICKS }; if (typeof module !== 'undefined') module.exports = G.SCOUT; void SIZES;
})(typeof window !== 'undefined' ? window : globalThis);

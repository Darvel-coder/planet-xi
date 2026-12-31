/* PLANET XI - The Lost Talent Investigation: somebody the football world forgot still trains alone, somewhere in a city.
   Who he is comes from this career when it can: a youngster I turned down, or a professional who lost his place, here or at another club. Only rules here;
   js/press.js writes the story, js/lostview.js builds the place, js/main.js lets me drive there.
   cfg.car.lost = { v, last (season of the last story), cur (the open story), pool [professionals who lost their place], old [stories that are told, and how it went on], ev [what the newspaper has not written yet], n } */
(function (G) {
  'use strict';
  const { TEAMS, POS } = G.PXI, CAR = G.CAR, SC = G.SCOUT, LEA = G.LEA, base = id => TEAMS.find(t => t.id === id), ovr = CAR.ovr, rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), pick = l => l[Math.floor(Math.random() * l.length)], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const GAP = 2, CHANCE = .067, STAY = 4, FEE = 150, WATCH = 100; // two quiet seasons, then a small chance after every match: once in about four seasons
  // Where he trains. The road to it hangs on a crossing of the outer road (js/city.js). sun: seconds of light, a little more than a good drive takes.
  const PLACE = {
    S: { n: 'Old Mill Pitch', w: 'Mill lane', at: 'S', x: 388, z: 412, t: 'behind the old mill', sun: 68 },
    Q: { n: 'Quarry Ground', w: 'Quarry lane', at: 'Q', x: 232, z: 412, t: 'at the bottom of an empty quarry', sun: 58 },
    T: { n: 'Hilltop Field', w: 'Hill lane', at: 'T', x: 568, z: 448, t: 'on a hill where nobody goes', sun: 80 }
  };
  function ensure(c) { if (c.lost && c.lost.v === 1) return false; c.lost = { v: 1, last: c.lea.no - 1, cur: null, pool: [], old: [], ev: [], n: 0 }; return true; }
  // A professional lost his place or was sold to nowhere. Clubs forget him. This list does not.
  function out(c, q, id, why) { if (!c.lost || !q || !q.i || q.p === 'GK' || q.a > 31 || q.a < 21 || ovr(q) < 66) return; const L = c.lost; if (L.pool.some(x => x.q.i === q.i)) return; L.pool.push({ q: { i: q.i, n: q.n, p: q.p, s: [...q.s], a: q.a, t: q.t, look: q.look }, id, why, s: c.lea.no }); while (L.pool.length > 10) L.pool.shift(); }

  /* ---------- who ---------- */
  const down = (q, n) => { const want = Math.max(48, ovr(q) - n); let g = 0; while (ovr(q) > want && g++ < 200) { const i = rnd(0, 5); q.s[i] = Math.max(28, q.s[i] - 1); } };
  const up1 = q => { const o = ovr(q); let g = 0; while (ovr(q) === o && g++ < 30) { const i = rnd(0, 5); q.s[i] = Math.min(97, q.s[i] + 1); } };
  function who(c) {
    const l = c.lea, used = new Set(c.lost.old.map(x => x.i)), gone = i => SC.find(c, i).at === 'gone' || SC.find(c, i).at === 'away', A = (c.fa || []).filter(q => SC.known(c, q.i) && SC.known(c, q.i).no < l.no && q.a > 17 && q.a < 28 && !used.has(q.i) && q.p !== 'GK').map(q => ({ kind: 'no', q, x: SC.known(c, q.i) })), B = c.lost.pool.filter(x => !used.has(x.q.i) && gone(x.q.i) && x.q.a + l.no - x.s < 33).map(x => ({ kind: 'pro', x })), k = A.length && (!B.length || Math.random() < .5) ? pick(A) : B.length ? pick(B) : null; let q, o;
    if (k && k.kind === 'no') { q = k.q; c.fa = c.fa.filter(y => y !== q); o = { kind: 'no', from: c.me, s: k.x.no, note: k.x.note || '', was: 0 }; q.t = clamp(Math.max(ovr(q), q.t + rnd(-4, 8)), 50, 95); }
    else if (k) { const x = k.x; c.lost.pool = c.lost.pool.filter(y => y !== x); q = { ...x.q, s: [...x.q.s], a: x.q.a + l.no - x.s, d: 0, g: 0, m: 0, r: 0 }; const was = ovr(q); down(q, rnd(3, 8)); q.t = clamp(was + rnd(-6, 4), ovr(q), 94); o = { kind: 'pro', from: x.id, s: x.s, why: x.why, was }; if (!q.look) q.look = { f: x.id, h: x.id, c: '#ffffff' }; }
    else { q = SC.youngster(c, pick(POS.slice(1))); q.a = rnd(19, 22); q.t = Math.max(ovr(q), q.t + rnd(-3, 4)); o = { kind: 'ac', from: c.me, s: 0, was: 0 }; }
    q.lost = 1; q.kid = 1; q.hp = 1; q.lh = 1; q.w = Math.round((.35 + Math.random() * .65) * 100) / 100; q.o = ovr(q); delete q.inj; delete q.f; delete q.sore; delete q.ls; return { ...o, q };
  }
  function start(c) { const w = who(c), q = w.q, k = pick(Object.keys(PLACE)); c.lost.last = c.lea.no; c.lost.cur = { ...w, i: q.i, n: q.n, p: q.p, a: q.a, look: q.look, at: 'open', left: STAY, place: k, seed: rnd(1, 1e9), town: q.look.f !== c.me ? q.look.f : pick(TEAMS.filter(t => t.id !== c.me)).id, s0: c.lea.no }; return c.lost.cur; }

  /* ---------- after every match ---------- */
  function tick(c, r) {
    ensure(c); const L = c.lost, S = L.cur, l = c.lea; L.n++; for (const D of L.old) follow(c, D, r); grow(c, r);
    if (S) {
      if (S.at === 'wait') { S.ob = scout(c, S); S.at = 'seen'; S.how = 'scout'; L.ev.push({ k: 'report' }); } else if (S.watch === 1 && S.at === 'seen') { S.watch = 2; const w = 8, r2 = Math.random(), o = ovr(S.q), a = Math.max(o, Math.round(S.q.t - w * r2)); S.est = [clamp(o - 1 - rnd(0, 1), 40, 97), clamp(o + 1 + rnd(0, 1), 40, 97), a, Math.min(97, a + w)]; L.ev.push({ k: 'watch' }); }
      if (S.at === 'trial') { const f = SC.find(c, S.i); if (f.at === 'mine') close(c, 'mine'); else if (SC.known(c, S.i) && !(c.tt && c.tt.st !== 'done' && c.tt.pr.some(x => x.q.i === S.i))) close(c, 'sent'); } else if (--S.left < 1 || l.end) leave(c);
      return;
    }
    if (!l.end && (c.size || 11) === 11 && l.no - L.last >= GAP && Math.random() < CHANCE) { start(c); L.ev.push({ k: 'new' }); }
  }
  // Nobody of mine took him. The better he is, the more likely another club has seen it too.
  function leave(c) { const S = c.lost.cur, q = S.q, see = clamp(.38 + (q.t - base(c.me).ovr) * .03, .2, .8), yes = Math.random() < see && SC.toClub(c, q, 0); if (!yes) c.fa.push(q); close(c, yes ? 'club' : 'none'); }
  function close(c, end) { const L = c.lost, S = L.cur, f = SC.find(c, S.i), D = { i: S.i, n: S.n, p: S.p, look: S.look, kind: S.kind, from: S.from, s: S.s, place: S.place, s0: S.s0, how: S.how || (S.no ? 'no' : 'read'), end, a: S.a, id: f.id || '', on: {} }; L.old.unshift(D); L.old.length = Math.min(L.old.length, 6); L.cur = null; L.ev.push({ k: 'end', i: D.i, end, id: D.id }); }
  /* He needs matches, not only talent. A man who was away for years gets a little better with every match he plays, until he is what he can be.
     The young ones grow between the seasons like everybody else from the trials (js/scout.js). */
  function grow(c, r) { const on = new Set((r && r.marks || []).map(m => m[0])); for (const id of Object.keys(c.sq)) c.sq[id].forEach((q, n) => { if (!q.lost || q.a < 23 || ovr(q) >= q.t) return; if ((id === c.me ? on.has(q.i) : n < 11) && Math.random() < .2 + .35 * (q.w || .5)) { up1(q); } }); }

  /* ---------- what became of him ---------- */
  function follow(c, D, r) {
    if (D.done) return; const L = c.lost, l = c.lea, f = SC.find(c, D.i), q = f.q, say = (k, x = {}) => { L.ev.push({ k, i: D.i, ...x }); }, S = D.on, was = D.id;
    if (f.at === 'mine' || f.at === 'club') {
      D.a = q.a; D.away = 0; const id = f.at === 'mine' ? c.me : f.id; if (id !== was) { if (was || D.end === 'none' || D.end === 'sent') say(id === c.me ? 'come' : 'move', { id, was }); D.id = id; } const G0 = l.sc[id + '|' + q.n] || 0, best = c.sq[id].slice(0, 11).map(ovr).sort((a, b) => b - a)[2];
      if (id === c.me) { if (!S.goal && (r.mine || []).includes(q.n)) { S.goal = 1; say('goal', { g: r.rival }); } const m = q.m ? q.r / q.m : 0; if (!S.judge && q.m >= 5) { S.judge = 1; say(ovr(q) >= best ? 'star' : m >= 6.6 ? 'solid' : 'flop', { m: Math.round(m * 10) / 10, o: ovr(q), g: q.g, n: q.m }); if (ovr(q) >= best) S.star = 1; } }
      else if (r.rival === id && S.vs !== l.no && (r.theirs || []).includes(q.n)) { S.vs = l.no; say('vs', { id }); }
      if (!S.star && c.sq[id].indexOf(q) < 11 && (ovr(q) >= best && ovr(q) >= base(c.me).ovr || G0 >= 6)) { S.star = 1; say('star', { o: ovr(q), g: G0, id }); }
      const e = l.end; if (e) { const won = id === c.me ? e.won.length && q.m > 2 ? e.won[0] : '' : c.sq[id].indexOf(q) < 11 ? id === e.champ ? 'Solar League' : id === e.cw ? 'Champions Cup' : '' : ''; if (won && S.cup !== id) { S.cup = id; say('cup', { id, won }); } }
    } else if (f.at === 'gone') { D.away = (D.away || 0) + 1; if (D.a > 34) { D.done = 1; say('end', { end: 'retire', was }); } else if (D.away > 3) { D.done = 1; } } else if (was && f.at === 'market' && !D.mk) { D.mk = 1; D.id = ''; }
  }
  function season(c) {
    ensure(c); const L = c.lost; for (const q of c.sq[c.me]) if (q.lost && q.lh && q.pn !== c.lea.no) delete q.lh; // after a season at my club everybody knows what he can do
    for (const D of L.old) { if (D.done) continue; const f = SC.find(c, D.i); if (f.q) D.a = f.q.a; else if (f.at === 'gone') { D.a++; if (D.a > 35) { D.done = 1; L.ev.push({ k: 'end', i: D.i, end: 'retire', was: D.id }); } } }
    for (const x of L.pool) void x; if (L.cur) L.cur.left = Math.max(1, L.cur.left);
  }

  /* ---------- watching him ----------
     The trial of js/scout.js with one man: shooting, dribbling, free kicks, penalties. People who live there help: one stands in goal, four make a wall. What he does comes from his numbers. */
  const LONE = [['shoot', 'Shooting', 'A neighbour stands in goal'], ['drill', 'Dribbling', 'Past another neighbour, then the goal'], ['fk', 'Free kicks', 'Four neighbours make the wall'], ['pen', 'Penalties', 'Three of them']];
  class Solo extends SC.Trial {
    constructor(c, x, st, late) { const T = { pr: [x], seed: x.seed, st: 'new' }; super({ me: x.from || c.me, vs: x.town, lv: base(c.me).ovr, tt: T }, st, late ? [LONE[0], LONE[3]] : LONE); }
    save() { this.T.pr[0].ob = this.ob[0]; }
  }
  const solo = (c, S, st, late) => new Solo(c, S.note === undefined ? Object.assign(S, { note: '', mk: '', fee: 0 }) : S, { ...st, bare: 1 }, late);
  // The same training, played without pictures. A scout sees what I would see, with other kicks on another day.
  function scout(c, S) { const t = solo(c, { ...S, seed: S.seed ^ 0x2f6e2b1 }, G.PXI.STADIUMS.find(x => x.id === LEA.HOME[S.town]) || G.PXI.STADIUMS[0], false); let g = 0; while (!t.over && g++ < 12) t.rush(); return t.ob[0]; }

  /* ---------- my decision ---------- */
  const act = {
    scout(c, S) { if (S.at !== 'open') return { no: 'That is no longer possible.' }; if (c.coins < FEE) return { no: `You need ${FEE - c.coins} more coins.` }; c.coins -= FEE; S.at = 'wait'; S.no = 0; return { say: 'The scout is on his way. He writes after your next match' }; },
    no(c, S) { S.no = 1; return { say: S.at === 'open' ? 'You leave it. Maybe somebody else goes there' : 'No offer. He goes on training' }; }, yes(c, S) { delete S.no; return {}; },
    watch(c, S) { if (S.watch) return { no: 'The scout has already watched him.' }; if (c.coins < WATCH) return { no: `You need ${WATCH - c.coins} more coins.` }; c.coins -= WATCH; S.watch = 1; S.left = Math.max(S.left, 2); delete S.no; return { say: 'The scout stays there until after your next match' }; },
    // n: which of the three goes
    invite(c, S, n) { const no = SC.invite(c, S.q, n); if (no) return { no }; const x = c.tt.pr.find(y => y.q.i === S.i); if (S.a > 22) x.fee = Math.max(x.fee, Math.round(CAR.price(S.q) * .85 / 10) * 10); x.lost = 1; x.note = S.note || ''; x.mk = S.mk || ''; S.at = 'trial'; delete S.ask; delete S.no; delete S.q; return {}; }
  };
  const force = c => { ensure(c); if (c.lea.end) return 'Not at the end of a season.'; if (c.lost.cur) return 'There is already an open story. Look into the newspaper.'; start(c); c.lost.ev.push({ k: 'new' }); return ''; };

  G.LOST = { ensure, out, tick, season, solo, scout, act, force, PLACE, LONE, FEE, WATCH, STAY, start, leave }; if (typeof module !== 'undefined') module.exports = G.LOST;
})(typeof window !== 'undefined' ? window : globalThis);

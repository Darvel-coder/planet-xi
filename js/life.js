/* PLANET XI - what happens at the other clubs between two matches: injuries, tired and rested teams, new faces, and players who can leave.
   This runs once after every match of mine, inside CAR.after, and it never asks whether anybody reads the newspaper. js/press.js only writes down what is here.
   cfg.car.life = { v, xi { club: names of the team that would play now }, was { the same one match ago }, rest [clubs that had a week off], op [players who can leave], gone [how that ended], pl my plan for one match, n } */
(function (G) {
  'use strict';
  const { TEAMS, POS, PICK, LABEL, LABELG, HURT, rate } = G.PXI, LEA = G.LEA, CAR = G.CAR, base = id => TEAMS.find(t => t.id === id), ovr = CAR.ovr, rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), pick = l => l[Math.floor(Math.random() * l.length)], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), key = c => `${c.lea.no}|${c.lea.wk}`;
  const HURTS = .3, LIVE = .23, OPEN = 2; // injuries: the same number and the same rule as in js/engine.js (risk). LIVE: the part of a match in which the ball is in play, measured there; how many players look for a new club at the same time
  const names = (c, id) => CAR.team(c, id).names;
  function ensure(c) { if (c.life && c.life.v === 1) return false; c.life = { v: 1, xi: {}, was: {}, rest: [], op: [], gone: [], pl: null, n: 0 }; snap(c); c.life.was = { ...c.life.xi }; return true; }
  function snap(c) { for (const t of TEAMS) if (t.id !== c.me && c.sq[t.id]) c.life.xi[t.id] = names(c, t.id); }

  /* ---------- once after every match of mine ---------- */
  function tick(c, r) {
    ensure(c); const L = c.life, l = c.lea; L.n++; L.seen = r.rival; L.hit = r.hits || []; L.was = { ...L.xi }; L.back = []; L.gone = L.gone.filter(x => L.n - x.t < 3);
    if (r.key) { const cal = LEA.cal(l), [no, w0] = r.key.split('|').map(Number), end = no === l.no ? (l.end ? cal.length : l.wk) : w0 + 1; for (let w = w0; w < end; w++) { week(c, cal[w], r.inj ?? 1, w === w0); if (w > w0) for (const q of c.sq[c.me]) if (q.inj && --q.inj.w < 1) { delete q.inj; q.sore = 2; } } } // a week off heals my players too
    offers(c, r); snap(c);
  }
  // One week: who was injured gets better, who played can get hurt and has tired legs.
  function week(c, code, inj, first) {
    const l = c.lea, n = +code[1], G0 = code[0] === 'L' ? l.fx.flatMap(f => f[n] || []) : l.cup[n] || [], on = new Set(G0.flatMap(g => [g.a, g.b])), busy = new Set([...c.mk.map(m => m.q.i), ...c.life.op.map(o => o.i)]); c.life.rest = [];
    for (const t of TEAMS) { const sq = c.sq[t.id]; if (t.id === c.me || !sq) continue; for (const q of sq) if (q.inj && --q.inj.w < 1) { delete q.inj; q.sore = 2; c.life.back.push(q.i); } else if (q.sore && !--q.sore) delete q.sore; if (!on.has(t.id)) { c.life.rest.push(t.id); for (const q of sq) q.f = .98; continue; }
      sq.forEach((q, i) => { q.f = i < 11 ? clamp(.92 + (q.s[5] - 74) * .0015 + (Math.random() - .5) * .03, .87, .96) : .96; });
      // The club I played against: what happened in that match really happened. Everybody else: the same risk for every man as in a match on the pitch.
      if (first && t.id === c.life.seen) { for (const h of c.life.hit) { const q = sq.find(x => x.i === h.i); if (q && !q.inj && !busy.has(q.i)) q.inj = { k: h.n, w: h.w }; } continue; }
      if (inj) sq.slice(0, 11).forEach((q, i) => { if (q.inj || busy.has(q.i)) return; const risk = (i ? 1 : .2) * HURTS / 11 * (inj > 1 ? 3 : 1) * clamp(1 + (74 - q.s[5]) * .02, .5, 1.6) * (q.sore ? 1.6 : 1) * LIVE; if (Math.random() < risk) { let k = 0, h = Math.random() * 100; while (k < 9 && (h -= HURT[k][1]) > 0) k++; q.inj = { k, w: HURT[k][2] }; } }); }
  }
  // The last league results of a club, newest first: 'w', 'd', 'l'.
  function form(c, id) { const l = c.lea, d = l.div[0].includes(id) ? 0 : 1; return l.fx[d].map(f => f.find(g => g.s && (g.a === id || g.b === id))).filter(Boolean).map(g => { const x = Math.sign(g.s[0] - g.s[1]) * (g.a === id ? 1 : -1); return x > 0 ? 'w' : x < 0 ? 'l' : 'd'; }).reverse(); }

  /* ---------- players who can leave ---------- */
  /* Every reason has to be true on that day. k: what the club asks, compared with his value. It is not on the market page: clubs do not shout about it.
     When the time is over he signs for another club that really has a weaker man there, or he stays. */
  const at = (c, i) => { for (const id of Object.keys(c.sq)) { const n = c.sq[id].findIndex(q => q.i === i); if (n >= 0) return { id, n, q: c.sq[id][n] }; } return null; };
  function why(c) {
    const out = [], taken = new Set([...c.mk.map(m => m.q.i), ...c.life.op.map(o => o.i)]); for (const t of TEAMS) {
      const sq = c.sq[t.id]; if (t.id === c.me || !sq) continue; const f = form(c, t.id), top = [...sq.slice(0, 11)].sort((a, b) => ovr(b) - ovr(a)).slice(0, 3), old = [...sq.slice(0, 11)].sort((a, b) => b.a - a.a)[0];
      const add = (q, w, k, v) => { if (!q.inj && !taken.has(q.i)) out.push({ i: q.i, f: t.id, why: w, k, v }); };
      if (old.a > 30) add(old, 'age', rnd(76, 86) / 100, 1); if (f.length > 2 && f.slice(0, 3).join('') === 'lll') for (const q of top) add(q, 'row', rnd(98, 112) / 100, 2); for (const q of sq.slice(11)) { const m = sq.slice(0, 11).filter(x => x.p === q.p).sort((a, b) => ovr(a) - ovr(b))[0]; if (m && ovr(m) > ovr(q)) add(q, 'stuck', rnd(78, 88) / 100, 1.5); }
    } return out;
  }
  function offers(c) {
    const L = c.life; for (const o of [...L.op]) { const p = at(c, o.i); if (p && p.id === c.me) { L.op = L.op.filter(x => x !== o); L.gone.push({ ...o, end: 'mine', t: L.n }); continue; } if (!p && !o.q || p && p.id !== o.f) { L.op = L.op.filter(x => x !== o); continue; } if (--o.w < 1) { L.op = L.op.filter(x => x !== o); const end = move(c, o); if (end === 'stay' && o.q && c.fa) c.fa.push(o.q); L.gone.push({ ...o, q: undefined, end, t: L.n }); } }
    if (c.lea.end) return; while (L.free && L.free.length) { const { q, from } = L.free.shift(); if (L.op.length < OPEN + 1 && ovr(q) > 62) add(c, { i: q.i, f: '', q, from, why: 'place', k: rnd(76, 86) / 100 }); }
    if (L.op.length < OPEN && Math.random() < .42) { const W = why(c); let x = Math.random() * W.reduce((a, o) => a + o.v, 0), o = W.find(y => (x -= y.v) <= 0); if (o) { delete o.v; add(c, o); } }
  }
  function add(c, o) { const q = o.q || at(c, o.i).q; c.life.op.push({ ...o, n: q.n, p: q.p, w: rnd(2, 3), s: c.lea.no }); }
  // Nobody of mine called. Which club has a weaker man in his place? Two of the best fits, one of them takes him.
  function move(c, o) {
    const p = at(c, o.i), q = p ? p.q : o.q; if (q.inj) return 'stay'; const T = TEAMS.filter(t => t.id !== c.me && t.id !== o.f && t.id !== o.from && c.sq[t.id]).map(t => { const l = c.sq[t.id].slice(0, 11), n = l.map((x, i) => i).filter(i => l[i].p === q.p && !c.life.gone.some(x => x.i === l[i].i && x.t === c.life.n)).sort((a, b) => ovr(l[a]) - ovr(l[b]))[0]; return { id: t.id, n, d: n === undefined ? -9 : ovr(q) - ovr(l[n]) }; }).filter(x => x.d > 0).sort((a, b) => a.d - b.d); if (!T.length) return 'stay';
    const t = pick(T.slice(0, 3)); if (G.LOST) G.LOST.out(c, c.sq[t.id][t.n], t.id, 'place'); c.sq[t.id][t.n] = q; if (p) { if (p.n > 10) c.sq[o.f].splice(p.n, 1); else c.sq[o.f][p.n] = CAR.born(c, q.p, ovr(q) - rnd(1, 4), rnd(19, 27)); } delete q.ls; return t.id;
  }
  // I call the club: now he stands on my market page, for as long as he can leave.
  function call(c, i) { const o = c.life && c.life.op.find(x => x.i === i); if (!o) return 'He is no longer there.'; const p = at(c, i), q = p ? p.q : o.q; if (!c.mk.some(m => m.q.i === i)) c.mk.unshift({ q, f: o.f, w: o.w, k: o.k, nw: 1 }); o.call = 1; return ''; }
  // A new season: everybody starts again, and what was open is over.
  function season(c) { ensure(c); const L = c.life; for (const o of L.op) if (o.q && !at(c, o.i)) c.fa ? c.fa.push(o.q) : 0; L.op = []; L.gone = []; L.free = []; L.rest = []; L.pl = null; for (const id of Object.keys(c.sq)) if (id !== c.me) for (const q of c.sq[id]) delete q.f; snap(c); L.was = { ...L.xi }; }

  /* ---------- what a good reporter can see about the next opponent ---------- */
  // Who meets whom. Both left sides play on the same side of the pitch, so his left back meets my left wing (measured in the match engine).
  const FACE = { 0: [9, 8, 10], 1: [8, 9], 2: [9, 8], 3: [9, 10], 4: [10, 9] }, MEET = { 5: [5, 6], 6: [7, 5], 7: [6, 5], 8: [1, 2], 9: [2, 3], 10: [4, 3] }, stat = (i, k) => i && k === 5 ? 'strength' : (i ? LABEL : LABELG)[k].toLowerCase();
  function report(c, id, size) {
    ensure(c); const T = CAR.team(c, id), me = CAR.team(c, c.me), on = PICK[size] || PICK[11], sq = c.sq[id], all = CAR.teams(c), avg = (i, k) => all.reduce((a, t) => a + (k === undefined ? t.squad[i].ovr : t.squad[i].s[k]), 0) / all.length, mine = l => { const i = l.find(x => on.includes(x)); return me.squad[i === undefined ? on[1] : i]; };
    const out = sq.slice(0, 11).map((q, i) => ({ q, i })).filter(x => x.q.inj && on.includes(x.i)).map(({ q, i }) => ({ n: q.n, p: POS[i], o: rate(POS[i], q.s), w: q.inj.w, k: HURT[q.inj.k][0], by: T.squad[i].name, bo: T.squad[i].ovr }));
    const was = c.life.was[id] || [], fresh = T.squad.filter((q, i) => on.includes(i) && was.length && !was.includes(q.name) && !out.some(o => o.by === q.name)).map(q => ({ n: q.name, p: q.pos, o: q.ovr, how: (c.life.back || []).includes(q.id) ? 'back' : sq.some(x => x.i === q.id && x.kid) ? 'kid' : 'new' }));
    const goals = n => c.lea.sc[id + '|' + n] || 0, F = on.filter(i => i > 4), top = F.map(i => T.squad[i]).sort((a, b) => goals(b.name) * 1.6 + b.ovr - goals(a.name) * 1.6 - a.ovr), man = s => { if (!s) return null; const L = [0, 1, 2, 3, 5].map(k => [s.s[k] - avg(s.i, k), k]).sort((a, b) => b[0] - a[0]), m = mine(MEET[s.i]), mq = c.sq[c.me].find(q => q.i === m.id), alt = c.sq[c.me].slice(11).filter(q => !q.inj && q.p !== 'GK' && mq && rate(m.pos, q.s) >= m.ovr - 6 && q.s[0] >= m.s[0] + 4).sort((a, b) => b.s[0] - a.s[0])[0]; return { n: s.name, p: s.pos, i: s.i, o: s.ovr, g: goals(s.name), k: L[0][1], v: s.s[L[0][1]], kn: stat(1, L[0][1]), pace: s.s[0], me: { n: m.name, p: m.pos, pace: m.s[0], def: m.s[4] }, alt: alt ? { n: alt.n, p: alt.p, pace: alt.s[0], o: rate(m.pos, alt.s) } : null }; }, star = man(top[0]), two = man(top[1]);
    const D = on.filter(i => i < 5).map(i => ({ q: T.squad[i], i, d: T.squad[i].ovr - avg(i) })).sort((a, b) => a.d - b.d)[0], S = [0, 1, 2, 3, 4, 5].filter(k => D.i ? k !== 1 && k !== 3 : k !== 2).map(k => [D.q.s[k] - avg(D.i, k), k]).sort((a, b) => a[0] - b[0])[0], a = mine(FACE[D.i]);
    const weak = { n: D.q.name, p: D.q.pos, i: D.i, o: D.q.ovr, d: Math.round(D.d), av: Math.round(avg(D.i)), kn: stat(D.i, S[1]), v: D.q.s[S[1]], pace: D.i ? D.q.s[0] : 0, plan: D.i === 0 ? 'shot' : D.i === 1 || D.i === 4 ? 'side' : 'mid', me: { n: a.name, p: a.pos, pace: a.s[0], sho: a.s[1], dri: a.s[3] } };
    return { id, o: T.ovr, full: base(id) ? Math.round(sq.slice(0, 11).reduce((x, q, i) => x + rate(POS[i], q.s), 0) / 11) : T.ovr, out, fresh, star, two, weak, rest: c.life.rest.includes(id), form: form(c, id).slice(0, 3) };
  }
  /* My plan for one match. It costs one training session, because the team trains it. One at a time; before the match it can be taken back.
     mark: my team studies one of their dangerous men. What it does stands in js/engine.js (prep). */
  function plan(c, p) { ensure(c); const L = c.life, old = L.pl && L.pl.key === key(c) ? L.pl : null; if (old) c.tr = Math.min(6, c.tr + 1); if (old && old.k === p.k) { L.pl = null; return 'off'; } if (c.tr < 1) { if (old) c.tr--; return 'none'; } c.tr--; L.pl = { ...p, key: key(c) }; return ''; }
  const planned = c => c && c.life && c.life.pl && c.life.pl.key === key(c) && c.life.pl.k === 'mark' && !c.lea.end ? c.life.pl : null;

  /* ---------- the way to the stadium when I do not drive ---------- */
  /* The club's own driver takes the coach through the traffic of that day. He drives carefully: slower than a good player, no fines. The same matchday always ends the same way.
     A closed road nobody told him about costs him a few seconds more. */
  const ON = .85; // on the road the numbers of the map already count the first street
  function ride(o, from) {
    const C = G.CITY, R = C.seeded((o.seed ^ 0x5bd1e995) >>> 0), u = (R() + R()) / 2, est = q => { const a = q.mid * 1.03, b = Math.max(a + 1, q.hi * 1.38); return a + (b - a) * u; }; if (from) { const g = from.gps, L = [...(g.opt || [])].sort((a, b) => a.mid - b.mid), q = L.find(x => o.plan && x.w.type === o.plan) || L[0], w = from.van.nr.r, now = q ? { mid: Math.min(g.eta, q.mid + Math.max(0, w.L - from.van.nr.s) / w.me), hi: Math.min(g.hi, q.hi + Math.max(0, w.L - from.van.nr.s) / w.me) } : { mid: g.eta, hi: g.hi }, t = est({ mid: now.mid * ON, hi: now.hi * ON }) + (from.law && from.law.busy ? 20 : 0); return { left: from.clock - t, t: from.t + t, way: [...new Set([...from.route, ...g.path.map(w => w.type)])].filter(x => x === 'hw' || x === 'city' || x === 'out') }; }
    const T = new C.Ride({ ...o, fan: null }), L = [...T.gps.opt].sort((a, b) => a.mid - b.mid), q = L.find(x => o.plan && x.w.type === o.plan) || L[0], t = est(q) + (o.close && !o.plan ? 5 : 0); return { left: T.clock - t, t, way: [q.w.type] };
  }
  // What the arrival does to my team. fit: stamina at kick-off, cap: how much sprint they have while the legs are cold, cold: how long, as a part of one half. fresh: how long warm legs tire a third more slowly.
  const WARM = { early: { fit: .02, fresh: .45 }, ontime: {}, rushed: { fit: -.02, cap: .92, cold: .11 }, late: { fit: -.05, cap: .82, cold: .22 } };

  // Admin panel only: makes something happen now. With a club: one of its players gets injured. Without: a player who has a true reason can leave.
  function test(c, id) { ensure(c); if (id) { const T = c.sq[id].slice(5, 11).filter(q => !q.inj && !c.mk.some(m => m.q.i === q.i)), q = pick(T); if (!q) return ''; q.inj = { k: rnd(0, 9), w: 2 }; snap(c); return q.n; } const W = why(c), o = pick(W); if (!o) return ''; delete o.v; add(c, o); return c.life.op[c.life.op.length - 1].n; }

  G.LIFE = { test, ensure, tick, season, report, call, plan, planned, ride, WARM, form, at, key, move, why, FACE, MEET }; if (typeof module !== 'undefined') module.exports = G.LIFE;
})(typeof window !== 'undefined' ? window : globalThis);

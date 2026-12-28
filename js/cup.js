/* PLANET XI - the Planet Cup: eight planets, quarter-final, semi-final, final. Kept in cfg.cup so it can be continued later. */
(function (G) {
  'use strict';
  const { TEAMS } = G.PXI, ROUNDS = ['Quarter-final', 'Semi-final', 'Final'], PLACE = ['dunes', 'storm', 'crater'], str = id => TEAMS.find(t => t.id === id).ovr;
  // rounds[r] is a list of games { a, b, s: [goals, goals] | null, p: true when decided on penalties, w: winner id }
  function make(me) { const o = TEAMS.map(t => t.id).filter(i => i !== me).sort(() => Math.random() - .5), l = [me, ...o], g = []; for (let i = 0; i < 8; i += 2) g.push({ a: l[i], b: l[i + 1], s: null }); return { me, r: 0, rounds: [g], state: 'on' }; }
  const mine = c => c.rounds[c.r].find(g => g.a === c.me || g.b === c.me);
  const rival = c => { const g = mine(c); return g.a === c.me ? g.b : g.a; };
  function auto(g) { const d = (str(g.a) - str(g.b)) * .12, p = m => { let n = 0; for (let i = 0; i < 6; i++) if (Math.random() < clamp(.3 + m * .06, .1, .6)) n++; return n; }, clamp = (v, a, b) => Math.max(a, Math.min(b, v)); g.s = [p(d), p(-d)]; if (g.s[0] === g.s[1]) { g.p = true; g.w = Math.random() < .5 ? g.a : g.b; } else g.w = g.s[0] > g.s[1] ? g.a : g.b; }
  // Writes my result (goals for me, goals against, did I win, penalties?), plays the other games, builds the next round.
  function result(c, us, them, won, pens) { const g = mine(c), me = g.a === c.me; g.s = me ? [us, them] : [them, us]; g.p = pens; g.w = won ? c.me : me ? g.b : g.a; for (const x of c.rounds[c.r]) if (!x.w) auto(x); const w = c.rounds[c.r].map(x => x.w); if (w.length > 1) { const n = []; for (let i = 0; i < w.length; i += 2) n.push({ a: w[i], b: w[i + 1], s: null }); c.rounds.push(n); if (won) c.r++; else { while (n.length) { const L = c.rounds[c.rounds.length - 1]; L.forEach(auto); if (L.length < 2) break; const k = L.map(x => x.w), q = []; for (let i = 0; i < k.length; i += 2) q.push({ a: k[i], b: k[i + 1], s: null }); c.rounds.push(q); } } } if (!won) c.state = 'out'; else if (w.length === 1) c.state = 'won'; return c; }
  function html(c, faces) {
    const row = (id, g, i) => id ? `<div class="${g.w ? (g.w === id ? 'w' : 'l') : ''}${id === c.me ? ' me' : ''}"><img alt="" src="${faces[id]}"><span>${TEAMS.find(t => t.id === id).abbr}</span><b>${g.s ? g.s[i] + (g.p && g.w === id ? 'p' : '') : ''}</b></div>` : '<div class="q"><span>?</span></div>';
    return `<div class="bracket">${[4, 2, 1].map((n, r) => `<div class="col"><p>${ROUNDS[r]}</p><div class="games">${[...Array(n)].map((_, i) => { const g = (c.rounds[r] || [])[i] || {}; return `<div class="game">${row(g.a, g, 0)}${row(g.b, g, 1)}</div>`; }).join('')}</div></div>`).join('')}</div>`;
  }
  G.CUP = { make, mine, rival, result, html, ROUNDS, PLACE };
})(window);

/* PLANET XI - career mode: your own squad, coins, transfers and training, on top of the Solar League.
   Pure rules plus the lists in HTML. The whole career is one plain object (cfg.car), saved after every match and every change.
   A player: { i id, n name, p position, s six numbers, a age, t top rating he can reach, d drills this season, o rating when the season began, g goals, m matches, r marks added up } */
(function (G) {
  'use strict';
  const { TEAMS, HURT, POS, NUMS, PICK, LABEL, LABELG, ADD, kind, rate, grade } = G.PXI, LEA = G.LEA, base = id => TEAMS.find(t => t.id === id), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), pick = l => l[Math.floor(Math.random() * l.length)];
  const MAX = 16, BENCH = 3, PER = 2, HOLD = 6, PAY = { win: 200, draw: 100, loss: 50, clean: 50, best: 30, league: 700, up: 400, cup: 600 };
  const BANDS = [[95, 6000], [90, 4000], [85, 2500], [80, 1500], [75, 900], [70, 500], [60, 250], [0, 120]];
  const DRILLS = [['Sprint drills', 0], ['Target practice', 1], ['Passing maze', 2], ['Cone challenge', 3], ['Tackle timing', 4], ['Gravity gym', 5]], LAB = 'Keeper reflex lab', DMAX = 6;
  const A = ['Zor', 'Kel', 'Vex', 'Nol', 'Tarr', 'Lum', 'Brix', 'Osk', 'Pell', 'Dax', 'Mirr', 'Quen', 'Rho', 'Sol', 'Ulm', 'Yor', 'Fenn', 'Gax', 'Hesk', 'Jop'], B = ['o', 'an', 'ix', 'ara', 'en', 'iro', 'us', 'et', 'ia', 'ovo', 'uk', 'elle'];

  const ovr = q => rate(q.p, q.s), cap = q => q.a <= 21 ? 3 : 2, grown = q => ovr(q) - q.o;
  const price = q => { const o = ovr(q), b = BANDS.find(x => o >= x[0])[1]; return Math.round(b * (q.t >= o + 5 ? 1.25 : 1) / 10) * 10; };
  const sale = q => Math.round(price(q) * .07) * 10;
  const all = c => [...Object.values(c.sq).flat(), ...c.mk.map(m => m.q)];
  function fresh(c) { const used = new Set(all(c).map(q => q.n)); for (let i = 0; i < 400; i++) { const n = pick(A) + pick(B); if (!used.has(n)) return n; } return 'Nova ' + c.id; }
  // Somebody new for a position, close to the wanted rating.
  function born(c, p, want, a) { const k = kind(POS.indexOf(p)), s = [...Array(6)].map((_, n) => clamp(70 + (k === 'GK' ? (n === 4 ? -20 : 0) : ADD[k][n]) + rnd(-6, 6), 30, 95)); for (let i = 0; i < 90; i++) { const d = want - rate(p, s); if (!d) break; for (let n = 0; n < 6; n++) s[n] = clamp(s[n] + Math.sign(d), 28, 97); } const o = rate(p, s); return { i: c.id++, n: fresh(c), p, s, a, t: clamp(o + (a <= 21 ? rnd(4, 12) : a <= 25 ? rnd(1, 5) : a <= 29 ? rnd(0, 2) : 0), o, 96), d: 0, o, g: 0, m: 0, r: 0 }; }
  const ladder = () => TEAMS.map(t => t.id).sort((a, b) => base(b).ovr - base(a).ovr);
  function start(id) { const n = ladder().indexOf(id); return n < 4 ? { coins: 1500, name: 'Champion', text: 'A strong club that has to win.' } : n < 8 ? { coins: 1000, name: 'Rising star', text: 'A good club that wants more.' } : { coins: 500, name: 'Underdog', text: 'Little money and a weak squad. The hardest start.' }; }

  function make(me) {
    const c = { v: 1, me, id: 1, coins: start(me).coins, tr: PER, sq: {}, mk: [], of: [], lea: LEA.make(me), log: [], rep: null, best: null };
    for (const t of TEAMS) join(c, t.id); const lvl = base(me).ovr; for (const p of ['CB', 'CM', 'LW'].slice(0, BENCH)) c.sq[me].push(born(c, p, lvl - rnd(9, 12), rnd(18, 23))); stock(c, 8); return c;
  }
  function join(c, id) { c.sq[id] = base(id).squad.map(q => { const a = 19 + (c.id * 7 + q.ovr * 3) % 14, o = q.ovr; return { i: c.id++, n: q.name, p: q.pos, s: [...q.s], a, t: clamp(o + (a <= 21 ? 6 : a <= 25 ? 3 : a <= 29 ? 1 : 0), o, 96), d: 0, o, g: 0, m: 0, r: 0 }; }); }
  // Everything the match and the tables need: the planet, with the people who play there now. The first eleven are the team.
  // Injured people stay at home: the best healthy one from the bench takes the place, or a youngster when nobody is left.
  function eleven(c, id) { const sq = c.sq[id], l = sq.slice(0, 11), b = sq.slice(11).filter(q => !q.inj); return { b, l: l.map((q, i) => { if (!q.inj) return q; const k = b.filter(x => (x.p === 'GK') === (i === 0)).sort((x, y) => rate(POS[i], y.s) - rate(POS[i], x.s))[0]; if (k) { b.splice(b.indexOf(k), 1); return k; } return { i: 0, n: 'Youngster', p: POS[i], s: base(id).squad[i].s.map(v => Math.max(30, v - 13)) }; }) }; }
  function team(c, id) { const t = base(id), mine = id === c.me, { l, b } = eleven(c, id), one = (q, i, pos, num) => ({ i, id: q.i, name: q.n, pos, num, s: q.s, f: mine ? q.f ?? 1 : .93, sore: q.sore, ovr: rate(pos, q.s) }); return grade({ ...t, squad: l.map((q, i) => one(q, i, POS[i], NUMS[11][i])), names: l.map(q => q.n), bench: mine ? b.map((q, n) => one(q, 11 + n, q.p, 12 + n)) : t.bench }); }
  const teams = c => TEAMS.map(t => c.sq[t.id] ? team(c, t.id) : t);
  const ok = c => !!(c && c.v === 1 && c.sq && base(c.me) && LEA.ok(c.lea) && Object.keys(c.sq).every(id => base(id) && c.sq[id].length > 10));

  /* ---------- the market ---------- */
  function stock(c, n) {
    const mine = team(c, c.me).ovr; let guard = 0; while (c.mk.length < n && guard++ < 200) {
      if (Math.random() < .55) { const id = pick(TEAMS.filter(t => t.id !== c.me && c.sq[t.id])).id, q = pick(c.sq[id].slice(0, 11)); if (c.mk.some(m => m.q.i === q.i)) continue; c.mk.push({ q, f: id }); }
      else { const a = Math.random() < .5 ? rnd(17, 21) : rnd(22, 31), p = pick(POS), w = clamp(mine + (a < 22 ? rnd(-9, 0) : rnd(-6, 5)), 55, 88); c.mk.push({ q: born(c, p, w, a), f: '' }); }
    }
  }
  const say = (c, t) => { c.log.unshift(t); c.log.length = Math.min(c.log.length, 4); };
  function buy(c, i) {
    const m = c.mk.find(x => x.q.i === i), mine = c.sq[c.me]; if (!m) return 'He is gone.'; const p = price(m.q); if (mine.length >= MAX) return `Your squad is full (${MAX}). Sell somebody first.`; if (c.coins < p) return `You need ${p - c.coins} more coins.`;
    c.coins -= p; c.mk = c.mk.filter(x => x !== m); const q = JSON.parse(JSON.stringify(m.q)); if (m.f) { const l = c.sq[m.f], at = l.findIndex(x => x.i === i); if (at >= 0) l[at] = born(c, q.p, ovr(q) - rnd(2, 5), rnd(19, 27)); }
    if (mine.some(x => x.n === q.n)) q.n += ' II'; q.o = ovr(q); q.g = q.m = q.r = 0; mine.push(q); return '';
  }
  const canSell = (c, q) => { const l = c.sq[c.me]; return l.length <= 11 || (q.p !== 'GK' && l.filter(x => x.p !== 'GK').length <= 10) ? 'You need a goalkeeper and 10 other players.' : q.p === 'GK' && l.filter(x => x.p === 'GK').length < 2 ? 'Buy another goalkeeper first.' : ''; };
  function drop(c, q) { const l = c.sq[c.me], at = l.indexOf(q); if (at > 10) l.splice(at, 1); else { const pos = POS[at], b = l.slice(11).filter(x => (x.p === 'GK') === (pos === 'GK')).sort((x, y) => rate(pos, y.s) - rate(pos, x.s))[0]; if (!b) { l.splice(at, 1); return; } l.splice(l.indexOf(b), 1); l[at] = b; } c.of = c.of.filter(o => o.i !== q.i); }
  function sell(c, i) { const q = c.sq[c.me].find(x => x.i === i); if (!q) return 'He is gone.'; const no = canSell(c, q); if (no) return no; c.coins += sale(q); drop(c, q); return ''; }
  function offer(c) { const l = c.sq[c.me].filter(q => !c.of.some(o => o.i === q.i)).sort((a, b) => ovr(b) - ovr(a)); if (c.of.length > 1 || !l.length || Math.random() > .4) return; const q = Math.random() < .6 ? pick(l.slice(0, 4)) : pick(l); c.of.push({ i: q.i, f: pick(TEAMS.filter(t => t.id !== c.me && c.sq[t.id])).id, p: Math.round(price(q) * (.95 + Math.random() * .4) / 10) * 10, w: 2 }); }
  function deal(c, i, yes) { const o = c.of.find(x => x.i === i), q = c.sq[c.me].find(x => x.i === i); if (!o || !q) return 'The offer is gone.'; if (!yes) { c.of = c.of.filter(x => x !== o); return ''; } const no = canSell(c, q); if (no) return no; c.coins += o.p; drop(c, q); const l = c.sq[o.f], at = l.map((x, k) => k).filter(k => l[k].p === q.p).sort((a, b) => ovr(l[a]) - ovr(l[b]))[0]; if (at !== undefined && ovr(l[at]) < ovr(q)) l[at] = { ...q, o: ovr(q) }; return ''; }

  /* ---------- training ---------- */
  const full = q => ovr(q) >= q.t ? 'At his best' : grown(q) >= cap(q) || q.d >= DMAX ? 'Done for this season' : '';
  function train(c, i, k) { const q = c.sq[c.me].find(x => x.i === i); if (!q || q.inj || full(q)) return 'He cannot train more now.'; if (c.tr < 1) return 'Play a match to train again.'; const lift = (n, v) => { q.s[n] = Math.min(97, q.s[n] + v); }; if (q.p === 'GK') [0, 1, 3, 5].forEach(n => lift(n, 1)); else { if (q.s[k] >= 97) return 'That number cannot go higher.'; lift(k, 2); } c.tr--; q.d++; return ''; }

  // Admin panel only.
  const LEGENDS = [['Cosmo', 'ST', [97, 97, 88, 96, 50, 93]], ['Nebulon', 'CAM', [94, 93, 97, 97, 62, 86]], ['Quasaro', 'CB', [93, 62, 88, 82, 97, 97]]];
  function legend(c) { const l = c.sq[c.me], g = LEGENDS.find(x => !all(c).some(q => q.n === x[0])); if (!g) return 'You already have all three legends.'; if (l.length >= MAX) return `Your squad is full (${MAX}). Sell somebody first.`; const o = rate(g[1], g[2]); l.push({ i: c.id++, n: g[0], p: g[1], s: [...g[2]], a: 20, t: o, d: 0, o, g: 0, m: 0, r: 0 }); return ''; }
  function boost(c, v) { for (const q of c.sq[c.me]) { q.s = q.s.map(x => Math.min(97, x + v)); q.t = Math.max(q.t, ovr(q)); q.o = ovr(q); } }
  const cure = c => { for (const q of c.sq[c.me]) { q.f = 1; delete q.inj; delete q.sore; } };
  const out = q => q.inj ? `${HURT[q.inj.k][0]}, out for ${q.inj.w} match${q.inj.w > 1 ? 'es' : ''}` : '';
  // One training session makes an injury one match shorter.
  function heal(c, i) { const q = c.sq[c.me].find(x => x.i === i); if (!q || !q.inj) return 'He is fine.'; if (c.tr < 1) return 'Play a match to train again.'; c.tr--; if (--q.inj.w < 1) { delete q.inj; q.sore = 2; } return ''; }

  /* ---------- the team ---------- */
  function swap(c, i, j) { const l = c.sq[c.me], a = l.findIndex(q => q.i === i), b = l.findIndex(q => q.i === j); if (a < 0 || b < 0) return 'He is gone.'; if ((a === 0 && l[b].p !== 'GK') || (b === 0 && l[a].p !== 'GK')) return 'Only a goalkeeper can play in goal.'; if ((l[a].p === 'GK' && b > 0 && b < 11) || (l[b].p === 'GK' && a > 0 && a < 11)) return 'A goalkeeper can only play in goal.'; [l[a], l[b]] = [l[b], l[a]]; return ''; }
  function auto(c) { const l = c.sq[c.me], at = (n, q) => n > 10 ? 0 : (n === 0) !== (q.p === 'GK') ? -999 : rate(POS[n], q.s) + (q.p === POS[n] ? .5 : 0) - (1 - (q.f ?? 1)) * 18 - (q.inj ? 60 : 0); let on = true, k = 0; while (on && k++ < 50) { on = false; for (let a = 0; a < 11; a++) for (let b = a + 1; b < l.length; b++) if (at(a, l[b]) + at(b, l[a]) > at(a, l[a]) + at(b, l[b]) + .01) { [l[a], l[b]] = [l[b], l[a]]; on = true; } } }

  /* ---------- after a match, after a season ---------- */
  // r: us, them, w (0 won, -1 draw, 1 lost), cup, cupWon, best (my player was the best), marks [[player id, mark, goals]]
  function after(c, r) {
    const pay = []; if (r.w === 0) pay.push(['Win', PAY.win]); else if (r.w < 0) pay.push(['Draw', PAY.draw]); else pay.push(['Match', PAY.loss]); if (!r.them) pay.push(['Clean sheet', PAY.clean]); if (r.best) pay.push(['Best player', PAY.best]); if (r.cupWon) pay.push(['Champions Cup', PAY.cup]);
    const seen = new Set(); for (const q of c.sq[c.me]) { if (q.inj && --q.inj.w < 1) { delete q.inj; q.sore = 2; } else if (q.sore) q.sore--; }
    for (const [i, m, g, f, h] of r.marks) { const q = c.sq[c.me].find(x => x.i === i); if (!q) continue; seen.add(i); q.m++; q.r += m; q.g += g; if (f !== undefined) q.f = clamp(f + .3, .55, 1); if (h) q.inj = { k: h.n, w: h.w }; }
    for (const q of c.sq[c.me]) if (!seen.has(q.i)) q.f = Math.min(1, (q.f ?? 1) + .4); // a match off is the best rest
    const e = c.lea.end; if (e) { if (e.pos === 1 && !e.d) pay.push(['League title', PAY.league]); if (e.move > 0) pay.push(['Promotion', PAY.up]); const l = c.sq[c.me].filter(q => q.m), b = [...l].sort((x, y) => y.r / y.m - x.r / x.m)[0], u = [...c.sq[c.me]].sort((x, y) => grown(y) - grown(x))[0]; c.best = { b: b ? [b.n, (b.r / b.m).toFixed(1)] : null, u: u && grown(u) > 0 ? [u.n, grown(u)] : null }; }
    c.coins += pay.reduce((a, p) => a + p[1], 0); c.tr = Math.min(HOLD, c.tr + PER); c.of = c.of.filter(o => --o.w > 0); offer(c); c.mk.splice(0, 3); c.mk = c.mk.filter(m => !m.f || c.sq[m.f].some(q => q.i === m.q.i)); stock(c, 8); return pay;
  }
  // Everybody gets a year older: the young get better, the old lose a little, the oldest stop.
  function next(c) {
    const rep = { up: [], down: [], out: [] }; for (const id of Object.keys(c.sq)) c.sq[id] = c.sq[id].map((q, n) => {
      const mine = id === c.me, was = ovr(q); q.a++; if (q.a > 35) { if (mine) rep.out.push(q.n); return mine ? born(c, q.p, base(id).ovr - rnd(8, 12), 18) : born(c, q.p, clamp(base(id).squad[n].ovr + rnd(-3, 2), 60, 90), rnd(18, 23)); }
      if (q.a <= 22 && was < q.t) q.s = q.s.map(v => Math.min(97, v + 1)); else if (q.a > 31) q.s = q.s.map(v => Math.max(28, v - 1)); const now = ovr(q); q.t = Math.max(q.t, now); if (q.a > 31) q.t = now + 1; if (mine && now > was) rep.up.push(q.n); if (mine && now < was) rep.down.push(q.n); q.o = now; q.d = q.g = q.m = q.r = 0; q.f = 1; delete q.inj; delete q.sore; return q;
    });
    LEA.next(c.lea); for (const t of TEAMS) if (!c.sq[t.id]) join(c, t.id); c.rep = rep; c.best = null; c.mk = []; c.of = []; stock(c, 8); return c;
  }

  /* ---------- lists ---------- */
  const tier = n => n >= 88 ? 'r1' : n >= 82 ? 'r2' : n >= 76 ? 'r3' : 'r4', num = n => String(n).replace(/\B(?=(\d{3})+$)/g, ','), coin = n => `<span class="coin">${num(n)}</span>`;
  const nums = q => `<dl class="six">${(q.p === 'GK' ? LABELG : LABEL).map((n, k) => `<div><dt>${n}</dt><dd>${q.s[k]}</dd></div>`).join('')}</dl>`;
  const plaster = '<svg class="ouch" viewBox="0 0 24 24" width="22" height="22" role="img" aria-label="Injured"><g transform="rotate(-38 12 12)"><rect x="1.5" y="7.5" width="21" height="9" rx="4.5" fill="#ffc9a3" stroke="#1b1a3a" stroke-width="2"/><rect x="8" y="7.5" width="8" height="9" fill="#fff" stroke="#1b1a3a" stroke-width="1.6"/></g></svg>', bar = q => `<s class="fit ${(q.f ?? 1) < .7 ? 'low' : ''}" style="--f:${Math.round((q.f ?? 1) * 100)}%"></s>`;
  const line = (q, img, o) => `<img alt="" src="${img}"><span>${q.n}<small>${o.sub}</small></span>${o.end || ''}<b class="ovr ${tier(o.ovr)}">${o.ovr}</b>`;
  function squadHtml(c, ui, img, size) {
    const l = c.sq[c.me], on = PICK[size], row = (q, n) => { const pos = n < 11 ? POS[n] : q.p, o = rate(pos, q.s), open = ui.sel === q.i, mv = ui.swap && ui.swap !== q.i; return `<div class="pl${open ? ' open' : ''}${mv ? ' mv' : ''}"><button type="button" data-c="${mv ? 'put' : 'sel'}:${q.i}" aria-expanded="${open}"><em>${pos}</em>${line(q, img, { ovr: o, end: q.inj ? plaster : bar(q), sub: q.inj ? out(q) : `Age ${q.a}${n < 11 && q.p !== pos ? `, normally ${q.p}` : ''}${n < 11 && size < 11 && !on.includes(n) ? '. Only in 11 v 11' : ''}` })}</button>${open && !ui.swap ? `<div class="more">${nums(q)}<p>Fitness ${Math.round((q.f ?? 1) * 100)}%. Can reach ${q.t}. This season: ${q.m} match${q.m === 1 ? '' : 'es'}, ${q.g} goal${q.g === 1 ? '' : 's'}${q.m ? `, average mark ${(q.r / q.m).toFixed(1)}` : ''}.</p><div class="two"><button type="button" class="pill" data-c="move:${q.i}">Swap places</button><button type="button" class="pill" data-c="sell:${q.i}">${ui.arm === 'sell' + q.i ? `Yes, sell for ${num(sale(q))}` : `Sell for ${num(sale(q))}`}</button></div></div>` : ''}</div>`; };
    return `${ui.swap ? `<p class="cupline"><b>Swap ${l.find(q => q.i === ui.swap).n} with...</b>Press another player. <button type="button" class="pill" data-c="stop:0">Cancel</button></p>` : `<p class="cupline"><b>Squad fitness ${Math.round(l.reduce((a, q) => a + (q.f ?? 1), 0) / l.length * 100)}%</b>${l.some(q => q.inj) ? `Injured: ${l.filter(q => q.inj).map(q => q.n).join(', ')}. Somebody from the bench plays instead. ` : ''}Players get tired in matches. A match on the bench gives the best rest.</p><button type="button" class="pill" data-c="auto:0">Pick the best team for me</button>`}<div class="ltab"><h3>Team</h3>${l.slice(0, 11).map((q, n) => row(q, n)).join('')}</div><div class="ltab"><h3>Bench (${l.length - 11})</h3>${l.slice(11).map((q, n) => row(q, n + 11)).join('') || '<p>Nobody. Buy players on the market.</p>'}</div>`;
  }
  function marketHtml(c, ui, faces) {
    const mine = c.sq[c.me], who = o => mine.find(q => q.i === o.i), free = p => { const b = mine.filter(q => q.p === p).map(ovr); return b.length ? Math.max(...b) : 0; };
    return (c.of.length ? `<div class="ltab"><h3>Offers for your players</h3>${c.of.map(o => { const q = who(o); return q ? `<div class="offer"><img alt="" src="${faces[o.f]}"><p><b>${base(o.f).name} want ${q.n}</b>${q.p}, ${ovr(q)}. They pay ${coin(o.p)}</p><div class="two"><button type="button" class="pill" data-c="yes:${o.i}">${ui.arm === 'yes' + o.i ? 'Yes, sell him' : 'Sell'}</button><button type="button" class="pill" data-c="no:${o.i}">No</button></div></div>` : ''; }).join('')}</div>` : '')
      + `<div class="ltab"><h3>Players for sale</h3>${c.mk.map(({ q, f }) => { const open = ui.sel === q.i, o = ovr(q), p = price(q), best = free(q.p); return `<div class="pl${open ? ' open' : ''}"><button type="button" data-c="sel:${q.i}" aria-expanded="${open}"><em>${q.p}</em>${line(q, faces[f || c.me], { ovr: o, sub: `Age ${q.a}, ${f ? base(f).name : 'no club'}`, end: `<i class="${c.coins < p ? 'poor' : ''}">${coin(p)}</i>` })}</button>${open ? `<div class="more">${nums(q)}<p>Can reach ${q.t}. ${best ? `Your best ${q.p} is ${best}.` : `You have no ${q.p}.`}</p><button type="button" class="pill main" data-c="buy:${q.i}">${ui.arm === 'buy' + q.i ? `Yes, pay ${num(p)}` : c.coins < p ? `You need ${num(p - c.coins)} more coins` : `Buy for ${num(p)}`}</button></div>` : ''}</div>`; }).join('')}</div><p class="lnote">Three new players come after every match. Everybody who joins turns into your planet.</p>`;
  }
  function trainHtml(c, ui, img) {
    const l = c.sq[c.me]; return `<p class="cupline"><b>${c.tr} training session${c.tr === 1 ? '' : 's'}</b>You get ${PER} after every match and can save up to ${HOLD}. A player can gain 2 points in a season, or 3 if he is 21 or younger.</p><div class="ltab"><h3>Who trains?</h3>${l.map(q => { const open = ui.sel === q.i, no = q.inj ? out(q) : full(q), g = grown(q); return `<div class="pl${open ? ' open' : ''}"><button type="button" data-c="sel:${q.i}" aria-expanded="${open}"><em>${q.p}</em>${line(q, img, { ovr: ovr(q), sub: no || `Age ${q.a}, can reach ${q.t}`, end: q.inj ? plaster : g > 0 ? `<i class="plus">+${g}</i>` : '' })}</button>${open ? `<div class="more">${nums(q)}${q.inj ? `<p>${no}.</p><button type="button" class="pill main" data-c="heal:${q.i}">Recovery training: back 1 match sooner</button>` : no ? `<p>${no}.</p>` : `<div class="two">${q.p === 'GK' ? `<button type="button" class="pill" data-c="drill:${q.i}:0">${LAB}<small>Diving, hands, reflexes, position +1</small></button>` : DRILLS.map(([n, k]) => `<button type="button" class="pill" data-c="drill:${q.i}:${k}">${n}<small>${LABEL[k]} +2</small></button>`).join('')}</div>`}</div>` : ''}</div>`; }).join('')}</div>`;
  }
  G.CAR = { make, ok, team, teams, start, buy, sell, deal, train, legend, boost, cure, restock: c => { c.mk = []; stock(c, 8); }, heal, out, swap, auto, after, next, squadHtml, marketHtml, trainHtml, ovr, price, sale, grown, full, coin, num, PAY, MAX, all };
})(window);

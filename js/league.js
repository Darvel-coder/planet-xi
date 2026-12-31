/* PLANET XI - the Solar League: two divisions, promotion and relegation, and the Galaxy Champions Cup in the same season.
   Everything lives in one plain object (cfg.lea), saved after every match. No drawing of the pitch here, only rules and the tables. */
(function (G) {
  'use strict';
  let src = G.PXI.TEAMS; // career mode brings its own squads: see use()
  const { TEAMS } = G.PXI, T = id => src.find(t => t.id === id), TOP = 7, CUPN = ['Quarter-final', 'Semi-final', 'Final'], NEUTRAL = ['dunes', 'storm', 'orbit'];
  const CAL0 = ['L0', 'L1', 'C0', 'L2', 'C1', 'L3', 'C2', 'L4']; // the old season, kept for seasons saved with it
  const CAL2 = ['L0', 'L1', 'C0', 'L2', 'L3', 'C1', 'L4', 'C2']; // one season: two league rounds, then a cup round; the final ends it
  const CAL3 = ['L0', 'L1', 'C0', 'L2', 'L3', 'C1', 'L4', 'L5', 'L6', 'C2']; // seven teams in a division: seven rounds, and everybody rests once
  // A season saved before the new order goes over to it if it has not got past the part both orders share.
  const cal = l => { if (!l.cal && l.wk <= 3) l.cal = 2; return l.cal === 3 ? CAL3 : l.cal === 2 ? CAL2 : CAL0; };
  const HOME = { earth: 'orbit', mars: 'dunes', saturn: 'orbit', jupiter: 'storm', neptune: 'ice', moon: 'crater', sun: 'dunes', pluto: 'ice', mercury: 'crater', venus: 'storm', uranus: 'ice', titan: 'dunes', io: 'storm', void: 'crater' };
  const mix = l => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const nth = n => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');

  const rated = () => TEAMS.map(t => t.id).sort((a, b) => T(b).ovr - T(a).ovr);
  const startDiv = id => rated().indexOf(id) < TOP ? 0 : 1;
  // Everybody meets everybody once. With an odd number of teams one of them rests each round.
  function rounds(ids) { const l = mix(ids); if (l.length % 2) l.push(null); const n = l.length, out = []; for (let r = 0; r < n - 1; r++) { const g = []; for (let i = 0; i < n / 2; i++) { let a = l[i], b = l[n - 1 - i]; if (!a || !b) continue; if ((r + i) % 2) [a, b] = [b, a]; g.push({ a, b, s: null }); } out.push(g); l.splice(1, 0, l.pop()); } return out; }
  const pair = ids => { const g = []; for (let i = 0; i < ids.length; i += 2) g.push({ a: ids[i], b: ids[i + 1], s: null }); return g; };
  function season(l, qual) { l.fx = l.div.map(rounds); l.cup = [pair(mix(qual))]; l.wk = 0; l.cal = Math.max(...l.div.map(d => d.length)) > 6 ? 3 : 2; l.sc = {}; l.end = null; l.news = ''; skip(l); return l; }
  function make(me) { const o = rated(); return season({ v: 1, me, no: 1, div: [o.slice(0, TOP), o.slice(TOP)], hist: [], won: [] }, o.slice(0, 8)); }

  const myDiv = l => l.div[0].includes(l.me) ? 0 : 1;
  const inIt = l => g => g.a === l.me || g.b === l.me;
  const now = l => l.end ? null : cal(l)[l.wk];
  function mine(l) { const c = now(l); if (!c) return null; const r = +c[1]; return (c[0] === 'L' ? l.fx[myDiv(l)][r] || [] : l.cup[r] || []).find(inIt(l)) || null; }
  // What the match screen needs to know about the next match.
  function game(l) { const g = mine(l), c = now(l), cup = c[0] === 'C', at = g.a === l.me; return { me: l.me, rival: at ? g.b : g.a, cup, draw: !cup, stad: cup ? NEUTRAL[+c[1]] : HOME[g.a] || 'orbit', label: cup ? 'Champions Cup, ' + CUPN[+c[1]].toLowerCase() : 'Division ' + (myDiv(l) + 1) + ', round ' + (+c[1] + 1), where: cup ? 'Neutral ground' : at ? 'At home' : 'Away' }; }

  /* The matches I do not play. Better teams score more, with surprises. */
  const W = [0, 1, 1, 1, 1, 3, 2, 5, 7, 10, 7];
  const add = (l, id, name) => { const k = id + '|' + name; l.sc[k] = (l.sc[k] || 0) + 1; };
  function sim(l, g, cup) {
    const d = (T(g.a).ovr - T(g.b).ovr) * .02, roll = m => { let n = 0; for (let i = 0; i < 7; i++) if (Math.random() < Math.max(.06, Math.min(.55, .24 + m))) n++; return n; }; g.s = [roll(d), roll(-d)];
    if (cup) { if (g.s[0] === g.s[1]) { g.p = true; g.w = Math.random() < .5 ? g.a : g.b; } else g.w = g.s[0] > g.s[1] ? g.a : g.b; return; }
    [g.a, g.b].forEach((id, k) => { for (let i = 0; i < g.s[k]; i++) { const t = T(id), w = W.map((v, n) => v * (t.squad && t.squad[n] ? Math.max(.5, Math.min(2.4, 1 + (t.squad[n].ovr - t.ovr) * .06)) : 1)); /* the better shooter scores more of them */ let x = Math.random() * w.reduce((a, v) => a + v, 0), j = 0; while (j < 10 && (x -= w[j]) > 0) j++; add(l, id, T(id).names[j]); } });
  }
  // Points, goal difference, goals scored, then the match between the two.
  function table(l, d) {
    const row = {}, G0 = l.fx[d].flat().filter(g => g.s); for (const id of l.div[d]) row[id] = { id, p: 0, w: 0, d: 0, l: 0, f: 0, a: 0, pts: 0 };
    for (const g of G0) [[g.a, 0], [g.b, 1]].forEach(([id, k]) => { const r = row[id], x = g.s[k], y = g.s[1 - k]; r.p++; r.f += x; r.a += y; if (x > y) { r.w++; r.pts += 3; } else if (x === y) { r.d++; r.pts++; } else r.l++; });
    const met = (x, y) => { const g = G0.find(g => (g.a === x && g.b === y) || (g.a === y && g.b === x)); return g ? (g.a === x ? 1 : -1) * (g.s[1] - g.s[0]) : 0; };
    return Object.values(row).sort((x, y) => y.pts - x.pts || (y.f - y.a) - (x.f - x.a) || y.f - x.f || met(x.id, y.id) || T(y.id).ovr - T(x.id).ovr);
  }
  const place = l => table(l, myDiv(l)).findIndex(r => r.id === l.me) + 1;
  const scorers = (l, d) => Object.entries(l.sc).map(([k, n]) => { const [id, name] = k.split('|'); return { id, name, n }; }).filter(s => l.div[d].includes(s.id)).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));

  function step(l) { // finish this week: the others play, then the next one
    const c = cal(l)[l.wk], r = +c[1]; if (c[0] === 'L') l.fx.forEach(f => (f[r] || []).forEach(g => { if (!g.s) sim(l, g); })); else { l.cup[r].forEach(g => { if (!g.s) sim(l, g, 1); }); if (r < 2) l.cup.push(pair(l.cup[r].map(g => g.w))); }
    if (++l.wk >= cal(l).length) finish(l);
  }
  function skip(l) { const n = []; while (!l.end && !mine(l)) { const c = now(l); n.push(c[0] === 'L' ? 'You had a week off in the league.' : c === 'C0' ? 'You did not qualify for the Champions Cup this season.' : ''); step(l); } l.news = n.filter(Boolean).join(' '); }
  function result(l, us, them, won, pens, names) { const g = mine(l), at = g.a === l.me, cup = now(l)[0] === 'C'; g.s = at ? [us, them] : [them, us]; if (cup) { g.p = pens; g.w = won ? l.me : at ? g.b : g.a; } else names.forEach(n => add(l, n[0], n[1])); step(l); skip(l); return l; }
  function finish(l) {
    const d = myDiv(l), t = [table(l, 0), table(l, 1)], pos = place(l), r = t[d][pos - 1], won = []; if (pos === 1) won.push(d ? 'Division 2' : 'Solar League'); const cw = l.cup[2][0].w; if (cw === l.me) won.push('Champions Cup');
    const mineS = scorers(l, d).filter(s => s.id === l.me)[0], topS = scorers(l, d)[0]; won.forEach(w => l.won.push([w, l.no]));
    l.end = { no: l.no, d, pos, w: r.w, dr: r.d, l: r.l, f: r.f, a: r.a, won, cw, champ: t[0][0].id, move: d ? (pos < 3 ? 1 : 0) : pos > t[0].length - 2 ? -1 : 0, mine: mineS || null, top: topS || null }; l.hist.push(l.end); if (l.hist.length > 30) l.hist.shift();
  }
  function next(l) { const t = [table(l, 0), table(l, 1)].map(x => x.map(r => r.id)), q = [...t[0].slice(0, 4), ...t[1].slice(0, 4)]; l.div = [[...t[0].slice(0, -2), ...t[1].slice(0, 2)], [...t[0].slice(-2), ...t[1].slice(2)]]; const seen = l.div.flat(); for (const id of rated()) if (!seen.includes(id)) l.div[l.div[0].length < TOP ? 0 : 1].push(id); /* new teams: the better one fills the free place in Division 1, the others join below */ l.no++; return season(l, q); }
  // A saved season can go on when a team was added later; that team joins next season.
  const ok = l => !!(l && l.v === 1 && l.div && l.fx && l.cup && T(l.me) && l.div.flat().every(T));

  const img = (f, id) => `<img alt="" src="${f[id]}">`;
  function tableHtml(l, d, f) { const t = table(l, d), n = t.length; return `<div class="ltab"><h3>Division ${d + 1}</h3><table><thead><tr><th></th><th></th><th><abbr title="Played">P</abbr></th><th><abbr title="Won">W</abbr></th><th><abbr title="Drawn">D</abbr></th><th><abbr title="Lost">L</abbr></th><th><abbr title="Goal difference">+/-</abbr></th><th>Pts</th></tr></thead><tbody>${t.map((r, i) => `<tr class="${r.id === l.me ? 'me ' : ''}${d ? (i < 2 ? 'up' : '') : i === 0 ? 'win' : i > n - 3 ? 'dn' : ''}"><td>${i + 1}</td><td>${img(f, r.id)}${T(r.id).name}</td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.f - r.a > 0 ? '+' : ''}${r.f - r.a}</td><td>${r.pts}</td></tr>`).join('')}</tbody></table><p>${d ? '<i class="up"></i>Top two go up' : '<i class="win"></i>Champion <i class="dn"></i>Bottom two go down'}</p></div>`; }
  function lastHtml(l, f) { const d = myDiv(l), r = l.fx[d].filter(g => g.some(x => x.s)).pop(); return r ? `<div class="ltab"><h3>Last results</h3>${r.map(g => `<div class="lres${inIt(l)(g) ? ' me' : ''}"><span>${T(g.a).name}${img(f, g.a)}</span><b>${g.s[0]}-${g.s[1]}</b><span>${img(f, g.b)}${T(g.b).name}</span></div>`).join('')}</div>` : ''; }
  function scoreHtml(l, f) { const s = scorers(l, myDiv(l)).slice(0, 5); return s.length ? `<div class="ltab"><h3>Top scorers</h3>${s.map(x => `<div class="lsc${x.id === l.me ? ' me' : ''}">${img(f, x.id)}<span>${x.name}</span><b>${x.n}</b></div>`).join('')}</div>` : ''; }
  /* Every week of my season in order: league rounds and cup rounds, played or not. */
  function path(l) { const d = myDiv(l); return cal(l).map((c, i) => { const cup = c[0] === 'C', r = +c[1], g = ((cup ? l.cup[r] : l.fx[d][r]) || []).find(inIt(l)), at = g && g.a === l.me, s = g && g.s ? (at ? g.s : [g.s[1], g.s[0]]) : null; return { cup, r, name: cup ? CUPN[r] : 'Round ' + (r + 1), now: !l.end && i === l.wk, past: !!l.end || i < l.wk, opp: g ? (at ? g.b : g.a) : null, s, k: !s ? '' : cup ? (g.w === l.me ? 'w' : 'l') : s[0] > s[1] ? 'w' : s[0] < s[1] ? 'l' : 'd' }; }); }
  const main = (l, f) => tableHtml(l, myDiv(l), f) + lastHtml(l, f) + scoreHtml(l, f) + tableHtml(l, 1 - myDiv(l), f);
  const CUPS = [['Solar League', '#ffc72e'], ['Champions Cup', '#58d0ff'], ['Division 2', '#d9dbe6']];
  const pot = (c, w = 58) => `<svg viewBox="0 0 64 64" width="${w}" height="${w}" aria-hidden="true"><path d="M18 13H8c0 10 4 15 11 16M46 13h10c0 10-4 15-11 16" fill="none" stroke="#1b1a3a" stroke-width="4" stroke-linecap="round"/><path d="M32 37v9M21 56h22l-3-10H24z" fill="${c}" stroke="#1b1a3a" stroke-width="4" stroke-linejoin="round"/><path d="M18 8h28v14c0 9-6 15-14 15s-14-6-14-15z" fill="${c}" stroke="#1b1a3a" stroke-width="4" stroke-linejoin="round"/></svg>`;
  function roomHtml(l) { return `<div class="room">${CUPS.map(([n, c]) => { const k = l.won.filter(w => w[0] === n).length; return `<div class="${k ? '' : 'no'}">${pot(c)}<b>${n}</b><span>${k ? 'Won ' + k + (k > 1 ? ' times' : ' time') : 'Not yet'}</span></div>`; }).join('')}</div>` + (l.hist.length ? `<div class="ltab"><h3>Past seasons</h3>${[...l.hist].reverse().map(h => `<div class="lhis"><b>${h.no}</b><span>${nth(h.pos)} in Division ${h.d + 1}<small>${h.w} won, ${h.dr} drawn, ${h.l} lost${h.move ? (h.move > 0 ? '. Went up' : '. Went down') : ''}${h.won.length ? '. ' + h.won.join(' and ') : ''}</small></span></div>`).join('')}</div>` : ''); }
  G.LEA = { cal, HOME, path, myDiv, make, next, game, mine, result, table, place, scorers, startDiv, ok, main, roomHtml, pot, nth, CUPS, CUPN, T, tableHtml, use: l => { src = l || TEAMS; } };
})(window);

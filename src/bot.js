// Plays the game like a sensible person to check its pace. Usage: node bot.js [seed] [minutes] [quiet]
const L = require('./engine.js'), seed = +process.argv[2] || 1, mins = +process.argv[3] || 60, quiet = process.argv[4] === 'quiet', g = new L.Game(L.newState(seed)), s = g.s, r = L.rng(seed + 99);
if (process.env.COSTS) for (const [k, v] of Object.entries(JSON.parse(require('fs').readFileSync(process.env.COSTS)))) if (Array.isArray(v)) L.TREE[k].at = v; else L.TREE[k].c = v; // to try other prices
if (process.env.CURVES) { Object.assign(L.CURVE, JSON.parse(require('fs').readFileSync(process.env.CURVES))); L.reprice(); } // other price curves
// PRICE=file: every upgrade comes free at the minute its row is meant for, and the coins and ideas a player makes at that time become the price curves.
const WHEN = [0, 2.5, 7, 14, 23, 34, 47, 62, 79, 98, 120, 145, 175], due = p => { const i = Math.min(WHEN.length - 2, Math.floor(p)); return WHEN[i] + (WHEN[i + 1] - WHEN[i]) * (p - i); }, PRICE = process.env.PRICE, out = { c: [], i: [] }; let ideasAt = [];
let best = 1; const M = {}, curve = [], income = {}, gaps = [], seenId = new Set(), buys = {}; let acc = 0, t = 0, lastBuy = 0, afford = 0, tried = -99, bornAt = 0, runs = 0, held = 0, fin = 0, cars = 0, races = 0, upAt = 0;
const at = () => (t / 60).toFixed(1), log = m => { if (!quiet) console.log(at().padStart(6) + ' ' + m); }, mark = (k, m) => { if (M[k] === undefined) { M[k] = +at(); log('* ' + (m || k)); } };
const visit = g.visit, pay = g.pay, finish = g.finish; let who = null, on = null; // who pays: a finish is shared out over what the car earned on its way
g.visit = function (c, j, m, e) { const was = [who, on]; if (!e) who = s.plots[j] && s.plots[j].k; on = c; visit.call(this, c, j, m, e); [who, on] = was; };
g.pay = function (n, x, y, b, sk) { const k = sk ? 'skill' : who || 'fans', q = n / (best = Math.max(best, s.rate)); if (who === 'finish') { const by = on.by || {}, sum = Object.values(by).reduce((a, b) => a + b, 0) || 1; for (const z in by) income[z] = (income[z] || 0) + q * by[z] / sum; } else { income[k] = (income[k] || 0) + q; if (on) { on.by = on.by || {}; on.by[k] = (on.by[k] || 0) + n; } } pay.call(this, n, x, y, b, sk); };
g.finish = function (c) { const was = [who, on]; who = 'finish'; on = c; finish.call(this, c); [who, on] = was; }; const hit = g.hit; g.hit = function (c, id) { const was = [who, on]; who = null; on = c; hit.call(this, c, id); [who, on] = was; };
const STREET = ['ring', 'gate', 'bell', 'stand', 'pit', 'rocket', 'lamp', 'camera', 'magnet', 'arch', 'dish', 'twin'];
function build() { // a mix of everything that is there, with gates around the stands
  const n = L.lv(s, 'land') + 1, have = Object.keys(L.STOPS).filter(k => !L.STOPS[k].need || L.lv(s, L.STOPS[k].need)); let want = STREET.filter(k => have.includes(k)); const fill = have.length > 2 ? ['gate', 'stand', 'gate', 'rocket', 'stand', 'ring', 'pit', 'lamp'].filter(k => have.includes(k)) : ['gate', 'stand', 'gate'].filter(k => have.includes(k)), cnt = {};
  if (want.length > n) want = (n < 3 ? ['gate', 'stand'] : n < 5 ? ['ring', 'gate', 'stand', 'rocket'] : STREET).filter(k => have.includes(k)).slice(0, n); want.forEach(k => cnt[k] = 1); for (let q = 0; want.length < n && q < 60; q++) { const k = fill[q % fill.length]; if ((cnt[k] || 0) < 3) { cnt[k] = (cnt[k] || 0) + 1; want.splice(Math.min(want.length, 2 + q * 2), 0, k); } }
  want.forEach((k, i) => { if (!s.plots[i] || s.plots[i].k !== k) { if (!g.place(i, k)) { const j = s.plots.findIndex(p => p && p.k === k); if (j >= 0 && s.plots[i]) g.swap(i, j); } } });
}
function gift() {
  ideasAt.push([t, s.allIdeas]); if (ideasAt.length > 60) ideasAt.shift(); const [t0, i0] = ideasAt[0], per = (s.allIdeas - i0) / Math.max(20, t - t0); while (out.c.length < WHEN.length && t / 60 >= WHEN[out.c.length]) { out.c.push(+Math.log10(Math.max(20, s.rate * 40)).toFixed(2)); out.i.push(+Math.log10(Math.max(5, per * 60)).toFixed(2)); }
  for (const [id, u] of Object.entries(L.TREE)) if (u.where) while (L.lv(s, id) < u.max && due(u.where[L.lv(s, id)]) * 60 <= t) { s.tree[id] = L.lv(s, id) + 1; if (u.cur === 'c') s.coins = Math.max(0, s.coins - s.rate * 25); else s.ideas *= .5; if (u.fork) s.pick[id] = seed % 2; }
  g.street();
}
function school() { // the instructor shows the next licence. After two failures the class practises for it
  const l = g.nextLicence(); if (!l || L.nodes(s) < l.own || !s.gen || t < 60 || t - asked < 45 || g.practice()) return; asked = t; if (failed && failed % 2 === 0 && !drilled) { drilled = true; g.practiseFor(l.id); return; } if (!g.startLesson(l.id, drilled ? 'test' : 'coach')) return; drilled = false; while (!g.race.over) g.stepRace(); t += g.race.time + (g.race.me.finish || 0); lessons++; if (g.race.passed) { failed = 0; mark('licence ' + l.id); } else failed++; g.endRace();
}
let asked = 0, failed = 0, drilled = false, lessons = 0;
function shop() {
  if (PRICE) gift(); let n = 0; const buy = id => { if (g.buy(id, 1, (seed + id.length) % 2)) { n++; const key = id + ' ' + L.lv(s, id); buys[id] = (buys[id] || 0) + 1; if (!['tickets', 'crowd'].includes(id)) { (M.buys = M.buys || []).push(at() + ' ' + key); log('  ' + key); } return true; } };
  { const plug = () => { for (const k of L.PART_IDS) if (s.parts[k] && !s.parts[k].on) g.plug(k); for (const k of L.PART_IDS) if (s.parts[k] && !s.parts[k].oc) g.overclock(k); }; // the lab: something new first, then whatever is cheapest, then power
    for (let q = 0; q < 60; q++) { const part = Math.min(...L.PART_IDS.filter(k => L.partOpen(s, k)).map(k => L.partCost(s, k))), id = PRICE ? null : Object.keys(L.TREE).filter(k => L.TREE[k].cur === 'i' && L.seen(s, k) && L.cost(s, k) < Infinity).sort((a, b) => L.cost(s, a) - L.cost(s, b))[0]; if (id && L.cost(s, id) < part * 2) { if (s.ideas >= part * 2 || s.ideas >= L.cost(s, id)) { if (!buy(id)) break; continue; } } const w = L.power(s), o = L.PART_IDS.filter(k => L.partOpen(s, k) && !(k === 'cell' && s.parts.cell && s.parts.cell.l >= 30 && s.parts.cell.l > 3 * L.smarts(s) / 12)).sort((a, b) => L.partCost(s, a) * (s.parts[a] ? 1 : .4) * (a === 'cell' && w.used >= w.of ? .4 : 1) - L.partCost(s, b) * (s.parts[b] ? 1 : .4) * (b === 'cell' && w.used >= w.of ? .4 : 1))[0]; const isNew = !s.parts[o]; if (!g.improve(o)) break; n++; if (isNew) { (M.buys = M.buys || []).push(at() + ' ' + o); log('  part ' + o); } } plug(); }
  const named = Object.keys(L.TREE).filter(k => L.TREE[k].cur === 'c' && !(PRICE && L.TREE[k].where) && !['tickets', 'crowd'].includes(k) && L.seen(s, k) && L.cost(s, k) < Infinity).map(k => [L.cost(s, k), k]).sort((a, b) => a[0] - b[0]); for (const [c, k] of named) if (s.coins >= c) buy(k);
  for (let q = 0; q < 40; q++) { // endless things, unless a named one is close
    const o = ['tickets', 'crowd'].map(k => [L.cost(s, k) * (k === 'crowd' ? 2 : 1), () => buy(k), L.cost(s, k)]); s.plots.forEach((p, i) => { if (p) o.push([L.plotCost(s, i) * (1 + .15 * i), () => g.raise(i) && ++n, L.plotCost(s, i)]); }); o.sort((a, b) => a[0] - b[0]);
    const next = named.length && named.find(x => x[0] > s.coins); if (next && next[0] - s.coins < s.rate * 45 && o[0][2] > s.coins * .1) break; if (!o[0][1]()) break;
  }
  if (n) { if (t > 60) gaps.push([t - lastBuy, +at()]); lastBuy = t; mark('first purchase'); build(); }
}
for (; t < mins * 60; t += .1) {
  const play = Math.floor(t / 1200) % 3 !== 2; // two active stretches, then a lazy one
  acc += .1 * L.trackSpeed(s, g.thrill) / L.DT; while (acc >= 1) { acc--; g.step(); } g.think(Infinity); g.tick(.1);
  if (play && t % 60 < 35) { held += .1; if (held > .125) { held -= .125; g.cheer(true); } } if (g.thrill >= 1 && g.fire()) mark('first frenzy'); if (r() < .1 / 90) g.balloon(); if (r() < .05) g.goal();
  for (const e of g.events) { if (e.type === 'pass' && e.first) mark('first finish'); if (e.type === 'newhaz') mark('hazard ' + e.id); if (e.type === 'react') { mark('pair ' + L.REACT[e.id].n); } if (e.type === 'skill') mark('skill ' + e.id); if (e.type === 'run') { runs++; fin += e.done; cars += e.n; } if (e.type === 'hazard' && e.id === L.cupNeed(s).id || e.type === 'world') upAt = s.gen; if (e.type === 'fleet') mark('fleet ' + L.METALS[e.t]); if (e.type === 'bang') mark('bang ' + e.n); if (e.type === 'hazard' && !quiet) log('  ' + e.id + ' level ' + e.l); } g.events.length = 0;
  if (Math.round(t * 10) % 10) continue;
  if (!Number.isFinite(s.coins) || s.vets.some(v => !v.b.every(Number.isFinite))) throw Error('not a number at ' + at());
  if (!s.plots[0]) g.place(0, 'gate'); if (Math.round(t) % (t < 600 ? 3 : 8) === 0) shop();
  school();
  s.plots.forEach((p, i) => { if (p && p.l >= 10 && p.alt === undefined && p.k !== 'arch') g.special(i, (seed + i) % 2); });
  for (const id in s.skills) if (!s.skills[id].on) g.equip(id); for (const k of Object.keys(L.COACH)) if (Object.values(s.coach).reduce((a, b) => a + b, 0) < L.coachPoints(s)) g.setCoach(k, Math.min(5, s.coach[k] + 1));
  if (play && g.flat > 2) g.practise(); if (L.lv(s, 'family') && s.gen % 40 === 0 && s.family.length < 3) g.keep(); if (L.lv(s, 'breed') && s.gen % 9 === 0) g.breed(0, 1);
  // hazards: the ones with the lowest level, always with the one the next cup asks for
  if (Math.round(t) % 40 === 0 && !g.dirty) { const need = L.cupNeed(s), ids = Object.keys(s.haz).sort((a, b) => (b === need.id && !need.ok) - (a === need.id && !need.ok) || s.haz[a].l - s.haz[b].l).slice(0, !need.ok && s.gen - upAt > 20 ? 1 : Math.min(3, L.slots(s))); /* stuck: only that one */ for (const k of L.onNow(s)) if (!ids.includes(k)) g.toggle(k); for (const k of ids) if (!s.haz[k].on) g.toggle(k); }
  if (L.cupNeed(s).ok && !s.cars.includes(L.CARS[s.world + 1].id) && t - tried > 40) { tried = t; g.startRace(); while (!g.race.over) { if (g.race.push >= .25 && g.race.time > 4) g.push(); g.stepRace(); } const R = g.race; races++; g.endRace(); log(`  cup ${L.WORLDS[s.world].name}: place ${R.place}, crashes ${R.crashes}`); if (R.won) { mark('won cup ' + (s.world + 1), `WON ${L.WORLDS[s.world].name} cup, tries ${races}, run ${s.gen}`); races = 0; if (R.opens) { g.travel(R.opens); mark('world ' + (s.world + 1)); } } }
  if (L.starGain(s) >= Math.max(4, s.starGot * .35) && t - bornAt > 900) { const n = g.rebirth(); bornAt = t; mark('rebirth ' + s.rebirths, 'REBIRTH ' + s.rebirths + ' for ' + n + ' stars'); for (let q = 0; q < 40; q++) { const o = Object.keys(L.TREE).filter(k => L.TREE[k].cur === 's' && L.seen(s, k)).sort((a, b) => L.cost(s, a) * (a === 'fame' ? .5 : 1) - L.cost(s, b) * (b === 'fame' ? .5 : 1))[0]; if (!g.buy(o)) break; } build(); }
  if (L.lv(s, 'warp')) mark('warp'); if (L.lv(s, 'warp') >= L.LIGHT) mark('light speed'); if (L.lv(s, 'warp') >= L.bangNeed(s)) g.bigBang();
  if (Math.round(t) % 30 === 0) curve.push(s.rate);
  if (Math.round(t) % 600 === 0) log(`== ${L.short(s.coins)} coins, ${L.short(s.rate)}/s, ideas ${L.short(s.ideas)} of ${L.short(s.allIdeas)}, tickets ${L.lv(s, 'tickets')}, plot one ${s.plots[0].l}, runs ${s.gen}, finish ${(100 * fin / Math.max(1, cars)).toFixed(0)}%, road x${L.roadPay(s).toFixed(1)} eased ${s.ease}, ${Object.entries(s.haz).map(([k, h]) => k + h.l + (h.on ? '*' : '')).join(' ')}, stars ${s.starGot}+${L.starGain(s)}, speed ${L.trackSpeed(s)}, smarts ${L.smarts(s)} pay x${L.short(L.labPay(s))} ideas x${L.short(L.labIdeas(s))} warp ${L.lv(s, 'warp')}, ${L.PART_IDS.map(k => k + (s.parts[k] ? s.parts[k].l : 0)).join(' ')}`);
  if (Math.round(t) % 600 === 0) fin = cars = 0;
}
const all = Object.values(income).reduce((a, b) => a + b, 0), top = Object.entries(income).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ' ' + Math.round(100 * n / all) + '%').join(', '); gaps.sort((a, b) => b[0] - a[0]);
console.log(JSON.stringify({ seed, ...M, buys: undefined }).replace(/"/g, '')); if (quiet) console.log((M.buys || []).join(', '));
console.log('income:', top, '| longest waits (s @ min):', gaps.slice(0, 5).map(x => x[0].toFixed(0) + '@' + x[1]).join(' '), '| waits over 90 s by hour:', [0, 1, 2, 3].map(h => gaps.filter(x => x[0] > 90 && Math.floor(x[1] / 60) === h).length).join(' '), '| street', s.plots.map(p => p ? p.k + p.l : '-').join(' '), '| lessons', lessons, 'licences', L.licences(s), 'stars', L.licStars(s), 'road', s.hard, '| owned', Object.keys(s.tree).length, 'of', L.ROWS.length, '| runs', s.gen, 'peak', L.short(s.peak), 'ideas', L.short(s.allIdeas), 'pairs', s.found.length, 'skills', Object.keys(s.skills).length, 'trophies', s.tro.length, 'goal', s.goal, Object.entries(s.haz).map(([k, h]) => k + h.l).join(' '));
if (process.env.CURVE) require('fs').writeFileSync(process.env.CURVE, JSON.stringify(curve));

if (PRICE) require('fs').writeFileSync(PRICE, JSON.stringify(out));

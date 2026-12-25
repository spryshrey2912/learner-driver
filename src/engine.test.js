// Checks the simulation without a browser. Usage: node engine.test.js
const L = require('./engine.js'), assert = require('assert'), clone = x => JSON.parse(JSON.stringify(x));
const game = (seed, o = {}) => new L.Game(Object.assign(L.newState(seed), o)), until = (g, ok, max = 3e6) => { let n = 0; while (!ok() && n++ < max) g.step(); return ok(); };
// Tracks: every world builds one, closed and evenly spaced, and the same seed gives the same road.
for (const w of L.WORLDS) for (let i = 0; i < 6; i++) { const t = L.makeTrack(i * 977 + 3, w.shape, 34); assert(t.N > 100 && t.px.every(x => x > 20 && x < L.W - 20) && t.py.every(y => y > 20 && y < L.H - 20), w.id); for (let k = 0; k < t.N; k++) { const j = (k + 1) % t.N, d = Math.hypot(t.px[j] - t.px[k], t.py[j] - t.py[k]); assert(d > 5 && d < 15); } assert.strictEqual(L.makeTrack(i * 977 + 3, w.shape, 34).len, t.len); }
// The AI learns to finish, and the pay adds up.
const g = game(7), s = g.s; assert(until(g, () => s.passed > 0), 'never finished a track'); assert(s.credits > 0 && s.data > 0 && s.run === s.earned);
// Buying: refused without money, never past the end, prices rise.
const p = game(2); assert.strictEqual(p.buy('tickets'), 0); p.s.credits = 1e6; assert(p.buy('tickets', 10) === 10 && p.s.credits < 1e6 && p.s.credits >= 0); p.s.credits = 1e300; p.buy('cars', 1e4); assert.strictEqual(p.s.lv.cars, L.DOCK.cars.max);
for (const k in L.DOCK) assert(L.dockCost(L.newState(1), k, 3) > L.dockCost(L.newState(1), k, 2));
// Plots: building, refunds, swapping, and worlds that hold kinds back.
const b = game(3); b.s.credits = 1000; assert(!b.place(1, 'gate'), 'closed plot'); assert(!b.place(0, 'ring'), 'not here yet'); assert(b.place(0, 'gate') && b.raise(0, 3) === 3); assert(b.place(0, 'stand')); assert.strictEqual(b.s.credits, 1000 - L.BUILD.stand.cost); b.remove(0); assert.strictEqual(b.s.credits, 1000);
b.place(0, 'gate'); assert(b.openPlot() && b.swap(0, 1) && b.s.plots[1].k === 'gate' && !b.s.plots[0]); const alone = L.stopPay(b.s, 1); b.s.credits = 1e4; b.place(0, 'stand'); assert.strictEqual(L.stopPay(b.s, 1), alone * 2 * 1.15);
// Every kind of building works and only ever pays.
for (const k in L.BUILD) { const e = game(7, { top: 7, credits: 1e30, brain: Array.from(s.brain) }); e.place(0, 'gate'); e.openPlot(); assert(e.place(1, k), k); const was = e.s.earned; for (let i = 0; i < 4000; i++) { const c = e.s.credits; e.step(); assert(e.s.credits >= c && Number.isFinite(e.s.credits), k); } assert(e.s.earned > was); }
// Research: needs the node before it, keeps a trained driver as it was.
const r = game(7, { brain: Array.from(s.brain), data: 1e9 }); assert(!r.research('brain')); const car = L.newCar(r.track, r.champ); const drive = n => { let i = 0; const c = L.newCar(r.track, r.champ); while (i++ < 400) { r.cars = [c]; r.s.trackGen = 0; const go = r.step; go.call(r); if (!c.alive) break; } return c.top; }; const before = drive(); r.research('eyes'); r.research('brain'); assert.strictEqual(drive(), before);
for (const D of [L.TREE, L.STARS]) for (const k in D) { const u = D[k]; assert(!u.p || D[u.p], k); for (const l of [0, 1, u.max]) assert(typeof u.d(l) === 'string' && !/NaN|undefined/.test(u.d(l)), k); }
// Cups: a fee once per world, prizes, a new world and a car.
const c = game(7, { brain: Array.from(s.brain) }); assert(!c.startRace(), 'needs the fee'); c.s.credits = 1e4; c.s.lv.tyres = c.s.lv.engine = 5; let tries = 0;
while (!c.s.won && tries++ < 40) { assert(c.startRace()); while (!c.race.over) c.stepRace(); const R = c.race; c.endRace(); if (R.won) { assert(R.first && R.opens === 1 && R.car === 'buggy'); break; } until(c, () => false, 20000); } assert(c.s.won && c.travel(1) && !c.s.won && !c.s.paid && c.s.world === 1); assert(!c.travel(2));
// Going back to an older world and returning keeps what was paid there. A dry run of the cup changes nothing.
c.s.paid = true; assert(c.travel(0) && c.s.won && c.travel(1) && c.s.paid && !c.s.won); { const was = JSON.stringify({ ...c.s, brain: 0 }), gap = c.forecast(); assert(gap === null || Number.isFinite(gap)); assert(!c.race && JSON.stringify({ ...c.s, brain: 0 }) === was); }
// Cheering fills the ring and sets off a frenzy; goals pay once.
const h = game(4); for (let i = 0; i < 40 && !h.frenzy; i++) h.cheer(); assert(h.frenzy > 0 && h.s.frenzies === 1); for (let i = 0; i < 200; i++) h.tick(.1); assert.strictEqual(h.frenzy, 0); assert(h.goal() && h.goal() && h.s.goal === 0 && h.s.got.length === 2, 'later goals can be paid first'); assert.strictEqual(h.goal(), null); h.s.credits = 100; h.place(0, 'gate'); assert(h.goal().n > 0 && h.s.goal === 1); h.s.lv.tickets = 3; assert(h.goal() && h.s.goal === 3 && h.s.got.length === 1); for (let i = 0; i < 90; i++) { h.s.goal = i; const q = L.goalOf(h.s); assert(q.text && q.target > 0 && Number.isFinite(q.at)); }
// Rebirth keeps the AI, cars, trophies and stars, and lets go of the rest.
const z = game(7, { brain: Array.from(s.brain), run: 1e12, credits: 5, tro: ['first'], cars: ['hatch', 'buggy'], world: 1, top: 1, data: 50 }); z.s.tree.eyes = 1; z.s.tree.price = 3; const gain = L.starGain(z.s); assert(gain > 5 && z.rebirth() === gain); assert(z.s.star === gain && z.s.world === 0 && !z.s.tree.price && z.s.tree.eyes === 1 && z.s.cars.length === 2 && z.s.tro.length === 1 && z.champ); assert.strictEqual(z.rebirth(), 0);
// Saves: a round trip changes nothing, rubbish becomes safe, older versions carry over.
g.s.credits = 50; g.place(0, 'gate'); const one = clone({ ...g.s, brain: Array.from(g.s.brain) }), two = clone(L.restore(one)); for (const k of Object.keys(one)) if (k !== 'hist') assert.deepStrictEqual(two[k], one[k], k);
for (const bad of [null, 5, [], {}, { v: 9, seed: 1 }, { v: 3 }]) assert.strictEqual(L.restore(bad), null);
const hurt = L.restore({ v: 3, seed: 5, credits: -4, open: 99, world: 55, plots: [{ k: '__proto__', l: 1 }, { k: 'gate', l: 1e9 }, 7], lv: { tickets: 'x', cars: 1e9 }, tree: { eyes: 40, nope: 2 }, cars: ['x', 'rover'], car: 'x', hist: [{ p: 9 }, null], tro: ['first', 'first', 'no'], seen: { '<img>': 1 } }); new L.Game(hurt).step(); assert(hurt.credits === 0 && hurt.open === 12 && hurt.world === 7 && !hurt.plots[0] && hurt.lv.cars === L.DOCK.cars.max && hurt.tree.eyes === 3 && hurt.car === 'hatch' && hurt.tro.length === 1 && !Object.keys(hurt.seen).length);
const old = L.restore({ v: 2, seed: 8, brain: Array.from(s.brain), lv: { sensors: 2, neurons: 1, tyres: 3 }, perm: { loyal: 2 }, insight: 4, bestLeague: 3, tro: ['first', 'race1'], earned: 9e4, allPassed: 12, credits: 77, rebirths: 1 }); assert(old && old.moved && old.brain && old.tree.eyes === 2 && old.tree.brain === 1 && old.star === 16 && old.tro.length === 2 && old.allPassed === 12); new L.Game(old).step();
// Time away pays part of the rate, for a limited time, once.
const w = game(1, { rate: 10 }); w.addAway(3600 * 50); assert.strictEqual(w.s.away.got, 10 * 4 * 3600 * .5); assert.strictEqual(w.collectAway(), 72000); assert.strictEqual(w.collectAway(), 0);
assert.deepStrictEqual([0, 999, 12345, 999999, 1e6, 1.5e9, 1e36].map(L.short), ['0', '999', '12.3K', '999K', '1M', '1.5B', '1aa']);
console.log('engine: all checks passed');

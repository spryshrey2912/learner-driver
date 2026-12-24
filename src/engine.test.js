// Run: node engine.test.js
const assert = require('assert'), L = require('./engine.js');
for (let i = 0; i < 40; i++) { // every random track is drivable: smooth and never overlapping itself
  const t = L.makeTrack(i * 31 + 5, 5 + i % 9, 34);
  for (let a = 0; a < t.N; a++) for (let b = a + 14; b < t.N; b++) if (t.N - b + a > 14) assert(Math.hypot(t.px[a] - t.px[b], t.py[a] - t.py[b]) >= 78);
}
let learned = 0;
for (let q = 0; q < 6; q++) { const g = new L.Game(L.newState(q * 977 + 3)); while (!g.s.isPassed && g.s.gen < 120) g.step(); learned += g.s.isPassed; }
assert(learned >= 5, `only ${learned} of 6 AIs learned to lap`);
const g = new L.Game(L.newState(7)); while (g.s.gen < 3) g.step();
g.s.credits = 0; assert(!g.buy('engine')); g.s.credits = 1e9; assert(!g.buy('neurons'), 'locked until sensors');
for (let n = 0; n < 4; n++) for (const k in L.UP) while (g.buy(k)); for (const k in L.UP) { assert.equal(g.s.lv[k], L.UP[k].max); assert(!g.buy(k)); }
assert(g.s.credits >= 0 && g.track.half === L.val(g.s, 'width'));
assert(g.startRace()); while (!g.race.over) g.stepRace(); assert(g.race.place >= 1 && g.race.place <= 4);
g.endRace(); // rebirth: resets the run, keeps insight and permanent upgrades, never pays twice
const S = g.s; S.run = 1500 * 100; assert.equal(g.rebirth(), 10); assert.equal(g.rebirth(), 0);
assert(S.insight === 10 && S.credits === 0 && S.lv.batch === 0 && !S.brain && S.rebirths === 1);
assert(g.buyPerm('memory') && !g.buyPerm('memory') && S.insight === 6 && g.buyPerm('head') && S.lv.tyres === 1);
while (!S.brain) g.step(); const kept = S.brain; S.run = 1e6; g.rebirth(); assert(S.brain === kept && S.lv.sponsor === 1);
S.streak = 4; S.isPassed = false; g.newTrack(); assert.equal(S.streak, 0);
S.rush = 1; const rich = L.payPerStep(S); g.tick(2); assert(S.rush === 0 && Math.abs(rich / L.payPerStep(S) - 3) < .2);
assert(S.tro.includes('re1')); for (let i = 0; i < 20; i++) g.catchBalloon(); assert(S.rush > 0 && S.turbo > 0 && S.credits > 0);
// saves: old ones gain new fields, damaged ones are refused or repaired
const old = JSON.parse(JSON.stringify({ ...L.newState(5), v: 1, credits: 77, league: 3, bestLeague: 3, gen: 40, lv: { batch: 3, tyres: 99 } })); for (const k of ['dist', 'need', 'results', 'since', 'races', 'lifeGens']) delete old[k];
const up = L.restore(old); assert(up.v === 2 && up.credits === 77 && up.league === 3 && up.lifeGens === 40 && up.lv.tyres === 10 && up.lv.engine === 0 && up.since > 0);
for (const bad of [null, 5, [], {}, { v: 9, seed: 1 }, { v: 1 }]) assert.equal(L.restore(bad), null);
const odd = L.restore({ v: 2, seed: 3, credits: 'lots', lv: null, brain: [1, 2], tro: ['nope', 'first'], hist: 'x', focus: 'zoom' }); assert(odd.credits === 0 && !odd.brain && odd.tro.length === 1 && odd.focus === 'balanced'); new L.Game(odd).step();
const back = L.restore(JSON.parse(JSON.stringify({ ...S, brain: Array.from(S.brain) }))); assert(back.credits === S.credits && back.insight === S.insight && back.streak === S.streak);
S.rate = 10; S.perm.night = 0; const c0 = S.credits, aw = g.addAway(4 * 3600); assert(aw.got === 36000 && aw.paid === 7200 && S.credits === c0); g.collectAway(); assert(S.credits === c0 + 36000 && !S.away);
assert(S.dist > 0 && S.lifeGens >= S.gen && S.races === 1 && L.recommend(S) in L.UP);
// hostile saves cannot hang, print markup or break the numbers
const evil = L.restore(JSON.parse(`{"v":2,"seed":1e300,"trackSeed":1e300,"league":3e9,"bestLeague":3e9,"focus":"toString","rush":1e9,"turbo":1e999,"credits":1e300,"rebirths":1e300,"brain":[${Array(L.GENES).fill(1e300)}],
  "hist":[{"p":7,"done":"<img>","lap":"x"},${Array(99).fill('{"p":0.5,"mid":0.2}')}],"need":[1,"a",${Array(99).fill(2)}],"results":{"0":5,"1":{"place":9,"time":1e999},"2":[],"3":{"time":4}},"away":{"got":1e999,"sec":5},"defences":-4,"daily":{"day":"<b>","best":"x","won":1,"wins":3}}`));
assert(evil.league === 10 && evil.bestLeague === 10 && evil.focus === 'balanced' && evil.rush === 600 && evil.turbo === 0 && evil.credits === 1e15 && !evil.away && evil.defences === 0);
assert(evil.hist.length === 60 && evil.need.length === 40 && evil.brain.every(x => x === 5) && JSON.stringify(evil.results) === '{"1":{"place":4,"time":0,"crashes":0,"tries":1}}');
assert.deepEqual(evil.daily, { day: '', best: 0, won: false, wins: 3 });
assert.deepEqual(L.restore({ v: 2, seed: 1, hist: [{ p: 7, done: '<img>', lap: 'x' }] }).hist, [{ p: 1, lap: 0, mid: null, done: null, out: null, n: null }]);
{ const e = new L.Game(evil); e.step(); assert(e.startRace()); e.stepRace(); assert(e.cars.concat(e.race.cars.map(x => x.car)).every(c => Number.isFinite(c.x + c.a))); }
assert.equal(L.restore({ v: L.SAVE + 1, seed: 1 }), null); assert(L.restore({ v: 2, seed: 1 }).daily.day === '');
// lessons: the first finish on a new track is announced as it happens, and pay is double until then
const fresh = () => { const g = new L.Game(L.newState(3)); while (!g.s.isPassed) g.step(); return g; };
const k = fresh(), ev = k.events.map(e => e.type), h = k.s.hist[k.s.hist.length - 1];
assert(ev.filter(x => x === 'line').length === 1 && ev.indexOf('line') < ev.indexOf('pass') && k.events[ev.indexOf('line')].x > 0 && h.n === 10 && h.done >= 1 && h.out + h.done <= 10);
{ const s = L.newState(1), a = L.payPerStep(s); s.allPassed = 1; assert.equal(a / L.payPerStep(s), 2); }
{ const s = L.restore(JSON.parse(JSON.stringify(k.s))), at = s.trackNo, r = new L.Game(s), n = s.trackGen; s.need[s.need.length - 1] === n || assert.fail(); while (s.trackNo === at) r.step(); assert.equal(s.need.length, 1); } // a reload keeps the four practice lessons
{ const s = L.restore({ ...JSON.parse(JSON.stringify(k.s)), trackGen: 9, need: [8] }), r = new L.Game(s), at = s.trackNo, n = s.gen; while (s.trackNo === at) r.step(); assert.equal(s.gen - n, 3); }
// exam: repeatable, on its own tracks, changes nothing
{ const before = JSON.stringify(k.s), a = L.exam(k.s, 0), b = L.exam(k.s, 0); assert.deepEqual(a, b); assert(typeof a.done === 'boolean' && a.pct > 0 && a.pct <= 1 && a.time > 0 && JSON.stringify(k.s) === before); assert.equal(L.exam(L.newState(1), 0), null); }
// races
const run = (g, day, win) => { assert(g.startRace(day)); if (win) g.race.cars.slice(0, 3).forEach(e => { e.spec = { ...e.spec, vmax: 40 }; }); while (!g.race.over) g.stepRace(); const R = g.race; g.endRace(); return R; };
const same = (a, b) => a.N === b.N && a.px[9] === b.px[9], d1 = '2026-12-24', d2 = '2026-12-25';
k.startRace(); { const c = k.race.cars.map(e => e.car); for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) { const dx = c[i].x - c[j].x, dy = c[i].y - c[j].y, a = c[0].a; assert(Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) > 20 || Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) > 12, 'cars overlap on the grid'); } } k.endRace();
{ // a crash costs one second, then a rolling restart; a dead heat is yours; you get 5 s after the last rival
  k.startRace(); const R = k.race, y = R.cars[3], t = R.track; y.car.x += 200; y.car.y += 200; k.events.length = 0; k.stepRace(); assert(k.events[0].type === 'off' && k.events[0].you && y.crashes === 1);
  let n = 0; while (y.wait > 0) { k.stepRace(); n++; } assert(Math.abs(n * L.DT - 1) < .05 && Math.abs(y.car.v / y.spec.vmax - .35) < 1e-6);
  const end = c => { c.top = c.prog = t.N * L.LAPS; c.lap = L.LAPS; }; R.cars.forEach(e => { end(e.car); e.car.time = 50; }); k.stepRace(); assert(R.over && R.won && R.place === 1); k.endRace();
  k.s.league = 0; k.startRace(); const Q = k.race; Q.cars.slice(0, 3).forEach(e => end(e.car)); Q.cars[3].wait = 99; k.stepRace(); const at = Q.time; while (!Q.over) k.stepRace(); assert(Math.abs(Q.time - at - 5) < .1 && Q.place === 4); k.endRace(); k.s.results = {};
}
{ // daily: the same circuit for everyone, pays once a day, leaves the championship alone
  const s = k.s; s.league = 3; const other = L.newState(99), before = s.credits, w = s.daily.wins; assert(same(L.raceTrack(s, 3, 29, d1), L.raceTrack(other, 0, 29, d1)) && !same(L.raceTrack(s, 3, 29, d1), L.raceTrack(s, 3, 29, d2)));
  const R = run(k, d1, true); assert(R.daily === d1 && !R.title && R.won && R.prize === L.dailyPrize(s) && s.credits === before + R.prize && s.daily.won && s.daily.wins === w + 1 && s.daily.best > 0);
  assert(run(k, d1, true).prize === 0 && s.daily.wins === w + 1 && s.credits === before + R.prize); run(k, d2, true); assert(s.daily.day === d2 && s.daily.wins === w + 2 && s.league === 3 && !Object.keys(s.results).length);
  assert.deepEqual(L.restore(JSON.parse(JSON.stringify(s))).daily, s.daily);
}
{ // defences: a new circuit, quicker rivals and more money each time, back to none with a rebirth, which also moves every circuit
  const s = k.s; s.league = 10; const t0 = L.raceTrack(s, 9), t1 = L.raceTrack(s, 1), pay = L.defencePrize(s), R = run(k, undefined, true); assert(R.title && R.won && !R.first && R.prize === pay && s.defences === 1 && s.league === 10 && L.defencePrize(s) > pay);
  assert(!same(t0, L.raceTrack(s, 9)) && same(t1, L.raceTrack(s, 1)) && Math.abs(L.rivalSpec(9, 2, 1).vmax / L.rivalSpec(9, 2).vmax - 1.02) < 1e-9);
  s.credits = 1e9; for (const u of ['batch', 'sensors', 'neurons']) k.buy(u); s.perm.memory = 1; s.run = 1500 * 16; s.away = { got: 1500 * 9, sec: 60, paid: 60, share: .5, rate: 1 };
  assert.equal(L.insightGain(s), 5); assert.equal(k.rebirth(), 5); assert(!s.away && s.run === 0 && s.credits === 0 && s.defences === 0 && s.lv.sensors === 1 && s.lv.neurons === 1 && s.lv.batch === 0 && s.brain); assert(!same(t1, L.raceTrack(s, 1)));
}
{ // upgrades bought right after a load must not change what the trained brain does
  const g = new L.Game(L.newState(3)); let n = 0; while (g.s.passed < 8 && n++ < 1e6) g.step();
  const h = new L.Game(L.restore(JSON.parse(JSON.stringify({ ...g.s, brain: Array.from(g.s.brain) })))), was = [0, 1, 2].map(i => L.exam(h.s, i).pct); h.s.credits = 1e9; for (const u of ['batch', 'sensors', 'neurons']) assert(h.buy(u));
  assert.deepEqual([0, 1, 2].map(i => L.exam(h.s, i).pct), was);
}
{ // the first defence is not the race that won the title
  const s = L.newState(8); s.league = 9; const won = L.raceTrack(s, 9); s.league = 10; assert(!same(won, L.raceTrack(s, 9)));
}
console.log(`ok: ${learned} of 6 AIs learned to lap`);

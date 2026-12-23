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
assert(g.buyPerm('memory') && !g.buyPerm('memory') && S.insight === 2 && g.buyPerm('head') && S.lv.tyres === 1);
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
console.log(`ok: ${learned} of 6 AIs learned to lap`);

// Plays the game at full tilt to check the pace of it. Usage: node bot.js [seed] [minutes] [cheers per second]
const COACH = process.env.COACH !== '0', L = require('./engine.js'), seed = +process.argv[2] || 1, mins = +process.argv[3] || 60, taps = +(process.argv[4] ?? 2), g = new L.Game(L.newState(seed)), s = g.s;
let tried = 0, acc = 0; const log = (t, m) => console.log((t / 60).toFixed(1).padStart(6) + ' ' + m), seenW = new Set(), fx = f => x => f(x);
for (let t = 0; t < mins * 60; t += .1) {
  acc += .1 * L.trackSpeed(s, g.thrill) / L.DT; while (acc >= 1) { acc--; g.step(); }
  g.tick(.1); if (Math.random() < .1 * taps) g.cheer(); if (Math.random() < .1 / 60) g.balloon(); g.goal();
  if (Math.round(t * 10) % 10 === 0) {
    s.plots.forEach((p, i) => { if (p && p.perk === undefined) g.perk(i, (seed + i) % 2); }); if (COACH) { const h = g.hot(); if (h && !s.isPassed && s.trackGen > 3) g.practise(); if (!g.cars.some(c => c.pet)) g.teach(g.cars.filter(c => c.alive).sort((a, b) => b.top - a.top)[0]); }
    for (const e of g.events) if (e.type === 'learned' || e.type === 'easier') log(t, e.type + ' ' + (e.name || '')); g.events.length = 0;
    // buildings: put the best that is open on every plot, rings first
    if (g.openPlot()) log(t, 'plot ' + s.open);
    const kinds = Object.keys(L.BUILD).filter(k => L.BUILD[k].need <= s.top);
    for (let i = 0; i < s.open; i++) if (!s.plots[i]) { const want = i === 0 && kinds.includes('ring') ? 'ring' : kinds.filter(k => k !== 'ring' && k !== 'stand' && L.levelCost(s, k, 0) <= s.credits).pop() || 'gate'; if (g.place(i, want)) log(t, 'built ' + want + ' on ' + (i + 1)); }
      else { const best = kinds.filter(k => !['ring', 'stand'].includes(k)).pop(); if (s.plots[i].k !== best && L.levelCost(s, best, 0) * 40 < s.credits && i) { g.place(i, best); } }
    for (let n = 0; n < 30 && (s.credits < L.cupFee(s) || !s.isPassed); n++) {
      const opts = [...Object.keys(L.DOCK).map(k => [L.dockCost(s, k) * ({ speed: .5, cars: .6 }[k] || 1), () => g.buy(k), L.dockCost(s, k)]), ...s.plots.map((p, i) => p ? [L.levelCost(s, p.k, p.l), () => g.raise(i), 0] : null).filter(Boolean)].sort((a, b) => a[0] - b[0]);
      if (!opts[0][1]()) break;
    }
    const k = Object.keys(L.TREE).filter(k => L.seen(s, k) && L.treeCost(s, k) < Infinity).sort((a, b) => L.treeCost(s, a) - L.treeCost(s, b))[0]; if (k && g.research(k, seed % 2) && s.tree[k] === 1) log(t, 'research ' + k);
    if (s.isPassed && !seenW.has('p' + s.world + s.rebirths)) { seenW.add('p' + s.world + s.rebirths); log(t, 'FINISHED a track in ' + L.WORLDS[s.world].name + ', lesson ' + s.trackGen + ' pay/s ' + L.short(s.rate)); }
    if (!s.won && s.isPassed && t - tried > 45 && s.credits >= L.cupFee(s)) { tried = t; g.startRace(); while (!g.race.over) g.stepRace(); const R = g.race; log(t, `race ${L.WORLDS[s.world].name} tour ${s.tour}: place ${R.place}, crashes ${R.crashes}, car ${L.carReady(s).toFixed(2)}, engine ${s.lv.engine} tyres ${s.lv.tyres}, credits/s ${L.short(s.rate)}`); g.endRace(); if (R.won) { if (!g.travel(s.top)) g.nextTour(); if (R.car) g.drive(['snow', 'plough', 'formula', 'rover'].includes(R.car) || s.cars.length < 5 ? R.car : s.car); } }
    if (t > (s.at || 0) + 900 && L.starGain(s) > Math.max(15, s.allStar * .8)) { s.at = t; log(t, 'REBIRTH for ' + g.rebirth() + ' stars'); for (let n = 0; n < 50; n++) { const k = Object.keys(L.STARS).filter(k => L.starSeen(s, k)).sort((a, b) => L.starCost(s, a) - L.starCost(s, b))[0]; if (!g.buyStar(k)) break; } }
  }
  if (Math.round(t * 10) % 3000 === 0) log(t, `== level ${s.level} road ${s.hard} runs ${s.gen} ${L.short(s.credits)} | ${L.short(s.rate)}/s | data ${L.short(s.data)} | speed ${L.trackSpeed(s).toFixed(1)} cars ${L.carCount(s)} plots ${s.open} tickets ${s.lv.tickets} | stars for a rebirth ${L.starGain(s)}`);
  if (process.env.WHY && Math.round(t * 10) % 300 === 0) log(t, `rate ${L.short(s.rate)} cash ${L.short(s.credits)} earned ${L.short(s.earned)} | allPay ${L.short(L.allPay(s))} ticket L${s.lv.tickets} world ${s.world}+${s.tour} stops ${L.short([...Array(12)].reduce((a, _, i) => a + L.stopPay(s, i), 0))} L${s.plots[0] && s.plots[0].l} lap ${L.short(L.lapPay(s))} crowd ${s.lv.crowd} frenzy ${L.frenzyPay(s)} speed ${L.trackSpeed(s).toFixed(1)} cars ${s.lv.cars} data ${L.short(s.allData)}`);
}
console.log(JSON.stringify({ tree: s.tree, plots: s.plots.map(p => p && p.k + p.l), tro: s.tro.length, goal: s.goal }));
if (process.env.SAVE) require('fs').writeFileSync(process.env.SAVE, JSON.stringify({ ...s, saved: 0, brain: Array.from(s.brain), seen: { money: 1, shop: 1, tickets: 1, cheer: 1, goal: 1 } }));

// Plays the packed page in a real browser. Usage: node build.js && node browser.test.js [name]   (needs Playwright)
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs'), path = require('path');
const URL_ = 'file://' + path.join(__dirname, '../index.html'), KEY = 'learner-driver-v1', L = require('./engine.js'), only = process.argv[2];
let browser; const errors = [];
async function page(save, view = { width: 1280, height: 800 }) { // save: changes to a fresh state, or nothing for a new player
  const c = await browser.newContext({ viewport: view, hasTouch: view.width < 500 }), p = await c.newPage(); p.on('pageerror', e => errors.push(e.stack));
  if (save) { const s = Object.assign(L.newState(7), { gen: 3, brain: trained, saved: Date.now(), seen: { money: 1, shop: 1, tickets: 1, cheer: 1, goal: 1 } }, save); await p.goto(URL_); await p.evaluate(([k, d]) => { wiped = true; localStorage.setItem(k, d); }, [KEY, JSON.stringify(s)]); }
  await p.goto(URL_); await p.waitForTimeout(400); return p;
}
const trained = (() => { const g = new L.Game(L.newState(7)); let n = 0; while (g.s.passed < 3 && n++ < 2e6) g.step(); return Array.from(g.s.brain); })();
const tests = {
  async start() { // a calm first screen, then one thing at a time
    const p = await page(); assert(await p.isVisible('#hello')); for (const id of ['#dock', '#purse', '#goal', '[data-open=tree]']) assert(!await p.isVisible(id), id);
    await p.click('#start'); await p.waitForFunction(() => S.credits >= 12, null, { timeout: 40000 }); const a = await p.evaluate(() => Scene.at(0)); await p.mouse.click(a.x, a.y); await p.click('[data-kind=gate]'); assert.strictEqual(await p.evaluate(() => S.plots[0].k), 'gate');
    await p.waitForSelector('.d[data-k=tickets]:visible'); assert(!await p.isVisible('.d[data-k=engine]')); await p.waitForFunction(() => S.credits >= 12, null, { timeout: 40000 });
    const b = await p.locator('.d[data-k=tickets]').boundingBox(); await p.mouse.click(b.x + 30, b.y + 30); await p.waitForTimeout(80); const w = await p.locator('.d[data-k=tickets]').boundingBox(); assert(Math.abs(w.width - b.width) < 30 && w.width < 120, 'a bought button keeps its size'); assert(await p.evaluate(() => S.lv.tickets >= 1));
    const s = await p.evaluate(() => [S.earned, S.gen, save()]); await p.reload(); await p.waitForTimeout(400); assert(await p.evaluate(e => S.earned >= e && S.plots[0].k === 'gate', s[0]), 'kept after a reload'); assert(!await p.isVisible('#hello'));
  },
  async hold() { // holding buys on, sliding off stops it
    const p = await page({ credits: 1e9, plots: [{ k: 'gate', l: 1, paid: 12 }, ...Array(11).fill(null)] }), b = await p.locator('.d[data-k=tickets]').boundingBox(), at = () => p.evaluate(() => S.lv.tickets);
    await p.mouse.move(b.x + 30, b.y + 30); await p.mouse.down(); await p.waitForTimeout(900); assert(await at() > 3); await p.mouse.move(b.x, b.y - 250); await p.waitForTimeout(60); const n = await at(); await p.waitForTimeout(400); assert.strictEqual(await at(), n); await p.mouse.up();
  },
  async plots() { // a double tap on Change never replaces a building
    const p = await page({ credits: 1e6, plots: [{ k: 'gate', l: 4, paid: 60 }, ...Array(11).fill(null)] }); await p.evaluate(() => { sel = 0; showPlot(); }); await p.dblclick('[data-do=change]'); assert.strictEqual(await p.evaluate(() => S.plots[0].k + S.plots[0].l), 'gate4');
    await p.waitForTimeout(450); await p.click('[data-kind=stand]'); assert.strictEqual(await p.evaluate(() => S.plots[0].k), 'stand');
    await p.evaluate(() => { sel = 0; showPlot(); game.newTrack(true); }); await p.waitForTimeout(300); assert(await p.isVisible('#plot'), 'the card stays open on a new track');
    await p.keyboard.press('Escape'); assert(!await p.isVisible('#plot')); await p.locator('#lots button').first().focus(); await p.keyboard.press('Enter'); assert(await p.isVisible('#plot'), 'plots open from the keyboard');
  },
  async sheets() { for (const view of [{ width: 1280, height: 800 }, { width: 390, height: 844 }, { width: 360, height: 640 }, { width: 844, height: 390 }]) { // every page opens and nothing sticks out
    const p = await page({ credits: 1e9, data: 1e4, star: 50, allStar: 50, run: 1e12, top: 3, world: 3, open: 5, allPassed: 9, passed: 9, cars: ['hatch', 'buggy', 'van'], lv: { tickets: 60, cars: 6, crowd: 30, speed: 3, tyres: 4, engine: 4 } }, view); await p.waitForTimeout(500);
    assert(await p.evaluate(() => [...document.querySelectorAll('#dock *, #rail *, #top *')].every(e => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= -1 && r.right <= innerWidth + 1); })), 'fits ' + view.width);
    for (const k of ['tree', 'map', 'garage', 'ai', 'trophies', 'rebirth', 'settings']) { await p.evaluate(k => open(k), k); await p.waitForTimeout(150); assert(await p.evaluate(() => sheet.open && sheet.scrollWidth <= sheet.clientWidth + 1 && !/undefined|NaN/.test(sheet.innerText)), k + view.width); await p.click('#sheet [data-close]'); await p.waitForFunction(() => !sheet.open && page === ''); }
    await p.context().close();
  } },
  async race() { // win a cup, get the car and the next world
    const p = await page({ credits: 1e9, passed: 3, allPassed: 3, lv: { tickets: 5, cars: 2, crowd: 0, speed: 0, tyres: 9, engine: 9 } }); await p.evaluate(() => open('map')); await p.click('#enter'); await p.waitForTimeout(3000); await p.click('#push'); assert(await p.evaluate(() => game.race.push < 1)); await p.click('#skip'); await p.waitForSelector('#ask[open]', { timeout: 40000 });
    const won = await p.evaluate(() => game.race.won); await p.click('#ask .go'); await p.waitForTimeout(300); assert(await p.evaluate(() => !game.race && !document.body.classList.contains('racing'))); if (won) assert(await p.evaluate(() => S.world === 1 && S.cars.includes('buggy')));
  },
  async rebirth() { const p = await page({ run: 1e12, credits: 1e9, allStar: 1, lv: { tickets: 40, cars: 3, crowd: 3, speed: 1, tyres: 1, engine: 1 } }); await p.evaluate(() => open('rebirth')); await p.dblclick('#again'); assert.strictEqual(await p.evaluate(() => S.rebirths), 0, 'a double click is not a yes'); await p.waitForTimeout(700); await p.click('#again'); assert.strictEqual(await p.evaluate(() => S.rebirths), 1); await p.waitForSelector('#sheet[open]', { timeout: 6000 }); assert(await p.evaluate(() => S.star >= 12 && S.lv.tickets === 0)); },
  async school() { // learning can be seen and steered
    const p = await page({ allPassed: 3, level: 3, hard: 3, credits: 1e6, data: 1e6, tree: { start: 1, price: 3, bulk: 1 }, plots: [{ k: 'gate', l: 9, paid: 60 }, ...Array(11).fill(null)], past: [{ n: 0, b: trained.map(() => .01), rays: 3, hidden: 4, sense: false }] });
    const car = await p.evaluate(() => { stopped = true; const c = game.cars.find(c => c.alive); return Scene.screen(c.x, c.y); }); await p.mouse.click(car.x, car.y); assert(await p.evaluate(() => game.cars.some(c => c.pet)), 'a tapped car teaches'); await p.evaluate(() => { stopped = false; });
    await p.evaluate(() => { game.crashes.length = 0; for (let i = 0; i < 6; i++) game.crashes.push({ x: game.track.px[60], y: game.track.py[60], i: 60, g: S.trackGen = 3 }); ui(); }); await p.click('#drill'); assert(await p.evaluate(() => !!game.drill));
    await p.evaluate(() => { sel = 0; showPlot(); }); await p.click('[data-do=raise]'); await p.click('#plot [data-side="1"]'); assert.strictEqual(await p.evaluate(() => S.plots[0].perk), 1); await p.keyboard.press('Escape');
    await p.click('#run'); assert(/Driver level 3/.test(await p.textContent('#dl'))); await p.click('#show'); assert(await p.evaluate(() => game.race.show && !youOf(game.race).car.done)); await p.click('#skip'); await p.waitForSelector('#ask[open]'); assert(/Today/.test(await p.textContent('#ask'))); await p.click('#ask .go'); await p.waitForFunction(() => !game.race);
    await p.evaluate(() => { open('tree'); document.querySelector('[data-n=roads]').click(); }); await p.click('.det [data-side="1"]'); assert.strictEqual(await p.evaluate(() => S.pick.roads), 1); await p.click('.det [data-side="0"]'); assert.strictEqual(await p.evaluate(() => L.fork(S, 'roads')), 0);
  },
  async saves() { // old saves, damaged saves, moving a game, starting over
    const p = await page({ v: 2, insight: 4, tro: ['first'], lv: { sensors: 1 }, earned: 9e4 }); assert(await p.isVisible('#ask')); await p.click('#ask .go'); assert(await p.evaluate(() => S.star > 0 && S.tro.includes('first') && !!localStorage['learner-driver-v1-before-3']));
    const code = await p.evaluate(() => btoa(pack())), q = await page({ earned: 5 }); await q.evaluate(() => open('settings')); await q.click('#bring'); await q.fill('#code', 'nonsense'); await q.click('#paste'); assert(/Nothing changed/.test(await q.textContent('#codemsg'))); await q.fill('#code', code); await q.click('#paste'); await q.click('#paste'); await q.waitForLoadState(); await q.waitForTimeout(600); assert(await q.evaluate(() => S.earned >= 9e4));
    await q.evaluate(() => { document.querySelector('#ask').close(); open('settings'); }); const b = await q.locator('#wipe').boundingBox(); await q.mouse.move(b.x + 20, b.y + 15); await q.mouse.down(); await q.waitForTimeout(500); await q.mouse.up(); assert(await q.evaluate(() => S.earned >= 9e4), 'letting go keeps the game'); await q.mouse.down(); await q.waitForTimeout(2600); await q.mouse.up().catch(() => {}); assert(await q.isVisible('#hello'));
    const r = await page(); await r.evaluate(k => { wiped = true; localStorage.setItem(k, '{broken'); }, KEY); await r.reload(); await r.waitForTimeout(400); assert(await r.evaluate(k => !!localStorage[k + '-damaged'], KEY));
  },
  async speed() { const p = await page({ credits: 1e30, top: 6, world: 6, open: 12, plots: Array(12).fill(0).map((_, i) => ({ k: ['ring', 'pad', 'arch', 'sign'][i % 4], l: 60, paid: 0 })), tree: { start: 1, eyes: 3, brain: 5 }, lv: { tickets: 200, cars: 22, crowd: 200, speed: 14, tyres: 12, engine: 12 } }); await p.waitForTimeout(1500); const n = await p.evaluate(() => new Promise(ok => { let n = 0; const t = performance.now(), f = () => { n++; performance.now() - t < 3000 ? requestAnimationFrame(f) : ok(n / 3); }; f(); })); console.log('  frames a second in the busiest scene, no graphics card: ' + n.toFixed(0)); assert(n > 12); },
};
(async () => {
  browser = await chromium.launch(); let bad = 0;
  for (const k in tests) if (!only || only === k) { try { await tests[k](); console.log('ok ' + k); } catch (e) { bad++; console.log('FAILED ' + k + ': ' + e.stack.split('\n').slice(0, 4).join('\n')); } }
  await browser.close(); for (const e of new Set(errors)) { bad++; console.log('PAGE ERROR ' + e); } process.exit(bad ? 1 : 0);
})();

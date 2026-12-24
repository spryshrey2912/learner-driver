// Simulation for Learner Driver: tracks, car physics, neural net, evolution, races, economy.
// No DOM here, so it also runs in Node (see engine.test.js).
(function (root) {
'use strict';
const DT = 1 / 30, STEP = 10, CELL = 4, GRID = 110, COLS = 5, ROWS = 3;
const W = GRID * COLS * 2 + 80, H = GRID * ROWS * 2 + 80, GW = Math.ceil(W / CELL), GH = Math.ceil(H / CELL);
const LAPS = 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185 * r());

// ---------- Tracks ----------
// Grow a random tree on a coarse grid, then drive around its outline. That loop never crosses itself.
function layout(seed, size, half) {
  const r = rng(seed), tree = new Map(), key = (x, y) => y * COLS + x;
  const D = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  let nodes = [[r() * COLS | 0, r() * ROWS | 0]];
  tree.set(key(...nodes[0]), [0, 0, 0, 0]);
  while (nodes.length < size) {
    const [x, y] = nodes[r() * nodes.length | 0], d = r() * 4 | 0, nx = x + D[d][0], ny = y + D[d][1];
    if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || tree.has(key(nx, ny))) continue;
    tree.get(key(x, y))[d] = 1;
    const e = [0, 0, 0, 0]; e[(d + 2) % 4] = 1;
    tree.set(key(nx, ny), e); nodes.push([nx, ny]);
  }
  // Clockwise walk. Corners: 0 top-left, 1 top-right, 2 bottom-right, 3 bottom-left.
  const pts = []; let [cx, cy] = nodes[0], c = 0;
  for (let i = 0; i < size * 4; i++) {
    pts.push([cx * 2 + (c === 1 || c === 2), cy * 2 + (c > 1)]);
    if (tree.get(key(cx, cy))[c]) { cx += D[c][0]; cy += D[c][1]; c = (c + 3) % 4; }
    else c = (c + 1) % 4;
  }
  const P = pts.map(([x, y]) => [40 + (x + .5) * GRID + (r() - .5) * 26, 40 + (y + .5) * GRID + (r() - .5) * 26]);
  // Closed cubic B-spline, then even spacing.
  const fine = [], n = P.length;
  for (let i = 0; i < n; i++) for (let k = 0; k < 24; k++) {
    const t = k / 24, u = 1 - t, b = [u * u * u / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, t * t * t / 6];
    let x = 0, y = 0;
    for (let j = 0; j < 4; j++) { const q = P[(i + j) % n]; x += b[j] * q[0]; y += b[j] * q[1]; }
    fine.push([x, y]);
  }
  let len = 0; const cum = [0];
  for (let i = 0; i < fine.length; i++) { const a = fine[i], b = fine[(i + 1) % fine.length]; len += Math.hypot(b[0] - a[0], b[1] - a[1]); cum.push(len); }
  const N = Math.round(len / STEP), px = new Float32Array(N), py = new Float32Array(N);
  for (let i = 0, j = 0; i < N; i++) {
    const s = i / N * len; while (cum[j + 1] < s) j++;
    const a = fine[j], b = fine[(j + 1) % fine.length], t = (s - cum[j]) / (cum[j + 1] - cum[j]);
    px[i] = a[0] + (b[0] - a[0]) * t; py[i] = a[1] + (b[1] - a[1]) * t;
  }
  const ang = new Float32Array(N), curv = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = (i + N - 1) % N, b = (i + 1) % N; ang[i] = Math.atan2(py[b] - py[a], px[b] - px[a]); }
  for (let i = 0; i < N; i++) { const d = ang[(i + 2) % N] - ang[(i + N - 2) % N]; curv[i] = Math.atan2(Math.sin(d), Math.cos(d)) / (4 * STEP); }
  for (let i = 0; i < N; i++) {
    if (Math.abs(curv[i]) > 1 / (half + 4)) return null;
    for (let j = i + 14; j < N; j++) if (N - j + i > 14 && (px[i] - px[j]) ** 2 + (py[i] - py[j]) ** 2 < (half * 2 + 10) ** 2) return null;
  }
  // Start on the straightest stretch.
  let best = 1e9, start = 0;
  for (let i = 0; i < N; i++) { let s = 0; for (let k = -6; k < 16; k++) s += Math.abs(curv[(i + k + N) % N]); if (s < best) { best = s; start = i; } }
  let corners = 0; // separate bends, for the race guide
  for (let i = 0; i < N; i++) if (Math.abs(curv[i]) > .009 && Math.abs(curv[(i + N - 1) % N]) <= .009) corners++;
  return { px, py, ang, curv, N, len, start, corners };
}
function makeTrack(seed, size, half) {
  let t = null; seed = seed >>> 0;
  // Always check against the widest road, so widening never changes the layout.
  for (let k = 0; !t; k++) t = layout(seed + k * 7919, size, 34);
  t.seed = seed; t.size = size; t.half = half;
  const g = t.dist = new Float32Array(GW * GH).fill(998001), R = 14; // squared until the last line
  for (let i = 0; i < t.N; i++) {
    const gx = t.px[i] / CELL | 0, gy = t.py[i] / CELL | 0;
    for (let y = Math.max(0, gy - R); y <= Math.min(GH - 1, gy + R); y++) for (let x = Math.max(0, gx - R); x <= Math.min(GW - 1, gx + R); x++) {
      const u = (x + .5) * CELL - t.px[i], v = (y + .5) * CELL - t.py[i], d = u * u + v * v, k = y * GW + x;
      if (d < g[k]) g[k] = d;
    }
  }
  for (let k = 0; k < g.length; k++) g[k] = Math.sqrt(g[k]);
  return t;
}
const RANGE = 220;
function ray(t, x, y, a) {
  const c = Math.cos(a), s = Math.sin(a); let d = 0;
  while (d < RANGE) {
    const gx = (x + c * d) / CELL | 0, gy = (y + s * d) / CELL | 0;
    const room = gx < 0 || gy < 0 || gx >= GW || gy >= GH ? -1 : t.half - t.dist[gy * GW + gx];
    if (room <= 0) return d;
    d += Math.max(room, 3);
  }
  return RANGE;
}

// ---------- Neural net ----------
// Weights are stored at full size and masked by what is unlocked, so an upgrade never erases learning.
const RAYS = [0, -.6, .6, -1.35, 1.35, -.28, .28, -.95, .95], MAXR = RAYS.length, IN = MAXR + 2, MAXH = 14;
const GENES = IN * MAXH + (MAXH + 1) * 2;
function newBrain(r) { const g = new Float32Array(GENES); for (let i = 0; i < GENES; i++) g[i] = gauss(r) * .7; g[GENES - 1] = .6; return g; } // last gene: a learner that likes the throttle
function think(b, net, car) { // fills car.inp, car.hid, car.out
  const { inp, hid, out } = car;
  for (let h = 0; h < net.hidden; h++) {
    let s = 0; const o = h * IN;
    for (let i = 0; i < net.rays; i++) s += inp[i] * b[o + i];
    s += inp[MAXR] * b[o + MAXR] + b[o + MAXR + 1];
    hid[h] = Math.tanh(s);
  }
  for (let k = 0; k < 2; k++) {
    const o = IN * MAXH + k * (MAXH + 1); let s = b[o + MAXH];
    for (let h = 0; h < net.hidden; h++) s += hid[h] * b[o + h];
    out[k] = Math.tanh(s);
  }
}
function mutate(p, r, amount) {
  const g = p.slice(), rate = .06 + amount * .25;
  for (let i = 0; i < GENES; i++) if (r() < rate) g[i] = clamp(g[i] + gauss(r) * amount, -5, 5);
  return g;
}
// New hidden neurons start silent (zero output weight), so they cannot break a trained driver.
function silence(b, from, to) { for (let k = 0; k < 2; k++) for (let h = from; h < to; h++) b[IN * MAXH + k * (MAXH + 1) + h] = 0; }
function silenceRays(b, from, to) { for (let h = 0; h < MAXH; h++) for (let i = from; i < to; i++) b[h * IN + i] = 0; }

// ---------- Cars ----------
function newCar(t, brain) {
  const i = t.start;
  return { brain, x: t.px[i], y: t.py[i], a: t.ang[i], v: 0, i, prog: 0, time: 0, best: 0, lap: 0, lapAt: 0, idle: 0, edge: 0, top: 0, alive: true, done: false,
    inp: new Float32Array(MAXR + 1), hid: new Float32Array(MAXH), out: new Float32Array(2), rays: new Float32Array(MAXR) };
}
function drive(t, c, spec, steer, gas) {
  c.v = clamp(c.v + (gas > 0 ? gas * spec.accel * (1 - c.v / spec.vmax) : gas * 260) * DT, 0, spec.vmax);
  // Turning is limited by the steering lock when slow and by tyre grip when fast.
  const turn = Math.min(c.v / 26, spec.grip / Math.max(c.v, 1));
  c.a += steer * turn * DT;
  c.x += Math.cos(c.a) * c.v * DT; c.y += Math.sin(c.a) * c.v * DT;
  c.time += DT;
  let bi = c.i, bd = 1e9;
  for (let k = -3; k <= 4; k++) { const j = (c.i + k + t.N) % t.N, d = (c.x - t.px[j]) ** 2 + (c.y - t.py[j]) ** 2; if (d < bd) { bd = d; bi = j; } }
  let step = bi - c.i; if (step > t.N / 2) step -= t.N; if (step < -t.N / 2) step += t.N;
  c.i = bi; c.prog += step;
  const off = Math.sqrt(bd); c.edge += off / t.half;
  if (c.prog > c.top) { c.top = c.prog; c.idle = 0; } else c.idle += DT;
  const lap = Math.floor(c.top / t.N);
  if (lap > c.lap) { const lt = c.time - c.lapAt; if (!c.best || lt < c.best) c.best = lt; c.lap = lap; c.lapAt = c.time; }
  return off < t.half - 4;
}
function driveAI(t, c, spec, net) {
  for (let k = 0; k < net.rays; k++) { c.rays[k] = ray(t, c.x, c.y, c.a + RAYS[k]); c.inp[k] = c.rays[k] / (c.rays[k] + 45) * 3 - 1.5; }
  c.inp[MAXR] = c.v / 100 - 1;
  think(c.brain, net, c);
  return drive(t, c, spec, c.out[0], c.out[1]);
}

// ---------- Upgrades ----------
const METRE = .2, kmh = v => Math.round(v * METRE * 3.6); // one track unit is 20 cm, so a car is 4 m long
const UP = {
  batch:   { name: 'Class size', max: 14, cost: 30, k: 1.9, val: l => 10 + l * 4, show: v => v + ' cars', why: 'More learners try each lesson, so good habits turn up sooner.' },
  compute: { need: 'batch', name: 'Training speed', max: 9, cost: 60, k: 2.7, val: l => [1, 2, 3, 4, 5, 6, 8, 10, 13, 16][l], show: v => v + '× speed', why: 'Lessons run faster than real time.' },
  sensors: { need: 'batch', name: 'Sensors', max: 3, cost: 150, k: 9, val: l => 3 + l * 2, show: v => v + ' beams', why: 'The AI sees more of the road.' },
  neurons: { need: 'sensors', name: 'Brain size', max: 5, cost: 120, k: 4.2, val: l => 4 + l * 2, show: v => v + ' neurons', why: 'A larger neural network. Old skills are kept.' },
  engine:  { need: 'tyres', name: 'Engine', max: 10, cost: 90, k: 2.7, val: l => 150 + l * 15, show: v => kmh(v) + ' km/h', why: 'Faster straights, but the AI must relearn its braking.' },
  tyres:   { name: 'Tyres', max: 10, cost: 80, k: 2.7, val: l => 210 + l * 42, show: v => v + ' grip', why: 'Carry more speed through corners.' },
  width:   { need: 'sponsor', name: 'Wider road', max: 4, cost: 100, k: 5, val: l => 26 + l * 2, show: v => +(v * 2 * METRE).toFixed(1) + ' m wide', why: 'More room for mistakes, in training and in races.' },
  sponsor: { name: 'Sponsors', max: 14, cost: 70, k: 2.15, val: l => +Math.pow(1.22, l).toFixed(2), show: v => '×' + v + ' pay', why: 'Every metre driven pays more.' },
  length:  { need: 'sponsor', name: 'Longer circuit', max: 8, cost: 200, k: 2.8, val: l => 5 + l, show: v => '×' + v / 5 + ' length', why: 'More corners, and every finish pays more. Builds a new track.' },
  stands:  { need: 'length', name: 'Stands', max: 6, cost: 250, k: 3.6, val: l => +(1 + l * .35).toFixed(1), show: v => '×' + v + ' finish bonus', why: 'A crowd pays more when your AI finishes a track.' },
};
// Permanent upgrades, paid in insight, which only a rebirth gives.
const PERM = {
  loyal:   { name: 'Loyal sponsors', max: 10, cost: 1, k: 1.7, show: l => `Driving pays ×${1 + l * .5}`, why: 'Every credit from driving and finishes.' },
  head:    { name: 'Head start', max: 5, cost: 2, k: 2, show: l => l ? `Start with level ${l}` : 'Start from zero', why: 'Class size, tyres and sponsors begin each run upgraded.' },
  clock:   { name: 'Overclock', max: 4, cost: 3, k: 2, show: l => `Training speed ×${1 + l * .25}`, why: 'Stacks with the training speed upgrade.' },
  crew:    { name: 'Pit crew', max: 1, cost: 5, k: 1, show: l => l ? 'Buys for you' : 'Buy by hand', why: 'Buys the cheapest upgrade by itself. Switch it off in the Lab.' },
  memory:  { name: 'Muscle memory', max: 1, cost: 4, k: 1, show: l => l ? 'The AI remembers' : 'The AI forgets', why: 'Your AI keeps its driving skill, sensors and brain size through a rebirth.' },
  balloon: { name: 'Bigger balloons', max: 5, cost: 2, k: 1.8, show: l => `Balloon prizes ×${1 + l * .3}`, why: 'More credits, and bonuses that last longer.' },
  night:   { name: 'Night shift', max: 5, cost: 2, k: 1.8, show: l => `${50 + l * 10}% pay for ${2 + l * 2} hours`, why: 'What your AI earns while you are away.' },
};
// id, name, goal, how far along you are, target, shape in the cabinet
const TROPHIES = [
  ['first', 'First finish', 'Finish a track', s => s.allPassed, 1, 'cup'], ['ten', 'Regular', 'Finish 10 tracks', s => s.allPassed, 10, 'cup'], ['hundred', 'Road scholar', 'Finish 100 tracks', s => s.allPassed, 100, 'cup'], ['five', 'Well travelled', 'Finish 500 tracks', s => s.allPassed, 500, 'cup'],
  ['race1', 'On the podium', 'Win race 1', s => s.bestLeague, 1, 'shield'], ['race5', 'Contender', 'Win race 5', s => s.bestLeague, 5, 'shield'], ['race10', 'World champion', 'Win race 10', s => s.bestLeague, 10, 'shield'], ['quick', 'Quick study', 'Finish a new track on its first lesson', s => s.quick, 1, 'medal'],
  ['streak3', 'Warmed up', 'Reach a streak of 3', s => s.bestStreak, 3, 'flame'], ['streak10', 'On fire', 'Reach a streak of 10', s => s.bestStreak, 10, 'flame'], ['streak25', 'Unstoppable', 'Reach a streak of 25', s => s.bestStreak, 25, 'flame'], ['pop1', 'Pop', 'Catch a balloon', s => s.caught, 1, 'balloon'],
  ['pop20', 'Sharp eyes', 'Catch 20 balloons', s => s.caught, 20, 'balloon'], ['rich1', 'Funded', 'Earn 10k credits in total', s => s.earned, 1e4, 'coin'], ['rich2', 'Millionaire', 'Earn 1M credits in total', s => s.earned, 1e6, 'coin'], ['rich3', 'Tycoon', 'Earn 100M credits in total', s => s.earned, 1e8, 'coin'],
  ['class', 'Full house', 'Train 40 cars at once', s => val(s, 'batch'), 40, 'medal'], ['max', 'Finished article', 'Take any upgrade to its maximum', s => Object.keys(UP).filter(k => s.lv[k] >= UP[k].max).length, 1, 'medal'], ['re1', 'Second life', 'Rebirth once', s => s.rebirths, 1, 'ring'], ['re5', 'Old soul', 'Rebirth 5 times', s => s.rebirths, 5, 'ring'],
];
const FOCUS = { careful: { pace: 1, tidy: 4 }, balanced: { pace: 1, tidy: 2 }, fast: { pace: 3, tidy: 0 } }; // what a lesson rewards, on top of distance
const LEAGUES = ['Car park cup', 'Village lanes', 'Ring road rally', 'County trophy', 'Coast run', 'Night circuit', 'Motorway masters', 'National final', 'Continental', 'World title'];
const PAR_NAMES = ['Mabel', 'Otto', 'Priya'];

// d: World title defences won, each making rivals 2% quicker. Corner speed goes with the root of grip, hence q * q.
const rivalSpec = (l, i, d = 0) => { const k = 1 - (2 - i) * .07, q = 1 + d * .02; return { vmax: (136 + l * 17.5) * k * q, accel: (100 + l * 13) * q, grip: (165 + l * 50) * k * q * q }; };

const SAVE = 2;
// Turns whatever was stored into a safe state, or null if it cannot be one. Version 1 saves gain the newer fields.
function restore(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d) || !(d.v >= 1 && d.v <= SAVE) || !Number.isFinite(d.seed)) return null;
  const s = newState(d.seed >>> 0), num = (x, or) => Number.isFinite(x) ? clamp(x, 0, 1e15) : or, obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  for (const k in s) {
    const a = s[k], b = d[k]; if (b === undefined || b === null || k === 'v') continue;
    if (typeof a === 'number') { s[k] = k === 'seed' ? s.seed : k === 'trackSeed' ? (Number.isFinite(b) ? b >>> 0 : a) : num(b, a); } else if (typeof a === typeof b && Array.isArray(a) === Array.isArray(b) && k !== 'lv' && k !== 'perm') s[k] = b;
  }
  for (const k in UP) s.lv[k] = clamp(obj(d.lv)[k] | 0, 0, UP[k].max);
  for (const k in PERM) s.perm[k] = clamp(obj(d.perm)[k] | 0, 0, PERM[k].max);
  s.brain = d.brain && d.brain.length === GENES && Array.from(d.brain).every(Number.isFinite) ? Array.from(d.brain, x => clamp(x, -5, 5)) : null;
  const a = obj(d.away); s.away = num(a.got, 0) && num(a.sec, 0) ? { got: num(a.got), sec: num(a.sec), paid: num(a.paid, 0) || num(a.sec), share: num(a.share, 0) || .5, rate: num(a.rate, 0) } : null;
  if (!Object.keys(FOCUS).includes(s.focus)) s.focus = 'balanced';
  s.explore = clamp(s.explore, .05, 1); for (const k of ['league', 'bestLeague']) s[k] = Math.min(s[k], LEAGUES.length) | 0; s.rush = Math.min(s.rush, 600); s.turbo = Math.min(s.turbo, 600); s.trackNo = Math.max(1, s.trackNo);
  s.tro = [...new Set(s.tro)].filter(id => TROPHIES.some(t => t[0] === id)); s.need = s.need.filter(Number.isFinite).slice(-40).map(x => clamp(x, 1, 1e6));
  s.defences = Math.min(s.defences, 99) | 0; s.seen = {}; for (const k of ['intro', 'garage', 'race', 'reb']) if (Number.isFinite(obj(d.seen)[k])) s.seen[k] = obj(d.seen)[k];
  s.hist = s.hist.filter(h => h && Number.isFinite(h.p)).slice(-60).map(h => ({ p: clamp(h.p, 0, 1), lap: num(h.lap, 0), mid: num(h.mid, null), done: num(h.done, null), out: num(h.out, null), n: num(h.n, null) }));
  const y = obj(d.daily); s.daily = { day: /^\d{4}-\d\d-\d\d$/.test(y.day) ? String(y.day) : '', best: num(y.best, 0), won: y.won === true, wins: num(y.wins, 0) };
  s.results = {}; for (let l = 0; l < LEAGUES.length; l++) { const r = obj(obj(d.results)[l]); if (Number.isFinite(r.place)) s.results[l] = { place: clamp(r.place | 0, 1, 4), time: num(r.time, 0), crashes: Math.max(0, r.crashes | 0), tries: Math.max(1, r.tries | 0) }; }
  if (d.run === undefined) { s.run = s.earned; s.allPassed = s.passed; s.bestLeague = s.league; } // saves from before rebirth
  if (d.v < 2) { s.lifeGens = s.gen; s.wins = s.bestLeague; s.runWins = s.league; s.since = Date.now(); }
  return s;
}

function newState(seed) {
  const s = { v: SAVE, seed, credits: 0, earned: 0, lv: {}, league: 0, gen: 0, trackNo: 1, trackGen: 0, trackSeed: seed + 1, passed: 0, isPassed: false,
    focus: 'balanced', explore: .45, autoTrack: true, hist: [], bestLap: 0, brain: null, rate: 0, saved: 0,
    run: 0, insight: 0, rebirths: 0, perm: {}, allPassed: 0, bestLeague: 0, streak: 0, bestStreak: 0, quick: 0, caught: 0, rush: 0, turbo: 0, crewOn: true, tro: [],
    // Counted for the statistics page. since: these began partway through an older save.
    dist: 0, runDist: 0, crashes: 0, lifeGens: 0, races: 0, wins: 0, runRaces: 0, runWins: 0, topPace: 0, need: [], results: {}, away: null, since: 0, seen: {},
    // defences: World title defences won this run. daily: the last day raced, its best time (0 = none), if its prize is taken, and days won in all.
    defences: 0, daily: { day: '', best: 0, won: false, wins: 0 } };
  for (const k in PERM) s.perm[k] = 0;
  for (const k in UP) s.lv[k] = 0;
  return s;
}
const val = (s, k) => UP[k].val(s.lv[k]);
const cost = (s, k) => s.lv[k] >= UP[k].max ? Infinity : Math.round(UP[k].cost * Math.pow(UP[k].k, s.lv[k]));
// A tree node opens once its parent has a level. Levels bought before the tree existed stay open.
const unlocked = (s, k) => !UP[k].need || s.lv[k] > 0 || s.lv[UP[k].need] > 0;
const spec = s => ({ vmax: val(s, 'engine'), accel: 110 + s.lv.engine * 12, grip: val(s, 'tyres') });
const net = s => ({ rays: val(s, 'sensors'), hidden: val(s, 'neurons') });
const streakPay = s => 1 + .1 * Math.min(s.streak, 10);
const payMult = s => (1 + s.perm.loyal * .5) * (1 + s.tro.length * .02) * streakPay(s) * (s.rush > 0 ? 3 : 1);
const permCost = (s, k) => s.perm[k] >= PERM[k].max ? Infinity : Math.round(PERM[k].cost * Math.pow(PERM[k].k, s.perm[k]));
const insightGain = s => Math.floor(Math.sqrt((s.run + (s.away ? s.away.got : 0)) / 1500)); // waiting away pay counts, rebirth collects it
const MIN_GAIN = 3; // a rebirth opens once it is worth this much insight
const trainSpeed = s => val(s, 'compute') * (1 + s.perm.clock * .25) * (s.turbo > 0 ? 2 : 1);
const payPerStep = s => (s.allPassed ? .012 : .024) * val(s, 'sponsor') * payMult(s); // double until the first finish ever, when nothing else pays
const passBonus = s => Math.round(40 * val(s, 'length') / 5 * val(s, 'sponsor') * val(s, 'stands') * (1 + s.league * .25) * payMult(s));
// The upgrade worth buying next: the cheapest one, leaning to the car while rivals are quicker.
const quickEnough = s => { const m = spec(s), v = rivalSpec(Math.min(s.league, LEAGUES.length - 1), 2, s.defences); return m.vmax / v.vmax + Math.sqrt(m.grip / v.grip / .8) >= 2; };
const recommend = s => { const slow = !quickEnough(s); return Object.keys(UP).filter(k => unlocked(s, k) && s.lv[k] < UP[k].max).sort((a, b) => cost(s, a) * (slow && (a === 'engine' || a === 'tyres') ? .5 : 1) - cost(s, b) * (slow && (b === 'engine' || b === 'tyres') ? .5 : 1))[0]; };
const awayTerms = s => ({ share: .5 + s.perm.night * .1, hours: 2 + s.perm.night * 2 });
// A new set of circuits each life (not 7919, the step makeTrack retries with, or lives would share circuits), and a new title circuit after each defence. With day ('YYYY-MM-DD') the circuit depends on the date alone.
const raceTrack = (s, l, half = 29, day) => {
  if (day) { const n = +day.replace(/-/g, ''); return makeTrack(n * 104729, 7 + n % 6, half); }
  return makeTrack(s.seed + 1000 + l * 97 + s.rebirths * 104729 + (l === LEAGUES.length - 1 && s.league > l ? (s.defences + 1) * 1009 : 0), 5 + Math.min(l, 8), half);
};
const prize = l => Math.round(200 * Math.pow(1.9, l));
const dailyPrize = s => 3 * prize(Math.min(s.league, LEAGUES.length - 1)); // once a day
const defencePrize = s => prize(LEAGUES.length - 1) * (3 + s.defences); // the first is worth about a minute of training pay at that point
// The champion drives practice track number i of the exam, which no lesson uses. Changes nothing in s.
function exam(s, i) {
  if (!s.brain) return null;
  const t = makeTrack(s.seed + 500000 + i * 997, val(s, 'length'), val(s, 'width')), c = newCar(t, s.brain), sp = spec(s), nt = net(s);
  while (c.lap < LAPS && c.time < 150) if (!driveAI(t, c, sp, nt) || c.idle > 1.5) break;
  return { done: c.lap >= LAPS, pct: Math.min(1, c.top / (LAPS * t.N)), time: c.time };
}

class Game {
  constructor(state) {
    this.s = state; this.r = rng(state.seed ^ (state.gen * 2654435761) ^ 0x5bd1e995);
    this.pop = []; this.race = null; this.events = []; this.passedAt = state.isPassed ? Math.min(state.need[state.need.length - 1] || 0, state.trackGen) : 0;
    this.champ = state.brain = state.brain ? Float32Array.from(state.brain) : null; // one array, so buy() silences both
    this.build(); this.spawn(this.champ ? [this.champ] : []);
  }
  emit(type, d) { this.events.push({ type, ...d }); if (this.events.length > 50) this.events.shift(); }
  build() { this.track = makeTrack(this.s.trackSeed, val(this.s, 'length'), val(this.s, 'width')); }
  newTrack(keepStreak) {
    const s = this.s; if (!s.isPassed && !keepStreak) { if (s.streak > 1) this.emit('lost', { had: s.streak }); s.streak = 0; } // skipping a hard track ends the streak
    s.trackSeed = this.r() * 2 ** 31 | 0;
    s.trackNo++; s.trackGen = 0; s.isPassed = false; s.bestLap = 0; s.hist = [];
    this.build(); this.spawn(this.elite || (this.champ ? [this.champ] : []));
  }
  spawn(parents) {
    const n = val(this.s, 'batch'), brains = parents.slice(0, 3), amount = this.s.explore * Math.sqrt(3 / val(this.s, 'sensors')); // more inputs, gentler changes to each
    while (brains.length < n) {
      const fresh = !parents.length || this.r() < .08;
      // Bias parents towards the front of the ranking.
      brains.push(fresh ? newBrain(this.r) : mutate(parents[parents.length * this.r() ** 2 | 0], this.r, amount * Math.pow(6, this.r() * 2 - 1)));
    }
    this.cars = brains.map(b => newCar(this.track, b)); this.t = 0; this.lined = false;
  }
  fitness(c) {
    const w = FOCUS[this.s.focus], whole = LAPS * this.track.N, p = Math.min(1, c.top / whole);
    const pace = c.top * STEP / Math.max(c.time, 1) / 200, tidy = 1 - c.edge * DT / Math.max(c.time, DT);
    return p * 10 + (c.done ? 3 : 0) + p * pace * w.pace * (c.done ? 3 : 1) + p * tidy * w.tidy;
  }
  addAway(sec) { // sets pay aside for time spent away; collectAway pays it out
    const s = this.s, w = awayTerms(s), paid = Math.min(sec, w.hours * 3600), got = Math.floor(s.rate * paid * w.share); if (got < 1) return null;
    s.away = { got: got + (s.away ? s.away.got : 0), sec: sec + (s.away ? s.away.sec : 0), paid: paid + (s.away ? s.away.paid : 0), share: w.share, rate: s.rate }; return s.away;
  }
  collectAway() { const a = this.s.away; if (!a) return 0; this.s.away = null; this.earn(a.got); return a.got; }
  earn(n) { this.s.credits += n; this.s.earned += n; this.s.run += n; }
  step() { // one tick of training
    const t = this.track, sp = spec(this.s), nt = net(this.s), pay = payPerStep(this.s); let live = 0;
    for (const c of this.cars) {
      if (!c.alive) continue;
      const before = c.top;
      const on = driveAI(t, c, sp, nt); if (!on || c.idle > 1.5) { c.alive = false; if (!on) { c.crash = true; this.s.crashes++; } }
      if (c.top > before) { const m = (c.top - before) * STEP * METRE; this.s.dist += m; this.s.runDist += m; this.earn((c.top - before) * pay); }
      if (c.lap >= LAPS) { c.done = true; c.alive = false; if (!this.s.isPassed && !this.lined) { this.lined = true; this.emit('line', { x: c.x, y: c.y }); } }
      if (c.alive) live++;
    }
    this.t += DT;
    if (!live || this.t > 150) this.endGen();
  }
  endGen() {
    const s = this.s, t = this.track;
    const ranked = this.cars.map(c => ({ c, f: this.fitness(c) })).sort((a, b) => b.f - a.f), top = ranked[0].c;
    this.champ = top.brain; this.elite = ranked.slice(0, Math.max(3, this.cars.length * .2 | 0)).map(x => x.c.brain);
    s.brain = this.champ; s.gen++; s.trackGen++; s.lifeGens++;
    for (const { c } of ranked) if (c.done && c.best && (!s.bestLap || c.best < s.bestLap)) s.bestLap = c.best;
    const far = this.cars.map(c => Math.min(1, c.top / (LAPS * t.N))).sort((a, b) => a - b);
    for (const { c } of ranked) if (c.best) s.topPace = Math.max(s.topPace, t.len / c.best);
    s.hist.push({ p: Math.min(1, top.top / (LAPS * t.N)), lap: top.done ? top.best : 0, mid: far[far.length >> 1], done: ranked.filter(x => x.c.done).length, out: ranked.filter(x => x.c.crash).length, n: ranked.length }); if (s.hist.length > 60) s.hist.shift();
    if (top.done && !s.isPassed) {
      s.isPassed = true; s.passed++; s.allPassed++; if (s.trackGen === 1) s.quick++;
      const had = s.streak; s.need.push(s.trackGen); if (s.need.length > 40) s.need.shift();
      s.streak = s.trackGen <= 3 ? s.streak + 1 : 0; s.bestStreak = Math.max(s.bestStreak, s.streak); const b = passBonus(s); this.earn(b);
      this.emit('pass', { bonus: b, gens: s.trackGen, streak: s.streak, lost: s.streak ? 0 : had });
      this.passedAt = s.trackGen;
    }
    if (s.autoTrack && s.isPassed && s.trackGen >= (this.passedAt || 0) + 4) { this.newTrack(); return; }
    this.spawn(this.elite);
  }
  buy(k) {
    const s = this.s, c = cost(s, k); if (!unlocked(s, k) || !(s.credits >= c)) return false;
    const old = net(s); s.credits -= c; s.lv[k]++; this.emit('buy', { k });
    const now = net(s), all = new Set([...(this.elite || []), ...this.cars.map(c => c.brain)]); if (this.champ) all.add(this.champ);
    if (now.hidden > old.hidden) all.forEach(b => silence(b, old.hidden, now.hidden));
    if (now.rays > old.rays) all.forEach(b => silenceRays(b, old.rays, now.rays));
    if (k === 'width') this.track.half = val(s, 'width');
    if (k === 'length') this.newTrack(true);
    return true;
  }
  tick(sec) { // real seconds, not training time
    const s = this.s; if (!this.race) { s.rush = Math.max(0, s.rush - sec); s.turbo = Math.max(0, s.turbo - sec); }
    this.crewAt = (this.crewAt || 0) + sec;
    if (this.crewAt < 1) return; this.crewAt = 0;
    if (s.perm.crew && s.crewOn && !this.race) { const k = Object.keys(UP).filter(k => unlocked(s, k)).sort((a, b) => cost(s, a) - cost(s, b))[0]; this.buy(k); }
    for (const [id, name, goal, at, target] of TROPHIES) if (!s.tro.includes(id) && at(s) >= target) { s.tro.push(id); this.emit('trophy', { id, name, goal }); }
  }
  catchBalloon() {
    const s = this.s, m = 1 + s.perm.balloon * .3, x = this.r(); s.caught++;
    if (x < .4) { const n = Math.round(Math.max(25, s.rate * 60) * m); this.earn(n); return { kind: 'cash', n }; }
    const kind = x < .7 ? 'rush' : 'turbo', n = Math.round((kind === 'rush' ? 20 : 30) * m); s[kind] += n; return { kind, n };
  }
  rebirth() {
    const s = this.s, gain = insightGain(s); if (gain < MIN_GAIN || this.race) return 0;
    this.collectAway(); s.insight += gain; s.rebirths++; const { sensors, neurons } = s.lv;
    Object.assign(s, { credits: 0, run: 0, league: 0, gen: 0, trackNo: 0, passed: 0, runDist: 0, runRaces: 0, runWins: 0, results: {}, defences: 0, streak: 0, rate: 0, rush: 0, turbo: 0, isPassed: true });
    for (const k in UP) s.lv[k] = 0; this.headStart();
    if (s.perm.memory) Object.assign(s.lv, { sensors, neurons }); else { s.brain = this.champ = this.elite = null; }
    this.newTrack(); return gain;
  }
  headStart() { const s = this.s; for (const k of ['batch', 'tyres', 'sponsor']) s.lv[k] = Math.max(s.lv[k], s.perm.head); }
  buyPerm(k) {
    const s = this.s, c = permCost(s, k); if (!(s.insight >= c)) return false;
    s.insight -= c; s.perm[k]++; if (k === 'head') this.headStart(); return true;
  }
  // ---------- Races: a circuit the AI has not trained on ----------
  startRace(day) { // day: 'YYYY-MM-DD' for the daily circuit, against the rivals of your round
    const s = this.s, l = Math.min(s.league, LEAGUES.length - 1); if (!this.champ) return false;
    const t = raceTrack(s, l, Math.max(29, val(s, 'width')), day), d = l === LEAGUES.length - 1 && !day ? s.defences : 0;
    const rivals = PAR_NAMES.map((name, i) => ({ name, spec: rivalSpec(l, i, d), car: newCar(t, null) }));
    const you = { name: 'Your AI', you: true, spec: spec(s), car: newCar(t, this.champ), crashes: 0, wait: 0 };
    this.race = { league: l, track: t, title: !day && s.league >= LEAGUES.length, daily: day || null, prize: 0, cars: [...rivals, you], time: 0, over: false };
    // Grid from the front: Priya, you, Otto, Mabel, a car length apart on alternate sides.
    this.race.cars.forEach((e, i) => { const c = e.car, back = [3, 2, 0, 1][i] * 2, side = (back % 4 ? 1 : -1) * t.half * .42, j = (t.start - back + t.N) % t.N; c.i = j; c.prog = -back; c.a = t.ang[j]; c.x = t.px[j] - Math.sin(c.a) * side; c.y = t.py[j] + Math.cos(c.a) * side; });
    return true;
  }
  stepRace() {
    const R = this.race, t = R.track, nt = net(this.s); if (R.over) return;
    R.time += DT;
    for (const e of R.cars) {
      const c = e.car; if (c.done) continue;
      if (e.wait > 0) { e.wait -= DT; c.time += DT; if (e.wait <= 0) c.v = e.spec.vmax * .35; continue; } // rolling restart
      if (e.you) {
        if (!driveAI(t, c, e.spec, nt) || c.idle > 2.5) { // marshals put the car back on the road
          this.emit('off', { x: c.x, y: c.y, you: true });
          e.crashes++; e.wait = 1; c.x = t.px[c.i]; c.y = t.py[c.i]; c.a = t.ang[c.i]; c.v = 0; c.idle = 0;
        }
      } else rival(t, c, e.spec);
      if (c.lap >= LAPS) { c.done = true; e.finish = c.time; }
    }
    const you = R.cars[3];
    if (!R.closes && R.cars.slice(0, 3).every(e => e.finish)) R.closes = R.time + 5; // seconds left for you to finish
    if (you.finish || R.time > 240 || R.time >= R.closes) {
      R.over = true;
      R.order = [...R.cars].sort((a, b) => (a.finish || 1e9) - (b.finish || 1e9) || (a.finish ? 0 : b.car.top - a.car.top) || !!b.you - !!a.you); // ties go to you
      R.place = R.order.indexOf(you) + 1; R.crashes = you.crashes; R.won = R.place === 1;
      const s = this.s; s.races++; s.runRaces++; if (R.won) { s.wins++; s.runWins++; }
      if (R.daily) {
        if (s.daily.day !== R.daily) Object.assign(s.daily, { day: R.daily, best: 0, won: false });
        const D = s.daily; if (you.finish && (!D.best || you.finish < D.best)) D.best = you.finish;
        if (R.won && !D.won) { R.prize = dailyPrize(s); D.won = true; D.wins++; this.earn(R.prize); }
        return;
      }
      const b = s.results[R.league], tries = (b ? b.tries : 0) + 1, now = { place: R.place, time: you.finish || 0, crashes: R.crashes };
      s.results[R.league] = { ...(b && (b.place < now.place || (b.place === now.place && b.time && b.time <= now.time)) ? b : now), tries };
      if (R.won && !R.paid) {
        R.paid = true; R.first = this.s.league === R.league;
        if (R.first) { R.prize = prize(R.league); this.earn(R.prize); this.s.league++; this.s.bestLeague = Math.max(this.s.bestLeague, this.s.league); }
        else if (R.title) { R.prize = defencePrize(s); this.earn(R.prize); s.defences++; }
      }
    }
  }
  endRace() { this.race = null; }
}
function rival(t, c, sp) { // follows the centre line and brakes for corners
  let lim = sp.vmax;
  for (let k = 0; k < 24; k += 2) { const corner = Math.sqrt(sp.grip * .8 / Math.max(Math.abs(t.curv[(c.i + k) % t.N]), 1e-4)); lim = Math.min(lim, Math.sqrt(corner * corner + 2 * 200 * k * STEP * .8)); }
  const j = (c.i + 2 + (c.v / 45 | 0)) % t.N, want = Math.atan2(t.py[j] - c.y, t.px[j] - c.x) - c.a;
  drive(t, c, sp, clamp(Math.atan2(Math.sin(want), Math.cos(want)) * 5, -1, 1), clamp((lim - c.v) / 10, -1, 1));
}
root.LD = { METRE, kmh, SAVE, restore, quickEnough, recommend, awayTerms, raceTrack, RIVALS: PAR_NAMES, payMult, newCar, DT, STEP, W, H, LAPS, RAYS, MAXR, IN, MAXH, GENES, UP, LEAGUES, FOCUS, Game, newState, makeTrack, rng, val, cost, unlocked, rivalSpec, spec, net, payPerStep, passBonus, PERM, TROPHIES, permCost, insightGain, MIN_GAIN, trainSpeed, streakPay, prize, dailyPrize, defencePrize, exam, clamp };
if (typeof module !== 'undefined') module.exports = root.LD;
})(typeof self !== 'undefined' ? self : globalThis);

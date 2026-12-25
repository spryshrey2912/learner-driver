// Simulation for Learner Driver: tracks, car physics, neural net, evolution, races, economy.
// No DOM here, so it also runs in Node (see engine.test.js).
(function (root) {
'use strict';
const DT = 1 / 30, STEP = 10, CELL = 4, GRID = 110, COLS = 5, ROWS = 3;
const W = GRID * COLS * 2 + 80, H = GRID * ROWS * 2 + 80, GW = Math.ceil(W / CELL), GH = Math.ceil(H / CELL);
const RACE_LAPS = 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185 * r());

// ---------- Tracks ----------
// Each world lays its control points in its own way; the same smoothing and checks follow for all of them.
const MX = W / 2, MY = H / 2;
function tree(r, size, wob) { // grow a random tree on a coarse grid, then drive around its outline: that loop never crosses itself
  const nodes = [[r() * COLS | 0, r() * ROWS | 0]], open = new Map(), key = (x, y) => y * COLS + x, D = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  open.set(key(...nodes[0]), [0, 0, 0, 0]);
  while (nodes.length < size) {
    const [x, y] = nodes[r() * nodes.length | 0], d = r() * 4 | 0, nx = x + D[d][0], ny = y + D[d][1];
    if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || open.has(key(nx, ny))) continue;
    open.get(key(x, y))[d] = 1;
    const e = [0, 0, 0, 0]; e[(d + 2) % 4] = 1; open.set(key(nx, ny), e); nodes.push([nx, ny]);
  }
  // Clockwise walk. Corners: 0 top-left, 1 top-right, 2 bottom-right, 3 bottom-left.
  const pts = []; let [cx, cy] = nodes[0], c = 0;
  for (let i = 0; i < size * 4; i++) {
    pts.push([cx * 2 + (c === 1 || c === 2), cy * 2 + (c > 1)]);
    if (open.get(key(cx, cy))[c]) { cx += D[c][0]; cy += D[c][1]; c = (c + 3) % 4; } else c = (c + 1) % 4;
  }
  const P = pts.map(([x, y]) => [40 + (x + .5) * GRID + (r() - .5) * wob, 40 + (y + .5) * GRID + (r() - .5) * wob]);
  return P;
}
// A ring whose radius swells `lobes` times.
function flower(r, lobes, amp, n, wob, rx = 470, ry = 300) {
  const ph = r() * 6.283, P = [];
  for (let i = 0; i < n; i++) { const a = i / n * 6.2832, k = (1 + amp * Math.cos(lobes * a + ph)) / (1 + amp) * (1 - r() * wob); P.push([MX + Math.cos(a) * rx * k, MY + Math.sin(a) * ry * k]); }
  return P;
}
// A thick curved arm, driven up one side and down the other: horseshoes and snakes.
function arm(r, spine, half) {
  const L = [], R = [];
  spine.forEach((p, i) => { const a = spine[Math.max(0, i - 1)], b = spine[Math.min(spine.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / d * half, ny = (b[0] - a[0]) / d * half; L.push([p[0] + nx, p[1] + ny]); R.push([p[0] - nx, p[1] - ny]); });
  return [...L, ...R.reverse()];
}
const SHAPES = {
  park: r => tree(r, 4 + r() * 3 | 0, 26), dunes: r => flower(r, 2 + (r() * 2 | 0), .22 + r() * .12, 12, .16), harbour: r => tree(r, 6 + r() * 2 | 0, 44),
  flake: r => flower(r, 5 + (r() * 2 | 0), .2 + r() * .08, 24, .04, 520, 330), blocks: r => tree(r, 5 + r() * 4 | 0, 0),
  snake: r => { const n = 7, a = 150 + r() * 60, f = r() < .5 ? 1 : -1; return arm(r, Array.from({ length: n * 2 }, (_, i) => { const u = i / (n * 2 - 1); return [140 + u * 900, MY + f * Math.sin(u * 6.283 * 1.25) * a]; }), 58); },
  crater: r => { const from = r() * 6.283, sweep = 4.3 + r() * .5; return arm(r, Array.from({ length: 13 }, (_, i) => { const a = from + i / 12 * sweep; return [MX + Math.cos(a) * 385, MY + Math.sin(a) * 235]; }), 62); },
  orbit: r => tree(r, 9 + r() * 3 | 0, 20),
};
function layout(seed, shape, half) {
  const r = rng(seed), P = SHAPES[shape](r);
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
function makeTrack(seed, shape, half, rocks = 0) { // rocks: things lying on the road. The sensors see them, and touching one is a crash
  let t = null; seed = seed >>> 0;
  // Always check against the widest road, so widening never changes the layout.
  for (let k = 0; !t; k++) t = layout(seed + k * 7919, shape, 34);
  t.seed = seed; t.shape = shape; t.half = half; t.rocks = []; t.near = new Uint8Array(t.N);
  const g = t.dist = new Float32Array(GW * GH).fill(998001), R = 14; // squared until the last line
  for (let i = 0; i < t.N; i++) {
    const gx = t.px[i] / CELL | 0, gy = t.py[i] / CELL | 0;
    for (let y = Math.max(0, gy - R); y <= Math.min(GH - 1, gy + R); y++) for (let x = Math.max(0, gx - R); x <= Math.min(GW - 1, gx + R); x++) {
      const u = (x + .5) * CELL - t.px[i], v = (y + .5) * CELL - t.py[i], d = u * u + v * v, k = y * GW + x;
      if (d < g[k]) g[k] = d;
    }
  }
  for (let k = 0; k < g.length; k++) g[k] = Math.sqrt(g[k]);
  const r = rng(seed ^ 77), n = Math.min(rocks, t.N / 6 | 0, 250); let side = r() < .5 ? 1 : -1;
  for (let k = 0; k < n; k++) {
    const i = (t.start + 14 + ((k + .3 + .4 * r()) / n * (t.N - 24) | 0)) % t.N; side = r() < .75 ? -side : side;
    const o = side * 26 * (.35 + .2 * r()), size = 6 + r() * 3 + Math.min(5, Math.max(0, rocks - n) * .1), x = t.px[i] - Math.sin(t.ang[i]) * o, y = t.py[i] + Math.cos(t.ang[i]) * o; t.rocks.push({ x, y, r: size, i, v: r() });
    for (let d = -3; d <= 3; d++) t.near[(i + d + t.N) % t.N] = k + 1;
    const cx = x / CELL | 0, cy = y / CELL | 0; for (let gy = Math.max(0, cy - 14); gy <= Math.min(GH - 1, cy + 14); gy++) for (let gx = Math.max(0, cx - 14); gx <= Math.min(GW - 1, cx + 14); gx++) { const q = gy * GW + gx; g[q] = Math.max(g[q], half + size - Math.hypot((gx + .5) * CELL - x, (gy + .5) * CELL - y)); }
  }
  return t;
}
const RANGE = 220;
function ray(t, x, y, a) {
  const c = Math.cos(a), s = Math.sin(a), dist = t.dist, half = t.half; let d = 0;
  while (d < RANGE) {
    const gx = (x + c * d) * .25 | 0, gy = (y + s * d) * .25 | 0;
    if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) return d;
    const room = half - dist[gy * GW + gx];
    if (room <= 0) return d;
    d += room > 3 ? room : 3;
  }
  return RANGE;
}

// ---------- Neural net ----------
// Weights are stored at full size and masked by what is unlocked, so an upgrade never erases learning.
const RAYS = [0, -.6, .6, -1.35, 1.35, -.28, .28, -.95, .95], MAXR = RAYS.length, IN = MAXR + 3, MAXH = 14; // each neuron: the beams, speed, a constant, and the road ahead
const GENES = IN * MAXH + (MAXH + 1) * 2;
function newBrain(r) { const g = new Float32Array(GENES); for (let i = 0; i < GENES; i++) g[i] = gauss(r) * .7; g[GENES - 1] = .6; return g; } // last gene: a learner that likes the throttle
function think(b, net, car) { // fills car.inp, car.hid, car.out
  const { inp, hid, out } = car, H = net.hidden, R = net.rays, speed = inp[MAXR], ahead = inp[MAXR + 1];
  for (let h = 0, o = 0; h < H; h++, o += IN) {
    let s = 0;
    for (let i = 0; i < R; i++) s += inp[i] * b[o + i];
    s += speed * b[o + MAXR] + b[o + MAXR + 1] + ahead * b[o + MAXR + 2];
    hid[h] = Math.tanh(s);
  }
  for (let k = 0; k < 2; k++) {
    const o = IN * MAXH + k * (MAXH + 1); let s = b[o + MAXH];
    for (let h = 0; h < H; h++) s += hid[h] * b[o + h];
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

function silenceSense(b) { for (let h = 0; h < MAXH; h++) b[h * IN + MAXR + 2] = 0; }
// Brains from before the road sense have one weight less for each neuron.
function widen(b) { const w = IN - 1, out = []; for (let h = 0; h < MAXH; h++) out.push(...b.slice(h * w, h * w + w), 0); return [...out, ...b.slice(MAXH * w)]; }

// ---------- Cars ----------
function newCar(t, brain, i = t.start) {
  return { brain, x: t.px[i], y: t.py[i], a: t.ang[i], v: 0, i, prog: 0, time: 0, best: 0, lap: 0, lapAt: 0, idle: 0, edge: 0, top: 0, alive: true, done: false,
    mult: 0, saved: 0, gold: false, pet: false, made: 0, brakes: 0, base: (i - t.start + t.N) % t.N, shield: 0, inp: new Float32Array(MAXR + 2), hid: new Float32Array(MAXH), out: new Float32Array(2), rays: new Float32Array(MAXR) };
}
function drive(t, c, spec, steer, gas) {
  c.v = clamp(c.v + (gas > 0 ? gas * spec.accel * (1 - c.v / spec.vmax) : gas * 260) * DT, 0, spec.vmax);
  // Turning is limited by the steering lock when slow and by tyre grip when fast.
  const turn = Math.min(c.v / 26, spec.grip / Math.max(c.v, 1));
  c.a += steer * turn * DT;
  c.x += Math.cos(c.a) * c.v * DT; c.y += Math.sin(c.a) * c.v * DT;
  c.time += DT;
  let bi = c.i, bd = 1e9;
  const px = t.px, py = t.py, N = t.N, x = c.x, y = c.y; for (let k = -3; k <= 4; k++) { let j = c.i + k; if (j < 0) j += N; else if (j >= N) j -= N; const u = x - px[j], v = y - py[j], d = u * u + v * v; if (d < bd) { bd = d; bi = j; } }
  let step = bi - c.i; if (step > t.N / 2) step -= t.N; if (step < -t.N / 2) step += t.N;
  c.i = bi; c.prog += step;
  const off = Math.sqrt(bd); c.edge += off / t.half;
  if (c.prog > c.top) { c.top = c.prog; c.idle = 0; } else c.idle += DT;
  const lap = Math.floor(c.top / t.N);
  if (lap > c.lap) { const lt = c.time - c.lapAt; if (!c.best || lt < c.best) c.best = lt; c.lap = lap; c.lapAt = c.time; }
  if (t.near[bi]) { const k = t.rocks[t.near[bi] - 1]; if ((k.x - x) ** 2 + (k.y - y) ** 2 < (k.r + 3) ** 2) return false; }
  return off < t.half - 4;
}
function driveAI(t, c, spec, net) {
  for (let k = 0; k < net.rays; k++) { c.rays[k] = ray(t, c.x, c.y, c.a + RAYS[k]); c.inp[k] = c.rays[k] / (c.rays[k] + 45) * 3 - 1.5; }
  c.inp[MAXR] = c.v / 100 - 1; if (net.sense) { const j = c.i + 5 + (c.v / 16 | 0); c.inp[MAXR + 1] = clamp((t.curv[j % t.N] + t.curv[(j + 4) % t.N]) * 55, -1.5, 1.5); }
  think(c.brain, net, c);
  return drive(t, c, spec, c.out[0], c.out[1]);
}

// ---------- What you can buy ----------
const METRE = .2, kmh = v => Math.round(v * METRE * 3.6); // one track unit is 20 cm, so a car is 4 m long
const PLOTS = 12; // places on every lap where something can be built, in driving order
const lv = (s, k) => s.tree[k] || 0, st = (s, k) => s.stars[k] || 0;
const steps = (l, every = 25) => Math.pow(2, Math.floor(l / every)); // the doubling at every 25th level

const WORLDS = [ // Each world pays four times the one before. grip: how the ground holds. tier: how quick the cup rivals are
  { id: 'meadow',  name: 'Meadow',   shape: 'dunes',   grip: 1,    tier: 0,   note: 'Soft hills and long, easy bends.' },
  { id: 'desert',  name: 'Desert',   shape: 'park',    grip: .96,  tier: 1.2, note: 'Tight turns between the rocks.' },
  { id: 'harbour', name: 'Harbour',  shape: 'harbour', grip: 1,    tier: 2.4, note: 'A wandering road along the water.' },
  { id: 'snow',    name: 'Snowfield',shape: 'flake',   grip: .88,  tier: 3.6, note: 'A slippery road shaped like a snowflake.' },
  { id: 'city',    name: 'Night city',shape: 'blocks', grip: 1.05, tier: 4.8, note: 'Square corners under the street lights.' },
  { id: 'forest',  name: 'Red forest',shape: 'snake',  grip: 1,    tier: 6,   note: 'One long snake through the autumn trees.' },
  { id: 'volcano', name: 'Volcano',  shape: 'crater',  grip: .95,  tier: 7.2, note: 'Around the crater and back again.' },
  { id: 'moon',    name: 'Moon',     shape: 'orbit',   grip: .9,   tier: 8.4, note: 'The longest road there is.' },
];
// Things to build beside the road. Every car that passes sets them off. need: the world that brings it.
const BUILD = {
  gate:   { name: 'Ticket gate',     need: 0, cost: 12, pay: 1,    why: 'Pays every time a car drives through.' },
  stand:  { name: 'Grandstand',      need: 0, cost: 150, pay: 2,    why: 'Pays a little, and doubles what both neighbours pay.' },
  ring:   { name: 'Multiplier ring', need: 1, cost: 5e3, pay: 12,    why: 'The car pays 30% more at every stop until its run ends. It adds up lap after lap.' },
  pad:    { name: 'Boost pad',       need: 1, cost: 5e4, pay: 30,    why: 'Kicks the car forward. Faster cars pay more here.' },
  pit:    { name: 'Pit stop',        need: 2, cost: 2e6, pay: 250,   why: 'Repairs the car: it survives its next crash.' },
  sign:   { name: 'Big screen',      need: 3, cost: 2e8, pay: 900,   why: 'Pays up to 5 times more while you cheer.' },
  arch:   { name: 'Lucky arch',      need: 4, cost: 2e10, pay: 900,   why: 'One car in ten wins 30 times the price.' },
  dish:   { name: 'Data dish',       need: 5, cost: 2e12, pay: 12e3,  why: 'Pays, and collects data from passing cars.' },
  echo:   { name: 'Echo tunnel',     need: 6, cost: 2e14, pay: 5e4,  why: 'Sets off the stop before it a second time. On plot 1 that is plot 12.' },
};
// The dock: always there, no last level except where the simulation has a limit.
const DOCK = {
  tickets: { name: 'Ticket price', cost: 10, k: 1.5, max: Infinity, show: (s, l) => '×' + short(ticket(l)), why: 'Everything on the road pays more. Doubles at every 25th level.' },
  cars:    { name: 'More cars',    cost: 100, k: 10, max: 22, show: (s, l) => 8 + l * 2 + ' cars', why: 'More cars on the road. They also learn sooner.' },
  crowd:   { name: 'Crowd',        cost: 60, k: 1.85, max: Infinity, show: (s, l) => short(fans(l)) + ' fans', why: 'Fans pay for every full lap, and make your cheers worth more. Doubles at every 10th level.' },
  speed:   { name: 'Fast forward', cost: 600, k: 100,  max: 14, show: (s, l) => '×' + +(1 + l * .5).toFixed(1), why: 'Everything on the track happens faster.' },
  tyres:   { name: 'Tyres',        cost: 400, k: 60,  max: 14, show: (s, l) => 210 + l * 42 + ' grip', why: 'Hold the road at higher speed. Helps in cup races.' },
  engine:  { name: 'Engine',       cost: 600, k: 60,  max: 14, show: (s, l) => kmh(150 + l * 15) + ' km/h', why: 'A higher top speed. Helps in cup races.' },
};
const ticket = l => (1 + l * .25) * steps(l), fans = l => Math.round(20 * l * steps(l, 10));
// Research, bought with data. x, y: place in the tree. p: the node it grows from. keep: survives a rebirth.
const pct = (n, l) => '+' + Math.round(n * l * 100) + '%', times = (n, l) => '×' + short(Math.pow(n, l));
const TREE = {
  start:   { name: 'Notebook',        x: 0, y: 0, c: 0, max: 1, d: () => 'Every lesson gives data. Spend it here.' },
  eyes:    { name: 'Sharper eyes',    x: 0, y: -1, p: 'start', c: 12, k: 9, max: 3, keep: 1, d: l => 3 + l * 2 + ' sensor beams', why: 'Your AI sees more of the road.' },
  brain:   { name: 'Bigger brain',    x: 0, y: -2, p: 'eyes', c: 25, k: 5, max: 5, keep: 1, d: l => 4 + l * 2 + ' neurons', why: 'More room for driving skill. Nothing learned is lost.' },
  width:   { name: 'Wider road',      x: 1, y: -2, p: 'eyes', c: 20, k: 4.5, max: 4, d: l => (52 + l * 4) * METRE + ' m wide', why: 'More room for mistakes, everywhere.' },
  laps:    { name: 'Endurance',       x: -1, y: -2, p: 'eyes', c: 40, k: 8, max: 5, d: l => 2 + l + ' laps a run', why: 'A run lasts longer, so multipliers climb higher.' },
  notes:   { name: 'Better notes',    x: 2, y: -3, p: 'tutor', c: 30, k: 3.2, max: 8, d: l => 'Data ×' + +(1 + l * .5).toFixed(1), why: 'More data from every lesson.' },
  sense:   { name: 'Road sense',      x: 0, y: -3, p: 'brain', c: 400, k: 1, max: 1, keep: 1, d: l => l ? 'Feels the next bend coming' : 'Sees only what is near', why: 'A new sense: which way the road bends far ahead, before the beams can see it.' },
  tutor:   { name: 'More teachers',   x: 1, y: -3, p: 'brain', c: 35, k: 6, max: 3, d: l => l + 1 + (l ? ' teachers a run' : ' teacher a run'), why: 'Tap more cars for the others to copy. A teacher earns double.' },
  diploma: { name: 'Diploma',         x: -1, y: -4, p: 'sense', c: 900, k: 4, max: 5, d: l => `Each driver level pays +${4 + l * 2}%`, why: 'What your AI has learned is worth more.' },
  style:   { name: 'Driving style',   x: 0, y: -4, p: 'sense', c: 2500, fork: [['Stunt show', 'A crash pays everything that car earned once more. Good with fast, wild cars.'], ['Honours', 'Driver levels pay double. Good with a careful AI.']] },
  guard:   { name: 'Crash helmets',   x: -1, y: -3, p: 'brain', c: 120, k: 6, max: 3, d: l => l * 10 + '% survive', why: 'Some cars bounce off the wall and carry on.' },
  study:   { name: 'Night classes',   x: 1, y: -4, p: 'sense', c: 200, k: 5, max: 4, d: l => pct(.25, l) + ' track speed', why: 'Everything on the track happens faster.' },
  genius:  { name: 'Photographic memory', x: 2, y: -4, p: 'notes', c: 3e4, k: 1, max: 1, d: l => l ? 'Data also raises pay' : 'Not yet', why: 'Every tenfold of data collected pays 25% more.' },

  price:   { name: 'Fair price',      x: 1, y: 0, p: 'start', c: 6, k: 2.6, max: 12, d: l => 'All pay ' + times(1.4, l), why: 'Everything pays more.' },
  lap:     { name: 'Lap prizes',      x: 2, y: -1, p: 'price', c: 15, k: 2.8, max: 8, d: l => 'Laps pay ' + times(1.7, l), why: 'Fans pay more for each full lap.' },
  gold:    { name: 'Golden cars',     x: 2, y: 0, p: 'price', c: 60, k: 3.6, max: 6, d: l => l * 1.5 + '% of cars', why: 'Golden cars pay 10 times as much at every stop.' },
  gilt:    { name: 'Kind of gold',    x: 3, y: 0, p: 'gold', c: 500, fork: [['Rare treasure', 'Half as many golden cars, but each pays three times more and survives its first crash.'], ['Gold rush', 'Three times as many golden cars. Each pays 40% less.']] },
  finish:  { name: 'Finish bonus',    x: 3, y: -1, p: 'lap', c: 90, k: 3.4, max: 6, d: l => 'Finishes pay ' + times(2, l), why: 'Finishing a new track pays more.' },
  roads:   { name: 'Road plan',       x: 3, y: 1, p: 'bulk', c: 250, fork: [['Toll road', 'Everything you build pays double, but fans pay nothing for laps.'], ['Grand tour', 'Laps pay six times more, but everything you build pays half.']] },
  bulk:    { name: 'Bulk discount',   x: 2, y: 1, p: 'price', c: 50, k: 4, max: 5, d: l => `Dock costs −${l * 6}%`, why: 'Everything in the dock is cheaper.' },
  showroom: { name: 'Showroom',       x: 4, y: 0, p: 'gilt', c: 5e3, k: 5, max: 5, d: l => `Each car you own: +${l * 25}% pay`, why: 'Win cups and collect cars to make the most of it.' },

  bricks:  { name: 'Cheap bricks',    x: -1, y: 0, p: 'start', c: 8, k: 3, max: 8, d: l => `Building −${l * 7}%`, why: 'Plots and buildings cost less.' },
  craft:   { name: 'Good craft',      x: -2, y: 0, p: 'bricks', c: 18, k: 2.8, max: 10, d: l => 'Stops pay ' + times(1.5, l), why: 'Everything you build pays more.' },
  mix:     { name: 'Mixed street',    x: -2, y: -1, p: 'bricks', c: 45, k: 3.5, max: 5, d: l => `+${15 + l * 7}% for each kind`, why: 'Every different kind of building along the road lifts all the others.' },
  site:    { name: 'Town plan',       x: -3, y: -1, p: 'mix', c: 700, fork: [['Specialist', 'The kind you built most often pays three times more.'], ['Collector', 'The bonus for different kinds is doubled.']] },
  rings:   { name: 'Stronger rings',  x: -3, y: 0, p: 'craft', c: 110, k: 4, max: 6, d: l => 'Rings give ' + pct(1, .3 + l * .1), why: 'Multiplier rings add more at each pass.' },
  luck:    { name: 'Four-leaf clover', x: -3, y: 1, p: 'craft', c: 600, k: 5, max: 5, d: l => l * 50 + '% more wins', why: 'Lucky arches win more often.' },
  deep:    { name: 'Deep foundations', x: -4, y: 0, p: 'rings', c: 8e3, k: 5, max: 6, d: l => pct(.5, l) + ' at each star', why: 'Buildings gain more every 10 levels.' },

  voice:   { name: 'Louder voice',    x: 0, y: 1, p: 'start', c: 5, k: 2.4, max: 10, d: l => 'Cheers pay ×' + (1 + l * .5), why: 'Each cheer pays more.' },
  stamina: { name: 'Stamina',         x: 0, y: 2, p: 'voice', c: 14, k: 3, max: 6, d: l => `Fades ${l * 12}% slower`, why: 'Excitement lasts longer after you stop.' },
  frenzy:  { name: 'Longer frenzy',   x: 1, y: 2, p: 'voice', c: 35, k: 3.2, max: 6, d: l => 8 + l * 2 + ' seconds', why: 'A full meter sets off a frenzy. Make it last.' },
  wild:    { name: 'Wilder frenzy',   x: 1, y: 3, p: 'frenzy', c: 150, k: 4, max: 6, d: l => 'Frenzy pays ×' + (3 + l * .5), why: 'Everything pays more during a frenzy.' },
  song:    { name: 'Leading the crowd', x: 0, y: 4, p: 'mascot', c: 1500, fork: [['Choir', 'Mascots cheer as loudly as you do.'], ['Soloist', 'Your own cheers count three times, for pay and for the ring.']] },
  mascot:  { name: 'Mascot',          x: 0, y: 3, p: 'stamina', c: 70, k: 4.5, max: 5, d: l => l ? l + (l > 1 ? ' cheers' : ' cheer') + ' a second' : 'Nobody yet', why: 'Cheers for you, all the time.' },
  windy:   { name: 'Balloon season',  x: -1, y: 2, p: 'voice', c: 25, k: 3.2, max: 5, d: l => pct(.25, l) + ' balloons', why: 'Balloons drift past more often.' },
  basket:  { name: 'Two baskets',     x: -1, y: 3, p: 'windy', c: 300, k: 1, max: 1, d: l => l ? 'Two gifts each time' : 'One gift each time', why: 'Every balloon carries two gifts.' },
  anthem:  { name: 'Anthem',          x: 1, y: 4, p: 'wild', c: 1.2e4, k: 5, max: 5, d: l => 'Cheering pays ' + pct(.5, l) + ' more', why: 'Excitement lifts all pay further.' },
};
// Bought with stars. A rebirth never takes these away.
const STARS = {
  origin:  { name: 'Second wind',     x: 0, y: 0, c: 1, k: 1.6, max: 200, d: l => 'All pay ' + times(2, l), why: 'Everything pays more, forever.' },
  purse:   { name: 'Pocket money',    x: 1, y: 0, p: 'origin', c: 1, k: 2.2, max: 8, d: l => l ? 'Start with ' + short(100 * Math.pow(12, l)) : 'Start with nothing', why: 'Credits in hand after each rebirth.' },
  plots:   { name: 'Land rights',     x: 2, y: -.6, p: 'purse', c: 3, k: 2, max: 5, d: l => l + 1 + ' plots open', why: 'Plots that are open from the start.' },
  fleet:   { name: 'Old friends',     x: 2, y: .6, p: 'purse', c: 3, k: 2, max: 5, d: l => '+' + l * 2 + ' cars at the start', why: 'Free levels of More cars after each rebirth.' },
  tempo:   { name: 'Overclock',       x: 0, y: -1, p: 'origin', c: 3, k: 2.4, max: 6, d: l => pct(.25, l) + ' track speed', why: 'Everything on the track happens faster.' },
  archive: { name: 'Archive',         x: -1, y: -1.4, p: 'tempo', c: 2, k: 2.2, max: 8, d: l => 'Data ' + times(1.6, l), why: 'More data from every lesson.' },
  shelf:   { name: 'Bookshelf',       x: -2, y: -1.4, p: 'archive', c: 25, k: 1, max: 1, d: l => l ? 'Research is kept' : 'Research is lost', why: 'Your research tree survives a rebirth.' },
  buyer:   { name: 'Pit crew',        x: 1, y: -1.4, p: 'tempo', c: 4, k: 1, max: 1, d: l => l ? 'Buys dock upgrades' : 'You buy by hand', why: 'Buys from the dock for you.' },
  mason:   { name: 'Builders',        x: 2, y: -1.8, p: 'buyer', c: 8, k: 1, max: 1, d: l => l ? 'Raises your buildings' : 'You build by hand', why: 'Buys building levels for you.' },
  scholar: { name: 'Librarian',       x: 3, y: -1.4, p: 'mason', c: 15, k: 1, max: 1, d: l => l ? 'Researches for you' : 'You choose research', why: 'Buys the cheapest research for you.' },
  heart:   { name: 'Big heart',       x: 0, y: 1, p: 'origin', c: 2, k: 2, max: 8, d: l => 'Cheers and frenzies ' + times(1.2, l), why: 'Your cheering is worth more.' },
  night:   { name: 'Night shift',     x: -1, y: 1.4, p: 'heart', c: 2, k: 2, max: 6, d: l => `${50 + l * 10}% pay for ${4 + l * 2} hours`, why: 'What the track earns while you are away.' },
  gild:    { name: 'Gilded',          x: 1, y: 1.4, p: 'heart', c: 4, k: 2.3, max: 5, d: l => '+' + l + '% golden cars', why: 'Golden cars turn up more often.' },
  fame:    { name: 'Fame',            x: -1, y: 0, p: 'origin', c: 3, k: 2.4, max: 8, d: l => 'Trophies give ' + (3 + l) + '% each', why: 'Every trophy raises your pay.' },
  comet:   { name: 'Comet',           x: -2, y: 0, p: 'fame', c: 10, k: 2.6, max: 8, d: l => 'Rebirths give ' + pct(.25, l) + ' stars', why: 'More stars each time you start again.' },
};
// Seconds a crowd needs after a frenzy before cheers count fully again.
const REST = 15;
// Cars: won once, kept for good. One is driven at a time.
const CARS = [
  { id: 'hatch', name: 'Little hatchback', need: null, perk: 'Nothing special, but it is yours.' },
  { id: 'buggy', name: 'Dune buggy',   need: 0, perk: 'Grip +12%', grip: 1.12 },
  { id: 'van',   name: 'Ice cream van', need: 1, perk: 'Fans pay double for laps', lap: 2 },
  { id: 'rally', name: 'Rally car',    need: 2, perk: 'Helmets work 50% more, grip +8%', guard: 1.5, grip: 1.08 },
  { id: 'plough', name: 'Snow plough', need: 3, perk: 'All pay ×1.8', pay: 1.8 },
  { id: 'taxi',  name: 'Night taxi',   need: 4, perk: 'Golden cars twice as often', gold: 2 },
  { id: 'camper', name: 'Camper',      need: 5, perk: 'Data ×2', data: 2 },
  { id: 'formula', name: 'Formula',    need: 6, perk: 'Top speed +10%, all pay ×2', vmax: 1.1, pay: 2 },
  { id: 'rover', name: 'Moon rover',   need: 7, perk: 'All pay ×4', pay: 4 },
];
// At level 10 every building asks you to choose one of two. You can change your mind for free.
const PERKS = {
  gate: [['Express lane', 'Fast cars pay three times more.'], ['Family ticket', 'Pays 5% more for every car still driving.']],
  stand: [['VIP boxes', 'Neighbours pay three times as much, not twice.'], ['Long stand', 'Reaches two stops on each side.']],
  ring: [['Double ring', 'Adds twice as much.'], ['Golden ring', 'One car in twenty turns to gold.']],
  pad: [['Rocket pad', 'A much harder kick, and double pay. Risky before a bend.'], ['Safety pad', 'Also protects the car from its next crash.']],
  pit: [['Spare wheels', 'Protects from two crashes.'], ['Tune-up', 'The car pays 25% more at every stop until its run ends.']],
  sign: [['Replays', 'Every car that passes fills the cheer ring a little.'], ['Neon', 'Always pays three times more, even when it is quiet.']],
  arch: [['Jackpot', 'One car in fifty wins 400 times the price.'], ['Good odds', 'One car in four wins 15 times the price.']],
  dish: [['Deep scan', 'Four times the data, but no pay.'], ['Broadcast', 'Pays 10% more for every driver level.']],
  echo: [['Long echo', 'Sets off the two stops before it.'], ['Loud echo', 'The second time pays double.']],
};
const PERK_AT = 10;
// What the AI can learn. Each is checked on the best car after a run, and pays data once.
const LESSONS = [
  ['bend', 'Take a bend', 'It got around the first corner.'], ['half', 'Half a lap', 'It drove halfway around the road.'], ['lap', 'A full lap', 'It came back to where it started.'], ['done', 'Finish a run', 'It drove every lap without a crash.'], ['rock', 'Avoid what is in the way', 'It saw something on the road and steered around it.'], ['brake', 'Use the brakes', 'It slows down for bends, because that works better.'], ['class', 'Teach the class', 'Half of all cars finished the same run.'], ['new', 'Drive an unknown road', 'It finished a new road on the first try.'],
  ...[5, 10, 20, 30, 40, 50, 75].map(n => ['level' + n, 'Driver level ' + n, n > 60 ? 'It finished a road packed with things in the way.' : `It finished a road with ${n - 1} things in the way.`]),
];
const MILE = ['bend', 'lap', 'done', 'level5', 'level10', 'level20', 'level30', 'level50']; // lessons after which a copy of the brain is kept
const FOCUS = { careful: { pace: 1, tidy: 4 }, balanced: { pace: 1, tidy: 2 }, fast: { pace: 3, tidy: 0 } }; // what a lesson rewards, on top of distance
const RIVALS = ['Mabel', 'Otto', 'Priya'];
// id, name, goal, how far along, target, icon
const TROPHIES = [
  ['first', 'First finish', 'Finish a track', s => s.allPassed, 1, 'flag'], ['ten', 'Regular', 'Finish 10 tracks', s => s.allPassed, 10, 'flag'], ['hundred', 'Road scholar', 'Finish 100 tracks', s => s.allPassed, 100, 'flag'], ['five', 'Well travelled', 'Finish 500 tracks', s => s.allPassed, 500, 'flag'],
  ['race1', 'On the podium', 'Win the Meadow cup', s => s.cars.length - 1, 1, 'cup'], ['race5', 'Contender', 'Win 5 different cups', s => s.cars.length - 1, 5, 'cup'], ['race10', 'World champion', 'Win all 8 cups', s => s.cars.length - 1, 8, 'cup'], ['quick', 'Quick study', 'Finish a new track on its first run', s => s.quick, 1, 'brain'],
  ['streak3', 'Warmed up', 'Finish 3 tracks quickly in a row', s => s.bestStreak, 3, 'speed'], ['streak10', 'On a roll', 'Finish 10 tracks quickly in a row', s => s.bestStreak, 10, 'speed'], ['streak25', 'Unstoppable', 'Finish 25 tracks quickly in a row', s => s.bestStreak, 25, 'speed'],
  ['pop1', 'Pop', 'Catch a balloon', s => s.caught, 1, 'balloon'], ['pop20', 'Sharp eyes', 'Catch 20 balloons', s => s.caught, 20, 'balloon'],
  ['rich1', 'Funded', 'Earn 10K in total', s => s.earned, 1e4, 'coin'], ['rich2', 'Millionaire', 'Earn 1M in total', s => s.earned, 1e6, 'coin'], ['rich3', 'Tycoon', 'Earn 1B in total', s => s.earned, 1e9, 'coin'], ['rich4', 'Mogul', 'Earn 1T in total', s => s.earned, 1e12, 'coin'], ['rich5', 'Beyond counting', 'Earn 1Qa in total', s => s.earned, 1e15, 'coin'], ['rich6', 'Out of this world', 'Earn 1Sx in total', s => s.earned, 1e21, 'coin'],
  ['cheer1', 'Loud', 'Cheer 100 times', s => s.cheers, 100, 'cheer'], ['cheer2', 'Hoarse', 'Cheer 2,000 times', s => s.cheers, 2000, 'cheer'], ['fren1', 'Frenzy', 'Set off a frenzy', s => s.frenzies, 1, 'cheer'], ['fren2', 'Party animal', 'Set off 50 frenzies', s => s.frenzies, 50, 'cheer'],
  ['build1', 'Builder', 'Build on 4 plots at once', s => s.plots.filter(Boolean).length, 4, 'gate'], ['build2', 'Full lap', 'Build on all 12 plots', s => s.plots.filter(Boolean).length, 12, 'gate'], ['build3', 'Skyscraper', 'Raise a building to level 50', s => Math.max(0, ...s.plots.map(p => p ? p.l : 0)), 50, 'gate'],
  ['class', 'Rush hour', 'Have 30 cars on the road', s => carCount(s), 30, 'car'], ['gold1', 'Struck gold', 'See 10 golden cars', s => s.golds, 10, 'car'], ['max', 'Finished article', 'Fill one research node', s => Object.keys(TREE).filter(k => k !== 'start' && lv(s, k) >= TREE[k].max).length, 1, 'tree'],
  ['re1', 'Second life', 'Rebirth once', s => s.rebirths, 1, 'star'], ['re5', 'Old soul', 'Rebirth 5 times', s => s.rebirths, 5, 'star'], ['re20', 'Timeless', 'Rebirth 20 times', s => s.rebirths, 20, 'star'],
];
// One goal at a time. Each pays a few minutes of income, or data.
const GOALS = [
  ['Build your first ticket gate', s => s.plots.filter(Boolean).length, 1, 0], ['Raise the ticket price 3 times', s => s.lv.tickets, 3, 0], ['Cheer 10 times', s => s.cheers, 10, 3], ['Open a second plot', s => s.open, 2, 0],
  ['Buy your first research', s => Object.keys(s.tree).length - 1, 1, 0], ['Finish a track', s => s.allPassed, 1, 5], ['Raise a building to level 5', s => Math.max(0, ...s.plots.map(p => p ? p.l : 0)), 5, 3], ['Set off a frenzy', s => s.frenzies, 1, 6], ['Have 12 cars on the road', s => carCount(s), 12, 6], ['Finish 3 tracks', s => s.allPassed, 3, 10],
  ['Win the Meadow cup', s => s.cars.length - 1, 1, 15], ['Travel to the Desert', s => s.world, 1, 0], ['Build a multiplier ring', s => s.plots.filter(p => p && p.k === 'ring').length, 1, 12], ['Open 4 plots', s => s.open, 4, 15], ['Buy 10 research levels', s => sum(s.tree) - 1, 10, 15], ['Catch 3 balloons', s => s.caught, 3, 15],
  ['Win the Desert cup', s => s.cars.length - 1, 2, 30], ['Raise a building to level 20', s => Math.max(0, ...s.plots.map(p => p ? p.l : 0)), 20, 25], ['Reach the Harbour', s => s.world, 2, 25], ['Open 6 plots', s => s.open, 6, 30], ['Rebirth for the first time', s => s.rebirths, 1, 10], ['Buy 25 research levels', s => sum(s.tree) - 1, 25, 60], ['Win 4 different cups', s => s.cars.length - 1, 4, 100],
  ['Reach level 100 in ticket price', s => s.lv.tickets, 100, 150], ['Open 9 plots', s => s.open, 9, 200], ['Win 6 different cups', s => s.cars.length - 1, 6, 400], ['Open all 12 plots', s => s.open, 12, 600], ['Win all 8 cups', s => s.cars.length - 1, 8, 1000],
];
const goalOf = s => { // the first one that is done, or else the first that is left; s.got holds later ones already paid
  let left = -1; for (let i = s.goal; i < GOALS.length; i++) { if (s.got.includes(i)) continue; const done = GOALS[i][1](s) >= GOALS[i][2]; if (done || left < 0) left = i; if (done) break; }
  if (left >= 0) { const [text, at, target, data] = GOALS[left]; return { i: left, text, at: Math.min(at(s), target), target, data }; } const n = s.goal - GOALS.length + 1, t = 10 * n * (n + 1) / 2 + 20; return { i: s.goal, text: `Finish ${t} tracks`, at: Math.min(s.allPassed, t), target: t, data: 500 * n }; };
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

// ---------- Numbers derived from a save ----------
const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
function short(n) { // 1234 -> 1,234 and 12345678 -> 12.3M
  if (!(n < Infinity)) return '∞'; if (n < 1e4) return n < 10 && n % 1 ? String(+n.toFixed(n < 1 ? 2 : 1)) : Math.floor(n).toLocaleString('en-US');
  let e = Math.floor(Math.log10(n) / 3 + 1e-9), v = Math.floor(n / Math.pow(10, e * 3 - 2) + 1e-6) / 100; if (v >= 1000) { v /= 1000; e++; }
  const text = v >= 100 ? String(Math.floor(v)) : v >= 10 ? String(Math.floor(v * 10) / 10) : v.toFixed(2).replace(/\.?0+$/, '');
  return text + (UNITS[e] || String.fromCharCode(97 + ((e - 12) / 26 | 0), 97 + (e - 12) % 26));
}
const carOf = s => CARS.find(c => c.id === s.car) || CARS[0], worldOf = s => WORLDS[s.world];
const carCount = s => 8 + s.lv.cars * 2, laps = s => 2 + lv(s, 'laps'), width = s => 26 + lv(s, 'width') * 2;
const spec = s => { const c = carOf(s), g = worldOf(s).grip * (c.grip || 1); return { vmax: (150 + s.lv.engine * 15) * (c.vmax || 1), accel: 110 + s.lv.engine * 12, grip: (210 + s.lv.tyres * 42) * g }; };
const net = s => ({ rays: 3 + lv(s, 'eyes') * 2, hidden: 4 + lv(s, 'brain') * 2, sense: lv(s, 'sense') > 0 });
const fork = (s, k) => lv(s, k) ? s.pick[k] || 0 : -1; // which side of a choice is taken, or -1
const levelPay = s => 1 + s.level * (.04 + lv(s, 'diploma') * .02) * (fork(s, 'style') === 1 ? 2 : 1);
const trackSpeed = (s, thrill = 0) => (1 + s.lv.speed * .5) * (1 + lv(s, 'study') * .25) * (1 + st(s, 'tempo') * .25) * (s.turbo > 0 ? 2 : 1) * (1 + thrill * .5);
const allPay = s => Math.pow(4, s.world + s.tour * WORLDS.length) * ticket(s.lv.tickets) * Math.pow(1.4, lv(s, 'price')) * (1 + s.cars.length * lv(s, 'showroom') * .25) * levelPay(s) * Math.pow(2, st(s, 'origin')) * (1 + s.tro.length * (.03 + st(s, 'fame') * .01)) * (carOf(s).pay || 1)
  * (lv(s, 'genius') ? 1 + .25 * Math.log10(1 + s.allData) : 1) * (s.rush > 0 ? 3 : 1);
const dockCost = (s, k, l = s.lv[k]) => l >= DOCK[k].max ? Infinity : Math.ceil(DOCK[k].cost * Math.pow(DOCK[k].k, l) * (1 - lv(s, 'bulk') * .06));
const cheap = s => 1 - lv(s, 'bricks') * .07;
const PLOT_COST = [0, 250, 1.5e4, 1e6, 8e7, 6e9, 5e11, 4e13, 3e15, 2e17, 2e19, 2e21];
const plotCost = s => s.open >= PLOTS ? Infinity : Math.ceil(PLOT_COST[s.open] * cheap(s));
const levelCost = (s, k, l) => Math.ceil(BUILD[k].cost * Math.pow(1.66, l) * cheap(s)); // from level l to l + 1; l = 0 builds it
const stars = l => Math.floor(l / 10); // a building doubles at each star
const variety = s => { let n = 0; for (const k in BUILD) if (s.plots.some(p => p && p.k === k)) n++; return 1 + Math.max(0, n - 1) * (.15 + lv(s, 'mix') * .07) * (fork(s, 'site') === 1 ? 2 : 1); }; // different kinds along one road lift each other
const stopPay = (s, i) => { // what one ordinary car pays at plot i, before what it carries
  const p = s.plots[i]; if (!p) return 0; let by = 0; for (const d of [-2, -1, 1, 2]) { const q = s.plots[(i + d + PLOTS) % PLOTS]; if (q && q.k === 'stand' && (d * d === 1 || q.perk === 1)) by += q.perk === 0 ? 2 : 1; }
  const own = fork(s, 'site') === 0 && p.k === mostly(s) ? 3 : 1, road = [.5, 2, 1][fork(s, 'roads') < 0 ? 2 : 1 - fork(s, 'roads')];
  return BUILD[p.k].pay * p.l * Math.pow(2 + lv(s, 'deep') * .5, stars(p.l)) * Math.pow(1.5, lv(s, 'craft')) * (1 + by) * variety(s) * own * road;
};
const mostly = s => { let best = null, n = 0; for (const k in BUILD) { let m = 0; for (const p of s.plots) if (p && p.k === k) m++; if (m > n) { n = m; best = k; } } return best; };
const lapPay = s => [0, 6, 1][fork(s, 'roads') < 0 ? 2 : fork(s, 'roads')] * (2 + fans(s.lv.crowd) * .25) * Math.pow(1.7, lv(s, 'lap')) * (carOf(s).lap || 1);
const finishPay = s => 60 * Math.pow(2, lv(s, 'finish')) * (1 + s.world * .5) * (1 + .1 * Math.min(s.streak, 10));
const goldPay = s => [30, 6, 10][fork(s, 'gilt') < 0 ? 2 : fork(s, 'gilt')], goldChance = s => [.5, 3, 1][fork(s, 'gilt') < 0 ? 2 : fork(s, 'gilt')] * (lv(s, 'gold') * .015 + st(s, 'gild') * .01) * (carOf(s).gold || 1);
const heart = s => Math.pow(1.2, st(s, 'heart'));
const thrillPay = (s, thrill) => 1 + thrill * (1 + lv(s, 'anthem') * .5);
const frenzyPay = s => (3 + lv(s, 'wild') * .5) * heart(s);
const cheerPay = s => (Math.max(1, .25 * s.lv.tickets) * (1 + lv(s, 'voice') * .5) * heart(s) + s.rate * .01 * (1 + lv(s, 'voice') * .1) * (1 + st(s, 'heart') * .1)) * (1 + Math.min(1, s.lv.crowd * .01));
const dataMult = s => (1 + lv(s, 'notes') * .5) * Math.pow(1.6, st(s, 'archive')) * (carOf(s).data || 1) * Math.pow(1.35, s.world) * Math.pow(1.4, s.tour);
for (const k in TREE) if (TREE[k].fork) Object.assign(TREE[k], { max: 1, k: 1, d: l => l ? 'Chosen' : 'Choose one of two', why: 'Two ways to play. Change your mind any time, for free.' });
const treeCost = (s, k) => lv(s, k) >= TREE[k].max ? Infinity : Math.ceil(TREE[k].c * Math.pow(TREE[k].k || 1, lv(s, k)));
const starCost = (s, k) => st(s, k) >= STARS[k].max ? Infinity : Math.ceil(STARS[k].c * Math.pow(STARS[k].k || 1, st(s, k)));
const seen = (s, k) => k === 'start' || lv(s, TREE[k].p) > 0 || lv(s, k) > 0, starSeen = (s, k) => !STARS[k].p || st(s, STARS[k].p) > 0;
const starGain = s => s.run < 1e8 ? 0 : Math.floor(Math.pow(Math.log10(s.run) - 6, 2) / 3 * (1 + st(s, 'comet') * .25));
const cupFee = s => { if (s.paid) return 0; const n = s.world + s.tour * WORLDS.length; return Math.min(1e300, 1e4 * Math.pow(10, 4.4 * Math.min(n, 8) + 2.5 * Math.max(0, n - 8))); }; // paid once in each world
const awayTerms = s => ({ share: .5 + st(s, 'night') * .1, hours: 4 + st(s, 'night') * 2 });
const rivalSpec = (l, i) => { const k = 1 - (2 - i) * .07; return { vmax: (134 + l * 17) * k, accel: 100 + l * 13, grip: (165 + l * 48) * k }; };
const tierOf = s => Math.min(12, worldOf(s).tier + s.tour * 1.5);
const cupPrize = s => Math.max(500, s.rate * 120);
// How your car compares with the quickest rival. 1 or more means the car is good enough; the driving is up to the AI.
const carReady = s => { const m = spec(s), v = rivalSpec(tierOf(s), 2), g = worldOf(s).grip; return Math.min(1.5, (m.vmax / v.vmax + Math.sqrt(m.grip / g / v.grip / .8)) / 2); };
const cupTrack = (s, day) => {
  if (day) { const n = +day.replace(/-/g, ''); return makeTrack(n * 104729, WORLDS[n % WORLDS.length].shape, 30); } // the same road for everybody that day
  return makeTrack(s.seed + 1000 + s.world * 97 + s.rebirths * 104729 + s.tour * 7919 + s.races * 15485863, // another road each time, so a lost cup can be won
     worldOf(s).shape, Math.max(29, width(s)));
};

// ---------- Saves ----------
const SAVE = 4, GONE = { shine: [400, 4], friends: [45, 3.5], pads: [300, 4], gifts: [90, 3.6], tycoon: [2e4, 6] }; // research that no longer exists: its price is paid back
function newState(seed) {
  const s = { v: SAVE, seed, credits: 5, earned: 0, run: 0, rate: 0, calm: 0, data: 0, allData: 0, star: 0, allStar: 0, lv: {}, tree: { start: 1 }, stars: {}, plots: Array(PLOTS).fill(null), open: 1, world: 0, top: 0, tour: 0, won: false, paid: false, topWon: false, topPaid: false,
    car: 'hatch', cars: ['hatch'], brain: null, focus: 'balanced', stay: false, trackSeed: seed + 1, trackNo: 1, trackGen: 0, gen: 0, isPassed: false, passed: 0, allPassed: 0, quick: 0, streak: 0, bestStreak: 0, bestLap: 0, hist: [],
    cheers: 0, frenzies: 0, caught: 0, golds: 0, rush: 0, turbo: 0, rebirths: 0, goal: 0, got: [], level: 0, hard: 0, pick: {}, learned: {}, past: [], log: [], every: 1, taught: 0, tro: [], crew: true, crashes: 0, dist: 0, races: 0, wins: 0, away: null, saved: 0, began: 0, seen: {}, daily: { day: '', best: 0, won: false, wins: 0 } };
  for (const k in DOCK) s.lv[k] = 0;
  return s;
}
// Turns whatever was stored into a safe state, or null if it cannot be one. Saves from the first two versions keep the trained AI, trophies, records and what rebirths gave.
function restore(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d) || !(d.v >= 1 && d.v <= SAVE) || !Number.isFinite(d.seed)) return null;
  const s = newState(d.seed >>> 0), obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {}, num = (x, or, hi = 1e300) => Number.isFinite(x) ? clamp(x, 0, hi) : or, int = (x, hi) => Math.floor(num(x, 0, hi)), list = x => Array.isArray(x) ? x : [];
  const mind = b => { if (!b || !b.length || b.length > GENES) return null; b = Array.from(b); if (!b.every(Number.isFinite)) return null; if (b.length === GENES - MAXH) b = widen(b); return b.length === GENES ? b.map(x => clamp(x, -5, 5)) : null; };
  s.brain = mind(d.brain);
  for (const k of ['earned', 'dist', 'saved']) s[k] = num(d[k], 0); for (const k of ['allPassed', 'quick', 'streak', 'bestStreak', 'caught', 'crashes', 'races', 'wins', 'gen', 'rebirths']) s[k] = int(d[k], 1e15);
  s.tro = [...new Set(list(d.tro))].filter(id => TROPHIES.some(t => t[0] === id));
  const y = obj(d.daily); s.daily = { day: /^\d{4}-\d\d-\d\d$/.test(y.day) ? String(y.day) : '', best: num(y.best, 0), won: y.won === true, wins: int(y.wins) };
  if (Object.keys(FOCUS).includes(d.focus)) s.focus = d.focus;
  if (d.v < 3) { // the older game: other upgrades, other money
    const l = obj(d.lv), old = Object.entries(obj(d.perm)).reduce((a, [, n]) => a + int(n, 20) * 3, 0); s.tree.eyes = int(l.sensors, 3); s.tree.brain = int(l.neurons, 5);
    if (!s.tree.eyes) delete s.tree.eyes; if (!s.tree.brain) delete s.tree.brain; else if (!s.tree.eyes) s.tree.eyes = 1;
    s.star = s.allStar = Math.round(num(d.insight, 0, 1e4) + old + int(d.bestLeague, 10) * 2); s.credits = Math.min(num(d.credits, 0), 5000); s.run = 0; s.moved = true; s.seen = { shop: 1 };
    return s;
  }
  for (const k of ['credits', 'run', 'rate', 'calm', 'data', 'allData', 'bestLap', 'began']) s[k] = num(d[k], 0); for (const k of ['star', 'allStar', 'passed', 'cheers', 'frenzies', 'golds', 'goal', 'trackGen']) s[k] = int(d[k], 1e15);
  for (const k in DOCK) s.lv[k] = int(obj(d.lv)[k], Math.min(DOCK[k].max, 5000));
  for (const k in TREE) { const n = int(obj(d.tree)[k], TREE[k].max); if (n) s.tree[k] = n; } s.tree.start = 1;
  for (const k in STARS) { const n = int(obj(d.stars)[k], STARS[k].max); if (n) s.stars[k] = n; }
  s.level = int(d.level, 999); s.hard = int(d.hard, 999); s.taught = int(d.taught, 1e15); s.every = Math.max(1, int(d.every, 1e6)); s.log = list(d.log).filter(Number.isFinite).slice(-120).map(x => int(x, 999));
  for (const k in TREE) if (TREE[k].fork && obj(d.pick)[k] === 1) s.pick[k] = 1; for (const [id] of LESSONS) { const n = obj(d.learned)[id]; if (n >= 0) s.learned[id] = int(n, 1e15); }
  s.past = list(d.past).map(p => obj(p)).map(p => ({ n: int(p.n, 1e15), b: mind(p.b), rays: clamp(int(p.rays), 3, MAXR), hidden: clamp(int(p.hidden), 4, MAXH), sense: p.sense === true })).filter(p => p.b).slice(0, 9);
  if (d.v < 4) { for (const k in GONE) for (let l = 0, n = int(obj(d.tree)[k], 8); l < n; l++) s.data += Math.ceil(GONE[k][0] * GONE[k][1] ** l); s.school = true; if (s.allPassed) for (const id of ['bend', 'half', 'lap', 'done']) s.learned[id] = 0; }
  s.got = [...new Set(list(d.got))].filter(i => Number.isInteger(i) && i > s.goal && i < GOALS.length);
  s.open = clamp(int(d.open), 1, PLOTS); s.world = int(d.world, WORLDS.length - 1); s.top = Math.max(s.world, int(d.top, WORLDS.length - 1)); s.tour = int(d.tour, 60); s.won = d.won === true; s.paid = d.paid === true || s.won; s.topWon = d.topWon === true; s.topPaid = d.topPaid === true || s.topWon;
  list(d.plots).slice(0, s.open).forEach((p, i) => { p = obj(p); if (Object.keys(BUILD).includes(p.k) && p.l >= 1) s.plots[i] = { k: p.k, l: Math.max(1, int(p.l, 2000)), paid: num(p.paid, 0), ...(p.perk === 0 || p.perk === 1 ? { perk: p.perk } : {}) }; });
  s.cars = CARS.filter(c => c.id === 'hatch' || list(d.cars).includes(c.id)).map(c => c.id); if (s.cars.includes(d.car)) s.car = d.car;
  s.trackSeed = Number.isFinite(d.trackSeed) ? d.trackSeed >>> 0 : s.trackSeed; s.trackNo = Math.max(1, int(d.trackNo)); s.isPassed = d.isPassed === true; s.stay = d.stay === true; s.crew = d.crew !== false; s.rush = num(d.rush, 0, 600); s.turbo = num(d.turbo, 0, 600);
  s.hist = list(d.hist).filter(h => h && Number.isFinite(h.p)).slice(-40).map(h => ({ p: clamp(h.p, 0, 1), done: int(h.done, 99), n: int(h.n, 99) }));
  const a = obj(d.away); s.away = num(a.got, 0) && num(a.sec, 0) ? { got: num(a.got), sec: num(a.sec), paid: num(a.paid, 0) } : null;
  for (const k in obj(d.seen)) if (/^[a-z]{1,12}$/.test(k)) s.seen[k] = 1;
  return s;
}

// ---------- The game ----------
class Game {
  constructor(state) {
    this.s = state; this.r = rng(state.seed ^ (state.gen * 2654435761) ^ 0x5bd1e995); this.events = []; this.race = null; this.thrill = 0; this.frenzy = 0; this.rest = 0; this.live = 0; this.logAt = 0; this.extra = 1; // pay for speed that the screen cannot show
    this.made = 0; this.madeFor = 0; this.passedAt = state.isPassed ? state.trackGen : 0;
    this.champ = state.brain = state.brain ? Float32Array.from(state.brain) : null; // one array, so research() silences both
    this.build(); this.spawn(this.champ ? [this.champ] : []);
    if (state.school) { delete state.school; state.past.push({ n: 0, b: Array.from(newBrain(rng(state.seed)), x => +x.toFixed(3)), rays: 3, hidden: 4, sense: false }); } // an untrained brain, for games from before copies were kept
  }
  emit(type, d) { this.events.push({ type, ...d }); if (this.events.length > 400) this.events.shift(); }
  build() { const s = this.s, t = this.track = makeTrack(s.trackSeed, worldOf(s).shape, width(s), s.hard); this.crashes = []; this.far = this.flat = 0; this.drill = null; let k = 0; while (k < t.N && Math.abs(t.curv[(t.start + k) % t.N]) < .009) k++; this.bend = k + 8; this.stops = Array.from({ length: PLOTS }, (_, j) => Math.round((j + .55) / PLOTS * t.N)); }
  // Where plot j is: index into the track's points.
  stopAt(j) { return (this.track.start + this.stops[j]) % this.track.N; }
  newTrack(quiet) {
    const s = this.s; if (!s.isPassed && !quiet) s.streak = 0; // skipping a hard track ends the streak
    if (s.isPassed && !quiet) s.hard = Math.min(999, s.hard + 1);
    s.trackSeed = this.r() * 2 ** 31 | 0; s.trackNo++; s.trackGen = 0; s.isPassed = false; s.bestLap = 0; s.hist = []; this.passedAt = 0;
    this.build(); this.spawn(this.elite || (this.champ ? [this.champ] : [])); this.emit('track');
  }
  spawn(parents) {
    const s = this.s, n = carCount(s) + (s.allPassed ? 0 : 4) /* a bigger class until the first finish */, brains = parents.slice(0, 3), amount = .45 * Math.sqrt(3 / net(s).rays); // more inputs, gentler changes to each
    while (brains.length < n) {
      const fresh = !parents.length || this.r() < .08;
      brains.push(fresh ? newBrain(this.r) : mutate(parents[parents.length * this.r() ** 2 | 0], this.r, amount * Math.pow(6, this.r() * 2 - 1))); // bias parents towards the front of the ranking
    }
    if (this.drill && this.drill.left-- <= 0) this.drill = null; const at = this.drill ? this.drill.i : undefined;
    const g = goldChance(s); this.cars = brains.map(b => { const c = newCar(this.track, b, at); if (at !== undefined) c.v = 70; if (this.r() < g) { c.gold = true; s.golds++; if (fork(s, 'gilt') === 0) c.shield = 1; } return c; }); this.t = 0; this.lined = false;
  }
  fitness(c) {
    const w = FOCUS[this.s.focus], whole = laps(this.s) * this.track.N, p = Math.min(1, c.top / whole), pace = c.top * STEP / Math.max(c.time, 1) / 200, tidy = 1 - c.edge * DT / Math.max(c.time, DT);
    return p * 10 + (c.done ? 3 : 0) + p * pace * w.pace * (c.done ? 7 : 1) + p * tidy * w.tidy - c.saved * .3;
  }
  earn(n) { const s = this.s; for (const k of ['credits', 'earned', 'run']) s[k] = Math.min(1e300, s[k] + n); }
  pay(n, x, y, big) { this.earn(n); this.made += n; if (x !== undefined) this.emit('pay', { n, x, y, big }); }
  addData(n) { this.s.data += n; this.s.allData += n; }
  mult() { const s = this.s; return allPay(s) * thrillPay(s, this.thrill) * (this.frenzy > 0 ? frenzyPay(s) : 1) * this.extra; }
  visit(c, j, m, echo) { // a car reaches plot j
    const s = this.s, p = s.plots[j]; if (!p) return; const perk = p.perk; let n = stopPay(s, j) * (1 + c.mult) * m, big = c.gold;
    if (p.k === 'gate') n *= perk === 0 ? c.v > spec(s).vmax * .7 ? 3 : 1 : perk === 1 ? 1 + this.live * .05 : 1;
    else if (p.k === 'ring') { c.mult += (.3 + lv(s, 'rings') * .1) * (1 + stars(p.l) * .1) * (perk === 0 ? 2 : 1); if (perk === 1 && !c.gold && this.r() < .05) { c.gold = true; s.golds++; } }
    else if (p.k === 'pad') { n *= Math.max(1, c.v / 120) * (perk === 0 ? 2 : 1); if (perk === 1) c.shield = Math.max(1, c.shield); if (!echo) { const top = spec(s).vmax; c.v = perk === 0 ? Math.min(c.v * 1.4, top * 1.3) : Math.min(c.v * 1.18, top * 1.1); } }
    else if (p.k === 'pit') { c.shield = Math.max(c.shield, perk === 0 ? 2 : 1); if (perk === 1) c.mult += .25; }
    else if (p.k === 'sign') { n *= Math.max(perk === 1 ? 3 : 1, 1 + 4 * Math.max(this.thrill, this.frenzy > 0 ? 1 : 0)); if (perk === 0) this.excite(.003); }
    else if (p.k === 'arch') { const [odds, win] = [[.02, 400], [.25, 15], [.1, 30]][perk ?? 2]; if (this.r() < odds * (1 + lv(s, 'luck') * .5)) { n *= win; big = true; } }
    else if (p.k === 'dish') { this.addData(.02 * (1 + stars(p.l)) * dataMult(s) * this.extra * (perk === 0 ? 4 : 1)); n *= perk === 0 ? 0 : perk === 1 ? 1 + s.level * .1 : 1; }
    else if (p.k === 'echo' && !echo) { this.visit(c, (j + PLOTS - 1) % PLOTS, perk === 1 ? m * 2 : m, true); if (perk === 0) this.visit(c, (j + PLOTS - 2) % PLOTS, m, true); }
    if (c.gold) n *= goldPay(s); c.made += n; if (n) this.pay(n, c.x, c.y, big); if (!echo) this.emit('stop', { j });
  }
  step() { // one tick of the track
    const s = this.s, t = this.track, sp = spec(s), nt = net(s), all = this.mult(), whole = laps(s), metre = .035 * all; let live = 0;
    const save = lv(s, 'guard') * .1 * (carOf(s).guard || 1);
    for (const c of this.cars) {
      if (!c.alive) continue; const m = c.pet ? all * 2 : all;
      const before = c.top, lapped = c.lap, on = driveAI(t, c, sp, nt);
      if (!on) {
        if (c.shield || (c.saved < 3 && this.r() < save)) { c.shield = Math.max(0, c.shield - 1); c.saved++; c.x = t.px[c.i]; c.y = t.py[c.i]; c.a = t.ang[c.i]; c.v *= .4; this.emit('saved', { x: c.x, y: c.y }); }
        else { c.alive = false; c.crash = true; s.crashes++; this.crashes.push({ x: c.x, y: c.y, i: c.i, g: s.trackGen }); if (this.crashes.length > 90) this.crashes.shift(); if (c.made && fork(s, 'style') === 0) { this.pay(c.made, c.x, c.y, true); } }
      } else if (c.idle > 1.5) c.alive = false;
      if (c.out[1] < -.2 && c.v > 70) c.brakes++;
      if (c.top > before) {
        s.dist += (c.top - before) * STEP * METRE; this.earn((c.top - before) * metre); this.made += (c.top - before) * metre;
        for (let j = 0; j < s.open; j++) if (s.plots[j]) { const o = this.stops[j] - c.base; if (Math.floor((c.top - o) / t.N) > Math.floor((before - o) / t.N) && c.top >= o && (o > 0 || before > 0)) this.visit(c, j, m); }
        if (c.lap > lapped) { const n = lapPay(s) * (1 + c.mult) * (c.gold ? goldPay(s) : 1) * m; if (n) { c.made += n; this.pay(n, c.x, c.y, c.gold); } }
      }
      if (c.lap >= whole) { c.done = true; c.alive = false; if (!s.isPassed && !this.lined) { this.lined = true; this.emit('line', { x: c.x, y: c.y }); } }
      if (c.alive) live++;
    }
    this.t += DT; this.live = live; if (!live || this.t > 60 * whole) this.endGen();
  }
  endGen() {
    const s = this.s, t = this.track, whole = laps(s) * t.N, ranked = this.cars.map(c => ({ c, f: this.fitness(c) })).sort((a, b) => b.f - a.f), top = ranked[0].c, done = ranked.filter(x => x.c.done).length, best = Math.min(1, top.top / whole);
    const pets = ranked.filter(x => x.c.pet).map(x => x.c), was = this.far; this.champ = s.brain = top.brain; this.elite = [...new Set([top, ...pets, ...ranked.slice(0, Math.max(3, this.cars.length * .2 | 0)).map(x => x.c)])].map(c => c.brain); s.gen++; s.trackGen++; if (pets.length) s.taught++;
    if (!this.drill) { this.flat = top.top > was + 8 ? 0 : this.flat + 1; this.far = Math.max(was, Math.min(whole, top.top)); if (this.far > was + 8 && !s.isPassed) this.emit('record', { p: this.far / whole, x: top.x, y: top.y }); }
    this.learn(top, done, ranked.length);
    for (const { c } of ranked) if (c.done && c.best && (!s.bestLap || c.best < s.bestLap)) s.bestLap = c.best;
    s.hist.push({ p: best, done, n: ranked.length }); if (s.hist.length > 40) s.hist.shift();
    const d = (1 + best * 3 + done * .3) * dataMult(s) * this.extra; this.addData(d); this.emit('data', { n: d });
    if (top.done && !s.isPassed) {
      s.isPassed = true; s.passed++; s.allPassed++; if (s.trackGen === 1) s.quick++; s.streak = s.trackGen <= 3 ? s.streak + 1 : 0; s.bestStreak = Math.max(s.bestStreak, s.streak);
      const n = Math.max(finishPay(s) * this.mult(), s.rate * 20), data = 6 * dataMult(s); this.pay(n); this.addData(data); this.passedAt = s.trackGen; if (s.hard + 1 > s.level) { s.level = s.hard + 1; this.emit('level', { n: s.level }); this.lesson('level' + s.level); } this.emit('pass', { n, data, gens: s.trackGen, streak: s.streak });
    }
    if (!s.stay && s.isPassed && s.trackGen >= this.passedAt + 3) { this.newTrack(); return; }
    if (!s.stay && !s.allPassed && this.flat >= 4) { this.newTrack(true); this.emit('easier'); return; } // a beginner that is stuck learns more from another road
    if (!s.stay && !s.isPassed && s.hard > 0 && s.trackGen >= 25) { s.hard = Math.max(0, s.hard - 2); this.newTrack(true); this.emit('easier'); return; }
    this.spawn(this.elite);
  }
  // ---------- Learning ----------
  learn(top, done, n) { // what the best car of this run shows that it can do now
    const s = this.s, t = this.track, own = !this.drill; if (++this.logAt >= s.every || !s.log.length) { this.logAt = 0; s.log.push(s.level); if (s.log.length > 120) { s.log = s.log.filter((_, i) => i % 2 === 0); s.every *= 2; } }
    if (!s.past.length) this.keep(0); if (own && top.top > this.bend) this.lesson('bend'); if (top.top > t.N / 2) this.lesson('half'); if (top.top >= t.N) this.lesson('lap'); if (top.done) this.lesson('done');
    if (own && t.rocks.length && top.top > Math.min(...t.rocks.map(r => (r.i - t.start + t.N) % t.N)) + 6) this.lesson('rock'); if (top.done && top.brakes > 15) this.lesson('brake'); if (done * 2 >= n) this.lesson('class'); if (top.done && s.trackGen === 1 && s.gen > 1) this.lesson('new');
  }
  lesson(id) { const s = this.s, k = LESSONS.findIndex(l => l[0] === id); if (k < 0 || s.learned[id] !== undefined) return; s.learned[id] = s.gen; const n = (3 + k * 3) * dataMult(s); this.addData(n); if (MILE.includes(id)) this.keep(s.gen); this.emit('learned', { id, name: LESSONS[k][1], text: LESSONS[k][2], n }); }
  keep(n) { const s = this.s, b = n ? this.champ : this.cars[0].brain; s.past.push({ n, b: Array.from(b, x => +x.toFixed(3)), ...net(s) }); if (s.past.length > 9) s.past.splice(1, 1); }
  teachers() { return 1 + lv(this.s, 'tutor'); }
  teach(c) { // the next group copies this car more
    if (this.race || !this.cars.includes(c)) return false; if (c.pet) { c.pet = false; return false; } const now = this.cars.filter(x => x.pet); if (now.length >= this.teachers()) now[0].pet = false; return c.pet = true;
  }
  hot() { // where most of the last cars crashed
    const s = this.s, t = this.track, last = this.crashes.filter(c => c.g >= s.trackGen - 2); if (last.length < 4) return null; let best = null, n = 0; for (const c of last) { let m = 0; for (const d of last) { const k = Math.abs(c.i - d.i); if (Math.min(k, t.N - k) < 7) m++; } if (m > n) { n = m; best = c; } } return n >= 3 ? { x: best.x, y: best.y, i: best.i, n } : null;
  }
  practise(runs = 3) { // the next runs start just before that place, so every car gets to try it
    const h = this.hot(); if (!h || this.race || this.drill) return false; this.drill = { i: (h.i - 14 + this.track.N) % this.track.N, left: runs, at: h.i }; this.spawn(this.elite || (this.champ ? [this.champ] : [])); return true;
  }
  tick(sec) { // real seconds, not track time
    const s = this.s; if (this.race) return;
    s.rush = Math.max(0, s.rush - sec); s.turbo = Math.max(0, s.turbo - sec);
    if (this.frenzy > 0) { this.frenzy = Math.max(0, this.frenzy - sec); this.thrill = 1; if (!this.frenzy) { this.thrill = 0; this.rest = REST; this.emit('calm'); } }
    else { this.rest = Math.max(0, this.rest - sec); this.thrill = Math.max(0, this.thrill - sec * .06 * (1 - lv(s, 'stamina') * .12)); }
    this.madeFor += sec; if (this.madeFor >= 1) { const now = this.made / this.madeFor, k = 1 - Math.exp(-this.madeFor / 12); s.rate += (now - s.rate) * (s.rate ? k : 1);
      const plain = now / (thrillPay(s, this.thrill) * (this.frenzy > 0 ? frenzyPay(s) : 1) * (s.rush > 0 ? 3 : 1) * trackSpeed(s, this.thrill) / trackSpeed({ ...s, turbo: 0 })); s.calm += (plain - s.calm) * (s.calm ? k : 1); // without cheers and gifts: what the track earns alone
      this.made = this.madeFor = 0; }
    this.fan = (this.fan || 0) + sec * lv(s, 'mascot'); while (this.fan >= 1) { this.fan--; this.cheer(true); }
    this.crewAt = (this.crewAt || 0) + sec; if (this.crewAt < .5) return; this.crewAt = 0; if (s.crew) this.help();
    for (const [id, name, goal, at, target] of TROPHIES) if (!s.tro.includes(id) && at(s) >= target) { s.tro.push(id); this.emit('trophy', { id, name, goal }); }
  }
  help() { // the crews bought with stars
    const s = this.s; if (st(s, 'buyer')) for (let n = 0; n < 5; n++) { const k = Object.keys(DOCK).sort((a, b) => dockCost(s, a) - dockCost(s, b))[0]; if (!this.buy(k)) break; }
    if (st(s, 'mason')) for (let n = 0; n < 5; n++) { const i = s.plots.map((p, i) => i).filter(i => s.plots[i]).sort((a, b) => levelCost(s, s.plots[a].k, s.plots[a].l) - levelCost(s, s.plots[b].k, s.plots[b].l))[0]; if (i === undefined || !this.raise(i)) break; }
    if (st(s, 'scholar')) { const k = Object.keys(TREE).filter(k => seen(s, k) && !TREE[k].fork).sort((a, b) => treeCost(s, a) - treeCost(s, b))[0]; this.research(k); }
  }
  // ---------- What the player does ----------
  excite(n) { const s = this.s; if (this.frenzy > 0) return; this.thrill = Math.min(1, this.thrill + n * (this.rest > 0 ? .15 : 1)); if (this.thrill >= 1) { this.frenzy = 8 + lv(s, 'frenzy') * 2; s.frenzies++; this.emit('frenzy'); } }
  cheer(quiet) {
    const s = this.s, song = fork(s, 'song'); if (this.race) return 0; const n = cheerPay(s) * (quiet ? song === 0 ? 1 : .25 : song === 1 ? 3 : 1); this.earn(n); if (!quiet) s.cheers++;
    this.excite(quiet ? song === 0 ? .024 : .006 : song === 1 ? .2 : .07);
    return n;
  }
  buy(k, many = 1) { // returns how many levels were bought
    const s = this.s; let n = 0; while (n < many) { const c = dockCost(s, k); if (!(s.credits >= c)) break; s.credits -= c; s.lv[k]++; n++; }
    if (n) this.emit('buy', { k, n }); return n;
  }
  openPlot() { const s = this.s, c = plotCost(s); if (!(s.credits >= c) || s.open >= PLOTS) return false; s.credits -= c; s.open++; return true; }
  place(i, k) { // builds k on plot i. What stood there is paid back in full, so trying things out costs nothing.
    const s = this.s, old = s.plots[i], c = levelCost(s, k, 0); if (i >= s.open || BUILD[k].need > s.top || (old && old.k === k) || s.credits + (old ? old.paid : 0) < c) return false;
    s.credits += (old ? old.paid : 0) - c; s.plots[i] = { k, l: 1, paid: c }; this.emit('built', { i }); return true;
  }
  raise(i, many = 1) { const s = this.s, p = s.plots[i]; let n = 0; if (!p) return 0; while (n < many) { const c = levelCost(s, p.k, p.l); if (!(s.credits >= c)) break; s.credits -= c; p.paid += c; p.l++; n++; if (p.l % 10 === 0) this.emit('star', { i }); } return n; }
  remove(i) { const p = this.s.plots[i]; if (!p) return 0; this.s.credits += p.paid; this.s.plots[i] = null; return p.paid; }
  swap(a, b) { const P = this.s.plots; if (a >= this.s.open || b >= this.s.open) return false; [P[a], P[b]] = [P[b], P[a]]; return true; }
  perk(i, n) { const p = this.s.plots[i]; if (!p || p.l < PERK_AT || p.perk === n) return false; p.perk = n ? 1 : 0; return true; }
  choose(k, n) { if (fork(this.s, k) < 0) return false; this.s.pick[k] = n ? 1 : 0; return true; }
  research(k, side) {
    const s = this.s, c = treeCost(s, k); if (!seen(s, k) || !(s.data >= c)) return false;
    const old = net(s); s.data -= c; s.tree[k] = lv(s, k) + 1; if (TREE[k].fork) s.pick[k] = side ? 1 : 0; const now = net(s), all = new Set([...(this.elite || []), ...this.cars.map(c => c.brain)]); if (this.champ) all.add(this.champ);
    if (now.hidden > old.hidden) all.forEach(b => silence(b, old.hidden, now.hidden));
    if (now.rays > old.rays) all.forEach(b => silenceRays(b, old.rays, now.rays));
    if (k === 'sense') all.forEach(silenceSense);
    if (k === 'width') this.track = makeTrack(s.trackSeed, worldOf(s).shape, width(s), s.hard); return true;
  }
  buyStar(k) {
    const s = this.s, c = starCost(s, k); if (!starSeen(s, k) || !(s.star >= c)) return false; s.star -= c; s.stars[k] = st(s, k) + 1;
    if (k === 'plots') s.open = Math.max(s.open, 1 + st(s, 'plots')); if (k === 'fleet') s.lv.cars = Math.max(s.lv.cars, st(s, 'fleet')); if (k === 'purse') this.s.credits += 100 * Math.pow(12, st(s, k)); return true;
  }
  goal() { const s = this.s, g = goalOf(s); if (g.at < g.target) return null; const n = Math.max(20, Math.min(s.rate * 45, g.i < 8 ? 60 * (g.i + 1) : Infinity)), data = Math.max(5, g.data) * Math.max(1, dataMult(s) / 2); this.earn(n); this.addData(data); s.got.push(g.i); while (s.got.includes(s.goal)) { s.got.splice(s.got.indexOf(s.goal), 1); s.goal++; } return { n, data }; }
  balloon() {
    const s = this.s, m = 1, x = this.r(); s.caught++;
    if (x < .35) { const n = Math.max(40, s.rate * 20) * m; this.earn(n); return { kind: 'cash', n }; }
    if (x < .55) { const n = Math.max(6, 12 * dataMult(s)) * m; this.addData(n); return { kind: 'data', n }; }
    const kind = x < .8 ? 'rush' : 'turbo', n = 25; s[kind] = Math.min(600, s[kind] + n); return { kind, n };
  }
  travel(w) { const s = this.s; if (w === s.world || w > s.top || w < 0 || this.race) return false; if (s.world === s.top) { s.topWon = s.won; s.topPaid = s.paid; }
    s.world = w; s.won = w < s.top || s.topWon; s.paid = w < s.top || s.topPaid; s.isPassed = true; s.streak = 0; this.newTrack(true); return true; }
  // After the Moon the road starts again, with quicker rivals and four times the pay.
  nextTour() { const s = this.s; if (s.world !== WORLDS.length - 1 || !s.won) return false; s.tour = Math.min(60, s.tour + 1); s.world = 0; s.top = 0; s.won = s.paid = s.topWon = s.topPaid = false; s.isPassed = true; this.newTrack(true); return true; }
  drive(id) { if (!this.s.cars.includes(id)) return false; this.s.car = id; return true; }
  addAway(sec) { const s = this.s, w = awayTerms(s), paid = Math.min(sec, w.hours * 3600), got = Math.floor((s.calm || s.rate) * paid * w.share); if (got < 1) return null; const a = s.away || { got: 0, sec: 0, paid: 0 }; return s.away = { got: a.got + got, sec: a.sec + sec, paid: a.paid + paid }; }
  collectAway() { const a = this.s.away; if (!a) return 0; this.s.away = null; this.earn(a.got); return a.got; }
  rebirth() { // the AI, cars, trophies and stars stay
    const s = this.s; this.collectAway(); const gain = starGain(s); if (gain < 1 || this.race) return 0;
    s.star += gain; s.allStar += gain; s.rebirths++;
    if (!st(s, 'shelf')) { for (const k in s.tree) if (k !== 'start' && !TREE[k].keep) delete s.tree[k]; s.data = 0; }
    Object.assign(s, { credits: st(s, 'purse') ? 100 * Math.pow(12, st(s, 'purse')) : 0, run: 0, rate: 0, calm: 0, world: 0, top: 0, tour: 0, won: false, paid: false, topWon: false, topPaid: false, open: 1 + st(s, 'plots'), plots: Array(PLOTS).fill(null), passed: 0, streak: 0, rush: 0, turbo: 0, isPassed: true, trackNo: 0, hard: Math.max(0, s.level - 12) });
    for (const k in DOCK) s.lv[k] = 0; s.lv.cars = st(s, 'fleet'); this.thrill = this.frenzy = this.rest = this.made = this.madeFor = 0; this.newTrack(true); return gain;
  }
  // ---------- Cup races: a road the AI has not trained on ----------
  startRace(day) { // day: 'YYYY-MM-DD' for the daily race
    const s = this.s; if (!this.champ || this.race || (!day && !(s.credits >= cupFee(s)))) return false; if (!day) { s.credits -= cupFee(s); s.paid = true; } this.line(day); return true;
  }
  line(day) { // the cars on the grid
    const s = this.s; const t = cupTrack(s, day), l = day ? Math.max(0, tierOf(s) - .6) : tierOf(s), sp = spec(s); if (day) sp.grip /= worldOf(s).grip;
    const g = day ? 1 : worldOf(s).grip, rivals = RIVALS.map((name, i) => { const v = rivalSpec(l, i); v.grip *= g; return { name, spec: v, car: newCar(t, null) }; });
    this.race = { track: t, day: day || null, world: day ? +day.replace(/-/g, '') % WORLDS.length : s.world, cars: [...rivals, { name: 'You', you: true, spec: sp, car: newCar(t, this.champ), crashes: 0, wait: 0 }], time: 0, over: false, prize: 0, push: 1, pushing: 0 };
    // Grid from the front: Priya, you, Otto, Mabel, a car length apart on alternate sides.
    this.race.cars.forEach((e, i) => { const c = e.car, back = [3, 2, 0, 1][i] * 2, side = (back % 4 ? 1 : -1) * t.half * .42, j = (t.start - back + t.N) % t.N; c.i = j; c.prog = -back; c.a = t.ang[j]; c.x = t.px[j] - Math.sin(c.a) * side; c.y = t.py[j] + Math.cos(c.a) * side; });
  }
  // Drives the coming cup in its head, without boosts: seconds behind the quickest rival (below 0 is ahead), or null if the AI would not finish.
  forecast() {
    const s = this.s; if (!this.champ || this.race) return null; const key = [s.gen, s.races, s.world, s.tour, s.car, s.lv.tyres, s.lv.engine, s.rebirths, lv(s, 'width'), lv(s, 'eyes'), lv(s, 'brain'), lv(s, 'sense')].join(); if (this.dry && this.dry.key === key) return this.dry.gap;
    this.line(); const R = this.race; R.dry = true; try { while (!R.over) this.stepRace(); } finally { this.race = null; }
    this.dry = { key, gap: R.cars[3].finish ? R.cars[3].finish - Math.min(...R.cars.slice(0, 3).map(e => e.finish || 1e9)) : null }; return this.dry.gap;
  }
  // Today's AI against copies of itself from earlier, on a road none of them has seen.
  startShow() {
    const s = this.s; if (!this.champ || this.race || !s.past.length) return false; const n = s.past.length, some = [...new Set([0, n >> 1, n - 1])].map(i => s.past[i]), t = makeTrack(s.seed + s.races * 7907 + s.gen, worldOf(s).shape, Math.max(29, width(s)), Math.min(10, s.hard));
    const cars = some.map(p => ({ name: p.n ? 'Run ' + short(p.n) : 'First run', spec: spec(s), net: { rays: p.rays, hidden: p.hidden, sense: p.sense }, car: newCar(t, Float32Array.from(p.b)), crashes: 0, wait: 0 }));
    this.race = { track: t, show: true, day: null, world: s.world, cars: [...cars, { name: 'Today', you: true, spec: spec(s), net: net(s), car: newCar(t, this.champ), crashes: 0, wait: 0 }], time: 0, over: false, prize: 0, push: 0, pushing: 0 };
    this.race.cars.forEach((e, i) => { const c = e.car, o = (i - (cars.length) / 2) * 9; c.x -= Math.sin(c.a) * o; c.y += Math.cos(c.a) * o; }); return true;
  }
  push() { const R = this.race; if (!R || R.over || R.push < .25 || R.pushing > 0) return false; R.push -= .25; R.pushing = 1.6; return true; } // your part in a race: four bursts of extra power
  stepRace() {
    const R = this.race, t = R.track, s = this.s, nt = net(s); if (R.over) return; R.time += DT; R.pushing = Math.max(0, R.pushing - DT);
    for (const e of R.cars) {
      const c = e.car; if (c.done) continue;
      if (e.wait > 0) { e.wait -= DT; c.time += DT; if (e.wait <= 0) c.v = e.spec.vmax * .35; continue; } // rolling restart
      if (e.you || e.net) {
        const sp = e.you && R.pushing > 0 ? { vmax: e.spec.vmax * 1.12, accel: e.spec.accel * 1.8, grip: e.spec.grip * 1.35 } : e.spec;
        if (!driveAI(t, c, sp, e.net || nt) || c.idle > 2.5) { if (!R.dry) this.emit('off', { x: c.x, y: c.y }); e.crashes++; e.wait = 1; c.x = t.px[c.i]; c.y = t.py[c.i]; c.a = t.ang[c.i]; c.v = 0; c.idle = 0; } // marshals put the car back
      } else rival(t, c, e.spec);
      if (c.lap >= RACE_LAPS) { c.done = true; e.finish = c.time; }
    }
    const you = R.cars.find(e => e.you); if (R.show) { if (you.finish || R.time > 100) { R.over = true; R.order = [...R.cars].sort((a, b) => (a.finish || 1e9) - (b.finish || 1e9) || b.car.top - a.car.top); R.place = R.order.indexOf(you) + 1; R.crashes = you.crashes; } return; }
    if (!R.closes && R.cars.slice(0, 3).every(e => e.finish)) R.closes = R.time + 5; // seconds left for you to finish
    if (you.finish || R.time > 240 || R.time >= R.closes) {
      R.over = true; R.order = [...R.cars].sort((a, b) => (a.finish || 1e9) - (b.finish || 1e9) || (a.finish ? 0 : b.car.top - a.car.top) || !!b.you - !!a.you); // ties go to you
      R.place = R.order.indexOf(you) + 1; R.crashes = you.crashes; R.won = R.place === 1; if (R.dry) return; s.races++; if (R.won) s.wins++;
      if (R.day) {
        if (s.daily.day !== R.day) Object.assign(s.daily, { day: R.day, best: 0, won: false }); const D = s.daily; if (you.finish && (!D.best || you.finish < D.best)) D.best = you.finish;
        if (R.won && !D.won) { D.won = true; D.wins++; R.prize = cupPrize(s) * 2; R.star = 1 + Math.floor(s.rebirths / 3); s.star += R.star; s.allStar += R.star; this.earn(R.prize); } return;
      }
      if (R.won) {
        R.first = !s.won && s.world === s.top; R.prize = R.first ? cupPrize(s) : cupPrize(s) * .1; this.earn(R.prize); s.won = true;
        if (R.first && s.world < WORLDS.length - 1) { s.top = s.world + 1; s.topWon = s.topPaid = false; R.opens = s.top; }
        const car = CARS.find(c => c.need === s.world); if (car && !s.cars.includes(car.id)) { s.cars.push(car.id); R.car = car.id; }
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
root.LD = { DT, STEP, W, H, CELL, GW, RACE_LAPS, RAYS, MAXR, IN, MAXH, GENES, METRE, SAVE, PLOTS, WORLDS, BUILD, DOCK, TREE, STARS, CARS, FOCUS, RIVALS, TROPHIES, GOALS, REST, PERKS, PERK_AT, LESSONS, fork, levelPay, mostly, goldPay, goldChance, Game, rng, clamp, makeTrack, newCar, newState, restore, short, kmh, lv, st, stars,
  carOf, worldOf, carCount, laps, width, spec, net, trackSpeed, allPay, thrillPay, frenzyPay, cheerPay, dockCost, plotCost, levelCost, stopPay, lapPay, variety, treeCost, starCost, seen, starSeen, starGain, awayTerms, rivalSpec, tierOf, carReady, cupTrack, cupPrize, cupFee, goalOf, dataMult };
if (typeof module !== 'undefined') module.exports = root.LD;
})(typeof self !== 'undefined' ? self : globalThis);

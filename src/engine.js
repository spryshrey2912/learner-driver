// Simulation for Crashborn: tracks, car physics, neural net, evolution, races, economy.
// No DOM here, so it also runs in Node (see engine.test.js).
(function (root) {
'use strict';
const { ROWS: UPS, BY, FX, says } = root.LDTree || require('./tree.js');
const DT = 1 / 30, STEP = 10, GRID = 110, COLS = 5, ROWS = 3, W = GRID * COLS * 2 + 80, H = GRID * ROWS * 2 + 80;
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
// Roads that cross themselves on purpose. One of the two always passes over the other on a bridge.
const pen = (n, f, r) => { const m = r() < .5 ? 1 : -1, v = r() < .5 ? 1 : -1, w = [r() * 6, r() * 6]; return Array.from({ length: n }, (_, i) => { const a = i / n * 6.2832, [x, y] = f(a), k = 1 + .06 * Math.sin(2 * a + w[0]) + .05 * Math.sin(3 * a + w[1]); return [MX + m * x * k, MY + v * y * k]; }); };
const KNOTS = {
  eight: r => { const f = r() < .5 ? 1 : -1; return Array.from({ length: 22 }, (_, i) => { const a = i / 22 * 6.2832; return [MX + Math.sin(a) * 480, MY + f * Math.sin(2 * a) * (250 + r() * 30)]; }); },
  ring: r => pen(28, a => { const k = 150 + 400 * Math.cos(a); return [k * Math.cos(a) - 200, k * Math.sin(a) * .95]; }, r), // a small round inside a large one
  clover: r => pen(36, a => [170 * Math.sin(a) + 330 * Math.sin(2 * a), 150 * Math.cos(a) - 270 * Math.cos(2 * a)], r),
};
const CLEAR = 36, REACH = 78, DEEP = 14; // how high a bridge is, how near two stretches may come without one, and how many points along the road count as the same stretch
// Pieces that replace a straight. Each is a list of points that starts at 0, 0 and ends on the x axis, with how high it climbs.
function bent(parts) { // parts: [turn, length]. Follows them with a pen
  const k = []; for (const [turn, len] of parts) { const n = Math.max(1, Math.round(len / 5)); for (let i = 0; i < n; i++) k.push(turn / n); } let a = 0, x = 0, y = 0; const P = [[0, 0]], w = 4;
  for (let i = 0; i < k.length; i++) { let s = 0, n = 0; for (let j = Math.max(0, i - w); j <= Math.min(k.length - 1, i + w); j++) { s += k[j]; n++; } a += s / n; x += Math.cos(a) * 5; y += Math.sin(a) * 5; P.push([x, y]); }
  const e = Math.atan2(y, x), c = Math.cos(-e), q = Math.sin(-e); return P.map(([x, y]) => [x * c - y * q, x * q + y * c]);
}
const PIECES = {
  chicane: r => { const L = 260 + r() * 90, A = (24 + r() * 14) * (r() < .5 ? 1 : -1), P = []; for (let i = 0; i <= 50; i++) { const u = i / 50; P.push([u * L, A * Math.sin(u * 6.2832 * (L > 310 ? 1.5 : 1)) * Math.min(1, u * 5, (1 - u) * 5)]); } return { P, up: 0 }; },
  loop: r => { const R = 58 + r() * 14, f = .68, s = r() < .5 ? 1 : -1; return { P: bent([[f * s, f * 125], [0, R / Math.tan(f)], [(6.2832 - 2 * f) * s, (6.2832 - 2 * f) * R], [0, R / Math.tan(f)], [f * s, f * 125]]), up: 1, in: f * 125, out: f * 125 }; },
  tower: r => { const R = 66 + r() * 8, f = .68, s = r() < .5 ? 1 : -1; return { P: bent([[f * s, f * 125], [0, R / Math.tan(f)], [(12.5664 - 2 * f) * s, (12.5664 - 2 * f) * R], [0, R / Math.tan(f)], [f * s, f * 125]]), up: 2, in: f * 125, out: f * 125 }; }, // two turns on top of each other
};
function even(P, lift) { // the same line with a point at every STEP
  let len = 0; const n = P.length, cum = [0]; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; len += Math.hypot(b[0] - a[0], b[1] - a[1]); cum.push(len); }
  const N = Math.round(len / STEP), px = new Float32Array(N), py = new Float32Array(N), up = new Float32Array(N);
  for (let i = 0, j = 0; i < N; i++) { const s = i / N * len; while (cum[j + 1] < s) j++; const q = (j + 1) % n, t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1); px[i] = P[j][0] + (P[q][0] - P[j][0]) * t; py[i] = P[j][1] + (P[q][1] - P[j][1]) * t; if (lift) up[i] = lift[j] + (lift[q] - lift[j]) * t; }
  const ang = new Float32Array(N), curv = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = (i + N - 1) % N, b = (i + 1) % N; ang[i] = Math.atan2(py[b] - py[a], px[b] - px[a]); }
  for (let i = 0; i < N; i++) { const d = ang[(i + 2) % N] - ang[(i + N - 2) % N]; curv[i] = Math.atan2(Math.sin(d), Math.cos(d)) / (4 * STEP); }
  return { px, py, ang, curv, up, N, len };
}
// Lifts one road over the other wherever two stretches come too close. Returns null where that needs a wall instead of a ramp.
function bridges(t, half, flat) {
  const { px, py, N, curv, up } = t, near = []; for (let i = 0; i < N; i++) if (Math.abs(curv[i]) > 1 / (half + 4)) return null;
  for (let i = 0; i < N; i++) for (let j = i + DEEP; j < N; j++) { const u = px[i] - px[j], v = py[i] - py[j], d = u * u + v * v; if (d < REACH * REACH) { if (N - j + i > DEEP) near.push(i, j); } else j += Math.max(0, (Math.sqrt(d) - REACH) / STEP | 0); }
  if (flat && near.length) return null; if (near.length > 4000) return null;
  for (let n = 0; ; n++) {
    let wi = -1, wj = -1, gap = CLEAR * .92; for (let q = 0; q < near.length; q += 2) { const g = Math.abs(up[near[q]] - up[near[q + 1]]); if (g < gap) { gap = g; wi = near[q]; wj = near[q + 1]; } }
    if (wi < 0) break; if (n > 24) return null; const i = up[wi] === up[wj] ? (wi * 7 + wj) % 2 ? wi : wj : up[wi] > up[wj] ? wi : wj, need = CLEAR - gap; for (let k = -25; k <= 25; k++) { const a = Math.max(0, Math.abs(k) - 6) / 19; up[(i + k + N) % N] += need * (.5 + .5 * Math.cos(a * Math.PI)); }
  }
  for (let i = 0; i < N; i++) if (up[i] > CLEAR * 3 || Math.abs(up[(i + 1) % N] - up[i]) > STEP * .4) return null;
  t.near2 = near; t.under = new Uint8Array(N); for (let q = 0; q < near.length; q += 2) t.under[up[near[q]] < up[near[q + 1]] ? near[q] : near[q + 1]] = 1; return t; // under: a bridge passes overhead
}
function insert(t, piece, r) { // puts a piece in place of a straight stretch
  const { P, up } = piece, D = P[P.length - 1][0], n = Math.round(D / STEP), { px, py, ang, N } = t; if (N < n * 2) return null;
  for (let q = 0; q < 24; q++) {
    const i = r() * N | 0, e = (i + n) % N; let ok = true; for (let k = 0; k <= n && ok; k += 2) { const d = ang[(i + k) % N] - ang[i]; if (Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > .3 || t.up[(i + k) % N] > 0 || t.kept[(i + k) % N]) ok = false; } if (!ok) continue;
    const dx = px[e] - px[i], dy = py[e] - py[i], k = Math.hypot(dx, dy) / D, a = Math.atan2(dy, dx), c = Math.cos(a) * k, s = Math.sin(a) * k, out = [], lift = [], kept = [], M = P.length, down = 6 + 22 * (up || 0);
    for (let j = 0; j < N - n; j++) { const g = (e + j) % N; out.push([px[g], py[g]]); lift.push(up && j < down ? Math.max(t.up[g], up * CLEAR * 1.14 * (.5 + .5 * Math.cos(j / down * Math.PI))) : t.up[g]); kept.push(t.kept[g] || (up && j < down ? 1 : 0)); }
    for (let j = 0; j < M - 1; j++) { const [x, y] = P[j]; out.push([px[i] + x * c - y * s, py[i] + x * s + y * c]); const u = up ? clamp((j * 5 - piece.in) / ((M - 1) * 5 - piece.in - piece.out), 0, 1) : 0; lift.push(up * CLEAR * 1.14 * (up ? u * u * (3 - 2 * u) * .35 + u * .65 : 0)); kept.push(1); }
    for (let z = 0; z < 2; z++) { const old = out.map(p => p.slice()), L = out.length; for (let j = N - n - 4; j < L + 4; j++) { const g = (j + L) % L, a = old[(g + L - 1) % L], b = old[(g + 1) % L], m = old[g]; out[g] = [(a[0] + 2 * m[0] + b[0]) / 4, (a[1] + 2 * m[1] + b[1]) / 4]; } }
    const w = even(out, lift), map = even(out, kept).up; w.kept = map.map(x => x > .5 ? 1 : 0); if (bridges(w, 34)) return w;
  }
  return null;
}
// hard: 0 is a plain loop on flat ground. Every level adds pieces, hills and banked bends.
function layout(seed, shape, half, hard = 0) {
  const r = rng(seed), knot = hard >= 2 && r() < .3 + .02 * hard, names = Object.keys(KNOTS), P = knot ? KNOTS[names[Math.min(names.length - 1, r() * Math.min(names.length, hard) | 0)]](r) : SHAPES[shape](r); if (hard) { const k = knot ? 1.12 + .03 * hard : Math.min(1.5, 1 + .07 * hard); for (const p of P) { p[0] = MX + (p[0] - MX) * k; p[1] = MY + (p[1] - MY) * k; } }
  // Closed cubic B-spline, then even spacing.
  const fine = [], n = P.length;
  for (let i = 0; i < n; i++) for (let k = 0; k < 24; k++) {
    const t = k / 24, u = 1 - t, b = [u * u * u / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, t * t * t / 6];
    let x = 0, y = 0;
    for (let j = 0; j < 4; j++) { const q = P[(i + j) % n]; x += b[j] * q[0]; y += b[j] * q[1]; }
    fine.push([x, y]);
  }
  let t = bridges(even(fine), half, !knot); if (!t) return null; t.kept = new Uint8Array(t.N); t.pieces = knot ? ['bridge'] : [];
  const want = Math.min(8, hard + 1), kinds = ['chicane', 'loop', 'loop', 'tower'].slice(0, 1 + hard); if (hard) for (let q = 0; t.pieces.length < want && q < want * 2 && t.N < 640; q++) { const k = kinds[r() * kinds.length | 0]; if (k === 'tower' && t.pieces.includes('tower')) continue; const w = insert(t, PIECES[k](r), r); if (w) { w.pieces = [...t.pieces, k]; t = w; } }
  const { px, py, curv, up, N } = t; // start on the straightest stretch that lies on the ground
  let best = 1e9, start = 0;
  for (let i = 0; i < N; i++) { let s = 0; for (let k = -6; k < 16; k++) s += Math.abs(curv[(i + k + N) % N]) + (up[(i + k + N) % N] > 1 ? .05 : 0) + (t.under[(i + k + N) % N] ? .05 : 0); if (s < best) { best = s; start = i; } }
  let corners = 0; // separate bends, for the race guide
  for (let i = 0; i < N; i++) if (Math.abs(curv[i]) > .009 && Math.abs(curv[(i + N - 1) % N]) <= .009) corners++;
  // Hills are a shape of the land, so the road and everything beside it rise together.
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < N; i++) { x0 = Math.min(x0, px[i]); x1 = Math.max(x1, px[i]); y0 = Math.min(y0, py[i]); y1 = Math.max(y1, py[i]); }
  const hills = []; if (hard) for (let q = 0; q < 2 + hard; q++) { const w = 120 + r() * 110; hills.push({ x: x0 + r() * (x1 - x0), y: y0 + r() * (y1 - y0), w, h: w * (.12 + .04 * Math.min(6, hard)) * (.6 + .6 * r()) }); }
  t.land = (x, y) => { let z = 0; for (const h of hills) { const u = (x - h.x) / h.w, v = (y - h.y) / h.w, d = u * u + v * v; if (d < 6) z += h.h * Math.exp(-d * 1.4); } return z; };
  const z = t.z = new Float32Array(N), slope = t.slope = new Float32Array(N), crest = t.crest = new Float32Array(N), bank = t.bank = new Float32Array(N);
  const tight = []; for (let q = 0; q < t.near2.length; q += 2) { const a = t.near2[q], b = t.near2[q + 1]; if ((px[a] - px[b]) ** 2 + (py[a] - py[b]) ** 2 < 3600) tight.push(a, b); } // a hill may not close the gap under a bridge
  const rise = () => { let m = 0; for (let i = 0; i < N; i++) z[i] = up[i] + t.land(px[i], py[i]); for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(z[(i + 1) % N] - z[i]) / STEP); for (let q = 0; q < tight.length; q += 2) if (Math.abs(z[tight[q]] - z[tight[q + 1]]) < 24) return 1; return m; }; for (let q = 0; q < 12 && rise() > .5; q++) for (const h of hills) h.h *= .7; rise();
  for (let i = 0; i < N; i++) { slope[i] = (z[(i + 2) % N] - z[(i + N - 2) % N]) / (4 * STEP); crest[i] = (z[(i + 3) % N] + z[(i + N - 3) % N] - 2 * z[i]) / (9 * STEP * STEP); }
  if (hard) for (let i = 0; i < N; i++) if (Math.abs(curv[i]) > .007 && Math.abs(curv[(i + N - 1) % N]) <= .007) { const on = r() < .35 + .06 * hard; for (let k = 0; on && k < N && Math.abs(curv[(i + k) % N]) > .007; k++) bank[(i + k) % N] = clamp(curv[(i + k) % N] * 15, -.32, .32); }
  for (let q = 0; q < 3; q++) { const o = bank.slice(); for (let i = 0; i < N; i++) bank[i] = (o[(i + N - 1) % N] + 2 * o[i] + o[(i + 1) % N]) / 4; }
  t.over = null; if (hard >= 3 && r() < .3 + .07 * hard) { // a loop that stands upright on a flat straight
    let b = -1, bs = .1; const L = 18; for (let i = 0; i < N; i++) { let s = 0; const from = (i - start + N) % N; if (from < 16 || from > N - L - 10) continue; for (let k = -4; k < L + 6; k++) { const j = (i + k + N) % N; s += Math.abs(curv[j]) + Math.abs(slope[j]) * .05 + (up[j] > 1 ? 1 : 0); } if (s < bs) { bs = s; b = i; } }
    if (b >= 0 && !t.near2.some(j => (j - b + N) % N < L + 4)) t.over = { i: b, len: L, r: 46, side: r() < .5 ? 1 : -1 };
  }
  delete t.kept; delete t.near2; return Object.assign(t, { start, corners, hard });
}
// haz: { rain: 3, rocks: 1 } holds the level of each hazard on this road. What it adds to the track is listed in HAZ below.
function makeTrack(seed, shape, half, haz = {}, hard = 0) {
  const rocks = haz.rocks ? Math.round(1 + 1.6 * haz.rocks) : 0;
  let t = null; seed = seed >>> 0;
  // Always check against the widest road, so widening never changes the layout.
  for (let k = 0; !t; k++) t = layout(seed + k * 7919, shape, 34, hard);
  t.seed = seed; t.shape = shape; t.half = half; t.rocks = []; t.near = new Uint8Array(t.N);
  const r = rng(seed ^ 77), n = Math.min(rocks, t.N / 6 | 0, 250); let side = r() < .5 ? 1 : -1;
  for (let k = 0; k < n; k++) {
    const i = (t.start + 14 + ((k + .3 + .4 * r()) / n * (t.N - 24) | 0)) % t.N; side = r() < .75 ? -side : side; if (t.under[i] || t.up[i] > 20) continue; if (t.over && (i - t.over.i + t.N + 4) % t.N < t.over.len + 8) continue;
    const o = side * 26 * (.35 + .2 * r()), size = 6 + r() * 3 + Math.min(5, Math.max(0, rocks - n) * .1), x = t.px[i] - Math.sin(t.ang[i]) * o, y = t.py[i] + Math.cos(t.ang[i]) * o; t.rocks.push({ x, y, r: size, i, v: r() });
    for (let d = -3; d <= 3; d++) t.near[(i + d + t.N) % t.N] = t.rocks.length;
  }
  const N = t.N, h = rng(seed ^ 991), mod = i => (i % N + N) % N, taken = new Uint8Array(N); // hazards keep clear of the start and of each other
  t.grip = new Float32Array(N).fill(haz.rain ? .72 * .87 ** (haz.rain - 1) : 1); t.wind = new Float32Array(N); t.slim = new Float32Array(N); t.gap = new Uint8Array(N); t.ice = new Uint8Array(N); t.zones = []; t.movers = [];
  t.wet = haz.rain ? Math.min(1, .4 + haz.rain * .06) : 0; t.night = haz.night ? Math.min(1, .6 + haz.night * .04) : 0; t.range = haz.night ? Math.max(35, 75 - 4 * haz.night) : RANGE; t.gapV = haz.gap ? Math.min(190, 135 + 5 * haz.gap) : 0;
  for (let k = -6; k < 14; k++) taken[mod(t.start + k)] = 1; if (t.over) for (let k = -6; k < t.over.len + 4; k++) taken[mod(t.over.i + k)] = 1; for (let i = 0; i < N; i++) if (t.under[i] || t.up[i] > 20) taken[i] = 1; /* bridges stay clear */
  const zone = (kind, n, len, score, f) => { for (let q = 0; q < n; q++) { let b = -1, bs = -1e9; // score above 0 looks for bends, below 0 for straights
    for (let u = 0; u < 12; u++) { const i = h() * N | 0; let ok = true, c = 0; for (let k = -4; k < len + 4; k++) { const j = mod(i + k); if (taken[j] || (kind !== 'wind' && kind !== 'ice' && t.near[j])) ok = false; c += Math.abs(t.curv[j]); } if (ok && c * score > bs) { bs = c * score; b = i; } }
    if (b < 0) continue; for (let k = -4; k < len + 4; k++) taken[mod(b + k)] = 1; const side = h() < .5 ? 1 : -1; t.zones.push({ kind, i: b, len, side }); for (let k = 0; k < len; k++) f(mod(b + k), side, t.zones.length); } };
  if (haz.ice) zone('ice', Math.round(3 + .7 * haz.ice), 14, 1, (j, side, z) => { t.grip[j] *= .55 * .85 ** (haz.ice - 1); t.ice[j] = z; });
  if (haz.gap) zone('gap', 1 + Math.ceil(haz.gap / 3), 1, -1, j => t.gap[j] = 1);
  if (haz.slim) zone('slim', Math.min(14, 4 + haz.slim), 10, -1, j => t.slim[j] = half * Math.min(.72, .42 + .025 * haz.slim));
  if (haz.wind) zone('wind', 6, 16, -.3, (j, side) => t.wind[j] = side * (30 + 6 * haz.wind));
  if (haz.pull) zone('pull', 2 + Math.ceil(haz.pull / 2), 10, .4, (j, side) => t.wind[j] += side * (34 + 6 * haz.pull)); // a black hole beside the road
  if (haz.traffic) for (let q = 0, n = Math.min(10, 1 + haz.traffic); q < n; q++) t.movers.push({ s0: 20 + (q + h() * .5) / n * (N - 30), v: 45 + h() * 25, side: (h() < .5 ? -1 : 1) * half * .42, r: 8 });
  return t;
}
function mover(t, m, time) { // where slow traffic is after that many seconds
  const s = m.s0 + m.v * time / STEP, k = Math.floor(s), f = s - k, i = (t.start + k) % t.N, b = (i + 1) % t.N, a = t.ang[i];
  return { x: t.px[i] + (t.px[b] - t.px[i]) * f - Math.sin(a) * m.side, y: t.py[i] + (t.py[b] - t.py[i]) * f + Math.cos(a) * m.side, a, i, v: m.v, r: m.r };
}
const RANGE = 220;
// How far it is to the edge of the road in one direction. It walks along the car's own stretch of road, so a bridge overhead or a road below does not count.
function ray(t, x, y, a, range = RANGE, i = 0) {
  const c = Math.cos(a), s = Math.sin(a), { px, py, N, half, slim, near, rocks } = t; let d = 0, u = x - px[i], v = y - py[i], q = u * u + v * v, tries = 0;
  while (d < range && tries++ < 40) {
    const X = x + c * d, Y = y + s * d; u = X - px[i]; v = Y - py[i]; q = u * u + v * v;
    for (let on = true, dir = 1; on;) { let j = i + dir; if (j >= N) j = 0; else if (j < 0) j = N - 1; u = X - px[j]; v = Y - py[j]; const p = u * u + v * v; if (p < q) { q = p; i = j; } else if (dir === 1) { j = i > 0 ? i - 1 : N - 1; u = X - px[j]; v = Y - py[j]; if (u * u + v * v < q) dir = -1; else on = false; } else on = false; }
    let room = half - slim[i] - Math.sqrt(q); if (near[i]) { const k = rocks[near[i] - 1], e = Math.hypot(X - k.x, Y - k.y) - k.r; if (e < room) room = e; }
    if (room <= 0) return d; d += room > 2 ? room : 2;
  }
  return Math.min(d, range);
}

// ---------- Neural net ----------
// Weights are stored at full size and masked by what is unlocked, so an upgrade never erases learning.
const RAYS = [0, -.6, .6, -1.35, 1.35, -.28, .28, -.95, .95], MAXR = RAYS.length, IN = MAXR + 4, MAXH = 14; // each neuron: the beams, speed, a constant, the next bend, the next gap
const GENES = IN * MAXH + (MAXH + 1) * 2;
function newBrain(r) { const g = new Float32Array(GENES); for (let i = 0; i < GENES; i++) g[i] = gauss(r) * .5; g[GENES - 1] = .6; return g; } // last gene: a learner that likes the throttle
function think(b, net, car) { // fills car.hid and car.out from car.inp
  const { inp, hid, out } = car, H = net.hidden, R = net.rays, speed = inp[MAXR], bend = inp[MAXR + 1], jump = inp[MAXR + 2];
  for (let h = 0, o = 0; h < H; h++, o += IN) {
    let s = 0;
    for (let i = 0; i < R; i++) s += inp[i] * b[o + i];
    s += speed * b[o + MAXR] + b[o + MAXR + 1] + bend * b[o + MAXR + 2] + jump * b[o + MAXR + 3];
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

const blend = (a, b, r) => { const u = .3 + .4 * r(); return a.map((x, i) => x * u + b[i] * (1 - u)); }; // a child of two drivers
function silenceSense(b, k) { for (let h = 0; h < MAXH; h++) b[h * IN + MAXR + 2 + k] = 0; } // k: 0 bend, 1 jump
// Brains from older versions have one or two weights less for each neuron. The new ones start at zero, so the driving stays the same.
function widen(b) { const w = (b.length - (MAXH + 1) * 2) / MAXH, out = []; for (let h = 0; h < MAXH; h++) out.push(...b.slice(h * w, h * w + w), ...Array(IN - w).fill(0)); return [...out, ...b.slice(MAXH * w)]; }

// ---------- Cars ----------
function newCar(t, brain, i = t.start) {
  return { brain, x: t.px[i], y: t.py[i], a: t.ang[i], v: 0, i, prog: 0, time: 0, best: 0, lap: 0, lapAt: 0, idle: 0, edge: 0, top: 0, n: 0, gas: 0, jerk: 0, last: 0, off: 0, wait: 0, alive: true, done: false, why: '',
    chain: 0, links: 0, kind: '', w: 1, saved: 0, mark: -1, shield: 0, gold: false, pet: false, made: 0, brakes: 0, cam: 0, got: 0, shots: null, base: (i - t.start + t.N) % t.N, near: 0,
    inp: new Float32Array(MAXR + 3), hid: new Float32Array(MAXH), out: new Float32Array(2), rays: new Float32Array(MAXR) };
}
const PULL = 150, OVER = 85, LOOPED = 2.5; // LOOPED: the way through an upright loop is that much longer than it looks from above.
// how hard a slope pulls, and the speed an upright loop asks for
function drive(t, c, spec, steer, gas, grip = spec.grip) {
  c.v = clamp(c.v + (gas > 0 ? gas * spec.accel * (1 - c.v / spec.vmax) : gas * 260) * DT, 0, spec.vmax * 1.2); // a rocket can push past the top speed for a moment
  // Turning is limited by the steering lock when slow and by tyre grip when fast.
  const i0 = c.i, up = t.slope[i0]; if (up) c.v = Math.max(0, c.v - up * PULL * DT); if (t.bank[i0]) grip *= 1 + 1.4 * Math.max(-.2, t.bank[i0] * Math.sign(steer)); if (t.crest[i0]) grip *= clamp(1 + t.crest[i0] * c.v * c.v / 420, .7, 1.25); // a climb costs speed, a banked bend holds the car, and a crest makes it light
  const turn = Math.min(c.v / 26, grip / Math.max(c.v, 1));
  const q = t.over && (i0 - t.over.i + t.N) % t.N < t.over.len ? DT / LOOPED : DT; c.a += steer * turn * q;
  c.x += Math.cos(c.a) * c.v * q; c.y += Math.sin(c.a) * c.v * q;
  c.time += DT; c.n++;
  let bi = c.i, bd = 1e9;
  const px = t.px, py = t.py, N = t.N, x = c.x, y = c.y; for (let k = -3; k <= 4; k++) { let j = c.i + k; if (j < 0) j += N; else if (j >= N) j -= N; const u = x - px[j], v = y - py[j], d = u * u + v * v; if (d < bd) { bd = d; bi = j; } }
  let step = bi - c.i; if (step > N / 2) step -= N; if (step < -N / 2) step += N;
  c.i = bi; c.prog += step;
  const off = Math.sqrt(bd); c.off = off / t.half; c.edge += c.off;
  if (c.prog > c.top) { c.top = c.prog; c.idle = 0; } else c.idle += DT;
  const lap = Math.floor(c.top / N);
  if (lap > c.lap) { const lt = c.time - c.lapAt; if (!c.best || lt < c.best) c.best = lt; c.lap = lap; c.lapAt = c.time; }
  if (t.near[bi]) { const k = t.rocks[t.near[bi] - 1]; if ((k.x - x) ** 2 + (k.y - y) ** 2 < (k.r + 3) ** 2) { c.why = 'rocks'; return false; } }
  if (t.over && c.i !== i0 && (c.i - t.over.i + N) % N < t.over.len && c.v < OVER) { c.why = 'over'; return false; } // too slow for the upright loop
  if (off < t.half - 4) return true; c.why = 'edge'; return false;
}
const NONE = [];
// One tick of a car that thinks for itself. mv: where the traffic is now. False means it crashed; c.why says into what.
function sense(t, c, spec, net, mv = NONE) { // fills inp, and gives back the traffic nearby
  const N = t.N, i0 = c.i, inp = c.inp, range = t.range === RANGE || (t.lit && t.lit[i0]) ? RANGE : Math.min(RANGE, Math.max(t.range, spec.beam) + spec.lens), close = mv.length ? mv.filter(p => Math.abs(p.x - c.x) < 240 && Math.abs(p.y - c.y) < 240) : mv;
  for (let k = 0; k < net.rays; k++) {
    const a = c.a + RAYS[k]; let d = ray(t, c.x, c.y, a, range, i0);
    if (close.length) { const cs = Math.cos(a), sn = Math.sin(a); for (const p of close) { const dx = p.x - c.x, dy = p.y - c.y, al = dx * cs + dy * sn; if (al > 0 && al < d + p.r) { const o = dx * dx + dy * dy - al * al; if (o < p.r * p.r) d = Math.max(0, Math.min(d, al - Math.sqrt(p.r * p.r - o))); } } }
    c.rays[k] = d; inp[k] = d / (d + 45) * 3 - 1.5;
  }
  inp[MAXR] = c.v / 100 - 1;
  if (net.sense) { const j = i0 + 5 + (c.v / 16 | 0); inp[MAXR + 1] = clamp((t.curv[j % N] + t.curv[(j + 4) % N]) * 55, -1.5, 1.5); } else inp[MAXR + 1] = 0;
  inp[MAXR + 2] = 0; if (net.jump && t.gapV) for (let k = 0; k < 22; k++) if (t.gap[(i0 + k) % N]) { inp[MAXR + 2] = 1.5 * (1 - k / 22) + .3; break; }
  return close;
}
function driveAI(t, c, spec, net, mv = NONE) {
  const N = t.N, i0 = c.i, inp = c.inp, close = sense(t, c, spec, net, mv); think(c.brain, net, c);
  let g = t.grip[i0]; if (g < 1) g = 1 - (1 - g) * spec.slip; let steer = c.out[0], gas = c.out[1];
  if (spec.map) { const j = (i0 + 2 + (c.v / 45 | 0)) % N, want = Math.atan2(t.py[j] - c.y, t.px[j] - c.x) - c.a; steer = clamp(steer + spec.map * clamp(Math.atan2(Math.sin(want), Math.cos(want)) * 5, -1, 1), -1, 1); } // the map only leans on the wheel
  if (spec.radar && inp[MAXR + 2]) gas = Math.max(gas, spec.radar);
  if (spec.brake && c.v > 60) for (let k = 0; k < 14; k += 2) { const j = (i0 + k) % N, bend = Math.abs(t.curv[j]); if (bend < .004) continue; const safe = spec.brake * spec.grip * (1 - (1 - t.grip[j]) * spec.slip) / bend; if (c.v * c.v > safe + 320 * g * k * STEP) { gas = Math.min(gas, -.8); break; } } // the assist only ever brakes, before a bend that is too tight for this speed
  return act(t, c, spec, steer, gas, close);
}
// Moves the car, whoever holds the wheel, and says whether it is still on the road.
function act(t, c, spec, steer, gas, close) {
  const N = t.N, i0 = c.i, w = t.wind[i0] * spec.steady; let g = t.grip[i0]; if (g < 1) g = 1 - (1 - g) * spec.slip;
  if (w) { c.x -= Math.sin(t.ang[i0]) * w * DT; c.y += Math.cos(t.ang[i0]) * w * DT; }
  if (gas > .8) c.gas++; c.jerk += Math.abs(steer - c.last); c.last = steer;
  if (!drive(t, c, spec, steer, gas * g, spec.grip * (g < 1 ? g : spec.dry) * (1 + spec.wing * c.v / spec.vmax))) return false;
  if (t.slim[c.i] && c.off * t.half > t.half - 4 - t.slim[c.i]) { c.why = 'slim'; return false; }
  if (t.gapV && c.i !== i0) for (let i = i0, k = 0; i !== c.i && k < 6; k++) { i = (i + 1) % N; if (t.gap[i]) { if (c.v < t.gapV) { c.why = 'gap'; return false; } c.jumped = c.v >= t.gapV * 1.2; } }
  for (const p of close) if ((p.x - c.x) ** 2 + (p.y - c.y) ** 2 < (p.r + 3) ** 2) { c.why = 'traffic'; return false; }
  return true;
}

// ---------- Numbers ----------
const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
function short(n) { // 1234 -> 1,234 and 12345678 -> 12.3M
  if (!(n < Infinity)) return '∞'; if (n < 1e4) return n < 10 && n % 1 ? String(+n.toFixed(n < 1 ? 2 : 1)) : Math.floor(n).toLocaleString('en-US');
  let e = Math.floor(Math.log10(n) / 3 + 1e-9), v = Math.floor(n / Math.pow(10, e * 3 - 2) + 1e-6) / 100; if (v >= 1000) { v /= 1000; e++; }
  const text = v >= 100 ? String(Math.floor(v)) : v >= 10 ? String(Math.floor(v * 10) / 10) : v.toFixed(2).replace(/\.?0+$/, '');
  return text + (UNITS[e] || String.fromCharCode(97 + ((e - 12) / 26 | 0), 97 + (e - 12) % 26));
}

// ---------- What there is ----------
const METRE = .2, kmh = v => Math.round(v * METRE * 3.6); // one track unit is 20 cm, so a car is 4 m long
const PLOTS = 12, HALF = 30, MAXL = 12; // places on every lap for a stop, in driving order; half the road's width; the last hazard level
const lv = (s, k) => s.tree[k] || 0, fork = (s, k) => lv(s, k) ? s.pick[k] || 0 : -1; // fork: which side of a choice is taken, or -1
const steps = (l, every) => Math.pow(2, Math.floor(l / every));
const times = n => '×' + short(+n.toFixed(2)), pc = n => Math.round(n * 100) + '%';

const WORLDS = [ // each world pays 25 times the one before and brings its own hazard. cup: the hazard level its cup asks for
  { id: 'meadow',  name: 'Meadow',     shape: 'dunes',   haz: 'rain',    cup: 5, note: 'Soft hills and long, easy bends.' },
  { id: 'desert',  name: 'Desert',     shape: 'park',    haz: 'slim',    cup: 4, note: 'Tight turns between sandstone walls.' },
  { id: 'harbour', name: 'Harbour',    shape: 'harbour', haz: 'traffic', cup: 4, note: 'A busy road along the water.' },
  { id: 'snow',    name: 'Snowfield',  shape: 'flake',   haz: 'ice',     cup: 5, note: 'A slippery road shaped like a snowflake.' },
  { id: 'city',    name: 'Night city', shape: 'blocks',  haz: 'night',   cup: 5, note: 'Square corners in the dark.' },
  { id: 'forest',  name: 'Red forest', shape: 'snake',   haz: 'wind',    cup: 6, note: 'One long snake through windy autumn trees.' },
  { id: 'volcano', name: 'Volcano',    shape: 'crater',  haz: 'gap',     cup: 6, note: 'Around the crater, over the cracks.' },
  { id: 'moon',    name: 'Moon',       shape: 'orbit',   haz: 'rocks',   cup: 5, note: 'The longest road there is, full of rocks.' },
  { id: 'galaxy',  name: 'Galaxy',     shape: 'orbit',   haz: 'pull',    cup: 5, note: 'A road of light among the stars.' },
];
// w: how much each level adds to the road's pay
const HAZ = {
  rain:    { n: 'Rain',     w: .15, d: 'The whole road is slippery. Higher levels are wetter.' },
  slim:    { n: 'Narrows',  w: .15, d: 'The road gets narrow in places.' },
  traffic: { n: 'Traffic',  w: .225, d: 'Slow cars share the road. Touching one is a crash.' },
  ice:     { n: 'Ice',      w: .175, d: 'Patches of ice, mostly in the bends.' },
  night:   { n: 'Night',    w: .125, d: 'It is dark. Your cars see only a short way ahead.' },
  wind:    { n: 'Wind',     w: .213, d: 'Gusts push the cars sideways.' },
  gap:     { n: 'Jumps',    w: .2, d: 'Gaps in the road. A car that is too slow falls in.' },
  rocks:   { n: 'Rocks',    w: .25, d: 'Rocks lie on the road. Touching one is a crash.' },
  pull:    { n: 'Black holes', w: .25, d: 'Black holes beside the road pull the cars towards them.' },
};
// Pay is written in tickets. One ticket is what the plot is worth, times the ticket price and everything else.
const STOPS = {
  gate:   { n: 'Gate',        need: null,     d: 'Pays 2 tickets.', alt: [['Express', 'Pays 3 tickets when the car is close to top speed, else 2.'], ['Family', 'Pays 0.05 tickets more for each car still driving.']] },
  stand:  { n: 'Grandstand',  need: 'stand',  d: 'Pays 1 ticket. Both neighbours pay 100% more.', alt: [['VIP boxes', 'Both neighbours pay 150% more.'], ['Long stand', 'Two stops on each side pay 60% more.']] },
  ring:   { n: 'Ring',        need: 'ring',   d: 'Pays 1 ticket and adds 0.2 to the car\'s chain. A chain can reach ×4.', alt: [['Double ring', 'Adds 0.4 to the chain, but pays nothing.'], ['Safe ring', 'The car keeps its chain when a shield saves it.']] },
  rocket: { n: 'Rocket',      need: 'rocket', d: 'Pays 2 tickets and kicks the car forward.', alt: [['Afterburner', 'Pays 4 tickets and kicks much harder.'], ['Soft start', 'Does not kick just before a bend.']] },
  pit:    { n: 'Pit stop',    need: 'pit',    d: 'Pays 1 ticket and gives a shield against one crash.', alt: [['Spare wheels', 'A car can carry two shields.'], ['Tune-up', 'A car without a scratch gets 0.3 more chain.']] },
  arch:   { n: 'Lucky arch',  need: 'arch',   d: '1 car in 5 wins 10 tickets. The others get nothing.', alt: [['Jackpot', '1 car in 50 wins 120 tickets.'], ['Good odds', '1 car in 2 wins 4 tickets.']] },
  bell:   { n: 'Bell',        need: 'bell',   d: 'Does what the stop before it does, once more.', alt: [['Far bell', 'Repeats the stop two places back.'], ['Loud bell', 'Repeats only the pay, 50% louder.']] },
  dish:   { n: 'Data dish',   need: 'dish',   d: 'Pays 1 ticket. Learning gives 30% more ideas.', alt: [['Deep dish', 'Learning gives 60% more ideas, but it pays nothing.'], ['Live show', 'Pays 0.3 tickets more for each hazard on the road.']] },
  lamp:   { n: 'Lamp',        need: 'lamp',   d: 'Pays 1 ticket, 3 at night. Cars see well near it.', alt: [['Tall lamp', 'Lights twice as much road.'], ['Neon', 'Pays 2 tickets by day too.']] },
  magnet: { n: 'Magnet',      need: 'magnet', d: 'Pays 1 ticket. Picks up coins that crashes spilled in the quarter lap before it.', alt: [['Wide magnet', 'Reaches half a lap back.'], ['Refiner', 'Spilled coins are worth 50% more.']] },
  twin:   { n: 'Twin tunnel', need: 'twin',   d: 'Pays 1 ticket. Once a run, a changed copy of the car drives out and pays 25%.', alt: [['Bold twin', 'The copy is changed a lot and pays 40%.'], ['Loyal twin', 'The copy drives exactly like the car.']] },
  camera: { n: 'Camera',      need: 'camera', d: 'Pays 1 ticket, and 1 more for each different skill the car showed since the last camera.', alt: [['Close-up', 'The last skill counts three times.'], ['Archive', 'The car takes one skill along to the next camera.']] },
};
const ALT_AT = 10, PER_KIND = 3;
// Two stops that work together when b comes right after a.
const REACT = [
  { a: 'rocket', b: 'stand',  n: 'Big jump',     d: 'The grandstand pays 4 tickets.' },
  { a: 'lamp',   b: 'camera', n: 'Night shot',   d: 'Skills count twice at the camera.' },
  { a: 'arch',   b: 'bell',   n: 'Double luck',  d: 'When the bell loses at the arch, it tries again.' },
  { a: 'camera', b: 'gate',   n: 'Photo finish', d: 'The gate also pays what the camera paid.' },
  { a: 'pit',    b: 'rocket', n: 'Full service', d: 'The rocket pays 3 tickets, and a car can carry two shields.' },
  { a: 'ring',   b: 'twin',   n: 'Two rings',    d: 'The copy pays 50%.' },
  { a: 'bell',   b: 'stand',  n: 'Encore call',  d: 'The grandstand pays 1 ticket more, and each car fills the cheer ring a little.' },
  { a: 'lamp',   b: 'dish',   n: 'Night school', d: 'The dish gives 60% more ideas.' },
  { a: 'magnet', b: 'arch',   n: 'Treasure',     d: 'A win at the arch pays the coins just picked up 10 times.' },
  { a: 'ring',   b: 'gate',   n: 'Toll',         d: 'The gate pays 0.1 tickets more for each link in the chain, up to 2.' },
];
// What cars can do. n: name. pay: in tickets, while equipped.
const SKILLS = {
  flat:   { n: 'Flat out',     pay: 6,   d: 'Hold top speed for 1.5 seconds. Equipped, it also teaches your cars to press harder.' },
  late:   { n: 'Late brake',   pay: 2,   d: 'Brake at the last moment and make the bend.' },
  corner: { n: 'Corner speed', pay: 1.5, d: 'Take a whole bend fast.' },
  thread: { n: 'Threading',    pay: 3,   d: 'Pass a rock or a slow car very closely.' },
  clean:  { n: 'Clean lap',    pay: 5,   d: 'Drive a full lap without going near the edge.' },
  over:   { n: 'Overtake',     pay: 2,   d: 'Pass another car.' },
  rain:   { n: 'Rain hands',   pay: 1.5, d: 'Take a wet bend at the limit.' },
  ice:    { n: 'Ice dance',    pay: 4,   d: 'Cross a whole patch of ice fast.' },
  night:  { n: 'Night eyes',   pay: 1.5, d: 'Take a bend fast in the dark.' },
  air:    { n: 'Air time',     pay: 2,   d: 'Jump a gap with speed to spare.' },
};
const RANKS = [50, 1000, 10000], RANK_PAY = [1, 1, 1.5, 2], RANK_IDEAS = [10, 30, 90];
const rankOf = n => RANKS.filter(x => n >= x).length;
const COACH = { flat: 'Full throttle', smooth: 'Smooth hands', edge: 'Use the edge', tidy: 'Stay in the middle' };

// The upgrade tree. tree.js says where every upgrade stands; here are the ones that need more than one number. b: branch (D driver, R road, S show, G garage, I money, P star). cur: c coins, i ideas, s stars.
const TREE = {}, DEF = {}, node = (b, cur, id, n, p, price, max, d, fx, choice) => DEF[id] = { d, max, fx, price, ...(choice ? { fork: choice } : {}) }, grow = (id, k) => DEF[id].k = k;
const has = l => l ? 'Yours' : 'Not yet', ticket = l => (1 + l * .1) * steps(l, 25), fans = l => 2 + l * .5 * steps(l, 10);
node('I', 'c', 'tickets', 'Ticket price', null, 10, Infinity, 'Every stop pays more. Doubles at every 25th level.', l => times(ticket(l))); grow('tickets', 1.16);
node('I', 'c', 'crowd', 'Crowd', null, 60, Infinity, 'Fans pay tickets for every full lap. Doubles at every 10th level.', l => short(fans(l)) + ' tickets a lap'); grow('crowd', 1.4);
node('I', 'c', 'cars', 'More cars', 'tickets', [150, 4000, 1.5e6, 1e8, 1e10, 1e13, 1.5e16, 2e19, 8e22, 8e24, 3e28, 4e29], 12, 'Two more cars on the road. More cars also learn sooner.', l => 10 + l * 2 + ' cars');
node('I', 'c', 'land', 'More land', 'tickets', [150, 2e4, 6e5, 2e7, 2e9, 4e11, 5e14, 1e17, 1e21, 1.5e24, 2e28], PLOTS - 1, 'Opens one more plot for a stop.', l => l + 1 + (l ? ' plots' : ' plot'));
node('I', 'c', 'clock', 'Fast clock', 'cars', [3e4, 2e8, 2e13, 2e19, 8e24, 2e29], 6, 'Everything on the road happens faster.', l => times(1 + l * .5));
node('I', 'c', 'laps', 'Endurance', 'clock', [8e11, 8e23, 1.5e30], 3, 'Each run lasts one more lap.', l => l + 2 + ' laps');
node('D', 'i', 'teach', 'Teacher', null, 6, 1, 'Tap a car. Many in the next class copy it.', has);
node('D', 'i', 'hard', 'Hard spot', 'teach', 15, 1, 'Send the class to practise where most cars crash.', has);
node('D', 'i', 'skill', 'Skill slot', 'teach', 12, 5, 'Equip one more skill. Equipped skills pay each time a car shows them.', l => l + (l === 1 ? ' slot' : ' slots')); grow('skill', 3);
node('D', 'i', 'coach', 'Coaching', 'skill', 12, 4, 'Points that change how your cars like to drive.', l => (l ? 2 + l * 2 : 0) + ' points'); grow('coach', 2.2);
node('D', 'i', 'rewind', 'Rewind', 'hard', 120, 1, 'For 2 runs, each wreck tries again from 2.5 seconds earlier with a changed brain. Then it rests for 60 seconds.', has);
node('D', 'i', 'nerve', 'Nerve', 'teach', 50, 1, 'Decide how different new drivers are.', has, [['Wild', 'New drivers change a lot. Good when learning is stuck.'], ['Gentle', 'New drivers change a little. Good for polishing.']]);
node('D', 'i', 'family', 'Family book', 'coach', 100, 1, 'Save up to three champions with what they are good at.', has);
node('D', 'i', 'breed', 'Breeding', 'family', 250, 1, 'Many in the next class are a mix of two saved champions.', has);
node('D', 'i', 'home', 'Homework', 'rewind', 350, 1, 'When you come back, your cars catch up with up to 300 hidden practice drives.', has);
node('R', 'c', 'slots', 'Recipe slot', null, [5e7, 3e15, 3e23, 2e28, 2e30], 5, 'Switch on one more hazard at the same time. Every hazard raises all pay.', l => l + 1 + (l ? ' hazards' : ' hazard'));
node('R', 'c', 'wall', 'The wall', 'slots', 3e9, 1, 'Crashes at the worst corner add up to a prize for the first car that gets through.', has);
node('R', 'c', 'reroll', 'New road', 'slots', 1e14, 1, 'Ask for another road, once per road.', has);
node('R', 'c', 'luck3', 'Hat-trick', 'wall', 1e20, 1, 'Three roads in a row finished on the first run start a frenzy.', has);
node('R', 'c', 'dare', 'Pressure', 'reroll', 2e24, 1, 'Decide how fast roads get harder.', has, [['Dare', 'Hazards stay strong. More pay, more crashes.'], ['Calm', 'Hazards ease off sooner. Less pay, more finishes.']]);
node('R', 'c', 'length', 'Road length', 'dare', 6e29, 1, 'Decide how long a run is.', has, [['Sprint', 'A run is 1 lap, and everything pays ×3.'], ['Marathon', 'A run has 1 more lap.']]);
node('S', 'c', 'stand', 'Grandstand', null, 250, 1, 'A new stop. It doubles what both neighbours pay.', has);
node('S', 'c', 'frenzy', 'Frenzy', 'stand', 6e4, 1, 'Fill the cheer ring, then tap it: all pay ×3 for 8 seconds.', has);
node('S', 'c', 'ring', 'Ring', 'stand', 4e5, 1, 'A new stop. It grows the car\'s chain, so later stops pay more.', has);
node('S', 'c', 'arch', 'Lucky arch', 'ring', 3e12, 1, 'A new stop. A few cars win big.', has);
node('S', 'c', 'album', 'Rumours', 'ring', 6e15, 1, 'Shows one half of a pair of stops you have not found yet.', has);
node('S', 'c', 'mood', 'Mood', 'frenzy', 2e16, 1, 'Decide what kind of crowd you want.', has, [['Loud', 'A frenzy pays ×5, but lasts 5 seconds.'], ['Loyal', 'The cheer ring empties 70% slower.']]);
node('S', 'c', 'bell', 'Bell', 'arch', 1e19, 1, 'A new stop. It repeats the stop before it.', has);
node('S', 'c', 'magnet', 'Magnet', 'arch', 4e21, 1, 'A new stop. It picks up the coins that crashes spill.', has);
node('S', 'c', 'camera', 'Camera', 'bell', 1.5e28, 1, 'A new stop. It pays for skills.', has);
node('S', 'c', 'wave', 'Wave', 'mood', 3e28, 1, 'Starting a frenzy sets off every stop once.', has);
node('S', 'c', 'twin', 'Twin tunnel', 'camera', 5e29, 1, 'A new stop. A copy of the car drives out.', has);
node('S', 'c', 'encore', 'Encore', 'wave', 5e30, 1, 'Each finish makes a frenzy 4 seconds longer, up to 3 times.', has);
node('S', 'c', 'wreck', 'Crash show', 'twin', 5e31, 1, 'Decide what a crash means.', has, [['Fireworks', 'Crashes spill everything the car earned. A magnet can pick it all up.'], ['Safety', 'Crashes spill nothing. The finish bonus is half as big again.']]);
node('G', 'c', 'rocket', 'Rocket', null, 8e7, 1, 'A new stop. It kicks cars forward.', has);
node('G', 'c', 'pit', 'Pit stop', 'rocket', 1e11, 1, 'A new stop. It gives cars a shield.', has);
node('G', 'c', 'tyres', 'Tyres', 'rocket', 8e17, 1, 'Pick one of two sets of tyres.', has, [['Soft', '15% more grip, 7% less top speed.'], ['Studs', 'Rain and ice take 30% less grip. Dry roads give 10% less.']]);
node('G', 'c', 'dish', 'Data dish', 'pit', 8e22, 1, 'A new stop. It brings more ideas.', has);
node('G', 'c', 'lamp', 'Lamp', 'pit', 3e24, 1, 'A new stop. It lights the road and pays well at night.', has);
node('G', 'c', 'engine', 'Engine', 'tyres', 1.5e26, 1, 'Pick one of two engines.', has, [['Big', '10% more top speed.'], ['Light', '40% more acceleration.']]);
node('G', 'c', 'bumper', 'Bumper', 'engine', 2e28, 1, 'Every car survives its first crash of the run.', has);
node('G', 'c', 'roof', 'Roof', 'engine', 8e28, 1, 'Decide what goes on the roof.', has, [['Lamps', 'Cars see further at night.'], ['Wing', 'Up to 30% more grip at high speed.']]);
node('G', 'c', 'paint', 'Gold paint', 'roof', 1.5e30, 1, '1 car in 25 is golden and pays ×5.', has);
node('G', 'c', 'tow', 'Tow truck', 'bumper', 1.5e31, 1, 'Once a run, a wreck gets back on the road and drives on for half pay.', has);
node('G', 'c', 'warp', 'Warp drive', 'tow', 1e40, Infinity, 'Your cars get three times as fast, and every lap pays three times as much. At level 15 they reach the speed of light.', (l, s) => pace(s ? spec(s).vmax : 210, l)); grow('warp', 150);
node('P', 's', 'fame', 'Fame', null, 1, Infinity, 'All pay doubles, forever.', l => times(Math.pow(2, l))); grow('fame', 1.4);
node('P', 's', 'mech', 'Mechanic', 'fame', 2, 1, 'Buys ticket price and crowd for you, with up to a fifth of your coins.', has);
node('P', 's', 'mason', 'Builder', 'mech', 3, 1, 'Raises your plots for you, with up to a fifth of your coins.', has);
node('P', 's', 'trainer', 'Coach', 'mech', 4, 1, 'Practises the hard spot for you, and uses Rewind when it is ready.', has);
node('P', 's', 'start', 'Head start', 'fame', 3, 3, 'Ticket price starts higher after a rebirth.', l => 'level ' + l * 25); grow('start', 2);
node('P', 's', 'night', 'Night shift', 'start', 3, 4, 'Earn more, and for longer, while you are away.', l => pc(.5 + l * .1) + ' for ' + (4 + l * 2) + ' hours'); grow('night', 2);
node('P', 's', 'ghost', 'Ghost', 'trainer', 6, 1, 'An old champion drives along and pays ×3.', has);
node('R', 'c', 'twist', 'Twisty roads', null, 0, 8, 'New roads get one step more difficult: more hills, bridges, spirals and loops. Every step adds 12% more pay.', l => l + (l === 1 ? ' step' : ' steps'));
// Prices follow two curves: what a player has in coins and in ideas by the time a row is reached, as powers of ten. bot.js measures them.
const CURVE = { c: [1.3, 2.4, 3.8, 5.4, 7.4, 9.6, 12, 14.6, 17.4, 20.4, 23.6, 27, 31], i: [.8, 1.3, 1.8, 2.3, 2.8, 3.3, 3.8, 4.3, 4.8, 5.3, 5.8, 6.3, 6.8] };
const round2 = n => { const e = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1)); return Math.max(1, Math.round(n / e) * e); }, curveAt = (cur, p) => { const C = CURVE[cur], i = Math.min(C.length - 2, Math.floor(p)); return Math.pow(10, C[i] + (C[i + 1] - C[i]) * (p - i)); };
const reprice = () => { for (const u of UPS) { const T = TREE[u.id]; if (T.where) T.at = T.where.map(p => round2(curveAt(T.cur, p))); } };
for (const u of UPS) {
  const o = DEF[u.id] || {}, cur = u.b === 'P' ? 's' : u.b === 'D' ? 'i' : 'c', T = TREE[u.id] = { n: u.n, d: o.d, b: u.b, p: u.p, cur, max: u.max, row: u.row, col: u.col, need: u.b === 'P' ? 0 : Math.max(0, u.row - 1), fx: o.fx, ...(o.fork ? { fork: o.fork } : {}) }; // need: licences
  if (u.fx) { if (u.fx.length > 1) { T.fork = u.fx.map(x => [x.name, FX[x.key].d(x.a)]); T.d = 'Pick one of two. You can change it later.'; T.fx = has; } else { const [x] = u.fx; T.d = FX[x.key].d(x.a); T.fx = l => l ? says(x.key, x.a, l) : 'Not yet'; } }
  if (u.b === 'P') { if (u.at) T.at = u.at; else if (Array.isArray(o.price)) T.at = o.price; else { T.c = o.price; T.k = o.k || 1; } }
  else if (o.k && u.max === Infinity) { T.c = o.price; T.k = o.k; }
  else T.where = u.at || Array.from({ length: u.max }, (_, l) => u.row + .15 + u.col * .12 + l * (u.b === 'D' ? .8 : .55));
}
reprice(); TREE.skill.fx = l => l + (l === 1 ? ' slot' : ' slots');
// What the bought upgrades add up to. sum: per level, prod: per level on top of each other.
const pickOk = (s, id, side) => side < 0 || (s.pick[id] || 0) === side, sum = (s, k) => { let n = 0; for (const [id, a, side] of BY[k]) { const l = s.tree[id]; if (l && pickOk(s, id, side)) n += a * l; } return n; }, prod = (s, k) => { let n = 1; for (const [id, a, side] of BY[k]) { const l = s.tree[id]; if (l && pickOk(s, id, side)) n *= 1 + a * l; } return n; }, less = (s, k) => { let n = 1; for (const [id, a, side] of BY[k]) { const l = s.tree[id]; if (l && pickOk(s, id, side)) n *= Math.pow(1 - a, l); } return n; };
const roadLevel = s => s.allPassed ? Math.min(10, 1 + lv(s, 'twist') + Math.min(2, s.world)) : 0; // the very first road is flat and plain
const licences = s => LICENCES.filter(l => s.lic[l.id]).length, licStars = s => LICENCES.reduce((a, l) => a + (s.lic[l.id] || 0), 0), licPay = s => Math.pow(1.1 + sum(s, 'lic'), licStars(s));
const NEWSTOP = Object.keys(STOPS).filter(k => STOPS[k].need);

// ---------- The AI lab ----------
// Parts of the car's AI, bought with ideas. They stay after a rebirth. Every level raises pay and ideas; the effect in fx has an end, the levels do not.
// g: group, need: when the part turns up, and the words for it. fx takes the level the part works at.
const PARTS = {
  sim:   { n: 'Simulator',        g: 'think', c: 6,   d: 'After each run your best drivers practise on hidden roads.', fx: l => many(Math.min(8, l), 'hidden road') + ' a run', end: 8 },
  cam:   { n: 'Camera',           g: 'sense', c: 10,  d: 'Beams that feel how far the edge of the road is.', fx: l => 3 + 2 * eyes(l) + ' beams', end: 10 },
  core:  { n: 'Neuron core',      g: 'think', c: 14,  d: 'Neurons to think with. Nothing learned is lost.', fx: l => 4 + Math.min(10, l) + ' neurons', end: 10 },
  brake: { n: 'Brake assist',     g: 'reflex', c: 20, d: 'Brakes for a driver that comes at a bend too fast.', fx: l => l ? 10 * Math.min(10, l) + '% strength' : 'off', end: 10, need: s => parts(s).length >= 2, when: 'Install 2 parts first.' },
  trac:  { n: 'Traction control', g: 'reflex', c: 30, d: 'Rain and ice take less grip away.', fx: l => pc(.04 * Math.min(10, l)) + ' less slip', end: 10, need: s => !!s.haz.rain, when: 'Comes with the rain.' },
  map:   { n: 'Map chip',         g: 'sense', c: 45,  d: 'Knows the road ahead and leans on the wheel in that direction.', fx: l => l ? pc(.05 * Math.min(10, l)) + ' help with the wheel' : 'off', end: 10, need: s => parts(s).length >= 4, when: 'Install 4 parts first.' },
  vault: { n: 'Vault',            g: 'think', c: 60,  d: 'Keeps more of your best drivers from run to run.', fx: l => 5 + Math.min(5, l) + ' drivers', end: 5, need: s => parts(s).length >= 5, when: 'Install 5 parts first.' },
  memo:  { n: 'Memory',           g: 'think', c: 90,  d: 'Cars that crash remember it, go back 2.5 seconds and try something else.', fx: l => many(Math.min(10, l), 'second try').replace('trys', 'tries') + ' a run', end: 10, need: s => parts(s).length >= 6, when: 'Install 6 parts first.' },
  lens:  { n: 'Night lens',       g: 'sense', c: 90,  d: 'Your cars see further in the dark.', fx: l => '+' + Math.round(8 * Math.min(10, l) * METRE) + ' m at night', end: 10, need: s => !!s.haz.night, when: 'Comes with the night.' },
  gyro:  { n: 'Stabiliser',       g: 'reflex', c: 140, d: 'Wind and black holes push your cars less.', fx: l => pc(.05 * Math.min(10, l)) + ' less push', end: 10, need: s => !!s.haz.wind || !!s.haz.pull, when: 'Comes with the wind.' },
  radar: { n: 'Gap radar',        g: 'sense', c: 200, d: 'Your cars feel a gap in the road before they reach it, and press the gas.', fx: l => l ? pc(.4 + .06 * Math.min(10, l)) + ' gas before a gap' : 'off', end: 10, need: s => !!s.haz.gap, when: 'Comes with the jumps.' },
  cell:  { n: 'Battery',          g: 'power', c: 8,   d: 'Power for the other parts. Each one needs 1, and 2 more when overclocked.', fx: l => 3 + Math.min(30, l) + ' power', end: 30 },
};
const PART_IDS = Object.keys(PARTS), GROW = 1.13, STAGE = [1, 10, 25, 50, 75, 100, 150], METALS = ['Copper', 'Silver', 'Gold', 'Emerald', 'Ruby', 'Diamond', 'Galaxy'], FLEET = 6, LIGHT = 15;
const many = (n, w) => n + ' ' + w + (n === 1 ? '' : 's'), eyes = l => l >= 10 ? 3 : l >= 4 ? 2 : l ? 1 : 0, assist = l => l ? 1.75 - .07 * Math.min(10, l) : 0;
const parts = s => PART_IDS.filter(k => s.parts[k]), tier = l => STAGE.filter(x => l >= x).length - 1; // the material: -1 is not installed
const works = (s, id) => { const p = s.parts[id]; return p && p.on ? Math.floor(p.l * (p.oc ? 1.5 : 1)) : 0; }; // an overclocked part works as if it had half as many levels again
const power = s => ({ used: PART_IDS.reduce((a, k) => a + (k !== 'cell' && s.parts[k] && s.parts[k].on ? s.parts[k].oc ? 3 : 1 : 0), 0), of: 3 + Math.min(30, works(s, 'cell')) });
const smarts = s => PART_IDS.reduce((a, k) => a + works(s, k), 0), shine = s => PART_IDS.reduce((a, k) => a + (works(s, k) ? tier(s.parts[k].l) : 0), 0);
const labPay = s => (1 + .05 * smarts(s)) * Math.pow(1.5 + sum(s, 'matter'), shine(s)), labIdeas = s => (1 + .03 * smarts(s)) * Math.pow(1.2, shine(s)); // every new material raises pay by half
const matter = s => { let m = 0; for (let t = 1; t < STAGE.length; t++) if (PART_IDS.filter(k => s.parts[k] && s.parts[k].l >= STAGE[t]).length >= FLEET) m = t; return m; }; // the cars take a material once that many parts are made of it
const partCost = (s, id, n = 1) => { const l = s.parts[id] ? s.parts[id].l : 0; let c = 0; for (let k = 0; k < n; k++) c += Math.ceil(PARTS[id].c * less(s, 'cutpart') * Math.pow(GROW, l + k)); return c; };
const partOpen = (s, id) => !!s.parts[id] || !PARTS[id].need || PARTS[id].need(s);
const LIGHTSPEED = 1.0792528488e9; // km/h
const pace = (v, l) => { const k = kmh(v) * Math.pow(3, l); return k < LIGHTSPEED ? short(k) + ' km/h' : short(+(k / LIGHTSPEED).toFixed(1)) + ' times light speed'; }; // the speed a car shows with that many levels of warp drive
const warpOf = s => Math.min(1, lv(s, 'warp') / LIGHT), bangNeed = s => LIGHT + 2 * s.bang; // a new universe asks for that many levels of warp drive

// ---------- The driving school ----------
// Ten licences. You or the instructor shows a road, the AI studies the lap, and then it has to drive the road alone. Each licence opens one more row of the upgrade tree.
// ok: which road fits the lesson. The first seed that fits is everybody's road.
const count = (t, k) => t.pieces.filter(p => p === k).length;
const LICENCES = [
  { id: 'first',  own: 3, n: 'First drive',  shape: 'dunes',   hard: 0, d: 'An easy road. Stay on it for one lap.' },
  { id: 'bends',  own: 10, n: 'Bends',        shape: 'park',    hard: 0, d: 'Slow down before each bend, and speed up out of it.' },
  { id: 'chic',   own: 22, n: 'Chicanes',     shape: 'dunes',   hard: 1, d: 'Quick left and right turns, one after the other.', ok: t => count(t, 'chicane') === 2 && t.N < 360 },
  { id: 'wet',    own: 35, n: 'Wet roads',    shape: 'harbour', hard: 0, haz: { rain: 4 }, d: 'The road is slippery. Turn gently and brake early.' },
  { id: 'bridge', own: 50, n: 'Bridges',      shape: 'dunes',   hard: 3, d: 'The road climbs over itself. Climbing slows the car down.', ok: t => t.pieces[0] === 'bridge' && t.N < 430 && !t.over },
  { id: 'spiral', own: 65, n: 'Spirals',      shape: 'harbour', hard: 2, d: 'Hold the wheel all the way round while the road climbs.', ok: t => count(t, 'loop') > 1 && t.N < 430 },
  { id: 'night',  own: 80, n: 'Night traffic', shape: 'blocks', hard: 1, haz: { night: 5, traffic: 2 }, d: 'It is dark, and slow cars share the road.', ok: t => t.N < 400 },
  { id: 'tower',  own: 95, n: 'Tower',        shape: 'flake',   hard: 4, d: 'A spiral with two floors, then hills.', ok: t => count(t, 'tower') === 1 && t.N < 480 && !t.over },
  { id: 'loop',   own: 110, n: 'Upright loop', shape: 'snake',   hard: 4, d: 'Keep the gas down. A car that is too slow falls out of the loop.', ok: t => !!t.over && t.N < 480 },
  { id: 'master', own: 125, n: 'Master',       shape: 'orbit',   hard: 8, haz: { ice: 2, wind: 2 }, d: 'Everything at once, on a very long road.', ok: t => t.N > 560 && t.pieces.length > 4 },
];
const drills = {}, drillTrack = id => { if (drills[id]) return drills[id]; const l = LICENCES.find(l => l.id === id); let t = null; for (let k = 1; !t; k++) { const x = makeTrack(k * 101 + 7, l.shape, HALF, l.haz || {}, l.hard); if (!l.ok || l.ok(x) || k > 400) t = x; } return drills[id] = t; };
// Learning from a demonstration: the network is shown what the driver felt and what the driver did, and is nudged towards doing the same (gradient descent, with Adam).
class Study {
  constructor(brain, net, data, passes, r) { Object.assign(this, { b: Float32Array.from(brain), net, data, r, m: new Float32Array(GENES), q: new Float32Array(GENES), g: new Float32Array(GENES), t: 0, total: Math.max(1, Math.ceil(data.length / 48 * passes)) }); this.first = this.loss(); this.now = this.first; }
  run(x) { const { b, net } = this, H = net.hidden, h = this.h = this.h || new Float32Array(MAXH), o = this.o = this.o || new Float32Array(2); for (let j = 0, k = 0; j < H; j++, k += IN) { let s = 0; for (let i = 0; i < IN; i++) if (x[i]) s += x[i] * b[k + i]; h[j] = Math.tanh(s); } for (let k = 0; k < 2; k++) { const p = IN * MAXH + k * (MAXH + 1); let s = b[p + MAXH]; for (let j = 0; j < H; j++) s += h[j] * b[p + j]; o[k] = Math.tanh(s); } return o; }
  loss() { let e = 0, w = 0; for (let i = 0; i < this.data.length; i += 3) { const d = this.data[i], o = this.run(d.x); e += (o[0] - d.y[0]) ** 2 + .5 * (o[1] - d.y[1]) ** 2; w++; } return w ? e / w : 0; } // how far it is from driving like the teacher
  step(n) { // n small batches. False when it is done
    const { b, g, m, q, data, net } = this, H = net.hidden; if (!data.length) return false;
    while (n-- > 0 && this.t < this.total) {
      g.fill(0); for (let z = 0; z < 48; z++) { const d = data[this.r() * data.length | 0], o = this.run(d.x); for (let k = 0; k < 2; k++) { const e = (o[k] - d.y[k]) * (1 - o[k] * o[k] + .05) * (k ? .5 : 1) / 48, p = IN * MAXH + k * (MAXH + 1); g[p + MAXH] += e; for (let j = 0; j < H; j++) { g[p + j] += e * this.h[j]; const f = e * b[p + j] * (1 - this.h[j] * this.h[j]); if (f) for (let i = 0; i < IN; i++) if (d.x[i]) g[j * IN + i] += f * d.x[i]; } } }
      this.t++; const rate = .012 * (1 - .8 * this.t / this.total), c1 = 1 - Math.pow(.9, this.t), c2 = 1 - Math.pow(.999, this.t);
      for (let i = 0; i < GENES; i++) if (g[i] || m[i]) { m[i] = .9 * m[i] + .1 * g[i]; q[i] = .999 * q[i] + .001 * g[i] * g[i]; b[i] = clamp(b[i] - rate * (m[i] / c1) / (Math.sqrt(q[i] / c2) + 1e-8), -5, 5); }
    } return this.t < this.total;
  }
}

// Seconds a crowd needs after a frenzy before cheers count fully again.
const REST = 15;
// Cars: looks only. One is won in each cup.
const CARS = [['hatch', 'Little hatchback'], ['buggy', 'Dune buggy'], ['van', 'Ice cream van'], ['rally', 'Rally car'], ['plough', 'Snow plough'], ['taxi', 'Night taxi'], ['camper', 'Camper'], ['formula', 'Formula'], ['rover', 'Moon rover'], ['comet', 'Comet']].map(([id, name], i) => ({ id, name, need: i ? i - 1 : null }));
const RIVALS = ['Mabel', 'Otto', 'Priya'];
const built = s => s.plots.filter(Boolean), high = s => Math.max(0, ...built(s).map(p => p.l)), hazTop = s => Math.max(0, ...Object.values(s.haz).map(h => h.l)), nodes = s => Object.keys(s.tree).filter(k => lv(s, k) > 0).length;
// id, name, goal, how far along, target, icon
const TROPHIES = [
  ['first', 'First finish', 'Finish a road', s => s.allPassed, 1, 'flag'], ['ten', 'Regular', 'Finish 10 roads', s => s.allPassed, 10, 'flag'], ['hundred', 'Road scholar', 'Finish 100 roads', s => s.allPassed, 100, 'flag'], ['five', 'Well travelled', 'Finish 500 roads', s => s.allPassed, 500, 'flag'],
  ['race1', 'On the podium', 'Win the Meadow cup', s => s.cars.length - 1, 1, 'cup'], ['race5', 'Contender', 'Win 5 different cups', s => s.cars.length - 1, 5, 'cup'], ['race10', 'World champion', 'Win all 9 cups', s => s.cars.length - 1, 9, 'cup'], ['quick', 'Quick study', 'Finish a new road on its first run', s => s.quick, 1, 'brain'],
  ['streak3', 'Warmed up', 'Finish 3 roads in a row on the first run', s => s.bestStreak, 3, 'speed'], ['streak10', 'On a roll', 'Finish 10 roads in a row on the first run', s => s.bestStreak, 10, 'speed'], ['streak25', 'Unstoppable', 'Finish 25 roads in a row on the first run', s => s.bestStreak, 25, 'speed'],
  ['pop1', 'Pop', 'Catch a balloon', s => s.caught, 1, 'balloon'], ['pop20', 'Sharp eyes', 'Catch 20 balloons', s => s.caught, 20, 'balloon'],
  ['rich1', 'Funded', 'Earn 10K in total', s => s.earned, 1e4, 'coin'], ['rich2', 'Millionaire', 'Earn 1M in total', s => s.earned, 1e6, 'coin'], ['rich3', 'Tycoon', 'Earn 1B in total', s => s.earned, 1e9, 'coin'], ['rich4', 'Mogul', 'Earn 1T in total', s => s.earned, 1e12, 'coin'], ['rich5', 'Beyond counting', 'Earn 1Qa in total', s => s.earned, 1e15, 'coin'], ['rich6', 'Out of this world', 'Earn 1Sx in total', s => s.earned, 1e21, 'coin'],
  ['cheer1', 'Loud', 'Cheer 100 times', s => s.cheers, 100, 'cheer'], ['cheer2', 'Hoarse', 'Cheer 2,000 times', s => s.cheers, 2000, 'cheer'], ['fren1', 'Frenzy', 'Set off a frenzy', s => s.frenzies, 1, 'cheer'], ['fren2', 'Party animal', 'Set off 50 frenzies', s => s.frenzies, 50, 'cheer'],
  ['build1', 'Builder', 'Have 4 stops on your street', s => built(s).length, 4, 'gate'], ['build2', 'Full lap', 'Have 12 stops on your street', s => built(s).length, 12, 'gate'], ['build3', 'Skyscraper', 'Raise a plot to level 50', high, 50, 'gate'],
  ['pair1', 'Good neighbours', 'Find a pair of stops that work together', s => s.found.length, 1, 'gate'], ['pair10', 'Matchmaker', 'Find all 10 pairs', s => s.found.length, 10, 'gate'], ['skill1', 'Show-off', 'Discover 5 skills', s => Object.keys(s.skills).length, 5, 'brain'], ['skill2', 'Master class', 'Bring a skill to the top rank', s => Math.max(0, ...Object.values(s.skills).map(k => rankOf(k.n))), 3, 'brain'],
  ['haz5', 'Tough tyres', 'Reach level 5 in a hazard', hazTop, 5, 'brain'], ['haz10', 'Bring it on', 'Reach level 10 in a hazard', hazTop, 10, 'brain'],
  ['class', 'Rush hour', 'Have 30 cars on the road', s => carCount(s), 30, 'car'], ['gold1', 'Struck gold', 'See 10 golden cars', s => s.golds, 10, 'car'], ['max', 'Finished article', 'Fill an upgrade that has more than one level', s => Object.keys(s.tree).filter(k => TREE[k].max > 1 && lv(s, k) >= TREE[k].max).length, 1, 'tree'],
  ['lab1', 'Tinkerer', 'Install 3 AI parts', s => parts(s).length, 3, 'lab'], ['lab2', 'Fully fitted', 'Install all 12 AI parts', s => parts(s).length, 12, 'lab'], ['lab3', 'Red line', 'Overclock 3 parts at once', s => PART_IDS.filter(k => s.parts[k] && s.parts[k].on && s.parts[k].oc).length, 3, 'overclock'],
  ['mat2', 'Midas', 'Turn your cars gold', matter, 2, 'car'], ['mat4', 'Crown jewels', 'Turn your cars ruby', matter, 4, 'car'], ['mat6', 'Made of stars', 'Turn your cars into galaxies', matter, 6, 'galaxy'], ['warp1', 'Lift-off', 'Buy the warp drive', s => lv(s, 'warp'), 1, 'warp'], ['warp2', 'Light speed', 'Reach the speed of light', s => lv(s, 'warp'), LIGHT, 'warp'], ['bang1', 'Big Bang', 'Start a new universe', s => s.bang, 1, 'galaxy'], ['bang5', 'Multiverse', 'Start 5 new universes', s => s.bang, 5, 'galaxy'],
  ['lic1', 'Learner plates', 'Pass a licence', licences, 1, 'brain'], ['lic5', 'Good school', 'Pass 5 licences', licences, 5, 'brain'], ['lic10', 'Master instructor', 'Pass all 10 licences', licences, 10, 'brain'], ['lic30', 'Outdriven', 'Get 3 stars on every licence', licStars, 30, 'star'], ['wheel1', 'Hands on', 'Drive 10 laps yourself', s => s.laps, 10, 'wheel'], ['wheel2', 'Chauffeur', 'Drive 100 laps yourself', s => s.laps, 100, 'wheel'], ['tree50', 'Green thumb', 'Own 50 upgrades', nodes, 50, 'tree'], ['tree100', 'Deep roots', 'Own 100 upgrades', nodes, 100, 'tree'], ['tree200', 'The whole forest', 'Own 200 upgrades', nodes, 200, 'tree'],
  ['re1', 'Second life', 'Rebirth once', s => s.rebirths, 1, 'star'], ['re5', 'Old soul', 'Rebirth 5 times', s => s.rebirths, 5, 'star'], ['re20', 'Timeless', 'Rebirth 20 times', s => s.rebirths, 20, 'star'],
];
// One goal at a time. Each pays some seconds of income and, where the last number says so, ideas.
const kinds = s => new Set(built(s).map(p => p.k)).size;
const GOALS = [
  ['Put a gate on your first plot', s => built(s).length, 1, 0], ['Raise the ticket price 3 times', s => lv(s, 'tickets'), 3, 0], ['Cheer 10 times', s => s.cheers, 10, 0], ['Open a second plot', s => lv(s, 'land') + 1, 2, 0], ['Finish a road', s => s.allPassed, 1, 2], ['Take the wheel and drive one lap', s => s.lessons, 1, 3, 1], ['Pass your first licence', licences, 1, 3, 1], ['Install your first AI part', s => parts(s).length, 1, 0],
  ['Raise a plot to level 5', high, 5, 2], ['Have 14 cars on the road', s => carCount(s), 14, 2], ['Reach level 2 in the rain', s => s.haz.rain ? s.haz.rain.l : 0, 2, 3], ['Find a pair of stops that work together', s => s.found.length, 1, 0], ['Set off a frenzy', s => s.frenzies, 1, 4], ['Win the Meadow cup', s => s.cars.length - 1, 1, 8],
  ['Pass 3 licences', licences, 3, 8, 1], ['Let your AI beat your own time in a driving test', s => Object.values(s.lic).filter(n => n > 2).length, 1, 6, 1], ['Equip a skill', s => Object.values(s.skills).filter(k => k.on).length, 1, 4], ['Raise a plot to level 10', high, 10, 5], ['Have 3 different stops on your street', kinds, 3, 5], ['Catch 3 balloons', s => s.caught, 3, 5], ['Win the Desert cup', s => s.cars.length - 1, 2, 12], ['Switch on two hazards at once', s => Object.values(s.haz).filter(h => h.on).length, 2, 8],
  ['Open 6 plots', s => lv(s, 'land') + 1, 6, 10], ['Rebirth for the first time', s => s.rebirths, 1, 15], ['Reach level 100 in ticket price', s => lv(s, 'tickets'), 100, 15], ['Win the Harbour cup', s => s.cars.length - 1, 3, 20], ['Have 6 different stops on your street', kinds, 6, 25], ['Pass 6 licences', licences, 6, 30, 1], ['Reach level 6 in a hazard', hazTop, 6, 25], ['Find 5 pairs', s => s.found.length, 5, 30],
  ['Win 5 different cups', s => s.cars.length - 1, 5, 40], ['Open all 12 plots', s => lv(s, 'land') + 1, 12, 50], ['Discover 8 skills', s => Object.keys(s.skills).length, 8, 60], ['Win 7 different cups', s => s.cars.length - 1, 7, 80], ['Win 8 different cups', s => s.cars.length - 1, 8, 150], ['Reach level 10 in a hazard', hazTop, 10, 150],
  ['Pass all 10 licences', licences, 10, 200, 1], ['Win the Galaxy cup', s => s.cars.length - 1, 9, 300], ['Buy the warp drive', s => lv(s, 'warp'), 1, 500], ['Reach the speed of light', s => lv(s, 'warp'), 15, 1000], ['Start a new universe', s => s.bang, 1, 2000],
];
const goalOf = s => { // the first one that is done, or else the first that is left; s.got holds later ones already paid
  let left = -1; for (let i = s.goal; i < GOALS.length; i++) { if (s.got.includes(i)) continue; const done = GOALS[i][1](s) >= GOALS[i][2]; if (done || left < 0) left = i; if (done) break; }
  if (left >= 0) { const [text, at, target, ideas] = GOALS[left]; return { i: left, text, at: Math.min(at(s), target), target, ideas }; } const n = s.goal - GOALS.length + 1, t = 25 * n * (n + 1) + 100; return { i: s.goal, text: `Finish ${t} roads`, at: Math.min(s.allPassed, t), target: t, ideas: 20 * n }; };

// ---------- Numbers derived from a save ----------
const worldOf = s => WORLDS[s.world], carOf = s => CARS.find(c => c.id === s.car) || CARS[0];
const cutP = s => less(s, 'cutplot'), carCount = s => 10 + lv(s, 'cars') * 2, laps = s => { const n = 2 + lv(s, 'laps'), f = fork(s, 'length'); return f === 0 ? 1 : f === 1 ? n + 1 : n; };
const spec = s => { const e = fork(s, 'engine'), y = fork(s, 'tyres'), r = fork(s, 'roof'); return { vmax: 210 * prod(s, 'vmax') * [1, 1.1, 1][e + 1] * (y === 0 ? .93 : 1), accel: 158 * prod(s, 'accel') * (e === 1 ? 1.4 : 1), grip: 378 * prod(s, 'grip') * (y === 0 ? 1.15 : 1), slip: less(s, 'slip') * (y === 1 ? .7 : 1) * (1 - .04 * Math.min(10, works(s, 'trac'))), dry: y === 1 ? .9 : 1, wing: r === 1 ? .3 : 0, beam: r === 0 ? 90 : 0, lens: sum(s, 'night') + 8 * Math.min(10, works(s, 'lens')), steady: less(s, 'steady') * (1 - .05 * Math.min(10, works(s, 'gyro'))), brake: assist(works(s, 'brake')), map: .05 * Math.min(10, works(s, 'map')), radar: works(s, 'radar') ? .4 + .06 * Math.min(10, works(s, 'radar')) : 0 }; };
const net = s => ({ rays: 3 + eyes(works(s, 'cam')) * 2, hidden: 4 + Math.min(10, works(s, 'core')), sense: s.bend && works(s, 'map') > 0, jump: works(s, 'radar') > 0 }), veterans = s => Math.min(5 + Math.min(5, works(s, 'vault')) + sum(s, 'vets'), carCount(s) >> 1);
const trackSpeed = (s, thrill = 0) => (1 + lv(s, 'clock') * .5) * prod(s, 'speed') * (1 + thrill * .25) * (s.turbo > 0 ? 2 : 1);
const slots = s => 1 + lv(s, 'slots'), onNow = s => Object.keys(s.haz).filter(k => s.haz[k].on), eased = (s, k) => Math.max(1, s.haz[k].l - s.ease);
const roadPay = s => onNow(s).reduce((a, k) => a * (1 + HAZ[k].w * prod(s, 'haz') * eased(s, k)), 1) * (1 + (.12 + sum(s, 'hard')) * s.hard); // what every stop, lap and skill is multiplied by
const allPay = s => Math.pow(WORLD_PAY, s.world) * ticket(lv(s, 'tickets')) * prod(s, 'pay') * licPay(s) * (1 + sum(s, 'world') * s.top) * (1 + sum(s, 'streak') * Math.min(10, s.streak)) * Math.pow(2, lv(s, 'fame')) * labPay(s) * Math.pow(3, lv(s, 'warp')) * Math.pow(1000, s.bang) * (1 + s.tro.length * (.03 + sum(s, 'tro'))) * (s.rush > 0 ? 3 : 1); // one ticket on a plot of level 1
const STAR0 = 12; // the first star needs about 50T coins
const WORLD_PAY = 25, PLOT = [40, 3, 1.5]; // PLOT: first price, growth per plot, growth per level
const plotPay = l => (1 + .2 * (l - 1)) * steps(l, 10);
const plotCost = (s, i, n = 1) => { const l = s.plots[i] ? s.plots[i].l : 1; let c = 0; for (let k = 0; k < n; k++) c += Math.ceil(PLOT[0] * cutP(s) * Math.pow(PLOT[1], i) * Math.pow(PLOT[2], l - 1 + k)); return c; };
const priceAt = (id, l) => { const u = TREE[id]; return l >= u.max ? Infinity : u.at ? u.at[l] : Math.ceil(u.c * Math.pow(u.k, l)); };
const rebate = (s, id) => id === 'tickets' || id === 'crowd' ? less(s, 'cuttick') : 1, priceNow = (s, id, l) => Math.ceil(priceAt(id, l) * rebate(s, id)), cost = (s, id, n = 1) => { let c = 0; for (let k = 0; k < n; k++) c += priceNow(s, id, lv(s, id) + k); return c; };
const seen = (s, id) => lv(s, id) > 0 || ((!TREE[id].p || lv(s, TREE[id].p) > 0) && licences(s) >= TREE[id].need); // what can be bought, if there is money for it
const effect = (s, id, l = lv(s, id)) => TREE[id].fork && l ? TREE[id].fork[s.pick[id] || 0][0] : TREE[id].fx(l, s);
const thrillPay = thrill => 1 + thrill * .5, frenzyPay = s => (fork(s, 'mood') === 0 ? 5 : 3) + sum(s, 'fpay'), frenzyTime = s => (fork(s, 'mood') === 0 ? 5 : 8) + sum(s, 'ftime');
const cheerPay = s => (Math.max(1, .25 * lv(s, 'tickets')) + s.rate * .01) * prod(s, 'cheer');
const dishes = s => { let n = 0; s.plots.forEach((p, i) => { if (p && p.k === 'dish') n += (p.alt === 0 ? .6 : .3) + (pairsOf(s).some(q => q.id === 7 && q.j === i) ? .6 : 0); }); return 1 + n; }; // how much faster ideas come
const pairsOf = s => { const out = [], used = new Set(), had = new Set(), n = lv(s, 'land') + 1; for (let i = 0; i < PLOTS; i++) { const j = (i + 1) % PLOTS, a = s.plots[i], b = s.plots[j]; if (!a || !b || used.has(i) || used.has(j) || n < 2) continue; const id = REACT.findIndex(r => r.a === a.k && r.b === b.k); if (id < 0 || had.has(id)) continue; had.add(id); used.add(i); used.add(j); out.push({ i, j, id }); } return out; };
const rumour = s => { if (!lv(s, 'album')) return null; const id = REACT.findIndex((r, i) => !s.found.includes(i)); return id < 0 ? null : { id, a: REACT[id].a }; };
const starTotal = s => Math.floor(Math.pow(Math.max(0, Math.log10(Math.max(1, s.peak, s.run)) - STAR0), 2) / 3), starGain = s => Math.max(0, starTotal(s) - s.starGot);
const awayTerms = s => ({ share: .5 + lv(s, 'night') * .1 + sum(s, 'away'), hours: 4 + lv(s, 'night') * 2 + sum(s, 'awayh') });
const coachPoints = s => lv(s, 'coach') ? 2 + lv(s, 'coach') * 2 + sum(s, 'points') : 0;
const cupNeed = s => { const w = worldOf(s), h = s.haz[w.haz]; return { id: w.haz, l: w.cup, ok: !!h && h.l >= w.cup }; };
const cupPrize = s => Math.max(500, s.rate * 120);
const RIVAL = [.55, .59, .65, .72, .84, .9, .94, .9, .92]; // how quick the best rival of each world is
const rivalSpec = (w, i, lost = 0) => { const k = RIVAL[w] * Math.max(.5, 1 - lost * .07) * (1 - (2 - i) * .05); // after every lost cup they slow down a little, so nobody is stuck for good
  return { vmax: 210 * k, accel: 158 * k, grip: 378 * k * k }; };
const cupTrack = (s, day) => {
  if (day) { const n = +day.replace(/-/g, ''); return makeTrack(n * 104729, WORLDS[n % WORLDS.length].shape, HALF, {}, 3); } // the same road for everybody that day
  const w = worldOf(s); return makeTrack(s.seed + 1000 + s.world * 97 + s.races * 15485863, w.shape, HALF, { [w.haz]: Math.max(1, w.cup - 2) }, Math.min(5, 1 + s.world)); // another road each time, so a lost cup can be won
};

// ---------- Saves ----------
const SAVE = 7;
function newState(seed) {
  return { v: SAVE, seed, coins: 5, earned: 0, run: 0, peak: 0, rate: 0, calm: 0, ideas: 0, allIdeas: 0, star: 0, starGot: 0, tree: {}, pick: {}, off: {}, parts: {}, used: { rays: 3, hidden: 4, sense: false, jump: false }, most: { rays: 3, hidden: 4, sense: false, jump: false }, bend: false, bang: 0, plots: Array(PLOTS).fill(null), found: [], haz: {}, ease: 0, world: 0, top: 0, lost: 0, cupAt: 0, play: 0,
    skills: {}, coach: { flat: 0, smooth: 0, edge: 0, tidy: 0 }, brain: null, vets: [], family: [], past: [], trackSeed: seed + 1, hard: 0, lic: {}, lessons: 0, laps: 0, beat: 0, trackNo: 1, trackGen: 0, isPassed: false, bestTop: 0, okc: 0, rolled: false, gen: 0, passed: 0, allPassed: 0, quick: 0, streak: 0, bestStreak: 0, bestLap: 0, hist: [],
    car: 'hatch', cars: ['hatch'], cheers: 0, frenzies: 0, caught: 0, golds: 0, rush: 0, turbo: 0, rebirths: 0, goal: 0, got: [], tro: [], crashes: 0, dist: 0, races: 0, wins: 0, away: null, saved: 0, began: 0, seen: {}, daily: { day: '', best: 0, won: false, wins: 0 } };
}
// Turns whatever was stored into a safe state, or null if it cannot be one. Saves from before version 5 keep the trained AI, cars, trophies, records and stars, and start the new street.
function restore(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d) || !(d.v >= 1 && d.v <= SAVE) || !Number.isFinite(d.seed)) return null;
  const s = newState(d.seed >>> 0), obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {}, num = (x, or = 0, hi = 1e300) => Number.isFinite(x) ? clamp(x, 0, hi) : or, int = (x, hi = 1e15) => Math.floor(num(x, 0, hi)), list = x => Array.isArray(x) ? x : [], own = (o, k) => Object.prototype.hasOwnProperty.call(obj(o), k) ? o[k] : undefined;
  const mind = b => { if (!b || !b.length || b.length > GENES) return null; b = Array.from(b); if (!b.every(Number.isFinite)) return null; const w = (b.length - (MAXH + 1) * 2) / MAXH; if (w % 1 === 0 && w >= MAXR + 2 && w < IN) b = widen(b); return b.length === GENES ? b.map(x => clamp(x, -5, 5)) : null; };
  s.brain = mind(d.brain);
  for (const k of ['earned', 'dist', 'saved', 'bestLap', 'began']) s[k] = num(d[k]); for (const k of ['allPassed', 'quick', 'streak', 'bestStreak', 'caught', 'golds', 'cheers', 'frenzies', 'crashes', 'races', 'wins', 'gen', 'rebirths']) s[k] = int(d[k]);
  s.tro = [...new Set(list(d.tro))].filter(id => TROPHIES.some(t => t[0] === id));
  s.cars = CARS.filter(c => c.id === 'hatch' || list(d.cars).includes(c.id)).map(c => c.id); if (s.cars.includes(d.car)) s.car = d.car;
  const y = obj(d.daily); s.daily = { day: /^\d{4}-\d\d-\d\d$/.test(y.day) ? String(y.day) : '', best: num(y.best), won: y.won === true, wins: int(y.wins) };
  s.past = list(d.past).map(obj).map(p => ({ n: int(p.n), b: mind(p.b), rays: clamp(int(p.rays), 3, MAXR), hidden: clamp(int(p.hidden), 4, MAXH), sense: p.sense === true, jump: p.jump === true })).filter(p => p.b).slice(0, 9);
  if (d.v < 5) {
    const eyes = d.v < 3 ? int(own(d.lv, 'sensors'), 3) : int(own(d.tree, 'eyes'), 3), brain = d.v < 3 ? int(own(d.lv, 'neurons'), 5) : int(own(d.tree, 'brain'), 5), sense = d.v >= 3 && int(own(d.tree, 'sense'), 1);
    fit(s, { exam: +!!(eyes || brain || sense), brain, eyes, bend: +!!sense }); // the brain keeps the size it was trained with
    const perm = Object.values(obj(d.perm)).reduce((a, n) => a + int(n, 20) * 3, 0), had = d.v < 3 ? num(d.insight, 0, 1e4) + perm + int(d.bestLeague, 10) * 2 : Math.max(num(d.allStar), num(d.star));
    s.star = Math.min(25, Math.round(had)); s.gen = Math.max(s.gen, s.brain ? 1 : 0); s.hist = []; s.streak = 0; s.moved = 4; return s;
  }
  for (const k of ['coins', 'run', 'peak', 'rate', 'calm', 'ideas', 'allIdeas', 'play', 'cupAt']) s[k] = num(d[k]); for (const k of ['lost', 'star', 'starGot', 'passed', 'goal', 'trackGen', 'bestTop', 'okc']) s[k] = int(d[k]);
  for (const k in TREE) { const n = int(own(d.tree, k), Math.min(TREE[k].max, 9000)); if (n) s.tree[k] = n; if (TREE[k].fork && own(d.pick, k) === 1) s.pick[k] = 1; if (own(d.off, k) === 1) s.off[k] = 1; }
  list(d.plots).slice(0, lv(s, 'land') + 1).forEach((p, i) => { p = obj(p); if (Object.keys(STOPS).includes(p.k) && p.l >= 1) s.plots[i] = { k: p.k, l: Math.max(1, int(p.l, 3000)), ...(p.alt === 0 || p.alt === 1 ? { alt: p.alt } : {}) }; });
  s.found = [...new Set(list(d.found))].filter(i => Number.isInteger(i) && i >= 0 && i < REACT.length);
  s.world = int(d.world, WORLDS.length - 1); s.top = Math.max(s.world, int(d.top, WORLDS.length - 1)); s.ease = int(d.ease, MAXL - 1);
  let room = slots(s); for (const k in HAZ) { const h = own(d.haz, k); if (h && h.l >= 1) { const on = h.on === true && room-- > 0; s.haz[k] = { l: clamp(int(h.l), 1, MAXL), on, tests: list(h.tests).filter(Number.isFinite).slice(-3 - MAXL).map(x => clamp(x, 0, 1)), skips: int(h.skips, 99), n: int(h.n) }; } }
  let seats = lv(s, 'skill'); for (const k in SKILLS) { const q = own(d.skills, k); if (q) s.skills[k] = { n: int(q.n), on: q.on === true && seats-- > 0, at: int(q.at) }; }
  let left = coachPoints(s); for (const k in COACH) { s.coach[k] = Math.min(left, int(own(d.coach, k), 5)); left -= s.coach[k]; }
  if (d.v < 6) { s.goal = Math.min(s.goal, 31); /* four goals are new, and stand before the endless ones */ const o = k => int(own(d.tree, k), 8); fit(s, { exam: o('exam'), brain: Math.min(5, o('brain')), eyes: Math.min(3, o('eyes')), bend: +!!o('bend'), jump: +!!o('jump') }); }
  else {
    for (const k of PART_IDS) { const q = own(d.parts, k); if (q && q.l >= 1) s.parts[k] = { l: int(q.l, 9000), on: k === 'cell' || q.on === true, oc: k !== 'cell' && q.oc === true, ...(q.wait === true && !q.on ? { wait: true } : {}) }; } while (power(s).used > power(s).of) { const k = PART_IDS.filter(k => k !== 'cell' && s.parts[k] && s.parts[k].on).pop(); s.parts[k].on = s.parts[k].oc = false; }
    s.bend = d.bend === true; s.bang = int(d.bang, 60); const n = net(s), mark = u => ({ rays: clamp(int(u.rays), n.rays, MAXR), hidden: clamp(int(u.hidden), n.hidden, MAXH), sense: n.sense || u.sense === true, jump: n.jump || u.jump === true }); s.used = mark(obj(d.used)); s.most = most(s.used, mark(obj(d.most)));
  }
  s.hard = int(d.hard, 10); for (const l of LICENCES) { const n = int(own(d.lic, l.id), 3); if (n) s.lic[l.id] = n; } for (const k of ['lessons', 'laps', 'beat']) s[k] = int(d[k]);
  if (d.v < 7) { const up = i => GOALS.findIndex((g, j) => !g[4] && GOALS.slice(0, j).filter(x => !x[4]).length === i); s.goal = s.goal < GOALS.filter(g => !g[4]).length ? up(s.goal) : s.goal + GOALS.filter(g => g[4]).length; d = { ...d, got: list(d.got).map(up) }; } // goals marked new did not exist then
  s.vets = list(d.vets).map(obj).map(v => ({ b: mind(v.b), n: num(v.n, 0, 12), sum: Number.isFinite(v.sum) ? clamp(v.sum, -500, 500) : 0 })).filter(v => v.b).slice(0, 10);
  s.family = list(d.family).map(obj).map(f => ({ name: NAMES.includes(f.name) ? f.name : NAMES[0], b: mind(f.b), traits: Object.fromEntries(TRAITS.map(k => [k, num(own(f.traits, k), 0, 1)])), run: int(f.run) })).filter(f => f.b).slice(0, 3);
  s.got = [...new Set(list(d.got))].filter(i => Number.isInteger(i) && i > s.goal && i < GOALS.length);
  s.trackSeed = Number.isFinite(d.trackSeed) ? d.trackSeed >>> 0 : s.trackSeed; s.trackNo = Math.max(1, int(d.trackNo)); s.isPassed = d.isPassed === true; s.rolled = d.rolled === true; s.rush = num(d.rush, 0, 600); s.turbo = num(d.turbo, 0, 600);
  s.hist = list(d.hist).filter(h => h && Number.isFinite(h.p)).slice(-40).map(h => ({ p: clamp(h.p, 0, 1), done: int(h.done, 99), n: int(h.n, 99) }));
  const a = obj(d.away); s.away = num(a.got) && num(a.sec) ? { got: num(a.got), sec: num(a.sec), paid: num(a.paid) } : null;
  for (const k in obj(d.seen)) if (/^[a-z0-9]{1,16}$/.test(k)) s.seen[k] = 1; if (d.moved === 4) s.moved = 4;
  return s;
}
const most = (a, b) => ({ rays: Math.max(a.rays, b.rays), hidden: Math.max(a.hidden, b.hidden), sense: a.sense || b.sense, jump: a.jump || b.jump });
function fit(s, o) { // what the old tree held turns into lab parts that do the same or a little more
  const put = (k, l) => { if (l) s.parts[k] = { l, on: true, oc: false }; }; put('sim', o.exam); put('core', o.brain * 2); put('cam', [0, 1, 4, 10][o.eyes]); put('map', o.bend); s.bend = !!o.bend; /* brains trained with the old bend sense keep it */ put('radar', o.jump); put('cell', Math.max(0, parts(s).length - 2)); s.used = net(s); s.most = net(s);
}
const NAMES = ['Ada', 'Bruno', 'Cleo', 'Dario', 'Elsa', 'Finn', 'Greta', 'Hugo', 'Iris', 'Jonas', 'Kaya', 'Leo', 'Mina', 'Nico', 'Olga', 'Pablo'], TRAITS = ['finish', 'speed', 'flat', 'smooth', 'edge', 'tidy'];

// ---------- Hidden drives ----------
const est = v => v.sum / (v.n + 1); // a driver's average over all its runs, careful about newcomers
function note(rs) { // rs: [{v, f}] from one road. Each driver is compared with the better half of the group.
  const f = rs.map(x => x.f).sort((a, b) => b - a), k = Math.max(1, f.length >> 1); let mid = 0; for (let i = 0; i < k; i++) mid += f[i] / k;
  for (const { v, f } of rs) { v.sum += f - mid; v.n++; if (v.n > 12) { v.sum *= 12 / v.n; v.n = 12; } }
}
const now = () => typeof performance !== 'undefined' ? performance.now() : Date.now();

// ---------- The game ----------
class Game {
  constructor(state) {
    this.s = state; this.r = rng(state.seed ^ (state.gen * 2654435761) ^ 0x5bd1e995); this.events = []; this.race = null; this.thrill = this.frenzy = this.rest = this.live = this.rew = this.cool = 0; this.extra = 1; // extra: pay for speed that the screen cannot show
    this.made = this.madeFor = 0; this.queue = []; this.pool = []; this.seenBy = {}; this.rel = new Int8Array(128 * 128); this.relT = new Int8Array(128 * 16); this.mix = null;
    state.brain = state.brain ? Float32Array.from(state.brain) : null;
    this.vets = state.vets.map(v => ({ b: Float32Array.from(v.b), sum: v.sum, n: v.n })); if (!this.vets.length && state.brain) this.vets = [{ b: state.brain, sum: 0, n: 0 }]; this.champ = state.brain; this.parents = this.vets;
    if (state.moved && !state.past.length) state.past.push({ n: 0, b: Array.from(newBrain(rng(state.seed)), x => +x.toFixed(3)), rays: 3, hidden: 4, sense: false, jump: false }); // an untrained brain, to race against
    this.build(); this.spawn();
  }
  emit(type, d) { this.events.push({ type, ...d }); if (this.events.length > 400) this.events.shift(); }
  net() { return net(this.s); }
  levels() { const s = this.s, h = {}; for (const k of onNow(s)) h[k] = eased(s, k); return h; }
  build() {
    const s = this.s, t = this.track = makeTrack(s.trackSeed, worldOf(s).shape, HALF, this.levels(), s.hard); this.crashes = []; this.spill = []; this.drill = null; this.flat = 0; this.bounty = 0; this.wallPaid = false; this.spot = null;
    this.long = Math.max(1, t.N / 260); this.sights = t.pieces.length + (t.over ? 1 : 0); this.paid = roadPay(s) * this.long; /* a long road has as many stops, so each pays more */ this.recipe = onNow(s).join(); this.stops = Array.from({ length: PLOTS }, (_, j) => { const p = Math.round((j + .55) / PLOTS * t.N), ok = q => { const i = (t.start + q) % t.N; return !t.under[i] && t.up[i] < 1 && Math.abs(t.slope[i]) < .2 && !(t.over && (i - t.over.i + t.N + 2) % t.N < t.over.len + 4); }; for (let d = 0; d < t.N / 28; d++) for (const q of [p + d, p - d]) if (ok(q)) return q; return p; }); /* a stop stands on flat ground if it can */ this.at = new Int8Array(t.N).fill(-1); this.stops.forEach((p, j) => this.at[(t.start + p) % t.N] = j); this.street();
  }
  // Where plot j is: index into the track's points.
  stopAt(j) { return (this.track.start + this.stops[j]) % this.track.N; }
  pairs() { return pairsOf(this.s); }
  street() { // works out what every plot is worth after a change
    const s = this.s, t = this.track, P = s.plots; this.unit = P.map((p, i) => { if (!p) return 0; let by = 0; for (const d of [-2, -1, 1, 2]) { const q = P[(i + d + PLOTS) % PLOTS]; if (q && q.k === 'stand' && (d * d === 1 || q.alt === 1)) by += q.alt === 0 ? 1.5 : q.alt === 1 ? .6 : 1; } return plotPay(p.l) * (1 + by); });
    this.unit = this.unit.map((u, i) => u && FX[P[i].k] ? u * prod(s, P[i].k) : u); const own = P.filter(Boolean); this.mean = own.length ? own.reduce((a, p) => a + plotPay(p.l), 0) / own.length : 1; this.react = Array(PLOTS).fill(-1); this.dish = dishes(s); this.pairPay = prod(s, 'pair');
    for (const q of this.pairs()) { this.react[q.i] = this.react[q.j] = q.id; if (!s.found.includes(q.id)) { s.found.push(q.id); this.idea(5); this.emit('react', { ...q, first: true }); } }
    t.lit = null; P.forEach((p, i) => { if (p && p.k === 'lamp') { t.lit = t.lit || new Uint8Array(t.N); for (let k = -14 * (p.alt === 0 ? 2 : 1); k <= 14 * (p.alt === 0 ? 2 : 1); k++) t.lit[(this.stopAt(i) + k + t.N) % t.N] = 1; } });
  }
  newTrack() { const s = this.s; s.hard = roadLevel(s); s.trackSeed = this.r() * 2 ** 31 | 0; s.trackNo++; s.trackGen = 0; s.isPassed = false; s.rolled = false; s.bestLap = 0; s.bestTop = 0; s.okc = 0; s.hist = []; this.dirty = false; this.build(); this.spawn(); this.emit('track'); }
  // ---------- The class ----------
  amount() { return .45 * Math.sqrt(3 / net(this.s).rays); } // more inputs, gentler changes to each
  kid(big) { // a new driver: a changed copy of a good one, often a mix of two
    const s = this.s, r = this.r, P = this.parents, pick = () => P[P.length * r() ** 2 | 0].b, first = !s.allPassed; if (!P.length || r() < (first ? .08 : .03)) return newBrain(r);
    const base = this.pet && r() < .6 ? this.pet : this.mix && r() < .6 ? blend(this.mix[0], this.mix[1], r) : r() < .3 ? blend(pick(), pick(), r) : pick(); return mutate(base, r, this.amount() * Math.pow(big || this.step1(), r() * 2 - 1));
  }
  step1() { const f = fork(this.s, 'nerve'); return !this.s.allPassed || f === 0 ? 6 : f === 1 ? 2 : 3; }
  spawn() {
    const s = this.s, t = this.track, n = carCount(s) + (s.allPassed ? 0 : 3) /* a bigger class until the first finish */, vets = this.vets.slice(0, s.allPassed ? veterans(s) : 3), field = [...(this.fresh || []), ...vets]; this.fresh = null; while (field.length < n) field.push({ b: this.kid(), sum: 0, n: 0 }); this.pet = this.mix = null;
    if (this.drill && this.drill.left-- <= 0) this.drill = null; const at = this.drill ? this.drill.i : t.start, golds = (lv(s, 'paint') ? .04 : 0) + sum(s, 'gold') / 100; this.goldPay = 5 * prod(s, 'goldp'); this.chainMore = sum(s, 'chain'); this.old = new Set(vets);
    this.cars = field.map((v, i) => { const c = this.car(v.b, at); c.v5 = v; c.wait = i * .2; if (this.drill) c.v = 70; if (vets.includes(v)) c.vet = { runs: v.n, done: 0 }; if (this.r() < golds) { c.gold = true; s.golds++; } return c; });
    if (lv(s, 'ghost') && s.past.length) { const p = s.past[s.past.length - 1], c = this.car(Float32Array.from(p.b), at); c.ghost = true; c.w = 3; c.wait = field.length * .2; c.net = { rays: p.rays, hidden: p.hidden, sense: p.sense, jump: p.jump }; this.cars.push(c); }
    this.t = 0; this.limit = Infinity; this.lined = false; this.rel.fill(0); this.relT.fill(0); this.retries = 0; this.again = Math.min(10, works(s, 'memo')) + sum(s, 'retry'); if (this.rew > 0) this.rew--; this.rewOn = this.rew > 0;
  }
  car(b, at) { const c = newCar(this.track, b, at); c.clean = true; c.camSet = new Set(); if (lv(this.s, 'bumper')) c.shield = 1; return c; }
  fitness(c) { // how good a drive was: distance first, then style
    const s = this.s, whole = (c.whole || laps(s) * this.track.N), k = s.coach, top = c.mark >= 0 ? c.mark : c.top, p = Math.min(1, top / whole), n = Math.max(1, c.n), pace = c.top * STEP / Math.max(c.time, 1) / 200, edge = Math.min(1, c.edge / n), gas = c.gas / n;
    return p * 10 + (c.done && c.mark < 0 ? 3 : 0) + p * (pace * (c.done ? 2 : 1) + (1 - edge) * 2 + gas * ((s.skills.flat && s.skills.flat.on ? 8 : 0) + .8 * k.flat) + 1.6 * (k.smooth * (1 - Math.min(1, 2 * c.jerk / n)) + k.edge * edge + k.tidy * (1 - edge)));
  }
  // ---------- Pay ----------
  earn(n) { const s = this.s; if (!(n < Infinity)) n = n === Infinity ? 1e300 : 0; for (const k of ['coins', 'earned', 'run']) s[k] = Math.min(1e300, s[k] + n); if (s.run > s.peak) s.peak = s.run; }
  pay(n, x, y, big, skill) { n = Math.min(1e300, n) || 0; this.earn(n); if (!this.mine) this.made = Math.min(1e300, this.made + n); if (x !== undefined) this.emit('pay', { n, x, y, big: !!big, ...(skill ? { skill } : {}) }); }
  idea(n) { n = Math.min(1e300, n * this.dish * prod(this.s, 'idea') * labIdeas(this.s) * Math.pow(2, this.s.bang)) || 0; this.s.ideas += n; this.s.allIdeas += n; return n; }
  mult() { const s = this.s; return allPay(s) * thrillPay(this.thrill) * (this.frenzy > 0 ? frenzyPay(s) : 1) * this.extra * this.paid * (fork(s, 'length') === 0 ? 3 : 1); }
  visit(c, j, m, echo) { // a car reaches plot j. echo: the bell or the wave sets it off
    const s = this.s, p = s.plots[j]; if (!p) return; const k = p.k, a = p.alt, R = this.react[j], prev = (j + PLOTS - 1) % PLOTS, loud = echo === 'loud'; let u = 1, big = c.gold, plus = 0;
    if (!echo) { if (c.kind && c.kind !== k) { c.chain += .1; c.links++; } c.kind = k; }
    if (k === 'gate') { u = a === 0 && c.v > spec(s).vmax * .85 ? 3 : 2; if (a === 1) u += .05 * this.live; if (R === 3) plus = c.camN || 0; if (R === 9) u += Math.min(2, c.links * .1); }
    else if (k === 'stand') { if (R === 0) u = 4; if (R === 6) { u += 1; this.excite(.003); } }
    else if (k === 'ring') { if (!loud) c.chain += a === 0 ? .4 : .2; if (a === 0) u = 0; }
    else if (k === 'rocket') { u = a === 0 ? 4 : R === 4 ? 3 : 2; if (!echo) { let kick = true; if (a === 1) for (let q = 0; q < 8; q++) if (Math.abs(this.track.curv[(c.i + q) % this.track.N]) > .009) kick = false; if (kick) c.v = Math.max(c.v, Math.min(c.v * (a === 0 ? 1.4 : 1.25), spec(s).vmax * 1.15)); } }
    else if (k === 'pit') { if (!loud) { c.shield = Math.max(c.shield, Math.min(c.shield + 1, a === 0 || R === 4 ? 2 : 1)); if (a === 1 && !c.saved) c.chain += .15; } }
    else if (k === 'arch') { const [odds, win] = a === 0 ? [.02, 120] : a === 1 ? [.5, 4] : [.2, 10]; u = this.r() < odds || (echo && R === 2 && this.r() < odds) ? win : 0; if (u) { big = true; if (R === 8 && c.got) { this.pay(c.got * 9, c.x, c.y, true); c.got = 0; } } }
    else if (k === 'bell') u = 0;
    else if (k === 'dish') u = a === 0 ? 0 : a === 1 ? 1 + .3 * onNow(s).length : 1;
    else if (k === 'lamp') u = this.track.night ? 3 : a === 1 ? 2 : 1;
    else if (k === 'magnet') { if (!loud) this.collect(c, a === 0 ? .5 : .25, a === 1 ? 1.5 : 1); }
    else if (k === 'twin') { if (!echo && !c.split && !c.twin && !c.ghost && this.cars.length < 100) this.split(c, a, R === 5); }
    else if (k === 'camera') { if (!echo) { c.shots = c.camSet.size + (a === 0 && c.camSet.size ? 2 : 0); const keep = a === 1 ? [...c.camSet].pop() : null; c.camSet.clear(); if (keep) c.camSet.add(keep); } u = 1 + (c.shots || 0) * (R === 1 ? 2 : 1); }
    c.chain = Math.min(CHAIN + this.chainMore, c.chain); let n = (u * this.unit[j] + plus) * (1 + c.chain) * m; if (R >= 0) n *= this.pairPay; if (k === 'camera') c.camN = u * this.unit[j]; if (loud) n *= 1.5; if (c.gold) n *= this.goldPay; if (echo === 'wave') big = true;
    if (n) { c.made += n; this.pay(n, c.x, c.y, big); }
    if (k === 'bell' && !echo) { const q = a === 0 ? (j + PLOTS - 2) % PLOTS : prev, o = s.plots[q]; if (o && o.k !== 'bell' && o.k !== 'twin') this.visit(c, q, m, a === 1 ? 'loud' : 'bell'); }
    if (!echo) this.emit('stop', { j });
  }
  collect(c, reach, worth) { // a magnet picks up what lies on the road behind it
    const N = this.track.N; let n = 0; this.spill = this.spill.filter(p => { if ((c.i - p.i + N) % N > reach * N) return true; n += p.n; return false; }); if (!n) return; n *= worth; c.got = (c.got || 0) + n; this.pay(n, c.x, c.y, true); this.emit('pick', { n, x: c.x, y: c.y });
  }
  split(c, a, two) { // the twin tunnel
    c.split = true; const b = a === 1 ? c.brain : mutate(c.brain, this.r, this.amount() * (a === 0 ? 2 : .7)), k = Object.assign(newCar(this.track, b, c.i), { x: c.x, y: c.y, a: c.a, v: c.v, time: c.time, prog: c.prog, top: c.top, lap: c.lap, lapAt: c.time, base: c.base, chain: c.chain, links: c.links, kind: c.kind, twin: true, w: c.w * (two ? .5 : a === 0 ? .4 : .25), camSet: new Set(), wait: .25 }); this.cars.push(k);
  }
  hit(c, id) { // a car showed a skill
    const s = this.s; let q = s.skills[id]; c.did = c.did || {}; c.did[id] = 1;
    if (!q) { if (c.vet) { const by = this.seenBy[id] = this.seenBy[id] || new Set(); by.add(c); if (by.size >= Math.min(3, this.vets.length)) { q = s.skills[id] = { n: 0, on: false, at: s.gen }; if (Object.values(s.skills).filter(k => k.on).length < lv(s, 'skill')) this.equip(id); this.emit('skill', { id }); } } return; }
    const r0 = rankOf(q.n); q.n++; const r = rankOf(q.n); if (r > r0) this.emit('rank', { id, rank: r, n: this.idea(RANK_IDEAS[r - 1]) });
    if (!q.on) return; c.camSet.add(id); if (s.plots.some(p => p && p.k === 'camera' && p.alt === 1) && c.camSet.size > 1) { c.camSet.delete(id); c.camSet.add(id); } const n = SKILLS[id].pay * RANK_PAY[r] * prod(s, 'skill') * this.mean * (1 + c.chain) * this.now * c.w * (c.gold ? this.goldPay : 1); c.made += n; this.pay(n, c.x, c.y, false, id);
  }
  watch(c, sp, mv) { // spots what a car can do, from how it drives
    const t = this.track, k = c.v / sp.vmax, i = c.i, turn = Math.abs(t.curv[i]) > .009;
    if (k > .92) { c.fl = (c.fl || 0) + DT; if (c.fl > 1.5 && !c.fd) { c.fd = true; this.hit(c, 'flat'); } } else { c.fl = 0; if (k < .85) c.fd = false; }
    if (turn) { if (c.b0 === undefined) { c.b0 = c.top; c.bv = c.bn = c.bp = 0; } c.bv += k; c.bn++; if (t.wet) { const q = c.v * c.v * Math.abs(t.curv[i]) / (sp.grip * t.grip[i]); if (q > c.bp) c.bp = q; } }
    else { if (c.b0 !== undefined) { if (c.top - c.b0 >= 5) { const v = c.bv / c.bn; if (c.lateB) this.hit(c, 'late'); if (v > .75) this.hit(c, 'corner'); if (t.night && v > .65) this.hit(c, 'night'); if (t.wet && c.bp > .64) this.hit(c, 'rain'); } c.b0 = undefined; c.lateB = false; }
      if (c.out[1] < -.3 && k > .75 && !c.lateB) for (let q = 1; q <= 6; q++) if (Math.abs(t.curv[(i + q) % t.N]) > .009) { c.lateB = true; break; } }
    if (c.off > .6) c.clean = false; if (c.lap > (c.cl || 0)) { c.cl = c.lap; if (c.clean) this.hit(c, 'clean'); c.clean = true; }
    if (t.near[i]) { const q = t.rocks[t.near[i] - 1], d = Math.hypot(q.x - c.x, q.y - c.y) - q.r - 3; if (c.rk !== t.near[i]) { c.rk = t.near[i]; c.rd = 99; } if (d < c.rd) c.rd = d; } else if (c.rk) { if (c.rd < 5) this.hit(c, 'thread'); c.rk = 0; }
    if (mv.length) { let b = -1, bd = 40; for (let q = 0; q < mv.length; q++) { const p = mv[q], dx = p.x - c.x, dy = p.y - c.y; if (dx < 40 && dx > -40 && dy < 40 && dy > -40) { const d = Math.hypot(dx, dy) - p.r - 3; if (d < bd) { bd = d; b = q; } } } if (b >= 0) { if (c.tq !== b) { c.tq = b; c.td = 99; } if (bd < c.td) c.td = bd; } else if (c.tq >= 0) { const g = (i - mv[c.tq].i + t.N) % t.N; if (c.td < 5 && g < 12 && g > 0) this.hit(c, 'thread'); c.tq = -1; } }
    const z = t.ice[i]; if (z !== (c.iz || 0)) { if (c.iz && c.iv > 90 && c.top - c.i0 >= 12) this.hit(c, 'ice'); c.iz = z; c.iv = 999; c.i0 = c.top; } else if (z && c.v < c.iv) c.iv = c.v;
    if (c.jumped) { c.jumped = false; this.hit(c, 'air'); }
  }
  passing(mv) { // who overtook whom. A pair counts once a lap
    const A = this.cars, n = Math.min(128, A.length), N = this.track.N, R = this.rel;
    for (let a = 0; a < n; a++) { const c = A[a]; if (!c.alive || c.wait > 0 || c.top < N / 2 || c.twin) continue; const at = c.base + c.top;
      for (let b = 0; b < n; b++) { const o = A[b]; if (a === b || !o.alive) continue; const d = at - o.base - o.top, k = a * 128 + b; if (d <= -2) { if (R[k] <= 0 || R[k] < c.lap + 1) R[k] = -1; } else if (d >= 2 && R[k] === -1) { R[k] = Math.min(120, c.lap + 1); this.hit(c, 'over'); } }
      for (let b = 0; b < mv.length; b++) { const m = this.track.movers[b], d = at - m.s0 - m.v * this.t / STEP, k = a * 16 + b; if (d <= -2) { if (this.relT[k] <= 0 || this.relT[k] < c.lap + 1) this.relT[k] = -1; } else if (d >= 2 && this.relT[k] === -1) { this.relT[k] = Math.min(120, c.lap + 1); this.hit(c, 'over'); } } }
  }
  step() { // one tick of the track
    const s = this.s, t = this.track, sp = spec(s), nt = net(s), all = this.now = this.mult(), whole = laps(s) * t.N, mv = t.movers.length ? t.movers.map(m => mover(t, m, this.t)) : NONE; let live = 0, ranked = 0;
    for (let q = 0; q < this.cars.length; q++) {
      const c = this.cars[q]; if (!c.alive) continue; if (c.wait > 0) { c.wait -= DT; live++; ranked++; continue; } const m = all * c.w, before = c.top, lapped = c.lap;
      if ((this.rewOn || this.again > 0) && !c.twin && !c.ghost && !c.retry && c.n % 15 === 0) { const S = c.snaps = c.snaps || []; S.push({ x: c.x, y: c.y, a: c.a, v: c.v, i: c.i, prog: c.prog, time: c.time, lap: c.lap, lapAt: c.lapAt, edge: c.edge, top: c.top, n: c.n, gas: c.gas, jerk: c.jerk, chain: c.chain, links: c.links, kind: c.kind, base: c.base }); if (S.length > 5) S.shift(); }
      if (!driveAI(t, c, sp, c.net || nt, mv)) this.crash(c, all); else if (c.idle > 1.5) { c.alive = false; c.why = 'slow'; }
      if (c.alive) this.watch(c, sp, mv);
      if (c.out[1] < -.2 && c.v > 70) c.brakes++;
      if (c.top > before) {
        s.dist += (c.top - before) * STEP * METRE;
        for (let p = before + 1; p <= c.top; p++) { const i = (t.start + c.base + p) % t.N, j = this.at[i]; if (j >= 0) this.visit(c, j, m); if (i === this.goalAt && this.bounty > 0 && !c.twin) { const n = this.bounty; this.bounty = 0; this.wallPaid = true; this.pay(n, c.x, c.y, true); this.emit('wall', { n, x: c.x, y: c.y }); } }
        if (c.lap > lapped) { const n = this.lapPay(c) * m; c.made += n; this.pay(n, c.x, c.y, c.gold); }
      }
      if (c.lap * t.N >= whole) { c.done = true; c.alive = false; this.finish(c); }
      if (c.alive) { live++; if (!c.twin && !c.ghost) ranked++; }
    }
    this.t += DT; this.live = live; if ((this.ticks = (this.ticks | 0) + 1) % 10 === 0) this.passing(mv);
    if (!ranked || this.t > 45 * laps(s) * this.long || this.t > this.limit) this.endGen();
  }
  crash(c, all) {
    const s = this.s, t = this.track;
    if (c.shield || (lv(s, 'tow') && !c.towed)) {
      if (c.shield) { c.shield--; const R = s.plots.some(p => p && p.k === 'ring' && p.alt === 1); if (!R) { c.chain = 0; c.links = 0; } } else { c.towed = true; c.w *= .5; }
      if (c.mark < 0) c.mark = c.top; c.saved++; let i = c.i; if (c.why === 'gap') for (let k = 0; k < 6; k++) if (t.gap[(i + k) % t.N]) { i = (i + k + 1) % t.N; c.prog += k + 1; break; } if (t.near[i]) while (t.near[i]) { i = (i + 1) % t.N; c.prog++; }
      c.i = i; c.x = t.px[i]; c.y = t.py[i]; c.a = t.ang[i]; c.v = Math.max(60, c.v * .4); this.emit('saved', { x: c.x, y: c.y, tow: !!c.towed }); return;
    }
    c.alive = false; c.crash = true; s.crashes++; if (c.twin || c.ghost) return;
    this.crashes.push({ x: c.x, y: c.y, i: c.i, g: s.trackGen, why: c.why }); if (this.crashes.length > 90) this.crashes.shift();
    const f = fork(s, 'wreck'), n = c.made * (f === 0 ? 1 : f === 1 ? 0 : .5); if (n) { this.spill.push({ x: c.x, y: c.y, i: c.i, n }); if (this.spill.length > 60) this.spill.shift(); this.emit('spill', { x: c.x, y: c.y, n }); }
    if (this.spot && !this.wallPaid && lv(s, 'wall') && Math.min(Math.abs(c.i - this.spot.i), t.N - Math.abs(c.i - this.spot.i)) < 7) this.bounty = Math.min((s.calm || s.rate) * 10, this.bounty + (s.calm || s.rate) * .5);
    if ((this.rewOn || this.again > 0) && c.snaps && c.snaps.length) { if (!this.rewOn) this.again--; const z = c.snaps[0], k = Object.assign(this.car(mutate(c.brain, this.r, this.amount() * Math.pow(this.step1(), this.r() * 2 - 1)), z.i), z, { retry: true, shield: 0, wait: .5, clean: false }); k.v5 = { b: k.brain, sum: 0, n: 0 }; this.retries++; this.cars.push(k); this.emit('retry', { x: z.x, y: z.y }); }
  }
  lapPay(c) { const s = this.s; return (fans(lv(s, 'crowd')) * prod(s, 'fans') + sum(s, 'view') * this.sights) * (1 + c.chain) * (c.gold ? this.goldPay : 1); }
  finish(c) { // a finished run pays everything the car earned once more, times the road
    const s = this.s, f = fork(s, 'wreck'), first = !s.isPassed; if (this.limit === Infinity) this.limit = this.t * 1.6 + 1; const n = c.made * (f === 1 ? 1.5 : 1) * prod(s, 'fin'); this.pay(n, c.x, c.y, true);
    if (this.frenzy > 0 && lv(s, 'encore') && this.longer < 3) { this.longer++; this.frenzy += 4; }
    if (!first || c.twin || c.ghost) return; const tries = s.trackGen + 1; s.isPassed = true; s.passed++; s.allPassed++; if (s.gen && tries === 1) s.quick++; let got = 0;
    if (s.allPassed === 1) got = this.idea(8); else if (tries <= 3) got = this.idea(Math.max(1, onNow(s).length));
    s.streak = tries === 1 ? s.streak + 1 : 0; s.bestStreak = Math.max(s.bestStreak, s.streak); this.emit('pass', { n, ideas: got, first: s.allPassed === 1, gens: tries, streak: s.streak, x: c.x, y: c.y });
    if (tries === 1) { this.hat = (this.hat || 0) + 1; if (this.hat >= 3 && lv(s, 'luck3')) { this.hat = 0; this.start(); } } else this.hat = 0;
    if (s.allPassed >= 3 && !s.haz.rain) this.addHaz(WORLDS[0].haz); // the first two roads are dry
  }
  addHaz(id) { // a new world brings its hazard and switches it on
    const s = this.s; if (s.haz[id]) return; const on = onNow(s); if (on.length >= slots(s)) s.haz[on.sort((a, b) => s.haz[b].l - s.haz[a].l)[0]].on = false;
    s.haz[id] = { l: 1, on: true, tests: [], skips: 0, n: 0 }; this.dirty = true; this.emit('newhaz', { id });
  }
  endGen() {
    const s = this.s, t = this.track, whole = laps(s) * t.N, R = this.cars.filter(c => !c.twin && !c.ghost), rs = R.map(c => ({ v: c.v5, c, f: this.fitness(c) })).sort((a, b) => b.f - a.f), ended = c => c.done && c.mark < 0;
    const done = R.filter(c => c.done).length, far = R.reduce((a, c) => c.top > a.top ? c : a), was = s.bestTop, first = !s.allPassed; for (const c of R) if (c.vet) { c.vet.done = +ended(c); c.vet.runs++; }
    note(rs); const petted = R.find(c => c.pet), all = [...new Set([...rs.map(x => x.v), ...this.pool, ...this.vets])].sort((a, b) => est(b) - est(a)), keep = first ? 3 : veterans(s);
    this.vets = all.slice(0, keep); this.parents = all.slice(0, 5); this.pool = all.slice(keep, Math.max(8, keep + 3)); this.pet = petted ? petted.brain : null; this.champ = s.brain = this.vets[0].b;
    s.vets = this.vets.map(v => ({ b: Array.from(v.b, x => +x.toFixed(4)), sum: +v.sum.toFixed(4), n: v.n })); s.gen++; s.trackGen++; s.used = net(s); if (!s.past.length) this.keepPast(0, R[R.length - 1].brain);
    if (s.allPassed && R.length) this.idea(done / R.length * (1 + .5 * s.world)); // whoever finishes has shown the others something
    const best = Math.min(1, far.top / whole), passedBest = !this.drill && far.top > was + 8; if (!this.drill) { this.flat = passedBest ? 0 : this.flat + 1; s.bestTop = Math.max(was, Math.min(whole, far.top)); if (passedBest && !s.isPassed) this.emit('record', { p: s.bestTop / whole, x: far.x, y: far.y }); }
    if (done && !s.past.some(p => p.n)) this.keepPast(s.gen, this.champ);
    for (const c of R) if (c.done && c.best && (!s.bestLap || c.best < s.bestLap)) s.bestLap = c.best;
    s.hist.push({ p: best, done, n: R.length }); if (s.hist.length > 40) s.hist.shift(); if (!this.drill) s.okc += R.filter(c => c.vet && ended(c)).length;
    this.emit('run', { far: { p: best, x: far.x, y: far.y }, done, n: R.length, passedBest, gen: s.gen, road: s.trackGen, brakes: far.brakes });
    this.spot = this.hot(); this.goalAt = this.spot ? (this.spot.i + 8) % t.N : -1; this.lessons();
    if (this.dirty) { if (!s.isPassed) s.streak = 0; this.newTrack(); return; }
    if (s.allPassed && s.trackGen >= 3 && !this.drill) {
      if (onNow(s).length) { const [up, down] = [[6, 3], [3, 1], [9, 6]][fork(s, 'dare') + 1], e = s.ease, top = Math.max(...onNow(s).map(k => s.haz[k].l)) - 1; s.ease = clamp(s.okc >= up ? e - 1 : s.okc < down ? e + 1 : e, 0, Math.max(0, top)); if (s.ease !== e) this.emit('ease', { n: s.ease }); }
      if (!s.isPassed) s.streak = 0; this.newTrack(); return;
    }
    if (first && !s.allPassed && this.flat >= STUCK) { s.trackSeed = this.r() * 2 ** 31 | 0; s.bestTop = 0; s.trackGen = 0; s.hist = []; this.build(); this.spawn(); this.emit('track', { easier: true }); return; } // a beginner that is stuck learns more from another road
    this.spawn();
  }
  // ---------- Practice and the driving test, on roads nobody sees ----------
  lessons() {
    const s = this.s, act = onNow(s).filter(k => s.haz[k].l < MAXL), key = k => s.haz[k].l + s.haz[k].skips, id = act.length ? act.reduce((a, b) => key(a) <= key(b) ? a : b) : null, haz = id ? { [id]: s.haz[id].l } : this.levels();
    this.queue = this.queue.filter(j => j.kind !== 'exam'); const eight = [...this.vets, ...this.pool].slice(0, 8);
    if (id && s.allPassed && !this.queue.some(j => j.kind === 'test')) this.queue.unshift(this.job('test', haz, this.vets.slice(), rs => { note(rs); this.mark(id, haz[id], rs.filter(x => x.c.done).length / rs.length); }));
    if (eight.length > 1) for (let q = 0; q < Math.min(8, works(s, 'sim')) + sum(s, 'sims'); q++) this.queue.push(this.job('exam', haz, eight, note)); for (const k of ['home', 'drill']) { const i = this.queue.findIndex(j => j.kind === k); if (i >= 0) this.queue.push(...this.queue.splice(i, 1)); }
  }
  job(kind, haz, who, apply) { return { kind, haz, who, apply, seed: this.r() * 2 ** 31 | 0, shape: worldOf(this.s).shape, hard: this.s.hard, res: [], car: null, track: null }; }
  // Works through the hidden drives for about that many milliseconds. Call it every frame.
  think(ms) {
    const end = now() + ms; if (!this.queue.length) return false; const sp = spec(this.s), nt = net(this.s);
    while (this.queue.length) {
      const q = this.queue[0]; if (!q.track) { q.track = makeTrack(q.seed, q.shape, HALF, q.haz, q.hard); if (now() >= end) return true; } const t = q.track, v = q.who[q.res.length], c = q.car = q.car || Object.assign(newCar(t, v.b), { whole: 2 * t.N });
      for (let k = 0; k < 60 && c.alive; k++) { if (!driveAI(t, c, sp, nt, t.movers.length ? t.movers.map(m => mover(t, m, c.time)) : NONE) || c.idle > 1.5 || c.time > 180) c.alive = false; else if (c.lap >= (q.laps || 2)) { c.done = true; c.alive = false; } }
      if (!c.alive) { q.res.push({ v, c, f: this.fitness(c) }); q.car = null; if (q.res.length === q.who.length) { this.queue.shift(); q.apply(q.res); } }
      if (now() >= end) return this.queue.length > 0;
    }
    return false;
  }
  mark(id, l, share) { // the result of a driving test
    const s = this.s, h = s.haz[id]; if (!h || h.l !== l) return; h.tests.push(share); const need = 3 + l; if (h.tests.length > need) h.tests.shift(); h.n++; this.emit('test', { id, share, l });
    if (h.tests.length >= need && h.tests.reduce((a, b) => a + b, 0) / need >= PASS && l < MAXL) { h.l++; h.tests = []; h.skips = 0; h.n = 0; this.dirty = true; const n = this.idea(4 * h.l); this.keepPast(s.gen, this.champ); this.emit('hazard', { id, l: h.l, ideas: n }); }
    else if (h.n % 15 === 0) h.skips++;
  }
  bar(id) { const h = this.s.haz[id]; if (!h) return null; const n = h.tests.length; return { p: n ? h.tests.reduce((a, b) => a + b, 0) / n : 0, need: PASS, n, of: 3 + h.l }; }
  homework(rounds) { // catches up on practice after time away: rounds of 20 drives
    const s = this.s, act = onNow(s), id = act[rounds % act.length], who = [...new Set([...this.vets, ...this.pool])].slice(0, 8), vets = this.vets; if (rounds < 1 || !who.length) return; while (who.length < 20) who.push({ b: this.kid(), sum: 0, n: 0 });
    this.queue.push(Object.assign(this.job('home', id ? { [id]: s.haz[id].l } : {}, who, rs => { note(rs); const all = [...new Set([...this.vets, ...who])].sort((a, b) => est(b) - est(a)); this.pool = all.filter(v => !this.old.has(v)).slice(0, 5); this.homeDone = (this.homeDone || 0) + 20; if (rounds > 1) this.homework(rounds - 1); else { this.emit('home', { n: this.homeDone }); this.homeDone = 0; } }), { rounds }));
  }
  keepPast(n, b) { const s = this.s; s.past.push({ n, b: Array.from(b, x => +x.toFixed(3)), ...net(s) }); if (s.past.length > 9) s.past.splice(1, 1); }
  // ---------- Your part in the lessons ----------
  teach(c) { // half of the next class copies this car
    if (!lv(this.s, 'teach') || this.race || !this.cars.includes(c) || c.twin || c.ghost) return false; if (c.pet) { c.pet = false; return false; } for (const x of this.cars) x.pet = false; return c.pet = true;
  }
  hot() { // where most of the last cars crashed
    const s = this.s, t = this.track, last = this.crashes.filter(c => c.g >= s.trackGen - 2); if (last.length < 4) return null; let best = null, n = 0; for (const c of last) { let m = 0; for (const d of last) { const k = Math.abs(c.i - d.i); if (Math.min(k, t.N - k) < 7) m++; } if (m > n) { n = m; best = c; } } return n >= 3 ? { x: best.x, y: best.y, i: best.i, n, why: best.why } : null;
  }
  practise() { // with Rewind: wrecks try again. Without: the next 3 runs start just before the hard spot
    const s = this.s; if (this.race || !lv(s, 'hard')) return false; if (lv(s, 'rewind')) { if (this.cool > 0) return false; this.cool = 60; this.rew = 2; this.rewOn = true; return true; }
    const h = this.hot(); if (!h || this.drill) return false; this.drill = { i: (h.i - 14 + this.track.N) % this.track.N, left: 3, at: h.i }; const t = this.cars.find(c => c.pet); if (t) this.pet = t.brain; this.spawn(); return true;
  }
  restyle() { for (const v of new Set([...this.vets, ...this.pool])) if (v.n > 2) { v.sum *= 2 / v.n; v.n = 2; } } // the wishes changed, so old marks count less
  setCoach(id, n) { const s = this.s; if (!Object.keys(COACH).includes(id)) return false; n = clamp(Math.floor(n) || 0, 0, 5); const rest = Object.keys(COACH).reduce((a, k) => a + (k === id ? 0 : s.coach[k]), 0); if (n + rest > coachPoints(s)) n = coachPoints(s) - rest; if (n < 0 || n === s.coach[id]) return false; s.coach[id] = n; this.restyle(); return true; }
  equip(id) { const s = this.s, q = s.skills[id]; if (!q) return false; if (!q.on && Object.values(s.skills).filter(k => k.on).length >= lv(s, 'skill')) return false; q.on = !q.on; if (id === 'flat') this.restyle(); return true; }
  traits(e) { // measured on three hidden roads that are the same for everybody. 0 to 1 each
    if (e.traits) return e.traits; const sp = spec(this.s), nt = net(this.s), b = Float32Array.from(e.b || e), o = { finish: 0, speed: 0, flat: 0, smooth: 0, edge: 0, tidy: 0 };
    for (const [seed, shape] of [[11, 'dunes'], [12, 'park'], [13, 'harbour']]) { const t = makeTrack(seed, shape, HALF), c = newCar(t, b); while (c.lap < 2 && c.time < 90 && driveAI(t, c, sp, nt) && c.idle < 1.5); const n = c.n, edge = Math.min(1, c.edge / n); o.finish += (c.lap >= 2) / 3; o.speed += Math.min(1, c.top * STEP / Math.max(1, c.time) / 210) / 3; o.flat += c.gas / n / 3; o.smooth += (1 - Math.min(1, 2 * c.jerk / n)) / 3; o.edge += edge / 3; o.tidy += (1 - edge) / 3; }
    for (const k in o) o[k] = +clamp(o[k], 0, 1).toFixed(3); return o;
  }
  keep(i) { // saves the champion in the family book. i: the page to replace when all three are full
    const s = this.s; if (!lv(s, 'family') || !this.champ || (s.family.length >= 3 && !(i >= 0 && i < 3))) return false; const b = Array.from(this.champ, x => +x.toFixed(4)), used = s.family.map(f => f.name), e = { name: NAMES.filter(n => !used.includes(n))[s.gen % (NAMES.length - used.length)], b, traits: this.traits({ b }), run: s.gen }; if (s.family.length >= 3) s.family[i] = e; else s.family.push(e); return e;
  }
  breed(i, j) { const F = this.s.family; if (!lv(this.s, 'breed') || !F[i] || !F[j] || i === j) return false; this.mix = [Float32Array.from(F[i].b), Float32Array.from(F[j].b)]; return true; }
  // ---------- Time ----------
  tick(sec) { // real seconds, not track time
    const s = this.s; if (this.race) return;
    s.play += sec; s.rush = Math.max(0, s.rush - sec); s.turbo = Math.max(0, s.turbo - sec); if (this.cool > 0) this.cool = Math.max(0, this.cool - sec);
    if (this.frenzy > 0) { this.frenzy = Math.max(0, this.frenzy - sec); this.thrill = 1; if (!this.frenzy) { this.thrill = 0; this.rest = REST * less(s, 'rest'); this.emit('calm'); } }
    else { this.rest = Math.max(0, this.rest - sec); if (!(this.thrill >= 1 && lv(s, 'frenzy'))) this.thrill = Math.max(0, this.thrill - sec * .06 * (fork(s, 'mood') === 1 ? .3 : 1)); } // a full ring waits for your tap
    this.madeFor += sec; if (this.madeFor >= 1) { const now = Math.min(1e300, this.made / this.madeFor), k = 1 - Math.exp(-this.madeFor / 25); s.rate += (now - s.rate) * (s.rate ? k : 1);
      const plain = now / (thrillPay(this.thrill) * (this.frenzy > 0 ? frenzyPay(s) : 1) * (s.rush > 0 ? 3 : 1) * trackSpeed(s, this.thrill) / trackSpeed({ ...s, turbo: 0 })); s.calm += (plain - s.calm) * (s.calm ? 1 - Math.exp(-this.madeFor / 60) : 1); // without cheers and gifts: what the road earns alone
      this.made = this.madeFor = 0; }
    this.crewAt = (this.crewAt || 0) + sec; if (this.crewAt < .5) return; this.crewAt = 0; this.help();
    for (const [id, name, goal, at, target] of TROPHIES) if (!s.tro.includes(id) && at(s) >= target) { s.tro.push(id); this.emit('trophy', { id, name, goal }); }
  }
  help() { // the crews bought with stars
    const s = this.s, on = k => lv(s, k) && !s.off[k], floor = s.coins * .8; // each crew leaves four fifths of what is there
    if (on('mech')) for (let n = 0; n < 20; n++) { const k = cost(s, 'tickets') <= cost(s, 'crowd') ? 'tickets' : 'crowd'; if (!this.buy(k, 1, 0, floor)) break; }
    if (on('mason')) for (let n = 0; n < 20; n++) { let i = -1, c = s.coins - floor * .8; s.plots.forEach((p, j) => { if (p && plotCost(s, j) <= c) { c = plotCost(s, j); i = j; } }); if (i < 0 || !this.raise(i)) break; }
    if (on('trainer') && (this.flat > 1 || lv(s, 'rewind'))) this.practise();
  }
  auto(id) { const s = this.s; if (!['mech', 'mason', 'trainer'].includes(id) || !lv(s, id)) return false; if (s.off[id]) delete s.off[id]; else s.off[id] = 1; return !s.off[id]; }
  excite(n) { if (this.frenzy > 0) return; this.thrill = Math.min(1, this.thrill + n * prod(this.s, 'fill') * (this.rest > 0 ? .15 : 1)); }
  cheer(auto) { // auto: a held button. Pays a little and fills the ring
    const s = this.s; if (this.race) return 0; const n = cheerPay(s) * (auto ? .4 : 1); this.earn(n); s.cheers++; this.excite(auto ? .03 : .07); return n;
  }
  fire() { if (this.race || !lv(this.s, 'frenzy') || this.thrill < 1 || this.frenzy > 0) return false; this.start(); return true; }
  start() { const s = this.s; this.frenzy = frenzyTime(s); this.thrill = 1; this.longer = 0; s.frenzies++; this.emit('frenzy'); if (lv(s, 'wave')) { const c = this.cars.filter(c => c.alive && !(c.wait > 0)).sort((a, b) => b.top - a.top)[0]; if (c) { const m = this.mult() * c.w; for (let j = 0; j < PLOTS; j++) if (s.plots[j]) { this.visit(c, j, m, 'wave'); this.emit('stop', { j, wave: true }); } } } }
  // ---------- What the player does ----------
  buy(id, n = 1, side, cap = 0) { // returns how many levels were bought
    const s = this.s, u = TREE[id], purse = { c: 'coins', i: 'ideas', s: 'star' }[u && u.cur]; let k = 0; if (!u || !seen(s, id)) return 0;
    while (k < n) { const c = priceNow(s, id, lv(s, id)); if (cap && s[purse] - c < cap) break; if (!(s[purse] >= c)) break; s[purse] -= c; s.tree[id] = lv(s, id) + 1; k++; } if (!k) return 0; if (u.fork) s.pick[id] = side ? 1 : 0;
    if (id === 'start') s.tree.tickets = Math.max(lv(s, 'tickets'), 25 * lv(s, 'start')); this.street(); this.emit('buy', { id, n: k }); return k;
  }
  // ---------- The AI lab ----------
  grown() { // a part the class has not driven with starts silent, so nobody forgets how to drive. The family book keeps its own mark, because nobody in it trains on
    const s = this.s, n = net(s), all = new Set([...this.vets, ...this.pool, ...this.parents].map(v => v.b)); this.cars.forEach(c => { if (!c.net) all.add(c.brain); }); for (const q of this.queue) for (const v of q.who) all.add(v.b); if (this.champ) all.add(this.champ);
    for (const [set, u] of [[all, s.used], [[...s.family.map(f => f.b), ...(this.mix || [])], s.most]]) for (const b of set) { if (n.hidden > u.hidden) silence(b, u.hidden, n.hidden); if (n.rays > u.rays) silenceRays(b, u.rays, n.rays); if (n.sense && !u.sense) silenceSense(b, 0); if (n.jump && !u.jump) silenceSense(b, 1); }
    s.used = most(s.used, n); s.most = most(s.most, n);
  }
  improve(id, n = 1) { // installs a part or raises its level. Returns how many levels were bought
    const s = this.s, u = PARTS[id]; let k = 0; if (!u || !Object.keys(PARTS).includes(id) || !partOpen(s, id)) return 0; const was = s.parts[id] ? tier(s.parts[id].l) : -1, m = matter(s);
    while (k < n) { const c = partCost(s, id); if (!(s.ideas >= c)) break; s.ideas -= c; if (s.parts[id]) s.parts[id].l++; else { const p = power(s); const on = id === 'cell' || p.used < p.of; s.parts[id] = { l: 1, on, oc: false, ...(on ? {} : { wait: true }) }; } k++; } if (!k) return 0;
    if (id === 'cell') for (const j of PART_IDS) { const p = s.parts[j], w = power(s); if (p && p.wait && w.used < w.of) { p.on = true; delete p.wait; this.emit('plugged', { id: j }); } } this.grown();
    const t = tier(s.parts[id].l); if (was >= 0 && t > was) this.emit('metal', { id, t }); if (matter(s) > m) this.emit('fleet', { t: matter(s) }); return k;
  }
  plug(id) { const s = this.s, p = s.parts[id], w = power(s); if (!p || id === 'cell' || (!p.on && w.used >= w.of)) return false; p.on = !p.on; p.oc = false; delete p.wait; this.grown(); return true; }
  overclock(id) { const s = this.s, p = s.parts[id], w = power(s); if (!p || id === 'cell' || !p.on || (!p.oc && w.used + 2 > w.of)) return false; p.oc = !p.oc; this.grown(); return true; }
  choose(id, side) { if (fork(this.s, id) < 0) return false; this.s.pick[id] = side ? 1 : 0; this.street(); return true; }
  place(i, k) { // free, as often as you like. The plot keeps its level
    const s = this.s, P = s.plots, old = P[i], q = STOPS[k]; if (!q || !(i >= 0 && i <= lv(s, 'land')) || (q.need && !lv(s, q.need)) || (old && old.k === k) || P.filter(p => p && p.k === k).length >= (k === 'twin' ? 1 : PER_KIND)) return false;
    P[i] = { k, l: old ? old.l : 1 }; this.street(); this.emit('built', { i }); return true;
  }
  raise(i, n = 1) { const s = this.s, p = s.plots[i]; let k = 0; if (!p) return 0; while (k < n) { const c = plotCost(s, i); if (!(s.coins >= c)) break; s.coins -= c; p.l++; k++; if (p.l % 10 === 0) this.emit('star', { i }); } if (k) this.street(); return k; }
  special(i, side) { const p = this.s.plots[i]; if (!p || p.l < ALT_AT) return false; p.alt = side ? 1 : 0; this.street(); return true; }
  swap(i, j) { const P = this.s.plots, a = P[i], b = P[j]; if (!a || !b || i === j) return false; P[i] = { ...b, l: a.l }; P[j] = { ...a, l: b.l }; for (const q of [i, j]) { if (P[q].l < ALT_AT) delete P[q].alt; } this.street(); return true; }
  toggle(id) { const s = this.s, h = s.haz[id]; if (!h || (!h.on && onNow(s).length >= slots(s))) return false; h.on = !h.on; this.dirty = onNow(s).join() !== this.recipe; return true; } // the next run starts on a new road
  reroll() { const s = this.s; if (!lv(s, 'reroll') || s.rolled || this.race || !s.allPassed) return false; s.streak = 0; this.newTrack(); s.rolled = true; return true; }
  goal() { const s = this.s, g = goalOf(s); if (g.at < g.target) return null; let n = Math.max(10, Math.min(s.rate * 45, g.i < 3 ? 10 * (g.i + 1) : Infinity)); const k = prod(s, 'goal'), ideas = this.idea(g.ideas * k); n *= k; this.earn(n); s.got.push(g.i); while (s.got.includes(s.goal)) { s.got.splice(s.got.indexOf(s.goal), 1); s.goal++; } return { n, ideas }; }
  balloon() {
    const s = this.s, x = this.r(), more = prod(s, 'ball'); s.caught++;
    if (x < .35) { const n = Math.max(40, s.rate * 20) * more; this.earn(n); return { kind: 'cash', n }; }
    if (x < .55) return { kind: 'ideas', n: this.idea((2 + s.top) * more) };
    const kind = x < .8 ? 'rush' : 'turbo', n = Math.round(25 * Math.sqrt(more)); s[kind] = Math.min(600, s[kind] + n); return { kind, n };
  }
  travel(w) { const s = this.s; if (w === s.world || !(w >= 0 && w <= s.top) || this.race) return false; s.world = w; s.streak = 0; s.lost = 0; this.addHaz(WORLDS[w].haz); this.newTrack(); this.emit('world', { w }); return true; }
  drive(id) { if (!this.s.cars.includes(id)) return false; this.s.car = id; return true; }
  addAway(sec) { const s = this.s, w = awayTerms(s), paid = Math.min(sec, w.hours * 3600), got = Math.floor((s.calm || s.rate) * paid * w.share); if (lv(s, 'home') && sec >= 60 && s.allPassed && !this.queue.some(j => j.kind === 'home')) this.homework(Math.min(15, Math.ceil(sec / 120))); if (got < 1) return null; const a = s.away || { got: 0, sec: 0, paid: 0 }; return s.away = { got: a.got + got, sec: a.sec + sec, paid: a.paid + paid }; }
  collectAway() { const a = this.s.away; if (!a) return 0; this.s.away = null; this.earn(a.got); return a.got; }
  rebirth() { // coins, ticket price, crowd and plot levels go. Everything else stays
    const s = this.s; if (this.race) return 0; this.collectAway(); const gain = starGain(s); if (gain < 1) return 0; s.star += gain; s.starGot += gain; s.rebirths++; this.wipe(); return gain;
  }
  bigBang() { // a rebirth that also takes the warp drive, for a universe where everything pays a thousand times as much
    const s = this.s; if (this.race || lv(s, 'warp') < bangNeed(s)) return false; this.collectAway(); const gain = starGain(s); s.star += gain; s.starGot += gain; s.bang++; delete s.tree.warp; this.wipe(); this.emit('bang', { n: s.bang }); return gain || true;
  }
  wipe() {
    const s = this.s; Object.assign(s, { coins: 5, run: 0, rate: 0, calm: 0, rush: 0, turbo: 0 }); delete s.tree.crowd; s.tree.tickets = 25 * lv(s, 'start'); if (!s.tree.tickets) delete s.tree.tickets; s.plots = s.plots.map(p => p && { k: p.k, l: 1 });
    this.thrill = this.frenzy = this.rest = this.made = this.madeFor = 0; this.keepPast(s.gen, this.champ); this.newTrack();
  }
  // ---------- Cup races: a road the AI has not trained on ----------
  startRace(day) { // day: 'YYYY-MM-DD' for the daily race
    const s = this.s; if (!this.champ || this.race || (!day && !cupNeed(s).ok)) return false; this.line(day); return true;
  }
  line(day) { // the cars on the grid
    const s = this.s, t = cupTrack(s, day), w = day ? Math.min(WORLDS.length - 1, s.top) : s.world, rivals = RIVALS.map((name, i) => ({ name, spec: rivalSpec(w, i, day ? 0 : s.lost), car: newCar(t, null) }));
    this.race = { track: t, day: day || null, world: day ? +day.replace(/-/g, '') % WORLDS.length : s.world, cars: [...rivals, { name: 'You', you: true, spec: spec(s), car: newCar(t, this.champ), crashes: 0, wait: 0 }], time: 0, over: false, prize: 0, push: 1, pushing: 0 };
    // Grid from the front: Priya, you, Otto, Mabel, a car length apart on alternate sides.
    this.race.cars.forEach((e, i) => { const c = e.car, back = [3, 2, 0, 1][i] * 2, side = (back % 4 ? 1 : -1) * t.half * .42, j = (t.start - back + t.N) % t.N; c.i = j; c.prog = -back; c.a = t.ang[j]; c.x = t.px[j] - Math.sin(c.a) * side; c.y = t.py[j] + Math.cos(c.a) * side; });
  }
  // Drives the coming cup in its head, without boosts: seconds behind the quickest rival (below 0 is ahead), or null if the AI would not finish.
  forecast() {
    const s = this.s; if (!this.champ || this.race) return null; const key = [s.gen, s.races, s.world, s.lost, JSON.stringify(spec(s)), JSON.stringify(net(s))].join(); if (this.dry && this.dry.key === key) return this.dry.gap;
    this.line(); const R = this.race; R.dry = true; try { while (!R.over) this.stepRace(); } finally { this.race = null; }
    this.dry = { key, gap: R.cars[3].finish ? R.cars[3].finish - Math.min(...R.cars.slice(0, 3).map(e => e.finish || 1e9)) : null }; return this.dry.gap;
  }
  // Today's AI against copies of itself from earlier, on a road none of them has seen.
  startShow() {
    const s = this.s; if (!this.champ || this.race || !s.past.length) return false; const n = s.past.length, some = [...new Set([0, n >> 1, n - 1])].map(i => s.past[i]), t = makeTrack(s.seed + s.races * 7907 + s.gen, worldOf(s).shape, HALF, this.levels(), s.hard);
    const cars = some.map(p => ({ name: p.n ? 'Run ' + short(p.n) : 'First run', spec: spec(s), net: { rays: p.rays, hidden: p.hidden, sense: p.sense, jump: p.jump }, car: newCar(t, Float32Array.from(p.b)), crashes: 0, wait: 0 }));
    this.race = { track: t, show: true, day: null, world: s.world, cars: [...cars, { name: 'Today', you: true, spec: spec(s), net: net(s), car: newCar(t, this.champ), crashes: 0, wait: 0 }], time: 0, over: false, prize: 0, push: 0, pushing: 0 };
    this.race.cars.forEach((e, i) => { const c = e.car, o = (i - (cars.length) / 2) * 9; c.x -= Math.sin(c.a) * o; c.y += Math.cos(c.a) * o; }); return true;
  }
  push() { const R = this.race; if (!R || R.over || R.push < .25 || R.pushing > 0) return false; R.push -= .25; R.pushing = 1.6; return true; } // your part in a race: four bursts of extra power
  stepRace() {
    const R = this.race, t = R.track, s = this.s, nt = net(s); if (R.over) return; if (R.lesson) return this.stepLesson(); const mv = t.movers.length ? t.movers.map(m => mover(t, m, R.time)) : NONE; R.time += DT; R.pushing = Math.max(0, R.pushing - DT);
    for (const e of R.cars) {
      const c = e.car; if (c.done) continue;
      if (e.wait > 0) { e.wait -= DT; c.time += DT; if (e.wait <= 0) c.v = e.spec.vmax * .35; continue; } // rolling restart
      if (e.you || e.net) {
        const sp = e.you && R.pushing > 0 ? { ...e.spec, vmax: e.spec.vmax * 1.12, accel: e.spec.accel * 1.8, grip: e.spec.grip * 1.35 } : e.spec;
        if (!driveAI(t, c, sp, e.net || nt, mv) || c.idle > 2.5) { if (!R.dry) this.emit('off', { x: c.x, y: c.y }); marshal(t, e); }
      } else rival(t, c, e.spec);
      if (c.lap >= RACE_LAPS) { c.done = true; e.finish = c.time; }
    }
    const you = R.cars.find(e => e.you); if (R.show) { if (you.finish || R.time > 100) { R.over = true; R.order = [...R.cars].sort((a, b) => (a.finish || 1e9) - (b.finish || 1e9) || b.car.top - a.car.top); R.place = R.order.indexOf(you) + 1; R.crashes = you.crashes; } return; }
    if (!R.closes && R.cars.slice(0, 3).every(e => e.finish)) R.closes = R.time + 5; // seconds left for you to finish
    if (you.finish || R.time > 400 || R.time >= R.closes) {
      R.over = true; R.order = [...R.cars].sort((a, b) => (a.finish || 1e9) - (b.finish || 1e9) || (a.finish ? 0 : b.car.top - a.car.top) || !!b.you - !!a.you); // ties go to you
      R.place = R.order.indexOf(you) + 1; R.crashes = you.crashes; R.won = R.place === 1; if (R.dry) return; s.races++; if (R.won) s.wins++; if (!R.day) s.lost = R.won ? 0 : s.lost + 1;
      if (R.day) {
        if (s.daily.day !== R.day) Object.assign(s.daily, { day: R.day, best: 0, won: false }); const D = s.daily; if (you.finish && (!D.best || you.finish < D.best)) D.best = you.finish;
        if (R.won && !D.won) { D.won = true; D.wins++; R.prize = cupPrize(s); R.star = 1; s.star++; this.earn(R.prize); } return;
      }
      if (R.won) {
        const car = CARS[s.world + 1]; R.first = !s.cars.includes(car.id) || (s.world === s.top && s.top < WORLDS.length - 1);
        if (R.first) { R.prize = cupPrize(s); if (!s.cars.includes(car.id)) { s.cars.push(car.id); R.car = car.id; } if (s.world === s.top && s.top < WORLDS.length - 1) R.opens = ++s.top; } else if (s.play >= s.cupAt) R.prize = s.rate * 12;
        if (R.prize) { s.cupAt = s.play + 300; this.earn(R.prize); }
      }
    }
  }
  endRace() { this.race = null; this.mine = false; }
  // ---------- Lessons: somebody drives, the AI learns from it, and then it drives alone ----------
  nextLicence() { return LICENCES.find(l => !this.s.lic[l.id]) || null; }
  canLearn(id) { const l = this.nextLicence(); return !this.race && !!this.vets.length && (!id || !!this.s.lic[id] || (!!l && l.id === id && nodes(this.s) >= l.own)); } // own: a licence waits until that many upgrades are yours
  // id: a licence, or null for the road outside. by: 'you', 'coach' (the instructor drives), or 'test' (nobody shows anything, the AI goes at once)
  startLesson(id, by = 'you') {
    const s = this.s; if (!this.canLearn(id) || (by === 'test' && !(this.ready = this.ready || {})[id])) return false; const t = id ? drillTrack(id) : this.track, e = { name: by === 'coach' ? 'Instructor' : 'You', you: true, spec: spec(s), car: id ? newCar(t, null) : this.car(null, t.start), crashes: 0, wait: 0 };
    this.race = { lesson: true, id: id || null, by, phase: by === 'test' ? 'exam' : 'show', track: t, world: id ? Math.max(0, LICENCES.findIndex(l => l.id === id)) % WORLDS.length : s.world, cars: by === 'test' ? [] : [e], me: e, time: 0, over: false, line: [], path: [], wheel: [0, 0], made: 0, push: 0, pushing: 0, tries: 3 + sum(s, 'exam') }; if (by === 'test') this.exam(this.ready[id]); return true;
  }
  // What the AI is shown: how the road felt at every place of the lap, also from a little beside the line, and what brings a car onto the line that was driven. So it learns the line and the speed, not every twitch of the hands.
  lapNotes(R) {
    const t = R.track, L = R.line, out = [], sp = R.me.spec, r = this.r;
    for (let q = 0; q < L.length; q++) {
      const A = L[q], mv = t.movers.length ? t.movers.map(m => mover(t, m, A.time)) : NONE;
      for (let k = 0; k < 3; k++) {
        const o = k ? (r() * 2 - 1) * t.half * .55 : 0, p = { x: A.x - Math.sin(A.a) * o, y: A.y + Math.cos(A.a) * o, a: A.a + (k ? (r() * 2 - 1) * .35 : 0), v: A.v * (k ? .8 + .4 * r() : 1), i: A.i, inp: new Float32Array(MAXR + 3), rays: new Float32Array(MAXR) };
        if (k && Math.hypot(p.x - t.px[p.i], p.y - t.py[p.i]) > t.half - 8) continue; sense(t, p, sp, FULL, mv); let y;
        { const reach = 18 + p.v * .22; let j = q, d = 0; while (j < L.length - 1 && !L[j + 1].cut && d < reach) { d += Math.hypot(L[j + 1].x - L[j].x, L[j + 1].y - L[j].y); j++; } if (d < reach * .7) continue; const B = L[j], want = Math.atan2(B.y - p.y, B.x - p.x) - p.a; y = [clamp(Math.atan2(Math.sin(want), Math.cos(want)) * 4.5, -1, 1), clamp((B.v + 8 - p.v) / 22, -1, 1)]; }
        const x = new Float32Array(IN); for (let i = 0; i < R.net.rays; i++) x[i] = p.inp[i]; x[MAXR] = p.inp[MAXR]; x[MAXR + 1] = 1; if (R.net.sense) x[MAXR + 2] = p.inp[MAXR + 1]; if (R.net.jump) x[MAXR + 3] = p.inp[MAXR + 2]; out.push({ x, y });
      }
    } return out;
  }
  stepLesson() {
    const R = this.race, t = R.track, s = this.s, mv = t.movers.length ? t.movers.map(m => mover(t, m, R.time)) : NONE; R.net = R.net || net(s);
    if (R.phase === 'show') {
      const e = R.me, c = e.car; R.time += DT; if (e.wait > 0) { e.wait -= DT; c.time += DT; return; }
      const close = sense(t, c, e.spec, FULL, mv), before = c.top; if (R.by === 'coach') R.wheel = guide(t, c, e.spec); c.out[0] = R.wheel[0]; c.out[1] = R.wheel[1]; if (c.n % 3 === 0 && c.v > 25) { R.line.push({ x: c.x, y: c.y, a: c.a, v: c.v, i: c.i, time: R.time, cut: R.cut }); R.cut = false; }
      if (!act(t, c, e.spec, R.wheel[0], R.wheel[1], close)) { this.emit('off', { x: c.x, y: c.y, why: c.why }); R.line.length = Math.max(0, R.line.length - 8); R.cut = true; marshal(t, e); } // the AI is not shown the last second before a crash
      if (c.n % 5 === 0) R.path.push([c.x, c.y, c.a, c.i, R.time]);
      if (!R.id && R.by === 'you' && c.top > before) { this.mine = true; const m = this.mult() * carCount(s) * prod(s, 'wheel') * (1 + .2 * licences(s)); for (let p = before + 1; p <= c.top; p++) { const j = this.at[(t.start + p) % t.N]; if (j >= 0) this.visit(c, j, m); } this.mine = false; }
      if (c.lap >= 1) { c.done = true; e.finish = c.lapAt; s.laps += R.by === 'you' ? 1 : 0; if (!R.id && c.made) { this.earn(c.made); R.made = c.made * 2; } this.study(R); }
    } else if (R.phase === 'study') {
      const more = R.study.step(Math.max(2, R.study.total / 60 | 0)); R.time += DT; if (R.study.t % 4 < 2) R.study.now = R.study.loss(); if (R.study.t > R.study.total * .6 && !R.half) R.half = Float32Array.from(R.study.b); if (!more) { R.study.now = R.study.loss(); this.exam([R.study.b, R.half || R.study.b, blend(this.champ || R.study.b, R.study.b, () => 0)]); }
    } else {
      R.time += DT; let live = 0; for (const e of R.cars) { const c = e.car; if (e.ghost) { while (e.at < R.path.length - 1 && R.path[e.at][4] < R.time) e.at++; const p = R.path[e.at]; if (p) [c.x, c.y, c.a, c.i] = p; c.v = 100; if (R.me.finish && R.time > R.me.finish) c.done = true; continue; } if (!c.alive || c.done) continue; if (e.wait > 0) { e.wait -= DT; live++; continue; } if (!driveAI(t, c, e.spec, R.net, mv) || c.idle > 2.5) { c.alive = false; this.emit('off', { x: c.x, y: c.y, why: c.idle > 2.5 ? 'slow' : c.why }); } else if (c.lap >= 1) { c.done = true; e.finish = c.lapAt; } else live++; }
      if (!live || R.time > 120) this.judge(R);
    }
  }
  study(R) { R.phase = 'study'; R.crashes = R.me.crashes; const old = R.id ? (this.notes = this.notes || {})[R.id] || [] : []; R.data = old.concat(this.lapNotes(R)).slice(-5000); if (R.id) this.notes[R.id] = R.data; R.study = new Study(this.champ || this.vets[0].b, R.net, R.data, LESSON + sum(this.s, 'study'), this.r); }
  exam(brains) {
    const R = this.race, s = this.s, t = R.track; R.phase = 'exam'; R.net = net(s); R.time = 0; const list = brains.slice(); while (list.length < R.tries) list.push(mutate(list[0], this.r, .06)); R.brains = list.slice(0, R.tries);
    R.cars = R.brains.map((b, i) => ({ name: 'Try ' + (i + 1), ai: true, spec: spec(s), car: newCar(t, b), crashes: 0, wait: i * .25 })); if (R.path.length) R.cars.push({ name: R.me.name, ghost: true, at: 0, spec: spec(s), car: newCar(t, null), crashes: 0, wait: 0 });
  }
  judge(R) {
    const s = this.s, ai = R.cars.filter(e => e.ai), done = ai.filter(e => e.finish), quick = Math.min(...done.map(e => e.finish)); R.over = true; R.passed = done.length > 0; R.done = done.length; R.quick = done.length ? quick : 0; R.far = Math.max(...ai.map(e => Math.min(1, e.car.top / R.track.N))); s.lessons++;
    R.like = R.study ? clamp(1 - Math.sqrt(R.study.now / Math.max(1e-6, R.study.first)), 0, 1) : 0; // how much closer it came to driving like the teacher
    const best = ai.slice().sort((a, b) => (a.finish || 1e9) - (b.finish || 1e9) || b.car.top - a.car.top).map(e => ({ b: e.car.brain, sum: 0, n: 0 })); this.fresh = best.slice(0, 3);
    if (R.id) { R.stars = !done.length ? 0 : 1 + (done.length === ai.length ? 1 : 0) + (R.by === 'you' && quick < R.me.finish ? 1 : 0); if (R.stars === 2 && done.length < ai.length) R.stars = 2; const was = s.lic[R.id] || 0; if (R.stars === 3) s.beat++; if (R.stars > was) { s.lic[R.id] = R.stars; R.got = this.idea((R.stars - was) * 4 * (1 + LICENCES.findIndex(l => l.id === R.id))); R.first = !was; this.emit('licence', { id: R.id, stars: R.stars, first: !was }); } (this.ready = this.ready || {})[R.id] = best.map(v => v.b); }
    else R.got = this.idea(1 + done.length + s.world);
  }
  practiseFor(id) { // twenty drivers train on the road of a licence while the game goes on, five rounds
    const b = (this.ready || {})[id]; if (!b || this.queue.some(j => j.kind === 'drill')) return false; const round = (n, from) => { const who = from.map(b => ({ b, sum: 0, n: 0 })); while (who.length < 20) who.push({ b: mutate(from[this.r() ** 2 * from.length | 0], this.r, this.amount() * Math.pow(3, this.r() * 2 - 1.4)), sum: 0, n: 0 });
      const j = this.job('drill', {}, who, rs => { const best = rs.slice().sort((x, y) => y.c.top - x.c.top || x.c.time - y.c.time); this.ready[id] = best.slice(0, 5).map(x => x.v.b); if (n < PRACTICE) round(n + 1, this.ready[id]); else this.emit('drilled', { id, share: rs.filter(x => x.c.done).length / rs.length, far: Math.min(1, best[0].c.top / j.track.N / 1) }); }); j.track = drillTrack(id); j.laps = 1; j.id = id; j.round = n; this.queue.push(j); }; round(1, b); return true;
  }
  practice() { const j = this.queue.find(j => j.kind === 'drill'); return j ? { id: j.id, p: (j.round - 1 + j.res.length / j.who.length) / PRACTICE } : null; }
}
function marshal(t, e) { // puts a crashed car back on the road, past what it hit
  const c = e.car; e.crashes++; e.wait = 1; let i = c.i, k = 0; const bad = j => t.near[j % t.N] || t.gap[j % t.N] || t.gap[(j + 1) % t.N] || (t.over && (j - t.over.i + t.N) % t.N < t.over.len); while (k < 30 && bad(i)) { i = (i + 1) % t.N; k++; } c.i = i; c.prog += k; c.x = t.px[i]; c.y = t.py[i]; c.a = t.ang[i]; c.v = 0; c.idle = 0; c.alive = true;
}
const FULL = { rays: MAXR, hidden: MAXH, sense: true, jump: true }, LESSON = 60, PRACTICE = 5; // passes over the lap, and rounds of practice
const CHAIN = 3, PASS = .6, STUCK = 4; // the driving test, and runs without progress before a beginner gets another road
function guide(t, c, sp) { // follows the centre line and brakes for corners. It feels the ground, but nothing gets in its way
  const N = t.N, g = t.grip[c.i]; let lim = sp.vmax;
  for (let k = 0; k < 24; k += 2) { const j = (c.i + k) % N, corner = Math.sqrt(sp.grip * t.grip[j] * .8 / Math.max(Math.abs(t.curv[j]), 1e-4)); lim = Math.min(lim, Math.sqrt(corner * corner + 2 * 200 * g * k * STEP * .8)); }
  const j = (c.i + 2 + (c.v / 45 | 0)) % N, want = Math.atan2(t.py[j] - c.y, t.px[j] - c.x) - c.a;
  return [clamp(Math.atan2(Math.sin(want), Math.cos(want)) * 5, -1, 1), clamp((lim - c.v) / 10, -1, 1)];
}
function rival(t, c, sp) { const g = t.grip[c.i], [steer, gas] = guide(t, c, sp); drive(t, c, sp, steer, g * gas, sp.grip * g); }
root.LD = { ROWS: UPS, FX, CURVE, reprice, prod, sum, less, roadLevel, LICENCES, licences, licStars, licPay, drillTrack, Study, nodes, sense, act, guide, newBrain, FULL, OVER, DT, STEP, W, H, RACE_LAPS, RAYS, MAXR, IN, MAXH, GENES, METRE, SAVE, PLOTS, HALF, MAXL, WORLDS, HAZ, STOPS, ALT_AT, PER_KIND, REACT, SKILLS, RANKS, COACH, TREE, NEWSTOP, CARS, RIVALS, TROPHIES, GOALS, REST, TRAITS, PLOT, PARTS, PART_IDS, STAGE, METALS, FLEET, LIGHT, Game, rng, clamp, makeTrack, mover, newCar, drive, driveAI, rival, newState, restore, short, kmh,
  rankPay: r => RANK_PAY[r], lv, fork, seen, cost, effect, ticket, fans, carOf, worldOf, carCount, laps, spec, net, trackSpeed, parts, tier, works, power, smarts, shine, labPay, labIdeas, matter, partCost, partOpen, pace, warpOf, bangNeed, veterans, slots, onNow, eased, roadPay, allPay, plotPay, plotCost, thrillPay, frenzyPay, frenzyTime, cheerPay, dishes, pairsOf, rumour, rankOf, starTotal, starGain, awayTerms, coachPoints, cupNeed, cupPrize, cupTrack, rivalSpec, goalOf };
root.LD.Game.L = root.LD; // so that Game.L.mover works too
if (typeof module !== 'undefined') module.exports = root.LD;
})(typeof self !== 'undefined' ? self : globalThis);

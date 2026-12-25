// The world on screen: a soft paper diorama, baked once per track, with cars, buildings and people on top.
// Ground points are turned by cam.c/cam.s, squashed by TILT; height moves them straight up the screen.
const Scene = (() => {
'use strict';
const TAU = Math.PI * 2, TILT = .62, FONT = 'Archivo, Arial, sans-serif', clamp = LD.clamp;
const PAPER = '#f7f5f1', INK = '#3a3936', ACCENT = '#c96f4a', GILT = '#dcb255';
const cv = document.createElement('canvas'), g = cv.getContext('2d', { alpha: false }), bg = document.createElement('canvas');
cv.id = 'cv'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'The road seen from above, with every car on it');
cv.style.cssText = 'display:block;width:100%;height:100%';

// ---------- Colours ----------
// dusk: everything built is mixed a little towards this, so that it sits in the light of its world.
const LAND = [
  { ground: '#cbd3b3', soft: '#d2d9bc', deep: '#bdc8a4', road: '#eee7d8', kerb: '#faf5ea', wall: '#c6bda4', mark: '#d3c9b2', stripe: '#dd9f82', shadow: '#5b664a', water: '#a5c9c9', ink: '#3f4a36', dusk: ['#cbd3b3', .04], quiet: '#f6f2e8', folk: ['#d08a6c', '#7f9fb0', '#e0bd72', '#f4efe4', '#a48bb0'] },
  { ground: '#ead5b2', soft: '#f1e0c3', deep: '#dfc59c', road: '#cfb08a', kerb: '#f4e6cb', wall: '#b8946c', mark: '#e3caa6', stripe: '#c27a58', shadow: '#8a6340', water: '#8fbdb7', ink: '#5a4230', dusk: ['#ead5b2', .06], quiet: '#f8ecd6', folk: ['#c4704f', '#6f98a0', '#f5ead4', '#8d9a68', '#a5647a'] },
  { ground: '#e6dcc6', soft: '#eee6d4', deep: '#d6cdb0', road: '#b4babb', kerb: '#f6f1e6', wall: '#93999a', mark: '#d3d7d5', stripe: '#5f97a3', shadow: '#5d6a68', water: '#86b9c3', ink: '#33505a', dusk: ['#e6dcc6', .03], quiet: '#f5f2ea', folk: ['#d2745c', '#4f889b', '#ecc66f', '#faf6ec', '#6fa38f'] },
  { ground: '#e4ebf0', soft: '#eef3f6', deep: '#d3dee7', road: '#b9c7d4', kerb: '#f8fafb', wall: '#93a6b8', mark: '#d9e2ea', stripe: '#c98a86', shadow: '#6f88a3', water: '#bcd6e2', ink: '#3f5468', dusk: ['#dbe6ee', .06], quiet: '#f3f6f8', folk: ['#c9695a', '#4f7c98', '#e0ae58', '#7b8f6a', '#9a7199'] },
  { ground: '#3e4555', soft: '#454d5e', deep: '#373d4c', road: '#5d6577', kerb: '#8f97a8', wall: '#4b5263', mark: '#8d95a7', stripe: '#c98ba6', shadow: '#1d212c', water: '#4c6478', ink: '#e9e5dc', dusk: ['#4a5470', .24], quiet: '#a9b0c0', dark: true, folk: ['#c08a9c', '#7fa8b4', '#cfae74', '#a9afbd', '#8f86b4'] },
  { ground: '#cfa67a', soft: '#d6b087', deep: '#bf9269', road: '#ecdcc2', kerb: '#f8eedb', wall: '#b28c67', mark: '#d6bf9d', stripe: '#a9563f', shadow: '#6b3f2c', water: '#8fb1b0', ink: '#532f22', dusk: ['#cfa67a', .05], quiet: '#f6ead6', folk: ['#5f7f86', '#e8cf9a', '#7b8a5f', '#f5ecdb', '#8a5a72'] },
  { ground: '#5b514d', soft: '#645955', deep: '#4e4542', road: '#887b74', kerb: '#b0a298', wall: '#5f5450', mark: '#a99c93', stripe: '#cf7b52', shadow: '#28201f', water: '#e08a56', ink: '#f2e8de', dusk: ['#6b5852', .16], quiet: '#c9beb4', dark: true, folk: ['#d08a62', '#8fa3a6', '#dcc08a', '#c5b9ae', '#a87f88'] },
  { ground: '#bdbcba', soft: '#c7c6c3', deep: '#abaaaa', road: '#8b8d96', kerb: '#dedcd8', wall: '#777983', mark: '#adafb6', stripe: '#c78f67', shadow: '#4d4e59', water: '#2a2d39', ink: '#33343c', dusk: ['#a9a9b2', .06], quiet: '#e6e4e0', folk: ['#f0ede6', '#c98262', '#8aa6b8', '#d9d6cf', '#d8b56a'] },
];
let C = LAND[0], dusk = 1;
const memo = new Map(), rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
function blend(a, b, t) {
  const id = a + b + t; let v = memo.get(id); if (v) return v;
  const p = rgb(a), q = rgb(b); v = '#' + p.map((x, i) => Math.round(x + (q[i] - x) * t).toString(16).padStart(2, '0')).join('');
  if (memo.size > 9000) memo.clear(); memo.set(id, v); return v;
}
// k > 0 is towards the light, k < 0 towards the shade. Steps of .02 keep the memo small.
function tone(col, k) { k = Math.round(k * 50) / 50; const v = k > 0 ? blend(col, '#fffaf0', Math.min(k, 1)) : k < 0 ? blend(col, '#38304a', Math.min(-k, 1)) : col; return dusk ? blend(v, C.dusk[0], C.dusk[1] * dusk) : v; }
const rgba = (col, a) => `rgba(${rgb(col).join()},${a})`;

// ---------- Projection and solids ----------
const X = (x, y, c) => c.x + (x * c.c - y * c.s) * c.z, Y = (x, y, h, c) => c.y + ((x * c.s + y * c.c) * TILT - h) * c.z;
const ground = (q, c, r) => q.setTransform(r * c.z * c.c, r * c.z * TILT * c.s, -r * c.z * c.s, r * c.z * TILT * c.c, r * c.x, r * c.y);
const flat = (q, r) => q.setTransform(r, 0, 0, r, 0, 0);
const at = (t, i, off) => { i = (i % t.N + t.N) % t.N; const a = t.ang[i]; return [t.px[i] - Math.sin(a) * off, t.py[i] + Math.cos(a) * off]; };
const frame = (x, y, a) => ({ x, y, a, k: Math.cos(a), s: Math.sin(a) }), spot = (f, l, w) => [f.x + f.k * l - f.s * w, f.y + f.s * l + f.k * w];
const level = (c, x, y, a) => frame(x, y, a - Math.atan2(c.s, c.c)); // a frame turned as seen on screen, whatever way the camera looks
const P = (c, f, l, w, h) => { const p = spot(f, l, w); return [X(p[0], p[1], c), Y(p[0], p[1], h, c)]; };
function poly(q, p, fill, edge) { q.beginPath(); for (const m of p) q.lineTo(m[0], m[1]); q.closePath(); q.fillStyle = fill; q.fill(); if (edge) { q.strokeStyle = fill; q.lineWidth = edge; q.stroke(); } }
const faces = (a, b, d) => (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) > 0; // does this side look at us?
// A convex solid between two outlines (world points, clockwise). Returns the sides that show, for windows and doors.
function solid(q, c, bot, top, h0, h1, col, lid) {
  const A = bot.map(p => [X(p[0], p[1], c), Y(p[0], p[1], h0, c)]), B = top.map(p => [X(p[0], p[1], c), Y(p[0], p[1], h1, c)]), out = [], e = c.z * .7; q.lineJoin = 'round';
  for (let i = 0; i < A.length; i++) {
    const j = (i + 1) % A.length; if (!faces(A[i], A[j], B[i])) continue;
    const dx = A[j][0] - A[i][0], dy = (A[j][1] - A[i][1]) / TILT, k = dy / (Math.hypot(dx, dy) || 1), s = [A[j], A[i], B[i], B[j]]; // seen from outside: left foot, right foot, right top, left top
    poly(q, s, tone(col, -.1 - k * .14), e); s.i = i; out.push(s);
  }
  poly(q, B, tone(lid || col, .12), e); return out;
}
const rect = (f, l0, l1, w0, w1) => [spot(f, l0, w0), spot(f, l1, w0), spot(f, l1, w1), spot(f, l0, w1)];
const box = (q, c, f, l0, l1, w0, w1, h0, h1, col, t, lid) => solid(q, c, rect(f, l0, l1, w0, w1), t ? rect(f, l0 + t[0], l1 - t[1], w0 + t[2], w1 - t[2]) : rect(f, l0, l1, w0, w1), h0, h1, col, lid);
const ngon = (x, y, r, n, seed = 0, wob = 0) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU + seed, k = r * (1 + wob * Math.sin(i * 2.4 + seed * 9)); return [x + Math.cos(a) * k, y + Math.sin(a) * k]; });
const onSide = (s, u, v) => { const a = s[0], b = s[1], d = s[2], e = s[3], x0 = a[0] + (b[0] - a[0]) * u, y0 = a[1] + (b[1] - a[1]) * u, x1 = e[0] + (d[0] - e[0]) * u, y1 = e[1] + (d[1] - e[1]) * u; return [x0 + (x1 - x0) * v, y0 + (y1 - y0) * v]; };
const decal = (q, s, u0, u1, v0, v1, col) => poly(q, [onSide(s, u0, v0), onSide(s, u1, v0), onSide(s, u1, v1), onSide(s, u0, v1)], col);
function gable(q, c, f, l, w, h0, h1, col) { // a pitched roof, ridge along l
  const a = P(c, f, -l, -w, h0), b = P(c, f, l, -w, h0), d = P(c, f, l, w, h0), e = P(c, f, -l, w, h0), r = P(c, f, -l, 0, h1), s = P(c, f, l, 0, h1), z = c.z * .7; q.lineJoin = 'round';
  if (faces(a, b, r)) poly(q, [a, b, s, r], tone(col, (b[1] < a[1] ? .1 : -.02)), z); if (faces(d, e, s)) poly(q, [d, e, r, s], tone(col, (e[1] < d[1] ? .1 : -.02)), z);
  if (faces(b, d, s)) poly(q, [b, d, s], tone(col, -.2), z); if (faces(e, a, r)) poly(q, [e, a, r], tone(col, -.12), z);
}
function cyl(q, c, x, y, r0, r1, h0, h1, col, lid) {
  const u = X(x, y, c), a = Y(x, y, h0, c), b = Y(x, y, h1, c), R0 = r0 * c.z, R1 = r1 * c.z, m = q.createLinearGradient(u - R0, 0, u + R0, 0); m.addColorStop(0, tone(col, .04)); m.addColorStop(1, tone(col, -.24));
  q.fillStyle = m; q.beginPath(); q.ellipse(u, a, R0, R0 * TILT, 0, 0, Math.PI); if (R1 > .1) q.ellipse(u, b, R1, R1 * TILT, 0, Math.PI, TAU); else q.lineTo(u, b); q.closePath(); q.fill();
  if (R1 > .1) { q.fillStyle = tone(lid || col, .12); q.beginPath(); q.ellipse(u, b, R1, R1 * TILT, 0, 0, TAU); q.fill(); }
}
function ball(q, u, v, r, col) {
  q.fillStyle = tone(col, -.17); q.beginPath(); q.arc(u, v, r, 0, TAU); q.fill(); q.fillStyle = tone(col, 0); q.beginPath(); q.arc(u - r * .1, v - r * .12, r * .84, 0, TAU); q.fill();
  q.fillStyle = tone(col, .14); q.beginPath(); q.arc(u - r * .24, v - r * .3, r * .5, 0, TAU); q.fill();
}
function dome(q, c, x, y, r, col, h0 = 0) {
  const u = X(x, y, c), v = Y(x, y, h0, c), R = r * c.z; const shape = (k, dx, dy) => { q.beginPath(); q.ellipse(u + dx, v, R * k, R * k * TILT, 0, 0, Math.PI); q.ellipse(u + dx, v + dy, R * k, R * k * .95, 0, Math.PI, TAU); q.closePath(); q.fill(); };
  q.fillStyle = tone(col, -.18); shape(1, 0, 0); q.save(); shape(1, 0, 0); q.clip(); q.fillStyle = tone(col, .02); q.beginPath(); q.ellipse(u - R * .16, v - R * .12, R * .9, R * .86, 0, 0, TAU); q.fill(); q.fillStyle = tone(col, .16); q.beginPath(); q.ellipse(u - R * .3, v - R * .42, R * .46, R * .38, -.4, 0, TAU); q.fill(); q.restore();
}
function rod(q, a, b, w, col) { q.strokeStyle = col; q.lineWidth = w; q.lineCap = 'round'; q.beginPath(); q.moveTo(a[0], a[1]); q.lineTo(b[0], b[1]); q.stroke(); }
function hull(p) { p.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = q => { const o = []; for (const m of q) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (m[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (m[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(m); } o.pop(); return o; }; return [...half(p), ...half([...p].reverse())]; }
// Shadows fall to the right. They all go into one path, so where two meet it gets no darker.
function cast(path, c, pts, h, h0 = 0) { const o = []; for (const p of pts) { const u = X(p[0], p[1], c), v = Y(p[0], p[1], 0, c); for (const m of [h0, h]) o.push([u + m * .55 * c.z, v + m * .16 * c.z]); } const e = hull(o); e.forEach((m, i) => i ? path.lineTo(m[0], m[1]) : path.moveTo(m[0], m[1])); path.closePath(); }
// A dish on a stick. a: where it looks.
function dish(q, c, x, y, h, a, r, col) {
  const d = [Math.cos(a) * .8, Math.sin(a) * .8, .6], s = [-Math.sin(a), Math.cos(a), 0], n = [-Math.cos(a) * .6, -Math.sin(a) * .6, .8], pt = (m, k, u) => { const v = i => d[i] * m + (s[i] * Math.cos(u) + n[i] * Math.sin(u)) * k; return [X(x + v(0), y + v(1), c), Y(x + v(0), y + v(1), h + v(2), c)]; };
  const ring = (m, k) => Array.from({ length: 22 }, (_, i) => pt(m, k, i / 22 * TAU)), open = Math.sin(a + Math.atan2(c.s, c.c)) * .8 * .78 + .6 * TILT > 0; // which side of the bowl we see
  const back = () => { poly(q, hull([...ring(r * .35, r), ...ring(-r * .1, r * .45)]), tone(col, -.18), c.z * .5); }, front = () => { poly(q, ring(r * .35, r), tone(col, .1), c.z * .5); poly(q, ring(r * .22, r * .74), tone(col, -.06)); rod(q, pt(r * .1, 0, 0), pt(r * 1.1, 0, 0), c.z * .9, tone(col, -.3)); const e = pt(r * 1.1, 0, 0); q.fillStyle = tone(ACCENT, 0); q.beginPath(); q.arc(e[0], e[1], c.z * 1.5, 0, TAU); q.fill(); };
  if (open) { back(); front(); } else { front(); back(); }
}

// ---------- Cars ----------
// parts: l0 l1 w0 w1 h0 h1 colour, taper [back, front, sides], and the side a flat detail sits on (1 front, -1 back, 2 and -2 the flanks).
const GLASS = '#5d707c', TYRE = '#4a474b', LAMP = '#fff3cf', TAIL = '#c9574b';
const pair = (l0, l1, w0, w1, ...rest) => [[l0, l1, w0, w1, ...rest], [l0, l1, -w1, -w0, ...rest]];
const lamps = (l, h, w = 4.5) => [...pair(l - .3, l + .25, w - 2, w - .3, h, h + 1.5, LAMP, null, 1)], tails = (l, h, w = 4.6) => [...pair(l - .25, l + .3, w - 1.8, w - .2, h, h + 1.3, TAIL, null, -1)];
const wheels = (r, w, ...ls) => ls.flatMap(l => [[l, w, r], [l, -w, r]]);
const MODELS = {
  hatch: { col: '#cf6a43', wheels: wheels(2.4, 4.7, -6, 6.2), parts: c => [[-10, 10, -5.1, 5.1, 1.5, 5.7, c, [.5, 1, .4]], [-9.3, 4.6, -4.5, 4.5, 5.7, 8.9, GLASS, [1.4, 3.2, .8]], [-8, 1.5, -3.8, 3.8, 8.9, 9.7, c, [.3, .3, .3]], [-7, .6, -1.1, 1.1, 9.7, 9.9, '#fbf1e2'], ...lamps(9.8, 3.4), ...tails(-9.8, 3.6)] },
  buggy: { col: '#dba63f', wheels: [...wheels(3.3, 5.6, -6.2), ...wheels(2.8, 5.5, 6.6)], parts: c => [[-8.5, 8.8, -3.2, 3.2, 2, 5, c, [.4, 2, .4]], [-5.4, 2.6, -4.4, 4.4, 2, 6, c, [.5, .8, .5]], [-4, .6, -3, 3, 6, 7, '#5b4c44'], ...pair(-4.8, -4, 3, 3.7, 6, 11, '#6d5a4d'), ...pair(1.2, 2, 3, 3.7, 6, 11, '#6d5a4d'), [-5.2, 2.4, -4, 4, 11, 11.9, '#fbf1e2'], [-9.8, -8, -2, 2, 4, 8, TYRE], ...lamps(8.4, 4, 3.4)] },
  van: { col: '#e79a9c', wheels: wheels(2.3, 4.7, -6, 6.2), parts: c => [[-10.5, 10.4, -5.2, 5.2, 1.5, 5.4, c, [.2, .6, .2]], [-10.3, 6.6, -5, 5, 5.4, 11.4, '#fdf3e4', [.3, .6, .4]], [6.4, 9.6, -4.8, 4.8, 5.4, 9.6, GLASS, [.1, 2.4, .6]], ...[2, -2].map(e => [-7, 2.6, e > 0 ? 4.8 : -5.6, e > 0 ? 5.6 : -4.8, 7, 9.8, GLASS, null, e]), ...[2, -2].map(e => [-7.6, 3.2, e > 0 ? 4.8 : -7, e > 0 ? 7 : -4.8, 9.9, 10.7, '#8cc0b0', null, e]), ...lamps(10.2, 3), ...tails(-10.3, 3.4)], top: (q, c, f) => { const a = spot(f, -3, 0); cyl(q, c, ...a, 1, 2.8, 11.2, 16, '#d9a566'); ball(q, X(...a, c), Y(...a, 17.4, c), 3.1 * c.z, '#f6d3d6'); ball(q, X(...a, c), Y(...a, 20.2, c), 2.2 * c.z, '#fdf3e4'); } },
  rally: { col: '#3f7fae', wheels: wheels(2.6, 4.9, -6.2, 6.4), parts: c => [[-10, 10.6, -5.2, 5.2, 1.4, 5, c, [.4, 1.2, .4]], [-7.6, 3.8, -4.4, 4.4, 5, 8, GLASS, [1.8, 3.2, .8]], [-5.8, .7, -3.6, 3.6, 8, 8.8, c], [-5.8, .7, -1.2, 1.2, 8.8, 9, '#fbf1e2'], [4.2, 9.6, -1.3, 1.3, 5, 5.15, '#fbf1e2'], ...pair(-9.6, -8.8, 3, 3.7, 5, 8, '#44505a'), [-10.8, -8.2, -5.2, 5.2, 8, 8.9, '#fbf1e2'], [-10, -8.6, -5, 5, 5, 5.1, c], ...pair(9.7, 11, .8, 2.4, 4.4, 6.2, LAMP), ...lamps(10.2, 3, 4.9), ...tails(-9.8, 3.2)] },
  plough: { col: '#e08a3c', wheels: wheels(3, 4.9, -7, -1.5, 6), parts: c => [[-11, 9.4, -4.8, 4.8, 2.4, 5, '#5f6670'], [-11, .6, -5, 5, 5, 9, '#7d8c98', [-.8, -.2, -.6]], [-10, 0, -4, 4, 9, 10, '#eef3f6', [2, 2, 1.4]], [1.4, 9.2, -5, 5, 5, 8, c, [.1, .5, .2]], [1.6, 8.4, -4.7, 4.7, 8, 11.2, GLASS, [.3, 1.8, .6]], [1.8, 6.8, -4.1, 4.1, 11.2, 12.1, c], [3, 5, -1, 1, 12.1, 13.6, '#f5c86a'], [11, 12.6, -7.6, 7.6, .6, 6.4, '#f1c04f', [-1, .5, 0]], [12.4, 13, -7.6, 7.6, .4, 1.3, '#5f6670'], ...lamps(9.1, 5.6)] },
  taxi: { col: '#e8b83c', wheels: wheels(2.4, 4.7, -6.3, 6.4), parts: c => [[-10.8, 10.6, -5, 5, 1.5, 5.4, c, [.4, .8, .3]], [-7.6, 4.8, -4.4, 4.4, 5.4, 8.5, GLASS, [1.8, 2.6, .8]], [-5.8, 2.3, -3.6, 3.6, 8.5, 9.3, c], [-3, 0, -2.4, 2.4, 9.3, 11.4, '#fff3cf', [.4, .4, .2]], ...[2, -2].flatMap(e => [-3.2, -.4, 2.4].map(l => [l, l + 1.4, e > 0 ? 4.7 : -5.05, e > 0 ? 5.05 : -4.7, 3.3, 4.5, '#45413c', null, e])), ...lamps(10.4, 3.2), ...tails(-10.6, 3.4)] },
  camper: { col: '#5f9f98', wheels: wheels(2.4, 4.8, -6.2, 6.4), parts: c => [[-10.6, 10.5, -5.2, 5.2, 1.5, 6, c, [.2, .6, .2]], [-10.4, 9.8, -5, 5, 6, 8.8, GLASS, [.4, 1.6, .4]], [-10.2, 8.4, -4.7, 4.7, 8.8, 10.4, '#fdf3e4', [.4, .8, .5]], [-7, 3.4, -3.5, 3.5, 10.4, 13, '#e3a069', [.2, 3, .4]], [-7.2, 3, -3.7, 3.7, 13, 13.7, '#fdf3e4', [0, 2.6, 0]], ...[-4.6, 1].flatMap(l => pair(l, l + .8, 4.7, 5.12, 6, 8.8, '#fdf3e4')), ...lamps(10.3, 3.4), ...tails(-10.4, 3.4)] },
  formula: { col: '#b43a52', wheels: [...wheels(2.8, 5, -6.6), ...wheels(2.4, 4.9, 6.4)], parts: c => [[-9.4, 5, -2.8, 2.8, 1, 4.4, c, [.4, 1, .4]], [-5, 2.4, -4.6, 4.6, 1, 3.7, c, [1, 1.6, .5]], [4.4, 12, -1.6, 1.6, 1, 3.2, c, [0, 1.4, .4]], [10.6, 12.8, -5.4, 5.4, .7, 1.6, '#fbf1e2'], [-3, .6, -1.6, 1.6, 4.4, 5.4, '#4a474b'], [-2, .2, -1.1, 1.1, 5.2, 7.2, '#f0c457', [.4, .4, .3]], [-8.4, -3, -1.1, 1.1, 4.4, 7, c, [3, 0, .3]], ...pair(-10.6, -9, 3.8, 4.4, 3, 8, '#4a474b'), [-11.2, -8.6, -4.8, 4.8, 7.6, 8.6, '#fbf1e2']] },
  rover: { col: '#e9e4d8', wheels: wheels(2.9, 5.4, -7.4, 0, 7.4), parts: c => [[-9.4, 9, -4, 4, 3, 5.8, '#cfa557', [.3, .8, .3]], [-8.8, -1, -4.6, 4.6, 5.8, 9.4, c, [.4, .4, .4]], [-9, -.8, -5, 5, 9.4, 10, '#4f6d92'], [.2, 6.4, -3.6, 3.6, 5.8, 7, '#8d949c'], [1, 3, -2.8, -.8, 7, 9.4, '#cf6a43'], [1, 3, .8, 2.8, 7, 9.4, '#cf6a43'], [6.4, 7.2, .4, 1.2, 6, 13.5, '#8d949c'], [5.8, 8.2, -.8, 2.4, 13.5, 15.4, c], ...lamps(8.8, 3.8, 3.8)], top: (q, c, f) => dish(q, c, ...spot(f, -5, 0), 13, f.a + 2.4, 3.2, '#f4f0e6') },
};
const RIVAL = { Mabel: '#9a7fb8', Otto: '#4f8f96', Priya: '#6f9a58' };
function wheel(q, c, f, [l, w, r], near) {
  const e = Math.sign(w), disc = (v, k) => Array.from({ length: 14 }, (_, i) => P(c, f, l + Math.cos(i / 14 * TAU) * r * k, v, r + Math.sin(i / 14 * TAU) * r * k)), o = w + e * .9;
  poly(q, hull([...disc(w - e * .9, 1), ...disc(o, 1)]), tone(TYRE, near ? -.05 : -.2)); if (near) { poly(q, disc(o, 1), tone(TYRE, .06)); poly(q, disc(o, .52), tone('#d8d3c8', 0)); }
}
function drawCar(q, c, x, y, a, skin, col, paint) {
  const m = MODELS[skin] || MODELS.hatch, f = frame(x, y, a), turn = a + Math.atan2(c.s, c.c), down = [Math.sin(turn), Math.cos(turn)], p = paint || (v => v); // down: how far the nose and the right flank point at us
  const order = m.parts(col || m.col).filter(b => !b[8] || (Math.abs(b[8]) === 1 ? b[8] * down[0] : b[8] * down[1]) > .08).map(b => [b[4] * 50 + Y(...spot(f, (b[0] + b[1]) / 2, (b[2] + b[3]) / 2), 0, { ...c, z: 1 }), b]).sort((n, o) => n[0] - o[0]);
  m.wheels.filter(w => w[1] * down[1] <= 0).forEach(w => wheel(q, c, f, w)); let near = m.wheels.filter(w => w[1] * down[1] > 0);
  for (const [, b] of order) { if (near && b[4] > 4.8) { near.forEach(w => wheel(q, c, f, w, true)); near = null; } box(q, c, f, ...b.slice(0, 6), p(b[6]), b[7]); }
  if (near) near.forEach(w => wheel(q, c, f, w, true)); if (m.top) m.top(q, c, f);
}
const ANGLES = 72, HUES = [null, '#d8b98c', '#9dbcc2', '#c3b0cb'];
// One picture per car, kind and angle. The first use draws it.
function stamp(S, kind, skin, a) {
  const n = ((Math.round(a / TAU * ANGLES) % ANGLES) + ANGLES) % ANGLES, id = kind + skin + n; let e = S.stamps.get(id); if (e) return e;
  const z = S.carZ, r = 19 * z, d = S.dpr; e = document.createElement('canvas'); e.r = r; e.width = e.height = Math.ceil(r * 2 * d);
  const q = e.getContext('2d'); q.scale(d, d); const c = { z, c: S.cam.c, s: S.cam.s, x: r, y: r + 3 * z }, A = n / ANGLES * TAU, f = frame(0, 0, A), was = dusk;
  const sh = new Path2D(); cast(sh, c, rect(f, -10.5, 11, -5.8, 5.8), 7); q.fillStyle = rgba(C.shadow, C.dark ? .4 : .26); q.fill(sh);
  if (kind === 'lead') { q.save(); q.translate(X(0, 0, c), Y(0, 0, 0, c)); q.scale(1, TILT); q.rotate(A + Math.atan2(c.s, c.c)); q.translate(.6 * z, 0); for (const [l, w, col] of [[14.6, 9.6, rgba(ACCENT, .5)], [13.4, 8.4, '#fffaf0']]) { q.fillStyle = col; q.beginPath(); q.roundRect(-l * z, -w * z, l * 2 * z, w * 2 * z, 6 * z); q.fill(); } q.restore(); q.fillStyle = rgba(C.shadow, .3); q.fill(sh); }
  dusk = .4; const rival = RIVAL[kind], paint = kind.startsWith('learner') ? v => blend(v, HUES[+kind[7] || 0] || C.quiet, .45) : kind === 'gold' ? v => v === GLASS || v === TYRE ? '#8a6a34' : blend(v, '#ecb93b', .82) : kind === 'ghost' ? v => blend(v, C.road, .6) : null;
  drawCar(q, c, 0, 0, A, rival ? 'rally' : skin, rival, paint); dusk = was; S.stamps.set(id, e); return e;
}

// What lies on the road in each world, drawn once for each look and size.
function blockOf(S, k) {
  const size = Math.round(k.r), look = k.v * 4 | 0, id = 'block' + size + look; let e = S.stamps.get(id); if (e) return e;
  const z = S.cam.z, r = 24 * z, d = S.dpr; e = document.createElement('canvas'); e.r = r; e.width = e.height = Math.ceil(r * 2 * d); const q = e.getContext('2d'); q.scale(d, d);
  const c = { z, c: S.cam.c, s: S.cam.s, x: r, y: r * 1.2 }, sh = new Path2D(), was = dusk; q.lineJoin = q.lineCap = 'round'; cast(sh, c, ngon(0, 0, size, 14), 9); q.fillStyle = rgba(C.shadow, C.dark ? .5 : .34); q.fill(sh); dusk = .3;
  if (S.world === 4) { const f = level(c, 0, 0, .35 - look * .2); box(q, c, f, -size, size, -2, 2, 2, 9, '#f3ede2'); for (let i = -1; i < 2; i++) box(q, c, f, i * size * .62 - 2.4, i * size * .62 + 2.4, -2.2, 2.2, 2, 9, '#d9774a'); }
  else THINGS[['hay', 'rockD', 'crates', 'snowman', '', 'logs', 'rockV', 'moonrock'][S.world]].draw(q, c, 0, 0, size / 9, look / 4 + .05, S);
  dusk = was; S.stamps.set(id, e); return e;
}

// ---------- Things that stand in the landscape ----------
// Each: r room it needs, h height (so that it never hides the road), draw(q, c, x, y, k size, v 0..1 its own chance, S)
const uv = (c, x, y, h = 0) => [X(x, y, c), Y(x, y, h, c)];
const pick = (list, v) => list[Math.min(list.length - 1, v * list.length | 0)];
const tree = cols => (q, c, x, y, k, v) => { const [u, w] = uv(c, x, y), z = c.z * k, col = pick(cols, v); q.fillStyle = tone('#9c7d62', -.1); q.fillRect(u - 1.5 * z, w - 12 * z, 3 * z, 12.5 * z); ball(q, u, w - 20 * z, 11.5 * z, col); if (v * 7 % 1 > .4) ball(q, u + (v * 13 % 1 - .5) * 8 * z, w - 29 * z, 7.4 * z, tone(col, .05)); };
const pine = (cols, snow) => (q, c, x, y, k, v) => { const z = k, col = pick(cols, v); cyl(q, c, x, y, 1.8 * z, 1.8 * z, 0, 6 * z, '#94755c'); for (let i = 0; i < 3; i++) { const r = (11 - i * 2.8) * z, h = (5 + i * 8.5) * z; cyl(q, c, x, y, r, 0, h, h + 15 * z, col); if (snow) { cyl(q, c, x, y, r * .62, 0, h + 5.8 * z, h + 15.4 * z, '#fbfcfd'); } } };
const rock = cols => (q, c, x, y, k, v) => { const col = pick(cols, v), r = (6 + v * 5) * k; solid(q, c, ngon(x, y, r, 7, v * 6, .14), ngon(x - r * .1, y, r * .56, 7, v * 6, .14), 0, r * .85, col); if (v > .4) solid(q, c, ngon(x + r * 1.1, y + r * .5, r * .5, 6, v * 9, .1), ngon(x + r * 1.1, y + r * .5, r * .28, 6, v * 9, .1), 0, r * .4, col); };
function house(q, c, f, l, w, h, wall, roof, lit, door = '#8a6650') {
  const s = box(q, c, f, -l, l, -w, w, 0, h, wall); for (const e of s) { const long = e.i % 2 === 0, n = long ? 3 : 1; for (let i = 0; i < n; i++) { if (long && i === 1) decal(q, e, .43, .57, .02, .62, tone(door, 0)); else { const m = (i + .5) / n, b = long ? .07 : .16; decal(q, e, m - b, m + b, .36, .74, lit ? '#f6d596' : tone('#7f98a2', .1)); } } }
  gable(q, c, f, l + 2.4, w + 2.4, h - .5, h + w * .95, roof);
}
const THINGS = {
  tree: { r: 12, h: 36, draw: tree(['#8fae83', '#a5bb87', '#7fa283', '#b3c18c']) },
  bush: { r: 8, h: 10, draw: (q, c, x, y, k, v) => { const [u, w] = uv(c, x, y), z = c.z * k, col = pick(['#9ab585', '#87a981'], v); ball(q, u - 4 * z, w - 4 * z, 5 * z, col); ball(q, u + 3 * z, w - 4.6 * z, 6 * z, col); } },
  hedge: { r: 24, h: 9, draw: (q, c, x, y, k, v) => { const f = level(c, x, y, v < .5 ? .32 : -.4); box(q, c, f, -22, 22, -3.6, 3.6, 0, 8.5, '#90ad82', [.8, .8, .8]); } },
  hay: { r: 7, h: 8, draw: (q, c, x, y) => { cyl(q, c, x, y, 5.6, 5.6, 0, 7.5, '#dcc487'); const [u, w] = uv(c, x, y, 7.5); q.strokeStyle = tone('#c7ab6c', 0); q.lineWidth = .8 * c.z; q.beginPath(); q.ellipse(u, w, 3 * c.z, 3 * c.z * TILT, 0, 0, TAU); q.stroke(); } },
  sheep: { r: 6, h: 8, draw: (q, c, x, y, k, v) => { const [u, w] = uv(c, x, y), z = c.z, e = v < .5 ? -1 : 1; q.fillStyle = tone('#6d6259', 0); q.fillRect(u - 3 * z, w - 3 * z, 1.2 * z, 3.4 * z); q.fillRect(u + 2 * z, w - 3 * z, 1.2 * z, 3.4 * z); ball(q, u - 1.4 * z, w - 5.4 * z, 3.8 * z, '#f5f0e4'); ball(q, u + 1.8 * z, w - 5.6 * z, 3.6 * z, '#f5f0e4'); q.fillStyle = tone('#6d6259', 0); q.beginPath(); q.ellipse(u + e * 5.4 * z, w - 6.4 * z, 1.9 * z, 1.6 * z, 0, 0, TAU); q.fill(); } },
  mill: { r: 26, h: 62, draw: (q, c, x, y, k, v, S) => { cyl(q, c, x, y, 13, 8.5, 0, 40, '#f4ecdc'); cyl(q, c, x, y, 10, 0, 40, 54, '#c27a5c'); const [u, w] = uv(c, x, y, 20), z = c.z; q.fillStyle = tone('#8a6650', 0); q.beginPath(); q.roundRect(u - 7 * z, w + 14 * z, 6 * z, 11 * z, [3 * z, 3 * z, 0, 0]); q.fill(); S.lives.push({ kind: 'mill', x, y }); } },
  cactus: { r: 9, h: 30, draw: (q, c, x, y, k, v) => { const [u, w] = uv(c, x, y), z = c.z * k, e = v < .5 ? -1 : 1, limb = (col, lw, dx) => { q.strokeStyle = tone(col, 0); q.lineWidth = lw * z; q.lineCap = q.lineJoin = 'round'; q.beginPath(); q.moveTo(u + dx, w - 2 * z); q.lineTo(u + dx, w - 25 * z); q.moveTo(u + dx, w - 10 * z); q.lineTo(u + dx + e * 8 * z, w - 10 * z); q.lineTo(u + dx + e * 8 * z, w - 18 * z); if (v * 5 % 1 > .3) { q.moveTo(u + dx, w - 14 * z); q.lineTo(u + dx - e * 7 * z, w - 14 * z); q.lineTo(u + dx - e * 7 * z, w - 20 * z); } q.stroke(); }; limb('#718c6b', 6, 0); limb('#93a97f', 3.4, -.9 * z); } },
  rockD: { r: 13, h: 12, draw: rock(['#cc9470', '#d8a883', '#bf8261']) },
  mesa: { r: 54, h: 54, draw: (q, c, x, y, k, v) => { const cols = ['#c98d69', '#d9a682', '#bf7f5e', '#dcae8a']; let r = 46, h = 0; for (let i = 0; i < 4; i++) { const n = [16, 9, 13, 8][i], a = ngon(x, y, r, 12, v * 6, .09), b = ngon(x, y, r * .93, 12, v * 6, .09); solid(q, c, a, b, h, h + n, cols[i]); h += n; r *= i === 1 ? .68 : .92; } } },
  butte: { r: 28, h: 44, draw: (q, c, x, y, k, v) => { let r = 21, h = 0; ['#c98d69', '#dba985', '#c08060'].forEach((col, i) => { const n = [12, 14, 9][i]; solid(q, c, ngon(x, y, r, 9, v * 6, .1), ngon(x, y, r * .86, 9, v * 6, .1), h, h + n, col); h += n; r *= .84; }); } },
  palm: { r: 12, h: 38, draw: (q, c, x, y, k, v) => { const [u, w] = uv(c, x, y), z = c.z * k, e = v < .5 ? -1 : 1, tx = u + e * 5 * z, ty = w - 31 * z; q.strokeStyle = tone('#b08c67', 0); q.lineWidth = 2.8 * z; q.lineCap = 'round'; q.beginPath(); q.moveTo(u, w); q.quadraticCurveTo(u - e * 2 * z, w - 18 * z, tx, ty); q.stroke(); for (let i = 0; i < 8; i++) { const a = [-1.6, 4.7, -.7, 3.9, -.1, 3.2, .7, 2.4][i], ex = tx + Math.cos(a) * 14 * z, ey = ty + Math.sin(a) * 8 * z + 3 * z; q.fillStyle = tone('#7fa488', i < 2 ? -.12 : i % 2 ? .02 : .1); q.beginPath(); q.moveTo(tx, ty); q.quadraticCurveTo((tx + ex) / 2, Math.min(ty, ey) - 7 * z, ex, ey); q.quadraticCurveTo((tx + ex) / 2 + 1.5 * z, Math.min(ty, ey) - 1.5 * z, tx, ty + 1.8 * z); q.fill(); } } },
  hut: { r: 19, h: 28, draw: (q, c, x, y, k, v) => house(q, c, level(c, x, y, v < .5 ? .45 : -.5), 13, 9.5, 13, pick(['#f1d3bf', '#f6eedd', '#b9d0d2', '#efd9a6', '#d9e0cd'], v * 7 % 1), pick(['#c2765c', '#7f9aa3', '#b8674f'], v * 11 % 1)) },
  crates: { r: 11, h: 12, draw: (q, c, x, y, k, v) => { const f = frame(x, y, v * 3); box(q, c, f, -8, -1, -3.5, 3.5, 0, 7, '#d0a87b'); box(q, c, f, 1, 7, -3, 3, 0, 6, '#6fa0aa'); box(q, c, f, -6, 0, -3, 3, 7, 12, '#ddb98d'); } },
  lighthouse: { r: 22, h: 74, draw: (q, c, x, y, k, v, S) => { cyl(q, c, x, y, 17, 16, 0, 5, '#d8cfbc'); for (let i = 0; i < 5; i++) cyl(q, c, x, y, 10 - i * 1.05, 9 - i * 1.05, 5 + i * 9, 14 + i * 9, i % 2 ? '#c9705a' : '#faf4e8'); cyl(q, c, x, y, 6.6, 6.6, 50, 52, '#6f7f86'); cyl(q, c, x, y, 3.8, 3.8, 52, 59, '#f7dc97'); cyl(q, c, x, y, 5.6, 0, 59, 67, '#c9705a'); } },
  snowtree: { r: 12, h: 38, draw: pine(['#7f9f9b', '#8dabaa', '#73958f'], true) },
  snowman: { r: 8, h: 22, draw: (q, c, x, y, k, v) => { const [u, w] = uv(c, x, y), z = c.z; ball(q, u, w - 5 * z, 6.4 * z, '#f3f6f9'); ball(q, u, w - 13 * z, 4.6 * z, '#f3f6f9'); ball(q, u, w - 19 * z, 3.3 * z, '#f3f6f9'); q.fillStyle = tone(v < .5 ? '#c9695a' : '#5b88a0', 0); q.fillRect(u - 3.6 * z, w - 17 * z, 7.2 * z, 1.7 * z); q.fillStyle = '#54616e'; q.fillRect(u - 3.6 * z, w - 22.6 * z, 7.2 * z, 1.2 * z); q.fillRect(u - 2.3 * z, w - 26.5 * z, 4.6 * z, 4.4 * z); q.beginPath(); q.arc(u - 1.2 * z, w - 19.6 * z, .55 * z, 0, TAU); q.arc(u + 1.2 * z, w - 19.6 * z, .55 * z, 0, TAU); q.fill(); poly(q, [[u - .4 * z, w - 19 * z], [u - .4 * z, w - 17.9 * z], [u + 3.4 * z, w - 18.2 * z]], '#de9358'); } },
  igloo: { r: 24, h: 20, draw: (q, c, x, y) => { dome(q, c, x, y, 18, '#f0f5f8'); const [u, w] = uv(c, x, y), z = c.z; q.strokeStyle = tone('#c4d3df', 0); q.lineWidth = .9 * z; for (const h of [.34, .68]) { q.beginPath(); q.ellipse(u, w - 17 * h * z, 18 * Math.sqrt(1 - h * h) * z, 18 * Math.sqrt(1 - h * h) * TILT * z, 0, .12, Math.PI - .12); q.stroke(); } const m = [u - 9 * z, w + 9 * z]; q.fillStyle = tone('#dfe8ee', -.04); q.beginPath(); q.ellipse(m[0], m[1] - 1 * z, 7.4 * z, 9 * z, 0, Math.PI, TAU); q.lineTo(m[0] + 7.4 * z, m[1] + 2 * z); q.lineTo(m[0] - 7.4 * z, m[1] + 2 * z); q.fill(); q.fillStyle = '#6f8aa0'; q.beginPath(); q.ellipse(m[0] - .4 * z, m[1], 4.8 * z, 6.2 * z, 0, Math.PI, TAU); q.lineTo(m[0] + 4.4 * z, m[1] + 2 * z); q.lineTo(m[0] - 5.2 * z, m[1] + 2 * z); q.fill(); } },
  rockS: { r: 12, h: 9, draw: (q, c, x, y, k, v) => { rock(['#a9b9c7'])(q, c, x, y, k, v); const r = (6 + v * 5) * k; solid(q, c, ngon(x - r * .1, y, r * .62, 7, v * 6, .14), ngon(x - r * .1, y, r * .5, 7, v * 6, .14), r * .72, r * .95, '#fafcfd'); } },
  tower: { r: 26, h: 78, tall: 1, glow: [58, .13], draw: (q, c, x, y, k, v, S) => tower(q, c, x, y, 17 + v * 5, 14 + (v * 7 % 1) * 5, 34 + (v * 13 % 1) * 40, v, S) },
  block: { r: 23, h: 34, glow: [50, .12], draw: (q, c, x, y, k, v, S) => tower(q, c, x, y, 17, 12, 18 + (v * 13 % 1) * 12, v, S) },
  lamp: { r: 15, foot: 3, h: 34, glow: [62, .26], draw: (q, c, x, y, k, v, S) => { const a = uv(c, x, y), b = uv(c, x, y, 31), z = c.z, e = v < .5 ? -1 : 1; rod(q, a, b, 1.7 * z, tone('#7d8596', 0)); rod(q, b, [b[0] + e * 6 * z, b[1] - 1.5 * z], 1.5 * z, tone('#7d8596', 0)); q.fillStyle = '#ffe9b8'; q.beginPath(); q.ellipse(b[0] + e * 7 * z, b[1] - .4 * z, 3 * z, 1.7 * z, 0, 0, TAU); q.fill(); } },
  cityTree: { r: 10, h: 28, draw: tree(['#6f8f86', '#7c9a8a']) },
  autumn: { r: 11, h: 36, draw: tree(['#b5694c', '#c58251', '#cf9f60', '#a05a4a', '#bb7350']) },
  autumnPine: { r: 11, h: 36, draw: pine(['#8f8a5c', '#a87a4a', '#9a5a42']) },
  cabin: { r: 24, h: 34, draw: (q, c, x, y, k, v, S) => { const f = level(c, x, y, v < .5 ? .45 : -.5); house(q, c, f, 15, 10.5, 12, '#a87450', '#7d4436', true, '#6b4030'); const p = spot(f, 7, -3); box(q, c, frame(...p, f.a), -2, 2, -2, 2, 14, 27, '#a99a8c'); S.lives.push({ kind: 'smoke', x: p[0], y: p[1], h: 28, s: 1, v }); } },
  logs: { r: 10, h: 8, draw: (q, c, x, y, k, v) => { const f = level(c, x, y, .4); for (const [w, h] of [[-4, 0], [0, 0], [4, 0], [-2, 3.4], [2, 3.4]]) box(q, c, f, -8, 8, w - 1.7, w + 1.7, h, h + 3.3, '#a9784f', [0, 0, .5]); } },
  mush: { r: 4, h: 6, draw: (q, c, x, y) => { cyl(q, c, x, y, 1.2, 1, 0, 3.4, '#f3e7d2'); dome(q, c, x, y, 3.2, '#b9543f', 3); } },
  rockV: { r: 13, h: 14, draw: rock(['#70635d', '#7b6d66', '#645853']) },
  spire: { r: 10, h: 26, draw: (q, c, x, y, k, v) => { solid(q, c, ngon(x, y, 8, 6, v * 6, .15), ngon(x + 2, y, 2.4, 6, v * 6, .15), 0, 20 + v * 6, '#76675f'); solid(q, c, ngon(x + 8, y + 4, 5, 5, v * 8, .1), ngon(x + 9, y + 4, 1.4, 5, v * 8, .1), 0, 11, '#6b5d56'); } },
  volcano: { r: 80, h: 78, draw: (q, c, x, y, k, v, S) => { let r = 76, h = 0; for (let i = 0; i < 4; i++) { const n = [14, 18, 20, 16][i], m = r * [.8, .72, .66, .72][i]; solid(q, c, ngon(x, y, r, 16, .4, .05), ngon(x, y, m, 16, .4, .05), h, h + n, ['#6d5f59', '#776761', '#806f68', '#8a7770'][i]); h += n; r = m; } const [u, w] = uv(c, x, y, h), z = c.z * r; q.fillStyle = tone('#4a3d3a', 0); q.beginPath(); q.ellipse(u, w, z * .84, z * .84 * TILT, 0, 0, TAU); q.fill(); q.fillStyle = '#d9774a'; q.beginPath(); q.ellipse(u, w + z * .1, z * .68, z * .62 * TILT, 0, 0, TAU); q.fill(); q.fillStyle = '#f0ae6c'; q.beginPath(); q.ellipse(u, w + z * .16, z * .42, z * .34 * TILT, 0, 0, TAU); q.fill();
    q.strokeStyle = '#d9774a'; q.lineCap = 'round'; q.lineJoin = 'round'; for (const [a, m] of [[1.1, 1], [2.05, .7]]) { q.lineWidth = 3.4 * c.z * m; const e = a - Math.atan2(c.s, c.c); q.beginPath(); for (let i = 0; i <= 8; i++) { const j = i / 8 * m, R = [r * .9, r * 1.36, r * 2.05, r * 2.85, r * 3.5], n = j * 4, b = Math.min(3, n | 0), rr = R[b] + (R[b + 1] - R[b]) * (n - b), hh = h * (1 - j) + (i % 2 ? 1 : 0), d = e + Math.sin(i * 1.7 + a) * .07, o = uv(c, x + Math.cos(d) * rr, y + Math.sin(d) * rr, hh); q.lineTo(o[0], o[1]); } q.stroke(); }
    S.lives.push({ kind: 'smoke', x, y, h: h + 4, s: 3.4, v }, { kind: 'embers', x, y, h, r }); } },
  moonrock: { r: 12, h: 10, draw: rock(['#a7a6a7', '#b4b3b2', '#9b9a9d']) },
  base: { r: 40, h: 26, draw: (q, c, x, y, k, v, S) => { const f = level(c, x, y, .35), a = spot(f, 24, 0); box(q, c, f, 0, 24, -4, 4, 0, 7, '#d9d6cf', [0, 0, 1]); dome(q, c, x, y, 18, '#ece9e2'); dome(q, c, ...a, 11, '#ece9e2'); const [u, w] = uv(c, x, y), z = c.z; q.fillStyle = tone('#7f9db3', .1); for (const i of [-1, 0, 1]) { q.beginPath(); q.ellipse(u + i * 9 * z - 1 * z, w - (3 - Math.abs(i) * 3) * z + 2 * z, 2.5 * z, 3 * z, 0, 0, TAU); q.fill(); } const b = uv(c, ...a); q.fillStyle = tone(ACCENT, .1); q.fillRect(b[0] - 2.4 * z, b[1] - 1 * z, 4.8 * z, 7 * z); } },
  radar: { r: 14, h: 30, draw: (q, c, x, y, k, v) => { cyl(q, c, x, y, 6, 4, 0, 6, '#cfccc6'); cyl(q, c, x, y, 1.6, 1.6, 6, 16, '#9c9ba0'); dish(q, c, x, y, 19, v < .5 ? 1.2 : 2, 10, '#ece9e2'); } },
  lander: { r: 20, h: 34, draw: (q, c, x, y) => { const f = frame(x, y, .3), z = c.z; for (const [l, w] of [[-13, -13], [13, -13], [-13, 13], [13, 13]]) { rod(q, P(c, f, l * .5, w * .5, 12), P(c, f, l, w, 1), 1.5 * z, tone('#9a8a6a', 0)); const e = P(c, f, l, w, 0); q.fillStyle = tone('#a89a7c', 0); q.beginPath(); q.ellipse(e[0], e[1], 3.4 * z, 2 * z, 0, 0, TAU); q.fill(); } solid(q, c, ngon(x, y, 10, 8, .3), ngon(x, y, 10, 8, .3), 7, 15, '#d4ab5c'); solid(q, c, ngon(x, y, 8.5, 8, .3), ngon(x, y, 5.5, 8, .3), 15, 26, '#e4e1da'); const e = uv(c, x, y, 19); q.fillStyle = '#5b6b7c'; q.beginPath(); q.arc(e[0] - 2 * z, e[1] + 2 * z, 2.6 * z, 0, TAU); q.fill(); rod(q, uv(c, x, y, 26), uv(c, x, y, 34), .9 * z, tone('#8d8c92', 0)); } },
  flag: { r: 7, h: 26, draw: (q, c, x, y) => { const a = uv(c, x, y), b = uv(c, x, y, 25), z = c.z; rod(q, a, b, 1.2 * z, '#f0ede6'); poly(q, [b, [b[0] + 14 * z, b[1] + .6 * z], [b[0] + 14 * z, b[1] + 9.6 * z], [b[0], b[1] + 9 * z]], ACCENT, z * .6); q.fillStyle = PAPER; q.beginPath(); q.arc(b[0] + 7 * z, b[1] + 4.8 * z, 2.3 * z, 0, TAU); q.fill(); } },
};
function tower(q, c, x, y, l, w, h, v, S) {
  const f = frame(x, y, 0), col = pick(['#5c6579', '#6a6f86', '#54647a', '#73718a'], v * 3 % 1), s = box(q, c, f, -l, l, -w, w, 0, h, col), was = Math.floor(v * 1e4);
  for (const e of s) { const n = e.i % 2 ? 3 : 4, rows = Math.floor(h / 8); for (let a = 0; a < n; a++) for (let b = 0; b < rows; b++) { const m = Math.sin(was + a * 7.1 + b * 3.7 + e.i * 5) * .5 + .5; decal(q, e, (a + .27) / n, (a + .73) / n, (b + .34) / (rows + .3), (b + .8) / (rows + .3), m > .52 ? blend('#f7d38f', '#e9ab74', m * 1.5 % 1 > .6 ? .6 : 0) : tone(col, -.24)); } }
  if (h > 45) { box(q, c, f, -l * .5, l * .5, -w * .5, w * .5, h, h + 7, col); const a = uv(c, x, y, h + 7), b = uv(c, x, y, h + 18); rod(q, a, b, c.z, tone('#8d95a7', 0)); S.lives.push({ kind: 'beacon', x, y, h: h + 18, v }); }
  else if (v * 17 % 1 > .5) { const e = s.find(e => e.i % 2 === 0); if (e) { decal(q, e, .2, .8, .86, 1.12, v * 29 % 1 > .5 ? '#d897b4' : '#82c3bf'); } }
  else { box(q, c, f, -l * .6, -l * .1, -w * .5, w * .1, h, h + 4, '#7d8596'); }
}
// What grows where. lead: one of each, in the best open places. groups: [how many, spread, things in one group, kinds].
const PLACES = [
  { lead: ['mill'], groups: [[9, 46, 7, ['tree', 'tree', 'tree', 'bush']], [4, 30, 3, ['hedge', 'bush']], [2, 34, 5, ['sheep']], [2, 22, 3, ['hay']]] },
  { lead: ['mesa', 'butte', 'butte'], groups: [[8, 34, 3, ['cactus', 'cactus', 'rockD']], [5, 26, 3, ['rockD']]] },
  { lead: ['lighthouse'], groups: [[5, 42, 4, ['hut', 'hut', 'palm']], [6, 34, 4, ['palm']], [4, 20, 2, ['crates']]] },
  { lead: ['igloo'], groups: [[11, 42, 7, ['snowtree']], [3, 26, 2, ['snowman']], [5, 26, 2, ['rockS']]] },
  { lead: [], groups: [[16, 62, 5, ['tower', 'block', 'tower', 'lamp']], [8, 40, 4, ['cityTree', 'lamp', 'cityTree']]] },
  { lead: ['cabin', 'cabin'], groups: [[34, 58, 11, ['autumn', 'autumn', 'autumn', 'autumnPine']], [3, 20, 2, ['logs']], [4, 16, 3, ['mush']]] },
  { lead: ['volcano'], groups: [[9, 40, 4, ['rockV', 'rockV', 'spire']]] },
  { lead: ['base', 'lander', 'radar', 'flag'], groups: [[7, 34, 3, ['moonrock']], [1, 30, 2, ['radar']]] },
];

// ---------- Painting a world ----------
const ringPath = (t, off) => { const p = new Path2D(); for (const e of [-1, 1]) { for (let i = 0; i < t.N; i++) { const m = at(t, i, e * off); i ? p.lineTo(m[0], m[1]) : p.moveTo(m[0], m[1]); } p.closePath(); } return p; };
// Distance to the centre line anywhere, on a coarse grid that reaches past the engine's.
function fieldOf(t) {
  const S = 12, x0 = -240, y0 = -240, w = Math.ceil((LD.W + 480) / S), h = Math.ceil((LD.H + 480) / S), d = new Float32Array(w * h).fill(1e4);
  for (let i = 0; i < t.N; i++) { const gx = (t.px[i] - x0) / S, gy = (t.py[i] - y0) / S; for (let y = gy - 2 | 0; y < gy + 3; y++) for (let x = gx - 2 | 0; x < gx + 3; x++) d[y * w + x] = Math.min(d[y * w + x], Math.hypot(x + .5 - gx, y + .5 - gy) * S); }
  const A = S, B = S * 1.38; for (let y = 1; y < h; y++) for (let x = 1; x < w - 1; x++) { const k = y * w + x; d[k] = Math.min(d[k], d[k - 1] + A, d[k - w] + A, d[k - w - 1] + B, d[k - w + 1] + B); }
  for (let y = h - 2; y >= 0; y--) for (let x = w - 2; x > 0; x--) { const k = y * w + x; d[k] = Math.min(d[k], d[k + 1] + A, d[k + w] + A, d[k + w + 1] + B, d[k + w - 1] + B); }
  return (x, y) => { const gx = clamp((x - x0) / S | 0, 1, w - 2), gy = clamp((y - y0) / S | 0, 1, h - 2); return d[gy * w + gx] + Math.hypot(Math.max(0, x0 - x, x - x0 - w * S), Math.max(0, y0 - y, y - y0 - h * S)); };
}
// A coast around the whole road, seen from its middle: how far the land reaches in every direction.
function coast(S, from, wide, room) {
  const { t } = S, n = 144, near = new Float32Array(n), cx = LD.W / 2, cy = LD.H / 2, bin = a => ((Math.floor(a / TAU * n) % n) + n) % n;
  for (let i = 0; i < t.N; i++) { const k = bin(Math.atan2(t.py[i] - cy, t.px[i] - cx)); near[k] = Math.max(near[k], Math.hypot(t.px[i] - cx, t.py[i] - cy)); }
  const reach = Array.from(near, (_, k) => { let m = 0; for (let j = -12; j <= 12; j++) m = Math.max(m, near[(k + j + n) % n]); return m; }), even = list => list.map((_, k) => { let m = 0; for (let j = -6; j <= 6; j++) m += list[(k + j + n) % n]; return m / 13; }), R = even(even(reach)).map((m, k) => m + room + 9 * Math.sin(k / n * TAU * 5 + from) + 6 * Math.sin(k / n * TAU * 11));
  if (wide < 3) for (let k = 0; k < n; k++) { let d = k / n * TAU - from; d = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); if (d > wide) R[k] += 90 * Math.pow((d - wide) * 9, 2); }
  const out = (x, y) => { const a = Math.atan2(y - cy, x - cx) / TAU * n + n, k = Math.floor(a), f = a - k, A = R[k % n], B = R[(k + 1) % n]; return Math.hypot(x - cx, y - cy) - Math.min(A + (B - A) * f, 6000); };
  const p = new Path2D(); R.forEach((r, k) => { r = Math.min(r, 6000); const a = k / n * TAU; p.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }); p.closePath(); return { p, out, R, cx, cy, n };
}
function blob(x, y, r, seed, sq = .7) { const p = new Path2D(), n = 40; for (let i = 0; i < n; i++) { const a = i / n * TAU, k = r * (1 + .12 * Math.sin(a * 2 + seed) + .08 * Math.sin(a * 3 + seed * 2)); p.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k * sq); } p.closePath(); return p; }
// o: q, cam, W, H (picture size), R (device pixels per unit), t, world, plots (track points to keep clear), pad
function paint(S) {
  const { q, cam: c, W, H, R, t, world, pad } = S, r = LD.rng(t.seed * 7 + world + 9), far = S.far = fieldOf(t), half = t.half; S.lives = []; S.glow = []; S.used = []; S.fans = []; S.wet = () => false;
  const inv = S.inv = (u, v) => { const a = (u - c.x) / c.z, b = (v - c.y) / c.z / TILT; return [a * c.c + b * c.s, -a * c.s + b * c.c]; }, k = S.k = clamp(.72 / c.z, 1, 1.35), area = W * H / (c.z * c.z) / TILT;
  flat(q, R); q.fillStyle = C.ground; q.fillRect(0, 0, W, H); q.lineJoin = q.lineCap = 'round';
  for (const i of S.plots) for (const e of [-1, 1]) { const [x, y] = at(t, i, e * (half + 20)); S.used.push({ x, y, r: 34, plot: 1 }); }
  const some = (n, gap, fn) => { for (let j = 0, m = 0; j < n && m < n * 8; m++) { const [x, y] = inv(r() * W, r() * H); if (far(x, y) < half + gap) continue; fn(x, y, r()); j++; } };
  const count = m => Math.round(clamp(area * m / 1e6, 1, 400));
  ground(q, c, R); GROUND[world](S, r, some, count, q);

  // The road: shadow, low kerb, and the surface sunk between the kerbs.
  const KW = 5.5, KH = 4.2, outer = ringPath(t, half + KW), inner = ringPath(t, half), lift = h => { ground(q, c, R); q.translate(-c.s * h / TILT, -c.c * h / TILT); };
  ground(q, c, R); q.save(); q.translate(4.5 * c.c + 2.4 * c.s, -4.5 * c.s + 2.4 * c.c); q.fillStyle = rgba(C.shadow, C.dark ? .34 : .2); q.fill(outer, 'evenodd'); q.restore();
  q.fillStyle = C.wall; for (let h = 0; h < KH; h += Math.max(.5, .8 / c.z)) { lift(h); q.fill(outer, 'evenodd'); }
  lift(KH); q.fillStyle = C.kerb; q.fill(outer, 'evenodd');
  for (let i = 0; i < t.N; i++) if (Math.abs(t.curv[i]) > .0075 && i % 2 === 0) for (const e of [-1, 1]) { const o = e * (half + .3), w = e * (half + KW - .3); q.fillStyle = rgba(C.stripe, .85); q.beginPath(); for (const m of [at(t, i, o), at(t, i + 1, o), at(t, i + 1, w), at(t, i, w)]) q.lineTo(m[0], m[1]); q.fill(); }
  q.save(); q.clip(inner, 'evenodd'); q.fillStyle = blend(C.wall, C.shadow, .1); q.fill(inner, 'evenodd'); ground(q, c, R); q.fillStyle = C.road; q.fill(inner, 'evenodd');
  const mid = new Path2D(); for (let i = 0; i < t.N; i++) mid.lineTo(t.px[i], t.py[i]); mid.closePath();
  q.strokeStyle = rgba(blend(C.road, C.shadow, .4), .1); q.lineWidth = half * 1.15; q.stroke(mid); q.strokeStyle = C.mark; q.lineWidth = 1.7; q.setLineDash([9, 17]); q.stroke(mid); q.setLineDash([]);
  { const i = t.start, s = half / 4; q.translate(t.px[i], t.py[i]); q.rotate(t.ang[i]); for (let a = 0; a < 3; a++) for (let b = -4; b < 4; b++) { q.fillStyle = (a + b) & 1 ? blend(C.road, INK, .72) : PAPER; q.fillRect(14 + a * s, b * s, s + .1, s + .1); } }
  q.restore();

  // People first, so that nothing grows where they stand; then the landmarks, then everything in groups.
  const taken = (x, y, m, plots = true) => S.used.some(u => (plots || !u.plot) && Math.hypot(u.x - x, u.y - y) < u.r + m), wetAt = S.wet;
  if (S.crowd) {
    const nests = []; for (let m = 0; m < 400 && nests.length < 30; m++) { const i = r() * t.N | 0, e = r() < .5 ? -1 : 1, [x, y] = at(t, i, e * (half + 22)); if (far(x, y) > half + 14 && !taken(x, y, 14) && !wetAt(x, y, 14) && !nests.some(n => Math.hypot(n.x - x, n.y - y) < 60)) nests.push({ x, y, i, e }); }
    for (let m = 0; nests.length && m < 9000 && S.fans.length < 900; m++) { const b = nests[Math.min(nests.length - 1, r() * Math.min(nests.length, 3 + m / 40) | 0)], [x, y] = at(t, b.i + Math.round((r() + r() - 1) * 5), b.e * (half + 13 + r() * r() * 34)); if (far(x, y) < half + 12 || taken(x, y, 0) || wetAt(x, y, 5) || S.fans.some(f => Math.hypot(f.x - x, f.y - y) < 5.5)) continue; S.fans.push({ x, y, i: b.i, ph: r() * TAU, c: r() * 5 | 0 }); }
    nests.forEach(n => S.used.push({ x: n.x, y: n.y, r: 26 }));
  }
  const parts = [], shade = new Path2D(), behind = [-c.s / TILT, -c.c / TILT];
  const free = (x, y, rad, h) => { if (far(x, y) < half + 9 + rad || taken(x, y, rad) || wetAt(x, y, rad + 6)) return false; for (let m = 12; m < h + 10; m += 14) for (const e of [-.7, .7]) { const u = x + behind[0] * m + c.c * rad * e, v = y + behind[1] * m - c.s * rad * e; if (far(u, v) < half + 8 || S.used.some(p => p.plot && Math.hypot(p.x - u, p.y - v) < 14)) return false; } return true; };
  const put = (kind, x, y, size) => { const T = THINGS[kind], v = r(), rad = T.r * size; S.used.push({ x, y, r: rad * .86 }); const base = ngon(x, y, T.foot || Math.min(rad, T.r) * (T.tall ? .9 : .7), 18); cast(shade, c, base, T.h * size * .62); if (T.glow) S.glow.push([x, y, ...T.glow]); parts.push([Y(x, y, 0, c), () => T.draw(q, c, x, y, size, v, S)]); };
  for (const kind of PLACES[world].lead) {
    const T = THINGS[kind]; let best = null; for (let m = 0; m < 420; m++) { const u = r() * W, v = r() * H, [x, y] = inv(u, v), z = c.z; if (v - T.h * z < 4 || u < T.r * z * .8 || u > W - T.r * z * .8 || v > H - T.r * z * .6 || !free(x, y, T.r, T.h)) continue; const hid = u < pad[3] || u > W - pad[1] || v - T.h * z * .5 < pad[0] || v > H - pad[2], s = r() * 60 - (hid ? 500 : 0) - Math.min(120, Math.abs(far(x, y) - half - T.r - 40)); if (!best || s > best.s) best = { x, y, s }; }
    if (best) put(kind, best.x, best.y, 1); }
  for (const [n, spread, each, kinds] of PLACES[world].groups) for (let j = 0, all = Math.round(n * clamp(area / 1.9e6, .55, 2.4)); j < all; j++) {
    let b = null; for (let m = 0; m < 24; m++) { const [x, y] = inv(r() * W, r() * H), f = far(x, y); if (f < half + 26 || wetAt(x, y, 16)) continue; const s = Math.min(f, 150) + r() * 110 - (taken(x, y, 30) ? 90 : 0); if (!b || s > b.s) b = { x, y, s }; } if (!b) continue;
    for (let m = 0, tries = 0; m < each * (.6 + r() * .7) && tries < each * 5; tries++) { const kind = kinds[r() * kinds.length | 0], T = THINGS[kind], size = k * (.82 + r() * .4), x = b.x + (r() + r() - 1) * spread * k, y = b.y + (r() + r() - 1) * spread * k; if (!free(x, y, T.r * size, T.h * size)) continue; put(kind, x, y, size); m++; } }
  if (world === 4) for (let i = 6; i < t.N; i += 17) { const e = i % 2 ? 1 : -1, [x, y] = at(t, i, e * (half + 18)); if (far(x, y) > half + 9 && !taken(x, y, 1) && free(x, y, 1, 6)) put('lamp', x, y, 1); }
  const glow = () => { ground(q, c, R); q.globalCompositeOperation = 'lighter'; for (const [x, y, rad, a, col] of S.glow) { const m = q.createRadialGradient(x, y, 0, x, y, rad); m.addColorStop(0, rgba(col || '#f3c98a', a)); m.addColorStop(1, rgba(col || '#f3c98a', 0)); q.fillStyle = m; q.fillRect(x - rad, y - rad, rad * 2, rad * 2); } q.globalCompositeOperation = 'source-over'; flat(q, R); };
  flat(q, R); q.fillStyle = rgba(C.shadow, C.dark ? .4 : .2); q.fill(shade); if (C.dark) glow(); parts.sort((a, b) => a[0] - b[0]).forEach(p => p[1]());
  flat(q, R); const m = q.createLinearGradient(0, 0, W * .8, H); m.addColorStop(0, 'rgba(255,246,226,.1)'); m.addColorStop(.5, 'rgba(255,246,226,0)'); m.addColorStop(1, rgba(C.shadow, .1)); q.fillStyle = m; q.fillRect(0, 0, W, H); // light from the top left
}
const pond = (S, r, size) => { // a calm sheet of water in an open place
  const { q, W, H, t } = S; let b = null; for (let m = 0; m < 200; m++) { const u = (.06 + r() * .88) * W, v = (.08 + r() * .84) * H, [x, y] = S.inv(u, v), f = S.far(x, y); if (f < t.half + size + 14 || S.used.some(p => Math.hypot(p.x - x, p.y - y) < p.r + size)) continue; const s = r() * 80 - f * .4; if (!b || s > b.s) b = { x, y, s }; } if (!b) return null;
  const p = blob(b.x, b.y, size, r() * 6), i = blob(b.x + 1, b.y + 2, size * .93, 0); q.fillStyle = blend(C.ground, C.shadow, .16); q.save(); q.translate(0, -1.5); q.fill(p); q.restore(); q.fillStyle = C.water; q.save(); q.clip(p); q.translate(0, 3); q.fill(p); q.fillStyle = rgba('#ffffff', .16); q.translate(-size * .2, -size * .1); q.scale(.7, .6); q.translate(b.x * .43, b.y * .66); q.fill(p); q.restore();
  S.used.push({ x: b.x, y: b.y, r: size * .95 }); return b;
};
const GROUND = [
  (S, r, some, count, q) => { // mown bands
    q.save(); q.rotate(.5); q.fillStyle = C.soft; for (let i = -34; i < 44; i += 2) q.fillRect(i * 74, -3500, 74, 7000); q.restore();
    pond(S, r, 48); some(count(5), 34, (x, y, v) => { for (let i = 0; i < 16; i++) { q.fillStyle = pick(['#f3ead2', '#e3b79c', '#e8d391'], v); q.beginPath(); q.arc(x + (r() + r() - 1) * 34, y + (r() + r() - 1) * 34, 1.3, 0, TAU); q.fill(); } });
  },
  (S, r, some, count, q) => { // dunes: long arcs with a soft lee side
    q.fillStyle = rgba(C.soft, .7); some(count(7), 20, (x, y, v) => q.fill(blob(x, y, 90 + v * 70, v * 9, .5)));
    some(count(20), 30, (x, y, v) => { const w = 34 + v * 54, h = w * .3; q.save(); q.translate(x, y); q.rotate(-Math.atan2(S.cam.s, S.cam.c) + .12); q.fillStyle = rgba(C.deep, .7); q.beginPath(); q.moveTo(-w, 0); q.bezierCurveTo(-w * .5, -h * 1.5, w * .3, -h * 1.7, w, 0); q.bezierCurveTo(w * .4, -h * .5, -w * .3, h * .3, -w, 0); q.fill(); q.strokeStyle = rgba('#faeed8', .85); q.lineWidth = 2.6; q.beginPath(); q.moveTo(-w, 0); q.bezierCurveTo(-w * .5, -h * 1.5, w * .3, -h * 1.7, w, 0); q.stroke(); q.restore(); });
  },
  (S, r, some, count, q) => { // land on one side, sea on the other
    const { W, H, c, pad } = S; let best = null; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2, k = coast(S, a, .95, S.t.half + 58); let n = 0; for (let u = 0; u < 24; u++) for (let v = 0; v < 16; v++) { const px = (u + .5) / 24 * W, py = (v + .5) / 16 * H; if (k.out(...S.inv(px, py)) > 0) n += px < pad[3] || px > W - pad[1] || py < pad[0] || py > H - pad[2] ? .55 : 1; } if (!best || n > best.score) best = { ...k, score: n, a }; }
    const k = S.coast = best; S.wet = (x, y, m) => k.out(x, y) > -m - 8; S.sea = k.out;
    q.fillStyle = C.soft; some(count(4), 20, (x, y, v) => q.fill(blob(x, y, 90 + v * 60, v * 9))); q.fillStyle = rgba('#c3cba2', .6); some(count(5), 26, (x, y, v) => q.fill(blob(x, y, 40 + v * 50, v * 7)));
    // Everything beyond the coast becomes water, paler near the wall.
    const sea = new Path2D(); sea.rect(-7000, -7000, 15000, 15000); sea.addPath(k.p); q.save(); q.clip(sea, 'evenodd'); q.fillStyle = C.water; q.fill(sea, 'evenodd'); for (const [w, a] of [[130, .1], [70, .13], [30, .2]]) { q.strokeStyle = rgba('#d7ebe6', a); q.lineWidth = w; q.stroke(k.p); } q.restore();
    // The quay wall hangs below the edge; its top is a pale stone rim.
    q.save(); q.clip(sea, 'evenodd'); for (let h = 9; h > 0; h -= .7) { q.save(); q.translate(S.cam.s * h / TILT, S.cam.c * h / TILT); q.strokeStyle = blend(h > 7 ? '#7fa3a5' : '#b9ac93', C.shadow, .12); q.lineWidth = 2; q.stroke(k.p); q.restore(); } q.restore();
    q.strokeStyle = '#f4ecdc'; q.lineWidth = 9; q.stroke(k.p); q.strokeStyle = rgba('#b9ac93', .5); q.lineWidth = .9; q.stroke(k.p);
    S.waves = []; S.boats = []; for (let m = 0; m < 900; m++) { const [x, y] = S.inv(r() * W, r() * H), d = k.out(x, y); if (d > 26 && S.waves.length < 70) S.waves.push({ x, y, v: r() }); if (d > 55 && S.boats.length < 5 && S.far(x, y) > S.t.half + 100 && !S.boats.some(b => Math.hypot(b.x - x, b.y - y) < 130)) S.boats.push({ x, y, v: r(), a: r() < .5 ? .3 : 2.7 }); }
    for (let j = 0, m = 0; j < 3 && m < 60; m++) { const n = Math.round((best.a + (r() - .5) * 1.5) / TAU * k.n + k.n * 2) % k.n, a = n / k.n * TAU, R0 = k.R[n]; if (R0 > 1500) continue; const f = frame(k.cx + Math.cos(a) * R0, k.cy + Math.sin(a) * R0, a); if (S.jetty && S.jetty.some(o => Math.hypot(o.x - f.x, o.y - f.y) < 90)) continue; (S.jetty = S.jetty || []).push(f); j++; }
    flat(q, S.R); for (const f of S.jetty || []) { for (const l of [16, 34, 50]) for (const w of [-6, 6]) box(q, S.cam, f, l - 1, l + 1, w - 1, w + 1, -9, 2, '#a5835f'); box(q, S.cam, f, -4, 54, -6, 6, 0, 1.6, '#cfae84'); q.strokeStyle = rgba('#8f6f4f', .35); q.lineWidth = .8 * S.cam.z; q.beginPath(); for (let l = 0; l < 54; l += 6) { const a = P(S.cam, f, l, -6, 1.6), b = P(S.cam, f, l, 6, 1.6); q.moveTo(...a); q.lineTo(...b); } q.stroke(); } ground(q, S.cam, S.R);
  },
  (S, r, some, count, q) => { // drifts and frozen ponds
    q.fillStyle = rgba(C.soft, .9); some(count(9), 12, (x, y, v) => q.fill(blob(x, y, 60 + v * 80, v * 9, .55)));
    some(count(12), 24, (x, y, v) => { const w = 28 + v * 40, h = w * .3; q.save(); q.translate(x, y); q.rotate(-Math.atan2(S.cam.s, S.cam.c) - .08); q.fillStyle = rgba(C.deep, .65); q.beginPath(); q.moveTo(-w, 0); q.bezierCurveTo(-w * .4, -h, w * .4, -h, w, 0); q.bezierCurveTo(w * .4, -h * .35, -w * .4, -h * .35, -w, 0); q.fill(); q.restore(); });
    for (const n of [56, 34]) { const b = pond(S, r, n); if (b) { q.strokeStyle = rgba('#ffffff', .6); q.lineWidth = 1.4; for (let i = 0; i < 3; i++) { q.beginPath(); q.arc(b.x + (r() - .5) * n * .5, b.y + (r() - .5) * n * .3, n * (.2 + r() * .24), r() * 6, r() * 6 + 1.4); q.stroke(); } } }
  },
  (S, r, some, count, q) => { // paving and side streets
    q.fillStyle = C.soft; for (let i = -14; i < 26; i++) for (let j = -14; j < 24; j++) { q.beginPath(); q.roundRect(i * 92 + 6, j * 92 + 6, 80, 80, 8); q.fill(); }
    q.strokeStyle = rgba(C.mark, .18); q.lineWidth = 1.6; q.setLineDash([7, 11]); q.beginPath(); for (let i = -14; i < 26; i++) { q.moveTo(i * 92, -1300); q.lineTo(i * 92, 2200); q.moveTo(-1300, i * 92); q.lineTo(2400, i * 92); } q.stroke(); q.setLineDash([]);
    q.fillStyle = rgba('#566c66', .45); some(count(5), 34, (x, y) => { q.beginPath(); q.roundRect(Math.round(x / 92 - .5) * 92 + 6, Math.round(y / 92 - .5) * 92 + 6, 80, 80, 8); q.fill(); });
  },
  (S, r, some, count, q) => { // leaf litter and a stream that slips under the road
    q.fillStyle = rgba(C.deep, .55); some(count(12), 6, (x, y, v) => q.fill(blob(x, y, 60 + v * 70, v * 9))); q.fillStyle = rgba('#b0a06a', .35); some(count(6), 14, (x, y, v) => q.fill(blob(x, y, 40 + v * 50, v * 9)));
    const { W, H } = S, u0 = (.22 + r() * .56) * W, bend = r() * 6, line = []; for (let i = 0; i <= 60; i++) { const v = (i / 60 * 1.2 - .1) * H; line.push(S.inv(u0 + Math.sin(i / 60 * 5 + bend) * W * .1 + (i / 60 - .5) * W * .16, v)); }
    const run = (w, col, d = 0) => { q.strokeStyle = col; q.lineWidth = w; q.beginPath(); line.forEach(p => q.lineTo(p[0], p[1] + d)); q.stroke(); }; run(25, blend(C.ground, C.shadow, .24), -1); run(22, C.water, 1.5); run(9, rgba('#c9dcd6', .4), 0); S.wet = (x, y, m) => line.some(p => Math.hypot(p[0] - x, p[1] - y) < m + 10); S.stream = line;
    some(count(130), 7, (x, y, v) => { q.fillStyle = rgba(pick(['#b4573c', '#d39a4c', '#9c4a3a', '#e0b56a'], v), .6); q.beginPath(); q.ellipse(x, y, 2.3, 1.4, v * 20, 0, TAU); q.fill(); });
  },
  (S, r, some, count, q) => { // old lava, with ember showing in the cracks
    q.fillStyle = rgba(C.deep, .5); some(count(9), 6, (x, y, v) => q.fill(blob(x, y, 60 + v * 90, v * 9))); q.fillStyle = rgba(C.soft, .5); some(count(7), 10, (x, y, v) => q.fill(blob(x, y, 34 + v * 50, v * 9)));
    const p = S.cracks = new Path2D(), run = (x, y, a, n, w) => { p.moveTo(x, y); for (let i = 0; i < n; i++) { a += (r() - .5) * 1.1; x += Math.cos(a) * 15; y += Math.sin(a) * 15; if (S.far(x, y) < S.t.half + 13) return; p.lineTo(x, y); if (w && r() < .3) { const b = [x, y]; run(x, y, a + (r() < .5 ? 1 : -1), 3, 0); p.moveTo(...b); } } };
    some(count(9), 26, (x, y, v) => S.far(x, y) > S.t.half + 48 && run(x, y, v * 6.28, 7, 1)); q.lineJoin = q.lineCap = 'round'; for (const [w, col, a] of [[15, '#d9774a', .1], [7.5, '#3f3533', 1], [3.4, '#d9774a', .95], [1.3, '#f3b677', .9]]) { q.strokeStyle = rgba(col, a); q.lineWidth = w; q.stroke(p); }
  },
  (S, r, some, count, q) => { // craters on a plate of regolith, dark sky around it
    const k = coast(S, 1, 4, S.t.half + 74); S.wet = (x, y, m) => k.out(x, y) > -m; S.sky = k.out;
    q.fillStyle = rgba(C.soft, .8); some(count(8), 10, (x, y, v) => q.fill(blob(x, y, 60 + v * 80, v * 9)));
    some(count(26), 0, (x, y, v) => { const m = 7 + v * v * 40; if (S.far(x, y) < S.t.half + m + 9 || k.out(x, y) > -m - 8 || S.used.some(u => Math.hypot(u.x - x, u.y - y) < u.r + m)) return; q.fillStyle = '#d3d2ce'; q.beginPath(); q.arc(x, y, m, 0, TAU); q.fill(); q.fillStyle = '#a09fa1'; q.beginPath(); q.arc(x, y, m * .84, 0, TAU); q.fill(); q.save(); q.clip(); q.fillStyle = '#b3b2b1'; q.beginPath(); q.arc(x + m * .22 * (S.cam.c + S.cam.s), y + m * .3, m * .8, 0, TAU); q.fill(); q.restore(); if (m > 18) S.used.push({ x, y, r: m * .8 }); });
    const sky = new Path2D(); sky.rect(-7000, -7000, 15000, 15000); sky.addPath(k.p); const down = h => { q.translate(S.cam.s * h / TILT, S.cam.c * h / TILT); };
    q.fillStyle = C.water; q.fill(sky, 'evenodd'); q.save(); q.clip(sky, 'evenodd'); q.lineWidth = 3; for (let h = 26; h > 0; h -= 1.2) { q.save(); down(h); q.strokeStyle = blend('#8d8c90', '#4d4e5a', h / 26); q.stroke(k.p); q.restore(); } q.restore(); q.strokeStyle = '#d3d2ce'; q.lineWidth = 3; q.stroke(k.p);
    flat(q, S.R); S.stars = []; for (let m = 0; m < 1500 && S.stars.length < 130; m++) { const u = r() * S.W, v = r() * S.H; if (k.out(...S.inv(u, v)) < 0 || k.out(...S.inv(u, v - 30 * S.cam.z)) < 0) continue; const s = .5 + r() * r() * 1.5; S.stars.push([u, v, s]); q.fillStyle = `rgba(247,243,232,${.3 + r() * .5})`; q.beginPath(); q.arc(u, v, s, 0, TAU); q.fill(); }
    let b = null; const R = clamp(Math.min(S.W, S.H) * .055, 12, 46); for (let m = 0; m < 300; m++) { const u = r() * S.W, v = r() * S.H, p = S.pad, d = k.out(...S.inv(u, v)) * S.cam.z * TILT; if (d < R * 1.5 || u < R * 1.3 || v < R * 1.3 || u > S.W - R * 1.3 || v > S.H - R * 1.3) continue; const s = r() * 50 - (u < p[3] || u > S.W - p[1] || v < p[0] || v > S.H - p[2] ? 400 : 0); if (!b || s > b[2]) b = [u, v, s]; }
    if (b) { const [u, v] = b; q.fillStyle = 'rgba(143,184,205,.13)'; q.beginPath(); q.arc(u, v, R * 1.22, 0, TAU); q.fill(); q.fillStyle = '#7fa9bf'; q.beginPath(); q.arc(u, v, R, 0, TAU); q.fill(); q.save(); q.clip(); q.fillStyle = '#a9bf9b'; for (const [x, y, w, h] of [[-.4, -.3, .5, .34], [.35, .2, .42, .5], [-.2, .7, .4, .2]]) { q.beginPath(); q.ellipse(u + x * R, v + y * R, w * R, h * R, .5, 0, TAU); q.fill(); } q.strokeStyle = 'rgba(250,248,240,.6)'; q.lineWidth = R * .13; q.beginPath(); q.arc(u, v + R * .7, R, 3.8, 5.1); q.moveTo(u - R, v - R * .1); q.quadraticCurveTo(u, v - R * .5, u + R * .5, v - R * .1); q.stroke(); q.fillStyle = 'rgba(32,35,48,.42)'; q.beginPath(); q.arc(u + R * .5, v + R * .3, R * 1.3, 0, TAU); q.arc(u - R * .3, v - R * .2, R * 1.12, 0, TAU, true); q.fill('evenodd'); q.restore(); } ground(q, S.cam, S.R);
  },
];
function fit(t, w, h, pad, yaws = [-.36, .36, 1.2, -1.2]) {
  const [pt, pr, pb, pl] = pad; let best = null;
  for (const yaw of yaws) {
    const c = Math.cos(yaw), s = Math.sin(yaw); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < t.N; i += 2) { const u = t.px[i] * c - t.py[i] * s, v = (t.px[i] * s + t.py[i] * c) * TILT; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    x0 -= t.half + 22; x1 += t.half + 22; y0 -= t.half * TILT + 34; y1 += t.half * TILT + 16;
    const z = Math.min(Math.max(w - pl - pr, 90) / (x1 - x0), Math.max(h - pt - pb, 90) / (y1 - y0), 2.2); if (!best || z > best.z * 1.04) best = { z, c, s, x0, x1, y0, y1 };
  }
  best.x = (pl + w - pr) / 2 - (best.x0 + best.x1) / 2 * best.z; best.y = (pt + h - pb) / 2 - (best.y0 + best.y1) / 2 * best.z; return best;
}

// ---------- Buildings ----------
// Drawn once into two pictures, back and front (over the cars); low is the shadow, a path under the cars.
// l runs along the road, w across it. e: the far side of the road (+1 or -1). b: the side the plot is on.
const OVER = { gate: 1, ring: 1, pad: 1, arch: 1, echo: 1 };
function vault(q, c, f, l0, l1, R0, R1, a0, a1, n, col, end) { // a round arch over the road, from angle a0 to a1; w = cos, h = sin
  const pt = (l, r, a) => P(c, f, l, Math.cos(a) * r, Math.sin(a) * r * .92), front = Math.sin(f.a + Math.atan2(c.s, c.c)) > 0 ? l1 : l0;
  for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, p = pt(l0, R1, a), o = pt(l1, R1, a), s = pt(l1, R1, b), u = pt(l0, R1, b), k = col(i), up = Math.sin((a + b) / 2);
    poly(q, [p, o, s, u], tone(k, up * .3 - .16), c.z * .5); if (end !== false) poly(q, [pt(front, R0, a), pt(front, R1, a), pt(front, R1, b), pt(front, R0, b)], tone(k, -.06), c.z * .5); }
}
const KINDS = {
  gate(B) {
    const { c, f, half, e, tier, ba, fr, low } = B, H = 25 + tier * 4, W = half + 8, trim = tier > 2 ? GILT : '#f8efe0', n = 9, post = (q, s) => { cyl(q, c, ...spot(f, 0, s * W), 3.2, 2.6, 0, H, trim); };
    post(ba, e); const s = box(ba, c, f, -9, 9, e > 0 ? W + 3 : -W - 17, e > 0 ? W + 17 : -W - 3, 0, 15, '#f3e6d0'); for (const m of s) if (m.i % 2 === 0 || m.i) decal(ba, m, .2, .8, .42, .84, tone('#7f98a2', .15)); box(ba, c, f, -11, 11, e > 0 ? W + 1 : -W - 19, e > 0 ? W + 19 : -W - 1, 15, 17.5, ACCENT);
    for (let i = 0; i < n; i++) { const j = e > 0 ? n - 1 - i : i, w0 = -W - 5 + j * (W * 2 + 10) / n; box(fr, c, f, -7, 7, w0, w0 + (W * 2 + 10) / n, H, H + 4.5, j % 2 ? '#fbf3e4' : ACCENT); } post(fr, -e);
    if (tier > 1) for (let i = 0; i < 9; i++) B.bulbs.push([spot(f, 0, -W + i * W / 4), H + 6]); for (const w of [-1, 1]) if (tier) B.flags.push([spot(f, 0, w * W), H + 4, w > 0 ? '#e0b45a' : '#7fa3a8']);
    cast(low, c, rect(f, -7, 7, -W - 4, W + 4), H, H - 1); cast(low, c, rect(f, -10, 10, e > 0 ? W + 3 : -W - 17, e > 0 ? W + 17 : -W - 3), 16);
  },
  stand(B) {
    const { c, f, half, b, e, tier, ba, low } = B, w0 = half + 9, rows = 3 + Math.min(tier, 2), L = 25, D = 6, q = ba, order = [...Array(rows).keys()]; if (b === e) order.reverse();
    const row = m => b > 0 ? [w0 + m * D, w0 + (m + 1) * D] : [-w0 - (m + 1) * D, -w0 - m * D];
    const roof = () => { const [x, y] = b > 0 ? [w0 + (rows - 2) * D, w0 + rows * D + 3] : [-w0 - rows * D - 3, -w0 - (rows - 2) * D], h = 18 + rows * 4.4, back = b > 0 ? y - 2 : x + 2; for (const l of [-L + 2, L - 2]) rod(q, P(c, f, l, back, 0), P(c, f, l, back, h), 1.8 * c.z, tone('#a89a86', 0)); for (let i = 0; i < 6; i++) box(q, c, f, -L - 2 + i * (L + 2) / 3, -L - 2 + (i + 1) * (L + 2) / 3, x, y, h, h + 2.2, i % 2 ? '#fbf3e4' : tier > 2 ? GILT : '#7fa3a8'); for (const l of [-L, L]) B.flags.push([spot(f, l, back), h + 2, l > 0 ? ACCENT : '#e0b45a']); };
    for (const m of order) { const [x, y] = row(m); box(q, c, f, -L, L, x, y, 0, 4 + m * 5, m % 2 ? '#efe3cf' : '#e4a98d', null, m % 2 ? '#f6ecda' : '#e8b79e'); const n = 8; for (let i = 0; i < n; i++) B.seats.push([spot(f, -L + 4 + i * (L * 2 - 8) / (n - 1), (x + y) / 2), 4 + m * 5, (i * 3 + m * 2) % 5]); }
    if (tier) roof(); cast(low, c, rect(f, -L, L, b > 0 ? w0 : -w0 - rows * D, b > 0 ? w0 + rows * D : -w0), 6 + rows * 4);
  },
  ring(B) {
    const { c, f, half, e, tier, ba, fr, low } = B, R = half + 9, col = tier > 2 ? '#e6bd5e' : '#d98f9f', far = e > 0 ? 0 : Math.PI, cut = e > 0 ? .75 : Math.PI - .75, near = e > 0 ? Math.PI : 0;
    const arc = (q, l, a, b) => { for (const [w, k, o] of [[11, col, .2], [5.4, tone(col, -.12), 1], [2.6, tone(col, .34), 1]]) { q.strokeStyle = o < 1 ? rgba(k, o) : k; q.lineWidth = w * c.z; q.lineCap = 'butt'; q.lineJoin = 'round'; q.beginPath(); for (let i = 0; i <= 18; i++) { const m = a + (b - a) * i / 18, p = P(c, f, l, Math.cos(m) * R, 2 + Math.sin(m) * R * .98); q.lineTo(p[0], p[1]); } q.stroke(); } };
    const twin = tier > 1 ? [-5, 5] : [0]; for (const s of [e, -e]) box(s === e ? ba : fr, c, f, -7 - tier, 7 + tier, s * R - 4, s * R + 4, 0, 5, '#8c8398', [1, 1, 1]); for (const l of twin) { arc(ba, l, far, cut); arc(fr, l, cut, near); }
    B.hoop = { R, col }; if (tier) for (const s of [-1, 1]) B.flags.push([spot(f, 0, s * (R + 5)), 8, col]); cast(low, c, rect(f, -5, 5, -R - 3, R + 3), 4); },
  pad(B) { const { c, f, half, tier, ba, fr, e } = B; if (tier) for (const l of [-17, 17]) for (const s of [e, -e]) { const q = s === e ? ba : fr, p = spot(f, l, s * (half + 7)); cyl(q, c, ...p, 2.6, 2, 0, 9 + tier * 2, tier > 2 ? GILT : '#e9e3d6'); B.bulbs.push([p, 11 + tier * 2]); } },
  pit(B) {
    const { c, f, half, b, e, tier, ba, low } = B, q = ba, w0 = half + 11, D = 20, x = b > 0 ? w0 : -w0 - D, y = b > 0 ? w0 + D : -w0, H = 15 + tier * 2, L = 19, side = b > 0 ? 0 : 2; // the road is on side w0 when b > 0
    const awn = () => { const n = 7; for (let i = 0; i < n; i++) { const l = -L + i * L * 2 / n, a = b > 0 ? [w0 - 7, w0] : [-w0, -w0 + 7]; box(q, c, f, l, l + L * 2 / n, a[0], a[1], H - 3, H - 1.6, i % 2 ? '#fbf3e4' : '#7f9fa8'); } };
    if (b !== e) awn(); const s = box(q, c, f, -L, L, x, y, 0, H, '#f1e5d2'); for (const m of s) { if (m.i === side) { decal(q, m, .1, .46, 0, .74, '#5f646c'); decal(q, m, .54, .9, 0, .74, '#5f646c'); } else decal(q, m, .3, .7, .4, .78, tone('#7f98a2', .15)); } box(q, c, f, -L - 1.5, L + 1.5, x - 1.5, y + 1.5, H, H + 2.6, tier > 2 ? GILT : '#cfc3b0', null, '#dfd5c4');
    if (tier > 1) box(q, c, f, -9, 9, x + 4, y - 4, H + 2.6, H + 11, '#e8d8bf'); if (b === e) awn(); { const p = spot(f, -L - 8, b * (w0 + 4)); for (let i = 0; i < 3; i++) cyl(q, c, ...p, 4.4, 4.4, i * 3, i * 3 + 2.7, '#5d5a5f'); }
    { const m = spot(f, L + 7, b * (w0 + 6)); cyl(q, c, ...m, 3, 2.2, 0, 30 + tier * 3, '#e0a94e'); B.crane = { m, h: 30 + tier * 3, to: spot(f, L + 7, b * (half - 14)) }; } if (tier) B.flags.push([spot(f, -L + 2, (x + y) / 2), H + 2, ACCENT]);
    cast(low, c, rect(f, -L, L, x, y), H); cast(low, c, ngon(...spot(f, L + 7, b * (w0 + 6)), 3, 6), 24);
  },
  sign(B) {
    const { c, f, half, b, tier, ba, low } = B, q = ba, yaw = Math.atan2(c.s, c.c); let a = f.a + yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI; a = clamp(a, -.42, .42) - yaw; // always readable
    const p = spot(f, 0, b * (half + 18)), m = frame(...p, a), L = 23 + tier * 2, h0 = 13, h1 = h0 + 25 + tier * 2; for (const l of [-L * .6, L * .6]) box(q, c, m, l - 1.8, l + 1.8, -1.8, 1.8, 0, h0 + 2, '#8c8a92'); box(q, c, m, -L - 2, L + 2, -2.6, 2.6, h0 - 1.5, h1 + 1.5, tier > 2 ? GILT : '#6d6a74'); if (tier) box(q, c, m, -8, 8, -3, 3, h1 + 1.5, h1 + 6, ACCENT);
    if (tier > 1) for (const l of [-L, L]) B.flags.push([spot(m, l, 0), h1 + 1, '#e0b45a']); B.screen = [P(c, m, -L, 2.8, h0), P(c, m, L, 2.8, h0), P(c, m, L, 2.8, h1), P(c, m, -L, 2.8, h1)]; cast(low, c, rect(m, -L, L, -3, 3), h1, h0); },
  arch(B) {
    const { c, f, half, e, tier, ba, fr, low } = B, R0 = half + 5, R1 = half + 13, n = 15, cols = tier > 2 ? ['#e2b957', '#f7ecd2'] : ['#7fae86', '#f4ecda'], far = e > 0 ? 0 : Math.PI, cut = e > 0 ? Math.PI * .2 : Math.PI * .8, near = e > 0 ? Math.PI : 0, k = i => cols[i % 2];
    vault(ba, c, f, -5, 5, R0, R1, far, cut, 3, k); vault(fr, c, f, -5, 5, R0, R1, cut, near, 12, i => k(i + 1));
    const t = P(c, f, 0, 0, R1 * .92 + 9), z = c.z * (1 + tier * .12); fr.fillStyle = tone('#5f9270', -.05); fr.beginPath(); fr.arc(t[0], t[1], 11 * z, 0, TAU); fr.fill(); fr.fillStyle = tone('#f8f1df', 0); fr.beginPath(); fr.arc(t[0], t[1], 9 * z, 0, TAU); fr.fill(); fr.fillStyle = tone('#6fa57d', 0); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; fr.beginPath(); fr.arc(t[0] + Math.cos(a) * 3.4 * z, t[1] + Math.sin(a) * 3.4 * z, 3 * z, 0, TAU); fr.fill(); } rod(fr, t, [t[0] + 2 * z, t[1] + 7 * z], 1.2 * z, tone('#6fa57d', 0));
    if (tier) for (const s of [-1, 1]) B.flags.push([spot(f, 0, s * (R1 - 1)), 14, s > 0 ? '#e0b45a' : '#7fae86']); if (tier > 1) for (let i = 1; i < 8; i++) if (i !== 4) B.bulbs.push([spot(f, 0, Math.cos(i / 8 * Math.PI) * (R1 + 2)), Math.sin(i / 8 * Math.PI) * (R1 + 2) * .92]);
    cast(low, c, rect(f, -5, 5, -R1, R1), 16); },
  dish(B) {
    const { c, f, half, b, tier, ba, low } = B, q = ba, p = spot(f, 0, b * (half + 22)), m = frame(...p, f.a); box(q, c, m, -13, 13, -9, 9, 0, 8, '#d9dcd8').forEach(s => { for (const u of [.2, .6]) decal(q, s, u, u + .2, .3, .75, tone('#6f8f9a', .1)); }); if (tier) box(q, c, m, -8, 8, -6.5, 6.5, 8, 13, '#e9e6de'); const h = tier ? 13 : 8; cyl(q, c, ...p, 3.4, 2.6, h, h + 9, tier > 2 ? GILT : '#a4a9aa');
    B.dish = { p, h: h + 12, r: 12 + tier * 1.6, col: tier > 2 ? '#ecd191' : '#f4f0e6' }; if (tier > 1) B.flags.push([spot(m, -11, -7), 8, '#7fa3a8'], [spot(m, 11, -7), 8, ACCENT]); cast(low, c, rect(m, -13, 13, -9, 9), 12); cast(low, c, ngon(...p, 9, 10), h + 20, h + 6); },
  echo(B) {
    const { c, f, half, e, tier, ba, fr, low } = B, L = 21, R0 = half + 3, R1 = half + 9, cols = tier > 2 ? ['#e2bd66', '#f3e2b8'] : ['#8e86a8', '#a49cbb'], far = e > 0 ? 0 : Math.PI, near = e > 0 ? Math.PI : 0, down = Math.sin(f.a + Math.atan2(c.s, c.c)) > 0 ? 1 : -1;
    const mouth = Array.from({ length: 17 }, (_, i) => P(c, f, down * L, Math.cos(i / 16 * Math.PI) * R0, Math.sin(i / 16 * Math.PI) * R0 * .92)); poly(ba, mouth, rgba('#3c364c', .62));
    vault(fr, c, f, -L, L, R0, R1, far, near, 14, () => cols[0]); for (const l of tier ? [-12, 0, 12] : [0]) vault(fr, c, f, l - 2, l + 2, R1, R1 + 1.4, far, near, 14, () => cols[1], false); vault(fr, c, f, down * L - 2, down * L + 2, R0, R1 + 2.4, far, near, 14, () => cols[1]);
    for (let i = 0; i < 1 + tier; i++) { fr.strokeStyle = tone(cols[0], -.1); fr.lineWidth = 2 * c.z; fr.lineCap = 'round'; const p = P(c, f, 0, 0, R1 * .92 + 9); fr.beginPath(); fr.arc(p[0], p[1] + 4 * c.z, (3 + i * 4) * c.z, -2.3, -.85); fr.stroke(); } if (tier) for (const s of [-1, 1]) B.flags.push([spot(f, down * L, s * (R1 + 1)), 6, s > 0 ? '#e0b45a' : ACCENT]);
    cast(low, c, rect(f, -L, L, -R1, R1), 14); },
};
function building(S, j, p) {
  const t = S.t, tier = Math.min(3, Math.floor(p.l / 10)), id = p.kind + tier + '/' + S.key, had = S.built[j]; if (had && had.id === id) return had;
  const f = frame(t.px[p.i], t.py[p.i], t.ang[p.i]), m = S.sites[j], c0 = S.cam, reach = (t.half + 66) * c0.z, up = (t.half + 66) * TILT * c0.z + 92 * c0.z, x = Math.floor(X(f.x, f.y, c0) - reach), y = Math.floor(Y(f.x, f.y, 0, c0) - up), w = Math.ceil(reach * 2), h = Math.ceil(up + (t.half + 66) * TILT * c0.z), d = S.dpr;
  const c = { ...c0, x: c0.x - x, y: c0.y - y }, make = (r = [0, 0, w, h], k = d) => { const e = document.createElement('canvas'); e.box = r; e.width = Math.ceil(r[2] * k); e.height = Math.ceil(r[3] * k); const q = e.getContext('2d', { willReadFrequently: k < 1 }); q.setTransform(k, 0, 0, k, -r[0] * k, -r[1] * k); return q; };
  const used = q => { const { width: a, height: b } = q.canvas, m = q.getImageData(0, 0, a, b).data; let x0 = a, y0 = b, x1 = -1, y1 = -1; for (let v = 0, i = 3; v < b; v++) for (let u = 0; u < a; u++, i += 4) if (m[i]) { x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); } return x1 < 0 ? null : [(x0 - 1) * 8, (y0 - 1) * 8, (x1 - x0 + 3) * 8, (y1 - y0 + 3) * 8]; };
  const B = { id, x, y, w, h, base: Y(f.x, f.y, 0, c0), tier, kind: p.kind, c, f, half: t.half, e: m.e, b: m.b, ba: make(undefined, 1 / 8), fr: make(undefined, 1 / 8), low: new Path2D(), flags: [], bulbs: [], seats: [], over: !!OVER[p.kind] };
  KINDS[p.kind](B); const ba = used(B.ba), fr = used(B.fr); Object.assign(B, { ba: make(ba || [0, 0, 1, 1]), fr: make(fr || [0, 0, 1, 1]), low: new Path2D(), flags: [], bulbs: [], seats: [] }); // a tiny trial first shows how big the pictures must be
  KINDS[p.kind](B); B.back = B.ba.canvas; B.front = fr && B.fr.canvas;
  const ends = [m.e, -m.e].map(s => Y(...spot(f, 0, s * (t.half + 6)), 0, c0)); B.yBack = B.over ? ends[0] - (p.kind === 'echo' ? 12 * c0.z : 0) : m.b === m.e ? Y(...spot(f, 0, m.b * (t.half + 9)), 0, c0) : ends[1] + 8 * c0.z;
  B.yFront = ends[1] + 2; if (p.kind === 'echo') B.yFront = Math.max(...rect(f, -21, 21, -t.half * .4, t.half * .4).map(q => Y(...q, 0, c0))); S.built[j] = B; return B;
}

// ---------- The live scene ----------
let S = null, vw = 0, vh = 0, dpr = 1, sx = 0, sy = 0, snap = true, veil = 0, plots = [], bump = new Float32Array(LD.PLOTS), bits = [], pops = [], calm = false, trail = [], folk = [], hotAt = null, mortar = [], slow = 0, detail = 1, weak = false, now = 0;
let cam = { z: 1, x: 0, y: 0, c: 1, s: 0 };
const cloud = document.createElement('canvas'), beam = document.createElement('canvas');
{ cloud.width = cloud.height = 128; const q = cloud.getContext('2d'); for (const [x, y, r] of [[44, 70, 40], [74, 58, 44], [92, 74, 34]]) { const m = q.createRadialGradient(x, y, 0, x, y, r); m.addColorStop(0, 'rgba(70,84,60,.5)'); m.addColorStop(1, 'rgba(70,84,60,0)'); q.fillStyle = m; q.fillRect(0, 0, 128, 128); }
  beam.width = 128; beam.height = 96; const b = beam.getContext('2d'), m = b.createRadialGradient(0, 48, 4, 0, 48, 126); m.addColorStop(0, 'rgba(255,232,184,.75)'); m.addColorStop(1, 'rgba(255,232,184,0)'); b.fillStyle = m; b.beginPath(); b.moveTo(0, 40); b.lineTo(128, 6); b.lineTo(128, 90); b.lineTo(0, 56); b.fill(); }
function person(shirt, pose, px) {
  const e = document.createElement('canvas'), u = px / 16; e.width = Math.ceil(12 * u); e.height = Math.ceil(19 * u); const q = e.getContext('2d'); q.scale(u, u); q.lineCap = 'round'; const s = tone(shirt, 0);
  q.fillStyle = rgba(C.shadow, .22); q.beginPath(); q.ellipse(7, 17.4, 4.4, 1.5, 0, 0, TAU); q.fill(); q.strokeStyle = tone(shirt, -.1); q.lineWidth = 2; q.beginPath(); if (pose) { q.moveTo(4, 10); q.lineTo(1.6, 4.6); q.moveTo(8, 10); q.lineTo(10.4, 4.6); } else { q.moveTo(3.6, 10.4); q.lineTo(2.4, 13.6); q.moveTo(8.4, 10.4); q.lineTo(9.6, 13.6); } q.stroke();
  q.fillStyle = s; q.beginPath(); q.roundRect(2.9, 8, 6.2, 9.6, 3); q.fill(); q.fillStyle = tone(shirt, -.16); q.beginPath(); q.roundRect(6.4, 8.4, 2.7, 9, [0, 3, 3, 0]); q.fill(); q.fillStyle = tone(pick(['#e8c3a0', '#c99a76', '#9a6f55'], shirt.charCodeAt(2) * 7 % 10 / 10), 0); q.beginPath(); q.arc(6, 5, 3.1, 0, TAU); q.fill(); return e;
}
function bake(o) {
  const t = o.track, w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return false;
  const d = weak ? 1 : Math.min(window.devicePixelRatio || 1, 2), key = [t.seed, t.shape, t.half, t.N, o.world, w, h, d, !!o.follow, o.pad.join('.')].join(); if (S && S.key === key) return true;
  const fresh = !S || S.t !== t || S.world !== o.world; C = LAND[o.world] || LAND[0]; vw = w; vh = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d);
  const f = fit(t, w, h, o.pad); let W = w, H = h;
  if (o.follow) { const z = clamp(Math.min(w / 430, h / 300), 1.15, 2.3), m = 210 * z; f.z = Math.max(z, f.z); W = Math.ceil(Math.max(w, (f.x1 - f.x0) * f.z + m * 2)); H = Math.ceil(Math.max(h, (f.y1 - f.y0) * f.z + m * 2)); f.x = W / 2 - (f.x0 + f.x1) / 2 * f.z; f.y = H / 2 - (f.y0 + f.y1) / 2 * f.z; }
  const R = Math.min(d, Math.sqrt(9e6 / (W * H))); bg.width = Math.round(W * R); bg.height = Math.round(H * R);
  S = { key, t, world: o.world, cam: f, W, H, R, dpr: d, q: bg.getContext('2d', { alpha: false }), plots: o.plots.map(p => p.i), pad: o.follow ? [0, 0, 0, 0] : o.pad, crowd: true, stamps: new Map(), built: [], carZ: Math.max(f.z * 1.28, 1.02) };
  paint(S); S.fans.forEach(p => { p.y0 = Y(p.x, p.y, 0, f); p.x0 = X(p.x, p.y, f); });
  const pads = []; S.sites = o.plots.map(p => { const e = Math.cos(t.ang[p.i]) * f.c - Math.sin(t.ang[p.i]) * f.s > 0 ? -1 : 1, clear = s => { let m = 1e9; for (const [l, w] of [[0, 34], [-20, 34], [20, 34], [0, 22]]) { const a = t.ang[p.i], [x, y] = at(t, p.i, s * (t.half + w)); m = Math.min(m, S.far(x + Math.cos(a) * l, y + Math.sin(a) * l) - t.half - w); } const q = at(t, p.i, s * (t.half + 22)); return m - (pads.some(k => Math.hypot(k[0] - q[0], k[1] - q[1]) < 46) ? 40 : 0); };
    const b = clear(e) >= -12 || clear(e) >= clear(-e) ? e : -e; pads.push(at(t, p.i, b * (t.half + 22))); return { e, b }; }); // beside the road means the far side, unless another stretch of road or another plot is there
  const px = Math.max(8, 11.5 * f.z); folk = C.folk.map(k => [person(blend(k, C.ground, .2), 0, px * d), person(blend(k, C.ground, .2), 1, px * d)]); folk.px = px; snap = true; if (fresh) { bits = []; pops = []; trail = []; veil = o.calm ? 0 : 1; bump.fill(0); } return true;
}
const mix = (c, k, f) => c['o' + k] === undefined ? c[k] : c['o' + k] + (c[k] - c['o' + k]) * f;
function turn(c, f) { if (c.oa === undefined) return c.a; const d = c.a - c.oa; return c.oa + Math.atan2(Math.sin(d), Math.cos(d)) * f; }
function anchor(j) { const p = plots[j]; if (!S || !p) return null; const over = OVER[p.kind] && p.state === 'built', m = S.sites[j] || { b: 1 }, q = over ? [S.t.px[p.i], S.t.py[p.i]] : at(S.t, p.i, m.b * (S.t.half + 22)); return { x: X(q[0], q[1], cam), y: Y(q[0], q[1], over ? 14 : p.state === 'built' ? 12 : 0, cam) }; }
function chip(q, x, y, text, size, fill, ink) { q.font = `700 ${size}px ${FONT}`; q.textAlign = 'center'; q.textBaseline = 'middle'; const w = Math.max(q.measureText(text).width + size * .95, size * 1.6), h = size * 1.6; q.fillStyle = fill; q.beginPath(); q.roundRect(x - w / 2, y - h / 2, w, h, h / 2); q.fill(); q.fillStyle = ink; q.fillText(text, x, y + size * .06); }
function flags(B, sec) { const z = cam.z; for (const [p, h, col] of B.flags) { const u = X(...p, cam), v = Y(...p, h, cam), top = v - 13 * z, w = calm ? 0 : Math.sin(sec * 5 + u) * 1.4 * z; rod(g, [u, v], [u, top], Math.max(1, z), tone('#a89a86', 0)); g.fillStyle = tone(col, 0); g.beginPath(); g.moveTo(u, top); g.quadraticCurveTo(u + 4.5 * z, top + w, u + 9.5 * z, top + 2.6 * z - w); g.lineTo(u, top + 6 * z); g.fill(); } }
function extras(B, j, sec, o, hop) { // what moves on a building
  const z = cam.z; if (B.kind === 'stand') { const w = folk.px * .72, h = folk.px * 1.14; for (const [p, up, c] of B.seats) { const jump = calm ? 0 : Math.abs(Math.sin(sec * 8 + p[0] + p[1])) * (hop + o.thrill * .8) * 4 * z; g.drawImage(folk[c][jump > z ? 1 : 0], X(...p, cam) - w / 2, Y(...p, up, cam) - h * .82 - jump, w, h); } }
  if (B.crane) { const { m, h, to } = B.crane, a = [X(...m, cam), Y(...m, h, cam)], b = [X(...to, cam), Y(...to, h, cam)], s = calm ? 0 : Math.sin(sec * 1.3 + j) * 2.4 * z, d = (10 + hop * 10) * z; rod(g, a, b, 3 * z, tone('#e0a94e', 0)); rod(g, b, [b[0] + s, b[1] + d], Math.max(.8, z * .8), tone('#7d7468', 0)); g.fillStyle = tone(ACCENT, 0); g.beginPath(); g.arc(b[0] + s, b[1] + d, 2.2 * z, 0, TAU); g.fill(); }
  if (B.dish) dish(g, cam, ...B.dish.p, B.dish.h, calm ? 1.4 : sec * .5 + j + hop * 2, B.dish.r, B.dish.col);
  if (B.screen) { const s = B.screen.map(p => [p[0] + B.x - sx, p[1] + B.y - sy]), wild = o.frenzy ? 1 : o.thrill, k = calm ? 0 : sec, hue = ['#7fb0ae', '#e0a35c', '#d98f9f', '#8f9fd0']; poly(g, s, wild > .55 ? hue[(k * 3 | 0) % 4] : blend('#4c5a66', '#7fb0ae', Math.min(1, wild + hop * .4)));
    if (wild > .55) { const m = onSide(s, .5, .5), r = 9 * z * (1 + .2 * Math.sin(k * 14)); g.fillStyle = '#fff6df'; star(g, m[0], m[1], r, k * 1.5); } for (let i = 0; i < 9; i++) { const v = .14 + (.2 + wild * .55) * Math.abs(Math.sin(k * (1.4 + wild * 5) + i * 1.9)); decal(g, s, .08 + i * .095, .145 + i * .095, .1, Math.min(.9, .1 + v), wild > .55 ? 'rgba(255,246,223,.6)' : '#e9dcc0'); } }
  if (B.hoop) { const { R, col } = B.hoop, f = B.f; for (let i = 0; i < 7; i++) { const a = (i / 7 + (calm ? 0 : sec * .16) % 1) % 1 * Math.PI, p = spot(f, 0, Math.cos(a) * R); g.fillStyle = rgba(tone(col, .7), .95); g.beginPath(); g.arc(X(...p, cam), Y(...p, 2 + Math.sin(a) * R * .98, cam), (1.7 + hop * 1.6) * z, 0, TAU); g.fill(); } }
  for (let i = 0; i < B.bulbs.length; i++) { const [p, h] = B.bulbs[i], on = calm || (sec * 2 + i | 0) % 3; g.fillStyle = on ? '#ffe7ac' : '#d9b978'; g.beginPath(); g.arc(X(...p, cam), Y(...p, h, cam), 1.8 * z, 0, TAU); g.fill(); }
  flags(B, sec);
}
function star(q, x, y, r, a = 0) { q.beginPath(); for (let i = 0; i < 10; i++) { const k = i % 2 ? r * .46 : r, b = a + i / 10 * TAU - Math.PI / 2; q.lineTo(x + Math.cos(b) * k, y + Math.sin(b) * k); } q.fill(); }
function glint(q, x, y, r) { q.beginPath(); for (let i = 0; i < 8; i++) { const k = i % 2 ? r * .22 : r, b = i / 8 * TAU; q.lineTo(x + Math.cos(b) * k, y + Math.sin(b) * k); } q.fill(); }
function plotPads(o, sec) { // empty plots, drawn on the ground
  const t = S.t; plots.forEach((p, j) => {
    const m = S.sites[j], move = o.swap && (p.state === 'built' || p.state === 'open'); if (!m || p.state === 'hidden' || (p.state === 'built' && !move && o.sel !== j && api.hover !== j)) return;
    const over = p.state === 'built' && OVER[p.kind], [x, y] = over ? [t.px[p.i], t.py[p.i]] : at(t, p.i, m.b * (t.half + 22)), on = o.sel === j || api.hover === j, beat = calm ? .5 : .5 + .5 * Math.sin(sec * 2.6 + j), l = over ? 28 : 25, w = over ? t.half + 9 : 13;
    ground(g, cam, dpr); g.translate(x, y); g.rotate(t.ang[p.i]); g.beginPath(); g.roundRect(-l, -w, l * 2, w * 2, 8); const line = C.dark ? '#fff3dd' : C.ink;
    if (p.state === 'next') { g.fillStyle = rgba(line, .06); g.fill(); g.strokeStyle = rgba(line, .16); g.lineWidth = 1.2; g.stroke(); flat(g, dpr); const u = X(x, y, cam), v = Y(x, y, 0, cam), s = Math.max(.8, cam.z * .9); g.fillStyle = rgba(line, .34); g.beginPath(); g.roundRect(u - 3.6 * s, v - 1.5 * s, 7.2 * s, 5.6 * s, 1.4 * s); g.fill(); g.strokeStyle = rgba(line, .34); g.lineWidth = 1.4 * s; g.beginPath(); g.arc(u, v - 1.8 * s, 2.2 * s, Math.PI, TAU); g.stroke(); return; }
    g.fillStyle = on ? rgba(ACCENT, .22) : rgba('#fffaf0', p.state === 'open' ? .34 + beat * .14 : .16); g.fill(); g.strokeStyle = on || move ? ACCENT : rgba(line, .5); g.lineWidth = on ? 2.4 : 1.8; g.setLineDash([7, 6]); g.stroke(); g.setLineDash([]); flat(g, dpr);
    if (p.state === 'open') { const u = X(x, y, cam), v = Y(x, y, 0, cam) - 1, r = clamp(9.5 * cam.z, 8.5, 13) * (1 + beat * .09); g.fillStyle = rgba(C.shadow, .22); g.beginPath(); g.ellipse(u + 1.5, v + 2.5, r, r, 0, 0, TAU); g.fill(); g.fillStyle = on ? ACCENT : PAPER; g.beginPath(); g.arc(u, v, r, 0, TAU); g.fill(); g.strokeStyle = on ? PAPER : ACCENT; g.lineWidth = r * .24; g.lineCap = 'round'; g.beginPath(); g.moveTo(u - r * .45, v); g.lineTo(u + r * .45, v); g.moveTo(u, v - r * .45); g.lineTo(u, v + r * .45); g.stroke(); }
  }); flat(g, dpr);
}
function boost(p, sec, hop, tier) { // the pad: a strip of moving arrows
  const t = S.t, h = t.half - 5; ground(g, cam, dpr); g.translate(t.px[p.i], t.py[p.i]); g.rotate(t.ang[p.i]); g.fillStyle = rgba(tier > 2 ? '#c99a3e' : '#4f8f96', .3 + hop * .35); g.beginPath(); g.roundRect(-24, -h, 48, h * 2, 7); g.fill(); g.lineCap = g.lineJoin = 'round'; g.lineWidth = 4.6;
  for (let i = 0; i < 4; i++) { const k = calm ? i / 4 : (i / 4 + sec * .55) % 1, l = -20 + k * 34; g.strokeStyle = rgba(tier > 2 ? '#ffe9b0' : '#f4fbf4', (.25 + .75 * Math.sin(k * Math.PI)) * .95); g.beginPath(); g.moveTo(l, -h * .52); g.lineTo(l + 9, 0); g.lineTo(l, h * .52); g.stroke(); } flat(g, dpr);
}
function boat(x, y, v, a, sec) {
  const bob = calm ? 0 : Math.sin(sec * 1.4 + v * 9), f = frame(x, y, a), z = cam.z, pt = (l, w, h) => P(cam, f, l, w, h + bob * .6), hullAt = (k, h) => [[-12 * k, -4.6 * k], [6 * k, -4.6 * k], [14 * k, 0], [6 * k, 4.6 * k], [-12 * k, 4.6 * k]].map(p => spot(f, p[0], p[1]));
  g.fillStyle = rgba('#4d7f8a', .28); g.beginPath(); g.ellipse(X(x, y, cam) + 5 * z, Y(x, y, 0, cam) + 2 * z, 16 * z, 6 * z, 0, 0, TAU); g.fill(); solid(g, cam, hullAt(.86), hullAt(1), bob * .6, 4.6 + bob * .6, pick(['#c9705a', '#f6eee0', '#4f7f92'], v), '#ecdcc0');
  const m = pt(1, 0, 4), top = pt(1, 0, 34); rod(g, m, top, 1.1 * z, tone('#9a8064', 0)); poly(g, [pt(0, 0, 32), pt(-11, 0, 7), pt(0, 0, 7)], '#fbf6ea', z); poly(g, [pt(2.4, 0, 28), pt(12, 0, 7), pt(2.4, 0, 7)], pick(['#e7b6a0', '#a9cdd0', '#efd69a'], v), z);
}
// Small signs of life, made from the clock alone. under: on the ground, below the cars.
function life(o, sec, under) {
  const w = S.world, z = cam.z, still = calm, n = m => Math.round(m * detail);
  if (under) {
    if (w === 0 && !still) for (let i = 0; i < 2; i++) { const s = (230 + i * 70) * z, u = ((sec * (7 + i * 3) + i * 620) % (S.W + s * 2)) - s - sx, v = S.H * (.22 + i * .5) - s * .3 - sy; g.globalAlpha = .22; g.drawImage(cloud, u, v, s, s * .62); g.globalAlpha = 1; }
    if (w === 1 && !still) for (let i = 0; i < 2; i++) { const x = ((sec * (26 + i * 9) + i * 800) % 1900) - 350, y = 120 + i * 430 + Math.sin(x / 90) * 26, h = Math.abs(Math.sin(sec * 3.2 + i)) * 7, u = X(x, y, cam), v = Y(x, y, h + 5, cam); g.fillStyle = rgba(C.shadow, .18); g.beginPath(); g.ellipse(u + 3 * z, Y(x, y, 0, cam), 6 * z, 2.6 * z, 0, 0, TAU); g.fill(); g.strokeStyle = tone('#a98256', 0); g.lineWidth = 1.1 * z; for (let j = 0; j < 4; j++) { g.beginPath(); g.ellipse(u, v, 6 * z, 2.6 * z + j * z, sec * 4 + j * .8, 0, TAU); g.stroke(); } }
    if (S.waves) { g.lineCap = 'round'; g.lineWidth = Math.max(1, 1.4 * z); for (let b = 0; b < 4; b++) { g.strokeStyle = `rgba(236,247,243,${.14 + .4 * Math.pow(still ? .7 : .5 + .5 * Math.sin(sec * 1.1 + b * 1.57), 2)})`; g.beginPath(); S.waves.forEach((p, i) => { if (i % 4 !== b) return; const u = X(p.x, p.y, cam) + (still ? 0 : Math.sin(sec * .5 + i) * 4), v = Y(p.x, p.y, 0, cam), s = (4 + p.v * 5) * z; g.moveTo(u - s * 1.3, v); g.quadraticCurveTo(u, v - s * .5, u + s * 1.3, v); }); g.stroke(); } for (const b of S.boats) { const d = still ? 0 : Math.sin(sec * .09 + b.v * 9) * 22; boat(b.x + Math.cos(b.a) * d, b.y + Math.sin(b.a) * d, b.v, b.a, sec); } }
    if (S.cracks && !still) { ground(g, cam, dpr); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = rgba('#f0a060', .12 + .12 * Math.sin(sec * 1.3)); g.lineWidth = 6; g.stroke(S.cracks); flat(g, dpr); }
    if (S.stars && !still) for (let i = 0; i < 16 && i < S.stars.length; i++) { const p = S.stars[i], a = Math.sin(sec * 1.2 + i * 2); if (a > 0) { g.fillStyle = `rgba(255,250,238,${a * .8})`; glint(g, p[0] - sx, p[1] - sy, p[2] * 2.6); } }
    return;
  }
  for (const p of S.lives) {
    if (p.kind === 'mill') { const u = X(p.x, p.y, cam) - 2 * z, v = Y(p.x, p.y, 41, cam) + 4 * z, a = still ? .5 : sec * .55; for (let i = 0; i < 4; i++) { const b = a + i * Math.PI / 2, c = Math.cos(b), s = Math.sin(b), q = (l, w) => [u + (c * l - s * w) * z, v + (s * l + c * w) * z]; poly(g, [q(6, 0), q(26, 0), q(26, 6), q(6, 5)], '#fbf5e9'); rod(g, [u, v], q(26, 0), 1.3 * z, tone('#a08468', 0)); } g.fillStyle = tone('#a08468', 0); g.beginPath(); g.arc(u, v, 2 * z, 0, TAU); g.fill(); }
    else if (p.kind === 'smoke' && !still) for (let i = 0; i < 6; i++) { const k = (sec * .13 + i / 6 + p.v) % 1; g.fillStyle = w === 6 ? `rgba(150,136,130,${.3 * Math.sin(k * Math.PI)})` : `rgba(250,244,234,${.5 * Math.sin(k * Math.PI)})`; g.beginPath(); g.arc(X(p.x, p.y, cam) + (k * k * 20 + Math.sin(k * 5 + i) * 2) * z * p.s * .6, Y(p.x, p.y, p.h, cam) - k * 30 * z * Math.sqrt(p.s) , (2 + k * 5) * z * p.s * .8, 0, TAU); g.fill(); }
    else if (p.kind === 'beacon') { const a = still ? .6 : Math.max(0, Math.sin(sec * 2 + p.v * 9)); g.fillStyle = rgba('#e88f86', a); g.beginPath(); g.arc(X(p.x, p.y, cam), Y(p.x, p.y, p.h, cam), 1.8 * z, 0, TAU); g.fill(); }
    else if (p.kind === 'embers' && !still) for (let i = 0; i < n(16); i++) { const k = (sec * (.16 + i % 5 * .02) + i * .37) % 1, u = X(p.x, p.y, cam) + (Math.sin(i * 7) * p.r * (.6 + k * 2.2) + Math.sin(sec * 2 + i) * 3) * z, v = Y(p.x, p.y, p.h, cam) - (k * 74 - k * k * 20) * z; g.fillStyle = rgba('#f3a463', (1 - k) * .9); g.beginPath(); g.arc(u, v, (1.8 - k) * Math.max(.8, z), 0, TAU); g.fill(); }
  }
  if (still) return;
  if (w === 3) { g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); for (let i = 0; i < n(70); i++) { const k = 1 + i % 3, u = ((i * 137.5 + Math.sin(sec * .6 + i) * 16 + sec * 5 * k) % (vw + 20)) - 10, v = ((i * 91.7 + sec * 15 * k) % (vh + 20)) - 10, s = .8 + k * .5; g.moveTo(u + s, v); g.arc(u, v, s, 0, TAU); } g.fill(); }
  if (w === 5) for (let i = 0; i < n(18); i++) { const u = ((i * 173 + sec * 16 + Math.sin(sec * .9 + i) * 26) % (vw + 30)) - 15, v = ((i * 97 + sec * (17 + i % 4 * 5)) % (vh + 30)) - 15; g.fillStyle = ['#b4573c', '#d9a04c', '#c9743f'][i % 3]; g.beginPath(); g.ellipse(u, v, 3.2, 1.2 + Math.abs(Math.sin(sec * 2 + i)) * 1.2, sec * 1.1 + i, 0, TAU); g.fill(); }
  if (w === 6) for (let i = 0; i < n(20); i++) { const k = (sec * .07 + i * .173) % 1, u = (i * 211 % vw) + Math.sin(sec + i) * 12, v = vh * (1.02 - k * .9) - (i * 53 % 60); g.fillStyle = rgba('#eb9a5e', Math.sin(k * Math.PI) * .55); g.beginPath(); g.arc(u, v, 1.3, 0, TAU); g.fill(); }
  if (w === 2) for (let i = 0; i < 3; i++) { const u = ((sec * 22 + i * 37) % (vw + 500)) - 100 + i * 24, v = vh * .16 + i * 16 + Math.sin(sec * .5 + i) * 14, k = Math.sin(sec * 5 + i) * 2.4; g.strokeStyle = 'rgba(253,250,243,.95)'; g.lineWidth = 1.8; g.lineCap = 'round'; g.beginPath(); g.moveTo(u - 7, v - k); g.quadraticCurveTo(u - 3, v - 3.4, u, v); g.quadraticCurveTo(u + 3, v - 3.4, u + 7, v - k); g.stroke(); }
}
function sparks(dt) { // particles live in the world: x, y on the ground, h above it
  bits = bits.filter(b => (b.t -= dt) > 0); for (const b of bits) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.vh -= b.g * dt; b.h += b.vh * dt; if (b.h < 0) { b.h = 0; b.vx *= .7; b.vy *= .7; b.vh = 0; } const u = X(b.x, b.y, cam), v = Y(b.x, b.y, b.h, cam), k = Math.min(1, b.t / b.T); g.globalAlpha = Math.min(1, k * 1.8); g.fillStyle = b.col;
    if (b.shape === 'puff') { g.globalAlpha = k * .7; g.beginPath(); g.arc(u, v, b.s * (1.6 - k) * S.carZ, 0, TAU); g.fill(); } else if (b.shape === 'star') glint(g, u, v, b.s * (.4 + k)); else if (b.shape === 'coin') { g.beginPath(); g.ellipse(u, v, b.s * Math.max(.25, Math.abs(Math.cos(b.t * 9 + b.a))), b.s, 0, 0, TAU); g.fill(); }
    else if (b.shape === 'ring') { g.strokeStyle = b.col; g.lineWidth = 3 * k + .5; g.beginPath(); g.ellipse(u, v, b.s * (1.15 - k) * S.carZ, b.s * (1.15 - k) * TILT * S.carZ, 0, 0, TAU); g.stroke(); } else { g.save(); g.translate(u, v); g.rotate(b.a + b.t * 7); g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2 * (.5 + Math.abs(Math.cos(b.t * 9)))); g.restore(); }
  } g.globalAlpha = 1;
}
const spray = (n, x, y, shape, cols, o) => { if (calm) return; for (let i = 0; i < n && bits.length < 340; i++) { const a = Math.random() * TAU, v = (o.v || 30) * (.4 + Math.random()); bits.push({ x, y, h: o.h || 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vh: (o.up || 0) * (.6 + Math.random() * .7), g: S && S.world === 7 ? (o.g || 0) * .35 : o.g || 0, t: (o.t || .8) * (.7 + Math.random() * .5), T: o.t || .8, s: (o.s || 4) * (.7 + Math.random() * .6), a, col: cols[i % cols.length], shape }); } };
function confetti(x, y, n) { spray(n, x, y, 'bit', ['#d98a6a', '#e6bd66', '#7fb0ae', '#f6efe0', '#b392b8'], { v: 44, up: 95, g: 130, t: 1.3, s: 6, h: 10 }); }

function draw(o) {
  if (!bake(o)) return; const start = performance.now(), t = S.t, f = o.mix, dt = Math.min(o.dt || 0, .1), sec = (now = o.now) / 1000, lead = o.lead, B0 = S.cam; calm = !!o.calm; plots = o.plots; if (cv.style.background !== C.ground) cv.style.background = C.ground;
  if (o.follow && lead) { const lx = mix(lead, 'x', f), ly = mix(lead, 'y', f), a = turn(lead, f) + Math.atan2(B0.s, B0.c), [pt, pr, pb, pl] = o.pad, tx = clamp(X(lx, ly, B0) + Math.cos(a) * 40 - (pl + vw - pr) / 2, 0, S.W - vw), ty = clamp(Y(lx, ly, 0, B0) + Math.sin(a) * 26 - (pt + vh - pb) / 2, 0, S.H - vh), k = snap || calm ? 1 : 1 - Math.exp(-dt * 5); sx += (tx - sx) * k; sy += (ty - sy) * k; } else sx = sy = 0;
  snap = false; cam = { z: B0.z, c: B0.c, s: B0.s, x: B0.x - sx, y: B0.y - sy }; const z = cam.z;
  g.setTransform(1, 0, 0, 1, 0, 0); if (sx || sy || S.R !== dpr) g.drawImage(bg, sx * S.R, sy * S.R, vw * S.R, vh * S.R, 0, 0, cv.width, cv.height); else g.drawImage(bg, 0, 0); flat(g, dpr);
  life(o, sec, true); plotPads(o, sec); flat(g, dpr);
  // Buildings: shadows first, then everything upright sorted by how near it is.
  const list = [], hops = plots.map((p, j) => { const k = bump[j]; bump[j] = Math.max(0, k - dt / .45); return calm ? 0 : k; });
  const pic = (e, B, hop) => { const s = 1 + Math.sin(hop * Math.PI) * .07, [bx, by] = e.box, u = B.x + bx - sx, v = B.base - sy - (B.base - B.y - by) * s, w = e.width / dpr, h = e.height / dpr * s; g.drawImage(e, u, v, w, h); if (hop > .5) { g.globalAlpha = (hop - .5) * .5; g.globalCompositeOperation = 'lighter'; g.drawImage(e, u, v, w, h); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; } };
  plots.forEach((p, j) => { if (p.state !== 'built' || !KINDS[p.kind] || !S.sites[j]) return; const B = building(S, j, p); if (B.x - sx > vw || B.y - sy > vh || B.x + B.w < sx || B.y + B.h < sy) return; g.translate(B.x - sx, B.y - sy); g.fillStyle = rgba(C.shadow, C.dark ? .4 : .2); g.fill(B.low); flat(g, dpr); if (p.kind === 'pad') boost(p, sec, hops[j], B.tier); if (B.front) list.push([B.yBack - sy, 0, () => pic(B.back, B, hops[j])], [B.yFront - sy, 0, () => { pic(B.front, B, hops[j]); extras(B, j, sec, o, hops[j]); }]); else list.push([B.yBack - sy, 0, () => { pic(B.back, B, hops[j]); extras(B, j, sec, o, hops[j]); }]); });
  // The lead car leaves a soft ribbon behind it.
  const moving = lead && lead.alive !== false && !lead.done; if (moving) { const p = [mix(lead, 'x', f), mix(lead, 'y', f)], q = trail[trail.length - 1]; if (q && Math.hypot(q[0] - p[0], q[1] - p[1]) > 60) trail = []; if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 3) trail.push(p); if (trail.length > 26) trail.shift(); } else trail = [];
  if (trail.length > 2 && !calm) { ground(g, cam, dpr); g.lineCap = 'round'; for (let i = 1; i < trail.length; i++) { g.strokeStyle = rgba(C.dark ? '#ffdcae' : ACCENT, i / trail.length * .3); g.lineWidth = 2 + i / trail.length * 7; g.beginPath(); g.moveTo(...trail[i - 1]); g.lineTo(...trail[i]); g.stroke(); } flat(g, dpr); }
  if (o.rays && moving && lead.rays) { const x = mix(lead, 'x', f), y = mix(lead, 'y', f), a = turn(lead, f), col = C.dark ? '#ffe9c4' : INK; ground(g, cam, dpr); g.lineCap = 'round'; g.lineWidth = 1.3 / z; for (let i = 0; i < o.rays; i++) { const u = x + Math.cos(a + LD.RAYS[i]) * lead.rays[i], v = y + Math.sin(a + LD.RAYS[i]) * lead.rays[i]; g.strokeStyle = rgba(col, .26); g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke(); g.fillStyle = rgba(ACCENT, .85); g.beginPath(); g.arc(u, v, 2.6 / z, 0, TAU); g.fill(); } flat(g, dpr); }
  // What the AI is learning: scorch marks where cars crashed, a line as far as it ever got, and the hardest spot.
  const T = o.learn; hotAt = null; if (T) {
    ground(g, cam, dpr); g.lineCap = 'round'; for (const c of T.marks) { const age = T.run - c.g; if (age > 7) continue; g.strokeStyle = rgba(C.dark ? '#ffd9b0' : INK, .34 * (1 - age / 8)); g.lineWidth = 2; g.beginPath(); g.moveTo(c.x - 4, c.y - 4); g.lineTo(c.x + 4, c.y + 4); g.moveTo(c.x + 4, c.y - 4); g.lineTo(c.x - 4, c.y + 4); g.stroke(); }
    if (T.far > 12) { const i = (t.start + T.far) % t.N, a = at(t, i, -t.half), b = at(t, i, t.half); g.setLineDash([5, 6]); g.strokeStyle = PAPER; g.lineWidth = 4.5; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.strokeStyle = ACCENT; g.lineWidth = 2.4; g.stroke(); g.setLineDash([]); }
    if (T.hot) { const k = calm ? .5 : sec * .8 % 1; g.strokeStyle = rgba(ACCENT, T.busy ? .8 : 1 - k); g.lineWidth = 3; g.beginPath(); g.arc(T.hot.x, T.hot.y, T.busy ? 24 : 14 + k * 18, 0, TAU); g.stroke(); hotAt = [X(T.hot.x, T.hot.y, cam), Y(T.hot.x, T.hot.y, 0, cam)]; }
    flat(g, dpr); if (T.far > 12) { const i = (t.start + T.far) % t.N, p = at(t, i, t.half + 7), u = X(...p, cam), v = Y(...p, 0, cam), top = v - 24 * Math.max(z, .8); rod(g, [u, v], [u, top], 2, C.dark ? '#d9d2c4' : '#7d6f60'); g.fillStyle = ACCENT; g.beginPath(); g.moveTo(u, top); g.lineTo(u + 13, top + 4.5); g.lineTo(u, top + 9); g.fill(); }
  }
  for (const k of t.rocks) { const v = Y(k.x, k.y, 0, cam), u = X(k.x, k.y, cam); if (u > -40 && v > -40 && u < vw + 40 && v < vh + 40) list.push([v, 0, () => { const s = blockOf(S, k); g.drawImage(s, u - s.r, v - s.r * 1.2, s.r * 2, s.r * 2); }]); }
  const near = new Uint8Array(t.N), skin = MODELS[o.skin] ? o.skin : 'hatch'; let leader = null;
  for (const e of o.cars) { const c = e.car, a0 = turn(c, f), x = mix(c, 'x', f) - Math.sin(a0) * (e.side || 0), y = mix(c, 'y', f) + Math.cos(a0) * (e.side || 0), u = X(x, y, cam), v = Y(x, y, 0, cam); if (e.kind !== 'ghost' && c.v > 20) for (let k = -4; k <= 4; k++) near[(c.i + k + t.N) % t.N] = 1; const m = { e, u, v, x, y, a: turn(c, f) }; if (e.kind === 'lead' || c === lead) leader = m; if (u > -50 && v > -50 && u < vw + 50 && v < vh + 50) list.push([v + (m === leader ? 10 * S.carZ : e.kind === 'ghost' ? -2 : 0), 1, m]); }
  if (C.dark ) { // headlights: the leader and a few more, spread out, so that a bunch of cars does not turn white
    const lit = []; g.globalCompositeOperation = 'lighter'; for (const m of [leader, ...list.map(e => e[1] === 1 && e[2].e.kind !== 'ghost' && e[2])]) { if (!m || lit.length > 6 || lit.some(q => Math.hypot(q.x - m.x, q.y - m.y) < 60)) continue; lit.push(m); ground(g, cam, dpr); g.translate(m.x, m.y); g.rotate(m.a); g.globalAlpha = m === leader ? .42 : .24; g.drawImage(beam, 9, -30, 84, 60); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; flat(g, dpr); }
  const shown = Math.min(S.fans.length, o.fans > 0 ? Math.round((24 + Math.max(0, o.fans - 14) * 3.6) * detail) : 0), fw = folk.px * .75, fh = folk.px * 19 / 16; for (let i = 0; i < shown; i++) { const p = S.fans[i], u = p.x0 - sx, v = p.y0 - sy; if (u > -20 && v > -20 && u < vw + 20 && v < vh + 40) list.push([v, 2, p]); }
  list.sort((a, b) => a[0] - b[0]);
  for (const [v, k, m] of list) {
    if (!k) m(); else if (k === 1) { const s = stamp(S, m.e.kind, skin, m.a); g.globalAlpha = m.e.kind === 'ghost' ? .32 : m.e.wait ? .5 : 1; g.drawImage(s, m.u - s.r, m.v - s.r - 3 * S.carZ, s.r * 2, s.r * 2); g.globalAlpha = 1; if (m.e.kind === 'gold' && !calm) { const n = (sec * .9 + m.e.car.i * .013) % 1; g.fillStyle = `rgba(255,250,226,${Math.sin(n * Math.PI)})`; glint(g, m.u + (n - .5) * 14 * S.carZ, m.v - 8 * S.carZ, 5.5 * S.carZ * Math.sin(n * Math.PI)); } }
    else { const e = calm ? 0 : o.frenzy ? .35 + .9 * Math.max(0, Math.sin(sec * 4 - m.x0 * .012)) : near[m.i] ? 1 : o.thrill * .7, // in a frenzy a wave runs through the crowd
      hop = e > .12 ? Math.abs(Math.sin(sec * 7.5 + m.ph)) * 5.5 * e * Math.max(z, .6) : 0; g.drawImage(folk[m.c][hop > 1.6 ? 1 : 0], m.x0 - sx - fw / 2, v - fh * .9 - hop, fw, fh); }
  }
  life(o, sec, false); if ((o.frenzy || o.thrill > .8) && !calm && shown && Math.random() < dt * (o.frenzy ? 22 : 9)) { const p = S.fans[Math.random() * shown | 0]; confetti(p.x, p.y, 4); }
  mortar = []; for (const [v, k, m] of list) if (k === 1 && m.e.kind !== 'ghost') { mortar.push([m.u, m.v, m.e.car]); if (m.e.car.pet) { const u = m.u, w = m.v - 17 * S.carZ, s = Math.max(1, S.carZ); g.fillStyle = PAPER; g.beginPath(); g.arc(u, w, 10 * s, 0, TAU); g.fill(); g.fillStyle = '#437186'; poly(g, [[u - 7 * s, w - 1.5 * s], [u, w - 5 * s], [u + 7 * s, w - 1.5 * s], [u, w + 2 * s]], '#437186'); g.fillRect(u - 3.6 * s, w + .6 * s, 7.2 * s, 3.6 * s); } }
  sparks(dt); if (leader && !leader.e.car.pet && moving && !o.race) { const y = leader.v - 21 * S.carZ - (calm ? 0 : Math.sin(sec * 3.4) * 1.8), x = leader.u; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - 4.5, y - 6.5); g.lineTo(x + 4.5, y - 6.5); g.lineTo(x, y); g.closePath(); g.strokeStyle = PAPER; g.lineWidth = 5; g.stroke(); g.strokeStyle = g.fillStyle = ACCENT; g.lineWidth = 2; g.stroke(); g.fill(); }
  if (o.race) for (const [, k, m] of list) if (k === 1) { const you = m.e.kind === 'lead'; chip(g, m.u, m.v - 22 * S.carZ, m.e.label || (you ? 'You' : m.e.kind), 11, you ? ACCENT : 'rgba(247,245,241,.92)', you ? PAPER : INK); }
  plots.forEach((p, j) => { if (p.state === 'built' && (o.sel >= 0 || api.hover === j)) { const a = anchor(j); if (a) chip(g, a.x, a.y + (OVER[p.kind] ? 14 + 14 * z : 12 + 22 * z), String(p.l), 12, o.sel === j ? ACCENT : PAPER, o.sel === j ? PAPER : INK); } });
  pops = pops.filter(p => (p.t += dt) < p.T); for (const p of pops) { const k = p.t / p.T, y = Y(p.x, p.y, 20, cam) - (calm ? 14 : (1 - Math.pow(1 - k, 3)) * 34); g.globalAlpha = Math.min(1, k * 9, (1 - k) * 3.2); if (p.big) chip(g, X(p.x, p.y, cam), y, p.text, 15, ACCENT, '#fffaf2'); else chip(g, X(p.x, p.y, cam), y, p.text, 12, 'rgba(247,245,241,.9)', INK); } g.globalAlpha = 1;
  if (veil > 0) { veil -= dt / .5; g.globalAlpha = clamp(veil, 0, 1); g.fillStyle = C.ground; g.fillRect(0, 0, vw, vh); g.globalAlpha = 1; }
  slow = slow * .96 + (performance.now() - start) * .04; if (slow > 9 && detail > .6) { detail = Math.max(.6, detail * .85); slow = 5; weak = detail <= .6; } else if (slow < 4 && detail < 1) detail = Math.min(1, detail + dt * .03); // fewer fans and flakes on slow machines
}

// Small still pictures for the map and the garage. They borrow the palette and give it back.
const borrow = (world, fn) => { const was = [C, dusk, cam]; C = LAND[world] || LAND[0]; try { return fn(); } finally { [C, dusk, cam] = was; } };
function sheet(el) { const w = el.clientWidth || el.width, h = el.clientHeight || el.height, d = Math.min(window.devicePixelRatio || 1, 2); if (!w || !h) return null; el.width = Math.round(w * d); el.height = Math.round(h * d); return { q: el.getContext('2d'), w, h, d }; }
const roads = new Map();
const api = {
  canvas: cv, hover: -1, draw,
  stop(j) { if (j >= 0 && j < bump.length && bump[j] < .4) bump[j] = 1; },
  pop(x, y, text, big = false) {
    const young = pops.filter(p => p.t < .18 && Math.hypot(p.x - x, p.y - y) < 70); if (!big && young.length) { if (!young[0].big) young[0].text = text; return; }
    if (pops.length >= 7) { const i = pops.findIndex(p => !p.big); if (!big) return; pops.splice(Math.max(0, i), 1); } pops.push({ x, y, text: String(text), big, t: 0, T: big ? 1.3 : .9 });
  },
  burst(x, y, kind) {
    if (!S) return; if (kind === 'crash') { spray(6, x, y, 'puff', [blend(C.ground, '#fffaf0', .45), blend(C.ground, C.shadow, .12)], { v: 22, up: 14, t: .8, s: 5 }); spray(4, x, y, 'bit', ['#d98a6a', C.kerb], { v: 48, up: 60, g: 190, t: .7, s: 4 }); }
    else if (kind === 'saved') { spray(1, x, y, 'ring', [C.dark ? '#bfe0c4' : '#6fa57d'], { v: 0, t: .7, s: 24, h: 0 }); spray(6, x, y, 'star', ['#a9cfae', '#f6f3e4'], { v: 26, up: 40, g: 40, t: .8, s: 6 }); }
    else if (kind === 'line') confetti(x, y, 34); else if (kind === 'star') { spray(1, x, y, 'ring', ['#e6bd66'], { v: 0, t: .8, s: 30, h: 0 }); spray(14, x, y, 'star', ['#f3d58a', '#fffaf0', '#e6bd66'], { v: 44, up: 60, g: 60, t: 1.1, s: 8 }); }
    else if (kind === 'boost') spray(5, x, y, 'puff', ['#fff3dd', '#f0c3a9'], { v: 16, up: 8, t: .6, s: 5 });
    else if (kind === 'coin') spray(7, x, y, 'coin', ['#e6bd66', '#d9a548'], { v: 26, up: 90, g: 210, t: .9, s: 4 });
  },
  fireworks(n = 6) { // rockets over random places on the road
    if (!S || calm) return; const t = S.t; for (let i = 0; i < n; i++) setTimeout(() => { if (!S || S.t !== t) return; const j = Math.random() * t.N | 0, h = 40 + Math.random() * 60, col = [['#e6bd66', '#fffaf0'], ['#d98a6a', '#f6d9c4'], ['#7fb0ae', '#e2f3ee'], ['#b392b8', '#f1e2f5']][i % 4]; spray(26, t.px[j], t.py[j], i % 2 ? 'star' : 'bit', col, { v: 62, up: 46, g: 62, t: 1.4, s: 6, h }); }, i * 210 + Math.random() * 90); },
  at: j => anchor(j) || { x: 0, y: 0 }, screen: (x, y) => ({ x: X(x, y, cam), y: Y(x, y, 0, cam) }),
  car(px, py) { let best = null, d = 30; for (const [u, v, c] of mortar) { const k = Math.hypot(u - px, v - 4 - py); if (k < d) { d = k; best = c; } } return best; }, // the car under a finger
  hot: (px, py) => !!hotAt && Math.hypot(hotAt[0] - px, hotAt[1] - py) < 30,
  hit(px, py) { let best = -1, near = 1e9; plots.forEach((p, j) => { if (p.state === 'hidden') return; const a = anchor(j); if (!a) return; const d = Math.hypot(a.x - px, a.y - py); if (d < Math.max(24, 32 * cam.z) && d < near) { near = d; best = j; } }); return best; },
  tint: w => { const p = LAND[w] || LAND[0]; return { ground: p.ground, ink: p.ink, dark: !!p.dark }; },
  preview(el, world, seed = 1) {
    const e = sheet(el); if (!e) return; const id = world + ':' + seed; if (!roads.has(id)) roads.set(id, LD.makeTrack(seed, LD.WORLDS[world].shape, 30)); const t = roads.get(id);
    borrow(world, () => { const c = fit(t, e.w, e.h, [e.h * .02, 0, e.h * .02, 0], e.w >= e.h ? [-.36] : [1.2]), V = { q: e.q, cam: c, W: e.w, H: e.h, R: e.d, dpr: e.d, t, world, plots: [], pad: [0, 0, 0, 0], stamps: new Map(), carZ: Math.max(c.z * 1.6, .5) }; paint(V); });
  },
  portrait(el, skin, world = 0) {
    const e = sheet(el); if (!e) return; borrow(world, () => { dusk = 0; const { q, w, h, d } = e, z = Math.min(w / 29, h / 35), a = .62, c = { z, c: 1, s: 0, x: w * .49, y: h * .72 }, f = frame(0, 0, a); q.clearRect(0, 0, el.width, el.height); q.setTransform(d, 0, 0, d, 0, 0); q.fillStyle = 'rgba(70,62,58,.18)'; const p = new Path2D(); cast(p, c, rect(f, -10.5, 11, -6, 6), 8); q.fill(p); drawCar(q, c, 0, 0, a, skin); });
  },
};
return api;
})();

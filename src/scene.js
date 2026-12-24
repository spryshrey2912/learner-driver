const L = LD;
// The racing scene: an angled ink drawing of the track, baked once per track, with cars and people on top.
// Ground points are turned by cam.c/cam.s, squashed by TILT; height moves them straight up the screen.
const Scene = (() => {
'use strict';
const TAU = Math.PI * 2, TILT = .62, FAST = 120 / 3.6 / L.METRE, cv = document.createElement('canvas'), g = cv.getContext('2d', { alpha: false }), bg = document.createElement('canvas');
cv.id = 'cv'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'The track seen from above, with every car on it');
const DAY = { ink: '#0c0c0c', paper: '#fff', ground: '#fff', mow: '#f5f5f3', road: '#ebebe8', side: '#d2d2ce', roof: '#fff', shadow: '#0c0c0c1f', mark: '#9c9c97', tuft: '#b9b9b4', crowd: '#0c0c0c', halo: '#fff', tree: '#fff', treeDark: '#c9c9c4', lead: '#0c0c0c', leadLine: '#fff', body: '#fff', elite: '#a9a9a4' };
const NIGHT = { ink: '#dcdad2', paper: '#0d0f12', ground: '#0d0f12', mow: '#11141a', road: '#23272e', side: '#2f343d', roof: '#1a1e24', shadow: '#00000080', mark: '#767c86', tuft: '#2b313a', crowd: '#8d929b', halo: '#0d0f12', tree: '#171b21', treeDark: '#0a0c0f', lead: '#fffdf4', leadLine: '#0d0f12', body: '#59606b', elite: '#8b929d' };
let C = DAY, B = null, cam = { z: 1, x: 0, y: 0, c: 1, s: 0 }, key = '', vw = 0, vh = 0, dpr = 1, bdpr = 1, sx = 0, sy = 0, snap = true, night = false, track = null;
let crowd = [], gate = null, folk = [], sprites = new Map(), bits = [], pops = [], puffs = [], trail = [], lead = null, leadAt = 0, cheer = 0, flash = [], slow = 0, detail = 1, still = false, W = 0, H = 0;
const X = (x, y, c = cam) => c.x + (x * c.c - y * c.s) * c.z, Y = (x, y, h = 0, c = cam) => c.y + ((x * c.s + y * c.c) * TILT - h) * c.z;
const ground = (q, r) => q.setTransform(r * cam.z * cam.c, r * cam.z * TILT * cam.s, -r * cam.z * cam.s, r * cam.z * TILT * cam.c, r * cam.x, r * cam.y);
const flat = (q, r) => q.setTransform(r, 0, 0, r, 0, 0);
function path(q, t) { q.beginPath(); for (let i = 0; i < t.N; i++) q.lineTo(t.px[i], t.py[i]); q.closePath(); }
function poly(q, p, fill, line) { q.beginPath(); for (let i = 0; i < p.length; i += 2) q.lineTo(p[i], p[i + 1]); q.closePath(); if (fill) { q.fillStyle = fill; q.fill(); } if (line) { q.strokeStyle = line; q.stroke(); } }
// An upright box turned by a: l and w are extents along and across a, h bottom and top.
function box(q, c, x, y, a, l0, l1, w0, w1, h0, h1, top, side, line) {
  const k = Math.cos(a), s = Math.sin(a), px = [], py = [], up = (h1 - h0) * c.z;
  for (const [l, w] of [[l0, w0], [l1, w0], [l1, w1], [l0, w1]]) { const u = x + k * l - s * w, v = y + s * l + k * w; px.push(X(u, v, c)); py.push(Y(u, v, h0, c)); }
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (px[j] < px[i]) poly(q, [px[i], py[i], px[j], py[j], px[j], py[j] - up, px[i], py[i] - up], side, line); }
  poly(q, [px[0], py[0] - up, px[1], py[1] - up, px[2], py[2] - up, px[3], py[3] - up], top, line);
}

// ---------- Cars: drawn once per angle, then stamped ----------
const LOOK = {
  lead: () => ({ body: C.lead, side: night ? '#b9b6ae' : '#3c3c3a', line: '#0c0c0c', trim: C.leadLine, tyre: night && '#dcdad2' }), learner: () => ({ body: C.body, side: night ? '#3b4049' : '#c4c4bf', line: C.ink, trim: C.ink }), elite: () => ({ body: C.elite, side: night ? '#5d636d' : '#80807b', line: C.ink, trim: C.ink }),
  Mabel: () => ({ body: '#c8c8c3', side: '#92928d', line: '#0c0c0c', trim: '#0c0c0c' }), Otto: () => ({ body: '#6b6b68', side: '#474745', line: '#0c0c0c', trim: '#fff' }), Priya: () => ({ body: '#fff', side: '#d0d0cb', line: '#0c0c0c', trim: '#6b6b68' }),
};
const PARTS = [ // l0 l1 w0 w1 h0 h1 paint
  [-8.4, -4.4, -6, -3.5, 0, 3.8, 'tyre'], [-8.4, -4.4, 3.5, 6, 0, 3.8, 'tyre'], [4.4, 8, -5.8, -3.6, 0, 3.4, 'tyre'], [4.4, 8, 3.6, 5.8, 0, 3.4, 'tyre'],
  [-9, 5, -2.8, 2.8, .8, 4.2, 'body'], [-4.4, 2.2, -4.8, 4.8, .8, 3.6, 'body'], [5, 11.6, -1.4, 1.4, .8, 2.8, 'body'], [10, 12, -5.2, 5.2, .4, 1.5, 'trim'], [-5.5, .2, -1.7, 1.7, 4.2, 6.6, 'trim'], [-10.8, -8.8, -4.8, 4.8, 5, 7.4, 'body'],
];
function drawCar(q, c, x, y, a, look) {
  const k = Math.cos(a), s = Math.sin(a), order = PARTS.map(p => { const l = (p[0] + p[1]) / 2, w = (p[2] + p[3]) / 2; return [Y(x + k * l - s * w, y + s * l + k * w, 0, c) + p[4] * .6 * c.z, p]; }).sort((m, n) => m[0] - n[0]);
  q.lineJoin = 'round';
  for (const [, p] of order) { const paint = p[6]; box(q, c, x, y, a, ...p.slice(0, 6), paint === 'tyre' ? look.tyre || (night ? '#050607' : '#0c0c0c') : paint === 'trim' ? look.trim : look.body, paint === 'tyre' ? look.tyre || (night ? '#050607' : '#2c2c2b') : paint === 'trim' ? look.trim : look.side, look.line); }
}
const ANGLES = 96;
function stamp(kind, a) {
  const n = ((Math.round(a / TAU * ANGLES) % ANGLES) + ANGLES) % ANGLES, id = kind + n; let e = sprites.get(id); if (e) return e;
  const z = cam.z * Math.max(1, .8 / cam.z), r = 17 * z; e = document.createElement('canvas'); e.r = r; e.width = e.height = Math.ceil(r * 2 * dpr);
  const q = e.getContext('2d'); q.scale(dpr, dpr); const c = { z, c: cam.c, s: cam.s, x: r, y: r + 2 * z }; q.lineWidth = Math.max(.7, Math.min(1.3, z * .55));
  const k = Math.cos(n / ANGLES * TAU), s = Math.sin(n / ANGLES * TAU), sh = []; for (const [l, w] of [[-10, -6], [12, -5], [12, 5], [-10, 6]]) sh.push(X(k * l - s * w + 2, s * l + k * w + 3, c), Y(k * l - s * w + 2, s * l + k * w + 3, 0, c)); poly(q, sh, C.shadow);
  if (kind === 'lead') { const h = C.halo, lw = q.lineWidth; q.lineWidth = lw + (night ? 2 : 5); drawCar(q, c, 0, 0, n / ANGLES * TAU, { body: h, side: h, line: h, trim: h, tyre: h }); q.lineWidth = lw; } // paper halo
  drawCar(q, c, 0, 0, n / ANGLES * TAU, (LOOK[kind] || LOOK.learner)()); sprites.set(id, e); return e;
}
function person(pose, px) {
  const e = document.createElement('canvas'), u = px / 16; e.width = Math.ceil(12 * u); e.height = Math.ceil(19 * u); const q = e.getContext('2d'); q.scale(u, u); q.lineCap = 'round';
  const limbs = pose ? [[6, 9, 2.6, 4.2], [6, 9, 9.4, 4.2], [5.2, 13, 4, 17], [6.8, 13, 8, 17]] : [[5, 8.6, 3.4, 12], [7, 8.6, 8.6, 12], [5.2, 13, 5, 17.2], [6.8, 13, 7, 17.2]];
  for (const [col, w] of [[C.halo, 1.6], [C.crowd, 0]]) { q.strokeStyle = q.fillStyle = col; q.lineWidth = 1.7 + w; for (const l of limbs) { q.beginPath(); q.moveTo(l[0], l[1]); q.lineTo(l[2], l[3]); q.stroke(); } q.lineWidth = 3.6 + w; q.beginPath(); q.moveTo(6, 9.4); q.lineTo(6, 12.4); q.stroke(); q.beginPath(); q.arc(6, 4.6, 2.9 + w / 2, 0, TAU); q.fill(); }
  return e;
}

// ---------- Baking a track ----------
const BOARDS = ['EPOCH OIL', 'TENSOR TYRES', 'GRADIENT GAS', 'BIAS BRAKES', 'LOSS & SONS', 'NEURON TEA'];
// What stands around each championship circuit; practice tracks are parkland.
const SCENERY = [['parked', 'parked', 'cone'], ['house', 'tree', 'house'], ['lamp', 'house', 'tree'], ['tent', 'tree', 'tent'], ['palm', 'palm', 'tent'], ['lamp', 'tower', 'lamp'], ['lorry', 'lamp', 'lorry'], ['tent', 'tower', 'tree'], ['tower', 'palm', 'tent'], ['tent', 'lamp', 'tree', 'tower']];
function bake(o) {
  const t = o.track, w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return false;
  const nt = o.league === 5 || o.night, d = Math.min(devicePixelRatio || 1, 2), fans = Math.min(w < 700 ? 900 : 2600, o.fans);
  const id = [t.seed, t.size, t.half, w, h, d, nt, o.follow, o.boards, o.stands, o.league, o.pad.join('.')].join(); if (id === key) return true;
  const same = key.split(',').slice(0, 2).join() === id.split(',').slice(0, 2).join(); key = id; night = nt; C = nt ? NIGHT : DAY; vw = w; vh = h; dpr = d; track = t; sprites.clear(); if (!same) { trail = []; puffs = []; pops = []; } snap = true;
  cv.width = Math.round(w * d); cv.height = Math.round(h * d);
  const [pt, pr, pb, pl] = o.pad; let best = null;
  for (const yaw of [-.36, .36, 1.2, -1.2]) {
    const c = Math.cos(yaw), s = Math.sin(yaw); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < t.N; i += 2) { const u = t.px[i] * c - t.py[i] * s, v = (t.px[i] * s + t.py[i] * c) * TILT; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    const z = Math.min((w - pl - pr) / (x1 - x0 + t.half * 2.6), Math.max(h - pt - pb, 90) / (y1 - y0 + t.half * 2.2), 2.2); if (!best || z > best.z * 1.04) best = { z, c, s, x0, x1, y0, y1 };
  }
  const f = best;
  if (o.follow) { const z = L.clamp(Math.min(w / 430, h / 300), 1.15, 2.3), m = 210 * z; f.z = Math.max(z, f.z); W = Math.max(w, (f.x1 - f.x0) * f.z + m * 2); H = Math.max(h, (f.y1 - f.y0) * f.z + m * 2); f.x = W / 2 - (f.x0 + f.x1) / 2 * f.z; f.y = H / 2 - (f.y0 + f.y1) / 2 * f.z; }
  else { W = w; H = h; f.x = (pl + w - pr) / 2 - (f.x0 + f.x1) / 2 * f.z; f.y = (pt + h - pb) / 2 - (f.y0 + f.y1) / 2 * f.z; }
  B = f; cam = { ...f }; bdpr = Math.min(d, Math.sqrt(12e6 / (W * H))); bg.width = Math.round(W * bdpr); bg.height = Math.round(H * bdpr);
  const q = bg.getContext('2d'), r = L.rng(t.seed + 9), lw = Math.max(.9, Math.min(1.8, cam.z * 1.15));
  flat(q, bdpr); q.fillStyle = C.ground; q.fillRect(0, 0, W, H); q.lineJoin = q.lineCap = 'round';
  const at = (i, off) => { i = (i % t.N + t.N) % t.N; const a = t.ang[i]; return [t.px[i] - Math.sin(a) * off, t.py[i] + Math.cos(a) * off]; }, GWc = Math.ceil(L.W / 4);
  const room = (x, y) => x < 0 || y < 0 || x >= L.W || y >= L.H ? 999 : t.dist[(y / 4 | 0) * GWc + (x / 4 | 0)];
  // Mown bands and grass.
  ground(q, bdpr); q.fillStyle = C.mow; q.save(); q.rotate(.5); for (let i = -30; i < 40; i += 2) q.fillRect(i * 58, -2500, 58, 5000); q.restore();
  const inv = (u, v) => { const a = (u - cam.x) / cam.z, b = (v - cam.y) / cam.z / TILT; return [a * cam.c + b * cam.s, -a * cam.s + b * cam.c]; };
  flat(q, bdpr); q.strokeStyle = C.tuft; q.lineWidth = Math.max(.8, cam.z * .8); q.beginPath();
  for (let n = 0; n < W * H / 5200; n++) { const u = r() * W, v = r() * H; if (room(...inv(u, v)) < t.half + 9) continue; const z = cam.z * 2.6; q.moveTo(u - z, v - z); q.lineTo(u, v); q.lineTo(u + z * .3, v - z * 1.5); q.moveTo(u, v); q.lineTo(u + z * 1.2, v - z * .8); } q.stroke();
  // Gravel outside the corners, shadow, tarmac, markings.
  ground(q, bdpr); q.fillStyle = C.mark; for (let i = 0; i < t.N; i++) if (Math.abs(t.curv[i]) > .011) for (let n = 0; n < 5; n++) { const [x, y] = at(i, -Math.sign(t.curv[i]) * (t.half + 8 + r() * 22)); if (room(x, y) > t.half + 7) q.fillRect(x + r() * 8, y + r() * 8, 1.3, 1.3); }
  q.save(); q.translate(6, 8); q.strokeStyle = C.shadow; path(q, t); q.lineWidth = t.half * 2 + 13; q.stroke(); q.restore();
  path(q, t); q.lineWidth = t.half * 2 + 6; q.strokeStyle = C.road; q.stroke();
  q.lineWidth = 1.3; q.setLineDash([10, 14]); q.strokeStyle = C.mark; q.stroke(); q.setLineDash([]);
  for (const e of [-1, 1]) { q.beginPath(); for (let i = 0; i <= t.N; i++) q.lineTo(...at(i, e * (t.half - 3.5))); q.strokeStyle = C.mark; q.lineWidth = 1; q.stroke(); }
  for (let i = 0; i < t.N; i++) if (Math.abs(t.curv[i]) > .0065) for (const e of [Math.sign(t.curv[i]), -Math.sign(t.curv[i])]) { // striped kerbs, wider on the inside of the bend
    const wd = e === Math.sign(t.curv[i]) ? 6 : 3.5, A = at(i, e * (t.half + 2)), D = at(i + 1, e * (t.half + 2)), E = at(i + 1, e * (t.half + 2 - wd)), F = at(i, e * (t.half + 2 - wd)); poly(q, [...A, ...D, ...E, ...F], i % 2 ? (night ? '#c9c7bf' : '#fff') : (night ? '#0a0c0f' : '#0c0c0c')); }
  for (let n = 0; n < 4; n++) { let i = Math.round(t.start + (n + .5) * t.N / 4); for (let k = 0; k < 40 && Math.abs(t.curv[i % t.N]) > .003; k++) i++; const [x, y] = at(i, t.half * .45); q.save(); q.translate(x, y); q.rotate(t.ang[i % t.N]); poly(q, [-9, -1.2, 3, -1.2, 3, -4, 11, 0, 3, 4, 3, 1.2, -9, 1.2], C.mark); q.restore(); }
  const si = t.start, sq = t.half / 4; q.save(); q.translate(t.px[si], t.py[si]); q.rotate(t.ang[si]); q.strokeStyle = night ? '#dcdad2' : '#0c0c0c'; q.lineWidth = 1.3;
  for (let a = 0; a < 3; a++) for (let b = 0; b < 8; b++) { q.fillStyle = (a + b) % 2 ? '#0c0c0c' : '#fff'; q.fillRect(14 + a * sq, -t.half + b * sq, sq, sq); }
  for (let n = 0; n < 4; n++) { q.beginPath(); const l = 10 - n * 20, v = n % 2 ? 6 : -t.half + 6; q.moveTo(l - 6, v); q.lineTo(l, v); q.lineTo(l, v + t.half - 12); q.lineTo(l - 6, v + t.half - 12); q.stroke(); } q.restore();
  // Everything upright, sorted back to front.
  flat(q, bdpr); const parts = [], used = [], put = (x, y, fn) => parts.push([Y(x, y), fn]), WALL = 8;
  for (const e of [-1, 1]) for (let i = 0; i < t.N; i++) {
    const A = at(i, e * (t.half + 3)), D = at(i + 1, e * (t.half + 3)), E = at(i + 1, e * (t.half + 7)), F = at(i, e * (t.half + 7));
    parts.push([Y(...A), () => {
      const p = [A, D, E, F].map(m => [X(...m), Y(...m)]), hh = WALL * cam.z, near = p[0][1] + p[1][1] > p[2][1] + p[3][1] ? [p[0], p[1]] : [p[3], p[2]], [m, n] = near;
      q.lineWidth = .7; poly(q, [m[0], m[1], n[0], n[1], n[0], n[1] - hh, m[0], m[1] - hh], C.side, C.side); q.strokeStyle = C.ink; q.lineWidth = lw; q.beginPath(); q.moveTo(...m); q.lineTo(...n); if (i % 3 === 0) { q.moveTo(...m); q.lineTo(m[0], m[1] - hh); } q.stroke();
      q.lineWidth = .7; poly(q, p.flatMap(m => [m[0], m[1] - hh]), C.roof, C.roof); q.strokeStyle = C.ink; q.lineWidth = lw; q.beginPath(); for (const [m, n] of [[p[0], p[1]], [p[3], p[2]]]) { q.moveTo(m[0], m[1] - hh); q.lineTo(n[0], n[1] - hh); } q.stroke();
    }]);
  }
  const shows = (x, y, m = 26) => { const u = X(x, y), v = Y(x, y); return u > m && u < W - m && v > m + 10 && v < H - 10; };
  const spot = (need, i0, gap, len = 24) => { for (let k = 0; k < t.N; k += 3) for (const e of [1, -1]) {
    const i = (i0 + k) % t.N, [x, y] = at(i, e * (t.half + need)), a = t.ang[i] + (e < 0 ? Math.PI : 0);
    if (Math.abs(t.curv[i]) < .008 && shows(x, y, 34) && [-len, 0, len].every(m => room(x + Math.cos(a) * m, y + Math.sin(a) * m) > t.half + need - 8) && !used.some(u => Math.hypot(u.x - x, u.y - y) < gap)) { const p = { x, y, a, i, l: len + 8, w: 20 }; used.push(p); return p; }
  } };
  crowd = []; const fan = (x, y, hh, i, walk) => crowd.push({ x, y, h: hh, i, Y: Y(x, y), ph: r() * TAU, walk, flag: r() < .035 });
  for (let n = 0; n < o.stands + (o.league === 9 ? 5 : 0); n++) {
    const p = spot(30, si + n * 9, 68, 26); if (!p) break; const cs = Math.cos(p.a), sn = Math.sin(p.a);
    put(p.x, p.y, () => { q.lineWidth = lw; [0, 1, 2, 3].sort((a, b) => (Y(p.x - sn * a, p.y + cs * a) - Y(p.x - sn * b, p.y + cs * b))).forEach(m => box(q, cam, p.x, p.y, p.a, -29, 29, -14 + m * 7, -7 + m * 7, 0, 5 + m * 6, C.roof, C.side, C.ink)); });
    for (let m = 0; m < 4; m++) for (let k = 0; k < 11; k++) if (r() < .88) { const l = -26 + k * 5.2, v = -10 + m * 7; fan(p.x + cs * l - sn * v, p.y + sn * l + cs * v, 5 + m * 6, p.i); }
  }
  for (let n = 0; n < o.boards; n++) {
    const p = spot(14, si + 20 + Math.round(n * t.N / 14.3), 62); if (!p) continue;
    parts.push([Y(p.x, p.y) + 1, () => {
      q.lineWidth = lw; box(q, cam, p.x, p.y, p.a, -25, 25, -1.5, 1.5, 0, 20, C.roof, C.roof, C.ink);
      let k = Math.cos(p.a), s = Math.sin(p.a); if (k * cam.c - s * cam.s < 0) { k = -k; s = -s; } const z = cam.z, ax = (k * cam.c - s * cam.s) * z, ay = (k * cam.s + s * cam.c) * TILT * z; if (ax < z * .3) return;
      q.setTransform(bdpr * ax, bdpr * ay, 0, bdpr * z, bdpr * X(p.x, p.y), bdpr * (Y(p.x, p.y) - 9 * z)); q.fillStyle = C.ink; q.fillRect(-23, -8, 46, 15); q.fillStyle = C.paper; q.font = '800 6.4px Archivo,Arial,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(BOARDS[n % 6], 0, 0, 42); flat(q, bdpr);
    }]);
  }
  // Tyre stacks guard the outside of the tightest bends.
  for (let i = 0, last = -99; i < t.N; i++) if (Math.abs(t.curv[i]) > .0155 && i - last > 3) { const e = -Math.sign(t.curv[i]), [x, y] = at(i, e * (t.half + 11.5)); if (room(x, y) < t.half + 9) continue; last = i; put(x, y, () => { q.lineWidth = lw * .8; for (let m = 0; m < 2; m++) { const u = X(x, y), v = Y(x, y, m * 3.6), z = cam.z * 4; q.fillStyle = night ? '#07080a' : '#1c1c1b'; q.strokeStyle = night ? '#6c727c' : '#fff'; q.beginPath(); q.ellipse(u, v - z * .5, z, z * TILT, 0, 0, TAU); q.fill(); q.stroke(); q.beginPath(); q.ellipse(u, v - z * .5, z * .4, z * .4 * TILT, 0, 0, TAU); q.stroke(); } }); }
  // Scenery keeps clear of the road, including the stretch of road it would hide behind it.
  const kinds = o.league >= 0 ? SCENERY[o.league] : ['tree', 'tree', 'tree', 'tent'], tall = { tree: 34, palm: 40, house: 40, tent: 24, tower: 62, lamp: 48, lorry: 22, parked: 10, cone: 8 };
  const lights = [], full = o.league === 9 ? 1.6 : 1, things = Math.min(70, W * H / (cam.z * cam.z) / 13000) * full;
  const free = (x, y, hh, wd) => { for (let m = 0; m <= hh; m += 9) for (const e of [-wd, 0, wd]) if (room(x - cam.s * m / TILT + cam.c * e, y - cam.c * m / TILT - cam.s * e) < t.half + 11) return false; return !used.some(u => Math.hypot(u.x - x, u.y - y) < u.l + wd + 4); };
  for (let n = 0, k = 0; n < things && k < things * 14; k++) {
    const kind = kinds[r() * kinds.length | 0], u = r() * W, v = r() * H, [x, y] = inv(u, v), size = .8 + r() * .5, wd = { house: 24, lorry: 24, tent: 18, tower: 9, lamp: 4, cone: 4 }[kind] || 13; if (!shows(x, y, 8) || !free(x, y, tall[kind] * size, wd)) continue; n++;
    used.push({ x, y, l: wd - 2, w: wd }); if (kind === 'lamp' || kind === 'tower') lights.push([x, y]); const a = r() < .5 ? 0 : 1.2, tw = r(); put(x, y, () => thing(q, kind, x, y, a, size, tw, lw));
  }
  parts.sort((a, b) => a[0] - b[0]).forEach(p => p[1]());
  if (night) { // pools of light, brightest along the road
    ground(q, bdpr); q.globalCompositeOperation = 'lighter'; const glow = (x, y, rad, a) => { const e = q.createRadialGradient(x, y, 0, x, y, rad); e.addColorStop(0, `rgba(255,244,214,${a})`); e.addColorStop(1, 'rgba(255,244,214,0)'); q.fillStyle = e; q.fillRect(x - rad, y - rad, rad * 2, rad * 2); };
    for (let i = 0; i < t.N; i += 16) glow(t.px[i], t.py[i], 95, .085); for (const p of lights) glow(...p, 70, .16); q.globalCompositeOperation = 'source-over';
  }
  // The crowd gathers in clumps along the walls and thins out behind.
  const w1 = r() * 9, w2 = r() * 9;
  for (let n = 0, k = 0; n < fans && k < fans * 12; k++) {
    const i = r() * t.N | 0, u = i / t.N * TAU, e = r() < .5 ? -1 : 1, dense = .5 + .5 * Math.sin(u * 5 + w1 + e) * Math.sin(u * 3 + w2); if (r() > .06 + dense * dense) continue;
    const walk = r() < .08, [x, y] = at(i, e * (t.half + 14 + (walk ? r() * 150 : Math.pow(r(), 1.7) * 62))); if (room(x, y) < t.half + 12 || used.some(p => { const m = x - p.x, b = y - p.y, d = m * m + b * b; if (p.a === undefined) return d < p.l * p.l; if (d > p.l * p.l + 400) return false; const l = m * Math.cos(p.a) + b * Math.sin(p.a), z = -m * Math.sin(p.a) + b * Math.cos(p.a); return Math.abs(l) < p.l && z > -17 && z < p.w; })) continue;
    fan(x, y, 0, i, walk); n++;
  }
  crowd.sort((a, b) => a.Y - b.Y); const px = Math.max(8.5, 14 * cam.z); folk = [person(0, px * d), person(1, px * d)]; folk.px = px; settle();
  gate = [at(si, -(t.half + 6)), at(si, t.half + 6)].map(([x, y]) => [x + Math.cos(t.ang[si]) * 18, y + Math.sin(t.ang[si]) * 18]);
  return true;
}
// Most fans stand still, so they are painted into the background; walkers, flag wavers and a few others stay live.
function settle() {
  const q = bg.getContext('2d'), w = folk.px * .75, h = folk.px * 19 / 16; flat(q, bdpr);
  crowd = crowd.filter(p => { if (p.walk || p.flag || p.ph < TAU * .2 * detail) return true; q.drawImage(folk[0], X(p.x, p.y, B) - w / 2, p.Y - p.h * B.z - h, w, h); });
}
function thing(q, kind, x, y, a, z, tw, lw) {
  const u = X(x, y), v = Y(x, y), m = cam.z * z; q.lineWidth = lw; q.strokeStyle = C.ink;
  const shade = (rx, ry) => { q.fillStyle = C.shadow; q.beginPath(); q.ellipse(u + rx * .45, v + ry * .4, rx, ry, 0, 0, TAU); q.fill(); };
  if (kind === 'tree') {
    shade(13 * m, 7 * m); q.fillStyle = C.ink; q.fillRect(u - 1.3 * m, v - 11 * m, 2.6 * m, 11 * m); const blob = (R, dx, dy) => { q.beginPath(); for (let k = 0; k <= 7; k++) { const n = k / 7 * TAU + tw * 6; q.arc(u + dx + Math.cos(n) * R * .55, v - 21 * m + dy + Math.sin(n) * R * .5, R * .55, n - 1.1, n + 1.1); } q.closePath(); };
    blob(13 * m, 0, 0); q.fillStyle = C.treeDark; q.fill(); q.stroke(); blob(9.5 * m, -2.4 * m, -2.6 * m); q.fillStyle = C.tree; q.fill(); q.lineWidth = lw * .7; q.beginPath(); q.arc(u + 3 * m, v - 19 * m, 7 * m, .1, 1.5); q.moveTo(u - 4 * m, v - 25 * m); q.arc(u - 6 * m, v - 25 * m, 3 * m, 0, 2); q.stroke();
  } else if (kind === 'palm') {
    shade(11 * m, 5 * m); q.lineWidth = 2.6 * m; q.beginPath(); q.moveTo(u, v); q.quadraticCurveTo(u + 5 * m, v - 18 * m, u + 2 * m, v - 34 * m); q.stroke(); q.lineWidth = lw; for (let k = 0; k < 7; k++) { const n = k / 7 * TAU + tw, ex = u + 2 * m + Math.cos(n) * 15 * m, ey = v - 32 * m + Math.sin(n) * 8 * m; q.beginPath(); q.moveTo(u + 2 * m, v - 34 * m); q.quadraticCurveTo((u + ex) / 2, v - 43 * m, ex, ey); q.quadraticCurveTo((u + ex) / 2 + 2 * m, v - 37 * m, u + 2 * m, v - 34 * m); q.fillStyle = k % 2 ? C.ink : C.tree; q.fill(); q.stroke(); }
  } else if (kind === 'house') {
    box(q, cam, x + 4, y + 6, a, -19 * z, 19 * z, -12 * z, 12 * z, 0, 0, C.shadow, C.shadow, 'transparent'); box(q, cam, x, y, a, -18 * z, 18 * z, -11 * z, 11 * z, 0, 16 * z, C.roof, C.side, C.ink); // pitched roof over the box
    const k = Math.cos(a), s = Math.sin(a), P = (l, w, hh) => [X(x + k * l - s * w, y + s * l + k * w), Y(x + k * l - s * w, y + s * l + k * w, hh)], e = 20 * z, f = 13 * z, h0 = 15 * z, h1 = 27 * z, faces = [[P(-e, -f, h0), P(e, -f, h0), P(e, 0, h1), P(-e, 0, h1)], [P(-e, f, h0), P(e, f, h0), P(e, 0, h1), P(-e, 0, h1)]].sort((m, n) => m[0][1] + m[1][1] - n[0][1] - n[1][1]);
    const gab = [[P(-18 * z, -11 * z, h0), P(-18 * z, 11 * z, h0), P(-18 * z, 0, h1)], [P(18 * z, -11 * z, h0), P(18 * z, 11 * z, h0), P(18 * z, 0, h1)]]; poly(q, faces[0].flat(), C.side, C.ink); gab.forEach(m => poly(q, m.flat(), C.side, C.ink)); poly(q, faces[1].flat(), night ? '#22272f' : '#0c0c0c', C.ink);
  } else if (kind === 'tent') {
    const k = [[-14, -14], [14, -14], [14, 14], [-14, 14]].map(([l, w]) => [X(x + l * z, y + w * z), Y(x + l * z, y + w * z)]), top = [u, v - 25 * m]; shade(17 * m, 9 * m); const f = k.map((p, n) => [p, k[(n + 1) % 4], n]).sort((m, n) => m[0][1] + m[1][1] - n[0][1] - n[1][1]); f.forEach(([p, n], j) => { poly(q, [p[0], p[1] - 7 * m, n[0], n[1] - 7 * m, ...top], j % 2 ? C.roof : C.side, C.ink); poly(q, [...p, ...n, n[0], n[1] - 7 * m, p[0], p[1] - 7 * m], C.roof, C.ink); });
    q.beginPath(); q.moveTo(...top); q.lineTo(u, v - 34 * m); q.stroke(); poly(q, [u, v - 34 * m, u + 9 * m, v - 31.5 * m, u, v - 29 * m], C.ink);
  } else if (kind === 'lamp') {
    shade(4 * m, 2 * m); q.lineWidth = 2 * m; q.beginPath(); q.moveTo(u, v); q.lineTo(u, v - 42 * m); q.lineTo(u + 9 * m, v - 45 * m); q.stroke(); q.fillStyle = night ? '#fff6d8' : C.ink; q.fillRect(u + 5 * m, v - 46 * m, 8 * m, 3 * m);
  } else if (kind === 'tower') {
    for (const [l, w] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) box(q, cam, x, y, a, l * z - 1, l * z + 1, w * z - 1, w * z + 1, 0, 42 * z, C.roof, C.side, C.ink); box(q, cam, x, y, a, -9 * z, 9 * z, -9 * z, 9 * z, 42 * z, 54 * z, C.roof, night ? '#fff1c4' : C.ink, C.ink); box(q, cam, x, y, a, -10 * z, 10 * z, -10 * z, 10 * z, 54 * z, 57 * z, C.roof, C.side, C.ink);
  } else if (kind === 'lorry') { box(q, cam, x, y, a, -20, 9, -6, 6, 2, 17, C.roof, C.side, C.ink); box(q, cam, x, y, a, 10, 18, -5.5, 5.5, 2, 13, C.ink, C.ink, C.paper); }
  else if (kind === 'parked') for (let n = -1; n < 2; n++) { box(q, cam, x, y + n * 13, 0, -10, 10, -4.6, 4.6, 1, 5, C.roof, C.side, C.ink); box(q, cam, x, y + n * 13, 0, -6, 4, -3.8, 3.8, 5, 8.5, C.roof, C.ink, C.ink); }
  else if (kind === 'cone') { poly(q, [u - 3 * m, v, u + 3 * m, v, u, v - 9 * m], C.ink, C.paper); }
}

// ---------- Every frame ----------
const mix = (c, k, f) => c['o' + k] === undefined ? c[k] : c['o' + k] + (c[k] - c['o' + k]) * f;
const puff = (x, y) => { if (!still && puffs.length < 40) puffs.push({ x, y, t: .7 }); };
const wide = (text, size) => { g.font = `700 ${size}px Archivo,Arial,sans-serif`; return g.measureText(text).width + size; };
function tag(x, y, text, size, solid, alpha = 1) {
  g.globalAlpha = alpha; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = wide(text, size), h = size * 1.55;
  g.fillStyle = solid ? C.ink : C.paper; g.fillRect(x - w / 2, y - h / 2, w, h); g.strokeStyle = solid ? C.paper : C.ink; g.lineWidth = 1.5; g.strokeRect(x - w / 2, y - h / 2, w, h); g.fillStyle = solid ? C.paper : C.ink; g.fillText(text, x, y + size * .08); g.globalAlpha = 1;
}
function draw(o) { // o: track, cars [{car, kind, tag, solid, wait}], lead, rays, mix, dt, now, calm, follow and the bake options
  if (!bake(o)) return; still = o.calm; const t = o.track, f = o.mix, now = o.now, dt = o.dt; lead = o.lead; const lx = mix(lead, 'x', f), ly = mix(lead, 'y', f);
  if (o.follow) { const ax = X(lx, ly, B) + Math.cos(lead.a + Math.atan2(B.s, B.c)) * 40, ay = Y(lx, ly, 0, B), [pt, , pb] = o.pad, tx = L.clamp(ax - vw / 2, 0, W - vw), ty = L.clamp(ay - (pt + vh - pb) / 2, 0, H - vh), k = snap || o.calm ? 1 : 1 - Math.exp(-dt * 5); sx += (tx - sx) * k; sy += (ty - sy) * k; } else sx = sy = 0;
  snap = false; cam.x = B.x - sx; cam.y = B.y - sy;
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(bg, sx * bdpr, sy * bdpr, vw * bdpr, vh * bdpr, 0, 0, cv.width, cv.height);
  ground(g, dpr); if (o.mark >= 0) { // the best run so far: a painted line, with a flag on the far wall
    const i = o.mark % t.N, k = -Math.sin(t.ang[i]), m = Math.cos(t.ang[i]), e = k * cam.s + m * cam.c > 0 ? -1 : 1, r = t.half - 3, P = [t.px[i] + k * e * (t.half + 5), t.py[i] + m * e * (t.half + 5)], u = X(...P), v = Y(...P, 8), z = Math.max(1, cam.z);
    g.beginPath(); g.moveTo(t.px[i] - k * r, t.py[i] - m * r); g.lineTo(t.px[i] + k * r, t.py[i] + m * r); g.lineCap = 'butt'; for (const [col, w] of [[C.paper, 6], [C.ink, 2.6]]) { g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
    flat(g, dpr); g.lineJoin = 'round'; g.beginPath(); g.moveTo(u, v); g.lineTo(u, v - 22 * z); g.lineTo(u + 12 * z, v - 18 * z); g.lineTo(u, v - 14 * z); g.strokeStyle = C.paper; g.lineWidth = 5; g.stroke(); g.strokeStyle = g.fillStyle = C.ink; g.lineWidth = 1.6; g.stroke(); g.fill(); ground(g, dpr);
  }
  if (lead.alive !== false && !lead.done) { trail.push([lx, ly]); if (trail.length > 40) trail.shift(); } else trail = [];
  g.lineCap = 'butt'; g.lineWidth = 3; g.strokeStyle = C.ink; for (let i = 1; i < trail.length; i++) { const [a, b] = trail[i - 1], [c, d] = trail[i]; if (Math.hypot(c - a, d - b) > 40) { trail = trail.slice(i); break; } g.globalAlpha = i / trail.length * .2; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); } g.globalAlpha = 1;
  if (!o.calm) { // ink streaks above 120 km/h
    g.beginPath(); for (const { car: c } of o.cars) if (c.alive !== false && !c.done && c.v > FAST) { const a = mix(c, 'a', f), k = Math.cos(a), s = Math.sin(a), x = mix(c, 'x', f), y = mix(c, 'y', f); for (let n = -1; n < 2; n++) { const w = n * 4.6, l = 11 + (c.v - FAST) * .2 * (1 + .35 * Math.sin(now / 45 + n * 2.1 + c.i)); g.moveTo(x - k * 14 - s * w, y - s * 14 + k * w); g.lineTo(x - k * (14 + l) - s * w, y - s * (14 + l) + k * w); } }
    g.lineWidth = 1.1; g.strokeStyle = C.ink; g.globalAlpha = .6; g.stroke(); g.globalAlpha = 1;
  }
  if (o.rays && lead.alive) { g.lineWidth = 1.3 / cam.z; g.strokeStyle = g.fillStyle = C.mark; for (let k = 0; k < o.rays; k++) { const a = lead.a + L.RAYS[k], u = lx + Math.cos(a) * lead.rays[k], v = ly + Math.sin(a) * lead.rays[k]; g.beginPath(); g.moveTo(lx, ly); g.lineTo(u, v); g.stroke(); g.beginPath(); g.arc(u, v, 3.4 / cam.z, 0, TAU); g.fill(); } }
  if (night) { g.globalCompositeOperation = 'lighter'; for (const { car: c, kind, tag } of o.cars) if ((tag || kind === 'lead') && c.alive !== false && !c.done) { const a = mix(c, 'a', f), x = mix(c, 'x', f), y = mix(c, 'y', f), e = g.createRadialGradient(x, y, 6, x, y, 78); e.addColorStop(0, 'rgba(255,246,214,.3)'); e.addColorStop(1, 'rgba(255,246,214,0)'); g.fillStyle = e; g.beginPath(); g.moveTo(x, y); g.arc(x, y, 78, a - .3, a + .3); g.fill(); } g.globalCompositeOperation = 'source-over'; }
  flat(g, dpr); const cars = o.cars.map(e => ({ ...e, sx: X(mix(e.car, 'x', f), mix(e.car, 'y', f)), sy: Y(mix(e.car, 'x', f), mix(e.car, 'y', f)) })).sort((a, b) => a.sy - b.sy), near = new Uint8Array(t.N), size = Math.max(1, .8 / cam.z);
  for (const { car: c } of cars) { if (c.alive !== false && c.v > 20) for (let k = -5; k <= 5; k++) near[(c.i + k + t.N) % t.N] = 1; if (c.crash && !c.puffed) { c.puffed = true; puff(c.x, c.y); } }
  const stampCar = e => { if (e.sx < -40 || e.sy < -40 || e.sx > vw + 40 || e.sy > vh + 40) return; const s = stamp(e.kind === 'out' ? 'learner' : e.kind, mix(e.car, 'a', f)); g.globalAlpha = e.kind === 'out' || e.wait ? .35 : 1; g.drawImage(s, e.sx - s.r, e.sy - s.r - 2 * cam.z * size, s.r * 2, s.r * 2); g.globalAlpha = 1; };
  const w = folk.px * .75, h = folk.px * 19 / 16, sec = now / 1000, all = cheer > now; let j = 0;
  for (const p of crowd) {
    const py = p.Y - sy; while (j < cars.length && cars[j].sy < py) stampCar(cars[j++]); const px = X(p.x, p.y); if (px < -20 || px > vw + 20 || py < -10 || py > vh + 50) continue;
    const up = (all || near[p.i]) && !o.calm, hop = up ? Math.abs(Math.sin(sec * 9 + p.ph)) * 5 * cam.z : 0, dx = p.walk && !o.calm ? Math.sin(sec * .35 + p.ph) * 14 * cam.z : 0, top = py - p.h * cam.z - h - hop;
    g.drawImage(folk[up && hop > 1 ? 1 : 0], px + dx - w / 2, top, w, h);
    if (p.flag && p.h + cam.z > 1) { const s = cam.z * 1.1, wv = o.calm ? 0 : Math.sin(sec * 7 + p.ph) * 2 * s; g.strokeStyle = g.fillStyle = C.crowd; g.lineWidth = 1; g.beginPath(); g.moveTo(px + w * .3, top + h * .5); g.lineTo(px + w * .3, top - 7 * s); g.stroke(); g.beginPath(); g.moveTo(px + w * .3, top - 7 * s); g.lineTo(px + w * .3 + 9 * s, top - 6 * s + wv); g.lineTo(px + w * .3, top - 1.5 * s); g.fill(); }
    if (night && up && !o.calm && Math.random() < .002) flash.push([px, top + h * .3, .12]);
  }
  while (j < cars.length) stampCar(cars[j++]);
  flash = flash.filter(p => (p[2] -= dt) > 0); g.fillStyle = '#fff'; for (const p of flash) { g.beginPath(); g.arc(p[0], p[1], 3.5, 0, TAU); g.fill(); }
  const G = gate.map(p => [X(...p), Y(...p)]), hh = 36 * cam.z, bb = 10 * cam.z; g.lineWidth = Math.max(1.2, 1.5 * cam.z); g.strokeStyle = C.ink; // the gantry goes over everything that drives under it
  for (const p of G) { g.beginPath(); g.rect(p[0] - 1.6 * cam.z, p[1] - hh, 3.2 * cam.z, hh); g.fillStyle = C.roof; g.fill(); g.stroke(); }
  const on = u => [G[0][0] + (G[1][0] - G[0][0]) * u, G[0][1] + (G[1][1] - G[0][1]) * u - hh]; for (let k = 0; k < 12; k++) for (let m = 0; m < 2; m++) { const a = on(k / 12), b = on((k + 1) / 12); poly(g, [a[0], a[1] + m * bb / 2, b[0], b[1] + m * bb / 2, b[0], b[1] + (m + 1) * bb / 2, a[0], a[1] + (m + 1) * bb / 2], (k + m) % 2 ? '#0c0c0c' : '#fff'); }
  { const a = on(0), b = on(1); poly(g, [...a, ...b, b[0], b[1] + bb, a[0], a[1] + bb], null, C.ink); }
  puffs = puffs.filter(p => (p.t -= dt) > 0); g.strokeStyle = C.ink; g.lineWidth = 1.4; for (const p of puffs) for (let k = 0; k < 5; k++) { const a = k * 1.26, d = (1 - p.t / .7) * 16 * cam.z; g.globalAlpha = p.t / .7; g.beginPath(); g.arc(X(p.x, p.y) + Math.cos(a) * d, Y(p.x, p.y, 4) + Math.sin(a) * d * .6 - d * .3, 3.5 * cam.z * (1.2 - p.t), 0, TAU); g.fillStyle = C.paper; g.fill(); g.stroke(); } g.globalAlpha = 1;
  const lead2 = cars.find(e => e.car === lead); if (lead2 && !lead2.tag && lead.alive !== false && !lead.done) { const y = lead2.sy - 19 * cam.z * size - (o.calm ? 0 : Math.abs(Math.sin(sec * 4)) * 3); g.fillStyle = C.ink; g.strokeStyle = C.paper; g.lineWidth = 2; g.beginPath(); g.moveTo(lead2.sx - 6, y - 8); g.lineTo(lead2.sx + 6, y - 8); g.lineTo(lead2.sx, y); g.closePath(); g.stroke(); g.fill(); }
  const placed = []; for (const e of cars.filter(e => e.tag).sort((a, b) => !!b.solid - !!a.solid || b.sy - a.sy)) { const s = e.solid ? 14 : 13, w = wide(e.tag, s); let y = e.sy - 22 * cam.z * size; for (let hit = true; hit;) { hit = false; for (const p of placed) if (Math.abs(p.x - e.sx) < (p.w + w) / 2 + 3 && Math.abs(p.y - y) < 23) { y = p.y - 23.5; hit = true; } } placed.push({ x: e.sx, y, w }); tag(e.sx, y, e.tag, s, !!e.solid); }
  pops = pops.filter(p => (p.t -= dt) > 0); for (const p of pops) tag(X(p.x, p.y), Y(p.x, p.y, 28) - (1.2 - p.t) * 26, p.s, 14, false, Math.min(1, p.t * 2));
  bits = bits.filter(b => (b.t -= dt) > 0); g.lineWidth = 1.4; g.strokeStyle = C.ink; for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 420 * dt; b.r += dt * 6; g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.k ? C.ink : C.paper; g.fillRect(-b.s / 2, -b.s / 2, b.s, b.s * .6); g.strokeRect(-b.s / 2, -b.s / 2, b.s, b.s * .6); g.restore(); }
  slow = slow * .97 + dt * .03; if (slow > .03 && detail > .35 && crowd.length > 100) { detail *= .75; slow = .016; settle(); } // fewer live fans on slow devices
}
return {
  cv, draw, box, drawCar, LOOK, attach: el => { if (cv.parentNode !== el) { el.prepend(cv); key = ''; } }, cheer: s => { cheer = performance.now() + s * 1000; }, redraw: () => { key = ''; },
  pop: s => { if (lead) pops.push({ x: lead.x, y: lead.y, s, t: 1.2 }); }, clear: () => { pops = []; bits = []; trail = []; },
  puff, burst: (n, x, y) => { if (!lead) return; const r = cv.getBoundingClientRect(), at = x === undefined ? [X(lead.x, lead.y), Y(lead.x, lead.y, 10)] : [x - r.left, y - r.top]; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = 60 + Math.random() * 280; bits.push({ x: L.clamp(at[0], 0, vw), y: L.clamp(at[1], 0, vh), vx: Math.cos(a) * v, vy: Math.sin(a) * v * .7 - 190, s: 5 + Math.random() * 7, k: i % 2, t: 1.6, r: a }); } },
  // A large turning portrait of the car for the garage, with the sensors it really has.
  portrait(el, a, rays, nt) { const w = el.clientWidth, h = el.clientHeight, d = Math.min(devicePixelRatio || 1, 2); if (!w) return; const was = [C, night]; C = nt ? NIGHT : DAY; night = nt; el.width = w * d; el.height = h * d; const q = el.getContext('2d'); q.scale(d, d); const z = Math.min(w / 34, h / 26), c = { z, c: 1, s: 0, x: w / 2, y: h * .6 };
    q.strokeStyle = C.mark; q.lineWidth = 1.2; q.setLineDash([3, 5]); for (let k = 0; k < rays; k++) { const b = a + L.RAYS[k]; q.beginPath(); q.moveTo(X(Math.cos(a) * 11, Math.sin(a) * 11, c), Y(Math.cos(a) * 11, Math.sin(a) * 11, 0, c)); q.lineTo(X(Math.cos(b) * 60, Math.sin(b) * 60, c), Y(Math.cos(b) * 60, Math.sin(b) * 60, 0, c)); q.stroke(); } q.setLineDash([]);
    q.fillStyle = C.shadow; q.beginPath(); q.ellipse(c.x + z, c.y + z, z * 12.5, z * 7.6, 0, 0, TAU); q.fill(); q.lineWidth = 1.7; drawCar(q, c, 0, 0, a, { ...LOOK.lead(), line: C.leadLine, trim: '#8f8f8a' }); [C, night] = was; },
};
})();

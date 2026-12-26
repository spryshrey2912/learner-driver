// Handmade miniature parts. Pure functions: each returns one merged BufferGeometry (position, normal, color, fix).
// 1 unit = 2 m (10 engine units). +X is the driving direction, Y is up, the foot stands on y = 0.
// fix = 1 keeps a vertex colour when the mesh is tinted by instanceColor (windows, tyres, faces). fix = 2 also lights up at dusk (lamps, windows), fix = 3 (glow: 2) in its own colour (crystals).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const { PI, cos, sin, min, max, abs } = Math, col = new THREE.Color(), smooth = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

// ---------- Primitives ----------
// A box with cut edges, 44 triangles. The narrow bevels catch the light: this is most of the "painted wood" look.
export function box(w, h, d, b = .08, taper = 1) {
  const H = [w / 2, h / 2, d / 2], pos = []; b = min(b, H[0] * .9, H[1] * .9, H[2] * .9);
  const P = (s, a) => { const p = [0, 1, 2].map(k => s[k] * (H[k] - (k === a ? 0 : b))); if (s[1] > 0) { p[0] *= taper; p[2] *= taper; } return p; };
  const tri = (p, q, r) => { const n = [0, 1, 2].map(k => { const i = (k + 1) % 3, j = (k + 2) % 3; return (q[i] - p[i]) * (r[j] - p[j]) - (q[j] - p[j]) * (r[i] - p[i]); }); if (n[0] * p[0] + n[1] * p[1] + n[2] * p[2] < 0) [q, r] = [r, q]; pos.push(...p, ...q, ...r); };
  const quad = (p, q, r, s) => { tri(p, q, r); tri(p, r, s); }, S = (a, sa, u, su, v, sv) => { const s = []; s[a] = sa; s[u] = su; s[v] = sv; return s; };
  for (let a = 0; a < 3; a++) for (const e of [-1, 1]) { const u = (a + 1) % 3, v = (a + 2) % 3; quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => P(S(a, e, u, i, v, j), a))); for (const f of [-1, 1]) quad(P(S(a, e, u, f, v, -1), a), P(S(a, e, u, f, v, 1), a), P(S(a, e, u, f, v, 1), u), P(S(a, e, u, f, v, -1), u)); }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(P([x, y, z], 0), P([x, y, z], 1), P([x, y, z], 2));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
export const cyl = (r0, r1, h, n = 12, open = false) => new THREE.CylinderGeometry(r1, r0, h, n, 1, open);
export const ball = (r, d = 1) => { const g = mergeVertices(new THREE.IcosahedronGeometry(r, d).deleteAttribute('uv').deleteAttribute('normal')); g.computeVertexNormals(); return g; };
export const lathe = (pts, n = 14) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);
// A flat outline (x, y) given thickness along Z, with a bevel.
export function slab(pts, d, b = .06) { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); const g = new THREE.ExtrudeGeometry(s, { depth: d - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 4 }); g.translate(0, 0, -d / 2 + b); return g; }

// ---------- Builder ----------
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), eu = new THREE.Euler();
export class Kit {
  constructor() { this.parts = []; }
  // at: [x, y, z], o: { r: [rx, ry, rz], s: scale or [x, y, z], fix, to: a second colour at the top }
  add(geo, color, at = [0, 0, 0], o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(), s = o.s ?? 1; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.computeBoundingBox(); const y0 = g.boundingBox.min.y, y1 = g.boundingBox.max.y, n = g.attributes.position.count, c = new Float32Array(n * 3), a = col.set(color).clone(), b = o.to ? new THREE.Color(o.to) : a;
    for (let i = 0; i < n; i++) { col.copy(a); if (o.to) col.lerp(b, smooth(y0, y1, g.attributes.position.getY(i))); col.toArray(c, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('fix', new THREE.BufferAttribute(new Float32Array(n).fill(o.glow === 2 ? 3 : o.glow ? 2 : o.fix ? 1 : 0), 1));
    eu.set(...(o.r || [0, 0, 0])); g.applyMatrix4(m4.compose(new THREE.Vector3(...at), q4.setFromEuler(eu), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s))); this.parts.push(g); return this;
  }
  // Merge, and darken towards the foot and on faces that look down: ambient occlusion for free.
  done({ foot = .62, h = 1.6, under = .7 } = {}) {
    const g = mergeGeometries(this.parts), p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
    for (let i = 0; i < p.count; i++) { const k = (foot + (1 - foot) * smooth(-.1, h, p.getY(i))) * (n.getY(i) < -.3 ? under : 1); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
    g.computeBoundingSphere(); return g;
  }
}
// Copies of one geometry at many places, as a single static geometry.
export const place = (geo, spots) => mergeGeometries(spots.map(({ x, y = 0, z, a = 0, s = 1 }) => geo.clone().applyMatrix4(m4.compose(new THREE.Vector3(x, y, z), q4.setFromEuler(eu.set(0, a, 0)), new THREE.Vector3(s, s, s)))));

const INK = '#4A443D', CREAM = '#F6EFE0', WOOD = '#C9A377', DARKWOOD = '#8E6B4C', STONE = '#D9CFBD', GOLD = '#DDB04E', GLASS = '#5B6B70';

// ---------- Nature ----------
export function rock(c = '#B9AF9F', top = '#DAD2C2') { const g = ball(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .84 + .22 * sin(x * 3.1 + y * 5.3 + z * 4.7); p.setXYZ(i, x * k, max(-.25, y * k * .78), z * k); } const f = g.toNonIndexed(); f.computeVertexNormals(); return new Kit().add(f, c, [0, .2, 0], { to: top }).done({ foot: .6, h: .8 }); }
export const bale = () => new Kit().add(cyl(.62, .62, .95, 16), '#E3C27C', [0, .6, 0], { r: [PI / 2, 0, 0] }).add(cyl(.42, .42, .99, 12), '#CDA65E', [0, .6, 0], { r: [PI / 2, 0, 0] }).add(cyl(.2, .2, 1.03, 10), '#E9CD8E', [0, .6, 0], { r: [PI / 2, 0, 0] }).done({ foot: .65, h: .7 });
export function cottage(roof = '#B9785C', wall = CREAM) {
  const t = new Kit(); t.add(box(3.4, .24, 2.7, .07), STONE, [0, .12, 0]).add(box(3, 1.7, 2.3, .06), wall, [0, 1.05, 0]);
  t.add(slab([[-1.12, 0], [1.12, 0], [0, 1.15]], 2.96, .04), wall, [0, 1.85, 0], { r: [0, PI / 2, 0] });
  for (const s of [-1, 1]) t.add(box(3.5, .2, 1.86, .07), roof, [0, 2.42, s * .68], { r: [s * .79, 0, 0] });
  t.add(box(3.6, .2, .26, .07), roof, [0, 3.03, 0]).add(box(.46, 1.1, .46, .06), STONE, [.85, 3.05, -.45]).add(box(.6, .18, .6, .05), roof, [.85, 3.62, -.45]);
  t.add(box(.62, 1.15, .1, .04), '#7D94A0', [-.1, .8, 1.17]); for (const x of [-.98, .82]) t.add(box(.62, .62, .1, .04), CREAM, [x, 1.18, 1.16]).add(box(.44, .44, .12, .03), GLASS, [x, 1.18, 1.17], { glow: 1 });
  return t.done({ foot: .7, h: 1.4 });
}
export function windmill(accent = '#C8643F') { // returns the tower and the sails, which turn around their own Z axis at `hub`
  const t = new Kit(); t.add(lathe([[0, 0], [2.5, 0], [2.6, .12], [2.6, .42], [2.45, .55], [0, .55]], 24), STONE);
  t.add(lathe([[1.8, .5], [1.72, 1.2], [1.28, 5.2], [1.36, 5.3], [1.36, 5.55], [1.2, 5.66], [0, 5.66]], 20), CREAM);
  t.add(lathe([[1.56, 2.6], [1.98, 2.62], [2.02, 2.7], [2.02, 2.82], [1.5, 2.86]], 20), WOOD); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; t.add(box(.09, .5, .09, .02), DARKWOOD, [cos(a) * 1.92, 3.04, sin(a) * 1.92]); }
  t.add(new THREE.TorusGeometry(1.92, .06, 5, 24), DARKWOOD, [0, 3.3, 0], { r: [PI / 2, 0, 0] });
  t.add(lathe([[1.5, 5.5], [1.52, 5.7], [1.3, 6.4], [.85, 7.1], [.3, 7.5], [0, 7.56]], 20), accent, [0, 0, 0]).add(ball(.2), GOLD, [0, 7.68, 0]);
  t.add(box(.86, 1.5, .3, .08), '#7D94A0', [0, 1.25, 1.62], { r: [-.1, 0, 0] }).add(box(.55, .62, .2, .06), GLASS, [0, 4.35, 1.36], { r: [-.1, 0, 0], glow: 1 }).add(cyl(.2, .2, .9, 10), DARKWOOD, [0, 6.2, 1.5], { r: [PI / 2, 0, 0] });
  const s = new Kit(); s.add(cyl(.36, .3, .34, 12), GOLD, [0, 0, .06], { r: [PI / 2, 0, 0] });
  for (let i = 0; i < 4; i++) { const a = i * PI / 2, R = (x, y) => [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a), 0], k = (w, h, x, y, c, z = 0) => { const p = R(x, y); p[2] = z; s.add(box(w, h, .1, .03), c, p, { r: [0, 0, a] }); };
    k(.16, 4.3, 0, 2.2, DARKWOOD); k(.94, 3, .52, 2.75, CREAM, -.02); for (let j = 0; j < 5; j++) k(1, .09, .5, 1.4 + j * .68, DARKWOOD, .03); k(.08, 3.1, 1, 2.75, DARKWOOD, .03); }
  return { base: t.done({ foot: .72, h: 2.4 }), sails: s.done({ foot: 1, h: 0, under: .9 }), hub: [0, 6.2, 2.05] };
}

export function finish(half, accent = '#C8643F') { const t = new Kit(), n = 8, w = half * 2 / n; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) t.add(new THREE.PlaneGeometry(.62, w), (i + j) % 2 ? INK : '#FFFDF6', [(j - 1) * .62, .02, (i + .5) * w - half], { r: [-PI / 2, 0, 0] }); for (const s of [-1, 1]) t.add(cyl(.12, .09, 4.4, 8), DARKWOOD, [0, 2.2, s * (half + .8)]).add(slab([[0, -.5], [1.7, 0], [0, .5]], .1, .03), accent, [.05, 3.8, s * (half + .8)]).add(ball(.17), GOLD, [0, 4.45, s * (half + .8)]); return t.done({ foot: .9, h: .6 }); }

// ---------- Moving things ----------
export const ghostCar = () => new Kit().add(box(2, .5, 1.05, .1), '#FFFFFF', [0, .45, 0]).add(box(1.0, .34, .84, .06, .84), '#7FA3B4', [-.14, .85, 0]).add(box(.84, .1, .74, .04), '#FFFFFF', [-.14, 1.06, 0]).done({ foot: .8, h: .8 });
export function person() { // 36 triangles, like a painted wooden peg. The shirt takes the instance colour
  return new Kit().add(lathe([[.2, 0], [.27, .3], [.1, .68]], 5), '#FFFFFF').add(new THREE.IcosahedronGeometry(.2, 0), '#E6BE9A', [0, .83, 0], { fix: 1, r: [.3, .2, 0] }).done({ foot: .62, h: .5 });
}
export const post = (c = '#F6EFE0') => new Kit().add(box(.14, .8, .14, .03), c, [0, .4, 0]).done({ foot: .7, h: .5 });

export const teacher = () => new Kit().add(cyl(.05, .04, 1.5, 6), INK, [-.3, 2, 0], { fix: 1 }).add(slab([[0, -.34], [.95, 0], [0, .34]], .08, .02), '#2F6F8F', [-.32, 2.4, 0], { r: [0, PI, 0], fix: 1 }).add(ball(.1), GOLD, [-.3, 2.78, 0], { fix: 1 }).done({ foot: 1, h: 0 });
export const arrow = () => new Kit().add(new THREE.ConeGeometry(.55, .8, 4), '#FFFDF6', [0, .06, 0], { r: [PI, 0, 0], s: 1.3 }).add(new THREE.ConeGeometry(.55, .8, 4), '#C8643F', [0, .1, 0], { r: [PI, 0, 0], s: 1.05 }).add(box(.62, .14, .62, .05), '#C8643F', [0, .62, 0], { r: [0, PI / 4, 0], s: 1.6 }).done({ foot: 1, h: 0 });

// ---------- Plots ----------
export const pad = (accent = '#C8643F') => new Kit().add(cyl(2.35, 2.25, .24, 28), '#F6EFE0', [0, .12, 0]).add(cyl(1.92, 1.92, .06, 28), '#E4D8C0', [0, .26, 0]).add(box(1.9, .2, .46, .06), accent, [0, .36, 0]).add(box(.46, .2, 1.9, .06), accent, [0, .36, 0]).done({ foot: .85, h: .4 });
export const shut = () => new Kit().add(cyl(2.05, 1.95, .16, 24), '#CFC6B4', [0, .08, 0]).add(cyl(1.7, 1.7, .05, 24), '#BDB4A2', [0, .18, 0]).add(box(1.05, .8, .5, .1), '#8F8777', [0, .62, 0]).add(new THREE.TorusGeometry(.34, .1, 6, 12, PI), '#A79F8E', [0, 1, 0]).done({ foot: .8, h: .5 });
export const halo = (r = 2.9, w = .34) => new Kit().add(new THREE.RingGeometry(r - w, r, 36).rotateX(-PI / 2), '#FFFFFF').done({ foot: 1, h: 0 });
export const farthest = (half, accent) => { const t = new Kit(), n = 7; for (let i = 0; i < n; i++) t.add(box(.2, .05, half * 1.6 / n * .62, .02), accent, [0, .03, (i - (n - 1) / 2) * half * 1.8 / n]); return t.add(cyl(.09, .07, 3, 6), '#7D6F60', [0, 1.5, half + .7]).add(slab([[0, -.42], [1.4, 0], [0, .42]], .1, .03), accent, [.04, 2.55, half + .7]).done({ foot: 1, h: 0 }); };

// ---------- Hazards ----------
export const barrier = () => new Kit().add(box(1.9, .62, .5, .1), '#FBF6EA', [0, .36, 0]).add(box(.5, .64, .52, .06), '#D2603F', [-.5, .36, 0]).add(box(.5, .64, .52, .06), '#D2603F', [.5, .36, 0]).done({ foot: .75, h: .5 });
export const ramp = (half, accent) => { const t = new Kit(), W = half * 2 - .7; t.add(slab([[-1.5, 0], [1.1, 0], [1.1, .62], [.95, .66]], W, .04), '#EADFC8'); for (const x of [-.75, 0, .7]) t.add(box(.26, .07, W - .5, .02), accent, [x, .27 + (x + .75) * .26, 0], { r: [0, 0, .26] }); return t.done({ foot: .8, h: .5 }); };
export const hole = () => new Kit().add(ball(.95, 2), '#07040F').add(new THREE.TorusGeometry(1.35, .1, 6, 28), '#FFB66E', [0, 0, 0], { r: [PI / 2.5, 0, 0], glow: 2 }).add(new THREE.TorusGeometry(1.75, .07, 6, 30), '#C86BE8', [0, 0, 0], { r: [PI / 2.5, 0, 0], glow: 2 }).add(new THREE.TorusGeometry(2.1, .04, 5, 32), '#5E7BFF', [0, 0, 0], { r: [PI / 2.5, 0, 0], glow: 2 }).done({ foot: 0, h: 0 }); // a small black hole that floats beside the road
export const sock = () => new Kit().add(cyl(.1, .08, 3.6, 6), '#8E8578', [0, 1.8, 0]).add(cyl(.42, .3, .8, 8, true), '#D2603F', [.45, 3.4, 0], { r: [0, 0, -PI / 2] }).add(cyl(.3, .22, .7, 8, true), '#FBF6EA', [1.2, 3.36, 0], { r: [0, 0, -PI / 2 - .05] }).add(cyl(.22, .14, .7, 8, true), '#D2603F', [1.9, 3.3, 0], { r: [0, 0, -PI / 2 - .1] }).done({ foot: .8, h: .6 });
export const shard = () => new Kit().add(new THREE.OctahedronGeometry(.6), '#A9D3E6', [0, .4, 0], { to: '#F2FAFD', s: [.7, 1.3, .7] }).add(new THREE.OctahedronGeometry(.4), '#A9D3E6', [.6, .25, .2], { to: '#F2FAFD', s: [.7, 1.2, .7] }).done({ foot: .85, h: .5 });

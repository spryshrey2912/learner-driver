// What moves on top of the board: cars, headlights, ghosts, sensor beams, confetti and puffs. One set, shared by all boards.
import * as THREE from 'three';
import * as M from './models.js';
import { mat, MAT, UNI, lerp, smooth } from './world.js';
import { car, mover } from './models-cars.js';
import { FLEET, Trails, stars, SPARKS } from './fleet.js';

const { PI, cos, sin, min, max, abs, floor } = Math, CARS = 96, BITS = 220, GHOSTS = 512;
const A = new THREE.Matrix4(), B = new THREE.Matrix4(), C = new THREE.Color(), V = new THREE.Vector3(), U = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();
const flatOn = (r, up, size) => A.compose(V.set(0, up, 0).applyQuaternion(r.q).add(U.set(r.x, r.y, r.z)), r.q, U.set(size, 1, size)); // something flat that lies on the road
const live = (geo, m, n, cap = 0) => { const k = new THREE.InstancedMesh(geo, m, n); k.count = 0; k.frustumCulled = false; k.receiveShadow = !!cap; k.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return k; };
const flat = (pts, ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(p => p.slice(0, 3)), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(pts.flatMap(p => [1, 1, 1, p[3]]), 4)); g.setIndex(ix); return g; };

export class Actors {
  constructor() {
    const G = this.group = new THREE.Group(), add = m => { G.add(m); return m; }; this.sets = new Map(); this.bits = []; this.smoke = [];
    const d = document.createElement('canvas'); d.width = d.height = 64; const g = d.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(60,48,32,.62)'); f.addColorStop(.55, 'rgba(60,48,32,.4)'); f.addColorStop(1, 'rgba(60,48,32,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64);
    this.shades = add(live(new THREE.PlaneGeometry(3, 1.9).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(d), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), CARS)); this.shades.renderOrder = 2;
    this.lamps = add(live(flat([[1, 0, -.35, .34], [1, 0, .35, .34], [9, 0, -2.6, 0], [9, 0, 2.6, 0], [9, 0, 0, .04]], [0, 1, 4, 0, 4, 2, 1, 3, 4]), new THREE.MeshBasicMaterial({ vertexColors: true, color: '#FFDFA0', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 32)); this.lamps.renderOrder = 2;
    const e = document.createElement('canvas'); e.width = e.height = 32; const h = e.getContext('2d'), j = h.createRadialGradient(16, 16, 0, 16, 16, 16); j.addColorStop(0, '#FFFFFFCC'); j.addColorStop(1, '#FFFFFF00'); h.fillStyle = j; h.fillRect(0, 0, 32, 32); const glow = new THREE.CanvasTexture(e);
    this.stops = add(live(new THREE.PlaneGeometry(1.5, 1.7).rotateX(-PI / 2).translate(-2.1, 0, 0), new THREE.MeshBasicMaterial({ map: glow, color: '#FF3B1E', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), CARS)); this.stops.renderOrder = 3; // brake lights shine on the road
    this.puffs = add(live(M.ball(.5, 1), new THREE.MeshLambertMaterial({ color: '#FBF7EE' }), 96));
    this.paper = add(live(new THREE.BoxGeometry(.34, .05, .22), new THREE.MeshLambertMaterial({ color: '#FFF' }), BITS));
    this.flags = add(live(M.teacher(), MAT, 12)); this.arrow = add(new THREE.Mesh(M.arrow(), MAT)); this.arrow.visible = false;
    this.ghosts = add(live(M.ghostCar(), new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .85 }), GHOSTS)); this.ghosts.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vColor.rgb * emissive.b * 1.1;'); }; // each ghost glows in its own colour
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9 * 18), 3)); bg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(9 * 24), 4));
    this.beams = add(new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }))); this.beams.frustumCulled = false; this.beams.visible = false; this.beams.renderOrder = 3; this.tips = add(live(M.ball(.2, 1), new THREE.MeshBasicMaterial({ color: '#FFF' }), 9));
    this.trails = new Trails(); this.stars = stars(); add(this.trails.mesh); add(this.stars);
  }
  set(id) { // body and wheels of one kind of car
    let s = this.sets.get(id); if (s) return s; const c = id.startsWith('mover') ? mover(+id.slice(5)) : car(id); s = { body: live(c.body, FLEET, CARS, 1), wheel: live(c.wheel || c.body, MAT, CARS * c.wheels.length, 1), at: c.wheels, n: 0 };
    for (let i = 0; i < CARS; i++) s.body.setColorAt(i, C.set('#FFF')); s.matter = new THREE.InstancedBufferAttribute(new Float32Array(CARS * 3), 3); s.matter.setUsage(THREE.DynamicDrawUsage); c.body.setAttribute('matter', s.matter); this.group.add(s.body, s.wheel); this.sets.set(id, s); return s;
  }
  // list: [{ x, y, a, steer, dead: seconds since the end or 0, crash, color, skin, size, lift, pet, lead, matter, was, turn }] in engine units. warp: 0..1 stretches everything along its way
  cars(b, list, light, warp = 0) {
    for (const s of this.sets.values()) s.n = 0; const lit = []; let n = 0, f = 0, l = 0, r = 0; this.arrow.visible = false;
    for (const v of list) {
      const s = this.set(v.skin), k = v.dead ? max(0, 1 - max(0, v.dead - .5) / .4) : 1; if (!k || n >= CARS) continue;
      const size = v.size * k, hop = v.dead && v.crash ? sin(min(1, v.dead / .45) * PI) * 1.5 : 0, at = b.ride(v.x, v.y, v.i, v.a, 0), T = b.ride(v.x, v.y, v.i, v.a, hop + (v.lift || 0)), { x, y, z } = T, st = v.dead ? 0 : max(-1, min(1, v.steer || 0));
      B.compose(V.set(x, y, z), Q.setFromEuler(E.set(st * .09, 0, v.dead && v.crash ? min(1, v.dead / .45) * .5 : v.tilt || 0, 'YXZ')).premultiply(T.q), U.set(size * (1 + (v.moves === false || v.dead ? 0 : warp * .28)), size, size)); s.body.setMatrixAt(s.n, B); s.body.setColorAt(s.n, C.set(v.color)); s.matter.setXYZ(s.n, v.was ?? (v.matter || 0), v.matter || 0, v.turn ?? 1); v.X = x; v.Y = y; v.Z = z; v.R = T;
      s.at.forEach((w, i) => { A.compose(V.set(...w), Q.setFromEuler(E.set(0, w[0] > .2 ? -st * .5 : 0, 0)), U.set(1, 1, 1)); s.wheel.setMatrixAt(s.n * s.at.length + i, A.premultiply(B)); }); s.n++;
      if (v.brake && !v.dead) this.stops.setMatrixAt(r++, flatOn(at, .06, size));
      if (v.pet && f < 12) this.flags.setMatrixAt(f++, B); if (v.lead && !v.dead) { this.arrow.visible = true; this.arrow.position.set(x, y + 3.1 * size, z); this.arrow.scale.setScalar(size); }
      if (light && !v.dead && l < 32 && !lit.some(p => abs(p[0] - x) + abs(p[1] - z) < 4) && lit.push([x, z])) this.lamps.setMatrixAt(l++, flatOn(at, .05, size));
      this.shades.setMatrixAt(n++, flatOn(at, .03, size));
    }
    for (const s of this.sets.values()) { s.body.count = s.n; s.wheel.count = s.n * s.at.length; s.body.visible = s.wheel.visible = s.n > 0; s.body.instanceMatrix.needsUpdate = s.wheel.instanceMatrix.needsUpdate = s.body.instanceColor.needsUpdate = s.matter.needsUpdate = true; }
    for (const [m, k] of [[this.shades, n], [this.flags, f], [this.lamps, l], [this.stops, r]]) { m.count = k; m.visible = k > 0; m.instanceMatrix.needsUpdate = true; }
  }
  see(b, car, angles) { // the sensor beams of one car, each ending where it really hits
    const n = car ? angles.length : 0; this.beams.visible = this.tips.visible = !!n; if (!n) return; const p = this.beams.geometry.attributes.position, q = this.beams.geometry.attributes.color, T = b.ride(car.x, car.y, car.i, car.a, .75), { x, y, z } = T; C.set(b.look.dark ? b.look.glow : b.look.blue); this.tips.material.color.copy(C);
    for (let i = 0; i < 9; i++) { const on = i < n, l = on ? car.rays[i] / 10 : 0, a = car.a + (angles[i] || 0), dx = cos(a), dz = sin(a), w0 = .06, w1 = .1 + l * .012, far = T.loop ? T : b.ride(car.x + dx * l * 10, car.y + dz * l * 10, car.i, 0, .75), X = x + dx * l, Z = z + dz * l, Y = far.y, v = [[x - dz * w0, z + dx * w0], [x + dz * w0, z - dx * w0], [X + dz * w1, Z - dx * w1], [X - dz * w1, Z + dx * w1]]; [0, 1, 2, 0, 2, 3].forEach((k, j) => { p.setXYZ(i * 6 + j, v[k][0], k < 2 ? y : Y, v[k][1]); q.setXYZW(i * 6 + j, C.r, C.g, C.b, on ? k < 2 ? .9 : .55 : 0); }); if (on) this.tips.setMatrixAt(i, mat(X, Y, Z, 0, 1)); }
    this.tips.count = n; this.tips.instanceMatrix.needsUpdate = p.needsUpdate = q.needsUpdate = true;
  }
  swarm(b, drives, t, cap) { // every remembered drive at one moment of its own time. Returns how many still run
    let n = 0; const hot = new THREE.Color(b.look.accent); for (const d of drives) {
      const p = d.p, last = p.length / 3 - 1; if (n >= cap || t >= p[last * 3 + 2] - p[2]) continue; if (d.at === undefined || p[d.at * 3 + 2] - p[2] > t) d.at = 0; while (d.at < last - 1 && p[d.at * 3 + 5] - p[2] <= t) d.at++;
      const i = d.at * 3, f = (t + p[2] - p[i + 2]) / max(1e-6, p[i + 5] - p[i + 2]), ex = lerp(p[i], p[i + 3], f), ey = lerp(p[i + 1], p[i + 4], f), a = Math.atan2(p[i + 4] - p[i + 1], p[i + 3] - p[i]), left = p[last * 3 + 2] - p[2] - t, s = smooth(0, .35, left) * (d.best ? 1.3 : 1); d.turn = d.at === 0 || d.turn === undefined ? a : d.turn + Math.atan2(sin(a - d.turn), cos(a - d.turn)) * .35;
      const { x, y, z, q } = b.ride(ex, ey, d.at3 ? d.at3[d.at] : undefined, d.turn, d.best ? .05 : 0); this.ghosts.setMatrixAt(n, A.compose(V.set(x, y, z), q, U.set(s, s, s))); this.ghosts.setColorAt(n++, d.best ? hot : C.set('#CFE6EE')); if (d.best) UNI.uLead.value.set(x, 0, z);
    }
    this.ghosts.count = n; this.ghosts.visible = n > 0; this.ghosts.instanceMatrix.needsUpdate = true; if (this.ghosts.instanceColor) this.ghosts.instanceColor.needsUpdate = true; return n;
  }
  puff(x, y, z, n = 6, wide = 1.7) { for (let i = 0; i < n; i++) if (this.smoke.length < 96) this.smoke.push({ x, y, z, a: i / n * 6.28 + Math.random(), t: 0, s: .5 + Math.random() * .5, wide }); }
  spray(x, y, z, n, colors, v = 3, up = 8) { for (let i = 0; i < n && this.bits.length < BITS; i++) { const a = Math.random() * 6.28, k = v * (.4 + Math.random()); this.bits.push({ x, y, z, low: y - .7, vx: cos(a) * k, vz: sin(a) * k, vy: up * (.6 + Math.random() * .6), a, t: 0, T: 1 + Math.random() * .7, c: colors[i % colors.length] }); } }
  update(dt, time) {
    let n = 0; this.arrow.rotation.y = time * 1.6; this.arrow.position.y += abs(sin(time * 3)) * .25;
    this.smoke = this.smoke.filter(p => (p.t += dt) < .8); for (const p of this.smoke) { const k = p.t / .8, o = 1 - (1 - k) ** 2; this.puffs.setMatrixAt(n++, mat(p.x + cos(p.a) * o * p.wide, p.y + .4 + o * 1.1, p.z + sin(p.a) * o * p.wide, 0, p.s * sin(min(1, k * 1.15 + .12) * PI) * 1.3)); } this.puffs.count = n; this.puffs.visible = n > 0; this.puffs.instanceMatrix.needsUpdate = true;
    n = 0; this.bits = this.bits.filter(p => (p.t += dt) < p.T); for (const p of this.bits) { p.vy -= 13 * dt; p.vx *= 1 - dt; p.vz *= 1 - dt; p.x += p.vx * dt; p.y = max(p.low, p.y + p.vy * dt); p.z += p.vz * dt; const s = min(1, (p.T - p.t) * 4); this.paper.setMatrixAt(n, A.compose(V.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.t * 7 + p.a, p.a, p.t * 9)), U.set(s, s, s))); this.paper.setColorAt(n++, C.set(p.c)); }
    this.paper.count = n; this.paper.visible = n > 0; this.paper.instanceMatrix.needsUpdate = true; if (this.paper.instanceColor) this.paper.instanceColor.needsUpdate = true;
  }
  sparkle(b, v) { const [a, c] = SPARKS[v.matter]; this.spray(v.X, v.Y + .9, v.Z, 5, [a, c, '#FFFFFF'], 2.4, 6); }
  clear() { this.bits = []; this.smoke = []; }
}

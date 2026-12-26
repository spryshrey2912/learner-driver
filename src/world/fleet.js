// The late game on wheels: what the fleet is made of, the light it leaves behind, and the stars that rush past.
// matter 0 is the plain painted look: the shader then leaves the picture exactly as it was.
import * as THREE from 'three';
import { matte, UNI, NIGHT } from './world.js';

const { max, min, hypot } = Math, lin = c => { const k = new THREE.Color(c); return `vec3(${[k.r, k.g, k.b].map(x => x.toFixed(4))})`; };
// Silver, gold, emerald, ruby, diamond, galaxy: shadow, body and light of each.
const RAMP = [['#3F4B59', '#BAC6D0', '#FFFFFF'], ['#7A3C05', '#F2AC17', '#FFF4BE'], ['#013D2B', '#0FA56B', '#B6FFDC'], ['#4A0015', '#DE1440', '#FFC4CE'], ['#2C86B0', '#9FE2F7', '#FFFFFF'], ['#160A40', '#6B4BD6', '#F3D9FF']], N = RAMP.length;
export const TRAIL_TINT = ['#BFE6FF', '#DCEBFA', '#FFC235', '#2FE09A', '#FF2F5E', '#8FEBFF', '#B07BFF'], SPARKS = [['#B87349', '#F6D2B4'], ['#E6EDF3', '#A9B4BD'], ['#FFD15A', '#FFF6D0'], ['#3FD79C', '#D3FFE9'], ['#FF4468', '#FFD3DB'], ['#9FEBFF', '#FFFFFF'], ['#8D6BFF', '#E45BB5', '#42D6F5']];

const HEAD = 'attribute vec3 matter; varying vec3 vObj, vRound, vEye, vMat; varying vec2 vPart;';
// The normal is bent as if every flat panel were a little cushion, so a reflection has somewhere to slide.
const VERTEX = 'vObj = position; vMat = matter; vPart = vec2(min(fix, 1.), color.r); vRound = mat3(instanceMatrix) * (normal + vec3(position.x * .42, .1, position.z * .95)); vEye = cameraPosition - (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;';
const FRAGMENT = `varying vec3 vObj, vRound, vEye, vMat; varying vec2 vPart; uniform float uTime, uFine;
const vec3 LO[${N}] = vec3[${N}](${RAMP.map(r => lin(r[0]))}), MID[${N}] = vec3[${N}](${RAMP.map(r => lin(r[1]))}), HI[${N}] = vec3[${N}](${RAMP.map(r => lin(r[2]))});
float hash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float puff(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1)), f.x), f.y), f.z); }
const vec3 CA = vec3(.83, .42, .36), CB = vec3(-.52, .66, .54), CC = vec3(.31, -.5, .81);
vec3 folds(vec3 p) { return vec3(dot(p, CA), dot(p, CB) + .23, dot(p, CC) + .61); }
vec3 facet(vec3 q) { vec3 s = step(.5, fract(q)) * 2. - 1.; return CA * s.x + CB * s.y + CC * s.z; } // three folded planes cut the body into flat faces
float room(vec3 r, vec3 at) { float s = sin(dot(r.xz, vec2(4.6, 3.8)) + dot(at.xz, vec2(.2, .16))); return .04 + .2 * smoothstep(-.4, .1, r.y) + .3 * smoothstep(.1, .95, r.y) + (.44 * smoothstep(.25, .62, s) - .12 * smoothstep(-.4, -.8, s)) * smoothstep(-.3, .3, r.y); } // a studio with long lamps, made up on the spot
vec3 ramp(int k, float e) { return e < .5 ? mix(LO[k], MID[k], e * 2.) : mix(MID[k], HI[k], min(1., e * 2. - 1.)); }
vec3 shine(float tier, vec3 paint, float ao) {
  int k = int(tier + .5) - 1; vec3 N = normalize(vRound), E = normalize(vEye), at = cameraPosition - vEye, L = normalize(vec3(-.52, .72, .34)); float rim = pow(1. - clamp(dot(N, E), 0., 1.), 2.5), shade = ao * (1. - .1 * uNight); vec3 c;
  if (tier < 2.5) { vec3 r = reflect(-E, N); float e = room(r, at); c = ramp(k, e * 1.02); if (tier < 1.5) c = mix(c, c * (paint / max(.2, max(paint.r, max(paint.g, paint.b)))), .24); return c * shade + HI[k] * (pow(max(0., dot(r, L)), 26.) * .8 + rim * .18); }
  if (tier < 5.5) {
    vec3 q = folds(vObj) * 1.08, f = facet(q), n = normalize(N + f * .42), r = reflect(-E, n), deep = facet(folds(vObj - E * .28) * 1.5 + .37); float inside = .5 + .5 * dot(deep, E) * .8, e = .06 + .6 * room(r, at) + .34 * inside;
    c = ramp(k, e); vec3 w = fwidth(q), g = abs(fract(q * 2.) - .5); g = smoothstep(vec3(.5) - w * 1.3 - .008, vec3(.5), g); float cut = max(g.x, max(g.y, g.z)) * (1. - smoothstep(.12, .3, max(w.x, max(w.y, w.z)))); c = mix(c, HI[k], cut * .3);
    if (tier > 4.5) c += (.5 + .5 * cos(6.283 * (vec3(0., .33, .67) + dot(f, E) * .6 + dot(at.xz, vec2(.03)))) - .5) * .3 * (1. - uNight * .3); // a diamond splits the light
    float id = hash(floor(q * 2.) + 7.), wink = pow(.5 + .5 * sin(uTime * (1. + id) + id * 43. + dot(at.xz, vec2(.5, .4))), 14.) * step(.45, id) * uFine; return c * (shade * .92 + .08) + MID[k] * (.1 + .34 * uNight) * inside + HI[k] * (wink * .85 + pow(max(0., dot(r, L)), 30.) * .7 + rim * .3);
  }
  vec3 p = vObj * .95 + at * .05, d = vObj - E * .5; float t = uTime * .06, a = puff(p * 1.7 + vec3(t, 0., -t)), b = puff(p * 3.1 + a * 1.6 - vec3(0., t, t)), cloud = smoothstep(.25, .8, a * .6 + b * .4); // a window into the sky: the stars lie deeper than the paint
  c = mix(LO[k] * .7, vec3(.2, .05, .62), cloud); c = mix(c, vec3(.86, .07, .4), smoothstep(.46, .8, b) * .85); c = mix(c, vec3(.02, .5, .9), smoothstep(.56, .86, a) * .9);
  float s = 0.; for (int i = 0; i < 2; i++) { if (i == 1 && uFine < .5) break; float z = i == 0 ? 5. : 9.; vec3 w = (vObj.zxy * mat3(.8, .36, -.48, -.6, .48, -.64, 0., .8, .6) - E * (.35 + float(i) * .5)) * z, u = floor(w); float h = hash(u + 3.); vec3 v = fract(w) - .5 - (vec3(hash(u + 11.), hash(u + 23.), hash(u + 37.)) - .5) * .5; float big = fwidth(w.x) + fwidth(w.z); s += step(.72, h) * smoothstep(.3 + big * .1, .06, length(v)) * (.6 + .4 * sin(uTime * (.8 + h * 1.5) + h * 90.)) * (1. - smoothstep(.7, 1.8, big)); }
  return c * (.75 + .25 * ao) * (1.2 + .3 * uNight) + vec3(.06, .02, .16) + vec3(1., .96, 1.) * s * 1.3 + vec3(.35, .75, 1.) * rim * .75 + vec3(1.) * pow(max(0., dot(reflect(-E, N), L)), 40.) * .6;
}`;
// matter: what each car was, what it becomes, and how far the change has come from nose to tail.
const LAST = `if (vMat.x + vMat.y > .5 && vPart.x < .5) { float cut = 1.7 - vMat.z * 3.4, tier = vObj.x > cut ? vMat.y : vMat.x; if (tier > .5) outgoingLight = shine(tier, vColor.rgb / max(.05, vPart.y), vPart.y); if (vMat.z < 1.) outgoingLight += vec3(1., .97, .88) * smoothstep(.28, 0., abs(vObj.x - cut)) * .8; }
#include <opaque_fragment>`;
export const FLEET = matte({}, 'fleet', VERTEX, HEAD); const base = FLEET.onBeforeCompile; FLEET.onBeforeCompile = s => { base(s); s.fragmentShader = s.fragmentShader.replace('uniform float uNight;', 'uniform float uNight; ' + FRAGMENT).replace('#include <opaque_fragment>', LAST); };

// ---------- Light trails: one mesh for the whole fleet, each ribbon follows the road its car really drove ----------
const LONG = [0, 0, 3.2, 4.4, 7, 9.5, 17], PTS = 20, MOST = 96, NOTE = { uTime: UNI.uTime, uNight: NIGHT };
const lit = 'gl_FragColor = vec4(c, 1.);\n#include <colorspace_fragment>\n gl_FragColor = vec4(gl_FragColor.rgb * a, a * mix(.9, .6, uNight));'; // by day it covers, by night it glows
const over = o => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...o });
export { over, lit };
export class Trails {
  constructor() {
    const g = new THREE.BufferGeometry(), v = MOST * PTS * 2, ix = []; for (const [k, n] of [['position', 3], ['run', 4], ['color', 3]]) { const a = new THREE.BufferAttribute(new Float32Array(v * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); this[k] = a; }
    for (let c = 0; c < MOST; c++) for (let i = 0; i < PTS - 1; i++) { const a = (c * PTS + i) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix); this.paths = new WeakMap();
    this.mesh = new THREE.Mesh(g, over({ vertexColors: true, uniforms: NOTE, vertexShader: 'attribute vec4 run; varying vec4 vR; varying vec3 vC; void main() { vR = run; vC = color; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uTime, uNight; varying vec4 vR; varying vec3 vC; float hash(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
      void main() { float u = vR.x, v = abs(vR.y), a = pow(1. - u, 1.4) * smoothstep(1., .25, v) * .78, core = smoothstep(.55, 0., v) * pow(1. - u, 2.5); vec3 c = mix(vC, vec3(1.), core * .45);
      if (vR.w > 5.5) { c = mix(mix(vec3(.16, .8, 1.), vec3(.42, .2, .95), smoothstep(0., .35, u)), vec3(.95, .22, .6), smoothstep(.35, .9, u)); c = mix(c, vec3(1.), core * .3); a = pow(1. - u, 1.1) * smoothstep(1., .1, v) * .8; vec2 q = vec2(vR.z * 2.4, vR.y * 1.9 + 7.), i = floor(q), f = fract(q) - .5; float h = hash(i), s = step(.55, h) * smoothstep(.36, .05, length(f)) * (.6 + .4 * sin(uTime * 2. + h * 60.)); c = mix(c, vec3(1.), s); a = max(a, s * (1. - u) * .95); }
      ${lit} }` })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 2;
  }
  draw(b, list, warp, fx) { // list as for the cars, each with its material and its place in the scene
    let n = 0; const P = this.position.array, R = this.run.array, C = this.color.array, k = new THREE.Color(), pts = 4 + ((PTS - 4) * fx | 0), cap = MOST * max(.3, fx); if (fx > 0) for (const v of list) {
      const key = v.car, long = (LONG[v.matter || 0] + warp * (6 + (v.matter || 0) * 1.6)) * v.size; if (!key || v.moves === false || long < .5 || n >= cap) continue; let h = this.paths.get(key); if (!h) this.paths.set(key, h = { p: [], run: 0, on: 1 }); const { X, Y, Z } = v, q = h.p, gap = long / (pts - 1);
      if (q.length) { const l = hypot(X - q[0][0], Z - q[0][2]); if (l > 18) q.length = 0; else if (l > gap) { q.unshift([X, Y, Z, h.run += l]); if (q.length > PTS) q.length = PTS; } else if (v.dead) h.on = max(0, h.on - .04); } if (!q.length) q.unshift([X, Y, Z, h.run]); if (!v.dead) h.on = 1; if (q.length < 2) continue;
      const end = q.length - 1, at = i => i < 0 ? [X, Y, Z, h.run + hypot(X - q[0][0], Z - q[0][2])] : q[min(i, end)], head = at(-1), w = .5 * v.size; k.set(v.matter ? TRAIL_TINT[v.matter] : v.color).lerp(WHITE, v.matter ? 0 : .35);
      for (let i = 0; i < PTS; i++) { const a = at(i - 2), c = at(i - 1), d = at(i), dx = a[0] - d[0] || Math.cos(v.a) * 1e-3, dz = a[2] - d[2] || Math.sin(v.a) * 1e-3, l = hypot(dx, dz), u = min(1, (head[3] - c[3]) / long), W = w * h.on * (1 - u * .55), o = (n * PTS + i) * 2; for (let s = 0; s < 2; s++) { const m = o + s, e = s * 2 - 1; P[m * 3] = c[0] - dz / l * W * e; P[m * 3 + 1] = c[1] + .06; P[m * 3 + 2] = c[2] + dx / l * W * e; R[m * 4] = i - 1 >= end ? 1 : u; R[m * 4 + 1] = e; R[m * 4 + 2] = c[3]; R[m * 4 + 3] = v.matter || 0; k.toArray(C, m * 3); } } n++;
    }
    this.mesh.visible = n > 0; if (!n) return; this.mesh.geometry.setDrawRange(0, n * (PTS - 1) * 6); for (const a of [this.position, this.run, this.color]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * PTS * 2 * a.itemSize); a.needsUpdate = true; }
  }
}
const WHITE = new THREE.Color('#FFF');

// ---------- Stars around the island: points at rest, long streaks at light speed ----------
export const STARS = { uFlow: UNI.uFlow, uWarp: UNI.uWarp, uTime: UNI.uTime, uNight: NIGHT, uRes: { value: new THREE.Vector2(1, 1) }, uHalf: { value: new THREE.Vector2(40, 30) }, uBase: { value: 0 } };
export function stars(n = 700) {
  const g = new THREE.InstancedBufferGeometry(), p = []; let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < n; i++) p.push(r(), r(), r(), r()); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setAttribute('star', new THREE.InstancedBufferAttribute(new Float32Array(p), 4)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
  const m = new THREE.Mesh(g, over({ uniforms: STARS, vertexShader: `attribute vec4 star; uniform float uFlow, uWarp, uTime, uBase; uniform vec2 uRes, uHalf; varying vec4 vS; varying vec3 vC; float bit(float k) { return fract(star.w * k); }
    void main() { float side = star.z * 2. - 1., wide = uHalf.y + 60., z = side * wide, out_ = step(uHalf.y + 4., abs(z)), x = (fract(star.x + uFlow * (1. + floor(bit(17.) * 5.) * .25) * .25) * 2. - 1.) * (uHalf.x + 90.); vec3 p = vec3(x, mix(-9. - 48. * star.y, -46. + 58. * star.y, out_), z); float len = uWarp * uWarp * (7. + 20. * bit(31.));
    vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.), b = projectionMatrix * viewMatrix * vec4(p - vec3(len, 0., 0.), 1.); if (a.w < 6. || b.w < 6.) { gl_Position = vec4(2., 2., 2., 1.); return; }
    vec2 d = (a.xy / a.w - b.xy / b.w) * uRes, t = length(d) < .01 ? vec2(1., 0.) : normalize(d); float big = bit(53.), w = (.7 + 2.1 * big * big * big) * uRes.y / 420.; vec4 q = position.x < .5 ? b : a; q.xy += (vec2(-t.y, t.x) * position.y + t * (position.x * 2. - 1.)) * w / uRes * q.w; gl_Position = q; float e = abs(x) / (uHalf.x + 90.);
    vS = vec4(position.xy, length(d) / w, (.45 + .55 * big) * (uBase * (.75 + .25 * sin(uTime * (.4 + bit(91.)) + star.w * 60.)) + (1. - uBase) * smoothstep(0., .35, uWarp)) * smoothstep(1., .8, e)); float h = bit(71.); vC = h < .5 ? vec3(1.) : h < .75 ? vec3(.62, .88, 1.) : h < .9 ? vec3(.8, .66, 1.) : vec3(1., .68, .86); }`,
    fragmentShader: `uniform float uNight; varying vec4 vS; varying vec3 vC; void main() { float L = vS.z + 2., x = vS.x * L - 1., ex = max(0., max(-x, x - vS.z)), a = smoothstep(1., .2, length(vec2(ex, vS.y))) * vS.w * mix(1., .12 + .88 * vS.x * vS.x, smoothstep(2., 12., vS.z)); vec3 c = vC; ${lit} }` })); m.frustumCulled = false; m.visible = false; m.renderOrder = -1; return m;
}

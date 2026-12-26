// The 3D stage behind the game: one renderer, the boards it shows, the camera, the taps and the labels. Exposes the global `Scene`.
import * as THREE from 'three';
import * as M from './models.js';
import { World, MAT, NIGHT, UNI, LINE, mat, smooth, lerp } from './world.js';
import { Actors } from './actors.js';
import { LOOKS } from './looks.js';
import { car as carModel } from './models-cars.js';
import { opening, TIMES } from './opening.js';
import { STARS, TRAIL_TINT } from './fleet.js';

const { PI, min, max, abs, floor, hypot, round, exp, sin, cos } = Math, clamp = (x, a, b) => min(b, max(a, x)), L = () => globalThis.LD, V = new THREE.Vector3();
const RIVAL = { Mabel: '#9A7FB8', Otto: '#4F8F96', Priya: '#6F9A58' }, GOLD = '#F0B52E', PARTY = ['#D98A6A', '#E6BD66', '#7FB0AE', '#F6EFE0', '#B392B8'];
const cv = document.createElement('canvas'), tags = document.createElement('div'), phone = min(screen.width, screen.height) < 600; cv.id = 'cv'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'The road seen from above, with every car on it'); cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none'; tags.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';
const wrap = f => { try { return f(); } catch (e) { console.warn(e); return null; } };
// Quality only ever steps down, after two slow seconds.
const STEPS = [{ dpr: phone ? 1.5 : 2, crowd: 1, air: 1, ghosts: 512, fx: 1 }, { dpr: 1.25, crowd: 1, air: 1, ghosts: 512, fx: 1 }, { dpr: 1.25, crowd: .5, air: 1, ghosts: 512, fx: .7 }, { dpr: 1, crowd: .5, air: 0, ghosts: 256, fx: .5 }, { dpr: 1, crowd: .25, air: 0, ghosts: 128, fx: .3 }, { dpr: .7, crowd: .2, air: 0, ghosts: 128, fx: .15 }]; let step = 0, slowFor = 0, pace = 1 / 60;
const R = wrap(() => new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' })), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 4, 900), sun = new THREE.DirectionalLight('#FFEFD6', 2.25), fill = new THREE.HemisphereLight('#EEF3FA', '#E6D0AC', 1.9);
if (R) { R.toneMapping = THREE.NoToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.shadowMap.autoUpdate = false; R.setClearColor(0, 0); cv.addEventListener('webglcontextrestored', () => { R.shadowMap.needsUpdate = true; }); }
sun.castShadow = true; sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048); sun.shadow.camera.near = 10; sun.shadow.camera.far = 170; sun.shadow.radius = 3.2; sun.shadow.bias = -.0006; sun.shadow.normalBias = phone ? .13 : .05; sun.shadow.intensity = .72; sun.position.set(-46, 62, 26); scene.add(sun, fill); scene.background = new THREE.Color('#F0F0E6');
const acts = R && new Actors(); if (acts) scene.add(acts.group);
const glowing = color => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }), many = (g, m) => { const k = new THREE.InstancedMesh(g, m, 24); k.count = 0; k.frustumCulled = false; k.receiveShadow = true; scene.add(k); return k; };
const pads = many(M.pad(), MAT), shuts = many(M.shut(), MAT), halos = many(M.halo(), glowing('#C8643F')), hot = new THREE.Mesh(M.halo(2, .3), glowing('#C8643F')), far = new THREE.Mesh(M.farthest(3, '#C8643F'), MAT), wave = new THREE.Mesh(M.halo(1, .1), glowing('#FFF')); for (const m of [hot, far, wave]) { m.visible = false; scene.add(m); }

// ---------- State ----------
let world = null, boards = [], plots = [], w = 0, h = 0, ratio = 0, now = 0, calm = false, mood = 0, shade = -1, shot = null, view = null, chosen = null, eye = null, cut = true, zoom = 1, pan = { x: 0, z: 0 }, seen = new WeakMap(), shown = [], hotAt = null, pops = [], pointers = new Map(), dragged = false, pinch = 0, showLines = true, share = 0, head = 0, unit = 8, padNow = [0, 0, 0, 0], ride = null, still = null, made = -1, change = null, warp = 0, warmed = false;
const rgbOf = c => new THREE.Color(c), project = (x, y, z) => { if (!R) return map2(x, z); V.set(x, y, z).project(camera); return { x: (V.x + 1) / 2 * w, y: (1 - V.y) / 2 * h, behind: V.z > 1 }; };
function light(look, b) { // the sun of a board, and its shadow just large enough
  const c = sun.shadow.camera, e = max(b.hx, b.hz) + 6; c.left = -e; c.right = e; c.top = e * .82; c.bottom = -e * .82; c.updateProjectionMatrix(); LINE.uBlue.value.set(look.blue); LINE.uLight.value.set(look.glow); LINE.uAccent.value.set(look.accent); shade = -1; R.shadowMap.needsUpdate = true;
}
let era = 0; const DEEP = ['#0B0A1E', '#2A0B3E', '#06283A', '#3A0A1C', '#0A2E22', '#33210A']; // every universe has a sky of its own
function dusk(look, m, fast = 0) { // 0 day, 1 dusk. A dark world starts from its own evening. Near light speed the sky is deep space
  const key = m + fast * 9 + era * 100; if (abs(key - shade) < .002) return; shade = key; const d = look.dark ? 1 : 0; sun.intensity = lerp(look.sunPower ?? (d ? 2.1 : 2.25), d ? 1.3 : .75, m); sun.color.set(look.sun || (d ? '#F4ECE6' : '#FFEFD6')).lerp(rgbOf('#A9BCF2'), m); fill.intensity = lerp(look.fillPower ?? (d ? 2.3 : 1.9), d ? 1.9 : 1.35, m); fill.color.set(look.fill || (d ? '#DCE2F2' : '#EEF3FA')).lerp(rgbOf('#8CA0D6'), m); fill.groundColor.set(look.bounce || (d ? '#A79A96' : '#E6D0AC')).lerp(rgbOf('#5E6688'), m); scene.background.set(look.sky).lerp(rgbOf(look.dusk), m).lerp(rgbOf('#0B0A1E'), fast * .75).lerp(rgbOf(DEEP[era % DEEP.length]), era ? .16 + fast * .5 : 0); NIGHT.value = max(m, look.night ?? (d ? .8 : 0)); LINE.uGlow.value = max(m, d ? .7 : 0); acts.ghosts.material.emissive.set('#8FC4DC').multiplyScalar(m * .38);
}
function board(o) { // the board of a track: kept, or made now
  let b = boards.find(b => b.track === o.track && b.id === o.world); if (b) { if (b !== world) show(b, o); return b; }
  const old = boards.find(b => b.track.seed === o.track.seed && b.track.shape === o.track.shape && b.id === o.world && b.track.N === o.track.N), q = STEPS[step]; if (sel(o) < 0 && plots.length) api.hover = -1;
  b = new World(o.track, o.world, { sites: o.plots.map(p => p.i), people: phone ? 1900 : 3200, seed: o.track.seed % 1e6 + 1, fine: phone ? 8 : 11, span: phone ? 14000 : 36000, trees: phone ? 42000 : 80000 }); b.landed = (p, side) => { if (!calm) acts.puff(p.x, p.y + .2, p.z, 14, side ? 5 : 3.6); R.shadowMap.needsUpdate = true; };
  if (old) { for (const k of ['drives', 'live', 'total', 'run', 'first', 'lined']) b[k] = old[k]; for (const d of b.drives) if (d.line) for (let i = 3; i < d.p.length; i += 3) b.line(d.p[i - 3], d.p[i - 2], d.p[i], d.p[i + 1], d.p[i + 2] - d.p[2], d, d.at3[i / 3]); for (const p of old.crash) b.cross(...p); } // a wider road is the same road: its memory stays
  boards.unshift(b); b.race = !!o.race; show(b, o, !old); while (boards.length > 2 || (old && boards.length > 1)) { const r = boards.findIndex((x, i) => i && x.race), x = boards.splice(boards.indexOf(old) > 0 ? boards.indexOf(old) : r > 0 ? r : boards.length - 1, 1)[0]; // a race road goes first: the other one remembers its drives
    if (shot && shot.board === x) { shot.late = x; break; } x.dispose(); } return b;
}
const sel = o => o.sel ?? -1;
function show(b, o, fresh = true) { if (world) world.group.removeFromParent(); world = b; scene.add(b.group); light(b.look, b); acts.clear(); pads.geometry = padOf(b.look.accent); far.geometry = farOf(b.half, b.look.accent); for (const m of [hot, halos]) m.material.color.set(b.look.accent); if (fresh) { zoom = 1; pan = { x: 0, z: 0 }; cut = true; share = o.calm ? 9 : 0; } UNI.uLead.value.set(999, 0, 999); }
const kept = new Map(), keep = (id, f) => { let g = kept.get(id); if (!g) kept.set(id, g = f()); return g; }, padOf = a => keep('pad' + a, () => M.pad(a)), farOf = (H, a) => keep('far' + H + a, () => M.farthest(H, a));
const mix = (c, k, f) => c['o' + k] === undefined ? c[k] : c['o' + k] + (c[k] - c['o' + k]) * f, turn = (c, f) => c.oa === undefined ? c.a : c.oa + Math.atan2(sin(c.a - c.oa), cos(c.a - c.oa)) * f;
const tierOf = l => l >= 50 ? 3 : l >= 25 ? 2 : l >= 10 ? 1 : 0;

// ---------- Drawing ----------
let filming = false;
function draw(o) {
  if (filming) return;
  const W = cv.clientWidth, H = cv.clientHeight, dt = min(o.dt || 0, .1); if (!W || !H) return; if (cv.parentNode && tags.parentNode !== cv.parentNode) cv.after(tags); now = o.now / 1000; calm = !!o.calm; plots = o.plots; padNow = o.pad; if (!R) { w = W; h = H; flat(o); labels(o, dt); return; }
  quality(o.dt || 0); const q = STEPS[step], d = min(window.devicePixelRatio || 1, q.dpr); if (W !== w || H !== h || d !== ratio) { w = W; h = H; ratio = d; R.setPixelRatio(d); R.setSize(w, h, false); camera.aspect = w / h; cut = true; }
  const story = shot && shot.kind === 'replay' ? shot : null, b = story ? story.board : board(o), look = b.look; if (story && world !== b) show(b, o, false); if (!story && !o.race) { if (b.build(o.plots.map(p => ({ kind: p.kind, state: p.state, tier: tierOf(p.l) })), calm || b.fresh === undefined)) R.shadowMap.needsUpdate = true; b.fresh = false; }
  // light needs the dark to be seen, so evening falls as the fleet nears its speed
  era = o.universe || 0; warp = calm ? o.warp || 0 : lerp(warp, o.warp || 0, min(1, dt * 1.5)); if (abs(warp - (o.warp || 0)) < .002) warp = o.warp || 0; rush(o, b, dt, q, story); share += dt / (shot && shot.kind === 'intro' ? 2 : .9); UNI.uShow.value = calm || share > 1.1 ? 9 : share; UNI.uTime.value = calm ? 0 : now % 3600; const wild = story ? .5 : o.frenzy ? 1 : (o.thrill || 0) * .7; UNI.uCheer.value += (calm ? 0 : wild - UNI.uCheer.value) * min(1, dt * 5) - (calm ? UNI.uCheer.value : 0);
  const to = max(o.frenzy ? 1 : 0, story ? 1 : 0, (o.track.night || 0) * .9, smooth(.05, .65, warp) * .92); mood = calm ? to : mood + clamp(to - mood, -dt * .7, dt * .7); dusk(look, mood, warp); if (b.crowd) b.crowd.count = o.fans > 0 ? min(b.most, round((24 + max(0, o.fans - 14) * 14) * q.crowd)) : 0; for (const a of b.air) { a.o.visible = !!q.air && !calm; if (a.o.visible) a.on(); }
  if (o.learn && !story) { b.remember(o.cars, o.learn.run); LINE.uRun.value = b.run; LINE.uGain.value = lerp(2.4, 1, min(1, b.next / 2500)); } // the first lines are bold, a crowd of them is fine
  LINE.uNow.value = story ? story.t * story.rate : 1e9; LINE.uBest.value = story && story.best ? story.best.id : -1; if (b.trail) { b.trail.visible = showLines && !o.race; b.marks.visible = b.trail.visible && !story; }
  // Cars
  const f = o.mix, list = [], places = []; let lead = null; shown = []; const zoomed = ['follow', 'wheel'].includes(view || (o.follow ? 'follow' : 'home')) && !shot ? 1.05 : clamp(13 / unit, 1.12, 1.85);
  if (!story) o.cars.forEach((e, i) => {
    const c = e.car, me = e.kind === 'lead'; let s = seen.get(c); if (!s) seen.set(c, s = { steer: 0, gone: 0 }); if (c.alive === false && !o.race) { if (!s.gone) { s.gone = now; if (!c.done && c.idle < 1 && !calm) { const e = b.ride(c.x, c.y, c.i); acts.puff(e.x, e.y, e.z); } } } s.steer += ((c.out ? c.out[0] : 0) - s.steer) * min(1, dt * 14); if (e.kind !== 'ghost') s.color = me ? look.accent : e.kind === 'gold' ? GOLD : RIVAL[e.kind] || look.paint[i % look.paint.length];
    const a = turn(c, f), side = e.side || 0, x = mix(c, 'x', f) - sin(a) * side, y = mix(c, 'y', f) + cos(a) * side, lift = b.lift ? b.lift[c.i] || 0 : 0, v = { x, y, a, i: c.i, steer: s.steer, dead: s.gone ? now - s.gone + .001 : 0, crash: !c.done && !calm, color: s.color || look.paint[0], skin: RIVAL[e.kind] ? 'rally' : o.skin || 'hatch', size: zoomed, lift: lift + (shot && shot.kind === 'intro' ? max(0, 1 - max(0, shot.t - 1.7) * 1.8) * 9 : 0), brake: c.alive !== false && !!c.out && c.out[1] < -.2 && c.v > 40, pet: c.pet, lead: me && !o.race && !c.pet && zoomed > 1.1 && !shot, car: c, e, rays: c.rays };
    list.push(v); if (me || c === o.lead) lead = v; if (!v.dead) places.push({ x: b.X(x), z: b.Z(y) });
  });
  const T = o.track; if (!story && T.movers && L().Game && L().mover) for (const m of T.movers) { const p = L().mover(T, m, o.time ?? (o.lead ? o.lead.time : 0)); list.push({ ...p, steer: 0, dead: 0, color: look.dark ? '#A9A6B4' : '#8E9C8A', skin: 'mover' + b.id, size: (p.r || 10) / 10, lift: 0, rays: null, moves: false }); }
  if (view === 'follow' && chosen) { const v = list.find(v => v.car === chosen && !v.dead); if (v) lead = v; else chosen = null; }
  matter(o, list, lead, dt, b); acts.cars(b, list, mood > .35 || (look.night ?? (look.dark ? 1 : 0)) > .3, warp); acts.trails.draw(b, story ? [] : list, warp, q.fx); if (lead && !lead.dead) UNI.uLead.value.set(b.X(lead.x), 0, b.Z(lead.y)); else if (!story) UNI.uLead.value.set(999, 0, 999);
  const following = !shot && (view === 'follow' || view === 'wheel' || (!view && o.follow)) && lead; acts.see(b, lead && !lead.dead && lead.rays && o.rays ? lead : null, L().RAYS.slice(0, o.rays || 0)); if (story) { acts.swarm(b, story.list, calm ? 1e9 : story.t * story.rate, q.ghosts); } else acts.ghosts.count = 0, acts.ghosts.visible = false;
  plotsOn(o, b, story); learning(o, b, story);
  b.tick(calm ? 0 : dt, calm ? 0 : now, places); acts.update(dt, now); for (const p of list) if (p.car && !p.dead) shown.push(p); film(o, b, dt, following ? lead : null); if (!warmed) { warmed = true; R.compile(scene, camera); } R.render(scene, camera); labels(o, dt, list, story); if (shot) run(dt);
}
function rush(o, b, dt, q, story) { // stars and road light. At rest, outside the Galaxy, nothing of it is drawn
  const space = !!b.look.space, on = warp > .02; UNI.uWarp.value = warp; UNI.uFine.value = q.fx > .4 ? 1 : 0; if (!calm) UNI.uFlow.value = (UNI.uFlow.value + dt * (1 + min(4, (o.beyond || 0) * .16)) * (space ? lerp(.06, 1.1, warp * warp) : warp * warp * 1.1)) % 800; if (b.ring) b.ring.visible = space || on;
  const s = acts.stars; s.visible = space || on; if (s.visible) { s.geometry.instanceCount = 90 + 610 * q.fx | 0; R.getDrawingBufferSize(STARS.uRes.value).multiplyScalar(.5); STARS.uHalf.value.set(b.hx, b.hz); STARS.uBase.value = space ? 1 : 0; }
}
function matter(o, list, lead, dt, b) { // what the fleet is made of. A better material runs through the cars from the first one outwards
  const m = clamp(round(o.matter || 0), 0, 6); if (made < 0 || m < made || calm) { change = null; made = m; } else if (m > made) { change = { from: made, t: 0, x: lead ? lead.x : 0, y: lead ? lead.y : 0, lit: new Set() }; made = m; wave.material.color.set(TRAIL_TINT[m]); }
  for (const v of list) if (v.car) v.matter = RIVAL[v.e.kind] ? 0 : m; const c = change; wave.visible = !!c; if (!c) return; c.t += dt; if (c.t > 1.45) { change = null; wave.visible = false; return; }
  for (const v of list) if (v.matter) { v.turn = smooth(0, 1, (c.t - min(.7, hypot(v.x - c.x, v.y - c.y) / 700)) / .7); v.was = c.from; if (v.turn > .1 && !v.dead && !c.lit.has(v.car)) { c.lit.add(v.car); if (c.lit.size < 30) acts.sparkle(b, v); } }
  const k = 1 - (1 - c.t / 1.45) ** 2; { const e = b.ride(c.x, c.y); wave.position.set(e.x, e.y + .25, e.z); } wave.scale.setScalar(1 + k * 26); wave.material.opacity = (1 - k) * .75;
}
function plotsOn(o, b, story) {
  let n = 0, k = 0, g = 0; const beat = calm ? 0 : sin(now * 2.8); if (!story) plots.forEach((p, j) => {
    const s = b.sites[j]; if (!s || p.state === 'hidden') return; const over = p.state === 'built' && !(b.stops[j] && b.stops[j].side), on = sel(o) === j || api.hover === j, x = over ? s.p.x : s.x, z = over ? s.p.z : s.z;
    if (p.state === 'open') pads.setMatrixAt(n++, mat(s.x, s.y, s.z, -s.p.a, (phone ? 1.25 : 1) * (1 + beat * .035 + (on ? .1 : 0)))); if (p.state === 'next') shuts.setMatrixAt(k++, mat(s.x, s.y, s.z, camera.position.x < -20 && w < h ? -PI / 2 : 0, phone ? 1.2 : 1));
    if (on || (o.swap && (p.state === 'built' || p.state === 'open'))) halos.setMatrixAt(g++, mat(x, .42 + (over ? s.p.y : s.y), z, 0, (over ? (b.half + 1.6) / 2.9 : p.state === 'built' ? 1.7 : 1.15) * (1 + (o.swap ? beat * .05 : 0))));
  }); for (const [m, c] of [[pads, n], [shuts, k], [halos, g]]) { m.count = c; m.visible = c > 0; if (c) m.instanceMatrix.needsUpdate = true; }
}
function learning(o, b, story) { // a line and a flag as far as it ever got, and a ring on the hardest spot
  const T = o.learn, t = o.track, at = i => ({ x: b.X(t.px[i]), y: b.P[i].y + abs(b.P[i].b) * b.half, z: b.Z(t.py[i]), a: t.ang[i] }); far.visible = !!(T && !story && T.far > 12); if (far.visible) { const p = at((t.start + T.far) % t.N); far.position.set(p.x, b.roadY + .01 + p.y, p.z); far.rotation.y = -p.a; }
  hot.visible = !!(T && !story && T.hot); hotAt = null; if (hot.visible) { const k = calm || T.busy ? .5 : now * .8 % 1; { const e = b.ride(T.hot.x, T.hot.y, T.hot.i); hot.position.set(e.x, e.y + .1, e.z); } hot.scale.setScalar(T.busy ? 1.4 : .8 + k); hot.material.opacity = T.busy ? .9 : 1 - k * .8; hotAt = hot.position; }
}
// ---------- Camera ----------
const NEAR = camera.near; function film(o, b, dt, car) {
  const H = b.home(w, h, o.pad), fly = cut || calm ? 1 : 1 - exp(-dt * (car ? view === 'wheel' ? 8 : 5 : 3.4)), up = new THREE.Vector3(0, 1, 0); let pos, at, fov = H.fov, z = zoom;
  if (car && ride && eye && hypot(b.X(car.x) - ride.x, b.Z(car.y) - ride.z) < 20) { const dx = b.X(car.x) - ride.x, dz = b.Z(car.y) - ride.z; eye.pos.x += dx; eye.at.x += dx; eye.pos.z += dz; eye.at.z += dz; } ride = car ? { x: b.X(car.x), z: b.Z(car.y) } : null; // the camera rides along, however fast time runs
  if (car) { let da = car.a - head; da = Math.atan2(sin(da), cos(da)); head = cut || calm ? car.a : head + da * (1 - exp(-dt * 9)); const E = b.ride(car.x, car.y, car.i, car.a), x = E.x, y = E.z, Y = E.loop ? E.flatY : E.y - .3, t = (w < h ? 1.3 : 1) / z, cx = cos(head), cz = sin(head); if (view === 'wheel') { const k = w < h ? 1.25 : 1, back = b.base(car.x - cx * 90 * k, car.y - cz * 90 * k), ahead = b.base(car.x + cx * 90, car.y + cz * 90, car.i); pos = new THREE.Vector3(x - cx * 8.6 * k, max(Y + 4.4 * k, min(back.y, Y + 3) + 2.6), y - cz * 8.6 * k); at = new THREE.Vector3(x + cx * 5, E.loop ? lerp(Y, E.y, .5) + 1 : lerp(Y, ahead.y, .6) + .9, y + cz * 5); fov = w < h ? 62 : 54; if (E.u >= 0 && E.u < 1.5 && !calm) { const m = smooth(0, .2, E.u) * (1 - smooth(1.05, 1.5, E.u)), f = b.loop(E.u - lerp(.135, .3, smooth(.8, 1.4, E.u))), c = b.loop(E.u + .05); pos.lerp(V.set(f.x + f.sx * E.o + f.ux * 2.6, b.roadY + f.y + f.uy * 2.6, f.z + f.sz * E.o + f.uz * 2.6), m); at.lerp(V.set(c.x + c.sx * E.o + c.ux * .6, b.roadY + c.y + c.uy * .6, c.z + c.sz * E.o + c.uz * .6), m); up.lerp(V.set(c.ux, c.uy, c.uz), m); } } else { pos = new THREE.Vector3(x - cx * 10 * t, Y + 12 * t, y - cz * 10 * t); at = new THREE.Vector3(x + cx * 2, Y + .8, y + cz * 2); fov = 38; } }
  else { if (shot && shot.kind === 'intro') { const k = smooth(0, 3, shot.t); z = lerp(.62, 1, k); } if (view === 'table') z = .42; const m = view === 'table' || shot ? 0 : 1; at = H.at.clone().add(V.set(pan.x * m, 0, pan.z * m)); pos = H.pos.clone().sub(H.at).divideScalar(z).add(at); }
  const ox = car ? round((o.pad[1] - o.pad[3]) / 2) : 0, oy = car ? round((o.pad[2] - o.pad[0]) / 2) : 0; if (camera.userData.o !== ox + ',' + oy + ',' + w + ',' + h) { camera.userData.o = ox + ',' + oy + ',' + w + ',' + h; if (ox || oy) camera.setViewOffset(w, h, ox, oy, w, h); else camera.clearViewOffset(); } // the followed car stays clear of its card
  if (!eye) eye = { pos: pos.clone(), at: at.clone(), fov, up }; eye.up.lerp(up, fly).normalize(); eye.pos.lerp(pos, fly); eye.at.lerp(at, fly); eye.fov = lerp(eye.fov, fov, fly); cut = false; camera.position.copy(eye.pos); const near = view === 'wheel' ? .5 : NEAR; if (camera.fov !== eye.fov || camera.userData.a !== camera.aspect || camera.near !== near) { camera.near = near; camera.fov = eye.fov; camera.userData.a = camera.aspect; camera.updateProjectionMatrix(); } camera.up.copy(eye.up); camera.lookAt(eye.at); camera.updateMatrixWorld(); unit = h / 2 / Math.tan(eye.fov * PI / 360) / eye.pos.distanceTo(eye.at);
}
function run(dt) { const s = shot; s.t += dt; if (s.t < s.T) return; shot = null; if (s.late) s.late.dispose(); if (s.kind === 'replay') { cut = false; UNI.uLead.value.set(999, 0, 999); } if (s.onEnd) s.onEnd(); }
function quality(dt) { if (!dt || document.hidden) return; pace = lerp(pace, min(dt, .25), .05); slowFor = pace > 1 / 28 ? slowFor + dt : 0; if (slowFor > 2 && step < STEPS.length - 1) { step++; slowFor = 0; } }

// ---------- Labels: plain elements over the canvas ----------
const pool = []; function labels(o, dt, list = [], story) {
  let n = 0; const put = (x, y, text, kind, alpha = 1) => { let e = pool[n]; if (!e) { e = document.createElement('span'); e.setAttribute('aria-hidden', 'true'); e.style.cssText = 'position:absolute;left:0;top:0;font:700 13px Archivo,Arial,sans-serif;font-variant-numeric:tabular-nums;border-radius:99px;padding:3px 9px;white-space:nowrap;will-change:transform'; tags.append(e); pool.push(e); } n++; if (e.textContent !== text) e.textContent = text; if (e.dataset.k !== kind) { e.dataset.k = kind; const hotTag = kind === 'big' || kind === 'you'; e.style.background = hotTag ? '#A8482A' : '#FAF8F3'; e.style.color = hotTag ? '#FFFDF8' : '#2F2E2A'; e.style.fontSize = kind === 'big' ? '15px' : '13px'; } e.style.opacity = alpha; e.style.display = ''; e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; };
  if (!story) {
    const names = []; if (o.race) for (const v of [...list].reverse()) { if (!v.e) continue; const p = screenOf(v.x, v.y, 2.6 * v.size, v.i), you = v.e.kind === 'lead'; p.y -= 12; for (let i = 0; i < names.length; i++) if (abs(names[i].x - p.x) < 56 && abs(names[i].y - p.y) < 23) { p.y = names[i].y - 24; i = -1; } names.push(p); put(p.x, p.y, v.e.label || (you ? 'You' : v.e.kind), you ? 'you' : 'name'); }
    plots.forEach((p, j) => { if (p.state === 'built' && (sel(o) >= 0 || api.hover === j)) { const a = anchor(j); if (a) put(a.x, a.y + 20, String(p.l), sel(o) === j ? 'big' : 'name'); } });
    pops = pops.filter(p => (p.t += dt) < p.T); const near = []; for (const p of [...pops].reverse()) { const k = p.t / p.T, a = screenOf(p.x, p.y, 2.2), half = p.text.length * (p.big ? 4.6 : 4) + 14, x = clamp(a.x, half, max(half, w - half)), y = a.y - (calm ? 14 : (1 - (1 - k) ** 3) * 34); if (phone && y < o.pad[0] - 6 || near.some(q => abs(q[0] - x) < half + q[2] - 6 && abs(q[1] - y) < 22)) continue; near.push([x, y, half]); put(x, y, p.text, p.big ? 'big' : 'pop', clamp(min(k * 9, (1 - k) * 3.2), 0, 1)); }
  } for (let i = n; i < pool.length; i++) if (pool[i].style.display !== 'none') pool[i].style.display = 'none';
}
const banner = document.createElement('div'); banner.style.cssText = 'position:absolute;left:50%;top:max(28px,9%);transform:translateX(-50%);text-align:center;color:#FFFDF6;font-family:Archivo,Arial,sans-serif;width:min(92vw,560px);transition:opacity .4s;opacity:0'; tags.append(banner);
function say(title, sub) { banner.style.opacity = title ? 1 : 0; if (!title) return; banner.textContent = ''; const a = document.createElement('div'), c = document.createElement('div'); a.textContent = title; a.style.cssText = 'font-size:clamp(26px,5vw,42px);font-weight:800;line-height:1.1;text-wrap:balance'; c.textContent = sub; c.style.cssText = 'font-size:16px;font-weight:600;margin-top:6px;opacity:.9'; banner.append(a, c); }

// ---------- From the screen to the world ----------
const screenOf = (x, y, up = 0, i) => { if (!R) return project(x, up, y); if (!world) return { x: 0, y: 0 }; const e = world.ride(x, y, i, 0, up); return project(e.x, e.y, e.z); };
function anchor(j) { const p = plots[j]; if (!p) return null; if (!R) { const t = still && still.t; return t ? map2(t.px[p.i], t.py[p.i]) : null; } const s = world && world.sites[j]; if (!s) return null; const k = world.stops[j], over = p.state === 'built' && k && k.group && !k.side, q = over ? project(s.p.x, 1.4 + s.p.y, s.p.z) : project(s.x, s.y + (p.state === 'built' ? 1.6 : .3), s.z); return { x: q.x, y: q.y }; }
const reach = () => clamp(2.8 * unit, 24, 60);
function slide(dx, dy) { const b = world; if (!b || !b.fit) return; const { az, pitch } = b.fit, x = -dx / unit, y = -dy / unit / sin(pitch); pan.x = clamp(pan.x + cos(az) * x + sin(az) * y, -b.hx, b.hx); pan.z = clamp(pan.z - sin(az) * x + cos(az) * y, -b.hz, b.hz); }
function magnify(k, x, y) { const z = clamp(zoom * k, .6, 4), f = 1 - zoom / z, cx = (padNow[3] + w - padNow[1]) / 2, cy = (padNow[0] + h - padNow[2]) / 2; slide(-(x - cx) * f, -(y - cy) * f); zoom = z; if (z <= 1) pan = { x: pan.x * .5, z: pan.z * .5 }; if (z < 1.02 && k < 1) pan = { x: 0, z: 0 }; }
if (R) {
  cv.addEventListener('pointerdown', e => { if (!pointers.size) dragged = false; pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); pinch = 0; if (shot && shot.t > .5) shot.T = 0; });
  cv.addEventListener('pointermove', e => { const p = pointers.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (!dragged && hypot(p.x - p.x0, p.y - p.y0) > 9) { dragged = true; try { cv.setPointerCapture(e.pointerId); } catch {} } if (!dragged) return; if (pointers.size === 1) slide(dx, dy); else { const [a, b] = [...pointers.values()], d = hypot(a.x - b.x, a.y - b.y); if (pinch) magnify(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2); pinch = d; slide(dx / 2, dy / 2); } });
  for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, e => { pointers.delete(e.pointerId); pinch = 0; }); cv.addEventListener('click', e => { if (dragged) { e.stopImmediatePropagation(); dragged = false; } }, true); // a drag is never a tap
  cv.addEventListener('wheel', e => { e.preventDefault(); magnify(exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), e.clientX, e.clientY); }, { passive: false });
}

// ---------- Without WebGL: the same game on a flat drawing ----------
const g2 = R ? null : cv.getContext('2d'), map2 = (x, y) => still ? { x: still.x + x * still.z, y: still.y + y * still.z } : { x: 0, y: 0 };
if (!R) { const p = document.createElement('p'); p.textContent = 'This browser cannot show the 3D world, so you see a simple map. The game works the same.'; p.style.cssText = 'position:absolute;left:50%;top:42%;transform:translateX(-50%);margin:0;width:min(84vw,400px);padding:14px 18px;border-radius:16px;background:#FAF8F3;text-align:center;font:600 15px Archivo,Arial,sans-serif;color:#2F2E2A'; tags.append(p); setTimeout(() => p.remove(), 12e3); }
function flat(o) {
  const t = o.track, k = LOOKS[o.world] || LOOKS[0], d = min(devicePixelRatio || 1, 2), [pt, pr, pb, pl] = o.pad; if (cv.width !== round(w * d) || cv.height !== round(h * d)) { cv.width = round(w * d); cv.height = round(h * d); } const xs = Array.from(t.px), ys = Array.from(t.py), x0 = min(...xs) - 60, x1 = max(...xs) + 60, y0 = min(...ys) - 60, y1 = max(...ys) + 60, z = min((w - pl - pr) / (x1 - x0), (h - pt - pb) / (y1 - y0)); still = { t, z, x: (pl + w - pr) / 2 - (x0 + x1) / 2 * z, y: (pt + h - pb) / 2 - (y0 + y1) / 2 * z }; unit = z * 10;
  g2.setTransform(d, 0, 0, d, 0, 0); g2.fillStyle = k.ground; g2.fillRect(0, 0, w, h); const road = (c, l) => { g2.strokeStyle = c; g2.lineWidth = l * z; g2.lineJoin = 'round'; g2.beginPath(); for (let i = 0; i < t.N; i++) { const p = map2(t.px[i], t.py[i]); g2.lineTo(p.x, p.y); } g2.closePath(); g2.stroke(); }, dot = (x, y, r, c) => { const p = map2(x, y); g2.fillStyle = c; g2.beginPath(); g2.arc(p.x, p.y, r, 0, 7); g2.fill(); }; road(k.side, t.half * 2 + 14); road(k.road, t.half * 2); for (const r of t.rocks || []) dot(r.x, r.y, r.r * z, k.side);
  plots.forEach((p, j) => { if (p.state === 'hidden') return; const a = anchor(j); g2.fillStyle = p.state === 'built' ? k.accent : '#FAF8F3'; g2.beginPath(); g2.arc(a.x, a.y, 12, 0, 7); g2.fill(); g2.fillStyle = p.state === 'built' ? '#FFF' : '#5A5348'; g2.font = '700 14px Archivo,Arial,sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText(p.state === 'built' ? String(p.l) : p.state === 'open' ? '+' : '·', a.x, a.y + 1); });
  shown = []; for (const e of o.cars) { const x = mix(e.car, 'x', o.mix), y = mix(e.car, 'y', o.mix); if (e.kind === 'ghost') continue; dot(x, y, e.kind === 'lead' ? 6 : 4, e.kind === 'lead' ? k.accent : e.kind === 'gold' ? GOLD : k.blue); shown.push({ x, y, i: e.car.i, car: e.car }); } hotAt = null;
}

// ---------- Small still pictures for the map and the garage ----------
const stills = new Map(), stage2 = new THREE.Scene(), cam2 = new THREE.PerspectiveCamera(24, 1, .1, 900), sun2 = sun.clone(), fill2 = fill.clone(); sun2.castShadow = false; stage2.add(sun2, fill2);
function sheet(el) { const W = el.clientWidth || el.width, H = el.clientHeight || el.height, d = min(window.devicePixelRatio || 1, 2); if (!W || !H) return null; el.width = round(W * d); el.height = round(H * d); return { q: el.getContext('2d'), W: el.width, H: el.height }; }
function picture(e, id, sky, make) { // draws once with the main renderer into a corner of its canvas, and keeps the result
  id += ':' + e.W + ':' + e.H; let c = stills.get(id); if (!c) { if (!R) return; const kw = min(1, cv.width / e.W, cv.height / e.H), a = round(e.W * kw), b = round(e.H * kw), p = R.getPixelRatio(), end = make(a, b), night = NIGHT.value; if (cv.width < 8) return; stage2.background = sky ? new THREE.Color(sky) : null; const uS = UNI.uShow.value; UNI.uShow.value = 9; R.setViewport(0, 0, a / p, b / p); R.setScissor(0, 0, a / p, b / p); R.setScissorTest(true); R.render(stage2, cam2); c = document.createElement('canvas'); c.width = a; c.height = b; c.getContext('2d').drawImage(cv, 0, cv.height - b, a, b, 0, 0, a, b); R.setScissorTest(false); R.setViewport(0, 0, w, h); UNI.uShow.value = uS; NIGHT.value = night; end(); if (world) R.render(scene, camera); if (stills.size > 40) stills.clear(); stills.set(id, c); }
  e.q.clearRect(0, 0, e.W, e.H); e.q.drawImage(c, 0, 0, e.W, e.H);
}

const api = {
  canvas: cv, hover: -1, draw,
  stop(j) { const s = world && world.stops[j]; if (s && s.group && s.heat < .4) s.heat = 1; },
  pop(x, y, text, big = false) { // at most six at once: near ones share a label, small ones give way
    const near = pops.find(p => hypot(p.x - x, p.y - y) < 90 && p.t < .35); if (near && (!big || near.big)) { near.text = String(text); return; } if (pops.length >= 6) { const i = pops.findIndex(p => !p.big); if (!big || i < 0) return; pops.splice(i, 1); } pops.push({ x, y, text: String(text), big, t: 0, T: big ? 1.3 : .9 });
  },
  burst(x, y, kind) {
    if (!world || calm) return; const e = world.ride(x, y), X = e.x, Z = e.z, Y = e.y - .3, a = world.look.accent; if (kind === 'crash') acts.spray(X, Y + .8, Z, 5, [a, '#FBF6EA'], 3, 5); else if (kind === 'saved') { acts.spray(X, Y + 1, Z, 8, ['#A9CFAE', '#F6F3E4'], 2.6, 6); acts.puff(X, Y + .3, Z, 5, 1.2); } else if (kind === 'line') acts.spray(X, Y + 2, Z, 46, PARTY, 5, 11); else if (kind === 'star') { acts.spray(X, Y + 1.4, Z, 18, ['#F3D58A', '#FFFAF0', '#E6BD66'], 4, 8); acts.puff(X, Y + .2, Z, 8, 2.6); } else if (kind === 'boost') acts.puff(X, Y + .1, Z, 2, .9); else if (kind === 'coin') acts.spray(X, Y + 1, Z, 7, ['#E6BD66', '#D9A548'], 2.6, 9);
  },
  hush() { pops = []; },
  fireworks(n = 6) { if (!world || calm) return; const b = world; for (let i = 0; i < n; i++) setTimeout(() => { if (world !== b) return; const p = b.P[Math.random() * b.P.length | 0]; acts.spray(p.x, p.y + 5 + Math.random() * 6, p.z, 26, PARTY.slice(i % 4, i % 4 + 2), 7, 5); }, i * 210 + Math.random() * 90); },
  at: j => anchor(j) || { x: 0, y: 0 }, screen: (x, y) => { const p = screenOf(x, y, .5); return { x: p.x, y: p.y }; },
  car(px, py) { let best = null, d = matchMedia('(hover: none)').matches ? 52 : 34; for (const v of shown) { const p = screenOf(v.x, v.y, .8, v.i), k = hypot(p.x - px, p.y - py); if (k < d && !p.behind) { d = k; best = v.car; } } return best; }, // the car under a finger
  hot(px, py) { if (!hotAt) return false; const p = project(hotAt.x, hotAt.y, hotAt.z); return hypot(p.x - px, p.y - py) < 30; },
  hit(px, py) { let best = -1, near = 1e9; plots.forEach((p, j) => { if (p.state === 'hidden') return; const a = anchor(j); if (!a) return; const d = hypot(a.x - px, a.y - py); if (d < reach() && d < near) { near = d; best = j; } }); return best; },
  tint: i => { const p = LOOKS[i] || LOOKS[0]; return { ground: p.ground, ink: p.dark ? '#F2E8DE' : '#3F4A36', dark: !!p.dark }; },
  preview(el, i, seed = 1) {
    const e = sheet(el); if (e) picture(e, 'w' + i + ':' + seed, LOOKS[i].sky, (W, H) => { const b = new World(L().makeTrack(seed, L().WORLDS[i].shape, 34), i, { lite: true }), k = b.home(W, H, [H * .03, W * .02, H * .03, W * .02]), d = b.look.dark; sun2.position.copy(sun.position); sun2.intensity = b.look.sunPower ?? (d ? 2.1 : 2.25); sun2.color.set(b.look.sun || (d ? '#F4ECE6' : '#FFEFD6')); fill2.intensity = b.look.fillPower ?? (d ? 2.3 : 1.9); fill2.color.set(b.look.fill || (d ? '#DCE2F2' : '#EEF3FA')); fill2.groundColor.set(b.look.bounce || (d ? '#A79A96' : '#E6D0AC')); NIGHT.value = b.look.night ?? (d ? .8 : 0); stage2.add(b.group); cam2.fov = 24; cam2.aspect = W / H; cam2.near = 4; cam2.updateProjectionMatrix(); cam2.position.copy(k.pos); cam2.lookAt(k.at); return () => b.dispose(); });
  },
  portrait(el, skin, i = 0) {
    const e = sheet(el); if (e) picture(e, 'c' + skin + i, null, (W, H) => { const c = carModel(skin) , g = new THREE.Group(), m = (geo, col) => { const k = new THREE.InstancedMesh(geo, MAT, 1); k.setMatrixAt(0, mat(0, 0, 0)); k.setColorAt(0, new THREE.Color(col)); g.add(k); return k; }, look = LOOKS[i], own = [m(c.body, c.color || look.accent), ...c.wheels.map(p => { const k = m(c.wheel, '#FFF'); k.position.set(...p); return k; })]; sun2.position.set(20, 60, 46); sun2.intensity = 2.25; sun2.color.set('#FFEFD6'); fill2.intensity = 2.1; fill2.color.set('#EEF3FA'); fill2.groundColor.set('#E6D0AC'); NIGHT.value = 0; stage2.add(g); g.rotation.y = -.55; const box = new THREE.Box3().setFromObject(g), s = box.getBoundingSphere(new THREE.Sphere()); cam2.fov = 24; cam2.aspect = W / H; cam2.near = .1; cam2.updateProjectionMatrix(); const D = s.radius * .8 / Math.sin(12 * PI / 180) / min(1, cam2.aspect); cam2.position.set(s.center.x, s.center.y + D * .42, s.center.z + D * .9); cam2.lookAt(s.center); return () => { g.removeFromParent(); own.forEach(k => k.dispose()); }; });
  },
  // New in 3D
  view(mode, car = null) { view = mode === 'home' ? null : mode; chosen = car; zoom = 1; pan = { x: 0, z: 0 }; if (calm) cut = true; },
  get moved() { return zoom !== 1 || !!pan.x || !!pan.z; },
  lines(on) { showLines = !!on; },
  color(k) { const f = k > .995 ? '' : `saturate(${k.toFixed(2)})`; if (cv.style.filter !== f) cv.style.filter = f; }, // an empty street looks a little pale
  memory() { const m = world && world.drives ? world.drives.filter(d => d.whole).length : 0; return { kept: m, total: world ? world.total || 0 : 0 }; },
  // The title film, before the game draws anything or on top of it. from: seconds already passed, or less than 0 to wait on the still picture. `go` starts it
  times: TIMES,
  opening({ from = 0, line, onEnd }) {
    if (!R || calm || matchMedia('(prefers-reduced-motion: reduce)').matches) return null; const board = world && world.group; if (board) board.visible = false; tags.style.display = 'none'; const extras = [wave, acts.stars, pads, shuts, halos, hot, far, acts.beams, acts.tips, acts.ghosts].map(m => [m, m.visible]); for (const [m] of extras) m.visible = false;
    let film = opening({ R, scene, camera, sun, fill, acts, cv }), t = from, last = 0, over = false, said = null; filming = true; const d = min(window.devicePixelRatio || 1, STEPS[step].dpr);
    const end = () => { if (over) return; over = true; filming = false; film.end(); for (const [m, v] of extras) m.visible = v; if (board) board.visible = true; tags.style.display = ''; w = h = 0; shade = -1; if (world) light(world.look, world); cut = true; if (onEnd) onEnd(); };
    const tick = ms => { if (over) return; requestAnimationFrame(tick); const W = cv.clientWidth, H = cv.clientHeight, dt = last ? min(.25, (ms - last) / 1000) : 0; last = ms; if (!W || !H) return; if (cv.width !== floor(W * d) || cv.height !== floor(H * d)) { R.setPixelRatio(d); R.setSize(W, H, false); } if (t >= 0) t += dt; const text = t < 0 ? '' : film.line(t); if (line && text !== said) line(said = text); try { film.draw(t, ms / 1000, dt, W, H); } catch (e) { console.error(e); end(); return; } if (t >= TIMES.end) end(); };
    requestAnimationFrame(tick); return { go() { t = 0; }, skip: end, get t() { return t; }, set t(v) { t = v; } };
  },
  intro(onEnd) { if (!R || calm) { if (onEnd) onEnd(); return false; } share = 0; cut = true; shot = { kind: 'intro', t: 0, T: 3.4, onEnd }; return true; },
  replay({ title = 'How it learned', onEnd } = {}) { // every remembered drive of this road starts again, together
    const s = world && world.drives && world.story(); if (!R || !s || s.list.length < 2) { if (onEnd) onEnd(); return false; } const all = world.total, T = calm ? 3 : 7; const n = s.list.length; say(title, `${n} real drives${all > 512 ? ` of ${all.toLocaleString('en')}` : ''}, ${s.runs[0] === s.runs[1] ? `run ${s.runs[0] + 1}` : `runs ${s.runs[0] + 1} to ${s.runs[1] + 1}`}`);
    zoom = 1; pan = { x: 0, z: 0 }; shot = { kind: 'replay', board: world, t: 0, T, rate: calm ? 1e6 : max(.5, s.long / (T - 1.2)), list: s.list, best: s.best, onEnd: () => { say(''); if (onEnd) onEnd(); } }; return true;
  },
  skip() { if (shot) shot.T = 0; }, get busy() { return shot ? shot.kind : ''; },
  info: () => R ? { calls: R.info.render.calls, triangles: R.info.render.triangles, geometries: R.info.memory.geometries, textures: R.info.memory.textures, programs: R.info.programs.length, step, people: world && world.crowd ? world.crowd.count : 0, lines: world && world.trail ? world.trail.geometry.instanceCount : 0 } : null, set quality(n) { step = clamp(n, 0, STEPS.length - 1); }, get world() { return world; },
};
globalThis.Scene = api;

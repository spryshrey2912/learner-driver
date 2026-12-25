// The title film: a small net wakes up, gets a car, crashes, tries again as a crowd, and the crowd becomes the name.
// It borrows the renderer, the lights and the actors of the stage. Everything is a function of the time t; only sparks are thrown as t passes.
import * as THREE from 'three';
import * as M from './models.js';
import { MAT, NIGHT, UNI, mat, smooth, lerp } from './world.js';

const { PI, min, max, sin, cos, abs, hypot, floor } = Math, clamp = x => min(1, max(0, x)), at = (x, y, z) => new THREE.Vector3(x, y, z);
export const TIMES = { drive: 3.9, crash: 5, again: 6, build: 9, land: 10, end: 13 }; // the music in sound.js follows these
const LINES = [[.5, 'It knows nothing.'], [3.5, 'It drives.'], [5.05, 'It crashes.'], [6.1, 'It tries again.'], [7.6, 'And again.'], [8.8, '']];
const LAYERS = [5, 7, 7, 2], LOGO = 45, HERO = '#D9694F', WALL = 14.6, dummy = new THREE.Color(), up = at(0, 1, 0), quat = new THREE.Quaternion(), one = at(1, 1, 1), M4 = new THREE.Matrix4();
const rnd = n => { const x = sin(n * 127.1 + 11.7) * 43758.5453; return x - floor(x); }, back = k => { k = clamp(k) - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; };
const heroX = t => t < TIMES.drive ? 0 : min(WALL - 1.3, 11 * (t - TIMES.drive) ** 2);

export function opening({ R, scene, camera, sun, fill, acts, cv }) {
  const G = new THREE.Group(), many = (geo, m, n) => { const k = new THREE.InstancedMesh(geo, m, n); k.frustumCulled = false; k.count = n; for (let i = 0; i < n; i++) k.setColorAt(i, dummy.set('#FFF')); G.add(k); return k; }, plain = o => new THREE.MeshBasicMaterial({ color: '#FFF', ...o });
  // the net
  const nodes = LAYERS.flatMap((n, l) => Array.from({ length: n }, (_, i) => ({ l, p: at((l - 1.5) * .95, 1.25 + (i - (n - 1) / 2) * .4, sin(i * 2.4 + l * 1.7) * .3) }))), edges = []; nodes.forEach(a => nodes.forEach(b => { if (b.l === a.l + 1) edges.push([a, b, rnd(edges.length + 3)]); }));
  const balls = many(M.ball(.085, 2), plain(), nodes.length), wires = many(new THREE.CylinderGeometry(1, 1, 1, 5).translate(0, .5, 0), plain({ transparent: true, opacity: .75 }), edges.length), sparks = many(M.ball(.04, 1), plain(), edges.length);
  // the road, its dashes, and the wall
  const road = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), plain({ transparent: true })), dashes = many(new THREE.PlaneGeometry(1.6, .16).rotateX(-PI / 2), plain({ transparent: true }), 60), wall = new THREE.Mesh(M.barrier(), MAT); wall.rotation.y = PI / 2; G.add(road, wall); road.position.y = -.03;
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 420 }, (_, i) => { const a = rnd(i) * PI * 2, h = rnd(i + 500) * 1.2 - .1; return [cos(a) * 260, h * 190, sin(a) * 260]; }).flat(), 3)), new THREE.PointsMaterial({ color: '#CFE0EE', size: 1.5, sizeAttenuation: false, transparent: true })); G.add(stars);
  // the crowd: every half second another, larger try
  const crowd = []; [1, 2, 4, 9, 20, 44, 80].forEach((n, w) => { for (let i = 0; i < n; i++) crowd.push({ t: TIMES.again + w * .5 + rnd(i * 7 + w) * .35, v: 17 + rnd(i + w * 31) * 6, z: (i - (n - 1) / 2) / n * min(26, 3 + n * 1.3) + (rnd(i * 3 + w) - .5), stop: w < 5 && rnd(i * 5 + w * 17) < .75 - w * .1 ? 8 + w * 7 + rnd(i + 90) * 9 : 1e9 }); });
  const ghosts = many(M.ghostCar(), MAT, crowd.length);
  // the name, in blocks
  let cubes = null, cells = [], size = null;
  function letters(two) {
    if (cubes) { G.remove(cubes); cubes.dispose(); } const c = document.createElement('canvas'), q = c.getContext('2d', { willReadFrequently: true }), H = 23, rows = two ? ['CRASH', 'BORN'] : ['CRASHBORN']; c.width = 260; c.height = 40; cells = []; let wide = 0;
    rows.forEach((text, r) => { q.clearRect(0, 0, 260, 40); q.font = '900 32px Archivo, sans-serif'; q.textBaseline = 'alphabetic'; q.fillStyle = '#000'; const w = q.measureText(text).width, mid = q.measureText('CRASH').width; q.fillText(text, 4, 30); const d = q.getImageData(0, 0, 260, 40).data; wide = max(wide, w); for (let y = 0; y < 40; y++) for (let x = 0; x < 260; x++) if (d[(y * 260 + x) * 4 + 3] > 120) cells.push({ u: x - 4 - w / 2, v: 30 - y + (rows.length - 1 - r) * (H + 4), blue: two ? r === 1 : x - 4 > mid }); });
    const g = new THREE.BoxGeometry(5, 1.02, 1.02), n = g.attributes.normal, col = []; for (let i = 0; i < n.count; i++) { const k = n.getX(i) > .5 ? 1 : n.getY(i) > .5 ? .72 : .5; col.push(k, k, k); } g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.translate(-2.5, 0, 0);
    const s = two ? .3 : .24; size = { s, w: wide * s, h: rows.length * (H + 4) * s, two }; cubes = many(g, new THREE.MeshBasicMaterial({ vertexColors: true }), cells.length); cells.forEach((e, i) => { cubes.setColorAt(i, dummy.set(e.blue ? '#2F6F8F' : '#C0562F')); e.a = i * 1.7; e.d = (e.u * s / size.w + .5) * .35 + rnd(i) * .3; e.from = at(LOGO - 30 - rnd(i + 5) * 30, 1 + rnd(i + 9) * 16, (rnd(i + 2) - .5) * 44); }); cubes.instanceColor.needsUpdate = true;
  }
  const old = { sun: sun.position.clone(), color: sun.color.clone(), power: sun.intensity, target: sun.target.position.clone(), fov: camera.fov, back: scene.background, show: UNI.uShow.value, group: acts.group.position.clone() }, flatBoard = { X: x => x, Z: y => y, roadY: 0, look: { dark: true, glow: '#8FC4DC', blue: '#8FC4DC' } };
  scene.add(G); scene.background = null; UNI.uShow.value = 9; acts.clear(); camera.near = .5; camera.far = 600; camera.clearViewOffset(); camera.userData.o = '';
  const pos = at(0, 0, 0), look = at(0, 0, 0), sky = [new THREE.Color(), new THREE.Color()], NIGHTSKY = ['#0E121C', '#222B40'], DAWN = ['#A9C6CF', '#F8DDBD']; let was = -1, shook = 0;
  const throwAt = (x, y, z, n, c, v, u) => acts.spray(x, y, z, n, c, v, u);

  return {
    // t < 0 is the still opening screen: the net sleeps, high in the picture so that the words fit under it
    draw(t, now, dt, W, H) {
      if (!cubes || size.two !== W / H < 1) letters(W / H < 1);
      const idle = t < 0, T = max(0, t), tall = W / H < 1, far = tall ? 1.75 : 1, day = smooth(6.8, 9.6, T), passed = s => was < s && T >= s && !idle; camera.aspect = W / H;
      sky.forEach((c, i) => c.set(NIGHTSKY[i]).lerp(dummy.set(DAWN[i]), day)); cv.style.background = `linear-gradient(#${sky[0].getHexString()},#${sky[1].getHexString()})`; NIGHT.value = 1 - day; stars.material.opacity = 1 - day; stars.visible = day < 1;
      sun.color.set('#A9BCF2').lerp(dummy.set('#FFEFD6'), day); sun.intensity = lerp(2.3, 2.3, day); fill.color.set('#8CA0D6').lerp(dummy.set('#EEF3FA'), day); fill.groundColor.set('#5E6688').lerp(dummy.set('#E6D0AC'), day); fill.intensity = lerp(1.5, 1.9, day);
      // the net wakes from its eyes to its hands, then slips into the car
      const inCar = smooth(3, 3.5, T), ns = lerp(1, .32, inCar) * (T > 3.6 ? 0 : 1), wake = idle ? -1 : T / 2.2 * 4, breath = .5 + .5 * sin(now * 1.6), blue = dummy; balls.visible = wires.visible = sparks.visible = ns > 0;
      const put = p => at(p.x * ns, lerp(p.y, .75 + (p.y - 1.25) * .32, inCar), p.z * ns);
      if (ns) {
        nodes.forEach((n, i) => { const on = clamp(wake - n.l + .3), beat = on * (.55 + .45 * sin(now * 9 + i * 2.1)); balls.setMatrixAt(i, M4.compose(put(n.p), quat.identity(), one.setScalar(ns * (1 + beat * .5)))); balls.setColorAt(i, blue.set('#3C5168').lerp(new THREE.Color('#BFEBFF'), idle ? .12 + breath * .2 : on * (.6 + beat * .4))); });
        edges.forEach(([a, b, r], i) => { const A = put(a.p), B = put(b.p), on = clamp(wake - a.l - r * .4), d = B.clone().sub(A), l = d.length(), k = (now * (1.1 + r) + r * 7) % 1; wires.setMatrixAt(i, M4.compose(A, quat.setFromUnitVectors(up, d.normalize()), one.set(ns * (.006 + on * .009), l * (idle ? 1 : max(.35, on)), ns * (.006 + on * .009)))); wires.setColorAt(i, blue.set('#33455C').lerp(new THREE.Color('#6FC3E8'), on * (.3 + r * .6))); sparks.setMatrixAt(i, M4.compose(A.addScaledVector(d, l * k), quat.identity(), one.setScalar(on > .6 ? ns : 0))); });
        for (const m of [balls, wires, sparks]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
      }
      // the road
      const wide = lerp(5, 34, smooth(6, 8.2, T)), open = smooth(2.9, 3.8, T); road.scale.set(900 * open, 1, wide); road.position.x = 60; road.material.color.set('#2C3448').lerp(dummy.set('#E9D8BE'), day); road.material.opacity = .9 * open * (1 - smooth(9, 9.7, T)); road.visible = open > 0 && road.material.opacity > 0; dashes.visible = road.visible; dashes.material.opacity = road.material.opacity * .8; for (let i = 0; i < 60; i++) dashes.setMatrixAt(i, mat(-30 + i * 4, .01, 0, 0, open)); dashes.instanceMatrix.needsUpdate = true;
      wall.visible = T > 3.4 && T < 6.6; wall.position.set(WALL, T > TIMES.crash ? max(0, sin(clamp((T - 5) / .6) * PI)) * 1.6 : 0, 0); wall.position.x += T > 5 ? min(1, (T - 5) * 1.6) * 3 : 0; wall.rotation.z = T > 5 ? min(1, (T - 5) * 1.7) * 1.5 : 0; wall.scale.setScalar(back((T - 3.5) / .4) * (1 - smooth(6.2, 6.6, T)));
      // the cars
      const list = [], hx = heroX(T); if (T > 3 && T < 6.6) { const k = back((T - 3) / .45); list.push({ x: hx, y: T < 5 ? sin(max(0, T - 3.9) * 6) * .35 : .2, a: T < 5 ? cos(max(0, T - 3.9) * 6) * .1 * (T > 3.9 ? 1 : 0) : 0, steer: sin(T * 9) * .8, color: HERO, skin: 'hatch', size: max(.01, k * (1 - smooth(6.2, 6.6, T))), lift: (1 - clamp((T - 3) / .3)) * 1.4 + (T > 5 ? sin(clamp((T - 5) / .8) * PI) * 1.9 : 0), tilt: T > 5 ? -clamp((T - 5) / .9) * PI * 2 : 0 }); }
      if (T > TIMES.land - .35) { const k = 1 - (1 - clamp((T - TIMES.land + .35) / 1.1)) ** 3, z = lerp(tall ? 22 : 34, 0, k); list.push({ x: LOGO + 4, y: z, a: -PI / 2 + smooth(.45, 1, k) * (PI / 2 + .55), steer: k < .9 ? -1 : 0, color: HERO, skin: 'hatch', size: tall ? 1.7 : 1.5, lift: T > 11.5 ? abs(sin((T - 11.5) * 9)) * .5 * (1 - smooth(11.5, 12.2, T)) : 0 }); if (k < .8 && !idle) acts.puff(LOGO + 4, .1, z + 1.5, 1, .7); }
      acts.cars(flatBoard, list, day < .6 && T > 3.4); // its lamps come on with the engine
      crowd.forEach((c, i) => { const s = T - c.t, x = -8 + s * c.v, hit = x > c.stop, gone = hit ? (x - c.stop) / c.v : 0, X = min(x, c.stop); if (hit && gone < dt * 1.5 && !idle && T < 9) { throwAt(X, .8, c.z, 7, ['#CFE6EE', HERO, '#FBF6EA'], 3.5, 6); } ghosts.setMatrixAt(i, mat(X, hit ? sin(min(1, gone * 2) * PI) * 1.5 : 0, c.z + (hit ? 0 : sin(s * 3 + i) * .25), hit ? gone * 7 : cos(s * 3 + i) * -.05, s < 0 || T < TIMES.again ? 0 : (1 - smooth(.35, .7, gone)) * (1 - smooth(64, 76, X)) * min(1, s * 5))); }); ghosts.count = crowd.length; ghosts.visible = T > 6 && T < 11.5; ghosts.instanceMatrix.needsUpdate = true; if (was < 0 || !ghosts.done) { crowd.forEach((c, i) => ghosts.setColorAt(i, dummy.set(['#8FC4DC', '#CFE6EE', '#E6BD66', '#D9694F', '#7FB0AE'][floor(rnd(i) * 5)]))); ghosts.instanceColor.needsUpdate = true; ghosts.done = true; }
      // the name
      cubes.visible = T > TIMES.build - .3; if (cubes.visible) { cells.forEach((c, i) => { const k = clamp((T - TIMES.build + .3 - c.d * .9) / .72), e = k * k * (3 - 2 * k), s = size.s, hop = T > TIMES.land ? sin(clamp((T - TIMES.land - c.d * .5) * 3.2) * PI) * .35 : 0; quat.setFromEuler(new THREE.Euler((1 - e) * c.a, (1 - e) * c.a * .7, 0)); cubes.setMatrixAt(i, M4.compose(at(lerp(c.from.x, LOGO, e), lerp(c.from.y, 2.6 + c.v * s + hop, e) + sin(e * PI) * 5, lerp(c.from.z, -c.u * s, e)), quat, one.setScalar(k > 0 ? s * lerp(1.6, 1, e) : 0))); }); cubes.instanceMatrix.needsUpdate = true; }
      // sparks that fly once
      if (passed(3.05)) throwAt(0, .8, 0, 26, ['#8FC4DC', '#CFE6EE'], 4, 6); if (passed(TIMES.crash)) { throwAt(WALL - .6, .9, 0, 60, [HERO, '#FBF6EA', '#8FC4DC', '#E6BD66'], 6, 9); shook = 1; } if (passed(TIMES.land)) { throwAt(LOGO + 2, 2, 0, 70, ['#E6BD66', '#8FC4DC', '#FBF6EA', HERO], 12, 11); acts.puff(LOGO + 2, .3, 0, 26, 9); shook = .8; }
      acts.update(T > 5.05 && T < 5.7 ? dt * .4 : dt, now); // the crash hangs in the air
      // the camera
      const D = max((size.w * .5 + 1.5) / (Math.tan(16 * PI / 180) * camera.aspect), (size.h * .5 + 3) / Math.tan(16 * PI / 180)) + 3, mid = 2.6 + size.h * .42, path = [
        [0, 1.4 * far, 1.5, 6.4 * far, 0, 1.25, 0], [2.9, -1 * far, 1.6, 5.2 * far, 0, 1.2, 0], [3.8, hx + 4.4 * far, 1.5, 4.8 * far, hx + .3, .8, 0], [5, hx + 4 * far, 1.4, 5.6 * far, hx + .4, .9, 0], [6, WALL + 3 * far, 2, 6.6 * far, WALL - .4, 1.2, 0], [7, 27, 5.5, 9 * (tall ? .5 : 1), 7, .5, 0], [8.2, 42, 4.5, 3, 20, .5, 0], [8.9, 56, 8, 1, 24, 1, 0], [9.9, LOGO + D, mid + 2.5, 0, LOGO, mid, 0], [13, LOGO + D * .93, mid + .8, 0, LOGO, mid, 0], [99, LOGO + D * .93, mid + .8, 0, LOGO, mid, 0]];
      let i = 0; while (T >= path[i + 1][0]) i++; const a = path[i], b = path[i + 1], k = smooth(a[0], b[0], T), g = j => lerp(a[j], b[j], k); pos.set(g(1), g(2), g(3)); look.set(g(4), g(5), g(6));
      if (idle) { pos.x += sin(now * .25) * 1.2; } const rest = idle ? 1 : 1 - smooth(0, 1.3, T), net = 1 + (tall ? .5 : .12) * (1 - smooth(2.7, 3.6, T)); pos.x *= net; pos.z *= net * (1 + rest * (tall ? .1 : .55)); look.y -= rest * (tall ? 1.9 : 1.75); pos.y -= rest * .3; // room for the words
      shook = max(0, shook - dt * 1.9); pos.y += sin(now * 71) * shook * .28; pos.x += sin(now * 57) * shook * .22; camera.fov = 32; camera.updateProjectionMatrix(); camera.position.copy(pos); camera.lookAt(look);
      const c = sun.shadow.camera, e = 26; c.left = c.bottom = -e; c.right = c.top = e; c.updateProjectionMatrix(); sun.target.position.set(T > 9 ? LOGO : max(hx, 0), 0, 0); sun.target.updateMatrixWorld(); sun.position.copy(sun.target.position).add(at(24, 60, 30)); R.shadowMap.needsUpdate = true;
      R.render(scene, camera); if (!idle) was = T;
    },
    line: t => { let s = ''; for (const [a, text] of LINES) if (t >= a) s = text; return s; },
    end() { // gives everything back as it was
      scene.remove(G); G.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== MAT) o.material.dispose(); if (o.dispose) o.dispose(); }); acts.clear(); acts.cars(flatBoard, [], false); acts.update(0, 0); scene.background = old.back; cv.style.background = ''; sun.position.copy(old.sun); sun.color.copy(old.color); sun.intensity = old.power; sun.target.position.copy(old.target); sun.target.updateMatrixWorld(); camera.fov = old.fov; camera.near = 4; camera.far = 900; UNI.uShow.value = old.show;
    },
  };
}

// The deep sky under the Galaxy world, painted once into two pictures: far clouds, and a spiral galaxy that turns slowly around the island.
import * as THREE from 'three';

const { PI, cos, sin, min, max, hypot } = Math, canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const picture = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }, ease = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export function clouds(noise) { // violet, rose and blue fog that fades out before its edge
  const n = 220, s = canvas(n, n), q = s.getContext('2d'), im = q.createImageData(n, n), d = im.data; for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) {
    const u = i / n * 2 - 1, v = j / n * 2 - 1, x = i * .045, y = j * .045, w = noise(x + 3, y + 9), a = noise(x + w * 2.4, y + w * 1.7), b = noise(x * .8 + 20, y * .8 + w * 2), c = noise(x * 1.3 + 50, y * 1.3 + 4), body = ease(.36, .74, a), rose = ease(.46, .72, b) * body, blue = ease(.5, .74, c) * ease(.3, .6, a);
    const col = [70 + 150 * rose - 40 * blue, 44 + 26 * rose + 92 * blue, 138 + 28 * rose + 84 * blue]; for (let e = 0; e < 3; e++) d[k + e] = max(0, col[e]); d[k + 3] = 255 * body * .72 * ease(1, .35, hypot(u, v)); }
  q.putImageData(im, 0, 0); return picture(s);
}
export function spiral(r) { // two broad arms with dust lanes, thousands of suns and a dark heart in a ring of fire
  const S = 1024, h = S / 2, c = canvas(S, S), g = c.getContext('2d'); g.translate(h, h); g.globalCompositeOperation = 'lighter'; const glow = (x, y, w, col, a) => { const f = g.createRadialGradient(x, y, 0, x, y, w); f.addColorStop(0, `rgba(${col},${a})`); f.addColorStop(1, `rgba(${col},0)`); g.fillStyle = f; g.fillRect(x - w, y - w, w * 2, w * 2); }, gauss = () => (r() + r() + r() - 1.5) / 1.5;
  glow(0, 0, h * .98, '96,70,190', .3); glow(0, 0, h * .46, '236,110,170', .34); glow(0, 0, h * .24, '255,190,170', .55);
  const spot = (t, arm, wide) => { const R = 46 + t * (h - 70), a = arm * PI + 4.6 * Math.log(1 + t * 3.4) + gauss() * wide / (.6 + t); return [cos(a) * (R + gauss() * 26), sin(a) * (R + gauss() * 26)]; };
  for (let i = 0; i < 620; i++) { const t = r() ** .8, [x, y] = spot(t, i % 2, .34); glow(x, y, 20 + r() * 46, t < .3 ? '246,140,170' : r() < .4 ? '232,92,186' : r() < .55 ? '122,92,240' : '70,170,250', .085 * (1.15 - t * .8)); }
  for (let i = 0; i < 9000; i++) { const t = r() ** .75, [x, y] = r() < .8 ? spot(t, i % 2, .3) : [gauss() * h * .85, gauss() * h * .85], k = r(); if (hypot(x, y) > h * .97) continue; g.globalAlpha = (.25 + .75 * r()) * (1.1 - t * .7); g.fillStyle = k < .5 ? '#FFF6EE' : k < .7 ? '#FFC9DF' : k < .85 ? '#BFD9FF' : '#D9C2FF'; const w = k > .985 ? 3 : .8 + r() * 1.1; g.fillRect(x, y, w, w); } g.globalAlpha = 1;
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { const t = r() * .8 + .06, [x, y] = spot(t, i % 2 + .16, .1); glow(x, y, 9 + r() * 20, '0,0,0', .2); }
  g.globalCompositeOperation = 'source-over'; glow(0, 0, 62, '6,3,16', 1); g.fillStyle = '#05030E'; g.beginPath(); g.arc(0, 0, 33, 0, 7); g.fill(); g.globalCompositeOperation = 'lighter'; for (const [w, col] of [[13, 'rgba(255,120,70,.28)'], [7, 'rgba(255,178,110,.6)'], [2.6, 'rgba(255,246,224,.95)']]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(0, 0, 38, 0, 7); g.stroke(); }
  g.globalCompositeOperation = 'destination-in'; const f = g.createRadialGradient(0, 0, h * .55, 0, 0, h); f.addColorStop(0, '#000F'); f.addColorStop(1, '#0000'); g.fillStyle = f; g.fillRect(-h, -h, S, S); const t = picture(c); t.anisotropy = 8; return t;
}

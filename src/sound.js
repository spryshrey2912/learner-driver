// Every sound is made here from notes and noise: effects, the score of the title film, quiet music for each world, weather and engine.
// A page may not make a sound before the first tap, so nothing plays until the player touches something.
const Sound = (() => {
  let ctx = null, out = null, fx = null, tune = null, echo = null, hiss = null, on = false, music = false, vol = .5, film = null, now_ = { world: 0, heat: 0 }, step = 0, nextAt = 0, timer = 0, loops = null; const last = {}, up = (f, n) => f * 2 ** (Math.min(n, 12) / 12), note = n => 440 * 2 ** ((n - 69) / 12);
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  function start() {
    if (ctx) return; const A = self.AudioContext || self.webkitAudioContext; if (!A) return; ctx = new A(); const c = ctx.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 5; c.connect(ctx.destination); out = gain(vol, c); fx = gain(1.8, out); tune = gain(0, out);
    const d = ctx.createDelay(1), back = gain(.32, d), wet = gain(.28, out), soft = ctx.createBiquadFilter(); d.delayTime.value = .375; soft.type = 'lowpass'; soft.frequency.value = 2200; echo = gain(1, d); d.connect(soft); soft.connect(back); soft.connect(wet); // a soft echo gives it a room
    hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const h = hiss.getChannelData(0); for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;
  }
  const shape = (t, len, loud, rise) => { const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + rise); g.gain.exponentialRampToValueAtTime(.0001, t + Math.max(len, rise + .02)); return g; };
  // o: rise, bus, cut (a low pass, or [from, to]), wet
  const tone = (f, at, len, type = 'sine', loud = .3, to, o = {}) => { const s = ctx.createOscillator(), t = (o.t0 ?? ctx.currentTime) + at, g = shape(t, len, loud, o.rise ?? .012); s.type = type; s.frequency.setValueAtTime(f, t); if (o.tune) s.detune.value = o.tune; if (to) s.frequency.exponentialRampToValueAtTime(to, t + len); let e = s; if (o.cut) { const q = ctx.createBiquadFilter(), c = [].concat(o.cut); q.type = 'lowpass'; q.frequency.setValueAtTime(c[0], t); if (c[1]) q.frequency.exponentialRampToValueAtTime(c[1], t + len); s.connect(q); e = q; } e.connect(g); g.connect(o.bus || fx); if (o.wet) g.connect(o.wet === true ? echo : o.wet); s.start(t); s.stop(t + len + .05); };
  const noise = (at, len, loud, f, to, o = {}) => { const s = ctx.createBufferSource(), q = ctx.createBiquadFilter(), t = (o.t0 ?? ctx.currentTime) + at, g = shape(t, len, loud, o.rise ?? .006); s.buffer = hiss; s.loop = true; q.type = o.type || 'bandpass'; q.Q.value = o.q ?? .8; q.frequency.setValueAtTime(f, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + len); s.connect(q); q.connect(g); g.connect(o.bus || fx); s.start(t, Math.random()); s.stop(t + len + .05); };
  const run = (notes, gap, len, type, loud, o) => notes.forEach((f, i) => tone(f, i * gap, len, type, loud, 0, o));
  const crowd = (len, loud) => { noise(0, len, loud, 900, 1500, { rise: len * .3, q: .6 }); noise(.05, len * .8, loud * .6, 2300, 1900, { rise: len * .25, q: 1.2 }); }, W = { wet: true };
  const BANK = {
    cheer: n => { tone(up(330, n), 0, .1, 'sine', .15, up(440, n)); noise(0, .09, .05, 1800, 2600); }, frenzy: () => { run([392, 494, 587, 784, 988, 1175], .06, .28, 'triangle', .22, W); noise(0, .5, .16, 400, 5000, { rise: .4 }); crowd(1.6, .16); }, build: () => { tone(150, 0, .14, 'sine', .5, 60); noise(0, .07, .2, 500); run([330, 494, 659], .07, .16, 'triangle', .17, W); }, cash: () => { tone(1175, 0, .06, 'sine', .035); tone(1568, .04, .09, 'sine', .03); },
    tap: () => { tone(560, 0, .05, 'triangle', .12, 420); noise(0, .02, .05, 3200); }, no: () => { tone(170, 0, .1, 'triangle', .2, 130); tone(140, .1, .14, 'triangle', .2, 100); }, buy: n => { run([392, 587].map(f => up(f, n)), .06, .16, 'triangle', .24, W); noise(0, .03, .09, 4500); }, perm: n => run([262, 392, 523, 784].map(f => up(f, n)), .07, .34, 'sine', .22, W),
    finish: () => { run([523, 659, 784], .08, .24, 'triangle', .2, W); crowd(1.3, .12); }, trophy: () => { run([523, 659, 784, 1047], .1, .4, 'triangle', .22, W); run([1568, 2093], .4, .5, 'sine', .05, W); }, win: () => { run([392, 523, 659, 784, 1047], .13, .55, 'triangle', .26, W); for (const f of [262, 330, 392]) tone(f, .65, 1.4, 'sawtooth', .07, 0, { cut: [2400, 400], wet: true }); crowd(3, .22); }, lose: () => run([392, 349, 294], .18, .36, 'triangle', .18, W),
    balloon: () => { tone(900, 0, .07, 'triangle', .14, 200); noise(0, .05, .3, 1800); run([784, 988, 1319], .08, .18, 'sine', .18, W); }, light: n => { tone(n === 4 ? 523 : 440, 0, .2, 'square', .07, 0, { cut: 1800 }); tone(110, 0, .12, 'sine', .3, 70); }, go: () => { tone(880, 0, .55, 'square', .08, 0, { cut: 2400, wet: true }); tone(60, 0, .9, 'sawtooth', .16, 170, { cut: [300, 1200] }); noise(.05, .5, .12, 1300, 2600, { q: 3 }); },
    crash: () => { const k = .85 + Math.random() * .4; noise(0, .22, .3, 900 * k, 180); tone(130 * k, 0, .2, 'triangle', .3, 45); run([2100, 2900, 2500].map(f => f * k), .035, .08, 'sine', .025); }, pass: () => run([587, 784], .05, .12, 'triangle', .16, W), rebirth: () => { tone(110, 0, 1.6, 'sine', .35, 440); noise(0, 1.6, .16, 200, 4000, { rise: 1.3 }); run([523, 659, 784, 988], .16, 1, 'sine', .13, W); }, coins: () => run([784, 880, 988, 1175, 1319], .055, .14, 'triangle', .16, W), open: () => { tone(420, 0, .09, 'sine', .1, 620); noise(0, .12, .04, 1200, 3200, { rise: .05 }); }, boost: () => { noise(0, .7, .3, 500, 3600, { rise: .12 }); tone(80, 0, .7, 'sawtooth', .16, 260, { cut: [400, 1600] }); },
  };

  // ---------- Music ----------
  // One quiet loop for each world: four chords, a bass, a wandering tune. `heat` (cheering, frenzy, a race) brings in the drums.
  const SONGS = [[92, 60, [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]]], [84, 57, [[0, 3, 7, 10], [5, 8, 12, 15], [10, 14, 17, 21], [7, 10, 14, 17]]], [96, 62, [[0, 4, 7, 9], [7, 11, 14, 16], [9, 12, 16, 19], [5, 9, 12, 14]]], [76, 64, [[0, 7, 11, 14], [4, 7, 11, 14], [9, 12, 16, 23], [5, 9, 12, 16]]], [104, 57, [[0, 3, 7, 10], [8, 12, 15, 19], [3, 7, 10, 14], [10, 14, 17, 20]]], [80, 59, [[0, 3, 7, 14], [8, 12, 15, 19], [5, 8, 12, 15], [7, 10, 14, 17]]], [100, 52, [[0, 3, 7, 10], [1, 5, 8, 12], [0, 3, 7, 10], [10, 13, 17, 20]]], [68, 61, [[0, 7, 14, 16], [2, 9, 14, 18], [9, 12, 16, 23], [7, 11, 14, 21]]]]; // beats a minute, home note, chords
  let walk = 4, was = -1;
  function beat() { // plans the next moments, in eighth notes
    if (!ctx || ctx.state !== 'running' || !on || !music || film) { nextAt = 0; return; } if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + .08;
    while (nextAt < ctx.currentTime + .6) {
      const [bpm, home, chords] = SONGS[now_.world] || SONGS[0], heat = now_.heat, len = 30 / bpm, i = step % 8, bar = Math.floor(step / 8), c = chords[Math.floor(bar / 2) % 4], o = { t0: nextAt, bus: tune };
      if (step % 16 === 0) c.forEach((n, k) => { for (const d of [-6, 6]) tone(note(home + n - (k === 3 ? 12 : 0)), 0, len * 17, 'triangle', .045, 0, { ...o, tune: d, rise: len * 4, cut: 900 }); });
      if (i === 0 || i === 5 || (heat > .5 && i % 2 === 0)) tone(note(home + c[0] - 24), 0, len * (i ? 1.4 : 3), 'triangle', .2, 0, { ...o, cut: 420 });
      const scale = [...c, ...c.map(n => n + 12)]; if (Math.random() < (i % 2 ? .2 : .42) + heat * .3) { walk = Math.max(0, Math.min(7, walk + Math.round(Math.random() * 4 - 2))); tone(note(home + scale[walk] + (heat > .8 ? 12 : 0)), 0, len * 2.4, 'sine', .085, 0, { ...o, wet: tuneEcho() }); }
      if (bar % 4 !== 3 || heat > .4) { if (i % 2) noise(0, .035, .02 + heat * .04, 7500, 0, { ...o, type: 'highpass' }); if (i === 0 || (heat > .4 && i === 4)) tone(120, 0, .16, 'sine', .16 + heat * .24, 44, o); if (heat > .4 && (i === 2 || i === 6)) noise(0, .1, .09 * heat, 1700, 900, o); }
      step++; nextAt += len;
    }
  }
  let te = null; const tuneEcho = () => { if (!te) { te = gain(.8, echo); tune.gain.value && (te.gain.value = tune.gain.value); } return te; };
  function loop(f, q, type, src) { const g = gain(0, out), b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const s = src || ctx.createBufferSource(); if (!src) { s.buffer = hiss; s.loop = true; } s.connect(b); b.connect(g); s.start(); return { g, b, s }; }
  function mood(o) { // called a few times a second: world, heat 0..1, rain, wind, engine 0..1 or -1
    now_ = o; if (!ctx || ctx.state !== 'running') return; if (!timer) timer = setInterval(beat, 150); const t = ctx.currentTime, v = on && music && !film ? 1.4 : 0; if (v !== was) { was = v; tune.gain.setTargetAtTime(v, t, v ? .8 : .15); tuneEcho().gain.setTargetAtTime(v, t, .3); }
    if (!loops) { if (!on) return; const e = ctx.createOscillator(); e.type = 'sawtooth'; e.frequency.value = 50; loops = { rain: loop(2600, .4, 'bandpass'), wind: loop(420, 1.4, 'bandpass'), engine: loop(340, 1, 'lowpass', e) }; }
    const quiet = !on || film; loops.rain.g.gain.setTargetAtTime(quiet || !o.rain ? 0 : .045, t, .8); loops.wind.g.gain.setTargetAtTime(quiet || !o.wind ? 0 : .07 + .04 * Math.sin(t * .7), t, .8); loops.wind.b.frequency.setTargetAtTime(420 + 180 * Math.sin(t * .5), t, .6);
    loops.engine.g.gain.setTargetAtTime(quiet || !(o.engine >= 0) ? 0 : .035 + o.engine * .035, t, .15); if (o.engine >= 0) { loops.engine.s.frequency.setTargetAtTime(46 + o.engine * 92, t, .1); loops.engine.b.frequency.setTargetAtTime(240 + o.engine * 600, t, .1); }
  }

  // ---------- The title film ----------
  // Written against TIMES in world/opening.js: wake 0, car 3, drive 3.9, crash 5, again from 6 each half second, build 9, land 10, end 13.
  function score(from = 0, tapped = false) {
    if (!on || !ctx || (ctx.state !== 'running' && !tapped)) return; if (ctx.state !== 'running') ctx.resume(); cutFilm(0); const bus = film = gain(.9, out), t0 = ctx.currentTime + .05 - from, wet = gain(.9, echo); bus.also = wet;
    const T = (f, at, len, type, loud, to, o = {}) => at >= from && tone(f, at, len, type, loud, to, { t0, bus, wet, ...o }), N = (at, len, loud, f, to, o = {}) => at >= from && noise(at, len, loud, f, to, { t0, bus, ...o }), drum = (at, k = 1) => { T(150, at, .28, 'sine', .62 * k, 42, { wet: null }); N(at, .04, .16 * k, 2500); }, snare = (at, k = 1) => { N(at, .16, .26 * k, 1900, 900); T(210, at, .1, 'triangle', .18 * k, 140, { wet: null }); }, chord = (ns, at, len, loud, cut) => ns.forEach(n => { for (const d of [-9, 8]) T(note(n), at, len, 'sawtooth', loud, 0, { tune: d, rise: .02, cut }); });
    T(55, 0, 4.2, 'sawtooth', .13, 0, { rise: 2.6, cut: [120, 700], wet: null }); T(110.6, .2, 3.6, 'triangle', .1, 0, { rise: 2 }); // a hum in the dark
    const five = [69, 72, 74, 76, 79, 81, 84, 86, 88]; for (let i = 0; i < 26; i++) T(note(five[Math.floor(i / 26 * 6) + i * 5 % 3]), .1 + 2.7 * (i / 26) ** .8, .22, 'sine', .05 + i * .003);
    T(300, 2.92, .16, 'sine', .3, 900); drum(3.1, .9); N(3.1, .15, .2, 700); // the car drops in
    for (let i = 0; i < 4; i++) N(3.4 + i * .08, .06, .14, 260, 0, { q: 4 }); T(48, 3.7, .35, 'sawtooth', .22, 95, { cut: 700, wet: null }); T(62, 3.95, 1.05, 'sawtooth', .28, 215, { cut: [500, 2600], wet: null, rise: .05 }); T(93, 3.95, 1.05, 'square', .07, 322, { cut: [500, 2000], wet: null, rise: .05 }); N(4.62, .38, .22, 2100, 2700, { q: 9 });
    T(95, 5, 1.1, 'sine', .8, 28); N(5, .55, .6, 1800, 150, { q: .5 }); N(5.02, .16, .4, 5200, 2500); [2637, 3520, 2093, 3136, 2349].forEach((f, i) => T(f, 5.14 + i * .09, .5, 'sine', .035)); T(880, 5.15, .8, 'sine', .07, 220); // the crash hangs in the air
    const bass = [33, 33, 36, 38, 41, 43]; for (let b = 0; b < 6; b++) { const at = 6 + b * .5, k = .6 + b * .08; drum(at, k); if (b > 1) snare(at + .25, k * .7); for (let j = 0; j < 4; j++) { T(note(bass[b] + (j === 3 ? 12 : 0)), at + j * .125, .12, 'sawtooth', .13 + b * .012, 0, { cut: [500 + b * 260, 200], wet: null }); if (b > 0) N(at + j * .125, .03, .03 + b * .012, 8000, 0, { type: 'highpass' }); if (b > 2) T(note(bass[b] + [36, 40, 43, 48][j]), at + j * .125, .16, 'triangle', .07 + b * .008); } if (b < 5) N(at + .4, .12, .13, 1100 + b * 200, 300); }
    N(7.4, 2.5, .3, 300, 7000, { rise: 2.35, q: 1.4 }); for (let i = 0; i < 12; i++) snare(9 + i / 12 * .95, .25 + i * .05); T(110, 9, .98, 'sawtooth', .13, 440, { rise: .9, cut: [500, 4000] }); for (let i = 0; i < 16; i++) T(note(72 + i * 1.5), 9.05 + i * .055, .07, 'square', .018); // the blocks fly in
    T(80, 10, 1.6, 'sine', .8, 30); N(10, 1.4, .34, 6000, 700, { q: .4 }); chord([48, 55, 60, 64, 67, 74], 10, 2.8, .07, [5200, 300]); N(9.75, .75, .16, 2500, 1500, { q: 10 }); [84, 88, 91, 96, 98, 103].forEach((n, i) => T(note(n), 10.25 + i * .125, .7, 'sine', .07)); drum(10.5, .5); drum(11, .5); for (const at of [11.55, 11.75]) for (const f of [415, 523]) T(f, at, .11, 'square', .06, 0, { cut: 2200 }); // two beeps from the car
  }
  function cutFilm(fade = .25) { if (!film) return; const f = film; film = null; if (!ctx) return; for (const g of [f, f.also]) { g.gain.setTargetAtTime(0, ctx.currentTime, Math.max(.01, fade / 3)); setTimeout(() => g.disconnect(), fade * 1000 + 300); } }

  // A context made before any tap starts out asleep, and phones put it back to sleep.
  const wake = () => { if (!on) return; start(); if (ctx && ctx.state !== 'running') ctx.resume(); };
  if (self.document) { for (const e of ['pointerup', 'click', 'keydown']) addEventListener(e, wake, true); document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (on) ctx.resume(); }); }
  return {
    set(o) { on = o.on; music = o.music; vol = o.vol; if (out) out.gain.setTargetAtTime(on ? vol : 0, ctx.currentTime, .03); if (on && ctx) wake(); }, wake, mood, score, cut: cutFilm,
    play(n, k = 0) { const t = performance.now(); if (!on || !ctx || film || ctx.state !== 'running' || t - last[n] < 70) return; last[n] = t; BANK[n](k); }, names: Object.keys(BANK),
  };
})();

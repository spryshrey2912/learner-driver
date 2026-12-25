// Small synthesised sounds. Silent until the player turns sound on; the audio context only starts from a tap.
const Sound = (() => {
  let ctx = null, out = null, hum = null, on = false, vol = .5; const last = {}, up = (f, n) => f * 2 ** (Math.min(n, 12) / 12);
  const start = () => { if (ctx) return; const A = self.AudioContext || self.webkitAudioContext; if (!A) return; ctx = new A(); out = ctx.createGain(); out.connect(ctx.destination); out.gain.value = vol * .5; };
  const tone = (f, at, len, type = 'sine', loud = .3, to) => { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + .02); };
  const run = (notes, gap, len, type, loud) => notes.forEach((f, i) => tone(f, i * gap, len, type, loud));
  const BANK = {
    cheer: n => tone(up(330, n), 0, .09, 'sine', .14, up(440, n)), frenzy: () => run([392, 494, 587, 784, 988], .06, .22, 'triangle', .22), build: () => { tone(120, 0, .1, 'triangle', .26, 80); run([330, 494], .07, .14, 'triangle', .2); }, cash: () => tone(1175, 0, .05, 'sine', .035),
    tap: () => tone(520, 0, .05, 'triangle', .12), no: () => tone(170, 0, .12, 'triangle', .18, 120), buy: n => run([392, 587].map(f => up(f, n)), .06, .14, 'triangle', .26), perm: n => run([262, 392, 523, 784].map(f => up(f, n)), .07, .3, 'sine', .22),
    finish: () => run([523, 784], .09, .2, 'triangle', .2), trophy: () => run([523, 659, 784, 1047], .1, .34, 'triangle', .24), win: () => run([392, 523, 659, 784, 1047], .13, .5, 'triangle', .26), lose: () => run([392, 330], .16, .34, 'triangle', .2),
    balloon: () => { tone(900, 0, .07, 'triangle', .14, 200); run([784, 988], .08, .16, 'sine', .2); }, light: n => tone(n === 4 ? 523 : 440, 0, .16, 'triangle', .16), go: () => tone(880, 0, .5, 'triangle', .18),
    crash: () => { tone(150, 0, .18, 'triangle', .24, 55); tone(90, .03, .22, 'sine', .2, 45); }, pass: () => run([587, 784], .05, .1, 'triangle', .16), rebirth: () => { tone(110, 0, 1.4, 'sine', .35, 440); run([523, 659, 784], .16, .9, 'sine', .14); }, coins: () => run([784, 880, 988, 1175], .07, .14, 'triangle', .18),
  };
  // A context made before any tap starts out asleep, and phones put it back to sleep.
  for (const e of ['click', 'keydown']) self.addEventListener(e, () => { if (on && ctx && ctx.state !== 'running') ctx.resume(); }, true);
  return {
    set(o) { on = o.on; vol = o.vol; if (on) { start(); if (ctx && ctx.state === 'suspended') ctx.resume(); } if (out) out.gain.value = on ? vol * .5 : 0; },
    play(n, step = 0) { const t = performance.now(); if (!on || !ctx || ctx.state !== 'running' || t - last[n] < 70) return; last[n] = t; BANK[n](step); },
    engine(speed) { // speed 0..1, or -1 for silence
      if (!ctx) return; if (!hum) { if (!on) return; const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 340; g.gain.value = 0; o.connect(f).connect(g).connect(out); o.start(); hum = { o, g, f }; }
      const t = ctx.currentTime; hum.g.gain.setTargetAtTime(on && speed >= 0 ? .05 + speed * .05 : 0, t, .15); if (speed >= 0) { hum.o.frequency.setTargetAtTime(46 + speed * 92, t, .1); hum.f.frequency.setTargetAtTime(240 + speed * 500, t, .1); }
    },
  };
})();

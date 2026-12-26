// The driving school: the player drives, the AI studies the lap, then it takes the test alone. The rules are in engine.js, this is the screen and the wheel.
'use strict';
{
const el = (id, html, tag = 'div') => { const e = document.createElement(tag); e.id = id; e.hidden = true; e.innerHTML = html; document.body.append(e); dress(e); return e; };
const hud = el('drive', `<div class="dt"><div><b></b><small></small><span class="bar"><i></i></span></div><button class="x" aria-label="Leave the lesson"><i data-icon="x"></i></button></div>
<div class="cue" hidden></div><div class="study" hidden><h2>The AI is studying the lap</h2><p></p><div class="big"></div><span class="bar"><i></i></span></div>
<div class="keys"><kbd>←</kbd><kbd>→</kbd> steer <kbd>↓</kbd> brake <kbd>↑</kbd> faster</div><div class="now"><b></b><button class="quiet" data-help role="switch"></button><button class="soft" data-skip>Skip ahead</button></div>
<div class="hand l"><button data-h="l" aria-label="Steer left"><i data-icon="back"></i></button><button data-h="r" aria-label="Steer right"><i data-icon="next"></i></button></div><div class="hand r"><button data-h="d" class="wide">Brake</button><button data-h="u" class="wide">Faster</button></div>`);
const q = s => hud.querySelector(s), stars = n => `<span class="lst3" role="img" aria-label="${n} of 3 stars">${[1, 2, 3].map(i => `<i class="${i <= n ? 'got' : ''}">${icon('star')}</i>`).join('')}</span>`;
const held = { l: 0, r: 0, u: 0, d: 0 }, KEYS = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'u', w: 'u', W: 'u', ArrowDown: 'd', s: 'd', S: 'd', ' ': 'd' };
let clock = 0, fast = false, done = false, beep = 9, turn = 0, cueAt = 0;
const mine = () => { const R = game.race; return !!R && !!R.lesson && R.phase === 'show' && R.by === 'you'; }, letGo = () => { for (const k in held) held[k] = 0; hud.querySelectorAll('.on[data-h]').forEach(b => b.classList.remove('on')); };
addEventListener('keydown', e => { const R = game.race; if (!R || !R.lesson || $('ask').open) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); leave(); return; } const k = KEYS[e.key]; if (!k || !mine() || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); e.stopPropagation(); held[k] = 1; }, true);
addEventListener('keyup', e => { const k = KEYS[e.key]; if (k) held[k] = 0; }, true); addEventListener('blur', letGo);
hud.querySelectorAll('[data-h]').forEach(b => { const k = b.dataset.h, off = () => { held[k] = 0; b.classList.remove('on'); }; b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); held[k] = 1; b.classList.add('on'); }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = off; b.oncontextmenu = e => e.preventDefault(); });
q('.x').onclick = () => leave(); q('[data-skip]').onclick = () => { fast = true; };
const showHelp = () => { const b = q('[data-help]'); b.textContent = pref.help ? 'Steering help is on' : 'Steering help is off'; b.setAttribute('aria-checked', pref.help); hud.classList.toggle('alone', !pref.help); };
q('[data-help]').onclick = e => { pref.help = !pref.help; keepPref(); Sound.play('tap'); showHelp(); e.currentTarget.blur(); };

// What the hands do. With help on, the car minds its speed and leans a little into the road; the bends are still the player's.
function hands(R) {
  const g = L.guide(R.track, R.me.car, R.me.spec), want = held.r - held.l; turn += L.clamp(want - turn, -.22, .22);
  R.wheel[0] = L.clamp(pref.help ? turn * .6 + g[0] * (want ? .4 : .5) : turn, -1, 1); const O = R.track.over, c = R.me.car, N = R.track.N, loop = O && ((O.i - c.i + N) % N < 30 || (c.i - O.i + N) % N < O.len), easy = !loop && c.v > R.me.spec.vmax * .7 ? Math.min(g[1], -.2) : g[1]; R.wheel[1] = held.d ? -1 : pref.help ? held.u ? g[1] : easy : held.u ? 1 : 0; R.cue = g[1] < -.25 && R.me.car.v > 60;
}
function lesson(id, by) { // start one
  if (!game.startLesson(id, by)) { Sound.play('no'); return false; } S.seen.school2 = 1; lookAway(); if (sheet.open) sheet.close(); closePlot(); save(); document.body.classList.add('racing'); $('racebar').hidden = true; $('balloon').hidden = true; hud.hidden = false; letGo(); turn = 0; clock = calm ? -1 : -2.4; beep = 9; fast = done = false; acc = 0; $('lights').hidden = false; Sound.play('go'); showHelp(); look(); ui(); document.activeElement?.blur(); return true;
}
let seen = ''; function look() { // the camera and the parts of the screen for this phase
  const R = game.race, p = R.phase; if (seen === p) return; seen = p; hud.dataset.phase = p; hud.dataset.by = R.by; Scene.view(p === 'exam' ? 'follow' : 'wheel'); q('.study').hidden = p !== 'study'; q('.keys').hidden = !mine(); hud.querySelectorAll('.hand').forEach(e => { e.hidden = !mine(); }); q('[data-help]').hidden = !mine(); q('[data-skip]').hidden = mine() || p === 'study'; q('.cue').hidden = true;
  if (p === 'exam') { clock = -.6; fast = false; Sound.play('go'); }
}
function leave() { const R = game.race; if (!R) return; $('lights').hidden = true; hud.hidden = true; seen = ''; Scene.view('home'); leaveRace(); save(); ui(); }
const lead = R => { if (R.phase !== 'exam') return R.me.car; let b = null; for (const e of R.cars) if (e.ai && (!b || (e.car.alive && !e.car.done) > (b.alive && !b.done) || e.car.alive === b.alive && e.car.top > b.top + 4)) b = e.car; return b || R.me.car; };
function step(dt) {
  const R = game.race; if (done) return; look(); clock += dt;
  if (clock < 0) { if (R.phase === 'show') { const n = Math.ceil(-clock / .8); put($('lights'), n); if (n !== beep) { beep = n; Sound.play('light'); } } return; } if (!$('lights').hidden) { $('lights').hidden = true; Sound.play('go'); }
  acc += dt * (R.phase === 'study' ? .8 : fast ? 10 : mine() ? .85 : 1.7) / L.DT;
  while (acc >= 1 && !R.over) { const p = R.phase; acc--; if (acc < 1) remember(R.cars.map(e => e.car)); if (mine()) hands(R); game.stepRace(); if (R.phase !== p) { acc = 0; letGo(); if (R.phase === 'study') Sound.play('finish'); look(); return; } }
  if (R.over) { done = true; save(); setTimeout(result, 700); }
}
function tick() { // words and bars, a few times a second
  const R = game.race, l = R.id && L.LICENCES.find(l => l.id === R.id), c = lead(R), N = R.track.N;
  put(q('.dt b'), l ? l.n : 'Your own road'); put(q('.dt small'), R.phase === 'show' ? R.by === 'coach' ? 'The instructor shows it to the AI.' : l ? l.d : 'Every stop you pass pays you, and pays again at the finish.' : R.phase === 'study' ? 'It learns the line and the speed.' : `The AI drives alone. ${R.cars.filter(e => e.ai && e.finish).length} of ${R.tries} tries finished.`);
  q('.dt .bar i').style.transform = `scaleX(${L.clamp((R.phase === 'study' ? N : c.top) / N, 0, 1)})`; put(q('.now b'), R.phase === 'study' ? '' : L.pace(c.v || 0, L.lv(S, 'warp')));
  if (mine()) { if (R.cue) cueAt = performance.now(); const cue = q('.cue'), on = clock > 0 && performance.now() - cueAt < 350; cue.hidden = !on && clock > 0 && clock < 1e9 && !(R.track.over && near(R)); put(cue, R.track.over && near(R) ? 'Full gas into the loop!' : pref.help ? 'Bend ahead' : 'Brake!'); if (clock <= 0) cue.hidden = true; }
  if (R.phase === 'study' && R.study) { const p = L.clamp(1 - Math.sqrt(R.study.now / Math.max(1e-6, R.study.first)), 0, 1), who = R.by === 'you' ? 'you' : 'the instructor'; put(q('.study .big'), Math.round(p * 100) + '%'); put(q('.study p'), `Its real neural network changes ${fmt(R.study.t * 32)} times until it drives like ${who}.`.replace(/changes .* times/, 'keeps changing')); q('.study .bar i').style.transform = `scaleX(${R.study.t / R.study.total})`; }
}
const near = R => { const k = (R.track.over.i - R.me.car.i + R.track.N) % R.track.N; return k > 0 && k < 26; };
function result() {
  const R = game.race; if (!R || !R.lesson) return; const l = R.id && L.LICENCES.find(l => l.id === R.id), you = R.by === 'you' && R.me.finish, pc = Math.round(R.like * 100), next = game.s.lic; Sound.play(R.passed ? 'win' : 'lose'); if (R.passed && !calm) Scene.fireworks(R.first ? 8 : 3);
  const row = l ? Object.values(next).filter(Boolean).length + 1 : 0, facts = [`<li><span>Tries that finished</span><b>${R.done} of ${R.tries}</b></li>`]; if (you) facts.push(`<li><span>Your lap</span><b>${secs(R.me.finish)}</b></li>`); facts.push(R.quick ? `<li><span>The AI's best lap</span><b>${secs(R.quick)}</b></li>` : `<li><span>The AI got</span><b>${Math.round(R.far * 100)}% of the way</b></li>`); if (R.study) facts.push(`<li><span>Drives like ${R.by === 'you' ? 'you' : 'the instructor'}</span><b>${pc}% closer</b></li>`); if (R.made) facts.push(`<li><span>Your lap paid</span><b>${fmt(R.made)} coins</b></li>`); if (R.got) facts.push(`<li><span>Ideas</span><b>+${fmt(Math.round(R.got))}</b></li>`);
  const tip = !l ? 'The next class on this road starts with what it learned from you.' : !R.passed ? `It keeps what it learned. ${R.crashes ? 'A clean lap teaches it more.' : 'Drive once more, or let it practise.'}` : R.first ? row <= 11 ? `Row ${row + 1} of the tree is open.` : 'You have every licence.' : R.stars < 3 ? 'Three stars: every try finishes, and the AI beats your lap.' : 'Three stars. The AI is a better driver than you now.';
  ask(`<h1 id="ah">${l ? R.passed ? R.first ? 'Licence passed!' : 'Passed again' : 'Not yet' : R.passed ? 'It learned your road' : 'It needs more laps'}</h1>${l ? stars(R.stars || 0) : ''}<ul class="facts">${facts.join('')}</ul><p>${tip}</p><div class="row">${l && !R.passed ? '<button class="soft" data-a="practise">Let it practise</button><button class="go" data-a="again" autofocus>Drive again</button>' : `<button class="soft" data-a="again">Drive again</button><button class="go" data-a="${R.first && l ? 'tree' : 'back'}" autofocus>${R.first && l ? 'See the tree' : 'Back to the road'}</button>`}</div>`);
  const d = $('ask'), id = R.id; let a = ''; d.querySelectorAll('[data-a]').forEach(b => { b.onclick = () => { a = b.dataset.a; d.close(); }; });
  d.addEventListener('close', () => { if (stopped) return; leave(); if (a === 'again') lesson(id, 'you'); else if (a === 'practise') { game.practiseFor(id); open('school'); } else if (a === 'tree') open('tree'); }, { once: true });
}
const secs = t => t.toFixed(1) + ' s';
globalThis.School = { lesson, step, tick, lead, own: () => game.canLearn(null) };

PAGES.school = {
  make() {
    const n = L.licences(S), next = game.nextLicence(), have = L.nodes(S);
    sheet.innerHTML = top_('Driving school', `Drive a road yourself. The AI studies your lap, then it must drive it alone. ${n} of 10 licences.`) + `<div class="body school">
      <section class="cup own"><span class="ic on">${icon('helmet')}</span><div><h2>Drive your own road</h2><p>You earn from every stop you pass, twice over if you reach the finish. Your cars learn from it.</p></div><button class="${next && have >= next.own ? 'soft' : 'go'}" data-own>Drive a lap</button></section>
      <ol class="lics">${L.LICENCES.map((l, i) => { const st = S.lic[l.id] || 0, on = next === l, short = on && have < l.own; return `<li class="${st ? 'done' : on ? 'on' : 'shut'}" data-l="${l.id}"><span class="no">${st ? icon('check') : i + 1}</span><div><h3>${l.n}</h3>${st || on ? `<p>${l.d}</p>` : ''}${short ? `<p class="need">Opens with ${l.own} upgrades. You have ${have}.</p>` : ''}${on && !short ? '<p class="prac" hidden></p>' : ''}</div>${st ? stars(st) + '<button class="quiet" data-by="you">Drive again</button>' : on && !short ? '<div class="acts"><button class="go" data-by="you">Drive it yourself</button><button class="soft" data-by="coach">Let the instructor show it</button><button class="soft" data-by="practise">Let it practise</button><button class="soft" data-by="test">Take the test again</button></div>' : `<i class="lk">${icon('lock')}</i>`}</li>`; }).join('')}</ol></div>`;
    sheet.querySelector('[data-own]').onclick = () => lesson(null, 'you'); sheet.querySelector('.lics').onclick = e => { const b = e.target.closest('[data-by]'); if (!b || b.disabled) return; const id = b.closest('li').dataset.l, by = b.dataset.by; if (by === 'practise') { Sound.play(game.practiseFor(id) ? 'go' : 'no'); this.tick(); } else lesson(id, by); };
  },
  shown() { sheet.querySelector('.lics .on')?.scrollIntoView({ block: 'center' }); },
  tick() {
    const li = sheet.querySelector('.lics .on'), a = li && li.querySelector('.acts'); if (!a) return; const id = li.dataset.l, r = !!(game.ready && game.ready[id]), p = game.practice(), note = li.querySelector('.prac'); a.querySelector('[data-by=practise]').hidden = a.querySelector('[data-by=test]').hidden = !r; a.querySelector('[data-by=practise]').disabled = !!p;
    note.hidden = !r; if (r) put(note, p && p.id === id ? `Twenty copies are practising. ${Math.round(p.p * 100)}% done.` : this.word && this.word[0] === id ? this.word[1] : 'It remembers your laps. Practice makes it better before the next test.');
  },
};
globalThis.drilled = e => { const l = L.LICENCES.find(l => l.id === e.id), text = e.share ? `${Math.round(e.share * 100)}% of the copies finish the road now.` : `The best copy gets ${Math.round(e.far * 100)}% of the way now.`; PAGES.school.word = [e.id, text + ' Take the test again.']; toast('brain', `Practice for ${l.n} is done`, text); };
}

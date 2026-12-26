// Screens, input and the main loop. The simulation is in engine.js, the drawing of the track in world/.
'use strict';
const L = LD, $ = id => document.getElementById(id), fmt = L.short, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = t => String(t).replace(/[&<>"]/g, c => '&#' + c.charCodeAt() + ';'), many = (n, w) => `${fmt(n)} ${w}${n === 1 ? '' : 's'}`;
const put = (el, t) => { t = String(t); if (el.textContent !== t) el.textContent = t; }, kick = (el, c, ms = 600) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); setTimeout(() => el.classList.remove(c), ms); };
const htm = (el, t) => { if (el._html !== t) el.innerHTML = el._html = t; };
const time = s => s < 60 ? Math.round(s) + ' sec' : s < 3600 ? Math.round(s / 60) + ' min' : +(s / 3600).toFixed(1) + ' hours', clock = t => t ? `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}` : '–';

// ---------- Icons: Phosphor, solid. Our name on the left, theirs on the right ----------
const PH = { // build.js reads this table and packs only these drawings as GLYPH
  coin: 'currency-circle-dollar-fill', idea: 'lightbulb-fill', star: 'star-fill', ticket: 'ticket-fill', crowd: 'users-fill', car: 'car-profile-fill', land: 'map-pin-plus-fill', speed: 'speedometer-fill', timer: 'timer-fill', loop: 'repeat-bold',
  gate: 'barricade-fill', stand: 'users-four-fill', ring: 'link-simple-bold', rocket: 'rocket-launch-fill', pit: 'wrench-fill', arch: 'clover-fill', bell: 'bell-ringing-fill', dish: 'broadcast-fill', lamp: 'lamp-pendant-fill', magnet: 'magnet-fill', twin: 'copy-simple-fill', camera: 'camera-fill',
  rain: 'cloud-rain-fill', slim: 'arrows-in-line-horizontal-bold', traffic: 'car-fill', ice: 'snowflake-bold', night: 'moon-stars-fill', wind: 'wind-bold', gap: 'arrow-arc-right-bold', rocks: 'mountains-fill',
  tree: 'tree-structure-fill', menu: 'squares-four-fill', gear: 'gear-six-fill', map: 'map-trifold-fill', book: 'book-open-text-fill', cup: 'trophy-fill', cheer: 'megaphone-fill', flame: 'fire-fill', target: 'crosshair-fill', rewind: 'rewind-fill', flag: 'flag-checkered-fill', gift: 'gift-fill', balloon: 'balloon-fill', moon: 'moon-stars-fill', road: 'road-horizon-fill', helmet: 'steering-wheel-fill', brain: 'brain-fill', 
  teach: 'chalkboard-teacher-fill', eye: 'eye-fill', medal: 'medal-fill', tune: 'faders-bold', bend: 'arrow-bend-up-right-bold', bolt: 'lightning-fill', family: 'notebook-fill', breed: 'dna-bold', home: 'house-line-fill', storm: 'cloud-lightning-fill', wall: 'wall-fill', dice: 'dice-five-fill', three: 'number-circle-three-fill', gauge: 'gauge-fill', path: 'path-bold', rumour: 'chats-circle-fill', mood: 'mask-happy-fill', wave: 'hand-waving-fill', note: 'music-notes-fill', dizzy: 'smiley-x-eyes-fill', tyre: 'tire-fill', engine: 'engine-fill', shield: 'shield-check-fill', roof: 'solar-roof-fill', paint: 'paint-roller-fill', tow: 'truck-trailer-fill', crown: 'crown-fill', robot: 'robot-fill', hammer: 'hammer-fill', start: 'flag-pennant-fill', ghost: 'ghost-fill', drop: 'drop-fill', clean: 'sparkle-fill', stop: 'hand-palm-fill',
  lab: 'head-circuit-fill', cam: 'webcam-fill', lens: 'aperture-fill', radar: 'target-bold', core: 'cpu-fill', memo: 'memory-fill', sim: 'monitor-play-fill', vault: 'vault-fill', brake: 'hand-palm-fill', trac: 'tire-fill', gyro: 'atom-bold', cell: 'battery-charging-vertical-fill', plug: 'plugs-connected-fill', unplug: 'plugs-fill', overclock: 'arrow-fat-lines-up-fill', warp: 'shooting-star-fill', comet: 'meteor-fill', galaxy: 'planet-fill',
  lock: 'lock-simple-fill', x: 'x-bold', check: 'check-bold', plus: 'plus-bold', minus: 'minus-bold', up: 'arrow-up-bold', back: 'caret-left-bold', next: 'caret-right-bold', swap: 'arrows-left-right-bold', pin: 'push-pin-fill',
};
const icon = k => `<svg class="i" viewBox="0 0 256 256" aria-hidden="true"><path d="${GLYPH[PH[k]] || ''}"/></svg>`;
const NODEART = { tickets: 'ticket', cars: 'car', clock: 'timer', laps: 'loop', exam: 'road', eyes: 'eye', hard: 'target', skill: 'medal', coach: 'tune', jump: 'gap', nerve: 'bolt', slots: 'storm', reroll: 'dice', luck3: 'three', dare: 'gauge', length: 'path', frenzy: 'flame', album: 'rumour', encore: 'note', wreck: 'dizzy', tyres: 'tyre', bumper: 'shield', fame: 'crown', mech: 'robot', mason: 'hammer', trainer: 'helmet' };
const SKILLART = { flat: 'speed', late: 'stop', corner: 'bend', thread: 'slim', clean: 'clean', over: 'car', rain: 'drop', ice: 'ice', night: 'moon', air: 'gap' };
const PURSE = { c: ['coin', 'coins', 'coins'], i: ['idea', 'ideas', 'ideas'], s: ['star', 'star', 'stars'] }; // icon, field of the save, word
const INF = ['tickets', 'crowd', 'cars', 'land', 'clock', 'laps'];
const dress = root => root.querySelectorAll('[data-icon]').forEach(e => { e.innerHTML = icon(e.dataset.icon); }); dress(document);
// A button with a price: what it does on the left, what it costs on the right. Too dear, it says what is missing and fills up. Endless cost: nothing left to buy.
function price(b, name, cost, cur = 'c', done = 'Complete') { const have = S[PURSE[cur][1]], end = cost === Infinity, can = !end && have >= cost; if (b._cur !== cur) { b._cur = cur; b.classList.add('price'); b.innerHTML = `<span class="pl"></span><span class="pc">${icon(PURSE[cur][0])}<b></b></span>`; } put(b.firstChild, end ? done : can ? name : `${fmt(cost - have)} to go`); put(b.querySelector('b'), end ? '' : fmt(cost)); b.style.setProperty('--p', nearly(have, cost)); b.classList.toggle('end', end); b.disabled = !can; b.setAttribute('aria-label', end ? done : `${name} for ${fmt(cost)} ${PURSE[cur][2]}${can ? '' : ', not enough yet'}`); }
const nearly = (have, cost) => Math.min(100, Math.floor(have / cost * 100)) || 0;

// ---------- Saves ----------
const KEY = 'learner-driver-v1', SPARE = KEY + '-spare', PREF = KEY + '-settings';
const pref = { sfx: true, music: true, film: false, vol: 60, follow: false, beams: false, pins: '' }; try { const d = JSON.parse(localStorage.getItem(PREF)); for (const k in pref) if (d && typeof d[k] === typeof pref[k]) pref[k] = d[k]; } catch {}
const keepPref = () => { try { localStorage.setItem(PREF, JSON.stringify(pref)); } catch {} };
const isNewer = d => !!d && typeof d === 'object' && d.v > L.SAVE;
function load() {
  let hurt = false;
  for (const k of [KEY, SPARE]) { let raw = null; try { raw = localStorage.getItem(k); } catch { return { s: null }; } if (!raw) continue; try { const d = JSON.parse(raw); if (isNewer(d)) return { s: null, newer: true }; if (d && d.v < 5) { try { if (!localStorage.getItem(KEY + '-before-5')) localStorage.setItem(KEY + '-before-5', raw); } catch {} } const s = L.restore(d); if (s) return { s, hurt }; } catch {} hurt = true; try { localStorage.setItem(k + '-damaged', raw); } catch {} }
  return { s: null, hurt };
}
let wiped = false, stopped = false, saveOk = true, spareAt = 0;
const loaded = load(), game = new L.Game(loaded.s || L.newState(Math.random() * 2 ** 32 >>> 0)), S = game.s, savedAt = S.saved; if (!S.began) S.began = Date.now();
const pack = () => { S.saved = Date.now(); return JSON.stringify({ ...S, brain: S.brain ? Array.from(S.brain, x => +x.toFixed(3)) : null }); };
let unopened = false; // the title film is on, so the game has not begun
function save() { if (wiped || unopened) return; try { const d = pack(); localStorage.setItem(KEY, d); if (Date.now() - spareAt > 60000) { spareAt = Date.now(); localStorage.setItem(SPARE, d); } saveOk = true; } catch { if (saveOk) toast('x', 'Progress is not saving', 'This browser is blocking storage. Copy your save in Settings.'); saveOk = false; } }
function halt(title, text) { stopped = wiped = true; if (sheet.open) sheet.close(); sheet.innerHTML = ''; const show = () => { ask(`<h1 id="ah">${title}</h1><p>${text}</p><button class="go">Reload</button>`, true); $('ask').querySelector('button').onclick = () => location.reload(); }; show(); $('ask').addEventListener('close', () => setTimeout(show)); }

// ---------- Messages ----------
const say = t => { $('say').textContent = t; };
function toast(art, title, text = '') { const e = document.createElement('div'); e.className = 'toast'; e.innerHTML = `<span class="ic on">${icon(art)}</span><div><b>${esc(title)}</b>${text ? `<small>${esc(text)}</small>` : ''}</div>`; const box = $('toasts'); while (box.children.length > 1) box.firstChild.remove(); box.append(e); say(title + '. ' + text); setTimeout(() => e.classList.add('out'), 3400); setTimeout(() => e.remove(), 3800); }
// Big words over the road, one after the other.
const loud = []; function shout(title, text = '', ms = 2000) { if (loud.length > 3) return; loud.push([title, text, ms]); if (loud.length === 1) nextShout(); }
function nextShout() { const e = $('shout'); if (!loud.length) { e.hidden = true; return; } const [title, text, ms] = loud[0]; e.hidden = true; void e.offsetWidth; e.innerHTML = `${esc(title)}${text ? `<small>${esc(text)}</small>` : ''}`; e.style.animationDuration = ms + 'ms'; e.hidden = false; say(title + '. ' + text); setTimeout(() => { loud.shift(); nextShout(); }, ms); }
let plusN = 0; function plus(x, y, text) { if (calm || plusN > 9) return; plusN++; const e = document.createElement('div'); e.className = 'plus'; e.textContent = text; e.style.left = x + Math.random() * 40 - 30 + 'px'; e.style.top = y - 20 + 'px'; document.body.append(e); setTimeout(() => { e.remove(); plusN--; }, 800); }
function ask(html, firm) { const d = $('ask'); d.innerHTML = html; dress(d); d.oncancel = e => { if (firm || stopped) e.preventDefault(); }; if (!d.open) d.showModal(); }
$('ask').addEventListener('click', e => { if (e.target.closest('[data-close]')) $('ask').close(); });
// Tips for anything that carries data-tip, on hover and on keyboard focus.
const TIPS = { dock: k => { const u = L.TREE[k], l = L.lv(S, k), end = l >= u.max; return `<b>${u.n}</b>${u.d}<em>Now ${L.effect(S, k)}${end ? '' : `, then ${L.effect(S, k, l + 1)}`}</em>`; } };
function tip(el) { const t = $('tip'); if (!el || matchMedia('(hover: none)').matches) { t.hidden = true; return; } t.innerHTML = el.dataset.k ? TIPS.dock(el.dataset.k) : `<b>${el.dataset.tip}</b>`; t.hidden = false; const r = el.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight, side = r.left > innerWidth * .8 && !el.dataset.k; t.style.left = side ? r.left - w - 10 + 'px' : L.clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8) + 'px'; t.style.top = side ? r.top + r.height / 2 - h / 2 + 'px' : r.top - h - 12 + 'px'; }
let mouseAt = ''; document.addEventListener('pointermove', e => { mouseAt = e.clientX + ',' + e.clientY; }); // a button that appears under a resting mouse keeps quiet
document.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && mouseAt !== e.clientX + ',' + e.clientY) tip(e.target.closest('[data-tip],.d')); }); document.addEventListener('focusin', e => tip(e.target.matches(':focus-visible') ? e.target.closest('[data-tip],.d') : null)); document.addEventListener('focusout', () => tip(null));
// Press and hold to repeat. A keyboard click has no pointer, so it is handled as one press.
function hold(root, pick, act, fastest = 55) {
  let timer = 0, ac = null; const stop = () => { clearTimeout(timer); ac?.abort(); ac = null; };
  root.addEventListener('pointerdown', e => {
    const el = e.target.closest(pick); if (!el || e.button || el.disabled) return; stop(); ac = new AbortController(); const on = { signal: ac.signal }, own = f => x => { if (x.pointerId === e.pointerId) f(x); }, dialog = document.querySelector('dialog[open]');
    const end = own(() => { stop(); setTimeout(() => el.blur()); }); addEventListener('pointerup', end, on); addEventListener('pointercancel', end, on); addEventListener('blur', stop, on);
    addEventListener('pointermove', own(x => { const b = el.getBoundingClientRect(); if (x.clientX < b.left - 20 || x.clientX > b.right + 20 || x.clientY < b.top - 20 || x.clientY > b.bottom + 20) stop(); }), on);
    let wait = 380, n = 0; const go = () => { if (!el.isConnected || el.disabled || document.querySelector('dialog[open]') !== dialog || act(el, e, ++n) === false) { stop(); return; } wait = Math.max(fastest, wait * .72); timer = setTimeout(go, wait); }; go();
  });
  root.addEventListener('contextmenu', e => e.preventDefault()); root.addEventListener('click', e => { const el = e.target.closest(pick); if (el && e.detail === 0) act(el, e, 1); });
}
const more = n => n > 26 ? 10 : n > 14 ? 3 : 1; // holding on buys more at a time

// ---------- The dock ----------
const pinsOf = () => { try { return pref.pins.split(',').filter(k => INF.includes(k)); } catch { return []; } };
function pins() { // what the dock shows: the player's own pins first, then ticket price, crowd, and the cheapest of the rest
  const room = S.seen.pin3 ? 3 : S.seen.pin2 ? 2 : S.seen.tickets ? 1 : 0, ok = k => L.seen(S, k) && L.cost(S, k) < Infinity, own = pinsOf().filter(ok), rest = ['tickets', 'crowd', ...INF.slice(2).sort((a, b) => L.cost(S, a) - L.cost(S, b))].filter(k => ok(k) && !own.includes(k)); return [...own, ...rest].slice(0, room);
}
for (let i = 0; i < 3; i++) { const b = document.createElement('button'); b.className = 'd'; b.hidden = true; b.innerHTML = `<span class="face"></span><b class="lv"></b><span class="nm"></span><span class="ct">${icon('coin')}<span></span></span>`; $('pins').append(b); }
const docks = [...$('pins').children], SHORT = { tickets: 'Tickets', crowd: 'Crowd', cars: 'Cars', land: 'Land', clock: 'Clock', laps: 'Laps' };
hold($('pins'), '.d', (el, e, n) => { if (n > 1 && el.dataset.k !== hold.k) return false; const k = hold.k = el.dataset.k; if (!game.buy(k, more(n))) { Sound.play('no'); return false; } Sound.play('buy', L.lv(S, k) % 12); if (!calm) kick(el, 'up', 500); ui(); if (el.matches(':hover')) tip(el); });
let cheered = 0; hold($('dock'), '#cheer', (el, e, n) => {
  if (n === 1 && game.fire()) return false; const now = performance.now(); if (n === 1 && now - cheered < 100) return; cheered = now; cheer(e.clientX || innerWidth / 2, (e.clientY || innerHeight - 120) - 30, n > 1);
}, 120);
function cheer(x, y, held) { const n = game.cheer(held); if (!n) return; Sound.play('cheer', Math.floor(game.thrill * 12)); plus(x, y, '+' + fmt(n)); if (!calm) $('cheer').querySelector('i').animate([{ transform: 'rotate(-10deg) scale(1.2)' }, { transform: 'none' }], { duration: 180, easing: 'ease-out' }); }

// ---------- The road itself: taps on plots, cars and the hard spot ----------
const cv = Scene.canvas; $('stage').append(cv); let sel = -1, swapping = false, picking = false, stagePress = null, watching = null;
const openTo = () => L.lv(S, 'land') + 1, built = () => S.plots.filter(Boolean).length;
const closePlot = () => { const j = sel, back = $('plot').contains(document.activeElement); sel = -1; swapping = picking = false; $('plot').hidden = true; if (back && j >= 0) lots.children[j].focus(); };
cv.addEventListener('pointerdown', e => { stagePress = [e.clientX, e.clientY]; });
cv.addEventListener('click', e => {
  if (!live || game.race || frozen || !stagePress) return; let c = Scene.car(e.clientX, e.clientY); if (!game.cars.includes(c)) c = null; if (watching) { if (c && c.alive) look(c); return; }
  const j = Scene.hit(e.clientX, e.clientY);
  if (swapping) { if (j >= 0 && j !== sel && game.swap(sel, j)) { Sound.play('build'); sel = j; save(); } swapping = false; showPlot(); return; }
  if (j >= 0 && j <= openTo() && j < L.PLOTS && S.seen.gate && performance.now() - listAt > 350) { sel = sel === j ? -1 : j; picking = false; Sound.play('tap'); if (sel < 0) closePlot(); else showPlot(); return; }
  if (sel >= 0) { if (performance.now() - listAt > 350) closePlot(); return; } if (Scene.hot(e.clientX, e.clientY) && !$('drill').hidden) { practise(); return; }
  if (c && c.alive && S.gen) { look(c); return; } if (S.seen.cheer) cheer(e.clientX, e.clientY);
});
cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && live && !game.race) { const j = watching ? -1 : Scene.hit(e.clientX, e.clientY); Scene.hover = j; cv.style.cursor = (j >= 0 && j <= openTo()) || Scene.hot(e.clientX, e.clientY) || Scene.car(e.clientX, e.clientY) ? 'pointer' : 'default'; } });
const lots = document.createElement('nav'); lots.id = 'lots'; lots.setAttribute('aria-label', 'Plots beside the road'); $('stage').after(lots);
for (let j = 0; j < L.PLOTS; j++) { const b = document.createElement('button'); b.onclick = () => { sel = j; picking = false; showPlot(); ($('plot').querySelector('button:enabled:not(.x)') || $('plot').querySelector('.x')).focus(); }; lots.append(b); }
const plotState = j => !live || !S.seen.gate ? 'hidden' : S.plots[j] ? 'built' : j < openTo() ? 'open' : j === openTo() && (S.seen.pin3 || S.coins >= L.cost(S, 'land') && L.seen(S, 'land')) ? 'next' : 'hidden';
function tickLots() { [...lots.children].forEach((b, j) => { const p = S.plots[j], a = Scene.at(j), st = plotState(j); b.hidden = !live || !!game.race || !!watching || st === 'hidden' || !a; if (b.hidden) return; const t = `Plot ${j + 1}, ` + (p ? `${L.STOPS[p.k].n}, level ${p.l}` : st === 'open' ? 'empty' : 'for sale'); if (b.getAttribute('aria-label') !== t) b.setAttribute('aria-label', t); b.style.transform = `translate(${a.x - 22}px,${a.y - 22}px)`; }); }
const head = (art, title, text) => `<header><span class="ic on" style="--on:var(--acc)">${icon(art)}</span><div><h2>${title}</h2><p>${text}</p></div><button class="x" data-do="close" aria-label="Close">${icon('x')}</button></header>`;
const forks = (list, on) => list.map(([n, t], i) => `<button data-side="${i}" aria-pressed="${on === i}"><b>${n}</b><small>${t}</small>${icon('check')}</button>`).join('');
// What a stop would set off beside its neighbours. Pairs nobody has found yet are not given away.
function pairsWith(i, k) { const plots = S.plots.slice(); plots[i] = { k, l: 1 }; return L.pairsOf({ ...S, plots }).filter(q => (q.i === i || q.j === i) && S.found.includes(q.id)).map(q => { const o = q.i === i ? q.j : q.i; return `Next to the ${L.STOPS[plots[o].k].n.toLowerCase()} this makes: ${L.REACT[q.id].n}.`; }); }
function showPlot() {
  const box = $('plot'); if (sel < 0) { closePlot(); return; } const p = S.plots[sel], q = p && L.STOPS[p.k];
  if (sel >= openTo()) box.innerHTML = head('land', 'Plot ' + (sel + 1), 'A new place for a stop, further along the road.') + `<button class="go wide" data-do="open"></button>`;
  else if (swapping) box.innerHTML = head('swap', 'Move it where?', 'Tap another stop. The two change places. Levels stay with the plot.');
  else if (!p || picking) {
    const have = Object.keys(L.STOPS).filter(k => (!L.STOPS[k].need || L.lv(S, L.STOPS[k].need)) && !(p && p.k === k));
    box.innerHTML = head('plus', p ? 'Change it' : 'Choose a stop', p ? 'Changing is free. The plot keeps its level.' : 'It is free. Cars set it off each time they pass.') + `<div class="kinds">${have.reverse().map(k => { const n = S.plots.filter(p => p && p.k === k).length, most = k === 'twin' ? 1 : L.PER_KIND; return `<button class="kind" data-kind="${k}" ${n >= most ? 'disabled' : ''}><span class="ic ${n >= most ? '' : 'on'}">${icon(k)}</span><b>${L.STOPS[k].n}</b><em>${n ? `${n} of ${most}` : ''}</em><small>${n >= most ? 'You have all you can have.' : L.STOPS[k].d}${pairsWith(sel, k).map(t => ` <span class="why">${t}</span>`).join('')}</small></button>`; }).join('')}</div>${have.length < 2 && !L.lv(S, 'stand') ? '<p class="tipline">You find more stops in the tree.</p>' : ''}`; listAt = performance.now();
  } else {
    const pair = game.pairs().find(q => q.i === sel || q.j === sel); box.innerHTML = head(p.k, q.n, '<span id="pl"></span>') + `<p>${q.d}</p>${pair ? `<p class="why"><b>${L.REACT[pair.id].n}:</b> ${L.REACT[pair.id].d}</p>` : ''}<div class="pay"><span>One ticket is worth</span><b id="pp"></b></div><div class="bar"><i></i></div><span id="ps"></span>${p.l >= L.ALT_AT ? `<p class="tipline">Choose what makes it special. You can switch for free.</p><div class="forks">${forks(q.alt, p.alt)}</div>` : ''}<button class="go wide" data-do="raise"></button><div class="row"><button class="quiet" data-do="change">${icon('loop')}Change</button>${built() > 1 ? `<button class="quiet" data-do="move">${icon('swap')}Move</button>` : ''}</div>`;
  }
  box.hidden = false; tickPlot(); putPlot();
}
let listAt = 0; // when the list of stops opened: a double tap must not pick from it
function putPlot() {
  const box = $('plot'); if (box.hidden) return; const a = Scene.at(sel), w = box.offsetWidth, h = box.offsetHeight, right = a.x + 46 + w < innerWidth - 20; box.style.left = L.clamp(right ? a.x + 46 : a.x - w - 46, 12, innerWidth - w - 12) + 'px'; box.style.top = L.clamp(a.y - h / 2, 12, Math.max(12, innerHeight - h - 130)) + 'px';
}
function tickPlot() { // the numbers on the open card
  const box = $('plot'); if (box.hidden) return; const p = S.plots[sel], o = box.querySelector('[data-do=open]');
  if (o) { price(o, 'Open it', L.seen(S, 'land') ? L.cost(S, 'land') : Infinity, 'c', 'Raise the ticket price first'); }
  const r = box.querySelector('[data-do=raise]'); if (!r || !p) return; price(r, 'Raise', L.plotCost(S, sel));
  put($('pl'), `Plot ${sel + 1}, level ${p.l}`); put($('pp'), fmt(game.unit[sel] * L.allPay(S))); box.querySelector('.bar i').style.width = p.l % 10 * 10 + '%'; put($('ps'), p.l < L.ALT_AT ? `At level ${L.ALT_AT} it pays double, and you choose what makes it special.` : `It doubles again at level ${(Math.floor(p.l / 10) + 1) * 10}.`);
}
hold($('plot'), '[data-do=raise]', (el, e, n) => { if (performance.now() - listAt < 350) return false; const k = game.raise(sel, more(n)); if (!k) return false; const l = S.plots[sel].l; Sound.play('buy', l % 10); if (l >= L.ALT_AT && l - k < L.ALT_AT) { showPlot(); return false; } ui(); });
$('plot').addEventListener('click', e => {
  const k = e.target.closest('[data-kind]'), d = e.target.closest('[data-do]');
  if (k && !k.disabled) { if (performance.now() - listAt < 350) return; if (game.place(sel, k.dataset.kind)) { picking = false; listAt = performance.now(); Sound.play('build'); const a = game.stopAt(sel); if (!calm) Scene.burst(game.track.px[a], game.track.py[a], 'star'); save(); if (built() < 2) closePlot(); else showPlot(); ui(); } return; }
  const side = e.target.closest('[data-side]'); if (side) { if (game.special(sel, +side.dataset.side)) { Sound.play('perm', 4); save(); showPlot(); } return; }
  if (!d) return; const what = d.dataset.do;
  if (what === 'close') { if (picking || swapping) { picking = swapping = false; showPlot(); } else closePlot(); } else if (what === 'open') { if (game.buy('land')) { Sound.play('build'); showPlot(); ui(); save(); } } else if (what === 'change') { picking = true; showPlot(); } else if (what === 'move') { swapping = true; showPlot(); }
});

// ---------- A look inside one car ----------
function look(c) { closePlot(); watching = c; S.seen.looked = 1; Scene.view('follow', c); document.body.classList.add('watching'); const box = $('carcard'); if (box.hidden) { box.innerHTML = `<header><div><h2 id="cn"></h2><p id="ct"></p></div><button class="x" aria-label="Close">${icon('x')}</button></header><canvas class="net" role="img" aria-label="The network of this car, live"></canvas><p class="note">On the left is what it senses. The dots in the middle are its neurons. On the right is what it decides.</p><button class="go wide" id="pet"></button>`; box.hidden = false; box.querySelector('.x').onclick = lookAway; $('pet').onclick = () => { game.teach(watching); Sound.play('perm', 6); if (watching.pet && !calm) Scene.burst(watching.x, watching.y, 'star'); S.seen.taught = 1; tickCar(); }; } Sound.play('tap'); tickCar(); ui(); }
function lookAway() { if (!watching) return; watching = null; $('carcard').hidden = true; document.body.classList.remove('watching'); Scene.view('home'); ui(); }
let lostAt = 0; function tickCar() {
  const c = watching; if (!c) return; if (!c.alive) { if (!lostAt) lostAt = performance.now(); else if (performance.now() - lostAt > 900) { lostAt = 0; const n = game.cars.filter(c => c.alive && !(c.wait > 0)).sort((a, b) => b.top - a.top)[0]; if (n) { watching = n; Scene.view('follow', n); } } } else lostAt = 0;
  const whole = (c.whole || L.laps(S) * game.track.N), p = Math.min(100, Math.floor(c.top / whole * 100)); put($('cn'), c.ghost ? 'An old champion' : c.twin ? 'A copy' : c.vet && c.vet.runs ? `Veteran, ${c.vet.runs >= 12 ? '12 or more' : c.vet.runs} ${c.vet.runs === 1 ? 'run' : 'runs'}` : 'New driver'); put($('ct'), c.alive ? `${L.kmh(c.v)} km/h, ${p}% of the run${c.chain >= .1 ? `, chain ×${(1 + c.chain).toFixed(1)}` : ''}` : c.done ? 'It finished the run.' : `It crashed at ${p}% of the run.`);
  const b = $('pet'), own = L.lv(S, 'teach'); b.hidden = !own; b.disabled = !own || c.twin || c.ghost || !c.alive; put(b, !own ? 'You can teach with the Teacher upgrade' : c.pet ? 'It teaches the next class' : 'Teach the class');
}
// The live network: what the car senses, its neurons and its two decisions.
function drawNet(el, c) {
  if (!el || !c || !c.brain || el.clientHeight < 40) return; const w = el.clientWidth, h = el.clientHeight, d = Math.min(devicePixelRatio || 1, 2); if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d); } const q = el.getContext('2d'); q.setTransform(d, 0, 0, d, 0, 0); q.clearRect(0, 0, w, h);
  const R = L.MAXR, n = c.net || game.net(), b = c.brain, order = [3, 7, 1, 5, 0, 6, 2, 8, 4].filter(i => i < n.rays), ins = [...order, R, ...(n.sense ? [R + 1] : []), ...(n.jump ? [R + 2] : [])], names = { [R]: 'Speed', [R + 1]: 'Bend', [R + 2]: 'Jump' }, y = (i, k) => 18 + (h - 36) * (k === 1 ? .5 : i / (k - 1)), x = [74, w * .52, w - 78];
  const line = (x0, y0, x1, y1, v) => { const a = Math.min(1, Math.abs(v) / 2.6); if (a < .05) return; q.globalAlpha = .12 + a * .75; q.strokeStyle = v > 0 ? '#c0623d' : '#5d8ba0'; q.lineWidth = .5 + a * 2.6; q.beginPath(); q.moveTo(x0, y0); q.bezierCurveTo((x0 + x1) / 2, y0, (x0 + x1) / 2, y1, x1, y1); q.stroke(); }, r = Math.min(9, h / ins.length / 2.3), dot = (x, y, v) => { q.globalAlpha = 1; q.fillStyle = '#fbfaf7'; q.beginPath(); q.arc(x, y, r, 0, 7); q.fill(); q.fillStyle = v > 0 ? '#c0623d' : '#5d8ba0'; q.beginPath(); q.arc(x, y, 1 + (r - 2.5) * Math.min(1, Math.abs(v)), 0, 7); q.fill(); };
  for (let j = 0; j < n.hidden; j++) { ins.forEach((i, a) => line(x[0], y(a, ins.length), x[1], y(j, n.hidden), b[j * L.IN + (i > R ? i + 1 : i)] * c.inp[i])); for (let k = 0; k < 2; k++) line(x[1], y(j, n.hidden), x[2], h * (.32 + k * .36), b[L.IN * L.MAXH + k * (L.MAXH + 1) + j] * c.hid[j]); }
  q.font = '600 13px Archivo,Arial,sans-serif'; q.textBaseline = 'middle'; const word = (t, x, y, a) => { q.globalAlpha = 1; q.fillStyle = '#3f3c38'; q.textAlign = a; q.fillText(t, x, y); };
  ins.forEach((i, a) => { const yy = y(a, ins.length); dot(x[0], yy, c.inp[i]); if (names[i]) word(names[i], x[0] - r - 6, yy, 'right'); }); word('Beams', x[0] - r - 6, y((order.length - 1) / 2, ins.length), 'right'); for (let j = 0; j < n.hidden; j++) dot(x[1], y(j, n.hidden), c.hid[j]);
  [c.out[0] > .15 ? 'Right' : c.out[0] < -.15 ? 'Left' : 'Straight', c.out[1] > .05 ? 'Gas' : c.out[1] < -.05 ? 'Brake' : 'Coast'].forEach((t, k) => { const yy = h * (.32 + k * .36); dot(x[2], yy, c.out[k]); word(t, x[2] + r + 6, yy, 'left'); });
}

// ---------- Sheets ----------
const sheet = $('sheet'); let page = '', from = '';
const top_ = (title, text, extra = '') => `<header>${from === 'menu' && page !== 'menu' ? `<button class="x back" data-go="menu" aria-label="Back to the menu">${icon('back')}</button>` : ''}<div class="tt"><h1 id="sh" tabindex="-1" autofocus>${title}</h1>${text ? `<p>${text}</p>` : ''}</div>${extra}<button class="x" data-close aria-label="Close">${icon('x')}</button></header>`;
function open(p, by = '') { closePlot(); lookAway(); tip(null); from = by; page = p; sheet.className = PAGES[p].look || ''; sheet.innerHTML = ''; PAGES[p].make(); PAGES[p].tick?.(); if (!sheet.open) sheet.showModal(); PAGES[p].shown?.(); Sound.play('open'); S.seen['v' + p] = 1; }
let pressed = null; sheet.addEventListener('pointerdown', e => { pressed = e.target; });
sheet.addEventListener('close', () => { if (sheet.open) return; page = ''; setTimeout(() => { const el = document.activeElement; if (el && !el.matches(':focus-visible')) el.blur(); }); ui(); }); sheet.addEventListener('click', e => { const go = e.target.closest('[data-go]'); if (go) { open(go.dataset.go, page === 'menu' ? 'menu' : ''); return; } if ((e.target === sheet && pressed === sheet) || e.target.closest('[data-close]')) sheet.close(); });
document.querySelectorAll('[data-open]').forEach(b => { b.onclick = () => open(b.dataset.open); }); $('run').onclick = () => { if (S.gen) open('road'); };
const purses = cur => `<div class="purses">${cur.map(c => `<span class="${c}"><i>${icon(PURSE[c][0])}</i><b data-purse="${c}"></b><span class="vh">${PURSE[c][2]}</span></span>`).join('')}</div>`, tickPurses = () => sheet.querySelectorAll('[data-purse]').forEach(b => put(b, fmt(S[PURSE[b.dataset.purse][1]])));
function flip(id, f) { $(id).onclick = () => { const on = f(); $(id).setAttribute('aria-checked', on); Sound.play('tap'); keepPref(); save(); }; }

// ---------- The tree: one drawing, laid out from L.TREE ----------
const PLACE = (() => { // four arms grow out of the ring of endless upgrades, and the stars stand apart
  const T = L.TREE, at = {}, kids = {}; for (const k in T) (kids[T[k].p || '-' + T[k].b] ||= []).push(k);
  const arm = (b, put) => { let leaf = 0; const spot = {}, walk = (k, d) => { const c = (kids[k] || []).filter(q => T[q].b === b).map(q => walk(q, d + 1)), l = c.length ? c.reduce((a, x) => a + x, 0) / c.length : leaf++; spot[k] = [l, d]; return l; }; kids['-' + b].forEach(k => walk(k, 0)); for (const k in spot) at[k] = put(spot[k][0] - (leaf - 1) / 2, spot[k][1]); };
  arm('D', (l, d) => [l * 128, -330 - d * 140]); arm('S', (l, d) => [-l * 128, 330 + d * 140]); arm('R', (l, d) => [-340 - d * 156, l * 132]); arm('G', (l, d) => [340 + d * 156, l * 132]); arm('P', (l, d) => [640 + l * 128, -400 - d * 140]);
  ['tickets', 'cars', 'clock', 'laps', 'crowd', 'land'].forEach((k, i) => { const a = (i * 60 - 90) * Math.PI / 180; at[k] = [Math.cos(a) * 172, Math.sin(a) * 172]; }); return at;
})();
let pick = '', cam = null; // the chosen node, and where the tree is looked at from
const affordable = k => { const u = L.TREE[k]; return L.seen(S, k) && S[PURSE[u.cur][1]] >= L.cost(S, k); }, starsOn = () => S.rebirths > 0 || S.star > 0 || L.lv(S, 'fame') > 0;
const nodeState = k => { const u = L.TREE[k]; if (u.b === 'P' && !starsOn()) return ''; return L.lv(S, k) ? 'own' : L.seen(S, k) ? 'near' : L.seen(S, u.p) ? 'what' : ''; };
function buyNode(k, side, n = 1) { const had = L.lv(S, k), was = pins().join(); if (!game.buy(k, n, side)) { Sound.play('no'); return false; } Sound.play('perm', L.lv(S, k) % 10); S.seen.bought = 1; const e = sheet.querySelector(`[data-n=${k}] .o`); if (e && !calm) e.animate([{ transform: 'scale(1.3)' }, { transform: 'none' }], 340); if (!had || pins().join() !== was) save(); PAGES.tree.tick(); ui(); return true; }
const PAGES = {
  tree: {
    look: 'full',
    make() {
      const T = L.TREE, root = k => ({ D: 'tickets', S: 'laps' })[T[k].b] ? PLACE[{ D: 'tickets', S: 'laps' }[T[k].b]] : T[k].b === 'R' ? [-172, 0] : [172, 0], link = k => { const u = T[k]; if (u.b === 'I' || (u.b === 'P' && !u.p)) return ''; const [x, y] = PLACE[k], [a, b] = u.p ? PLACE[u.p] : root(k), up = u.b !== 'R' && u.b !== 'G'; return `<path data-w="${k}" class="t-${u.b}" d="M${a} ${b}C${up ? `${a} ${(b + y) / 2} ${x} ${(b + y) / 2}` : `${(a + x) / 2} ${b} ${(a + x) / 2} ${y}`} ${x} ${y}"/>`; };
      const arc = k => { const [x, y] = PLACE[k], [a, b] = PLACE[T[k].p]; return `<path data-w="${k}" class="t-I" d="M${a} ${b}A172 172 0 0 ${k === 'land' ? 0 : 1} ${x} ${y}"/>`; };
      sheet.innerHTML = top_('The tree', 'Drag to look around. Tap something to see what it does.', purses(starsOn() ? ['c', 'i', 's'] : ['c', 'i'])) + `<div class="tree"><div class="field"><svg class="w" aria-hidden="true"><circle r="172"/>${Object.keys(T).map(link).join('')}${['cars', 'clock', 'laps', 'land'].map(arc).join('')}</svg>${Object.entries(T).map(([k, u]) => `<button class="n t-${u.b} ${u.fork ? 'fork' : ''}" data-n="${k}" style="left:${PLACE[k][0]}px;top:${PLACE[k][1]}px"><span class="o"><i>${icon(NODEART[k] || k)}</i></span><span></span><span class="c"></span></button>`).join('')}</div></div><div class="det" aria-live="polite"><div><h2></h2><p></p><div class="to"></div></div><div class="act"><button class="soft" id="pin"></button><button class="go"></button></div><div class="forks" hidden></div></div>`;
      const view = sheet.querySelector('.tree'), field = view.firstChild, on = new Map(); let moved = false, gap = 0; const T_ = () => { const w = view.clientWidth, h = view.clientHeight, V = this.box(); cam.z = L.clamp(cam.z, Math.min(.6, w / (V[1] - V[0] + 260), h / (V[3] - V[2] + 260)), 1.5); cam.x = L.clamp(cam.x, V[0], V[1]); cam.y = L.clamp(cam.y, V[2], V[3]); field.style.transform = `translate(${w / 2 - cam.x * cam.z}px,${h / 2 - cam.y * cam.z}px) scale(${cam.z})`; }; this.place = T_;
      const zoom = (k, x, y) => { const r = view.getBoundingClientRect(), u = x - r.left - r.width / 2, v = y - r.top - r.height / 2, z = cam.z; cam.z = L.clamp(z * k, .3, 1.5); cam.x += u / z - u / cam.z; cam.y += v / z - v / cam.z; T_(); };
      view.onpointerdown = e => { if (!on.size) moved = false; on.set(e.pointerId, [e.clientX, e.clientY, e.clientX, e.clientY]); gap = 0; };
      view.onpointermove = e => { const p = on.get(e.pointerId); if (!p) return; if (!e.buttons) { on.clear(); return; } const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (!moved && Math.hypot(e.clientX - p[2], e.clientY - p[3]) < 7) return; if (!moved) { moved = true; view.classList.add('drag'); view.setPointerCapture(e.pointerId); } p[0] = e.clientX; p[1] = e.clientY; if (on.size > 1) { const [a, b] = [...on.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(d / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = d; } cam.x -= dx / cam.z / on.size; cam.y -= dy / cam.z / on.size; T_(); };
      view.onpointerup = view.onpointercancel = e => { on.delete(e.pointerId); gap = 0; view.classList.remove('drag'); }; view.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0014)), e.clientX, e.clientY); }, { passive: false }); view.addEventListener('scroll', () => { view.scrollLeft = view.scrollTop = 0; });
      view.addEventListener('click', e => { const n = e.target.closest('.n'); if (moved && e.detail) { moved = false; return; } if (!n) return; const k = n.dataset.n; if (k !== pick) { pick = k; Sound.play('tap'); this.tick(); } });
      view.addEventListener('dblclick', e => { const n = e.target.closest('.n'); if (n && n.dataset.n === pick && !L.TREE[pick].fork) buyNode(pick); });
      view.addEventListener('focusin', e => { const n = e.target.closest('.n'); if (n && n.matches(':focus-visible')) { [cam.x, cam.y] = PLACE[n.dataset.n]; pick = n.dataset.n; T_(); this.tick(); } });
      hold(sheet.querySelector('.act'), '.go', (el, e, n) => { const inf = L.TREE[pick].max > 1; return buyNode(pick, undefined, more(n)) && inf; }, 70);
      sheet.querySelector('.det .forks').onclick = e => { const b = e.target.closest('[data-side]'); if (!b || b.disabled) return; const s = +b.dataset.side; if (L.lv(S, pick)) { game.choose(pick, s); Sound.play('perm', 7); save(); this.tick(); } else buyNode(pick, s); };
      $('pin').onclick = () => { const own = pinsOf(); pref.pins = (own.includes(pick) ? own.filter(k => k !== pick) : [pick, ...own].slice(0, 3)).join(); keepPref(); Sound.play('tap'); this.tick(); ui(); };
      if (!pick || !nodeState(pick) || nodeState(pick) === 'what' || !affordable(pick)) pick = Object.keys(T).filter(k => ['own', 'near'].includes(nodeState(k)) && L.cost(S, k) < Infinity && T[k].b !== 'I').sort((a, b) => affordable(b) - affordable(a) || L.lv(S, a) - L.lv(S, b) || L.cost(S, a) - L.cost(S, b))[0] || 'tickets';
    },
    box() { let a = -172, b = 172, c = -172, d = 172; for (const k in PLACE) if (nodeState(k)) { const [x, y] = PLACE[k]; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } return [a, b, c, d]; },
    shown() { const v = sheet.querySelector('.tree'), V = this.box(), [x, y] = PLACE[pick], small = innerWidth < 760; cam = { z: L.clamp(Math.min(v.clientWidth / (V[1] - V[0] + 180), v.clientHeight / (V[3] - V[2] + 190)), small ? .8 : .9, 1), x: 0, y: 0 }; const u = v.clientWidth / 2 / cam.z - 90, w = v.clientHeight / 2 / cam.z - 100; cam.x = L.clamp(0, x - Math.max(0, u), x + Math.max(0, u)); cam.y = L.clamp(0, y - Math.max(0, w), y + Math.max(0, w)); this.place(); },
    tick() {
      if (page !== 'tree') return; tickPurses(); const T = L.TREE;
      for (const n of sheet.querySelectorAll('.n')) { const k = n.dataset.n, u = T[k], st = nodeState(k), l = L.lv(S, k), c = L.cost(S, k), end = c === Infinity, what = st === 'what'; n.hidden = !st; if (!st) { const w = sheet.querySelector(`[data-w=${k}]`); if (w) w.style.display = 'none'; continue; }
        n.classList.toggle('own', l > 0); n.classList.toggle('max', end); n.classList.toggle('can', !what && affordable(k)); n.classList.toggle('sel', pick === k); n.classList.toggle('what', what); n.disabled = what; n.querySelector('.o').style.setProperty('--p', end ? 100 : u.max < Infinity ? l / u.max * 100 : u.b === 'I' ? l % (k === 'crowd' ? 10 : 25) * (k === 'crowd' ? 10 : 4) : l ? 100 : 0);
        htm(n.querySelector('.o>i'), what ? '?' : icon(NODEART[k] || k)); htm(n.children[1], what ? '' : end && !u.fork ? icon('check') + u.n : u.n); htm(n.children[2], what ? '' : end ? u.fork ? esc(L.effect(S, k)) : '' : `<em>${icon(PURSE[u.cur][0])}${fmt(c)}</em>${l && u.max > 1 ? `lv ${fmt(l)}` : ''}`); n.setAttribute('aria-label', what ? 'Something new' : `${u.n}, ${end ? 'complete' : `costs ${fmt(c)} ${PURSE[u.cur][2]}`}`);
        const w = sheet.querySelector(`[data-w=${k}]`); if (w) { w.style.display = ''; w.classList.toggle('on', l > 0); w.classList.toggle('faint', what); } }
      const d = sheet.querySelector('.det'), u = T[pick], l = L.lv(S, pick), c = L.cost(S, pick), end = c === Infinity, two = d.querySelector('.forks'), b = d.querySelector('.go'); d.className = 'det t-' + u.b;
      htm(d.querySelector('h2'), u.n + (u.max > 1 ? ` <small>Level ${l}${u.max < Infinity ? ` of ${u.max}` : ''}</small>` : '')); put(d.querySelector('p'), u.d); d.querySelector('.to').innerHTML = u.fork ? end ? 'You can switch at any time, for free.' : `Price: ${fmt(c)} ${PURSE[u.cur][2]}. ${affordable(pick) ? 'Pick one side. You can switch later for free.' : `${fmt(c - S[PURSE[u.cur][1]])} to go, then you pick one side.`}` : u.max === 1 ? end ? 'This is yours.' : '' : end ? `Now ${esc(L.effect(S, pick))}. This is as good as it gets.` : `Now ${esc(L.effect(S, pick))} <em>→ ${esc(L.effect(S, pick, l + 1))}</em>`;
      two.hidden = !u.fork; if (u.fork) { htm(two, forks(u.fork, L.fork(S, pick))); two.querySelectorAll('button').forEach(x => { x.disabled = !l && !affordable(pick); }); }
      b.hidden = !!u.fork; price(b, l && u.max > 1 ? 'Raise' : 'Buy', c, u.cur); $('pin').hidden = u.b !== 'I' || !S.seen.pin3 || end; const own = pinsOf().includes(pick); put($('pin'), own ? 'Unpin' : 'Pin to screen'); $('pin').setAttribute('aria-pressed', own);
    },
  },
  road: {
    make() {
      const fam = L.lv(S, 'family'), breed = L.lv(S, 'breed') && S.family.length > 1, H = Object.keys(S.haz), coach = L.coachPoints(S);
      sheet.innerHTML = top_('Set the road', 'Harder roads pay more, but more cars crash.') + `<div class="body"><div class="sum"><b id="fin"></b><p id="fint"></p></div>
      ${H.map(k => `<section class="hzr" data-h="${k}"><span class="ic">${icon(k)}</span><div><b></b><p>${L.HAZ[k].d}</p></div><button class="sw" role="switch" data-t="${k}" aria-label="${L.HAZ[k].n}"></button><div class="test"><div class="bar"><i></i><u style="left:60%"></u></div><span></span></div></section>`).join('')}<p id="slots"></p>
      ${L.lv(S, 'reroll') ? `<div class="step"><div><b>New road</b><small>Once for each road. It ends your row of quick finishes.</small></div><button class="soft" id="reroll">${icon('dice')}Ask for another</button></div>` : ''}
      <h2>What they learned</h2><div class="row"><button class="soft" id="film">Replay this road</button><button class="soft" id="then">Then and now</button></div><p id="filmt"></p>
      ${L.lv(S, 'skill') || Object.keys(S.skills).length ? `<h2 id="skh"></h2><ul class="lst" id="sk"></ul>` : ''}
      ${coach ? `<h2 id="coh"></h2>${Object.entries({ flat: 'They press the gas for longer.', smooth: 'They steer calmly.', edge: 'They use the whole width of the road.', tidy: 'They keep away from the edges.' }).map(([k, t]) => `<div class="step"><div><b>${L.COACH[k]}</b><small>${t}</small></div><div class="pm"><button data-c="${k}" class="soft" data-by="-1" aria-label="Less: ${L.COACH[k]}">${icon('minus')}</button><span data-v="${k}"></span><button data-c="${k}" class="soft" data-by="1" aria-label="More: ${L.COACH[k]}">${icon('plus')}</button></div></div>`).join('')}` : ''}
      <h2>Inside its head</h2><figure><canvas class="net" id="net" role="img" aria-label="The network of the car in front, live"></canvas><figcaption>This is the car in front, live. Its beams, speed and other senses go in on the left. Steering and pedals come out on the right.</figcaption></figure>
      <h2>Veterans</h2><p>The best drivers stay for the next class. They also take the driving tests.</p><ul class="lst" id="vets"></ul>
      ${fam ? `<h2>Family book</h2><p>Save up to three champions. The bars are measured on three hidden roads.</p><ul class="lst" id="fam">${S.family.map((f, i) => `<li style="align-items:flex-start"><div><b>${f.name}, run ${fmt(f.run)}</b>${Object.entries({ finish: 'Finishes', speed: 'Speed', flat: 'Full gas', smooth: 'Smooth', edge: 'Near the edge' }).map(([k, n]) => `<small>${n}<div class="bar"><i style="width:${f.traits[k] * 100}%"></i></div></small>`).join('')}<button class="soft" data-keep="${i}" style="margin-top:9px">Replace with today's best</button></div></li>`).join('')}</ul>${S.family.length < 3 ? "<button class='soft' data-keep='-1' style='margin-top:12px'>Save today's best driver</button>" : ''}` : ''}
      ${breed ? `<h2>Breeding</h2><p>Many in the next class will be a mix of these two.</p><div class="row" style="flex-wrap:wrap">${[[0, 1], [0, 2], [1, 2]].filter(([, b]) => S.family[b]).map(([a, b]) => `<button class="soft" data-mix="${a}${b}">${S.family[a].name} and ${S.family[b].name}</button>`).join('')}</div>` : ''}</div>`;
      sheet.querySelector('.body').onclick = e => {
        const g = q => e.target.closest(q), t = g('[data-t]'), c = g('[data-c]'), s = g('[data-e]'), k = g('[data-keep]'), m = g('[data-mix]');
        if (t) { if (game.toggle(t.dataset.t)) Sound.play('tap'); else { Sound.play('no'); toast('rain', 'All slots are in use', 'Switch another one off first, or buy a recipe slot in the tree.'); } } else if (c) { if (game.setCoach(c.dataset.c, S.coach[c.dataset.c] + +c.dataset.by)) Sound.play('tap'); }
        else if (s) Sound.play(game.equip(s.dataset.e) ? 'perm' : 'no'); else if (k) { const f = game.keep(+k.dataset.keep); if (f) { Sound.play('perm', 5); const y = sheet.querySelector('.body').scrollTop; this.make(); sheet.querySelector('.body').scrollTop = y; } } else if (m) { if (game.breed(+m.dataset.mix[0], +m.dataset.mix[1])) { Sound.play('perm', 5); m.textContent = 'In the next class'; m.disabled = true; } } else return; save(); this.tick(); };
      $('film').onclick = () => { sheet.close(); film('How it learned'); }; $('then').onclick = () => race('show'); if ($('reroll')) $('reroll').onclick = () => { if (game.reroll()) { sheet.close(); Sound.play('build'); shout('New road', 'Same driver.'); } };
    },
    tick() {
      const on = L.onNow(S), f = L.fork(S, 'wreck'), x = L.roadPay(S), need = L.cupNeed(S), slots = L.slots(S); put($('fin'), `×${fmt(+x.toFixed(2))}`); put($('fint'), `Everything on this road pays ×${fmt(+x.toFixed(2))}. A car that finishes gets all its coins ${f === 1 ? 'two and a half times' : 'twice'}.${S.ease && on.length ? ` The road is eased by ${S.ease} ${S.ease === 1 ? 'level' : 'levels'}, because few cars finished.` : ''}`);
      for (const r of sheet.querySelectorAll('.hzr')) { const k = r.dataset.h, h = S.haz[k], b = game.bar(k), top = h.l >= L.MAXL; r.classList.toggle('on', h.on); r.firstChild.classList.toggle('on', h.on); put(r.querySelector('b'), `${L.HAZ[k].n}, level ${h.l}`); r.querySelector('.sw').setAttribute('aria-checked', h.on); r.querySelector('.bar i').style.width = b.p * 100 + '%'; r.querySelector('.bar').hidden = top || !b.n;
        const needy = !need.ok && need.id === k ? ` The cup asks for level ${need.l}.` : '', stuck = !need.ok && need.id === k && h.on && on.length > 1 && h.n > b.of ? ` Tip: switch on only ${L.HAZ[k].n.toLowerCase()}. They learn it much faster that way.` : ''; put(r.querySelector('.test span'), (top ? 'This is the highest level.' : !b.n ? h.on ? 'The driving test for the next level starts after this run.' : 'Switched off. It pays nothing and is not tested.' : b.n < b.of ? `Test for level ${h.l + 1}: road ${b.n} of ${b.of}. ${Math.round(b.p * 100)}% finished so far, ${Math.round(b.need * 100)}% needed.` : `Test for level ${h.l + 1}: ${Math.round(b.p * 100)}% finished the last ${b.of} roads. ${Math.round(b.need * 100)}% needed.`) + needy + stuck); }
      put($('slots'), Object.keys(S.haz).length ? `${on.length} of ${slots} ${slots === 1 ? 'slot' : 'slots'} in use.${game.dirty ? ' Your change starts with the next run, on a new road.' : ''}` : 'This road is dry and empty. Finish a few roads and the first weather arrives.');
      const mem = Scene.memory(); $('film').disabled = mem.kept < 2; $('then').disabled = !S.past.length || !game.champ; put($('filmt'), mem.kept > 1 ? `${mem.kept} real drives of this road are remembered.` : ''); if ($('reroll')) $('reroll').disabled = S.rolled || !S.allPassed;
      if ($('skh')) { const n = L.lv(S, 'skill'), used = Object.values(S.skills).filter(k => k.on).length; put($('skh'), n ? `Skills, ${used} of ${n} equipped` : 'Skills they have shown'); htm($('sk'), Object.entries(L.SKILLS).sort((a, b) => !!S.skills[b[0]] - !!S.skills[a[0]]).map(([k, u]) => { const q = S.skills[k], r = q ? L.rankOf(q.n) : 0; return q ? `<li><span class="ic ${q.on ? 'on' : ''}">${icon(SKILLART[k])}</span><div><b>${u.n}</b><small><span data-sn="${k}"></span>${r ? `, rank ${r}` : ''}. Pays ${fmt(u.pay * L.rankPay(r))} tickets.</small></div>${n ? `<button class="${q.on ? 'quiet' : 'soft'}" data-e="${k}" ${!q.on && used >= n ? 'disabled' : ''}>${q.on ? 'Take off' : 'Equip'}</button>` : ''}</li>` : `<li class="q"><span class="ic">?</span><div><b>Not seen yet</b><small>${u.d.split('. Equipped')[0]}${/\.$/.test(u.d.split('. Equipped')[0]) ? '' : '.'}</small></div></li>`; }).join('')); $('sk').querySelectorAll('[data-sn]').forEach(e => put(e, `Seen ${many(S.skills[e.dataset.sn].n, 'time')}`)); }
      const all = L.coachPoints(S), put_ = Object.values(S.coach).reduce((a, b) => a + b, 0); if ($('coh')) { put($('coh'), `Coaching, ${all - put_} of ${all} points left`); sheet.querySelectorAll('[data-v]').forEach(e => put(e, S.coach[e.dataset.v])); sheet.querySelectorAll('[data-c]').forEach(b => { b.disabled = +b.dataset.by > 0 ? put_ >= all || S.coach[b.dataset.c] >= 5 : S.coach[b.dataset.c] <= 0; }); }
      const whole = L.laps(S) * game.track.N, v = game.cars.filter(c => c.vet); htm($('vets'), v.map((c, i) => `<li><span class="ic on">${icon('helmet')}</span><div><b>Veteran ${i + 1}</b><small>${c.vet.runs ? `${c.vet.runs >= 12 ? '12 or more runs' : many(c.vet.runs, 'run')} driven.` : 'First run as a veteran.'} ${c.done ? 'Finished this run.' : c.alive ? 'Driving now.' : `Crashed at ${Math.floor(c.top / whole * 100)}%.`}</small></div></li>`).join('') || '<li class="q"><div><small>The first ones are chosen after the first run.</small></div></li>');
    },
  },
  menu: {
    look: 'small',
    make() {
      const T = [['map', 'map', 'Map and cups', () => `${L.worldOf(S).n || L.worldOf(S).name}`], ['album', 'book', 'Street album', () => `${S.found.length} of ${L.REACT.length} pairs found`], ['garage', 'car', 'Cars', () => `${S.cars.length} of ${L.CARS.length}`], ['trophies', 'cup', 'Trophies', () => `${S.tro.length} of ${L.TROPHIES.length}`], ['rebirth', 'star', 'Rebirth', () => S.rebirths ? `Life ${S.rebirths + 1}` : 'Begin again with stars'], ['settings', 'gear', 'Settings', () => 'Sound, saves and more']];
      sheet.innerHTML = top_('Menu', '') + `<div class="body"><div class="tiles">${T.filter(t => t[0] === 'settings' || S.seen[t[0]]).map(([k, art, n, t]) => `<button class="tile" data-go="${k}" ${badges()[k] ? 'data-badge="!"' : ''}><span class="ic">${icon(art)}</span><b>${n}</b><small>${t()}</small>${icon('next')}</button>`).join('')}</div></div>`;
    },
  },
  album: {
    make() { const r = L.rumour(S); sheet.innerHTML = top_('Street album', 'Some stops work together when one comes right after the other. Try your stops in different orders.') + `<div class="body"><ul class="lst">${L.REACT.map((p, i) => { const on = S.found.includes(i), half = r && r.id === i; return `<li class="${on ? '' : 'q'}"><span class="pair"><span class="ic ${on ? 'on' : ''}">${on || half ? icon(p.a) : '?'}</span><span class="ic ${on ? 'on' : ''}">${on ? icon(p.b) : '?'}</span></span><div><b>${on ? p.n : half ? 'A rumour' : 'Not found yet'}</b><small>${on ? `${L.STOPS[p.a].n}, then ${L.STOPS[p.b].n.toLowerCase()}. ${p.d}` : half ? `It starts with the ${L.STOPS[p.a].n.toLowerCase()}.` : ''}</small></div></li>`; }).join('')}</ul></div>`; },
  },
  map: {
    make() {
      const w = L.worldOf(S), last = S.world === L.WORLDS.length - 1, car = L.CARS[S.world + 1], own = S.cars.includes(car.id), need = L.cupNeed(S), hz = L.HAZ[need.id].n;
      sheet.innerHTML = top_('Map and cups', 'Win the cup of a world to open the road to the next one.') + `<div class="body"><section class="cup"><div><h2>${w.name} cup</h2><p>${own ? 'You won it. Race again any time.' : `Two laps against Mabel, Otto and Priya, on a road your driver has never seen. Win ${last ? 'the last cup' : `to open the ${L.WORLDS[S.world + 1].name}`} and a new car.`}</p><p><b>It asks for ${hz.toLowerCase()} level ${need.l}.</b> You are at level <span id="mylv"></span>.</p></div><div class="do"><button class="go" id="enter"></button><small id="why"></small></div></section>
      <section class="set wrap last"><div><b>Race of the day</b><p>The same road for everybody today. The first win of the day gives a star.</p></div><div class="do"><button class="soft" id="day"></button><small id="dayt"></small></div></section>
      <h2>Worlds</h2><div class="worlds">${L.WORLDS.map((w, i) => `<button class="world ${i === S.world ? 'here' : ''} ${i > S.top ? 'lock' : ''}" data-w="${i}" ${i > S.top || i === S.world ? 'disabled' : ''}><canvas aria-hidden="true"></canvas>${i === S.world ? '<span class="tag">You are here</span>' : i > S.top ? `<span class="tag">${icon('lock')}Locked</span>` : '<span class="tag">Go there</span>'}<div><b>${i > S.top + 1 ? 'Somewhere far' : w.name}</b><small>${i > S.top + 1 ? 'Keep driving.' : w.note}</small></div></button>`).join('')}</div></div>`;
      $('enter').onclick = () => race(); $('day').onclick = () => race(today()); sheet.querySelector('.worlds').onclick = e => { const b = e.target.closest('.world'); if (b && !b.disabled) { sheet.close(); goTo(+b.dataset.w); } };
    },
    shown() { sheet.querySelectorAll('.world canvas').forEach((c, i) => { if (i <= S.top + 1) setTimeout(() => { if (c.isConnected) Scene.preview(c, i, 7 + i); }, 30 + i * 25); }); },
    tick() { if (!$('enter')) return; const nl = L.cupNeed(S).id; put($('mylv'), S.haz[nl] ? S.haz[nl].l : 0); const need = L.cupNeed(S), own = S.cars.includes(L.CARS[S.world + 1].id); put($('enter'), own ? 'Race again' : 'Race'); $('enter').disabled = !need.ok || !game.champ; put($('why'), !need.ok ? `They pass driving tests on the road and reach the level by themselves.` : own ? '' : outlook());
      const D = S.daily, t = today(), done = D.day === t; put($('day'), done && D.won ? 'Won today' : done ? 'Try again' : 'Race today'); $('day').disabled = !game.champ; put($('dayt'), done && D.best ? `Your best today: ${clock(D.best)}` : D.wins ? many(D.wins, 'day') + ' won so far' : ''); },
  },
  garage: {
    make() { sheet.innerHTML = top_('Your cars', 'Each cup brings a new look. They all drive the same.') + `<div class="body"><div class="cars">${L.CARS.map(c => { const has = S.cars.includes(c.id); return `<div class="carc ${S.car === c.id ? 'on' : ''} ${has ? '' : 'lock'}"><canvas role="img" aria-label="${has ? c.name : 'A car you have not won yet'}" data-c="${c.id}"></canvas><b>${has ? c.name : '?'}</b>${has ? `${S.car === c.id ? `<span class="now">${icon('check')}Driving</span>` : `<button class="soft" data-drive="${c.id}">Drive this</button>`}` : `<small>Win the ${L.WORLDS[c.need].name} cup</small>`}</div>`; }).join('')}</div></div>`; sheet.querySelector('.cars').onclick = e => { const b = e.target.closest('[data-drive]'); if (b && game.drive(b.dataset.drive)) { Sound.play('buy'); save(); this.make(); this.shown(); } }; },
    shown() { sheet.querySelectorAll('[data-c]').forEach(c => Scene.portrait(c, c.dataset.c)); },
  },
  trophies: {
    make() { sheet.innerHTML = top_('Trophies', `${S.tro.length} of ${L.TROPHIES.length}. Each one raises all your pay by 3%, forever.`) + `<div class="body"><ul class="tro">${[...L.TROPHIES].sort((a, b) => S.tro.includes(b[0]) - S.tro.includes(a[0])).map(([id, name, goal, at, target, art]) => { const on = S.tro.includes(id), n = Math.min(at(S), target); return `<li><span class="ic ${on ? 'on' : ''}">${icon(art)}</span><div><b>${name}</b><small>${goal}</small>${on ? '' : `<div class="bar"><i style="width:${n / target * 100}%"></i></div>`}</div></li>`; }).join('')}</ul><h2>Your story so far</h2><dl class="stats">${[['Earned in total', fmt(S.earned)], ['Distance driven', fmt(S.dist / 1000) + ' km'], ['Roads finished', fmt(S.allPassed)], ['Cars crashed', fmt(S.crashes)], ['Runs', fmt(S.gen)], ['Races won', `${fmt(S.wins)} of ${fmt(S.races)}`], ['Cheers', fmt(S.cheers)], ['Frenzies', fmt(S.frenzies)], ['Rebirths', fmt(S.rebirths)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></div>`; },
  },
  rebirth: {
    look: 'stars small',
    make() {
      sheet.innerHTML = top_('Rebirth', 'Begin a new life with the driver you trained.', purses(['s'])) + `<div class="body"><section class="cup"><div><h2 id="sg"></h2><p id="sgt"></p></div><div class="do"><button class="go" id="again">Rebirth</button></div></section><div class="keep"><div><span class="ic">${icon('loop')}</span><h2>What starts over</h2><p>Coins, ticket price, crowd, and the levels of your plots.</p></div><div><span class="ic on" style="--on:var(--star)">${icon('check')}</span><h2>What stays</h2><p>Your driver, the rest of the tree, stops, worlds, cars, trophies and stars.</p></div></div><button class="soft wide" id="sky">${icon('tree')}Spend stars in the tree</button></div>`;
      $('sky').hidden = !starsOn(); $('sky').onclick = () => { pick = 'fame'; open('tree'); };
      let sure = 0; $('again').onclick = () => { const now = Date.now(); if (now - sure < 600) return; if (now - sure > 4000) { sure = now; put($('again'), 'Sure? Tap again'); setTimeout(() => { if ($('again')) put($('again'), 'Rebirth'); }, 4000); return; } const n = game.rebirth(); if (n) reborn(n); };
    },
    tick() { tickPurses(); const n = L.starGain(S); put($('sg'), n ? `+${many(n, 'star')}` : 'No new stars yet'); $('again').disabled = n < 1; put($('sgt'), n ? 'The more you earned in your best life, the more stars you get.' : S.rebirths ? 'Earn more than in your best life to get new stars.' : 'The first star needs about 50T coins earned.'); },
  },
  settings: {
    look: 'small',
    make() {
      sheet.innerHTML = top_('Settings', 'Your progress saves by itself in this browser.') + `<div class="body"><div class="set wrap"><div><b>Sound</b><p>Engines, crashes, crowds and weather.</p></div><input type="range" id="vol" min="0" max="100" value="${pref.vol}" aria-label="Volume"><button class="sw" role="switch" id="snd" aria-label="Sound" aria-checked="${pref.sfx}"></button></div><div class="set"><div><b>Music</b><p>A quiet tune for each world. It wakes up with the crowd.</p></div><button class="sw" role="switch" id="mus" aria-label="Music" aria-checked="${pref.music}"></button></div><div class="set"><div><b>Follow the leader</b><p>The camera stays close to the car in front.</p></div><button class="sw" role="switch" id="fol" aria-label="Follow the leader" aria-checked="${pref.follow}"></button></div><div class="set"><div><b>Show what it sees</b><p>Draws the beams of the car in front.</p></div><button class="sw" role="switch" id="beams" aria-label="Show what it sees" aria-checked="${pref.beams}"></button></div>${['mech', 'mason', 'trainer'].filter(k => L.lv(S, k)).map(k => `<div class="set"><div><b>${L.TREE[k].n}</b><p>${L.TREE[k].d}</p></div><button class="sw" role="switch" data-crew="${k}" aria-label="${L.TREE[k].n}" aria-checked="${!S.off[k]}"></button></div>`).join('')}
      <div class="set wrap"><div><b>Play on another device</b><p>Take your game with you, or bring one here.</p></div><div class="row"><button class="soft" id="copy">Copy my game</button><button class="soft" id="bring">Bring a game here</button></div></div><div id="bringbox" hidden><textarea id="code" aria-label="Paste your copied game here" placeholder="Paste your copied game here" spellcheck="false"></textarea><div class="row"><button class="go" id="paste">Play this game</button></div></div><p id="codemsg" role="status"></p>
      <div class="set wrap"><div><b>Start from the very beginning</b><p id="wipet">Clears everything on this device, cars and trophies too.</p></div><button class="soft hold" id="wipe"><span>Hold to start over</span></button></div><div class="set wrap last"><div><b>The intro</b><p>Thirteen seconds, from a sleeping net to a name.</p></div><button class="soft" id="again-film">Watch it again</button></div><p class="keys">Keys: <kbd>Space</kbd> cheers, <kbd>1</kbd> to <kbd>3</kbd> buy, <kbd>T</kbd> opens the tree, <kbd>R</kbd> sets the road, <kbd>M</kbd> opens the menu.</p></div>`;
      flip('snd', () => { pref.sfx = !pref.sfx; tuneIn(); return pref.sfx; }); flip('mus', () => { pref.music = !pref.music; tuneIn(); return pref.music; }); flip('fol', () => pref.follow = !pref.follow); flip('beams', () => pref.beams = !pref.beams); sheet.querySelectorAll('[data-crew]').forEach(b => { b.onclick = () => { b.setAttribute('aria-checked', game.auto(b.dataset.crew)); Sound.play('tap'); save(); }; }); $('vol').oninput = e => { pref.vol = +e.target.value; keepPref(); tuneIn(); };
      $('copy').onclick = async () => { const code = btoa(pack()); try { await navigator.clipboard.writeText(code); put($('codemsg'), 'Copied. Open Crashborn on the other device, choose “Bring a game here” and paste.'); } catch { $('bringbox').hidden = false; $('code').value = code; $('code').select(); put($('codemsg'), 'This browser would not copy it. Select the text and copy it yourself.'); } };
      $('again-film').onclick = () => { sheet.close(); closePlot(); lookAway(); frozen = true; document.body.classList.add('film'); title(0, () => { frozen = false; document.body.classList.remove('film'); last = performance.now(); ui(); }); Sound.score(0, true); };
      $('bring').onclick = () => { $('bringbox').hidden = !$('bringbox').hidden; if (!$('bringbox').hidden) $('code').focus(); };
      let sure = false; $('code').oninput = () => { sure = false; put($('paste'), 'Play this game'); };
      $('paste').onclick = () => { let d = null, late = false; try { const x = JSON.parse(atob($('code').value.trim())); late = isNewer(x); d = L.restore(x); } catch {} if (!d || late) { put($('codemsg'), late ? 'That game is from a newer version. Nothing changed.' : 'That does not look like a copied game. Nothing changed.'); return; } if (!sure) { sure = true; put($('paste'), 'Replace the game here?'); put($('codemsg'), `The copied game has earned ${fmt(d.earned)} and has ${many(d.tro.length, 'trophy').replace('trophys', 'trophies')}. The one here has earned ${fmt(S.earned)}.`); return; } wiped = true; try { localStorage.setItem(KEY, JSON.stringify(d)); location.reload(); } catch { wiped = false; put($('codemsg'), 'This browser is blocking storage, so the game could not be loaded.'); } };
      const b = $('wipe'); let t = 0; const go = () => { wiped = true; try { for (const k of [KEY, SPARE, KEY + '-before-3', KEY + '-before-5']) localStorage.removeItem(k); } catch {} location.reload(); }, down = () => { if (t) return; b.classList.add('on'); put($('wipet'), 'Keep holding. Let go to keep your game.'); t = setTimeout(go, 2000); }, up = () => { clearTimeout(t); t = 0; b.classList.remove('on'); if (!wiped && $('wipet')) put($('wipet'), 'Clears everything on this device, cars and trophies too.'); };
      b.onpointerdown = down; b.onpointerup = b.onpointerleave = b.onpointercancel = b.onblur = up; b.oncontextmenu = e => e.preventDefault(); b.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); down(); } }; b.onkeyup = up;
    },
  },
};
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// What a quiet practice drive of the coming cup says. Asked at most every two seconds, because the driver changes with every run.
let guess = '', guessAt = -1e9; function outlook() { if (performance.now() - guessAt > 2000) { guessAt = performance.now(); const gap = game.forecast(); guess = gap === null ? 'In a practice drive it did not finish. Let it learn a little more.' : gap <= 0 ? 'In a practice drive it won.' : `In a practice drive it was ${gap.toFixed(1)} seconds behind. ${gap < 1.5 ? 'A good boost could win it.' : 'More runs would help.'}`; } return guess; }
const badges = () => { const need = L.cupNeed(S), own = S.cars.includes(L.CARS[S.world + 1].id); return { map: S.seen.map && need.ok && !own, garage: S.seen.garage && !S.seen.vgarage, album: S.seen.album && !S.seen.valbum, trophies: S.seen.trophies && !S.seen.vtrophies, rebirth: S.seen.rebirth && !S.seen.vrebirth }; };
let frozen = false; // a short film is playing, so the road waits
function reborn(n) { // the sky turns lilac, the plots shrink back, and the stars wait to be spent
  save(); Sound.play('rebirth'); shown = 0; sheet.close(); closePlot(); const f = document.createElement('div'); f.id = 'fade'; document.body.append(f); shout(`+${many(n, 'star')}`, 'A new life begins', 2600); setTimeout(() => f.remove(), 2600); setTimeout(() => Scene.fireworks(8), 1200); setTimeout(() => { if (!game.race && !page && !stopped && !$('ask').open) { S.seen.vrebirth = 1; pick = 'fame'; open('tree'); } }, calm ? 600 : 3200); ui();
}
function film(title, then) { // every remembered drive of this road starts again, together
  const end = () => { frozen = false; document.body.classList.remove('film'); $('endfilm').hidden = true; last = performance.now(); then?.(); ui(); }; closePlot(); lookAway(); frozen = true; document.body.classList.add('film'); $('endfilm').hidden = false; if (!Scene.replay({ title, onEnd: end })) end();
}
$('endfilm').onclick = () => Scene.skip();
function goTo(w) { // the table comes into view, and another island stands on it
  if (w === S.world || w > S.top) return; closePlot(); lookAway(); frozen = true; document.body.classList.add('film'); Scene.view('table'); setTimeout(() => { game.travel(w); hear(); save(); setTimeout(() => { Scene.view('home'); frozen = false; document.body.classList.remove('film'); ui(); }, calm ? 100 : 1500); }, calm ? 50 : 1300);
}

// ---------- Races ----------
let raceClock = 0, raceFast = false, raceDone = false, beep = 9;
const youOf = R => R.cars.find(e => e.you);
function practise() { if (!game.practise()) { Sound.play('no'); return; } Sound.play('go'); if (!S.seen.practise) { S.seen.practise = 1; toast('target', L.lv(S, 'rewind') ? 'Rewind is on' : 'Practising the hard spot', L.lv(S, 'rewind') ? 'For two runs, every wreck tries again from just before the crash.' : 'For the next runs, everybody starts just before it.'); } ui(); }
$('drill').onclick = practise;
function race(day) { if (!(day === 'show' ? game.startShow() : game.startRace(day))) return; lookAway(); $('push').hidden = !!game.race.show; if (sheet.open) sheet.close(); closePlot(); save(); document.body.classList.add('racing'); fly = null; nextFly = Math.max(nextFly, 12); $('balloon').hidden = true; $('racebar').hidden = false; $('lights').hidden = false; raceClock = calm ? -1 : -2.4; raceFast = raceDone = false; beep = 9; ui(); $('push').focus({ preventScroll: true }); }
$('push').onclick = () => { if (raceClock >= 0 && game.push()) { Sound.play('boost'); const c = youOf(game.race).car; if (!calm) Scene.burst(c.x, c.y, 'star'); } }; $('skip').onclick = () => { raceFast = true; };
function leaveRace() { game.endRace(); document.body.classList.remove('racing'); $('racebar').hidden = true; if (S.away) { const n = game.collectAway(); toast('moon', `+${fmt(n)} coins`, 'Earned while you were away.'); } }
function showResult(R) { // how far each copy got
  const whole = R.track.N * L.RACE_LAPS, far = e => `${Math.min(99, Math.max(0, Math.round(e.car.top / whole * 100)))}% of the way`; Sound.play('finish');
  ask(`<h1 id="ah">Then and now</h1><ol>${R.order.map(e => `<li class="${e.you ? 'you' : ''}"><span>${e.name}</span><span style="flex:none;text-align:right">${e.finish ? clock(e.finish) : far(e)}<br><small>${e.crashes ? many(e.crashes, 'crash').replace('crashs', 'crashes') : 'No crashes'}</small></span></li>`).join('')}</ol><p>${R.order[0].you ? 'Same car, same road. Only the learning is different.' : 'An older self was quicker this time. It happens: every road is new to all of them.'}</p><button class="go" data-close autofocus>Back to the road</button>`);
  $('ask').addEventListener('close', () => { if (stopped) return; leaveRace(); ui(); }, { once: true });
}
function result() {
  const R = game.race; if (!R) return; if (R.show) { showResult(R); return; } if (!R.won) Sound.play('lose'); save(); const C = R.car && L.CARS.find(c => c.id === R.car), names = ['', 'first', 'second', 'third', 'last'];
  ask(`<h1 id="ah">${R.won ? 'You won!' : `You came ${names[R.place]}`}</h1><ol>${R.order.map((e, i) => `<li class="${e.you ? 'you' : ''}"><b>${i + 1}</b><span>${e.name}</span><span style="flex:none">${e.finish ? clock(e.finish) : 'Still driving'}</span></li>`).join('')}</ol>${R.prize ? `<div class="big">+${fmt(R.prize)}</div>` : ''}${R.star ? `<p style="margin:2px">and ${many(R.star, 'star')}</p>` : ''}${C ? `<canvas id="won"></canvas><p style="margin-top:0"><b style="color:var(--ink)">New car: ${C.name}</b></p>` : R.won ? '<p></p>' : `<p>${R.crashes ? `Your driver went off the road ${R.crashes === 1 ? 'once' : R.crashes + ' times'}. A few more runs will help.` : 'A clean drive, but a little too slow. Boost on the straights.'}${R.day ? '' : ' The rivals slow down a little each time you lose.'}</p>`}<div class="row">${R.won ? '' : '<button class="soft" data-re>Race again</button>'}<button class="go" data-close autofocus>${R.opens ? `Go to the ${L.WORLDS[R.opens].name}` : 'Back to the road'}</button></div>`);
  if (C) Scene.portrait($('won'), C.id); const d = $('ask'), again = d.querySelector('[data-re]'); let re = false; if (again) again.onclick = () => { re = true; d.close(); };
  d.addEventListener('close', () => { if (stopped) return; const { day, opens } = R; leaveRace(); if (C) game.drive(C.id); if (re) { race(day); return; } if (opens) goTo(opens); save(); ui(); }, { once: true });
}

// ---------- Balloons ----------
let fly = null, nextFly = 45; const ballast = () => 50 + Math.random() * 50;
function drift(dt) { if (!live || !S.seen.goal) return; if (!fly) { nextFly -= dt; if (nextFly > 0) return; fly = { x: -80, y: innerHeight * (.2 + Math.random() * .25), t: 0 }; $('balloon').hidden = false; } fly.t += dt; fly.x += (calm ? 34 : 44) * dt * Math.max(1, innerWidth / 900); const y = fly.y + (calm ? 0 : Math.sin(fly.t * 1.4) * 16); $('balloon').style.transform = `translate(${fly.x}px,${y}px)`; if (fly.x > innerWidth + 20) { fly = null; $('balloon').hidden = true; nextFly = ballast(); } }
$('balloon').onclick = () => { if (!fly) return; fly = null; $('balloon').hidden = true; nextFly = ballast(); const b = game.balloon(); Sound.play('balloon'); if (b.kind === 'cash') toast('coin', `+${fmt(b.n)} coins`, 'A gift from a fan.'); else if (b.kind === 'ideas') toast('idea', `+${many(b.n, 'idea')}`, 'Somebody had a good thought.'); else if (b.kind === 'rush') toast('ticket', 'Triple pay', `Everything pays three times as much for ${b.n} seconds.`); else toast('speed', 'Double speed', `The road runs twice as fast for ${b.n} seconds.`); save(); ui(); };

// ---------- Goals ----------
$('goal').onclick = () => { const g = game.goal(); if (!g) { hint(); return; } Sound.play('coins'); toast('check', 'Goal reached', `+${fmt(g.n)} coins${g.ideas ? `, +${many(g.ideas, 'idea')}` : ''}`); if (!calm) kick($('goal'), 'pop'); save(); ui(); };
let nudge = null; function hint() { // a goal that is not done yet shows where to look
  const t = L.goalOf(S).text, near = (e, text) => { if (!e || e.hidden) return; const b = e.getBoundingClientRect(); nudge = { at: () => [b.left + b.width / 2, b.top - 14, b.bottom + 14], text, until: performance.now() + 4000 }; }, node = k => { if (!S.seen.tree) return; pick = L.seen(S, k) ? k : L.TREE[k].p; open('tree'); }, plot = i => { sel = i; picking = !S.plots[i] || false; showPlot(); }, empty = S.plots.findIndex((p, i) => !p && i < openTo());
  if (/cup/.test(t)) S.seen.map ? open('map') : near($('run'), 'First your cars must pass driving tests.'); else if (/Rebirth/.test(t)) S.seen.rebirth ? open('rebirth') : toast('star', 'Not yet', 'The first star needs about 50T coins earned.');
  else if (/ticket price/.test(t)) near(docks.find(d => d.dataset.k === 'tickets' && !d.hidden), 'Raise the ticket price here.') || (pick = 'tickets'); else if (/frenzy/.test(t)) L.lv(S, 'frenzy') ? near($('cheer'), 'Hold until the ring is full. Then tap it.') : node('frenzy'); else if (/Cheer/.test(t)) near($('cheer'), 'Hold to cheer.'); else if (/cars on/.test(t)) node('cars');
  else if (/Practice/.test(t)) node('exam'); else if (/[Oo]pen/.test(t)) plot(Math.min(openTo(), 11)); else if (/skill|hazard|rain/i.test(t)) open('road'); else if (/pair/.test(t)) S.seen.album ? open('album') : empty >= 0 ? plot(empty) : node('stand'); else if (/balloon/.test(t)) toast('balloon', 'Watch the sky', 'A balloon drifts past now and then. Tap it.');
  else if (/Finish/.test(t)) toast('flag', 'They get there by themselves', 'Every run the next class copies the best drivers.'); else plot(empty >= 0 ? empty : S.plots.reduce((a, p, i) => p && p.l > S.plots[a].l ? i : a, 0));
}

// ---------- One new thing at a time ----------
const midOf = e => () => { if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return b.width ? [b.left + b.width / 2, b.top - 14, b.bottom + 14] : null; }, plotAt = j => () => { const a = Scene.at(j); return [a.x, a.y - 30]; }, menuB = document.querySelector('[data-open=menu]'), treeB = document.querySelector('[data-open=tree]');
const dockOf = k => () => midOf(docks.find(d => d.dataset.k === k && !d.hidden))(), leadAt = () => { if (!leader || !leader.alive) return null; const p = Scene.screen(leader.x, leader.y); return [p.x, p.y - 30]; };
const STEPS = [ // key, when it can come, what is said, where that points, when it is understood. The last field: a hint about something the player just bought, so it need not wait
  ['gate', () => S.gen > 0 || S.play > 8, 'Tap here. Put a gate beside the road.', plotAt(0), () => built() > 0],
  ['tickets', () => built() && (S.coins >= L.cost(S, 'tickets') || L.lv(S, 'tickets') > 0), 'Raise the ticket price. Every stop pays more.', dockOf('tickets'), () => L.lv(S, 'tickets') > 0],
  ['tree', () => S.allPassed > 0, 'You have ideas! Spend them here on what they learn next.', midOf(treeB), () => S.seen.vtree, 1],
  ['inside', () => S.gen >= 2 && L.lv(S, 'tickets') > 0, 'Tap a car to look inside its head.', leadAt, () => S.seen.looked],
  ['pin2', () => L.lv(S, 'crowd') > 0 || S.coins >= L.cost(S, 'crowd') * .7 && L.lv(S, 'tickets') > 0, 'Fans pay for every full lap.', dockOf('crowd'), () => L.lv(S, 'crowd') > 0],
    ['cheer', () => L.lv(S, 'tickets') > 1 && S.play > 100, 'Hold to cheer. A fuller ring makes everything pay more.', midOf($('cheer')), () => S.cheers > 6],
  ['pin3', () => L.lv(S, 'cars') > 0 || L.lv(S, 'tickets') > 0 && S.coins >= L.cost(S, 'cars') * .7, 'More cars on the road learn faster and pay more.', dockOf('cars'), () => L.lv(S, 'cars') > 0],
  ['road', () => Object.keys(S.haz).length > 0, 'Tap here to set the road.', midOf($('run')), () => S.seen.vroad],
  ['goal', () => S.seen.tree && S.play > 200, 'A goal gives you something to aim for.', midOf($('goal')), () => S.goal > 0],
  ['album', () => S.found.length > 0 || new Set(S.plots.filter(Boolean).map(p => p.k)).size > 2, 'The street album keeps every pair you find.', midOf(menuB), () => S.seen.valbum],
  ['trophies', () => S.tro.length > 1, 'Your trophies are in the menu.', midOf(menuB), () => S.seen.vtrophies],
  ['map', () => (S.haz.rain && S.haz.rain.l >= 3) || S.top > 0, 'The map is open. A cup is waiting for you.', midOf(menuB), () => S.seen.vmap],
  ['garage', () => S.cars.length > 1, 'You can change the look of your cars.', midOf(menuB), () => S.seen.vgarage],
  ['rebirth', () => L.starGain(S) > 0 || S.rebirths > 0, 'You can begin again with stars.', midOf(menuB), () => S.seen.vrebirth],
  ['teach', () => L.lv(S, 'teach') > 0, 'Tap a good car, then teach the class.', leadAt, () => S.seen.taught, 1],
  ['flag', () => !$('drill').hidden && !$('drill').disabled, 'Many crash in one place. Let them practise it.', midOf($('drill')), () => S.seen.practise, 1],
  ['full', () => L.lv(S, 'frenzy') > 0 && game.thrill >= 1 && !game.frenzy, 'The ring is full. Tap it!', midOf($('cheer')), () => S.frenzies > 0, 1],
];
let bubble = null, cameAt = -99, shown = S.coins, live = !!loaded.s && (S.gen > 0 || built() > 0);
function reveal(all) { // all: a returning player keeps everything that was reached
  if (!live) return; for (const [k, when, text, at, known, quick] of STEPS) { if (all && S.allPassed && ['gate', 'inside', 'tree', 'cheer'].includes(k)) S.seen[k] = 1; if (S.seen[k] || !when()) continue; if (all) { S.seen[k] = 1; continue; } if (bubble && !bubble.known() || (!quick && S.play - cameAt < 45)) continue; S.seen[k] = 1; if (!quick) cameAt = S.play; bubble = { text, at, known, until: k === 'gate' || k === 'tickets' ? 1e12 : S.play + (k === 'inside' ? 40 : 16) }; if (k === 'goal') for (let g; (g = L.goalOf(S)).i < 4 && g.at >= g.target;) game.goal(); const e = { cheer: $('cheer'), goal: $('goal'), tree: treeB }[k]; if (e && !calm) kick(e, 'pop', 700); break; }
}
function coach() { // one bubble, pointing at the thing itself
  const c = $('coach'); if (nudge && performance.now() > nudge.until) nudge = null; if (bubble && (bubble.known() || S.play > bubble.until)) bubble = null;
  let at = null, text = ''; const b = nudge || bubble; if (live && !game.race && !page && sel < 0 && !frozen && !watching && !$('ask').open && $('tip').hidden) { if (b) { at = b.at(); text = b.text; } else if (!S.seen.gate) { const p = leadAt(); if (p) { at = [innerWidth / 2, innerHeight - 40]; text = 'Nobody taught them how to drive. Watch.'; } } }
  document.body.classList.toggle('hinting', !!at && at[1] > innerHeight - 170); c.hidden = !at; if (!at) return; put(c, text); const w = c.offsetWidth / 2 + 8, h = c.offsetHeight, below = at[1] - h < 8 && at[2]; c.classList.toggle('below', !!below); const x = L.clamp(at[0], w, innerWidth - w); c.style.left = x + 'px'; c.style.setProperty('--ax', L.clamp(at[0] - x, 24 - w, w - 24) + 'px'); c.style.top = (below ? at[2] + h : Math.max(h + 8, at[1])) + 'px';
}

// ---------- The run card: only what was measured ----------
let roadLog = null, story = ''; const MARKS = ['passed the first bend', 'drove half a lap', 'drove a whole lap', 'finished the run'];
function report(cars, t, e) {
  const all = cars.filter(c => !c.twin && !c.ghost && !c.retry); if (!all.length) return; if (all[0].base) { const at = game.drill ? game.drill.at : null, D = at === null ? 14 : (at - (t.start + all[0].base) % t.N + t.N) % t.N, n = all.filter(c => c.top > D + 6).length; story = `Practice: ${n} of ${all.length} got past the hard spot.`; return; }
  if (!roadLog || roadLog.t !== t) { let i = 6; while (i < t.N / 2 && Math.abs(t.curv[(t.start + i) % t.N]) < .009) i++; while (i < t.N / 2 && Math.abs(t.curv[(t.start + i) % t.N]) >= .009) i++; roadLog = { t, first: null, at: [i, Math.max(i + 1, t.N / 2), t.N] }; }
  const got = [...roadLog.at.map(x => all.filter(c => c.top >= x).length), all.filter(c => c.done).length]; let m = 0; for (let k = 1; k < 4; k++) if (got[k]) m = k; const F = roadLog.first, none = n => n ? String(n) : 'none'; story = `Last run, ${none(got[m])} of ${all.length} ${MARKS[m]}.${F && F.got[m] !== got[m] ? ` In run ${F.gen}: ${none(F.got[m])}.` : ''}`; if (!F) roadLog.first = { gen: e.gen, got };
}
function ui() { // everything outside the scene, a few times a second
  reveal(); const R = game.race; for (const [e, k] of [[$('purse'), 'gate'], [$('dock'), 'tickets'], [$('cheer'), 'cheer'], [$('goal'), 'goal'], [treeB, 'tree']]) e.hidden = !S.seen[k] || !live; menuB.hidden = !S.seen.gate; { const only = !['map', 'album', 'garage', 'trophies', 'rebirth'].some(k => S.seen[k]); menuB.classList.toggle('only', only); put(menuB.querySelector('span'), only ? 'Settings' : 'Menu'); htm(menuB.querySelector('i'), icon(only ? 'gear' : 'menu')); menuB.dataset.open = only ? 'settings' : 'menu'; } $('run').hidden = !live || !S.gen; $('idea').hidden = !S.allIdeas; $('star').hidden = !starsOn();
  put($('rate'), `${fmt(S.rate)} a second`); const fx = []; if (S.rush > 0) fx.push(`Triple pay, ${Math.ceil(S.rush)} s`); if (S.turbo > 0) fx.push(`Double speed, ${Math.ceil(S.turbo)} s`); if (game.frenzy > 0) fx.push(`Frenzy ×${L.frenzyPay(S)}, ${Math.ceil(game.frenzy)} s`); htm($('fx'), fx.map(x => `<span>${x}</span>`).join('')); document.body.classList.toggle('dark', Scene.tint(R ? R.world : S.world).dark);
  put($('idea').querySelector('b'), fmt(Math.floor(S.ideas))); put($('star').querySelector('b'), fmt(S.star));
  const P = pins(); docks.forEach((b, i) => { const k = P[i]; b.hidden = !k; if (!k) return; b.dataset.k = k; const c = L.cost(S, k), l = L.lv(S, k), can = S.coins >= c; b.classList.toggle('can', can); htm(b.firstChild, icon(NODEART[k] || k)); put(b.querySelector('.lv'), l); put(b.querySelector('.nm'), SHORT[k]); put(b.querySelector('.ct span'), fmt(c)); b.querySelector('.ct').style.setProperty('--p', nearly(S.coins, c)); b.setAttribute('aria-label', `${L.TREE[k].n}, level ${l}. Costs ${fmt(c)} coins${can ? '' : ', not enough yet'}`); });
  const g = L.goalOf(S), done = g.at >= g.target; put($('goal').querySelector('b'), g.text); put($('goal').querySelector('small'), done ? 'Done! Tap for your reward' : g.target > 1 ? `Goal, ${fmt(g.at)} of ${fmt(g.target)}` : 'Goal'); if ($('goal').classList.toggle('done', done) !== ui.done) { ui.done = done; $('goal').querySelector('.ring').innerHTML = icon(done ? 'gift' : 'flag'); } $('goal').querySelector('.ring').style.setProperty('--p', g.at / g.target * 100);
  if (S.gen) { const run = $('run'), D = game.drill, h = S.hist[S.hist.length - 1]; put(run.querySelector('b'), `Run ${fmt(S.gen + 1)}${!S.trackGen && S.allPassed ? ', new road' : D ? ', practice' : ''}`); put(run.querySelector('small'), story || (h ? `Last run, ${h.done || 'none'} of ${h.n} finished.` : S.allPassed ? 'Same driver, new road.' : 'They start from the line one by one.')); const whole = L.laps(S) * game.track.N; run.querySelector('.bar u').style.left = L.clamp(S.bestTop / whole * 100, 0, 99) + '%'; run.querySelector('.bar u').hidden = !S.bestTop;
    htm(run.querySelector('.hz'), L.onNow(S).map((k, _, all) => { const b = game.bar(k); return `<span><i>${icon(k)}</i>${all.length < 3 ? L.HAZ[k].n + ' ' : ''}${S.haz[k].l}<em style="--p:${Math.round(b.n ? b.p * 100 : 0)}"></em></span>`; }).join('')); run.setAttribute('aria-label', `Run ${S.gen + 1}. ${story} Set the road`); }
  const own = L.lv(S, 'hard'), rew = L.lv(S, 'rewind'), D = game.drill, h = own && !R ? game.hot() : null; $('drill').hidden = !own || (!h && !D && !game.rewOn && !(rew && game.cool > 0)); if (!$('drill').hidden) { htm($('drill').firstChild, icon(rew ? 'rewind' : 'target')); put($('drill').querySelector('.nm'), rew ? 'Rewind' : 'Practise'); put($('drill').querySelector('.ct'), D ? many(D.left + 1, 'run') : game.rewOn ? 'On' : rew && game.cool > 0 ? `${Math.ceil(game.cool)} s` : 'Start'); $('drill').disabled = !!D || (rew && game.cool > 0); $('drill').setAttribute('aria-label', rew ? 'Rewind: wrecks try again' : 'Practise the hard spot'); } spot = D ? posOf(D.at) : h;
  const near = Object.keys(L.TREE).filter(k => L.TREE[k].b !== 'I' && nodeState(k) && nodeState(k) !== 'what' && affordable(k)).length; near ? treeB.dataset.badge = near > 9 ? '9+' : near : delete treeB.dataset.badge; Object.values(badges()).some(Boolean) ? menuB.dataset.badge = '!' : delete menuB.dataset.badge;
  tickLots(); tickPlot(); tickCar(); if (page) PAGES[page].tick?.(); coach();
  const full = game.thrill >= 1 && L.lv(S, 'frenzy') && !game.frenzy; document.body.classList.toggle('frenzy', game.frenzy > 0 && !R); htm($('cheer').querySelector('i'), icon(game.frenzy > 0 || full ? 'flame' : 'cheer')); put($('cheer').querySelector('b'), game.frenzy > 0 ? `Frenzy ${Math.ceil(game.frenzy)}` : full ? 'Tap!' : game.rest > 0 ? `Rest ${Math.ceil(game.rest)}` : 'Cheer'); $('cheer').classList.toggle('full', !!full); $('cheer').classList.toggle('rest', !game.frenzy && !full && game.rest > 0); $('cheer').setAttribute('aria-label', full ? 'Start the frenzy' : 'Cheer');
  if (R) { const o = [...R.cars].sort((a, b) => (a.finish || 1e9) - (b.finish || 1e9) || b.car.prog - a.car.prog), i = o.findIndex(e => e.you); if (R.show) o.sort((a, b) => (a.finish || 1e9) - (b.finish || 1e9) || b.car.top - a.car.top); put($('place').querySelector('b'), ['1st', '2nd', '3rd', '4th'][i]); put($('place').querySelector('small'), `Lap ${Math.min(L.RACE_LAPS, youOf(R).car.lap + 1)} of ${L.RACE_LAPS}`); htm($('order'), o.map((e, i) => `<li class="${e.you ? 'you' : ''}">${i + 1}. ${e.name}</li>`).join('')); [...document.querySelectorAll('.pips i')].forEach((e, i) => e.classList.toggle('on', R.push > i * .25 + .01)); $('push').disabled = R.push < .25; $('skip').disabled = raceFast; }
}
let spot = null; const posOf = i => ({ x: game.track.px[i], y: game.track.py[i] });

// ---------- The main loop ----------
const FASTEST = 8; // beyond this the cars would only flicker, so extra speed is paid out instead
let last = 0, acc = 0, uiAt = 0, saveAt = 0, leader = null, sumPay = new Map(), payAt = 0, softThrill = 0, newHaz = '', cls = null, clsOn = null;
const kinds = ['Mabel', 'Otto', 'Priya', 'lead'];
function remember(cars) { for (const c of cars) { c.ox = c.x; c.oy = c.y; c.oa = c.a; } }
function hear() { // what the simulation reports
  for (const e of game.events) {
    if (e.type === 'pay') { const k = Math.round(e.x / 70) + ':' + Math.round(e.y / 70), o = sumPay.get(k), mine = leader && leader.chain >= .1 && Math.hypot(e.x - leader.x, e.y - leader.y) < 45; if (o) { o.n += e.n; o.big = o.big || e.big; o.skill = o.skill || e.skill; o.mine = o.mine || mine; } else sumPay.set(k, { ...e, mine }); }
    else if (e.type === 'stop') { Scene.stop(e.j); if (page === '' && Math.random() < .25) Sound.play('cash'); }
    else if (e.type === 'run') { if (cls) report(cls, clsOn, e); if (e.passedBest && !S.isPassed) S.seen.better = 1; }
    else if (e.type === 'saved' && !calm) Scene.burst(e.x, e.y, 'saved'); else if (e.type === 'off') { Sound.play('crash'); if (!calm) Scene.burst(e.x, e.y, 'crash'); }
    else if (e.type === 'spill' || e.type === 'pick') { if (!calm && !page) Scene.burst(e.x, e.y, 'coin'); }
    else if (e.type === 'record') { if (!page && !calm) { Scene.pop(e.x, e.y, 'New best', true); Scene.burst(e.x, e.y, 'saved'); } }
    else if (e.type === 'pass') { Sound.play('finish'); if (!calm && !page) Scene.burst(e.x, e.y, 'line'); if (e.first) firstFinish = 1; else if (!page && !watching) Scene.pop(e.x, e.y, 'Finished!', true); save(); }
    else if (e.type === 'newhaz') newHaz = e.id;
    else if (e.type === 'track') { if (sel >= 0) setTimeout(putPlot, 60); story = S.allPassed && !e.easier ? 'Same driver, new road.' : ''; if (e.easier) toast('road', 'They were stuck, so here is another road', 'They keep everything they learned.'); if (newHaz && !frozen) { shout(`${L.HAZ[newHaz].n} arrives`, L.HAZ[newHaz].d, 3600); Sound.play('build'); newHaz = ''; } }
    else if (e.type === 'world') { const w = L.WORLDS[e.w]; shout(w.name, w.note, 2600); if (newHaz) { shout(`${L.HAZ[newHaz].n} arrives`, L.HAZ[newHaz].d, 3200); newHaz = ''; } }
    else if (e.type === 'hazard') { Sound.play('trophy'); shout(`${L.HAZ[e.id].n}, level ${e.l}`, `They passed the driving test. +${many(Math.round(e.ideas), 'idea')}`, 2600); Scene.fireworks(6); save(); }
    else if (e.type === 'react') { Sound.play('trophy'); const q = L.REACT[e.id]; shout(`${q.n}!`, q.d, 2800); const i = game.stopAt(e.j); if (!calm) Scene.burst(game.track.px[i], game.track.py[i], 'star'); save(); }
    else if (e.type === 'skill') { Sound.play('trophy'); toast(SKILLART[e.id], `They discovered a skill: ${L.SKILLS[e.id].n.toLowerCase()}`, L.SKILLS[e.id].d.split('. Equipped')[0]); }
    else if (e.type === 'rank') toast(SKILLART[e.id], `${L.SKILLS[e.id].n} reached rank ${e.rank}`, `+${many(Math.round(e.n), 'idea')}`);
    else if (e.type === 'home') toast('moon', 'They did their homework', `${fmt(e.n)} hidden practice drives while you were away.`);
    else if (e.type === 'wall') { if (!page) { Scene.pop(e.x, e.y, `The wall: +${fmt(e.n)}`, true); Scene.burst(e.x, e.y, 'star'); } Sound.play('coins'); }
    else if (e.type === 'frenzy') { Sound.play('frenzy'); shout('Frenzy!', `Everything pays ×${L.frenzyPay(S)}`, 1600); }
    else if (e.type === 'star') { Sound.play('trophy'); const i = game.stopAt(e.i); if (!calm) Scene.burst(game.track.px[i], game.track.py[i], 'star'); }
    else if (e.type === 'trophy') { if (S.play > 60) { Sound.play('trophy'); toast('cup', `Trophy: ${e.name}`, `${e.goal}. All pay +3%.`); } save(); }
  }
  game.events.length = 0;
}
let firstFinish = 0; // 1: the first car just finished, so the film of how it learned comes next
function pads() { const w = innerWidth, h = innerHeight; if (frozen) return [90, 20, 80, 20]; if (game.race) return w < 760 ? [40, 10, 110, 10] : [40, 40, 110, 40]; if (!live) return w < 760 ? [30, 14, 270, 14] : [40, 60, 290, 60]; if (watching) return w < 760 ? [0, 0, 390, 0] : [0, h < 560 ? 340 : 446, 0, 0]; const run = w < 760 && S.gen ? 84 : 0, dock = S.seen.tickets ? 104 : 20; return w < 760 ? [96, 8, dock + run + 16, 8] : h < 560 ? [60, 40, 66, 60] : [S.gen ? 112 : 74, 60, S.seen.tickets ? 128 : 60, w > 1200 ? 110 : 60]; }
const grid = (t, n) => { const i = (t.start - 2 - n * 2 + t.N * 2) % t.N, a = t.ang[i], o = n % 2 ? 9 : -9; return { x: t.px[i] - Math.sin(a) * o, y: t.py[i] + Math.cos(a) * o, a, i, ox: undefined }; }; // how the cars wait on the first screen
function queue(t, c) { // cars that still wait roll up to the line from behind, in two rows
  const at = (t.start + c.base) % t.N, k = c.wait * 7.5, f = Math.floor(k), i = (at - f - 1 + t.N * 2) % t.N, j = (i + 1) % t.N, u = 1 - (k - f), a = t.ang[j], o = (c.side0 ??= Math.round(c.wait / .2) % 2 ? 9 : -9) * Math.min(1, c.wait / .5); return { x: t.px[i] + (t.px[j] - t.px[i]) * u - Math.sin(a) * o, y: t.py[i] + (t.py[j] - t.py[i]) * u + Math.cos(a) * o, a };
}
function scene(dt, now) {
  const R = game.race, t = R ? R.track : game.track, cars = R ? R.cars.map((e, i) => ({ car: e.car, kind: R.show ? kinds[e.you ? 3 : i] : kinds[i], label: R.show ? e.name : '', wait: e.wait > 0 })) : [];
  if (R) leader = youOf(R).car; else {
    const ok = leader && leader.alive && game.cars.includes(leader); let top = null; for (const c of game.cars) if (c.alive && !(c.wait > 0) && (!top || c.top > top.top)) top = c; if (!ok || (top && top.top > leader.top + 5)) leader = top || game.cars[0]; if (watching) leader = watching;
    for (const c of game.cars) cars.push({ side: c === leader || !live || c.wait > 0 ? 0 : (cars.length * 37 % 7 - 3) * 2, car: live ? c.wait > 0 && c.n === 0 && !c.twin && !c.retry && !calm ? waiting(t, c) : c : { ...c, ...grid(t, cars.length) }, kind: !c.alive && !c.done ? 'ghost' : c === leader ? 'lead' : c.gold ? 'gold' : 'learner' + cars.length % 4 });
  }
  softThrill += ((game.frenzy > 0 ? 1 : game.thrill) - softThrill) * Math.min(1, dt * 4); $('cheer').style.setProperty('--t', Math.round((game.frenzy > 0 ? Math.min(1, game.frenzy / L.frenzyTime(S)) : game.thrill) * 100)); if (S.gen && !R) { const w = L.laps(S) * t.N, c = watching || leader; $('run').querySelector('.bar i').style.width = L.clamp((c ? c.top : 0) / w * 100, 0, 100) + '%'; }
  const time = Math.max(0, (R ? R.time : game.t) - (1 - L.clamp(acc, 0, 1)) * L.DT), far = R || !live || S.isPassed ? 0 : S.bestTop; Scene.color(R ? 1 : .6 + .4 * Math.min(1, built() / 5));
  Scene.draw({ track: t, world: R ? R.world : S.world, time, cars, lead: leader, mix: L.clamp(acc, 0, 1), dt, now, calm, follow: pref.follow && live, pad: pads(), race: !!R, skin: S.car, thrill: softThrill, frenzy: game.frenzy > 0, fans: live && built() ? 14 + 36 * Math.log10(1 + L.lv(S, 'crowd') * 3) + built() * 6 : 0, learn: R || !live ? null : { marks: S.isPassed ? [] : game.crashes, run: S.gen, far: far >= L.laps(S) * t.N - 3 ? 0 : Math.round(far) % t.N, hot: $('drill').hidden ? null : spot, busy: !!game.drill }, rays: (pref.beams || watching) && !R ? game.net().rays : 0, sel: R ? -1 : sel, swap: swapping,
    plots: R ? [] : S.plots.map((p, i) => ({ i: game.stopAt(i), kind: p ? p.k : null, l: p ? p.l : 0, state: watching && !p ? 'hidden' : plotState(i) })) });
}
const still = new WeakMap(), waiting = (t, c) => { const q = queue(t, c); let o = still.get(c); if (!o) still.set(c, o = Object.create(c)); return Object.assign(o, { x: q.x, y: q.y, a: q.a, ox: undefined, oa: undefined }); }; // one stand-in for each car, so the world can recognise it
function frame(now) {
  requestAnimationFrame(frame); if (stopped) return; const gone = (now - last) / 1000, dt = Math.min(.1, gone); last = now; if (!dt) return;
  if (live) { if (gone > 60) wasAway(gone); else if (gone > 1 && !game.race) game.earn(S.calm * (gone - .1)); } const R = game.race, begin = performance.now();
  if (R) {
    if (!raceDone) { raceClock += dt; if (raceClock < 0) { const n = Math.ceil(-raceClock / .8); put($('lights'), n); if (n !== beep) { beep = n; Sound.play('light'); } } else { if (!$('lights').hidden) { $('lights').hidden = true; Sound.play('go'); } acc += dt * (raceFast ? 8 : 1.6) / L.DT; if (R.pushing > 0 && !calm) Scene.burst(youOf(R).car.x, youOf(R).car.y, 'boost'); while (acc >= 1 && !R.over) { acc--; if (acc < 1) remember(R.cars.map(e => e.car)); game.stepRace(); } if (R.over) { raceDone = true; if (R.won) { Sound.play('win'); shout('You won!', L.WORLDS[R.world].name); Scene.fireworks(8); } setTimeout(result, R.won ? 1500 : 500); } } }
  } else if (live && !frozen && !document.querySelector('#ask[open]')) {
    const v = L.trackSpeed(S, game.thrill), top = watching ? 1.5 : FASTEST, sim = Math.min(v, top) * (!watching && game.live === 1 && game.cars.length > 1 && !(leader && leader.wait > 0) ? 3 : 1); game.extra = v / Math.min(v, top); acc += dt * sim / L.DT; while (acc >= 1 && !firstFinish) { acc--; if (acc < 1) remember(game.cars); cls = game.cars; clsOn = game.track; game.step(); if (game.cars !== cls) hear(); if (performance.now() - begin > Math.max(9, dt * 400)) { const lost = Math.floor(acc); if (lost > 0) { game.pay(S.rate * lost * L.DT / sim); acc -= lost; } break; } } // a slow device drops time instead of frames
    game.tick(dt); game.think(Math.max(1.5, 5 - (performance.now() - begin) / 2)); drift(dt);
    if (firstFinish) { acc = 0; firstFinish += dt; if (firstFinish > 1.9) { firstFinish = 0; if (sheet.open) sheet.close(); film(S.gen ? 'How it learned' : 'The very first drives', () => { shout('It can drive!', `Nobody showed it how. +${many(Math.floor(S.ideas), 'idea')}`, 2600); }); } }
  }
  hear();
  if (now - payAt > 260) { payAt = now; if (!page && !frozen) [...sumPay.values()].sort((a, b) => b.n - a.n).slice(0, innerWidth < 760 ? 3 : 5).forEach((o, i) => Scene.pop(o.x, o.y, (o.skill ? L.SKILLS[o.skill].n + ' ' : '') + '+' + fmt(o.n) + (o.mine && leader ? `, chain ×${(1 + leader.chain).toFixed(1)}` : ''), !!o.big && i < 1)); sumPay.clear(); }
  shown += (S.coins - shown) * Math.min(1, dt * 12); if (Math.abs(S.coins - shown) < Math.max(1, S.coins * .002)) shown = S.coins; put($('cr'), fmt(Math.floor(shown)));
  try { scene(dt, now); } catch (e) { if (!drawBroke) { drawBroke = true; console.error(e); toast('x', 'The picture has a problem', 'Your game still runs and saves. Reload the page to fix the picture.'); } } if (now - uiAt > 150) { uiAt = now; ui(); const w = game.race ? game.race.world : S.world, on = k => !!(S.haz[k] && S.haz[k].on), c = game.race ? youOf(game.race).car : watching; Sound.mood({ world: w, heat: game.race ? 1 : game.frenzy > 0 ? 1 : game.thrill * .8, rain: on('rain') && !game.race, wind: on('wind') && !game.race, engine: c && c.alive !== false && !frozen ? Math.min(1, c.v / 230) : -1 }); } if (page === 'road') drawNet($('net'), leader); if (watching) drawNet($('carcard').querySelector('.net'), watching); if (Date.now() - saveAt > 5000 && live) { saveAt = Date.now(); save(); }
}

// ---------- Coming and going ----------
let drawBroke = false;
function wasAway(sec) { if (sec < 60) return; game.addAway(sec); if (game.race) return; const a = S.away; if (!a) return; if (a.sec < 300) { const n = game.collectAway(); toast('moon', `+${fmt(n)} coins`, 'Earned while you looked away.'); return; } save(); if (sheet.open) sheet.close(); const w = L.awayTerms(S); ask(`<h1 id="ah">Welcome back</h1><p>You were away for ${time(a.sec)}. Your cars kept driving${a.paid < a.sec - 60 ? ` for ${time(a.paid)}` : ''}, at ${Math.round(w.share * 100)}% pay.</p><div class="big">+${fmt(a.got)}</div><p></p><button class="go" data-close>Collect</button>`); $('ask').addEventListener('close', () => { if (stopped) return; if (game.collectAway()) Sound.play('coins'); save(); ui(); }, { once: true }); }
addEventListener('storage', e => { if ((e.key === KEY || e.key === null) && !stopped) halt('Crashborn is open in another tab', 'This tab has stopped, so the two cannot overwrite each other.'); });
addEventListener('pagehide', () => { if (live) save(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && live) save(); }); addEventListener('resize', () => { if (sel >= 0) setTimeout(putPlot, 60); if (page === 'tree') PAGES.tree.place(); });
addEventListener('keydown', e => {
  if (reel) { if (reel.t >= 0 && /^(Escape|Enter| )$/.test(e.key)) { e.preventDefault(); reel.skip(); } return; }
  if (e.ctrlKey || e.metaKey || e.altKey || !live || $('ask').open) return; if (game.race) { if (e.key === ' ' && document.activeElement !== $('push') && document.activeElement !== $('skip')) { e.preventDefault(); $('push').click(); } return; }
  if (frozen) { if (e.key === 'Escape') Scene.skip(); return; } if (e.key === 'Escape' && watching) { lookAway(); return; } if (e.key === 'Escape' && sel >= 0) { closePlot(); return; } if (page || /INPUT|TEXTAREA/.test(e.target.tagName)) return; const n = +e.key;
  if (n >= 1 && n <= 3 && !docks[n - 1].hidden) { const k = docks[n - 1].dataset.k; Sound.play(game.buy(k) ? 'buy' : 'no', L.lv(S, k) % 12); ui(); } else if (e.key === ' ' && e.target.tagName !== 'BUTTON' && S.seen.cheer) { e.preventDefault(); if (!e.repeat && game.fire()) return; const r = $('cheer').getBoundingClientRect(); cheer(r.left + r.width / 2, r.top, e.repeat); } else if (/^t$/i.test(e.key) && S.seen.tree) open('tree'); else if (/^r$/i.test(e.key) && S.gen) open('road'); else if (/^m$/i.test(e.key) && S.seen.gate) open('menu');
});
const tuneIn = () => { Sound.set({ on: pref.sfx, music: pref.music, vol: pref.vol / 100 }); put($('mute'), pref.sfx ? 'Sound is on' : 'Sound is off'); $('mute').setAttribute('aria-pressed', pref.sfx); };
$('mute').onclick = () => { pref.sfx = !pref.sfx; keepPref(); tuneIn(); };
document.addEventListener('click', e => { if (e.target.closest('.soft,.quiet,.x,.sw,.go,[data-side],[data-go]')) Sound.play('tap'); }, true);
// ---------- The title film ----------
let reel = null;
function title(from, then) { // returns false where it cannot be shown
  const end = () => { reel = null; $('reel').hidden = true; document.body.classList.remove('dark'); Sound.cut(.6); const v = document.createElement('div'); v.id = 'veil'; document.body.append(v); setTimeout(() => v.remove(), 1100); pref.film = true; keepPref(); then(); };
  reel = Scene.opening({ from, line: t => { const e = $('line'); e.classList.remove('in'); void e.offsetWidth; put(e, t); if (t) e.classList.add('in'); }, onEnd: end }); if (!reel) { then(); return false; }
  $('reel').hidden = from < 0; document.body.classList.toggle('dark', from < Scene.times.name); return true;
}
$('skipfilm').onclick = () => { if (reel) reel.skip(); };
$('start').onclick = () => { $('hello').hidden = true; Sound.wake(); if (reel) { $('reel').hidden = false; reel.go(); Sound.score(0, true); } else { Sound.play('go'); launch(); } };
function launch() { if (live) return; Scene.intro(() => { live = true; document.body.classList.remove('fresh'); save(); ui(); }); } // the road unrolls and the cars drop on it, then the first run starts
function begin(started) {
  unopened = false; try { sessionStorage.setItem('opened', 1); } catch {} document.body.classList.remove('cover'); const moved = S.moved === 4; if (moved) live = true; if (live) document.body.classList.remove('fresh'); else if (!started) $('hello').hidden = false;
  if (live && !moved) reveal(true); if (live) save();
  if (moved) { delete S.moved; save(); ask(`<h1 id="ah">The game has been rebuilt</h1><p>Your driver came along and still knows how to drive. Your cars and trophies came too${S.star ? `, and your old progress became ${many(S.star, 'star')}` : ''}. Everything else is new, so you build your street again from the first gate.</p><button class="go" data-close>Have a look</button>`); }
  else if (loaded.s && savedAt) { if (S.away) { const a = S.away; S.away = null; game.earn(a.got); } wasAway((Date.now() - savedAt) / 1000); }
  if (loaded.hurt) toast('book', loaded.s ? 'Your save was repaired' : 'Your save could not be read', loaded.s ? 'It was damaged, so the latest backup was used.' : 'A copy was kept. You are starting fresh.');
  ui(); requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); }); if (started && !live) launch();
}
tuneIn();
if (loaded.newer) halt('This game was played in a newer version', 'Reload the page to get it. Nothing has been changed.');
else {
  let again = false; try { again = !!sessionStorage.getItem('opened'); } catch {} // a reload goes straight back to the game
  const whole = !pref.film || !(live || S.moved === 4); // the whole film the first time, then only the name
  if (again) begin(); else document.fonts.load('900 32px Archivo').catch(() => 0).then(() => { unopened = true; if (whole) { document.body.classList.add('cover'); $('hello').hidden = false; } if (title(whole ? -1 : Scene.times.name, () => begin(whole && !!pref.film)) && !whole) Sound.score(Scene.times.name); });
}

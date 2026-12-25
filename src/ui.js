// Screens, input and the main loop. The simulation is in engine.js, the drawing of the track in world/.
'use strict';
const L = LD, $ = id => document.getElementById(id), fmt = L.short, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = t => String(t).replace(/[&<>"]/g, c => '&#' + c.charCodeAt() + ';'), many = (n, w) => `${fmt(n)} ${w}${n === 1 ? '' : 's'}`;
const put = (el, t) => { t = String(t); if (el.textContent !== t) el.textContent = t; }, kick = (el, c, ms = 600) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); setTimeout(() => el.classList.remove(c), ms); };
const htm = (el, t) => { if (el._html !== t) el.innerHTML = el._html = t; };
const time = s => s < 60 ? Math.round(s) + ' sec' : s < 3600 ? Math.round(s / 60) + ' min' : +(s / 3600).toFixed(1) + ' hours', clock = t => t ? `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}` : '–';

// ---------- Icons: 24 by 24, drawn with one stroke ----------
const ART = {
  coin: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9.2A3.6 3.6 0 1 0 14.5 14.8"/>', data: '<path d="M4 6c0-4 16-4 16 0v12c0 4-16 4-16 0zM4 6c0 4 16 4 16 0M4 12c0 4 16 4 16 0"/>', star: '<path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.3 7.6 14 3 9.6l6.3-.8z"/>',
  gear: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>', tree: '<circle cx="12" cy="5" r="2.6"/><circle cx="5" cy="18" r="2.6"/><circle cx="19" cy="18" r="2.6"/><path d="M12 8v4M12 12c-4 0-7 0-7 3.400M12 12c4 0 7 0 7 3.400"/>', map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
  car: '<path d="M4 16v-4l2.500-5h9l3.500 4.500 2 1V16zM5 11.500h13"/><circle cx="8" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>', brain: '<path d="M12 5a3 3 0 0 0-5.500 1A3.500 3.500 0 0 0 4 12a3.500 3.500 0 0 0 3 5.500A3 3 0 0 0 12 19zM12 5a3 3 0 0 1 5.500 1A3.500 3.500 0 0 1 20 12a3.500 3.500 0 0 1-3 5.500A3 3 0 0 1 12 19zM8.500 10h3.500M12 14h3.500"/>', cup: '<path d="M7 4h10v6a5 5 0 0 1-10 0zM7 6H4c0 3 1 4.500 3.500 5M17 6h3c0 3-1 4.500-3.500 5M12 15v4M8 20h8"/>',
  cheer: '<path d="M4 10v4h3l8 5V5L7 10zM18.500 9a4 4 0 0 1 0 6M7.500 14.500L9 20"/>', ticket: '<path d="M3 8h18v3a1.500 1.500 0 0 0 0 3v3H3v-3a1.500 1.500 0 0 0 0-3zM14 8.500v1.500M14 12v1.500M14 15.500V17"/>', crowd: '<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.300"/><path d="M2.500 19c0-7 11-7 11 0M15 14.500c3.500-1.500 6.500.5 6.500 4"/>', speed: '<path d="M4 6l7 6-7 6zM13 6l7 6-7 6z"/>', tyre: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>', engine: '<path d="M4 18a9 9 0 1 1 16 0M12 15l4-6"/><circle cx="12" cy="15" r="1.500"/>',
  gate: '<path d="M4 20V8M20 20V8M3 8l2-4h14l2 4zM9 4v4M15 4v4"/>', stand: '<path d="M3 20h18V7h-5v4h-5v4H6v5"/><circle cx="18" cy="4" r="1"/><circle cx="13" cy="8" r="1"/><circle cx="8" cy="12" r="1"/>', ring: '<path d="M4 20a8 9 0 1 1 16 0M8 20a4 5.500 0 1 1 8 0"/>', pad: '<path d="M6 11l6-6 6 6M6 19l6-6 6 6"/>', pit: '<path d="M14.500 6.500a4 4 0 0 1 5-1l-2.500 2.500 1 2 2 .500 1-1.500c.500 4-3 6-6 5l-7 7-3-3 7-7c-.500-1.500 0-3 .5-4.500z" transform="translate(-1 -1)"/>', sign: '<path d="M3 4h18v11H3zM8 15v5M16 15v5M7 11l3-3 3 2 4-4"/>', arch: '<path d="M12 12c-5-1-5-7-1.500-7C12 5 12 7 12 12c0-5 0-7 1.500-7C17 5 17 11 12 12c5 0 7 0 7 2 0 3.500-6 3-7-2 0 5-7 5.500-7 2 0-2 2-2 7-2zM12 12l1 9"/>', dish: '<path d="M5 5c-1 8 5 14 13 13zM11 12l5-5M9 17l-2 4h7"/><circle cx="17" cy="6" r="1.500"/>', echo: '<path d="M3 19v-5a6 6 0 0 1 12 0v5zM9 8c5-4 12-1 12 5v6h-6M7 19v-4a2 2 0 0 1 4 0v4"/>',
  book: '<path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v13c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v13"/>', eye: '<path d="M2.500 12c5-8 14-8 19 0-5 8-14 8-19 0z"/><circle cx="12" cy="12" r="3"/>', road: '<path d="M8 4L4 20M16 4l4 16M12 5v2M12 11v2M12 17v2"/>', loop: '<path d="M5 12a7 7 0 0 1 12-5l2 2M19 12a7 7 0 0 1-12 5l-2-2M19 4v5h-5M5 20v-5h5"/>', helmet: '<path d="M4 16a8 8 0 1 1 16-3h-8l2 4H5zM12 13V9"/>', moon: '<path d="M19 14A8 8 0 1 1 10 5a6.500 6.500 0 0 0 9 9z"/>', up: '<path d="M4 17l6-6 4 4 7-8M15 7h6v6"/>', flag: '<path d="M6 21V4c5-2 7 3 13 0v9c-6 3-8-2-13 0"/>', gem: '<path d="M7 4h10l4 6-9 11L3 10zM3 10h18M9 10l3 10 3-10"/>', tag: '<path d="M4 4h8l8 8-8 8-8-8zM8 8v.1"/>', crown: '<path d="M4 18V7l5 5 3-7 3 7 5-5v11z"/>', brick: '<path d="M3 6h18v12H3zM3 12h18M9 6v6M15 12v6"/>', hammer: '<path d="M5 19l8-8M11 5l6 6 3-3-6-5zM9 7l2-2"/>', heart: '<path d="M12 20C4 14 3 11 3 9a4.500 4.500 0 0 1 9-1 4.500 4.500 0 0 1 9 1c0 2-1 5-9 11z"/>', clover: '', bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>', flame: '<path d="M12 21c-7 0-8-7-4-11 0 2 1 3 2 3 0-4 1-7 4-10 0 4 5 6 5 11 0 4-3 7-7 7z"/>', fan: '<circle cx="12" cy="8" r="3.500"/><path d="M6 20c0-8 12-8 12 0M5 11L3 5M19 11l2-6"/>', balloon: '<path d="M12 16c-9-5-6-13 0-13s9 8 0 13zM10 17h4v4h-4z"/>', gift: '<path d="M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7C7 7 7 2 10 3s2 4 2 4 0-3 2-4 3 4-2 4"/>', note: '<path d="M9 18V5l11-2v13"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="17.500" cy="16" r="2.500"/>', purse: '<path d="M4 8h16v11H4zM4 8l11-4v4M15 13h5"/>', land: '<path d="M3 16l9 5 9-5-9-5zM12 11V3l5 2-5 2"/>', box: '<path d="M4 8h16v12H4zM3 4h18v4H3zM10 12h4"/>', comet: '<circle cx="16" cy="16" r="4.500"/><path d="M12 13L3 4M15 11L10 5M11 16l-7-5"/>', lock: '<path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M4 12l6 6L20 6"/>', plus: '<path d="M12 5v14M5 12h14"/>',
};
ART.clover = ART.arch;
const icon = k => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ART[k] || ''}</svg>`;
const DOCKART = { tickets: 'ticket', cars: 'car', crowd: 'crowd', speed: 'speed', tyres: 'tyre', engine: 'engine' }, DOCKNAME = { tickets: 'Tickets', cars: 'Cars', crowd: 'Crowd', speed: 'Faster', tyres: 'Tyres', engine: 'Engine' };
const NODEART = { start: 'book', eyes: 'eye', brain: 'brain', width: 'road', laps: 'loop', notes: 'data', guard: 'helmet', study: 'speed', genius: 'gem', price: 'up', lap: 'flag', gold: 'car', finish: 'cup', bulk: 'tag', sense: 'comet', tutor: 'fan', diploma: 'cup', style: 'helmet', gilt: 'gem', roads: 'road', mix: 'land', site: 'map', song: 'crowd', basket: 'gift', showroom: 'car', bricks: 'brick', craft: 'hammer', rings: 'ring', luck: 'clover', deep: 'land', voice: 'cheer', stamina: 'heart', frenzy: 'flame', wild: 'bolt', mascot: 'fan', windy: 'balloon', anthem: 'note',
  origin: 'star', purse: 'purse', plots: 'land', fleet: 'car', tempo: 'speed', archive: 'data', shelf: 'book', buyer: 'tyre', mason: 'hammer', scholar: 'eye', heart: 'heart', night: 'moon', gild: 'gem', fame: 'cup', comet: 'comet' };
const TROART = { flag: 'flag', cup: 'cup', brain: 'brain', speed: 'speed', balloon: 'balloon', coin: 'coin', cheer: 'cheer', gate: 'gate', car: 'car', tree: 'tree', star: 'star' };
const dress = root => root.querySelectorAll('[data-icon]').forEach(e => { e.innerHTML = icon(e.dataset.icon); }); dress(document);

// ---------- Saves ----------
const KEY = 'learner-driver-v1', SPARE = KEY + '-spare', PREF = KEY + '-settings';
const pref = { sound: false, vol: 50, follow: false, beams: false }; try { const d = JSON.parse(localStorage.getItem(PREF)); for (const k in pref) if (d && typeof d[k] === typeof pref[k]) pref[k] = d[k]; } catch {}
const keepPref = () => { try { localStorage.setItem(PREF, JSON.stringify(pref)); } catch {} };
const isNewer = d => !!d && typeof d === 'object' && d.v > L.SAVE;
function load() {
  let hurt = false;
  for (const k of [KEY, SPARE]) { let raw = null; try { raw = localStorage.getItem(k); } catch { return { s: null }; } if (!raw) continue; try { const d = JSON.parse(raw); if (isNewer(d)) return { s: null, newer: true }; if (d && d.v < 3) { try { if (!localStorage.getItem(KEY + '-before-3')) localStorage.setItem(KEY + '-before-3', raw); } catch {} } const s = L.restore(d); if (s) return { s, hurt }; } catch {} hurt = true; try { localStorage.setItem(k + '-damaged', raw); } catch {} }
  return { s: null, hurt };
}
let wiped = false, stopped = false, saveOk = true, spareAt = 0;
const loaded = load(), school = !!(loaded.s && loaded.s.school), game = new L.Game(loaded.s || L.newState(Math.random() * 2 ** 32 >>> 0)), S = game.s, savedAt = S.saved; if (!S.began) S.began = Date.now();
const pack = () => { S.saved = Date.now(); return JSON.stringify({ ...S, brain: S.brain ? Array.from(S.brain, x => +x.toFixed(3)) : null }); };
function save() { if (wiped) return; try { const d = pack(); localStorage.setItem(KEY, d); if (Date.now() - spareAt > 60000) { spareAt = Date.now(); localStorage.setItem(SPARE, d); } saveOk = true; } catch { if (saveOk) toast('x', 'Progress is not saving', 'This browser is blocking storage. Copy your save in Settings.'); saveOk = false; } }
function halt(title, text) { stopped = wiped = true; if (sheet.open) sheet.close(); sheet.innerHTML = ''; const show = () => { ask(`<h1 id="ah">${title}</h1><p>${text}</p><button class="go">Reload</button>`, true); $('ask').querySelector('button').onclick = () => location.reload(); }; show(); $('ask').addEventListener('close', () => setTimeout(show)); }

// ---------- Messages ----------
const say = t => { $('say').textContent = t; };
function toast(art, title, text = '') { const e = document.createElement('div'); e.className = 'toast'; e.innerHTML = `<i>${icon(art)}</i><div><b>${esc(title)}</b>${text ? `<small>${esc(text)}</small>` : ''}</div>`; const box = $('toasts'); while (box.children.length > 1) box.firstChild.remove(); box.append(e); say(title + '. ' + text); setTimeout(() => e.classList.add('out'), 3400); setTimeout(() => e.remove(), 3800); }
function shout(title, text = '') { const e = $('shout'); e.hidden = true; void e.offsetWidth; e.innerHTML = `${esc(title)}<small>${esc(text)}</small>`; e.hidden = false; say(title + '. ' + text); clearTimeout(shout.t); shout.t = setTimeout(() => { e.hidden = true; }, 1800); }
let plusN = 0; function plus(x, y, text) { if (calm || plusN > 9) return; plusN++; const e = document.createElement('div'); e.className = 'plus'; e.textContent = text; e.style.left = x + Math.random() * 40 - 30 + 'px'; e.style.top = y - 20 + 'px'; document.body.append(e); setTimeout(() => { e.remove(); plusN--; }, 800); }
function ask(html, firm) { const d = $('ask'); d.innerHTML = html; dress(d); d.oncancel = e => { if (firm || stopped) e.preventDefault(); }; if (!d.open) d.showModal(); }
$('ask').addEventListener('click', e => { if (e.target.closest('[data-close]')) $('ask').close(); });
// Tips for anything that carries data-tip, on hover and on keyboard focus.
const TIPS = { dock: k => { const u = L.DOCK[k], l = S.lv[k], end = l >= u.max; return `<b>${u.name}</b>${u.why}<em>${u.show(S, l)}${end ? ', at its best' : ` → ${u.show(S, l + 1)}`}</em>`; } };
function tip(el) { const t = $('tip'); if (!el || matchMedia('(hover: none)').matches) { t.hidden = true; return; } t.innerHTML = el.dataset.k ? TIPS.dock(el.dataset.k) : `<b>${el.dataset.tip}</b>`; t.hidden = false; const r = el.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight, side = r.left > innerWidth * .8 && !el.dataset.k; t.style.left = side ? r.left - w - 10 + 'px' : L.clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8) + 'px'; t.style.top = side ? r.top + r.height / 2 - h / 2 + 'px' : r.top - h - 12 + 'px'; }
document.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') tip(e.target.closest('[data-tip],.d')); }); document.addEventListener('focusin', e => tip(e.target.matches(':focus-visible') ? e.target.closest('[data-tip],.d') : null)); document.addEventListener('focusout', () => tip(null));
// Press and hold to repeat. A keyboard click has no pointer, so it is handled as one press.
function hold(root, pick, act, fastest = 55) {
  let timer = 0, ac = null; const stop = () => { clearTimeout(timer); ac?.abort(); ac = null; };
  root.addEventListener('pointerdown', e => {
    const el = e.target.closest(pick); if (!el || e.button || el.disabled) return; stop(); ac = new AbortController(); const on = { signal: ac.signal }, own = f => x => { if (x.pointerId === e.pointerId) f(x); }, dialog = document.querySelector('dialog[open]');
    const end = own(() => { stop(); setTimeout(() => el.blur()); }); addEventListener('pointerup', end, on); addEventListener('pointercancel', end, on); addEventListener('blur', stop, on);
    addEventListener('pointermove', own(x => { const b = el.getBoundingClientRect(); if (x.clientX < b.left - 20 || x.clientX > b.right + 20 || x.clientY < b.top - 20 || x.clientY > b.bottom + 20) stop(); }), on);
    let wait = 380; const go = () => { if (!el.isConnected || el.disabled || document.querySelector('dialog[open]') !== dialog || act(el, e) === false) { stop(); return; } wait = Math.max(fastest, wait * .72); timer = setTimeout(go, wait); }; go();
  });
  root.addEventListener('contextmenu', e => e.preventDefault()); root.addEventListener('click', e => { const el = e.target.closest(pick); if (el && e.detail === 0) act(el, e); });
}

// ---------- The dock ----------
let bulk = 1; const COUNT = { 1: '×1', 10: '×10', 1e4: 'Max' };
for (const k in L.DOCK) { const b = document.createElement('button'); b.className = 'd'; b.dataset.k = k; b.hidden = true; b.innerHTML = `<span class="face">${icon(DOCKART[k])}<i class="lv"></i></span><span class="nm">${DOCKNAME[k]}</span><span class="ct"></span>`; $(['tickets', 'cars', 'crowd'].includes(k) ? 'left' : 'right').append(b); }
const docks = [...document.querySelectorAll('.d')];
hold($('dock'), '.d', el => { const n = game.buy(el.dataset.k, bulk); if (!n) { Sound.play('no'); return false; } Sound.play('buy', S.lv[el.dataset.k] % 12); if (!calm) kick(el, 'pop', 300); ui(); if (el.matches(':hover')) tip(el); });
$('many').onclick = () => { bulk = { 1: 10, 10: 1e4, 1e4: 1 }[bulk]; put($('many'), COUNT[bulk]); ui(); };
// What the next press buys: how many levels and for how much.
function deal(cost, level, max) { let n = 0, sum = 0; const want = bulk === 1e4 ? 1e4 : bulk; while (n < want && level + n < max) { const c = cost(level + n); if (bulk === 1e4 && n && sum + c > S.credits) break; if (n && bulk === 10 && sum + c > S.credits) break; sum += c; n++; } return { n, sum }; }
hold($('dock'), '#cheer', (el, e) => { cheer(e.clientX || innerWidth / 2, (e.clientY || innerHeight - 120) - 30); }, 120);
function cheer(x, y) { const n = game.cheer(); if (!n) return; Sound.play('cheer', Math.floor(game.thrill * 12)); plus(x, y, '+' + fmt(n)); }

// ---------- The stage: tapping plots and cheering ----------
const cv = Scene.canvas; $('stage').append(cv); let sel = -1, swapping = false, stagePress = null;
const closePlot = () => { const j = sel, back = $('plot').contains(document.activeElement); sel = -1; swapping = false; $('plot').hidden = true; if (back && j >= 0) lots.children[j].focus(); };
cv.addEventListener('pointerdown', e => { stagePress = [e.clientX, e.clientY]; });
cv.addEventListener('click', e => {
  if (!live || game.race || !stagePress) return; const j = Scene.hit(e.clientX, e.clientY);
  if (swapping) { if (j >= 0 && j < S.open && j !== sel) { game.swap(sel, j); Sound.play('build'); sel = j; } swapping = false; showPlot(); return; }
  if (j >= 0 && j <= S.open && j < L.PLOTS) { sel = sel === j ? -1 : j; Sound.play('tap'); if (sel < 0) closePlot(); else showPlot(); return; }
  if (sel >= 0) { if (performance.now() - listAt > 400) closePlot(); return; } if (Scene.hot(e.clientX, e.clientY)) { practise(); return; } const c = Scene.car(e.clientX, e.clientY);
  if (c && S.seen.shop) { if (game.teach(c)) { Sound.play('perm', 6); if (!calm) Scene.burst(c.x, c.y, 'star'); if (!S.seen.teach) { S.seen.teach = 1; toast('brain', 'This car is a teacher now', 'The next group copies it more, and it earns double.'); } } else Sound.play('tap'); return; }
  if (S.seen.cheer) cheer(e.clientX, e.clientY);
});
cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && live && !game.race) { const j = Scene.hit(e.clientX, e.clientY); Scene.hover = j; cv.style.cursor = (j >= 0 && j <= S.open) || Scene.hot(e.clientX, e.clientY) || Scene.car(e.clientX, e.clientY) ? 'pointer' : 'default'; } });
const lots = document.createElement('nav'); lots.id = 'lots'; lots.setAttribute('aria-label', 'Plots beside the road'); $('stage').after(lots);
for (let j = 0; j < L.PLOTS; j++) { const b = document.createElement('button'); b.onclick = () => { sel = j; showPlot(); ($('plot').querySelector('button:enabled:not(.x)') || $('plot').querySelector('.x')).focus(); }; lots.append(b); }
function tickLots() { [...lots.children].forEach((b, j) => { const p = S.plots[j], a = Scene.at(j); b.hidden = !live || !!game.race || j > S.open || !a; if (b.hidden) return; const t = `Plot ${j + 1}, ` + (p ? `${L.BUILD[p.k].name}, level ${p.l}` : j < S.open ? 'empty' : 'for sale'); if (b.getAttribute('aria-label') !== t) b.setAttribute('aria-label', t); b.style.transform = `translate(${a.x - 22}px,${a.y - 22}px)`; }); }
const head = (art, title, text) => `<header><span class="ic">${icon(art)}</span><div><h2>${title}</h2><p>${text}</p></div><button class="x" data-do="close" aria-label="Close">${icon('x')}</button></header>`;
const forks = (list, on) => list.map(([n, t], i) => `<button data-side="${i}" aria-pressed="${on === i}"><b>${n}</b><small>${t}</small></button>`).join('');
function showPlot() {
  const box = $('plot'); if (sel < 0) { closePlot(); return; } const p = S.plots[sel];
  if (sel >= S.open) box.innerHTML = head('land', 'Plot ' + (sel + 1), 'A new place to build, further along the road.') + `<button class="go wide" data-do="open"></button>`;
  else if (swapping) box.innerHTML = head('loop', 'Move it where?', 'Tap another open plot. What stands there comes back here.');
  else if (!p || box.dataset.change === String(sel)) {
    const all = Object.keys(L.BUILD), known = all.filter(k => L.BUILD[k].need <= S.top), next = all.find(k => L.BUILD[k].need > S.top);
    box.innerHTML = head('plus', p ? 'Change it' : 'Build here', p ? 'You get back everything you spent on the old one.' : 'Cars set it off each time they pass.') + (S.top ? `<p class="tipline">Every different kind along the road lifts all stops by 15%.</p>` : '') + `<div class="kinds">${known.filter(k => !p || k !== p.k).reverse().map(k => `<button class="kind" data-kind="${k}"><span class="ic">${icon(k)}</span><b>${L.BUILD[k].name}</b><em></em><small>${L.BUILD[k].why}</small></button>`).join('')}${next ? `<div class="kind"><span class="ic" style="background:var(--card2);color:var(--soft)">${icon('lock')}</span><b>${L.BUILD[next].name}</b><small>Arrives when you reach the ${L.WORLDS[L.BUILD[next].need].name}.</small></div>` : ''}</div>`;
  } else box.innerHTML = head(p.k, L.BUILD[p.k].name, '<span id="pl"></span>') + `<p style="font-size:13.5px">${L.BUILD[p.k].why}</p><div class="pay"><span>Each car pays</span><b id="pp"></b></div><div class="bar"><i></i></div><div class="pay" style="margin:5px 0 12px;font-size:12.5px"><span id="ps"></span></div>${p.l >= L.PERK_AT ? `<div class="forks">${forks(L.PERKS[p.k], p.perk)}</div>` : `<p class="tipline">At level ${L.PERK_AT} you choose what makes it special: ${L.PERKS[p.k].map(x => x[0].toLowerCase()).join(' or ')}.</p>`}<button class="go wide" data-do="raise"></button><div class="row"><button class="soft" data-do="change">Change</button><button class="soft" data-do="move">Move</button></div>`;
  if (p && box.querySelector('[data-kind]')) listAt = performance.now(); box.hidden = false; tickPlot(); putPlot();
}
let listAt = 0; // when the list of buildings opened: a double tap must not pick from it
function putPlot() {
  const box = $('plot'); if (box.hidden) return; const a = Scene.at(sel), w = box.offsetWidth, h = box.offsetHeight, right = a.x + 46 + w < innerWidth - 90; box.style.left = L.clamp(right ? a.x + 46 : a.x - w - 46, 12, innerWidth - w - 12) + 'px'; box.style.top = L.clamp(a.y - h / 2, 12, Math.max(12, innerHeight - h - 130)) + 'px';
}
function tickPlot() { // the numbers on the open card
  const box = $('plot'); if (box.hidden) return; const p = S.plots[sel], o = box.querySelector('[data-do=open]');
  if (o) { const c = L.plotCost(S); put(o, `Open for ${fmt(c)}`); o.disabled = S.credits < c; }
  box.querySelectorAll('[data-kind]').forEach(b => { const c = L.levelCost(S, b.dataset.kind, 0); put(b.querySelector('em'), fmt(c)); b.disabled = S.credits + (p ? p.paid : 0) < c; });
  const r = box.querySelector('[data-do=raise]'); if (!r || !p) return; const d = deal(l => L.levelCost(S, p.k, l), p.l, 1e6); put(r, `Raise ${d.n > 1 ? d.n + ' levels' : ''} for ${fmt(d.sum)}`); r.disabled = S.credits < d.sum;
  put($('pl'), `Level ${p.l}`); put($('pp'), fmt(L.stopPay(S, sel) * L.allPay(S))); box.querySelector('.bar i').style.width = p.l % 10 * 10 + '%'; put($('ps'), `×${2 + L.lv(S, 'deep') * .5} at level ${(L.stars(p.l) + 1) * 10}`);
}
hold($('plot'), '[data-do=raise]', () => { const n = game.raise(sel, bulk); if (!n) return false; Sound.play('buy', S.plots[sel].l % 10); if (S.plots[sel].l >= L.PERK_AT && S.plots[sel].l - n < L.PERK_AT) { showPlot(); return false; } ui(); });
$('plot').addEventListener('click', e => {
  const k = e.target.closest('[data-kind]'), d = e.target.closest('[data-do]');
  if (k && !k.disabled) { if (performance.now() - listAt < 400) return; if (game.place(sel, k.dataset.kind)) { $('plot').dataset.change = ''; Sound.play('build'); const a = game.stopAt(sel); if (!calm) Scene.burst(game.track.px[a], game.track.py[a], 'star'); save(); if (S.plots.filter(Boolean).length < 2) closePlot(); else showPlot(); ui(); } return; }
  const side = e.target.closest('[data-side]'); if (side) { if (game.perk(sel, +side.dataset.side)) { Sound.play('perm', 4); save(); showPlot(); } return; }
  if (!d) return; const what = d.dataset.do;
  if (what === 'close') { closePlot(); $('plot').dataset.change = ''; } else if (what === 'open') { if (game.openPlot()) { Sound.play('build'); showPlot(); ui(); save(); } } else if (what === 'change') { $('plot').dataset.change = sel; showPlot(); $('plot').dataset.change = ''; } else if (what === 'move') { swapping = true; showPlot(); }
});

// ---------- Sheets ----------
const sheet = $('sheet'); let page = '', seedView = 0;
const top_ = (title, text, extra = '') => `<header><div><h1 id="sh" tabindex="-1" autofocus>${title}</h1><p>${text}</p></div>${extra}<button class="x" data-close aria-label="Close">${icon('x')}</button></header>`;
function open(p) { closePlot(); tip(null); page = p; sheet.className = p === 'rebirth' ? 'stars' : ''; sheet.innerHTML = ''; PAGES[p].make(); PAGES[p].tick?.(); if (!sheet.open) sheet.showModal(); PAGES[p].shown?.(); Sound.play('tap'); S.seen['v' + p] = 1; }
let pressed = null; sheet.addEventListener('pointerdown', e => { pressed = e.target; });
sheet.addEventListener('close', () => { if (sheet.open) return; page = ''; setTimeout(() => { const el = document.activeElement; if (el && !el.matches(':focus-visible')) el.blur(); }); ui(); }); sheet.addEventListener('click', e => { if ((e.target === sheet && pressed === sheet) || e.target.closest('[data-close]')) sheet.close(); });
document.querySelectorAll('[data-open]').forEach(b => { b.onclick = () => open(b.dataset.open); }); $('gear').onclick = () => open('settings');

// A connected tree of round nodes: research and stars share it.
function treePage(DEF, o) {
  let pick = '', field, X, Y, W;
  const draw = () => {
    const el = {}; field.querySelectorAll('.n').forEach(n => { el[n.dataset.n] = n; });
    for (const k in DEF) {
      const u = DEF[k], l = o.level(k), c = o.cost(k), show = o.seen(k), near = !show && u.p && o.seen(u.p), n = el[k], own = l > 0 || k === 'start', can = show && o.money() >= c;
      n.hidden = !show && !near; n.classList.toggle('dim', near); n.classList.toggle('own', own); n.classList.toggle('can', can); n.classList.toggle('max', c === Infinity); n.classList.toggle('sel', pick === k); n.style.setProperty('--p', k === 'start' ? 100 : l / u.max * 100); put(n.querySelector('.c'), k === 'start' ? '' : c === Infinity ? 'Complete' : fmt(c)); n.setAttribute('aria-label', `${u.name}, level ${l} of ${u.max}`);
      const w = field.querySelector(`[data-w=${k}]`); if (w) { w.style.display = n.hidden ? 'none' : ''; w.classList.toggle('on', own); }
    }
    const d = sheet.querySelector('.det'), u = DEF[pick]; put(sheet.querySelector('.has b'), fmt(o.money())); if (!u) return;
    const l = o.level(pick), c = o.cost(pick), end = c === Infinity; put(d.querySelector('h2'), u.name + (pick === 'start' || end ? '' : `, level ${l} of ${u.max}`)); put(d.querySelector('p'), u.why || u.d(l)); const two = d.querySelector('.forks'); two.hidden = !u.fork || !o.seen(pick); if (u.fork) { htm(two, forks(u.fork, o.fork(pick))); two.querySelectorAll('button').forEach(b => { b.disabled = !l && o.money() < c; }); } d.querySelector('.to').innerHTML = pick === 'start' || (u.fork && l) ? '' : end ? esc(u.d(l)) : `${esc(u.d(l))} <em>→ ${esc(u.d(l + 1))}</em>`; const b = d.querySelector('.go'); const shut = !o.seen(pick); b.hidden = pick === 'start' || (!!u.fork && !shut); put(b, shut ? `Needs ${DEF[u.p].name.toLowerCase()}` : end ? 'Complete' : `${o.verb} ${fmt(c)}`); b.disabled = shut || end || o.money() < c;
  };
  return {
    make() {
      const narrow = innerWidth < 760; X = narrow ? 112 : 132; Y = narrow ? 126 : 132; const xs = Object.values(DEF).map(u => u.x), ys = Object.values(DEF).map(u => u.y), x0 = Math.min(...xs), y0 = Math.min(...ys), w = (Math.max(...xs) - x0) * X + 260, h = (Math.max(...ys) - y0) * Y + 230, px = u => (u.x - x0) * X + 130, py = u => (u.y - y0) * Y + 100; W = { px, py };
      const ids = Object.keys(DEF).filter(o.seen); if (!pick || !o.seen(pick)) pick = ids.filter(k => o.cost(k) < Infinity).sort((a, b) => o.cost(a) - o.cost(b))[0] || ids[0];
      sheet.innerHTML = o.top() + `<div class="tree"><div class="field" style="width:${w}px;height:${h}px;margin:auto"><svg class="w" aria-hidden="true">${Object.entries(DEF).filter(([, u]) => u.p).map(([k, u]) => { const p = DEF[u.p], a = px(p), b = py(p), c = px(u), d = py(u); return `<path data-w="${k}" class="${o.branch ? o.branch(k) : ''}" d="M${a} ${b}C${a} ${(b + d) / 2} ${c} ${(b + d) / 2} ${c} ${d}"/>`; }).join('')}</svg>${Object.entries(DEF).map(([k, u]) => `<button class="n ${u.fork ? 'fork' : ''} ${o.branch ? o.branch(k) : ''}" data-n="${k}" style="left:${px(u)}px;top:${py(u)}px"><span class="o"><i>${icon(NODEART[k])}</i></span><span>${u.name}</span><span class="c"></span></button>`).join('')}</div></div><div class="det" aria-live="polite"><div><h2></h2><p></p><div class="to"></div></div><div class="forks" hidden></div><button class="go"></button></div>`;
      const view = sheet.querySelector('.tree'); field = view.firstChild; let grab = null, moved = false;
      view.onpointerdown = e => { if (e.pointerType !== 'mouse') return; grab = [e.clientX, e.clientY, view.scrollLeft, view.scrollTop]; moved = false; }; view.onpointermove = e => { if (!grab || !e.buttons) { grab = null; return; } const a = e.clientX - grab[0], b = e.clientY - grab[1]; if (Math.hypot(a, b) > 5) { moved = true; view.classList.add('drag'); } view.scrollLeft = grab[2] - a; view.scrollTop = grab[3] - b; }; view.onpointerup = view.onpointerleave = () => { grab = null; view.classList.remove('drag'); };
      const buy = () => { if (!o.buy(pick)) { Sound.play('no'); return false; } Sound.play('perm', o.level(pick) % 10); const n = field.querySelector(`[data-n=${pick}] .o`); if (!calm) n.animate([{ transform: 'scale(1.25)' }, { transform: 'none' }], 300); save(); draw(); ui(); };
      field.onclick = e => { const n = e.target.closest('.n'); if (!n || moved) { moved = false; return; } if (pick === n.dataset.n && !DEF[pick].fork && n.classList.contains('can')) buy(); else { pick = n.dataset.n; Sound.play('tap'); draw(); } }; hold(sheet.querySelector('.det'), '.go', buy); sheet.querySelector('.det .forks').onclick = e => { const b = e.target.closest('[data-side]'); if (!b || b.disabled) return; if (o.take(pick, +b.dataset.side)) { Sound.play('perm', 7); save(); draw(); ui(); } }; draw();
    },
    shown() { const v = sheet.querySelector('.tree'), u = DEF[pick]; v.scrollLeft = W.px(u) * .5 + W.px(Object.values(DEF)[0]) * .5 - v.clientWidth / 2; v.scrollTop = W.py(u) * .5 + W.py(Object.values(DEF)[0]) * .5 - v.clientHeight / 2; },
    tick: draw,
  };
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const PAGES = {
  tree: treePage(L.TREE, { verb: 'Learn for', level: k => L.lv(S, k), cost: k => L.treeCost(S, k), seen: k => L.seen(S, k), money: () => S.data, buy: k => game.research(k), fork: k => L.fork(S, k), take: (k, n) => L.lv(S, k) ? game.choose(k, n) : game.research(k, n), branch: k => { while (L.TREE[k].p && L.TREE[k].p !== 'start') k = L.TREE[k].p; return { eyes: 'b-drive', price: 'b-money', bricks: 'b-build', voice: 'b-crowd' }[k] || ''; }, top: () => top_('Research', 'Up: a cleverer driver. Right: money. Left: building. Down: the crowd. Square ones let you choose a way to play.', `<div class="has"><i>${icon('data')}</i><b></b></div>`) }),
  rebirth: null,
  map: {
    make() {
      const w = L.worldOf(S), last = S.world === L.WORLDS.length - 1, car = L.CARS.find(c => c.need === S.world);
      sheet.innerHTML = top_('Map', S.tour ? `Tour ${S.tour + 1}. Everything pays more, and rivals are quicker.` : 'Win the cup of a world to open the road to the next one.') + `<div class="body"><section class="cup"><div><h2>${w.name} cup</h2><p>${S.won ? 'Won. Race again any time for a small prize.' : `Two laps against Mabel, Otto and Priya, on a road your AI has not seen. Win ${last ? 'the last cup' : `to open the ${L.WORLDS[S.world + 1].name}`}${car && !S.cars.includes(car.id) ? ` and a new car: the ${car.name.toLowerCase()}` : ''}.`}</p></div><div class="meters"><label>Speed<span class="bar"><i id="m1"></i><u id="u1"></u></span><span id="t1"></span></label><label>Grip<span class="bar"><i id="m2"></i><u id="u2"></u></span><span id="t2"></span></label><label>Driving<span class="bar"><i id="m3"></i></span><span id="t3"></span></label></div><div class="do"><button class="go" id="enter"></button><small id="why"></small></div></section>
      <section class="cup" id="daily"><div><h2>Race of the day</h2><p>The same road for everybody today. A win pays double, and gives a star.</p></div><div class="do"><button class="soft" id="day"></button><small id="dayt"></small></div></section>
      ${last && S.won ? `<section class="cup"><div><h2>You did it. All the way to the Moon.</h2><p>Drive home and go round again. Rivals are quicker, and everything pays more than it does here.</p></div><div class="do"><button class="go" id="tour">Start tour ${S.tour + 2}</button></div></section>` : ''}
      <h2>Worlds</h2><div class="worlds">${L.WORLDS.map((w, i) => `<button class="world ${i === S.world ? 'here' : ''} ${i > S.top ? 'lock' : ''}" data-w="${i}" ${i > S.top || i === S.world ? 'disabled' : ''}><canvas aria-hidden="true"></canvas>${i === S.world ? '<span class="tag">You are here</span>' : i > S.top ? '' : '<span class="tag">Go there</span>'}<div><b>${i > S.top + 1 ? 'Somewhere far' : w.name}</b><small>${i > S.top + 1 ? 'Keep driving.' : w.note}</small></div></button>`).join('')}</div></div>`;
      $('enter').onclick = () => race(); $('day').onclick = () => race(today()); if ($('tour')) $('tour').onclick = () => { if (game.nextTour()) { sheet.close(); Sound.play('win'); shout('Tour ' + (S.tour + 1), 'Everything pays more'); save(); } };
      sheet.querySelector('.worlds').onclick = e => { const b = e.target.closest('.world'); if (b && game.travel(+b.dataset.w)) { sheet.close(); arrive(); } }; sheet.querySelectorAll('.world b, .world small').forEach(e => { if (!e.textContent) e.remove(); });
    },
    shown() { sheet.querySelectorAll('.world canvas').forEach((c, i) => { if (i <= S.top + 1) setTimeout(() => { if (c.isConnected) Scene.preview(c, i, 7 + i); }, 30 + i * 25); }); },
    tick() {
      const m = L.spec(S), v = L.rivalSpec(L.tierOf(S), 2), g = L.worldOf(S).grip, h = S.hist.slice(-6), p = h.length ? Math.max(...h.map(x => x.p)) : 0, fee = L.cupFee(S), bar = (n, mine, need, text) => { $('m' + n).style.width = L.clamp(mine / need * 80, 3, 100) + '%'; if ($('u' + n)) $('u' + n).style.left = '80%'; $('m' + n).style.background = mine >= need ? 'var(--good)' : 'var(--acc)'; put($('t' + n), text); }; if (!$('m1')) return;
      bar(1, m.vmax, v.vmax, mine(m.vmax, v.vmax)); bar(2, m.grip, v.grip * g * .8, mine(m.grip, v.grip * g * .8)); $('m3').style.width = p * 100 + '%'; $('m3').style.background = p >= 1 ? 'var(--good)' : 'var(--acc)'; put($('t3'), p >= 1 ? 'Finishes here' : `${Math.round(p * 100)}% of a run`);
      put($('enter'), S.won ? 'Race again' : fee ? `Enter for ${fmt(fee)}` : 'Race'); $('enter').disabled = !game.champ || S.credits < fee; put($('why'), !game.champ ? 'Let your AI finish a first run.' : fee && S.credits < fee ? `You have ${fmt(S.credits)}. You pay once in each world.` : S.won ? '' : L.carReady(S) < 1.02 ? 'Tyres and engine would help.' : p < 1 ? 'Your AI is still learning. Give it time.' : outlook());
      const D = S.daily, t = today(), done = D.day === t; put($('day'), done && D.won ? 'Won today' : done ? 'Try again' : 'Race today'); $('day').disabled = !game.champ; put($('dayt'), done && D.best ? `Your best today: ${clock(D.best)}` : D.wins ? many(D.wins, 'day') + ' won so far' : '');
    },
  },
  garage: {
    make() { sheet.innerHTML = top_('Your cars', 'Each cup brings a new one. Cars stay yours through every rebirth.') + `<div class="body"><div class="cars">${L.CARS.map(c => { const has = S.cars.includes(c.id); return `<div class="carc ${S.car === c.id ? 'on' : ''} ${has ? '' : 'lock'}"><canvas role="img" aria-label="${has ? c.name : 'A car you have not won yet'}" data-c="${c.id}"></canvas><b>${has ? c.name : '?'}</b><small>${has ? c.perk : `Win the ${L.WORLDS[c.need].name} cup`}</small>${has ? `<button class="${S.car === c.id ? 'soft' : 'go'}" style="margin-top:9px;padding:9px 20px" data-drive="${c.id}" ${S.car === c.id ? 'disabled' : ''}>${S.car === c.id ? 'Driving' : 'Drive this'}</button>` : ''}</div>`; }).join('')}</div></div>`; sheet.querySelector('.cars').onclick = e => { const b = e.target.closest('[data-drive]'); if (b && game.drive(b.dataset.drive)) { Sound.play('buy'); save(); this.make(); this.shown(); } }; },
    shown() { sheet.querySelectorAll('[data-c]').forEach(c => Scene.portrait(c, c.dataset.c)); },
  },
  ai: {
    make() {
      const F = { careful: ['Careful', 'Rewards staying away from the walls. Good on crowded roads.'], balanced: ['Balanced', 'A bit of both.'], fast: ['Fast', 'Rewards speed. Good before a cup, but more crashes.'] }, got = L.LESSONS.filter(l => S.learned[l[0]] !== undefined).length;
      sheet.innerHTML = top_('Driving school', 'Nobody tells the cars how to drive. After each run the next group copies the best ones, with small changes.') + `<div class="body"><section class="cup"><div><h2 id="dl"></h2><p id="dlt"></p></div><figure class="life"><svg viewBox="0 0 300 90" preserveAspectRatio="none" role="img" aria-label="Driver level over its whole life"><path id="lifef"></path><path id="lifel" vector-effect="non-scaling-stroke"></path></svg><figcaption>Driver level, from the first run to now</figcaption></figure></section>
      <section class="cup"><div><h2>Then and now</h2><p>Every so often a copy of your AI is kept. Put today's driver on the road beside its younger selves, and see what it has learned.</p></div><div class="do"><button class="go" id="show" ${S.past.length && game.champ ? '' : 'disabled'}>Watch them drive</button></div></section>
      <h2>How you coach it</h2><div class="pick" role="radiogroup" aria-label="What to reward">${Object.entries(F).map(([k, [n, t]]) => `<button role="radio" data-f="${k}" aria-checked="${S.focus === k}"><b>${n}</b><small>${t}</small></button>`).join('')}</div>
      <p style="margin-top:12px">On the track, tap a car you like to make it a teacher (${many(game.teachers(), 'teacher')} a run). When many cars crash in one place, tap that place to practise it.</p>
      <h2>What it has learned, ${got} of ${L.LESSONS.length}</h2><ul class="tro">${L.LESSONS.map(([id, n, t]) => { const at = S.learned[id], on = at !== undefined; return `<li class="${on ? 'on' : ''}"><span class="ic">${icon(on ? 'check' : 'book')}</span><div><b>${n}</b><small>${on ? t + (at ? ` Run ${fmt(at)}.` : '') : 'Not yet'}</small></div></li>`; }).join('')}</ul>
      <h2>Inside its head</h2><div class="two"><figure><canvas id="net" role="img" aria-label="The network of the car in front, live"></canvas><figcaption>The brain of the car in front, live. What it senses is on the left, steering and pedals on the right.</figcaption></figure><figure><div class="hist" id="hist" role="img" aria-label="How far the best car got in recent runs"></div><figcaption id="histt"></figcaption><dl class="stats" id="aif" style="margin-top:14px"></dl></figure></div>
      <div class="set" style="margin-top:12px"><div><b>Stay on this track</b><p>Otherwise a new, harder one comes a few runs after each finish.</p></div><button class="sw" role="switch" id="stay" aria-label="Stay on this track" aria-checked="${S.stay}"></button></div><div class="set"><div><b>Show what it sees</b><p>Draws the sensor beams of the car in front.</p></div><button class="sw" role="switch" id="beams" aria-label="Show what it sees" aria-checked="${pref.beams}"></button></div><div class="set"><div><b>Skip this track</b><p>Ends your row of quick finishes.</p></div><button class="soft" id="skipt">New track</button></div></div>`;
      $('show').onclick = () => race('show'); sheet.querySelector('.pick').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; S.focus = b.dataset.f; sheet.querySelectorAll('[data-f]').forEach(x => x.setAttribute('aria-checked', x === b)); Sound.play('tap'); save(); }; flip('stay', () => S.stay = !S.stay); flip('beams', () => pref.beams = !pref.beams); $('skipt').onclick = () => { game.newTrack(); sheet.close(); };
    },
    tick() { if (!$('hist')) return; put($('dl'), S.level ? `Driver level ${S.level}` : 'Still learning to drive'); put($('dlt'), `${S.level ? `All pay +${fmt((L.levelPay(S) - 1) * 100)}%. ` : ''}${game.track.rocks.length ? `Now on a road with ${many(game.track.rocks.length, 'thing')} in the way.` : 'This road is empty. Harder ones have things in the way.'} Finish it to ${S.hard + 1 > S.level ? 'reach level ' + (S.hard + 1) : 'move on to a harder one'}.`);
      const g = S.log.length > 1 ? S.log : [0, S.level], top = Math.max(5, ...g), P = g.map((v, i) => `${(i / (g.length - 1) * 300).toFixed(1)} ${(84 - v / top * 76).toFixed(1)}`).join('L'); $('lifel').setAttribute('d', 'M' + P); $('lifef').setAttribute('d', `M0 90L${P}L300 90Z`); const h = S.hist.slice(-24); $('hist').innerHTML = h.map(x => `<i class="${x.done ? 'on' : ''}" style="height:${Math.max(3, x.p * 100)}%"></i>`).join('') || ''; const l = h[h.length - 1]; put($('histt'), l ? `Best car in recent runs. Last time ${l.done} of ${l.n} cars finished.` : 'Nothing to show yet. The first run is on its way.'); const n = L.net(S); $('aif').innerHTML = [['Runs', fmt(S.gen)], ['Sensor beams', n.rays], ['Neurons', n.hidden], ['Quick finishes in a row', S.streak]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''); },
  },
  trophies: {
    make() { const won = S.tro.length; sheet.innerHTML = top_('Trophies', `${won} of ${L.TROPHIES.length}. Each one raises all your pay by ${3 + L.st(S, 'fame')}%, for good.`) + `<div class="body"><ul class="tro">${[...L.TROPHIES].sort((a, b) => S.tro.includes(b[0]) - S.tro.includes(a[0])).map(([id, name, goal, at, target, art]) => { const on = S.tro.includes(id), n = Math.min(at(S), target); return `<li class="${on ? 'on' : ''}"><span class="ic">${icon(TROART[art])}</span><div style="flex:1"><b>${name}</b><small>${goal}</small>${on ? '' : `<div class="bar"><i style="width:${n / target * 100}%"></i></div>`}</div></li>`; }).join('')}</ul><h2>Your story so far</h2><dl class="stats">${[['Earned in total', fmt(S.earned)], ['Distance driven', S.dist < 1e6 ? fmt(S.dist / 1000) + ' km' : fmt(S.dist / 1000) + ' km'], ['Tracks finished', fmt(S.allPassed)], ['Cars crashed', fmt(S.crashes)], ['Runs', fmt(S.gen)], ['Cups and races won', `${fmt(S.wins)} of ${fmt(S.races)}`], ['Cheers', fmt(S.cheers)], ['Frenzies', fmt(S.frenzies)], ['Rebirths', fmt(S.rebirths)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></div>`; },
  },
  settings: {
    make() {
      sheet.innerHTML = top_('Settings', 'Your progress saves by itself in this browser.') + `<div class="body"><div class="set wrap"><div><b>Sound</b><p>Small, soft sounds.</p></div><input type="range" id="vol" min="0" max="100" value="${pref.vol}" aria-label="Volume"><button class="sw" role="switch" id="snd" aria-label="Sound" aria-checked="${pref.sound}"></button></div><div class="set"><div><b>Follow the leader</b><p>The camera stays close to the car in front.</p></div><button class="sw" role="switch" id="fol" aria-label="Follow the leader" aria-checked="${pref.follow}"></button></div>${L.st(S, 'buyer') || L.st(S, 'mason') || L.st(S, 'scholar') ? `<div class="set"><div><b>Let the crews work</b><p>They buy for you. Switch them off to save up.</p></div><button class="sw" role="switch" id="crew" aria-label="Let the crews work" aria-checked="${S.crew}"></button></div>` : ''}
      <div class="set wrap"><div><b>Play on another device</b><p>Take your game with you, or bring one here.</p></div><div class="row"><button class="soft" id="copy">Copy my game</button><button class="soft" id="bring">Bring a game here</button></div></div><div id="bringbox" hidden><textarea id="code" aria-label="Paste your copied game here" placeholder="Paste your copied game here" spellcheck="false"></textarea><div class="row"><button class="go" id="paste">Play this game</button></div></div><p id="codemsg" role="status"></p>
      <div class="set wrap"><div><b>Start from the very beginning</b><p id="wipet">Clears everything on this device, cars and trophies too.</p></div><button class="soft hold" id="wipe"><span>Hold to start over</span></button></div><p style="font-size:13px;margin-top:12px">Keys: space cheers, 1 to 6 buy, R opens research, M the map.</p></div>`;
      flip('snd', () => { pref.sound = !pref.sound; Sound.set({ on: pref.sound, vol: pref.vol / 100 }); return pref.sound; }); flip('fol', () => pref.follow = !pref.follow); if ($('crew')) flip('crew', () => S.crew = !S.crew); $('vol').oninput = e => { pref.vol = +e.target.value; keepPref(); Sound.set({ on: pref.sound, vol: pref.vol / 100 }); };
      $('copy').onclick = async () => { const code = btoa(pack()); try { await navigator.clipboard.writeText(code); put($('codemsg'), 'Copied. Open Learner Driver on the other device, choose “Bring a game here” and paste.'); } catch { $('bringbox').hidden = false; $('code').value = code; $('code').select(); put($('codemsg'), 'This browser would not copy it. Select the text and copy it yourself.'); } };
      $('bring').onclick = () => { $('bringbox').hidden = !$('bringbox').hidden; if (!$('bringbox').hidden) $('code').focus(); };
      let sure = false; $('code').oninput = () => { sure = false; put($('paste'), 'Play this game'); };
      $('paste').onclick = () => { let d = null, late = false; try { const x = JSON.parse(atob($('code').value.trim())); late = isNewer(x); d = L.restore(x); } catch {} if (!d || late) { put($('codemsg'), late ? 'That game is from a newer version. Nothing changed.' : 'That does not look like a copied game. Nothing changed.'); return; } if (!sure) { sure = true; put($('paste'), 'Replace the game here?'); put($('codemsg'), `The copied game has earned ${fmt(d.earned)} and won ${many(d.tro.length, 'trophy').replace('trophys', 'trophies')}. The one here has earned ${fmt(S.earned)}.`); return; } wiped = true; try { localStorage.setItem(KEY, JSON.stringify(d)); location.reload(); } catch { wiped = false; put($('codemsg'), 'This browser is blocking storage, so the game could not be loaded.'); } };
      const b = $('wipe'); let t = 0; const go = () => { wiped = true; try { for (const k of [KEY, SPARE, KEY + '-before-3']) localStorage.removeItem(k); } catch {} location.reload(); }, down = () => { if (t) return; b.classList.add('on'); put($('wipet'), 'Keep holding. Let go to keep your game.'); t = setTimeout(go, 2000); }, up = () => { clearTimeout(t); t = 0; b.classList.remove('on'); if (!wiped && $('wipet')) put($('wipet'), 'Clears everything on this device, cars and trophies too.'); };
      b.onpointerdown = down; b.onpointerup = b.onpointerleave = b.onpointercancel = b.onblur = up; b.oncontextmenu = e => e.preventDefault(); b.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); down(); } }; b.onkeyup = up;
    },
  },
};
// What a quiet practice drive of the coming cup says. Asked at most every two seconds, because the AI changes with every run.
let guess = '', guessAt = -1e9; function outlook() { if (performance.now() - guessAt > 2000) { guessAt = performance.now(); const gap = game.forecast(); guess = gap === null ? 'It would not finish this road yet. Let it practise.' : gap <= 0 ? 'You look ready to win.' : gap < 1.5 ? 'Very close. A good boost could win it.' : `About ${Math.round(gap)} seconds behind the winner. More practice, tyres and engine help.`; } return guess; }
const mine = (a, b) => a >= b ? 'Quick enough' : `${Math.round(a / b * 100)}% of theirs`;
function flip(id, f) { $(id).onclick = () => { const on = f(); $(id).setAttribute('aria-checked', on); Sound.play('tap'); keepPref(); save(); }; }
const stars_ = treePage(L.STARS, { verb: 'Take for', level: k => L.st(S, k), cost: k => L.starCost(S, k), seen: k => L.starSeen(S, k), money: () => S.star, buy: k => game.buyStar(k), top: () => top_('Rebirth', 'Begin again in the meadow. Your AI, cars, trophies and stars come with you.', `<div class="has"><i>${icon('star')}</i><b></b></div>`) + `<div class="gain"><div class="big" id="sg"></div><p id="sgt"></p><button class="go" id="again">Rebirth</button></div>` });
function reborn(n) { // the sky turns lilac, the meadow comes back, and the stars wait to be spent
  save(); Sound.play('rebirth'); shown = 0; sheet.close(); closePlot(); const f = document.createElement('div'); f.id = 'fade'; document.body.append(f); shout(`+${many(n, 'star')}`, 'A new life begins'); setTimeout(() => f.remove(), 2600); setTimeout(() => Scene.fireworks(8), 1200); setTimeout(() => { if (!game.race && !page && !stopped && !$('ask').open) open('rebirth'); }, calm ? 600 : 3200); ui();
}
PAGES.rebirth = { make() { stars_.make(); let sure = 0; $('again').onclick = () => { const now = Date.now(); if (now - sure < 600) return; if (now - sure > 4000) { sure = now; put($('again'), 'Sure? Tap again'); setTimeout(() => { if ($('again')) put($('again'), 'Rebirth'); }, 4000); return; } const n = game.rebirth(); if (n) reborn(n); };}, shown: () => stars_.shown(), tick() { stars_.tick(); const n = L.starGain(S); put($('sg'), `+${many(n, 'star')}`); $('again').disabled = n < 1; put($('sgt'), n < 1 ? S.rebirths ? 'Earn 100M in this life to begin again.' : 'Earn 100M to begin again with stars.' : `Credits, stops, upgrades and ${L.st(S, 'shelf') ? 'worlds' : 'most research'} start over. The more you earned, the more stars.`); } };

// The live network: what the leader senses, its neurons and its two outputs.
function drawNet(c) {
  const el = $('net'); if (!el || !c) return; const w = el.clientWidth, h = el.clientHeight, d = Math.min(devicePixelRatio || 1, 2); if (el.width !== Math.round(w * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d); } const q = el.getContext('2d'); q.setTransform(d, 0, 0, d, 0, 0); q.clearRect(0, 0, w, h);
  const n = L.net(S), b = c.brain, ins = [...Array(n.rays).keys(), L.MAXR, ...(n.sense ? [L.MAXR + 1] : [])], y = (i, k) => 24 + (h - 48) * (k === 1 ? .5 : i / (k - 1)), x = [34, w * .47, w - 76], line = (x0, y0, x1, y1, v) => { const a = Math.min(1, Math.abs(v) / 2.6); if (a < .05) return; q.globalAlpha = .12 + a * .75; q.strokeStyle = v > 0 ? '#c0623d' : '#5d8ba0'; q.lineWidth = .5 + a * 2.6; q.beginPath(); q.moveTo(x0, y0); q.bezierCurveTo((x0 + x1) / 2, y0, (x0 + x1) / 2, y1, x1, y1); q.stroke(); }, dot = (x, y, v) => { q.globalAlpha = 1; q.fillStyle = '#fbfaf7'; q.beginPath(); q.arc(x, y, 9.5, 0, 7); q.fill(); q.fillStyle = v > 0 ? '#c0623d' : '#5d8ba0'; q.beginPath(); q.arc(x, y, 1.5 + 6 * Math.min(1, Math.abs(v)), 0, 7); q.fill(); };
  for (let j = 0; j < n.hidden; j++) { ins.forEach((i, a) => line(x[0], y(a, ins.length), x[1], y(j, n.hidden), b[j * L.IN + (i > L.MAXR ? i + 1 : i)] * c.inp[i])); for (let k = 0; k < 2; k++) line(x[1], y(j, n.hidden), x[2], h * (.32 + k * .36), b[L.IN * L.MAXH + k * (L.MAXH + 1) + j] * c.hid[j]); }
  ins.forEach((i, a) => dot(x[0], y(a, ins.length), c.inp[i])); for (let j = 0; j < n.hidden; j++) dot(x[1], y(j, n.hidden), c.hid[j]); q.font = '600 13px Archivo,Arial,sans-serif'; q.textBaseline = 'middle'; ['Steer', 'Pedals'].forEach((t, k) => { const yy = h * (.32 + k * .36); dot(x[2], yy, c.out[k]); q.fillStyle = '#3f3c38'; q.fillText(t, x[2] + 16, yy); });
}

// ---------- Races ----------
let raceClock = 0, raceFast = false, raceDone = false;
const youOf = R => R.cars.find(e => e.you);
function practise() { if (!game.practise()) return; Sound.play('go'); if (!S.seen.practise) { S.seen.practise = 1; toast('loop', 'Practising the hard spot', 'For three runs, everybody starts just before it.'); } ui(); }
$('drill').onclick = practise; $('run').onclick = () => open('ai');
function race(day) { if (!(day === 'show' ? game.startShow() : game.startRace(day))) return; $('push').hidden = !!game.race.show; if (sheet.open) sheet.close(); closePlot(); save(); document.body.classList.add('racing'); fly = null; nextFly = Math.max(nextFly, 12); $('balloon').hidden = true; $('racebar').hidden = false; $('lights').hidden = false; raceClock = calm ? -1 : -2.4; raceFast = raceDone = false; beep = 9; ui(); $('push').focus({ preventScroll: true }); }
let beep = 9;
$('push').onclick = () => { if (raceClock >= 0 && game.push()) { Sound.play('frenzy'); const c = youOf(game.race).car; if (!calm) Scene.burst(c.x, c.y, 'star'); } }; $('skip').onclick = () => { raceFast = true; };
function showResult(R) { // how far each copy got
  const whole = R.track.N * L.RACE_LAPS, far = e => `${Math.min(99, Math.max(0, Math.round(e.car.top / whole * 100)))}% of the way`; Sound.play('finish');
  ask(`<h1 id="ah">Then and now</h1><ol>${R.order.map(e => `<li class="${e.you ? 'you' : ''}"><span>${e.name}</span><span style="flex:none;text-align:right">${e.finish ? clock(e.finish) : far(e)}<br><small>${e.crashes ? many(e.crashes, 'crash').replace('crashs', 'crashes') : 'No crashes'}</small></span></li>`).join('')}</ol><p>Same car, same road. Only the learning is different.</p><button class="go" data-close autofocus>Back to the track</button>`);
  $('ask').addEventListener('close', () => { if (stopped) return; game.endRace(); document.body.classList.remove('racing'); $('racebar').hidden = true; if (S.away) game.collectAway(); ui(); }, { once: true });
}
function result() {
  const R = game.race; if (!R) return; if (R.show) { showResult(R); return; } if (!R.won) Sound.play('lose'); save(); const you = youOf(R), C = R.car && L.CARS.find(c => c.id === R.car), names = ['', 'first', 'second', 'third', 'last'];
  ask(`<h1 id="ah">${R.won ? 'You won!' : `You came ${names[R.place]}`}</h1><ol>${R.order.map((e, i) => `<li class="${e.you ? 'you' : ''}"><b>${i + 1}</b><span>${e.name}</span><span style="flex:none">${e.finish ? clock(e.finish) : 'Still driving'}</span></li>`).join('')}</ol>${R.prize ? `<div class="big">+${fmt(R.prize)}</div>` : ''}${R.star ? `<p style="margin:2px">and ${many(R.star, 'star')}</p>` : ''}${C ? `<canvas id="won"></canvas><p style="margin-top:0"><b style="color:var(--ink)">New car: ${C.name}</b><br>${C.perk}</p>` : R.won ? '<p></p>' : `<p>${R.crashes ? `Your AI went off ${R.crashes === 1 ? 'once' : R.crashes + ' times'}. More runs, wider roads or sharper eyes help.` : L.carReady(S) >= 1.2 ? 'A clean drive, but a careful one. Your car is quick enough, so let your AI practise for some more runs.' : 'A clean drive, just too slow. Better tyres and engine help, and Boost on the straights.'}</p>`}<div class="row">${R.won ? '' : '<button class="soft" data-re>Race again</button>'}<button class="go" data-close autofocus>${R.opens ? `Drive to the ${L.WORLDS[R.opens].name}` : 'Back to the track'}</button></div>`);
  if (C) Scene.portrait($('won'), C.id); const d = $('ask'), again = d.querySelector('[data-re]'); let re = false; if (again) again.onclick = () => { re = true; d.close(); };
  d.addEventListener('close', () => { if (stopped) return; const { day, opens } = R; game.endRace(); if (S.away) { const n = game.collectAway(); toast('moon', `+${fmt(n)} credits`, 'Earned while you were away.'); } document.body.classList.remove('racing'); $('racebar').hidden = true; if (C && (C.pay || !S.cars.some(c => L.CARS.find(x => x.id === c).pay))) game.drive(C.id); if (re) { race(day); return; } if (opens && game.travel(opens)) arrive(); save(); ui(); }, { once: true });
}
function arrive() { closePlot(); const w = L.worldOf(S), k = Object.values(L.BUILD).filter(b => b.need === S.world && S.world === S.top && S.world).map(b => b.name); shout(w.name, w.note); if (k.length) setTimeout(() => toast('gate', 'New to build: ' + k.join(' and ').toLowerCase(), 'Tap any plot to see it.'), 1900); save(); ui(); }

// ---------- Balloons ----------
let fly = null, nextFly = 45; const ballast = () => (50 + Math.random() * 50) / (1 + L.lv(S, 'windy') * .25);
function drift(dt) { if (game.race || !live || !S.seen.cheer) return; if (!fly) { nextFly -= dt; if (nextFly > 0) return; fly = { x: -80, y: innerHeight * (.18 + Math.random() * .3), t: 0 }; $('balloon').hidden = false; } fly.t += dt; fly.x += (calm ? 34 : 44) * dt * Math.max(1, innerWidth / 900); const y = fly.y + (calm ? 0 : Math.sin(fly.t * 1.4) * 16); $('balloon').style.transform = `translate(${fly.x}px,${y}px)`; if (fly.x > innerWidth + 20) { fly = null; $('balloon').hidden = true; nextFly = ballast(); } }
$('balloon').onclick = () => { if (!fly) return; fly = null; $('balloon').hidden = true; nextFly = ballast(); if (L.lv(S, 'basket')) { gift(); setTimeout(gift, 700); } else gift(); };
function gift() { const b = game.balloon(); Sound.play('balloon'); if (b.kind === 'cash') toast('coin', `+${fmt(b.n)} credits`, 'A gift from a fan.'); else if (b.kind === 'data') toast('data', `+${fmt(b.n)} data`, 'Somebody dropped their notes.'); else if (b.kind === 'rush') toast('up', 'Triple pay', `Everything pays three times over for ${b.n} seconds.`); else toast('speed', 'Double speed', `The whole track runs twice as fast for ${b.n} seconds.`); save(); ui(); }

// ---------- Goals ----------
$('goal').onclick = () => { const g = game.goal(); if (!g) { hint(); return; } Sound.play('coins'); toast('check', 'Goal reached', `+${fmt(g.n)} credits, +${fmt(g.data)} data`); if (!calm) kick($('goal'), 'pop'); save(); ui(); };
function hint() { // a goal that is not done yet shows where to look
  const t = L.goalOf(S).text, near = (id, text) => { const e = typeof id === 'string' ? $(id) : id; if (e.hidden) return; const b = e.getBoundingClientRect(); nudge = { at: [b.left + b.width / 2, b.top - 16], text, until: performance.now() + 4000 }; coach(); };
  if (/cup|Reach the|Travel/.test(t)) S.seen.map && open('map'); else if (/research/.test(t)) S.seen.tree && open('tree'); else if (/Rebirth/.test(t)) S.seen.rebirth ? open('rebirth') : toast('star', 'Not yet', 'Earn 100M in this life first.');
  else if (/frenzy|Cheer/.test(t)) near('cheer', 'Hold to cheer'); else if (/ticket price/.test(t)) near(docks[0], 'Raise the ticket price here'); else if (/cars/.test(t)) near(docks[1], 'More cars here'); else if (/balloon/.test(t)) toast('balloon', 'Watch the sky', 'A balloon drifts past now and then. Tap it.'); else if (/Finish/.test(t)) toast('flag', 'They get there by themselves', 'More cars and research help them learn faster.');
  else { const empty = S.plots.findIndex((p, i) => !p && i < S.open), top = S.plots.reduce((a, p, i) => p && (a < 0 || p.l > S.plots[a].l) ? i : a, -1); sel = /plot/.test(t) ? Math.min(S.open, 11) : /Raise/.test(t) && top >= 0 ? top : empty >= 0 ? empty : S.open - 1; if (/ring/.test(t) && S.plots[sel]) $('plot').dataset.change = sel; showPlot(); $('plot').dataset.change = ''; }
}
let nudge = null;

// ---------- What is on screen: things appear when they first matter ----------
const SHOWN = [ // key, element, when it first appears, what is said
  ['money', $('purse'), () => S.earned > 0], ['shop', $('dock'), () => S.plots.some(Boolean)], ['tickets', docks[0], () => S.plots.some(Boolean)], ['cheer', $('cheer'), () => S.lv.tickets >= 2 || S.earned > 150], ['goal', $('goal'), () => S.lv.tickets >= 1],
  ['cars', docks[1], () => S.earned > 90], ['crowd', docks[2], () => S.earned > 220], ['plot2', document.createElement('i'), () => S.earned > 200], ['speed', docks[3], () => S.earned > 500], ['tyres', docks[4], () => S.earned > 1200], ['engine', docks[5], () => S.earned > 1200], ['many', $('many'), () => S.lv.tickets >= 12],
  ['data', $('data'), () => S.plots.some(Boolean) && (S.data >= 5 || S.allData >= 15), 'data', 'Your cars bring back data', 'Open Research to spend it.'], ['tree', railOf('tree'), () => S.plots.some(Boolean) && (S.data >= 5 || S.allData >= 15)], ['run', $('run'), () => S.gen >= 1], ['map', railOf('map'), () => S.allPassed > 0, 'map', 'You can race now', 'Look at the map.'], ['ai', railOf('ai'), () => S.gen >= 4 && S.plots.some(Boolean)], ['trophies', railOf('trophies'), () => S.tro.length > 1], ['garage', railOf('garage'), () => S.cars.length > 1], ['star', $('star'), () => S.allStar > 0], ['rebirth', railOf('rebirth'), () => S.allStar > 0 || L.starGain(S) > 0, 'star', 'You can be reborn', 'Begin again with stars that last forever.'],
];
function railOf(p) { return document.querySelector(`[data-open=${p}]`); }
let shown = S.credits, live = !!loaded.s && (S.gen > 0 || S.plots.some(Boolean));
function reveal(first) { for (const [k, el, when, art, title, text] of SHOWN) { if (!S.seen[k] && live && when()) { S.seen[k] = 1; if (!first && !calm) kick(el, 'pop', 700); if (!first && title) toast(art, title, text); } el.hidden = !S.seen[k]; } }
function ui() { // everything outside the scene, a few times a second
  reveal(); const R = game.race;
  put($('rate'), `${fmt(S.rate)} a second`); const fx = []; if (S.rush > 0) fx.push(`Triple pay · ${Math.ceil(S.rush)} s`); if (S.turbo > 0) fx.push(`Double speed · ${Math.ceil(S.turbo)} s`); if (game.frenzy > 0) fx.push(`Frenzy ×${+L.frenzyPay(S).toFixed(1)} · ${Math.ceil(game.frenzy)} s`); const t = fx.map(x => `<span>${x}</span>`).join(''); htm($('fx'), t); document.body.classList.toggle('dark', Scene.tint(R ? R.world : S.world).dark);
  put($('data').querySelector('b'), fmt(S.data)); put($('star').querySelector('b'), fmt(S.star));
  for (const b of docks) { const k = b.dataset.k, l = S.lv[k], u = L.DOCK[k], d = deal(l => L.dockCost(S, k, l), l, u.max), end = l >= u.max, can = !end && S.credits >= d.sum; b.classList.toggle('can', can); put(b.querySelector('.lv'), l); put(b.querySelector('.ct'), end ? 'Max' : fmt(d.sum)); b.setAttribute('aria-label', `${u.name}, level ${l}. ${end ? 'At its best' : `Costs ${fmt(d.sum)}`}`); }
  document.body.classList.toggle('few', docks.filter(b => !b.hidden).length < 3);
  const g = L.goalOf(S), done = g.at >= g.target; put($('goal').querySelector('b'), g.text); put($('goal').querySelector('small'), done ? 'Done! Tap for your reward' : g.target > 1 ? `Goal, ${fmt(g.at)} of ${fmt(g.target)}` : 'Goal'); if ($('goal').classList.toggle('done', done) !== ui.done) { ui.done = done; $('goal').querySelector('.ring').innerHTML = done ? icon('gift') : ''; } $('goal').querySelector('.ring').style.setProperty('--p', g.at / g.target * 100);
  if (S.gen) { const run = $('run'), D = game.drill, p = S.isPassed ? 1 : game.far / (L.laps(S) * game.track.N); put(run.querySelector('.lv'), S.level); put(run.querySelector('b'), S.level ? 'Driver level ' + S.level : 'Learning to drive'); run.querySelector('.bar i').style.width = p * 100 + '%';
    put(run.querySelector('small'), S.isPassed ? S.stay ? 'Finished. Staying on this road.' : `Finished! A harder road in ${many(Math.max(1, game.passedAt + 3 - S.trackGen), 'run')}` : D ? `Practising the hard spot, ${many(D.left + 1, 'run')} left` : `Run ${S.trackGen + 1} on this road, best ${Math.round(p * 100)}%`);
    const hot = !S.isPassed && S.trackGen >= 3 && S.plots.some(Boolean) && (D ? null : game.hot()); $('drill').hidden = !hot || !!R; if (hot) put($('drill'), 'Practise the hard spot'); spot = D ? { ...posOf(D.at) } : hot || null; }
  const near = Object.keys(L.TREE).filter(k => L.seen(S, k) && S.data >= L.treeCost(S, k)).length, badge = (p, n) => { const e = railOf(p); n ? e.dataset.n = n : delete e.dataset.n; }; badge('tree', near > 9 ? '9+' : near); const fee = L.cupFee(S); badge('map', !S.won && S.isPassed && S.credits >= fee && fee >= 0 && !game.race ? '!' : S.won && S.world === S.top && S.world === L.WORLDS.length - 1 ? '!' : 0); badge('rebirth', Object.keys(L.STARS).filter(k => L.starSeen(S, k) && S.star >= L.starCost(S, k)).length); badge('garage', S.seen.garage && !S.seen.vgarage ? '!' : 0);
  tickLots(); tickPlot(); if (page) PAGES[page].tick?.(); coach();
  document.body.classList.toggle('frenzy', game.frenzy > 0 && !R); put($('cheer').querySelector('b'), game.frenzy > 0 ? `Frenzy ${Math.ceil(game.frenzy)}` : game.rest > 0 ? `Breather ${Math.ceil(game.rest)}` : 'Cheer'); $('cheer').classList.toggle('rest', !game.frenzy && game.rest > 0);
  if (R) { const o = [...R.cars].sort((a, b) => (a.finish || 1e9) - (b.finish || 1e9) || b.car.prog - a.car.prog), i = o.findIndex(e => e.you); if (R.show) o.sort((a, b) => (a.finish || 1e9) - (b.finish || 1e9) || b.car.top - a.car.top); put($('place').querySelector('b'), ['1st', '2nd', '3rd', '4th'][i]); put($('place').querySelector('small'), `Lap ${Math.min(L.RACE_LAPS, youOf(R).car.lap + 1)} of ${L.RACE_LAPS}`); htm($('order'), o.map((e, i) => `<li class="${e.you ? 'you' : ''}">${i + 1}. ${e.name}</li>`).join('')); [...document.querySelectorAll('.pips i')].forEach((e, i) => e.classList.toggle('on', R.push > i * .25 + .01)); $('push').disabled = R.push < .25; $('skip').disabled = raceFast; }
}
let spot = null; const posOf = i => ({ x: game.track.px[i], y: game.track.py[i] });
// One hint at a time for the first minutes, pointing at the thing itself.
function coach() {
  const c = $('coach'), R = game.race; let at = null, text = '';
  const fresh = !S.seen.vrebirth; if (nudge && performance.now() > nudge.until) nudge = null;
  if (live && !R && !page && nudge) { at = nudge.at; text = nudge.text; } else if (live && !R && !page && sel < 0) {
    if (!S.plots.some(Boolean) && S.credits < L.levelCost(S, 'gate', 0) && fresh) { const t = game.track, p = Scene.screen(t.px[t.start], t.py[t.start]); at = [p.x, p.y - 30]; text = S.crashes > 20 ? 'Every run they get a little better' : 'They learn by crashing. Watch.'; } else
    if (!S.plots.some(Boolean) && S.credits >= L.levelCost(S, 'gate', 0) && fresh) { const p = Scene.at(0); at = [p.x, p.y - 34]; text = 'Tap here to build your first stop'; }
    else if (S.lv.tickets < 1 && S.seen.tickets && S.credits >= L.dockCost(S, 'tickets') && fresh) { const r = docks[0].getBoundingClientRect(); at = [r.left + r.width / 2, r.top - 16]; text = 'Raise the ticket price'; }
    else if (S.cheers < 3 && S.seen.cheer && fresh) { const r = $('cheer').getBoundingClientRect(); at = [r.left + r.width / 2, r.top - 18]; text = 'Hold to cheer. A full ring sets off a frenzy'; }
    else if (!$('drill').hidden && !S.seen.practise) { const r = $('drill').getBoundingClientRect(), low = r.top > innerHeight / 2; at = [r.left + r.width / 2, low ? r.top - 16 : r.bottom + 62]; text = 'Many crash in one place. Let them practise it'; }
    else if (!S.seen.teach && S.gen > 4 && leader && leader.alive && leader.top > 25) { const p = Scene.screen(leader.x, leader.y); at = [p.x, p.y - 34]; text = 'Tap a good car. The others will copy it'; }
  }
  if (!$('tip').hidden) at = null; c.hidden = !at; if (at) { put(c, text); const w = c.offsetWidth / 2 + 8; const x = L.clamp(at[0], w, innerWidth - w); c.style.left = x + 'px'; c.style.setProperty('--ax', L.clamp(at[0] - x, 24 - w, w - 24) + 'px'); c.style.top = Math.max(70, at[1]) + 'px'; }
}

// ---------- The main loop ----------
const FASTEST = 12; // beyond this the cars would only flicker, so extra speed is paid out instead
let grade = 0, last = 0, acc = 0, uiAt = 0, saveAt = 0, leader = null, sumPay = new Map(), payAt = 0, softThrill = 0;
const kinds = ['Mabel', 'Otto', 'Priya', 'lead'];
function remember(cars) { for (const c of cars) { c.ox = c.x; c.oy = c.y; c.oa = c.a; } }
function hear() { // what the simulation reports
  for (const e of game.events) {
    if (e.type === 'pay') { const k = Math.round(e.x / 70) + ':' + Math.round(e.y / 70), o = sumPay.get(k); if (o) { o.n += e.n; o.big = o.big || e.big; } else sumPay.set(k, { ...e }); }
    else if (e.type === 'stop') { Scene.stop(e.j); if (page === '' && Math.random() < .25) Sound.play('cash'); }
    else if (e.type === 'saved' && !calm) Scene.burst(e.x, e.y, 'saved'); else if (e.type === 'off') { Sound.play('crash'); if (!calm) Scene.burst(e.x, e.y, 'crash'); }
    else if (e.type === 'line' && !calm) Scene.burst(e.x, e.y, 'line');
    else if (e.type === 'record') { if (!page && !calm) { Scene.pop(e.x, e.y, `New best ${Math.round(e.p * 100)}%`, true); Scene.burst(e.x, e.y, 'saved'); } }
    else if (e.type === 'learned') { if (!/^level/.test(e.id)) { Sound.play('trophy'); toast('brain', 'It learned something: ' + e.name.toLowerCase(), `${e.text} +${fmt(e.n)} data.`); } }
    else if (e.type === 'easier') toast('road', S.allPassed ? 'That road was too hard for now' : 'Stuck, so here is another road', 'It keeps all it has learned.');
    else if (e.type === 'level') grade = e.n;
    else if (e.type === 'pass') { const up = grade ? `Driver level ${grade}. ` : ''; grade = 0; Sound.play('finish'); if (!page && S.allPassed > 3 && e.streak % 5) toast('flag', up || 'Track finished', `+${fmt(e.n)} credits, +${fmt(e.data)} data`); else if (!page) shout(e.streak > 1 ? up && S.allPassed > 1 ? up.slice(0, -2) : `${e.streak} quick finishes in a row` : S.allPassed === 1 ? 'It can drive!' : 'Track finished', `+${fmt(e.n)} credits, +${fmt(e.data)} data`); save(); }
    else if (e.type === 'frenzy') { Sound.play('frenzy'); shout('Frenzy!', `Everything pays ×${+L.frenzyPay(S).toFixed(1)}`); }
    else if (e.type === 'star') { Sound.play('trophy'); const i = game.stopAt(e.i); if (!calm) Scene.burst(game.track.px[i], game.track.py[i], 'star'); }
    else if (e.type === 'trophy') { Sound.play('trophy'); toast('cup', `Trophy: ${e.name}`, `${e.goal}. All pay +${3 + L.st(S, 'fame')}%.`); if (!page) Scene.fireworks(3); save(); }
    else if (e.type === 'track' && sel >= 0) setTimeout(putPlot, 60);
  }
  game.events.length = 0;
}
function pads() { const w = innerWidth, h = innerHeight; if (game.race) return w < 760 ? [40, 10, 110, 10] : [40, 40, 110, 40]; if (!live) return w < 760 ? [30, 14, 270, 14] : [40, 60, 290, 60]; return w < 760 ? [h > 700 ? 160 : 100, 64, 168, 8] : h < 560 ? [16, 60, 90, 150] : [74, 96, 146, w > 1200 ? 110 : 60]; }
const grid = (t, n) => { const i = (t.start - 2 - n * 2 + t.N * 2) % t.N, a = t.ang[i], o = n % 2 ? 9 : -9; return { x: t.px[i] - Math.sin(a) * o, y: t.py[i] + Math.cos(a) * o, a, i, ox: undefined }; }; // how the cars wait on the first screen
function scene(dt, now) {
  const R = game.race, t = R ? R.track : game.track, cars = R ? R.cars.map((e, i) => ({ car: e.car, kind: R.show ? kinds[e.you ? 3 : i] : kinds[i], label: R.show ? e.name : '', wait: e.wait > 0 })) : [];
  if (R) leader = youOf(R).car; else {
    const ok = leader && leader.alive && game.cars.includes(leader); let top = null; for (const c of game.cars) if (c.alive && (!top || c.top > top.top)) top = c; if (!ok || (top && top.top > leader.top + 5)) leader = top || game.cars[0];
    for (const c of game.cars) cars.push({ side: c === leader || !live ? 0 : (cars.length * 37 % 7 - 3) * 2, car: live ? c : { ...c, ...grid(t, cars.length) }, kind: !c.alive && !c.done ? 'ghost' : c === leader ? 'lead' : c.gold ? 'gold' : 'learner' + cars.length % 4 });
  }
  softThrill += ((game.frenzy > 0 ? 1 : game.thrill) - softThrill) * Math.min(1, dt * 4); $('cheer').style.setProperty('--t', Math.round((game.frenzy > 0 ? game.frenzy / (8 + L.lv(S, 'frenzy') * 2) : game.thrill) * 100));
  Scene.draw({ track: t, world: R ? R.world : S.world, cars, lead: leader, mix: L.clamp(acc, 0, 1), dt, now, calm, follow: pref.follow && live, pad: pads(), race: !!R, skin: S.car, thrill: softThrill, frenzy: game.frenzy > 0, fans: 14 + 90 * Math.log10(1 + S.lv.crowd * 3), learn: R || !live ? null : { marks: S.isPassed ? [] : game.crashes, run: S.trackGen, far: S.isPassed || game.far >= L.laps(S) * t.N - 3 ? 0 : Math.round(game.far) % t.N, hot: spot, busy: !!game.drill }, rays: pref.beams && !R ? L.net(S).rays : 0, sel: R ? -1 : sel, swap: swapping,
    plots: R ? [] : S.plots.map((p, i) => ({ i: game.stopAt(i), kind: p ? p.k : null, l: p ? p.l : 0, state: p ? 'built' : !live ? 'hidden' : i < S.open ? 'open' : i === S.open && S.seen.plot2 ? 'next' : 'hidden' })) });
}
function frame(now) {
  requestAnimationFrame(frame); if (stopped) return; const gone = (now - last) / 1000, dt = Math.min(.1, gone); last = now; if (!dt) return;
  if (live) { if (gone > 60) wasAway(gone); else if (gone > 1 && !game.race) game.earn(S.calm * (gone - .1)); } const R = game.race, begin = performance.now();
  if (R) {
    if (!raceDone) { raceClock += dt; if (raceClock < 0) { const n = Math.ceil(-raceClock / .8); put($('lights'), n); if (n !== beep) { beep = n; Sound.play('light'); } } else { if (!$('lights').hidden) { $('lights').hidden = true; Sound.play('go'); } acc += dt * (raceFast ? 8 : 1.6) / L.DT; if (R.pushing > 0 && !calm) Scene.burst(youOf(R).car.x, youOf(R).car.y, 'boost'); while (acc >= 1 && !R.over) { acc--; if (acc < 1) remember(R.cars.map(e => e.car)); game.stepRace(); } if (R.over) { raceDone = true; if (R.won) { Sound.play('win'); shout('You won!', L.WORLDS[R.world].name); Scene.fireworks(8); } setTimeout(result, R.won ? 1500 : 500); } } }
  } else if (live && !document.querySelector('#ask[open]')) {
    const v = L.trackSpeed(S, game.thrill), sim = Math.min(v, FASTEST) * (game.live === 1 && game.cars.length > 1 ? game.cars.some(c => !c.alive && c.top > leader.top) ? 3 : 1.5 : 1); game.extra = v / Math.min(v, FASTEST); acc += dt * sim / L.DT; while (acc >= 1) { acc--; if (acc < 1) remember(game.cars); game.step(); if (performance.now() - begin > Math.max(11, dt * 400)) { const lost = Math.floor(acc); if (lost > 0) { game.pay(S.rate * lost * L.DT / sim); acc -= lost; } break; } } // a slow device drops time instead of frames
    game.tick(dt); drift(dt);
  }
  hear();
  if (now - payAt > 260) { payAt = now; if (!page) [...sumPay.values()].sort((a, b) => b.n - a.n).slice(0, innerWidth < 760 ? 3 : 5).forEach((o, i) => Scene.pop(o.x, o.y, '+' + fmt(o.n), !!o.big && i < 1)); sumPay.clear(); }
  shown += (S.credits - shown) * Math.min(1, dt * 12); if (Math.abs(S.credits - shown) < Math.max(1, S.credits * .002)) shown = S.credits; put($('cr'), fmt(Math.floor(shown)));
  scene(dt, now); if (now - uiAt > 150) { uiAt = now; ui(); } if (page === 'ai') drawNet(leader); if (Date.now() - saveAt > 5000 && live) { saveAt = Date.now(); save(); }
}

// ---------- Coming and going ----------
function wasAway(sec) { if (sec < 60) return; game.addAway(sec); if (game.race) return; const a = S.away; if (!a) return; if (a.sec < 300) { const n = game.collectAway(); toast('moon', `+${fmt(n)} credits`, 'Earned while you looked away.'); return; } save(); if (sheet.open) sheet.close(); const w = L.awayTerms(S); ask(`<h1 id="ah">Welcome back</h1><p>You were away for ${time(a.sec)}. Your cars kept driving${a.paid < a.sec - 60 ? ` for ${time(a.paid)}` : ''}, at ${Math.round(w.share * 100)}% pay.</p><div class="big">+${fmt(a.got)}</div><p></p><button class="go" data-close>Collect</button>`); $('ask').addEventListener('close', () => { if (stopped) return; if (game.collectAway()) Sound.play('coins'); save(); ui(); }, { once: true }); }
addEventListener('storage', e => { if ((e.key === KEY || e.key === null) && !stopped) halt('Learner Driver is open in another tab', 'This tab has stopped, so the two cannot overwrite each other.'); });
addEventListener('pagehide', () => { if (live) save(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && live) save(); }); addEventListener('resize', () => { if (sel >= 0) setTimeout(showPlot, 60); });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || !live || $('ask').open) return; if (game.race) { if (e.key === ' ' && document.activeElement !== $('push') && document.activeElement !== $('skip')) { e.preventDefault(); $('push').click(); } return; }
  if (e.key === 'Escape' && sel >= 0) { closePlot(); return; } if (page || /INPUT|TEXTAREA/.test(e.target.tagName)) return; const n = +e.key;
  if (n >= 1 && n <= 6 && !docks[n - 1].hidden) { if (game.buy(docks[n - 1].dataset.k, bulk)) Sound.play('buy', S.lv[docks[n - 1].dataset.k] % 12); else Sound.play('no'); ui(); } else if (e.key === ' ' && e.target.tagName !== 'BUTTON' && S.seen.cheer) { e.preventDefault(); const r = $('cheer').getBoundingClientRect(); cheer(r.left + 49, r.top); } else if (/^r$/i.test(e.key) && S.seen.tree) open('tree'); else if (/^m$/i.test(e.key) && S.seen.map) open('map');
});
$('start').onclick = () => { $('hello').hidden = true; Sound.play('go'); Scene.intro(() => { live = true; document.body.classList.remove('fresh'); save(); ui(); }); }; // the road unrolls and the cars drop on it, then the first run starts
if (loaded.newer) halt('This game was played in a newer version', 'Reload the page to get it. Nothing has been changed.');
else {
  Sound.set({ on: pref.sound, vol: pref.vol / 100 }); if (live) document.body.classList.remove('fresh'); else if (S.moved) { live = true; document.body.classList.remove('fresh'); } else $('hello').hidden = false;
  reveal(true); if (live) save();
  if (S.moved) { delete S.moved; save(); ask(`<h1 id="ah">Learner Driver has been rebuilt</h1><p>New worlds, new things to build, and a much bigger tree. Your trained AI and your trophies came with you${S.star ? `, and your old progress became ${many(S.star, 'star')}` : ''}.</p><button class="go" data-close>Have a look</button>`); }
  else if (loaded.s && savedAt) { if (S.away) { const a = S.away; S.away = null; game.earn(a.got); } wasAway((Date.now() - savedAt) / 1000); }
  if (school && S.gen && !$('ask').open && !game.race) ask(`<h1 id="ah">Driving school is open</h1><p>Roads now fill up with things your AI has to learn to avoid, and every driver level raises your pay. You can pick teachers, practise hard spots, and choose what makes each building special.</p><p>Your game is as you left it. Data spent on upgrades that no longer exist has been paid back.</p><button class="go" data-close>Let it learn</button>`);
  if (loaded.hurt) toast('book', loaded.s ? 'Your save was repaired' : 'Your save could not be read', loaded.s ? 'It was damaged, so the latest backup was used.' : 'A copy was kept. You are starting fresh.');
  ui(); requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
}

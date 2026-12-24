// Packs the game into ../index.html, the hosted game: one page with no outside requests. Usage: node build.js
const fs = require('fs'), at = f => __dirname + '/' + f, read = f => fs.readFileSync(at(f), 'utf8');
const font = `/* Archivo, SIL Open Font License 1.1 */@font-face{font-family:Archivo;font-weight:400 900;font-stretch:75% 125%;font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(at('archivo-latin.woff2'), 'base64')}) format("woff2")}\n`;
const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath fill='%23fff' d='M0 0h32v32H0z'/%3E%3Cpath d='M0 0h16v16H0zM16 16h16v16H16z'/%3E%3C/svg%3E";
const swap = (s, find, put) => { if (s.split(find).length !== 2) throw Error('index.html changed, expected once: ' + find); return s.replace(find, () => put); };
let h = read('index.html');
h = swap(h, h.match(/<meta name="claude:search"[^>]*>/)[0], `<meta name="description" content="An incremental racing game where you never touch the wheel. Train a real neural network to drive.">\n<link rel="icon" href="${icon}">`);
h = swap(h, h.match(/<link rel="stylesheet" href="https:[^>]*>\n/)[0], '');
h = swap(h, '<link rel="stylesheet" href="style.css">', `<style>${font}${read('style.css')}</style>`);
for (const f of ['engine', 'scene', 'sound', 'ui']) { const js = read(f + '.js'); if (/<\/script/i.test(js)) throw Error(f + '.js contains a closing script tag'); h = swap(h, `<script src="${f}.js"></script>`, `<script>\n${js}</script>`); }
// Only the scripts packed here may run, and nothing may be loaded from elsewhere.
const hashes = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${require('crypto').createHash('sha256').update(m[1]).digest('base64')}'`);
h = swap(h, '<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${hashes.join(' ')}; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'">`);
fs.writeFileSync(at('../index.html'), h); console.log('../index.html', Math.round(h.length / 1024) + ' KB');

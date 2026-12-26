// Packs the game into ../index.html, the hosted game: one page with no outside requests. Usage: npm install, then node build.js
const fs = require('fs'), at = f => __dirname + '/' + f, read = f => fs.readFileSync(at(f), 'utf8');
const font = `/* This page contains three.js.\n${fs.readFileSync(at('../node_modules/three/LICENSE'), 'utf8')}*/\n/* The icons are from the Phosphor set.\n${fs.readFileSync(at('../node_modules/@phosphor-icons/core/LICENSE'), 'utf8')}*/\n/* Archivo, SIL Open Font License 1.1 */@font-face{font-family:Archivo;font-weight:400 900;font-stretch:75% 125%;font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(at('archivo-latin.woff2'), 'base64')}) format("woff2")}\n`;
const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%23c0623d'/%3E%3Cpath d='M6 20v-4l3-6h11l5 5 2 1v4z' fill='%23f9f7f3'/%3E%3Ccircle cx='11' cy='21' r='3' fill='%233f3c38'/%3E%3Ccircle cx='22' cy='21' r='3' fill='%233f3c38'/%3E%3C/svg%3E";
const swap = (s, find, put) => { if (s.split(find).length !== 2) throw Error('index.html changed, expected once: ' + find); return s.replace(find, () => put); };
let h = read('index.html');
h = swap(h, '<link rel="stylesheet" href="style.css"><link rel="stylesheet" href="lab.css"><link rel="stylesheet" href="school.css">', `<link rel="icon" href="${icon}">
<style>${font}${read('style.css')}${read('lab.css')}${read('school.css')}</style>`);
// world/ and three.js become one script that sets the global Scene.
const world = require('esbuild').buildSync({ entryPoints: [at('world/index.js')], bundle: true, minify: true, format: 'iife', write: false, legalComments: 'none', target: 'es2021' }).outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
// Only the icons named in the PH table of ui.js go in, as path data.
const table = read('ui.js').match(/const PH = \{[\s\S]*?\n\};/)[0], glyphs = {};
for (const n of new Set(Object.values(new Function(table + 'return PH')()))) glyphs[n] = [...fs.readFileSync(at(`../node_modules/@phosphor-icons/core/assets/${n.split('-').pop()}/${n}.svg`), 'utf8').matchAll(/<path d="([^"]+)"/g)].map(m => m[1]).join('');
for (const f of ['tree', 'engine', 'world', 'sound', 'ui', 'lab', 'school']) { const js = f === 'world' ? world : f === 'ui' ? swap(read('ui.js'), "'use strict';", `'use strict';\nconst GLYPH = ${JSON.stringify(glyphs)};`) : read(f + '.js'); if (/<\/script/i.test(js)) throw Error(f + '.js contains a closing script tag'); h = swap(h, `<script src="${f}.js"></script>`, `<script>\n${js}</script>`); }
// Only the scripts packed here may run, and nothing may be loaded from elsewhere.
const hashes = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${require('crypto').createHash('sha256').update(m[1]).digest('base64')}'`);
h = swap(h, '<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${hashes.join(' ')}; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'">`);
fs.writeFileSync(at('../index.html'), h); console.log('../index.html', Math.round(h.length / 1024) + ' KB');

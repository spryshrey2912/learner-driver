# Crashborn

A browser game about teaching cars to drive. A small neural network learns live, in front of you. You can take the wheel yourself: the network studies your lap, then has to pass a driving test alone. You choose what the road throws at it (rain, narrows, traffic, ice, night, wind, jumps, rocks, black holes), what it practises and how you coach it. You build a street of stops that work together, fit its brain with parts in the AI lab, from copper to ruby to galaxies, grow one connected upgrade tree, win cups across nine worlds from a meadow to deep space, reach the speed of light, and begin again with stars that last.

Play it at https://spryshrey2912.github.io/learner-driver/

- `index.html` is the finished game in one file. Open it in a browser to play.
- `src/` holds the source. Run `npm install` once; it fetches three.js, esbuild and the Phosphor icons. After a change, run `node src/build.js` to rebuild `index.html`.
- The title film is in `src/world/opening.js` and its score in `src/sound.js`; both follow the same times. All sound is made in code.
- `vercel.json` lets Vercel serve the repository as it is, with no build.
- Tests: `node src/engine.test.js`, and `node src/browser.test.js` for the packed page (needs Playwright; add a name such as `race` to run one).
- `node src/bot.js 1 60` plays an hour in fast motion, to check the pace after a change in prices.

The built-in font is Archivo, under the SIL Open Font License 1.1. The 3D world is drawn with three.js, under the MIT License. The icons are from the Phosphor set, under the MIT License; `src/build.js` packs only the ones named in the `PH` table of `src/ui.js`.

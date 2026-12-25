# Learner Driver

A browser game where you never touch the wheel. A small neural network learns to drive. Roads fill up with things it has to learn to avoid. You coach it: pick the cars the others copy, have them practise hard spots, and race today's driver against its younger selves. You build stops beside the road, raise prices, do research, cheer, win cups across eight worlds from a meadow to the Moon, and start over with stars that last.

Play it at https://spryshrey2912.github.io/learner-driver/

- `index.html` is the finished game in one file. Open it in a browser to play.
- `src/` holds the source. Run `npm install` once; it fetches three.js and esbuild. After a change, run `node src/build.js` to rebuild `index.html`.
- Tests: `node src/engine.test.js`, and `node src/browser.test.js` for the packed page (needs Playwright; add a name such as `race` to run one).
- `node src/bot.js 1 60` plays an hour in fast motion, to check the pace after a change in prices.

The built-in font is Archivo, under the SIL Open Font License 1.1.

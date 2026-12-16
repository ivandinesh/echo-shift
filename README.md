# Echo Shift

[Play on www.popdo.xyz](https://www.popdo.xyz/)

A free solo puzzle. Move the circle now. The diamond repeats the same direction two inputs later from its own square. Walls and edges stop pieces independently, but blocked attempts still count. Both pieces must finish on their matching outlines together.

## Playing

- Use arrows, WASD, swipes or the on-screen pad. Z undoes one turn, R restarts and Escape returns to modes. Hint finds a next move from your current position.
- Learn teaches the first six Journey puzzles. Journey contains 30 fixed boards. Par is the verified minimum, from three to seventeen moves.
- Daily Shift uses the local calendar date at the start of the puzzle. Pack 02 rotates through the 24 post-tutorial boards. The result records the fewest moves for that date.
- Flow cycles through those 24 boards in increasing difficulty. Leave to pause, or choose End run to start a new one.
- Sound, motion, haptics and palettes are in Settings. Two palettes unlock after 6 and 15 unique clears.

## Storage and offline use

No accounts, analytics or game server. Local storage holds settings, clears, move totals, per-board and daily bests, and one recent puzzle per mode (up to 4,096 inputs). Storage failures switch to session-only play. Version one unlocks, settings and totals migrate. Old layout scores remain in the legacy key and are not compared against the new boards. Reset clears both versions.

Wait for **Offline ready** before disconnecting. Use the browser install command, or Share → Add to Home Screen on iOS. A new service worker waits for previous game tabs to close. When shipping changes to cached files, update the cache version in sw.js and keep its asset list consistent with index.html.

## Run and test

Serve the repository with `python3 -m http.server 8000`, then open http://localhost:8000/. This static site uses native browser modules and has no build step or runtime dependencies.

Run `node --test tests/*.test.mjs` with Node 22 or newer. Chrome is required for the browser test in CI. Locally it skips when neither google-chrome nor chromium is on PATH. Set CHROME_BIN to select another executable.

- engine.mjs implements the pure reducer and breadth-first solver.
- levels.mjs defines the boards, lesson cues, known solutions and sequencing.
- progress.mjs validates stored records and restores timelines.
- tests/browser.test.mjs drives real Chrome through a private debugging pipe against a loopback server and exercises touch, keyboard, progression and offline reload.

GitHub main is the production source for the Vercel project echo-shift. See [SEO.md](SEO.md) for indexing steps and [PLAN.md](PLAN.md) for product scope.

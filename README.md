# racing-game-20261202

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/mattchen1029/racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/mattchen1029/racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Copperhead Circuit — a three-lap top-down racing game built for make.fun's "Make the best racing game" bounty. Pick one of three cars that drive differently, beat three AI rivals around an original circuit, mind the hairpin, and drift the esses. A complete racing game: a recognisable track, a car on it, a lap counter, a speed readout, and a finish line that means something.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network — the game is static files under `game/`.

## How to play

- Click a car on the title screen, then press ENTER to race.
- ↑ / W accelerate · ↓ / S brake · ← → / A D steer · SPACE handbrake drift · R restart · M mute.
- 3 laps against MARA, JUNO and PIKE. Grass slows you down; the racing line does not.
- Screenshots: open `?shot=title|start|race|finish&seed=7` for the staged scenes used in `screenshots/`.

## Files

- `game/` — the playable game (static files: `index.html` + `src/*.js`, no library).
- `game/src/config.js` — track shape, cars, tuning.
- `game/src/track.js` — the circuit spline and lap geometry.
- `game/src/car.js` — car physics and race progress.
- `game/src/ai.js` — rival drivers and the screenshot autopilot.
- `game/src/input.js` — keyboard and mouse.
- `game/src/audio.js` — synthesised WebAudio engine, skid and fanfare.
- `game/src/render.js` — canvas drawing, HUD, minimap, title and results.
- `game/src/shots.js` — deterministic screenshot scenes.
- `game/src/main.js` — game loop and race state.
- `main.ts` — the entrypoint that hands the game in (`MAKEFUN_OUTPUT_DIR=out node main.ts`).
- `screenshots/` — 3–4 real renders of the game.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>

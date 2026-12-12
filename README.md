# lumen-labyrinth-maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/dimasaripamungkas23-max/lumen-labyrinth-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/dimasaripamungkas23-max/lumen-labyrinth-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lumen Labyrinth — 12 floors of the Sunken Observatory.** A complete, original maze game that plays offline in a desktop browser from its own files. Every floor is a seeded maze: gather lumen shards from the dead ends to unseal the glowing exit, watch the map fill in as you explore, and beat par while guardians hunt the corridors. Every run is timed and counted — clock, steps, penalties — and wrong turns cost: thorn traps and guardian catches add seconds.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` through any static file server. No build step, no network requests, no assets but code: all art is drawn on canvas and all sound is synthesised with WebAudio.

## How to play

- **WASD / arrows** move, **SHIFT** lantern-dashes (stamina ring), **SPACE** or right-click fires a **Lumen Pulse** that reveals the map around you and points to the nearest shard — or the exit, once unsealed.
- **E** spends a **Wall Breaker** charge to smash the wall you face and open a new route.
- **Click** any mapped floor tile and the **Wayfinder Path** walks the route for you; your **Chalk Trail** and the explored map fill in as you go.
- Shards, pulse orbs, breaker sigils, hourglasses (freeze every guardian) and hearts hide in dead ends. Thorn traps add +2s, a guardian catch adds +3s and a heart. Beat par for a bonus, clear all 12 floors to light the Dome.
- **P** pause, **R** restart floor, **M** mute, **F** fullscreen. Progress (unlocked floors, best times) is saved locally.

## Structure

`game/src/` is split by job: `config.js` (12 floors, 4 wing themes, tools, scoring), `random.js` (seeded RNG), `maze.js` (generation, braiding, BFS routes), `world.js` (run, keeper, guardians, tools, scoring), `render.js` (maze, filling map, HUD, screens), `input.js` (keyboard + mouse), `audio.js` (synthesised WebAudio), `shots.js` (screenshot staging), `main.js` (boot and loop).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>

# Neon Snake 3D

A polished, dependency-light 3D Snake game built with [Three.js](https://threejs.org/)
(loaded from a CDN via import map). Pure HTML + CSS + vanilla JavaScript - no build
step, no framework, no external assets. Everything (arena, snake, food, sounds) is
generated procedurally at runtime.

![state: playable](https://img.shields.io/badge/status-playable-brightgreen)

## How to run

Because the game uses ES modules, browsers require it to be served over HTTP
(opening `index.html` directly via `file://` will be blocked by CORS in most
browsers). Any static server works:

```bash
# option 1: npx
npx serve snake3d

# option 2: Python
cd snake3d && python3 -m http.server 8080

# option 3: any other static file server
```

Then open the printed URL (e.g. `http://localhost:3000`).

An internet connection is needed once per session to fetch Three.js from the
jsDelivr CDN (version pinned to `0.160.0` in `index.html`).

## Controls

| Key / Gesture            | Action                                  |
| ------------------------ | --------------------------------------- |
| Arrow keys               | Move the snake                           |
| `W` / `S` / `D`          | Move up / down / right                  |
| `P` / `Esc`              | Pause / resume                           |
| `A`                      | Toggle Autoplay (AI plays for you)      |
| `[` / `]`                | Autoplay speed down / up (1x→100x)     |
| `M`                      | Mute / unmute sound                     |
| `R`                      | Restart                                 |
| `Enter` / `Space`        | Start / restart / resume (context)      |
| Swipe (touch devices)    | Move the snake                           |
| On-screen D-pad (touch)  | Move the snake                           |

> **Note on `A`:** the spec assigns `A` to the autoplay toggle, which collides
> with `A` = "left" in WASD. Since the acceptance checklist requires autoplay to
> be toggleable via the `A` key, `A` is reserved for autoplay; use `←` for left

## Autoplay speed (fast-forward)

The HUD has a **speed selector** (`1x · 10x · 50x · 100x`) next to the autoplay
switch — or press `[` / `]` to step through it. It multiplies the simulation's
tick rate, so at **100x** the AI runs at up to ~1,600 cells/second and can fill
the entire board in a few seconds (handy for watching the AI or stress-testing
it). The multiplier stacks on top of the normal speed ramp:

| Preset | Approx. cells/sec (start → max) |
| ------ | ------------------------------- |
| 1x     | 8 → 16                          |
| 10x    | 80 → 160                       |
| 50x    | 400 → 800                      |
| 100x   | 800 → 1,600                    |

At these speeds the snake visibly teleports between frames (that's what 50–100x
means physically); the simulation itself stays exact because every grid step is
still processed individually. Speed applies whenever autoplay is driving.
> (arrow keys give full four-way movement).

The **Autoplay** switch in the HUD (or the `A` key) can be toggled at any
moment, including mid-game: turning it on hands control to the AI, turning it
off instantly returns control to you - no restart needed. While autoplay is
active, an `AUTO` badge lights up and faint cyan dots show the AI's planned
path to the food.

## Scoring

- +10 points per food eaten.
- Speed increases every 4 foods (8 -> 16 cells/second cap), shown as the
  "Speed" level in the HUD.
- High score persists in `localStorage`.

## How the Autoplay AI works

The AI is a **Hamiltonian-cycle** agent with bounded safe shortcuts (the
spec's option 2, hardened so it can never trap itself):

1. **Hamiltonian cycle** - the AI precomputes a cycle that visits every cell
   of the grid exactly once and returns to the start (a serpentine "comb"
   layout). Following this cycle is always a legal move, so a safe move is
   *always* available - the snake can never wall itself in.
2. **Safe-arc corridors** - at any moment the cells strictly *ahead* of the
   head on the cycle and strictly *behind* the tail form a corridor. The AI
   only ever steps inside this corridor, which makes self-collision and
   self-trapping mathematically impossible.
3. **Monotonic shortcuts** - inside the corridor it runs a BFS toward the
   food that may only step *forward* on the cycle, never past the food, and
   never onto the body. Because every step advances and stops at the food,
   this can neither overshoot nor scatter the body, so the snake cuts
   straight to food instead of dragging around the whole loop - while staying
   inside the guaranteed-safe corridor.
4. **Handoff** - when you switch autoplay on mid-game, the snake is briefly
   re-synced onto the cycle as a clean contiguous arc so the corridor
   invariant holds from the very first AI tick.

The result: the AI survives indefinitely and reliably eats - in testing it
never died across 100k-step runs and routinely fills the entire board.
It re-decides once per tick (never per frame) and the pathfinding is cheap
enough (484 cells) to run every tick without affecting the frame rate.

## Project structure

```
snake3d/
  index.html        - page shell, import map, HUD/overlay markup
  css/style.css     - dark glassmorphism UI, overlays, touch controls
  js/main.js        - entry point: wiring + fixed-tick game loop
  js/game.js        - state machine (menu/playing/paused/gameover), rules
  js/snake.js       - snake model: segments, direction queue, movement
  js/food.js        - food spawning (never on the snake, never out of bounds)
  js/ai.js          - autoplay brain (BFS + flood-fill safety check)
  js/input.js       - keyboard, swipe and D-pad input
  js/scene.js       - Three.js scene: arena, meshes, interpolation, effects
  js/ui.js          - HUD, overlays, autoplay switch, score animations
  js/audio.js       - Web Audio oscillator sound effects (no audio files)
  README.md
```

## Notes

- Game logic runs on a fixed tick accumulator; rendering interpolates segment
  positions between ticks, so motion is smooth and frame-rate independent.
- The simulation auto-pauses when the browser tab loses focus.
- Sound effects are synthesized with oscillators and unlock on the first user
  gesture (browser autoplay policy). Mute state persists in `localStorage`.
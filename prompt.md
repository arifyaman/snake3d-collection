# 3D Snake Game - Project Build Prompt

You are an expert front-end game developer. Your task is to build a complete, polished, browser-based **3D Snake game** using **Three.js** (latest stable version, loaded from a CDN). The project must be self-contained, high quality, and ready to play immediately.

Follow every requirement below exactly. Do not skip or simplify any section.

---

## 1. Core Game Requirements

### 1.1 The 3D World

- Render the game in a 3D scene using Three.js with WebGL.
- The play field is a flat grid-based arena (e.g., 20x20 or 24x24 cells) with a visible floor grid and subtle border walls or boundary markers so the player can clearly see the edges.
- The snake is built from 3D cube segments (rounded cubes or boxes with slight gaps look best), each cell-sized.
- The food is a distinct 3D object (e.g., a glowing sphere or apple-like shape) that gently rotates and bobs so it is visually appealing.
- Use a pleasant camera angle: an angled perspective view (isometric-style or behind/above the snake). The camera must never block the view of the snake's head.
- Add lighting: one ambient light plus one directional light with soft shadows enabled (shadow maps on the floor and snake segments).
- Use a modern color palette (dark background, neon/emerald snake, bright food). Add a subtle fog or gradient background for depth.

### 1.2 Gameplay Mechanics

- Classic snake rules on the grid:
  - The snake moves continuously, one cell per step, at a fixed tick rate (start around 8 cells/second, allow speed to increase gradually as score grows, capped at a maximum speed).
  - Eating food grows the snake by one segment and increments the score.
  - Spawning a new food item must never place it on the snake body or out of bounds.
  - Colliding with a wall or with the snake's own body ends the game.
- Input controls (keyboard):
  - Arrow keys and WASD both move the snake.
  - Prevent direct 180-degree reversal (can't instantly go backwards into yourself).
  - Buffer/queue input so quick successive key presses are not lost (store at most 2 queued direction changes).
- Game states and flow:
  - **Menu / Start screen**: title, brief instructions, "Start Game" button (and Enter/Space to start).
  - **Playing**: HUD shows score, current speed/level, and high score.
  - **Paused**: toggle with `P` or `Esc`; show a translucent pause overlay.
  - **Game Over**: show final score, new high score indicator, and "Play Again" button (and Enter/Space to restart).
- High score persists via `localStorage`.
- The game must not break when the browser tab loses focus: pause or freeze the simulation gracefully on `visibilitychange`.

### 1.3 Autoplay (AI Mode) - MANDATORY FEATURE

Implement a fully working **Autoplay mode** where the game plays itself, and the user can enable or disable it at any time.

**Toggle mechanism:**
- A clearly visible **Autoplay toggle button/switch** in the HUD (always visible while playing), plus a keyboard shortcut (`A` key) to toggle it instantly.
- The toggle must work **mid-game**: turning it on hands control to the AI; turning it off instantly returns control to the human player without restarting the game.
- While autoplay is ON, the HUD shows a visible "AUTO" indicator/badge and the toggle is in the ON state. Keyboard movement input is ignored while autoplay is active (but pausing, restarting, and toggling autoplay itself still work).

**AI behavior requirements:**
- The AI must be good enough to survive a long time and reliably eat food. Implement it as a grid pathfinding agent, not random movement.
- Use a proven algorithm such as:
  1. **BFS (Breadth-First Search)** for the shortest path to the food, or
  2. A **Hamiltonian-cycle** approach for near-perfect survival, or
  3. A hybrid: BFS to food + a **flood-fill / tail-chase safety check** so the AI only moves toward food if it can still reach its own tail afterwards (never traps itself).
- The hybrid approach (option 3) is strongly preferred: shortest safe path to food, with a fallback move (any move that maximizes free space / flood-fill area) when no safe food path exists.
- The AI must handle edge cases: it must never move into a wall or into its own body, and it must not deadlock itself in tight spaces.

**AI visualization (optional but nice):**
- Optionally tint the AI-computed next path subtly (e.g., faint trail or glowing dots) so the user can see the AI "thinking". Keep it toggleable or low-profile so it does not distract.

---

## 2. Technical Requirements

- **Stack**: Pure HTML + CSS + vanilla JavaScript. No build tools, no frameworks. The project must run by simply opening `index.html` (or serving the folder statically).
- **Three.js**: Load via CDN using an ES module import map or a single `<script type="module">`. Pin a specific version.
- **Rendering**: Use `requestAnimationFrame` for rendering, but run the game logic on a **fixed tick accumulator** (delta-time based) so movement speed is frame-rate independent.
- **Smoothness**: Interpolate (lerp) snake segment positions between grid ticks so motion looks fluid rather than jumpy.
- **Responsive**: The canvas resizes with the browser window; the camera and UI adapt. Handle `resize` events. Also ensure the game remains playable at common mobile viewport sizes (add on-screen touch controls - swipe or d-pad - for movement, and a touch-friendly autoplay button).
- **Code structure**: Organize the code into clear modules/classes even within a single file or a small set of files, for example:
  - `Game` (state machine: menu, playing, paused, gameover)
  - `Snake` (body, growth, direction queue, movement)
  - `Food` (spawning logic)
  - `AIController` (pathfinding, safety check)
  - `InputManager` (keyboard + touch)
  - `Renderer/Scene` (Three.js setup, interpolation, lighting)
  - `UI` (HUD, overlays, autoplay toggle)
- **Performance**: Keep the scene lightweight (reuse geometries/materials where possible, avoid per-frame allocations). Target a stable 60 FPS with a snake of 100+ segments.
- **No external assets**: All visuals must be generated procedurally with Three.js primitives, colors, and materials. No image or model downloads.

---

## 3. Polish Requirements

- Smooth start/restart transitions (brief fade or scale-in, not a jarring cut).
- Food-eating feedback: a quick scale pulse on the food or a small particle/scale pop on the snake head, plus a score bump animation in the HUD.
- Game-over feedback: flash/shake effect, then overlay.
- Sound effects are a nice-to-have: generate them with the Web Audio API (oscillator-based beeps for eat / die / toggle). No audio files. Include a mute toggle.
- Clean, readable UI: modern font stack, subtle glassmorphism or flat dark panels, accessible contrast, and visible focus states for keyboard users.
- The autoplay toggle must be obvious and discoverable (labeled "Autoplay" with a switch appearance, not just a tiny letter).

---

## 4. Deliverables

Produce the complete project with the following structure:

```
snake3d/
  index.html
  css/style.css
  js/main.js        (entry point, game loop)
  js/game.js        (state machine + core logic)
  js/snake.js
  js/food.js
  js/ai.js          (autoplay brain)
  js/input.js
  js/scene.js       (Three.js rendering)
  js/ui.js          (HUD, overlays, toggle)
  README.md
```

(If you prefer a single-file version for simplicity, `index.html` with inline modules is acceptable, but keep the code clearly sectioned with comments.)

Also include a `README.md` with:
- How to run the game (open `index.html` or `npx serve` / any static server).
- Controls table (movement, pause, autoplay toggle `A`).
- A short explanation of how the autoplay AI works.

---

## 5. Acceptance Checklist (verify before finishing)

- [ ] The game renders a proper 3D scene with lighting, shadows, and a grid arena.
- [ ] Snake moves, eats, grows; wall and self collision end the game correctly.
- [ ] Score, high score (persisted), and pause/resume all work.
- [ ] Autoplay toggle: can be enabled and disabled at any moment, including mid-game, via button and via `A` key.
- [ ] The AI reliably reaches food and survives a long time without trapping itself (test mentally with the safety check logic).
- [ ] Turning autoplay off mid-game immediately returns control to the human player.
- [ ] Movement is smooth (interpolated) and frame-rate independent.
- [ ] The window resizes correctly; touch controls work on mobile.
- [ ] No console errors; code is commented and organized.
- [ ] README included with run instructions and controls.

---

## 6. Implementation Notes for You (the LLM)

- Write **complete, working code** - do not use placeholders, `// TODO`, or truncated sections.
- Implement the AI safety check carefully: after choosing a path to food, simulate eating it, then verify (via flood fill) that the snake's head can still reach its own tail length or enough free space; otherwise choose the safest alternative move.
- Keep the tick-based logic and the render loop separate; the AI decides direction at each tick, not each frame.
- Make sure the direction queue prevents both self-collision from queued inputs and 180-degree turns.
- After writing all files, do a final self-review pass against the acceptance checklist and fix any gaps before delivering.

Start by outlining your file structure, then implement each file fully, then finish with the checklist verification.

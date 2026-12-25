# Snake 3D

A 3D Snake game for the browser, built with Three.js and plain HTML, CSS and JavaScript.
It has no build step and no asset files, and it includes an AI that can play the game for you at any moment.

## Run it

Open `index.html` in a browser.
You can also serve the folder with any static server, for example `npx serve`.

You need an internet connection, because Three.js (pinned to 0.188.0) is loaded from the jsDelivr CDN.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | Arrow keys, or `W` `Q` `S` `D` | Swipe, or the on-screen arrow pad |
| Autoplay on / off | `A` | Autoplay switch |
| Autoplay speed: 1x, 50x, 100x | `F` | Speed button next to the switch |
| Pause / resume | `P` or `Esc` | Pause button |
| Start / play again | `Enter` or `Space` | On-screen button |
| Mute / unmute | `M` | Speaker button |

`A` always toggles autoplay, so `Q` is the "left" key next to `W`, `S` and `D`.

## Rules

- Each food is worth one point and makes the snake one segment longer.
- The snake starts at 8 cells per second and gains 0.5 every 5 points, up to 16.
- Hitting a wall or your own body ends the game.
- Filling the whole board wins it.
- The game pauses by itself when you switch to another tab.
- The high score is stored in the browser and includes points scored by autoplay.

## How autoplay works

The AI (`js/ai.js`) picks one move per game step.
It looks for the shortest path to the food, but only takes it if the snake will not trap itself.

1. A breadth-first search finds the shortest path to the food.
   It knows that the body moves, so it can use cells that will be empty by the time the head arrives.
2. The AI simulates walking that path and eating the food, then checks the resulting position.
   While the snake is short, the head must still be able to reach the tail, because a snake that can follow its tail always has a way out.
   Once the snake is long, its body must also lie in order along a Hamiltonian cycle, which is a loop that visits every cell once.
   That second rule matters because following the tail keeps a long snake alive, but can go on forever without reaching the food.
3. If no path passes the check, the snake moves along the cycle towards the food and cuts corners where that is safe.
4. If you hand over a snake that is already trapped, the AI takes the moves that leave the most room and tries to get out.

The dots on the floor show the path the AI has chosen.

Fast-forward runs the same game steps 50 or 100 times as often, so the AI plays exactly as it does at normal speed.
It only works while autoplay is on, and turning autoplay off returns to normal speed at once.
The path dots are hidden during fast-forward.

## Code

| File | Contents |
| --- | --- |
| `js/main.js` | Entry point and frame loop |
| `js/game.js` | State machine, rules, fixed-rate simulation |
| `js/snake.js` | Grid, snake body, turn queue |
| `js/food.js` | Food placement |
| `js/ai.js` | Autoplay |
| `js/input.js` | Keyboard, swipe and arrow pad |
| `js/scene.js` | Three.js scene, interpolation, effects, camera |
| `js/ui.js` | HUD, overlays, autoplay switch, sound |

The files are classic scripts that share a `Snake3D` namespace, because browsers block external ES modules on pages opened from disk.

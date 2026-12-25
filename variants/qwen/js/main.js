// ============================================================
// main.js - entry point: wires input/UI/game/scene together and
// runs the fixed-tick game loop with an interpolated renderer.
// ============================================================

import { Scene3D } from './scene.js';
import { Game, STATE, GRID_SIZE, SPEED_PRESETS } from './game.js';
import { UI } from './ui.js';
import { SoundFX } from './audio.js';
import { InputManager } from './input.js';

const canvas = document.getElementById('game-canvas');

let scene;
try {
  scene = new Scene3D(canvas, GRID_SIZE);
} catch (err) {
  document.body.innerHTML =
    '<p style="color:#e8f1f2;font-family:sans-serif;padding:2rem">' +
    'WebGL is not available in this browser, so the game cannot start.</p>';
  throw err;
}

const sound = new SoundFX();
const ui = new UI();
const game = new Game({ scene, ui, sound });

// Debug/test hook: lets automated checks (and the console) inspect game state.
window.__snakeGame = game;

// ------------------------------------------------------------ wiring

function toggleMute() {
  sound.setMuted(!sound.muted);
  ui.setMuted(sound.muted);
}

ui.bind({
  onStart: () => game.start(),
  onResume: () => game.resume(),
  onAutoplayToggle: (on) => game.setAutoplay(on),
  onMute: toggleMute,
  onPause: () => game.togglePause(),
  onSpeed: (m) => game.setSpeed(m),
});

new InputManager({
  canvas,
  onDirection: (dir) => game.enqueueDirection(dir),
  onPause: () => game.togglePause(),
  onAutoplay: () => game.setAutoplay(!game.autoplay),
  onMute: toggleMute,
  onConfirm: () => game.confirm(),
  onRestart: () => {
    if (game.state !== STATE.MENU) game.start();
  },
  onSpeedCycle: (dir) => {
    const idx = SPEED_PRESETS.indexOf(game.speedMultiplier);
    const cur = idx === -1 ? 0 : idx;
    const next = Math.min(SPEED_PRESETS.length - 1, Math.max(0, cur + dir));
    game.setSpeed(SPEED_PRESETS[next]);
    sound.toggle(game.speedMultiplier > 1);
  },
});

ui.setMuted(sound.muted);

window.addEventListener('resize', () => scene.resize());

// Freeze the simulation gracefully when the tab loses focus.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === STATE.PLAYING) game.pause();
});

// Unlock audio on the first user gesture (browser autoplay policy).
const unlockAudio = () => {
  sound.ensure();
  window.removeEventListener('pointerdown', unlockAudio);
  window.removeEventListener('keydown', unlockAudio);
};
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);

// ------------------------------------------------------------ main loop
// Rendering runs on requestAnimationFrame; game logic runs on a fixed
// tick accumulator so movement speed is frame-rate independent.

let last = performance.now();
let accumulator = 0;
// Upper bound on simulation steps per rendered frame. Sized so even 100x
// speed (~27 ticks/frame at 60fps, ~160 on a 0.1s spike) runs in real time,
// while still bounding a pathological stall.
const MAX_TICKS_PER_FRAME = 300;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1); // clamp tab-switch spikes
  last = now;
  const time = now / 1000;

  let alpha = 1;
  if (game.state === STATE.PLAYING) {
    accumulator += dt;
    const tickLen = 1 / game.ticksPerSecond;
    let steps = 0;
    // Catch up missed ticks (bounded so a long stall can't spiral).
    while (accumulator >= tickLen && steps < MAX_TICKS_PER_FRAME) {
      accumulator -= tickLen;
      game.tick();
      steps++;
      if (game.state !== STATE.PLAYING) {
        accumulator = 0;
        break;
      }
    }
    // If we ever hit the cap, shed the backlog instead of accruing debt.
    if (accumulator > tickLen) accumulator = tickLen;
    alpha = game.state === STATE.PLAYING ? Math.min(1, accumulator / tickLen) : 1;
  } else {
    accumulator = 0;
  }

  scene.update(dt, time, game, alpha);
  scene.render();
}

requestAnimationFrame(frame);
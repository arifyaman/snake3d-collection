// ============================================================
// game.js - state machine + core rules.
// States: menu -> playing <-> paused, playing -> gameover.
// Logic runs on fixed ticks (driven by main.js accumulator);
// rendering/interpolation lives in scene.js.
// ============================================================

import { Snake } from './snake.js';
import { Food } from './food.js';
import { AIController } from './ai.js';

export const GRID_SIZE = 22;

export const STATE = {
  MENU: 'menu',
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAMEOVER: 'gameover',
};

const BASE_TPS = 8;      // starting ticks per second
const MAX_TPS = 16;      // speed cap
const FOODS_PER_LEVEL = 4;

// selectable speed multipliers (applied on top of the ramped tick rate)
export const SPEED_PRESETS = [1, 10, 50, 100];
const HS_KEY = 'neon-snake-3d-highscore';

function loadHighScore() {
  try {
    return Number(localStorage.getItem(HS_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveHighScore(v) {
  try {
    localStorage.setItem(HS_KEY, String(v));
  } catch {
    /* storage unavailable (private mode etc.) - ignore */
  }
}

export class Game {
  constructor({ scene, ui, sound }) {
    this.scene = scene;
    this.ui = ui;
    this.sound = sound;

    this.snake = new Snake(GRID_SIZE);
    this.food = new Food(GRID_SIZE);
    this.ai = new AIController(GRID_SIZE);

    this.state = STATE.MENU;
    this.autoplay = false;
    this.score = 0;
    this.foodEaten = 0;
    this.highScore = loadHighScore();
    this.speedMultiplier = 1; // 1x; raised via the speed control (e.g. 50x/100x)

    this.food.spawn(this.snake);
    this.ui.setHigh(this.highScore);
    this.ui.setScore(0, false);
    this.ui.setLevel(1);
  }

  // ------------------------------------------------- progression

  get ticksPerSecond() {
    const bonus = Math.floor(this.foodEaten / FOODS_PER_LEVEL) * 0.75;
    // Ramp 8 -> 16 cells/sec. The user-selected speed multiplier is applied
    // only while the AI is driving (so 100x means 800 -> 1600 cells/sec);
    // manual play always stays at the normal, playable rate.
    const base = Math.min(MAX_TPS, BASE_TPS + bonus);
    return this.autoplay ? base * this.speedMultiplier : base;
  }

  /** Set the speed multiplier (see SPEED_PRESETS). */
  setSpeed(multiplier) {
    this.speedMultiplier = multiplier;
    this.ui.setSpeed(multiplier);
  }

  get level() {
    return 1 + Math.floor(this.foodEaten / FOODS_PER_LEVEL);
  }

  // ------------------------------------------------- state transitions

  /** Start (or restart) a run. Callable from any state. */
  start() {
    this.snake = new Snake(GRID_SIZE);
    this.score = 0;
    this.foodEaten = 0;
    this.ai.lastPath = [];
    if (this.autoplay) this.ai.alignSnake(this.snake);
    this.food.spawn(this.snake);
    this.state = STATE.PLAYING;
    this.ui.setScore(0, false);
    this.ui.setLevel(1);
    this.ui.showScreen('game');
    this.scene.pulseHead(1);
    this.scene.popFood();
    this.sound.start();
  }

  pause() {
    if (this.state !== STATE.PLAYING) return;
    this.state = STATE.PAUSED;
    this.ui.showScreen('paused');
  }

  resume() {
    if (this.state !== STATE.PAUSED) return;
    this.state = STATE.PLAYING;
    this.ui.showScreen('game');
  }

  togglePause() {
    if (this.state === STATE.PLAYING) this.pause();
    else if (this.state === STATE.PAUSED) this.resume();
  }

  /** Confirm action: start / restart / resume depending on context. */
  confirm() {
    if (this.state === STATE.MENU || this.state === STATE.GAMEOVER) this.start();
    else if (this.state === STATE.PAUSED) this.resume();
  }

  /** Toggle autoplay mid-game; control returns to the player instantly. */
  setAutoplay(on) {
    if (this.autoplay === on) return;
    this.autoplay = on;
    this.snake.queue.length = 0; // drop stale player inputs
    // Re-sync the body onto the AI's Hamiltonian cycle so the safe-arc
    // invariant holds from the first AI tick (mid-game handoff works too).
    if (on) {
      this.ai.alignSnake(this.snake);
      // Alignment moves body cells; relocate food if it ended up covered.
      if (
        this.food.visible &&
        this.snake.cellIsBody(this.food.x, this.food.z, this.snake.segments.length)
      ) {
        this.food.spawn(this.snake);
      }
    }
    this.ui.setAutoplay(on);
    this.sound.toggle(on);
  }

  /** Player direction input (ignored while autoplay drives the snake). */
  enqueueDirection(dir) {
    if (this.state !== STATE.PLAYING || this.autoplay) return;
    this.snake.enqueue(dir);
  }

  // ------------------------------------------------- simulation tick

  /** Advance the simulation by exactly one grid step. */
  tick() {
    // 1. Decide direction (AI or buffered player input).
    let dir;
    if (this.autoplay) {
      dir = this.ai.decide(this.snake, this.food);
    } else {
      dir = this.snake.queue.length
        ? this.snake.queue.shift()
        : this.snake.direction;
    }

    // 2. Predict the new head and check collisions.
    const head = this.snake.head;
    const nx = head.x + dir.x;
    const nz = head.z + dir.z;
    if (nx < 0 || nz < 0 || nx >= GRID_SIZE || nz >= GRID_SIZE) {
      return this.die(false);
    }
    const eating = this.food.visible && nx === this.food.x && nz === this.food.z;
    // The tail vacates its cell this tick unless we are growing (eating).
    const limit = this.snake.segments.length - (eating ? 0 : 1);
    if (this.snake.cellIsBody(nx, nz, limit)) {
      return this.die(false);
    }

    // 3. Move.
    this.snake.applyMove(dir);

    if (eating) {
      this.score += 10;
      this.foodEaten++;
      this.snake.growPending++;
      this.ui.setScore(this.score, true);
      this.ui.setLevel(this.level);
      this.sound.eat();
      this.scene.burst(this.food.x, this.food.z);
      this.scene.pulseHead(1);
      if (!this.food.spawn(this.snake)) {
        return this.die(true); // board full - perfect game
      }
      this.scene.popFood();
    }
  }

  die(win) {
    this.state = STATE.GAMEOVER;
    this.sound.die();
    this.scene.shake(0.7, 0.5);
    this.ui.flash();
    const isNewBest = this.score > this.highScore;
    if (isNewBest) {
      this.highScore = this.score;
      saveHighScore(this.highScore);
      this.ui.setHigh(this.highScore);
    }
    this.ui.showGameOver(this.score, this.highScore, isNewBest, !!win);
  }
}
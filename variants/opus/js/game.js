/*
 * game.js - rules, state machine and fixed-rate simulation.
 *
 * Nothing in here knows about Three.js or the DOM. The rest of the app watches
 * the game through events:
 *   state(state)      menu | playing | paused | gameover
 *   start()           a new run begins
 *   eat(cell)         food eaten at this cell
 *   end(result)       run over: { score, isNewHighScore, won }
 *   autoplay(enabled) autoplay was switched on or off
 *   timescale(scale)  fast-forward changed: 1, 50 or 100
 */
window.Snake3D = window.Snake3D || {};

(function (Snake3D) {
  'use strict';

  const State = Object.freeze({
    MENU: 'menu',
    PLAYING: 'playing',
    PAUSED: 'paused',
    GAME_OVER: 'gameover',
  });

  const GRID_SIZE = 20;
  const BASE_SPEED = 8; // cells per second
  const MAX_SPEED = 16;
  const SPEED_PER_LEVEL = 0.5;
  const FOOD_PER_LEVEL = 5;
  const TIME_SCALES = Object.freeze([1, 50, 100]); // fast-forward, autoplay only
  const START_DELAY = 0.6; // seconds for the scale-in before the first step
  const MAX_FRAME_TIME = 0.25; // never simulate more than this per frame
  const HIGH_SCORE_KEY = 'snake3d.highScore';

  class Game {
    constructor() {
      this.grid = new Snake3D.Grid(GRID_SIZE, GRID_SIZE);
      this.snake = new Snake3D.Snake(this.grid);
      this.food = new Snake3D.Food(this.grid);
      this.ai = new Snake3D.AIController(this.grid);
      this.listeners = {};

      this.state = State.MENU;
      this.autoplay = false;
      this.timeScale = 1;
      this.highScore = Game.loadHighScore();
      this.resetRun();
    }

    // --- Events ------------------------------------------------------------

    on(event, listener) {
      (this.listeners[event] = this.listeners[event] || []).push(listener);
    }

    emit(event, payload) {
      for (const listener of this.listeners[event] || []) listener(payload);
    }

    // --- State machine -----------------------------------------------------

    setState(state) {
      this.state = state;
      this.emit('state', state);
    }

    resetRun() {
      this.snake.reset();
      this.food.spawn(this.snake);
      this.ai.reset();
      this.score = 0;
      this.elapsed = -START_DELAY; // time since the last tick, in seconds
    }

    start() {
      this.resetRun();
      this.emit('start');
      this.setState(State.PLAYING);
    }

    pause() {
      if (this.state === State.PLAYING) this.setState(State.PAUSED);
    }

    resume() {
      if (this.state === State.PAUSED) this.setState(State.PLAYING);
    }

    togglePause() {
      if (this.state === State.PLAYING) this.pause();
      else this.resume();
    }

    finish(won) {
      const isNewHighScore = this.score > this.highScore;
      if (isNewHighScore) {
        this.highScore = this.score;
        Game.saveHighScore(this.highScore);
      }
      this.setState(State.GAME_OVER);
      this.emit('end', { score: this.score, isNewHighScore, won });
    }

    // --- Control -----------------------------------------------------------

    /** Hand the snake to the AI or back to the human, at any moment. */
    setAutoplay(enabled) {
      if (enabled === this.autoplay) return;
      this.autoplay = enabled;
      this.snake.clearQueue();
      this.ai.reset();
      if (!enabled) this.setTimeScale(1); // a human needs normal speed
      this.emit('autoplay', enabled);
    }

    toggleAutoplay() { this.setAutoplay(!this.autoplay); }

    /** Step through the fast-forward speeds; only the AI can handle them. */
    cycleTimeScale() {
      if (!this.autoplay) return;
      const next = (TIME_SCALES.indexOf(this.timeScale) + 1) % TIME_SCALES.length;
      this.setTimeScale(TIME_SCALES[next]);
    }

    setTimeScale(scale) {
      if (scale === this.timeScale) return;
      // Keep the progress within the current tick. Otherwise the time already
      // waited would suddenly be worth many ticks (or a fraction of one).
      if (this.elapsed > 0) this.elapsed *= this.timeScale / scale;
      this.timeScale = scale;
      this.emit('timescale', scale);
    }

    /** Human steering; ignored while the AI drives. */
    steer(dir) {
      if (this.state === State.PLAYING && !this.autoplay) this.snake.queueTurn(dir);
    }

    // --- Simulation --------------------------------------------------------

    get level() { return 1 + Math.floor(this.score / FOOD_PER_LEVEL); }

    /** Cells per second, including fast-forward. */
    get speed() {
      const base = Math.min(MAX_SPEED, BASE_SPEED + (this.level - 1) * SPEED_PER_LEVEL);
      return base * this.timeScale;
    }

    /** How far the snake has moved from its previous cells to its current ones. */
    get tickProgress() {
      return Math.min(1, Math.max(0, this.elapsed * this.speed));
    }

    /** Advance by real time; runs as many fixed ticks as have become due. */
    update(deltaSeconds) {
      if (this.state !== State.PLAYING) return;
      this.elapsed += Math.min(deltaSeconds, MAX_FRAME_TIME);
      while (this.state === State.PLAYING && this.elapsed * this.speed >= 1) {
        this.elapsed -= 1 / this.speed;
        this.tick();
      }
    }

    tick() {
      const { snake, food } = this;
      if (this.autoplay) snake.direction = this.ai.chooseDirection(snake, food.cell);
      else snake.applyQueuedTurn();

      const next = this.grid.neighbor(snake.head, snake.direction);
      if (snake.isDeadly(next)) {
        this.elapsed = 1 / this.speed; // hold the snake where it crashed
        this.finish(false);
        return;
      }

      const ate = next === food.cell;
      snake.advance(next, ate);
      if (!ate) return;

      this.score++;
      const hasRoom = food.spawn(snake);
      this.emit('eat', next);
      if (!hasRoom) {
        this.elapsed = 1 / this.speed;
        this.finish(true);
      }
    }

    // --- Persistence (storage may be blocked, e.g. in private windows) ------

    static loadHighScore() {
      try {
        const value = Number(localStorage.getItem(HIGH_SCORE_KEY));
        return Number.isInteger(value) && value > 0 ? value : 0;
      } catch {
        return 0;
      }
    }

    static saveHighScore(score) {
      try {
        localStorage.setItem(HIGH_SCORE_KEY, String(score));
      } catch {
        // The score still counts for this session.
      }
    }
  }

  Snake3D.State = State;
  Snake3D.Game = Game;
})(window.Snake3D);

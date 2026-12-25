class Game {
  constructor() {
    this.state = 'menu';
    this.auto = false;
    this.multiplier = 1;
    this.score = this.best = 0;
    try { this.best = Number(localStorage.getItem('snake3d.best')) || 0; }
    catch { /* Private windows can block storage. */ }
  }

  get speed() { return Math.min(16, 8 + Math.floor(this.score / 3)); }

  start() {
    this.state = 'playing';
    this.snake = new Snake();
    this.ai = new AIController();
    this.food = 8 * SIZE + 14;
    this.score = 0;
    this.record = false;
  }

  pause() {
    if (this.state === 'playing') this.state = 'paused';
    else if (this.state === 'paused') this.state = 'playing';
  }

  setMultiplier(value) {
    if (value > 1 && !this.auto) this.toggleAuto();
    this.multiplier = value;
  }

  toggleAuto() {
    this.auto = !this.auto;
    if (!this.auto) this.multiplier = 1;
    if (this.snake) this.snake.queue.length = 0;
  }

  tick() {
    if (this.state !== 'playing') return;
    const dir = this.auto ? this.ai.choose(this.snake.body, this.food) : undefined;
    if (!this.snake.move(this.food, dir)) {
      this.state = 'gameover';
      return;
    }
    if (this.snake.body[0] !== this.food) return;
    if (++this.score > this.best) {
      this.best = this.score;
      this.record = true;
      try { localStorage.setItem('snake3d.best', String(this.best)); }
      catch { /* Keep the in-memory best. */ }
    }
    this.food = Food.spawn(this.snake.body);
    if (this.food === null) this.state = 'gameover';
  }
}

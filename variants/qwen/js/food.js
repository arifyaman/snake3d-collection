// ============================================================
// food.js - food cell selection / spawning.
// ============================================================

export class Food {
  constructor(gridSize) {
    this.gridSize = gridSize;
    this.x = -1;
    this.z = -1;
    this.visible = false;
  }

  /**
   * Place the food on a uniformly random free cell.
   * Never spawns on the snake or out of bounds.
   * @param {import('./snake.js').Snake} snake
   * @returns {boolean} false if the board is completely full
   */
  spawn(snake) {
    const occupied = new Set();
    for (const s of snake.segments) occupied.add(s.x + s.z * this.gridSize);

    const free = [];
    for (let i = 0; i < this.gridSize * this.gridSize; i++) {
      if (!occupied.has(i)) free.push(i);
    }
    if (free.length === 0) {
      this.visible = false;
      return false;
    }
    const idx = free[(Math.random() * free.length) | 0];
    this.x = idx % this.gridSize;
    this.z = (idx / this.gridSize) | 0;
    this.visible = true;
    return true;
  }
}
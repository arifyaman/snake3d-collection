/*
 * snake.js - the grid and the snake that lives on it.
 *
 * Every file in js/ is a classic script that adds its classes to the shared
 * `Snake3D` namespace. Browsers refuse to load external ES modules from
 * file:// URLs, so this is what lets index.html work with a double-click.
 *
 * Cells are plain integers (row * cols + col). That keeps the logic and the AI
 * free of per-tick object allocations and makes cell comparison trivial.
 */
window.Snake3D = window.Snake3D || {};

(function (Snake3D) {
  'use strict';

  /** Directions are clockwise, so the opposite of d is always (d + 2) % 4. */
  const Dir = Object.freeze({ UP: 0, RIGHT: 1, DOWN: 2, LEFT: 3 });
  const DIR_X = Object.freeze([0, 1, 0, -1]);
  const DIR_Z = Object.freeze([-1, 0, 1, 0]);

  const MAX_QUEUED_TURNS = 2;

  class Grid {
    constructor(cols, rows) {
      this.cols = cols;
      this.rows = rows;
      this.size = cols * rows;

      // Precomputed neighbours: neighbors[cell * 4 + dir], or -1 for a wall.
      this.neighbors = new Int16Array(this.size * 4);
      for (let cell = 0; cell < this.size; cell++) {
        for (let dir = 0; dir < 4; dir++) {
          const col = this.col(cell) + DIR_X[dir];
          const row = this.row(cell) + DIR_Z[dir];
          const inside = col >= 0 && col < cols && row >= 0 && row < rows;
          this.neighbors[cell * 4 + dir] = inside ? this.cell(col, row) : -1;
        }
      }
    }

    cell(col, row) { return row * this.cols + col; }
    col(cell) { return cell % this.cols; }
    row(cell) { return Math.floor(cell / this.cols); }
    neighbor(cell, dir) { return this.neighbors[cell * 4 + dir]; }
  }

  class Snake {
    constructor(grid) {
      this.grid = grid;
      this.occupied = new Uint8Array(grid.size);
      this.reset();
    }

    /** Three segments, left of centre, heading right. */
    reset() {
      const row = Math.floor(this.grid.rows / 2);
      const headCol = Math.floor(this.grid.cols / 4) + 1;

      this.body = []; // body[0] is the head
      this.occupied.fill(0);
      for (let i = 0; i < 3; i++) {
        const cell = this.grid.cell(headCol - i, row);
        this.body.push(cell);
        this.occupied[cell] = 1;
      }

      // The cell the last segment is arriving from; the renderer interpolates
      // segment i from the cell of segment i + 1, and the tail from this one.
      this.previousTail = this.grid.cell(headCol - 3, row);
      this.direction = Dir.RIGHT;
      this.queue = [];
    }

    get head() { return this.body[0]; }
    get tail() { return this.body[this.body.length - 1]; }
    get length() { return this.body.length; }

    /**
     * Queue a turn. Each turn is validated against the one before it (not just
     * the current direction), so fast key sequences cannot fold the snake back
     * onto its own neck. Returns whether the turn was accepted.
     */
    queueTurn(dir) {
      if (this.queue.length >= MAX_QUEUED_TURNS) return false;
      const last = this.queue.length ? this.queue[this.queue.length - 1] : this.direction;
      if (dir === last || dir === (last + 2) % 4) return false;
      this.queue.push(dir);
      return true;
    }

    clearQueue() { this.queue.length = 0; }

    /** Apply the next queued turn, if there is one. */
    applyQueuedTurn() {
      if (this.queue.length) this.direction = this.queue.shift();
    }

    /**
     * Would entering this cell be fatal? The tail cell is safe because the tail
     * moves out during the same step (food is never on the body, so a step into
     * the tail cell never grows the snake).
     */
    isDeadly(cell) {
      return cell === -1 || (this.occupied[cell] === 1 && cell !== this.tail);
    }

    advance(nextCell, grow) {
      if (grow) {
        this.previousTail = this.tail;
      } else {
        this.previousTail = this.body.pop();
        this.occupied[this.previousTail] = 0;
      }
      this.body.unshift(nextCell);
      this.occupied[nextCell] = 1;
    }
  }

  Snake3D.Dir = Dir;
  Snake3D.Grid = Grid;
  Snake3D.Snake = Snake;
})(window.Snake3D);

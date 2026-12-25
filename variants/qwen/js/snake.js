// ============================================================
// snake.js - grid directions and the snake model.
// The model is pure state; rendering reads `segments` /
// `prevSegments` and interpolates between them.
// ============================================================

export const DIR = {
  up: { x: 0, z: -1 },
  down: { x: 0, z: 1 },
  left: { x: -1, z: 0 },
  right: { x: 1, z: 0 },
};

export const DIR_LIST = [DIR.up, DIR.down, DIR.left, DIR.right];

export function isOpposite(a, b) {
  return a.x === -b.x && a.z === -b.z;
}

export class Snake {
  /**
   * @param {number} gridSize  number of cells per side
   * @param {number} length    initial body length
   */
  constructor(gridSize, length = 3) {
    this.gridSize = gridSize;
    const z = Math.floor(gridSize / 2);
    const headX = Math.floor(gridSize / 2);
    // Head-first ordering; body extends behind the head (facing +x).
    this.segments = [];
    for (let i = 0; i < length; i++) {
      this.segments.push({ x: headX - i, z });
    }
    this.direction = { ...DIR.right };
    this.queue = []; // buffered direction changes (max 2)
    this.growPending = 0;
    this.prevSegments = this.segments.map((s) => ({ ...s }));
  }

  get head() {
    return this.segments[0];
  }

  /**
   * Buffer a direction change. Rejects duplicates and 180-degree
   * reversals (checked against the last buffered direction so quick
   * successive inputs can never turn the snake inside out).
   * @returns {boolean} true if the input was accepted
   */
  enqueue(dir) {
    if (this.queue.length >= 2) return false;
    const last = this.queue.length
      ? this.queue[this.queue.length - 1]
      : this.direction;
    if (dir.x === last.x && dir.z === last.z) return false;
    if (isOpposite(dir, last)) return false;
    this.queue.push(dir);
    return true;
  }

  /** Direction that will be applied on the next tick. */
  nextDirection() {
    return this.queue.length ? this.queue[0] : this.direction;
  }

  /**
   * Apply one grid step in the given direction.
   * @returns {{x:number,z:number}} the new head position
   */
  applyMove(dir) {
    this.prevSegments = this.segments.map((s) => ({ x: s.x, z: s.z }));
    this.direction = dir;
    const head = this.segments[0];
    this.segments.unshift({ x: head.x + dir.x, z: head.z + dir.z });
    if (this.growPending > 0) {
      this.growPending--; // tail stays: snake grows by one
    } else {
      this.segments.pop();
    }
    return this.segments[0];
  }

  /** True if cell (x, z) holds body part index `i` or lower. */
  cellIsBody(x, z, limit) {
    for (let i = 0; i < limit; i++) {
      const s = this.segments[i];
      if (s.x === x && s.z === z) return true;
    }
    return false;
  }
}
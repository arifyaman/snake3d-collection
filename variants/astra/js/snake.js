// Cells are row-major indices. A direction is the signed offset to a neighbor.
const SIZE = 18;
const CELLS = SIZE * SIZE;
const DIRECTIONS = [1, SIZE, -1, -SIZE];

function onBoard(from, to) {
  return to >= 0 && to < CELLS && Math.abs(from % SIZE - to % SIZE) <= 1;
}

class Snake {
  constructor() {
    this.body = [9, 8, 7, 6, 5].map(x => 8 * SIZE + x);
    this.previous = this.body;
    this.direction = 1;
    this.queue = [];
  }

  turn(direction) {
    const last = this.queue.at(-1) ?? this.direction;
    if (this.queue.length < 2 && Math.abs(direction) !== Math.abs(last)) {
      this.queue.push(direction);
    }
  }

  static legal(body, next, food) {
    if (!onBoard(body[0], next) || next === body[1]) return false;
    // The tail leaves its cell on the same tick, unless we grow.
    const index = body.indexOf(next);
    return index === -1 || (index === body.length - 1 && next !== food);
  }

  move(food, direction = this.queue.shift() ?? this.direction) {
    const next = this.body[0] + direction;
    if (!Snake.legal(this.body, next, food)) return false;
    this.direction = direction;
    this.previous = this.body;
    this.body = [next, ...this.body];
    if (next !== food) this.body.pop();
    return true;
  }
}

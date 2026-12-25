class AIController {
  constructor() {
    this.parent = new Int16Array(CELLS);
    this.open = new Int16Array(CELLS);
    this.visits = new Uint16Array(CELLS);
    this.lastFood = null;
    // Sweep alternating rows, reserving column zero for the return trip.
    const cycle = [];
    for (let y = 0; y < SIZE; y++) {
      for (let x = 1; x < SIZE; x++) cycle.push(y * SIZE + (y % 2 ? SIZE - x : x));
    }
    for (let y = SIZE - 1; y >= 0; y--) cycle.push(y * SIZE);
    this.cycle = cycle;
    this.rank = new Int16Array(CELLS);
    cycle.forEach((cell, i) => this.rank[cell] = i);
  }

  distance(a, b) {
    return (this.rank[b] - this.rank[a] + CELLS) % CELLS;
  }

  ordered(body) {
    let span = 0;
    for (let i = 1; i < body.length; i++) {
      span += this.distance(body[i], body[i - 1]);
      if (span >= CELLS) return false;
    }
    return true;
  }

  // BFS doubles as a flood fill. When ordered, restrict shortcuts to the
  // forward arc ending at the food, never overtaking the tail or the food.
  search(body, goal, ordered = false) {
    const head = body[0];
    const limit = Math.min(this.distance(head, goal), this.distance(head, body.at(-1)) - 1);
    this.parent.fill(-1);
    for (const cell of body) this.parent[cell] = -2;
    if (goal === body.at(-1)) this.parent[goal] = -1;
    this.open[0] = head;
    let count = 1;
    for (let i = 0; i < count; i++) {
      const from = this.open[i];
      for (const dir of DIRECTIONS) {
        const next = from + dir;
        if (!onBoard(from, next) || this.parent[next] !== -1) continue;
        if (ordered && (this.distance(head, next) > limit ||
            this.distance(head, next) <= this.distance(head, from))) continue;
        this.parent[next] = from;
        this.open[count++] = next;
      }
    }
    const path = [];
    if (this.parent[goal] >= 0) {
      for (let at = goal; at !== head; at = this.parent[at]) path.push(at);
      path.reverse();
    }
    return { path, area: count };
  }

  choose(body, food) {
    const head = body[0];
    if (food !== this.lastFood) {
      this.visits.fill(0);
      this.lastFood = food;
    }
    this.visits[head]++;
    const ordered = this.ordered(body);
    const { path } = this.search(body, food, ordered);
    if (path.length) {
      // Simulate all moves including the final growth before checking escape.
      const future = [...path].reverse().concat(body).slice(0, body.length + 1);
      if (future.length === CELLS || this.search(future, future.at(-1)).path.length) {
        return path[0] - head;
      }
    }
    // In cycle order the successor is always vacant or the departing tail.
    if (ordered) return this.cycle[(this.rank[head] + 1) % CELLS] - head;

    // A human handoff can have arbitrary geometry. Prefer a connected tail,
    // then plenty of space, penalizing repeated detours around the same loop.
    let best = -Infinity;
    let move;
    for (const dir of DIRECTIONS) {
      const next = head + dir;
      if (!Snake.legal(body, next, food)) continue;
      const future = [next, ...body];
      if (next !== food) future.pop();
      const escape = this.search(future, future.at(-1));
      const score = (escape.path.length ? CELLS * 2 : 0) + escape.area - 4 * this.visits[next];
      if (score > best) {
        best = score;
        move = dir;
      }
    }
    return move;
  }
}

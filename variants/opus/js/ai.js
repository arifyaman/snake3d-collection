/*
 * ai.js - the autoplay brain: shortest path to the food, guarded by two
 * guarantees that keep the snake alive and keep it making progress.
 *
 *   SAFE     The head can reach the tail through free cells. The snake can then
 *            follow its own tail forever, so it can never be trapped.
 *   ORDERED  The body lies in order along a Hamiltonian cycle (a loop that
 *            visits every cell once). The rest of the loop is then free, so
 *            walking it is always possible and always arrives at the food.
 *            Ordered implies safe, and eating can never break it.
 *
 * Being safe is not enough on its own: a long snake can end up chasing its tail
 * in a loop that never reaches the food. So shortcuts only have to be safe while
 * the snake is short and flexible, and have to stay ordered once it is long.
 *
 * Each tick, in order of preference:
 *   1. Follow the shortest path to the food that ends in an acceptable position.
 *   2. Otherwise move along the cycle towards the food, cutting corners wherever
 *      the body stays ordered.
 *   3. If the body is not ordered yet, follow the cycle until it is.
 *   4. If that is blocked, make any safe move and wait for an opening.
 *   5. If nothing is safe (a human handed over a trapped snake), take the move
 *      that leaves the most room, so the body gets time to clear an exit.
 */
window.Snake3D = window.Snake3D || {};

(function (Snake3D) {
  'use strict';

  /** Below this length a food path only has to be safe, not ordered. */
  const FLEXIBLE_LENGTH = 60;

  class AIController {
    constructor(grid) {
      this.grid = grid;

      // The cells the AI intends to visit next (nearest first). It doubles as
      // the data for the path hint drawn by the scene.
      this.plan = [];
      this.planTarget = -1;

      // Scratch buffers, reused by every search.
      this.vacateTime = new Int16Array(grid.size);
      this.distance = new Int16Array(grid.size);
      this.parent = new Int16Array(grid.size);
      this.frontier = new Int16Array(grid.size);

      // cycleIndex[cell] = position of the cell on the Hamiltonian cycle.
      this.cycleIndex = AIController.buildHamiltonianCycle(grid);
    }

    /** Forget the current plan (new game, or a human was steering). */
    reset() {
      this.plan.length = 0;
      this.planTarget = -1;
    }

    /** Pick the direction for the next tick. */
    chooseDirection(snake, foodCell) {
      // A verified path stays valid while nobody else steers, so keep it. A
      // fresh search could swap in an equally short path that is not safe.
      const planIsCurrent = this.planTarget === foodCell && this.plan.length > 0 &&
        this.directionTo(snake.head, this.plan[0]) !== -1 && !snake.isDeadly(this.plan[0]);

      if (!planIsCurrent) {
        this.plan = this.findSafeFoodPath(snake.body, foodCell);
        this.planTarget = this.plan.length ? foodCell : -1;
      }
      if (this.plan.length) return this.directionTo(snake.head, this.plan.shift());

      const move = this.findWaitingMove(snake.body, foodCell);
      return move === -1 ? snake.direction : this.directionTo(snake.head, move);
    }

    // --- Strategy ----------------------------------------------------------

    /**
     * Shortest path to the food that ends in an acceptable position. If the
     * overall shortest path is a trap, try the best path through each first step.
     */
    findSafeFoodPath(body, foodCell) {
      const direct = this.findPath(body, foodCell);
      if (!direct.length) return direct;
      if (this.isAcceptable(this.simulate(body, direct, foodCell))) return direct;

      let best = [];
      for (let dir = 0; dir < 4; dir++) {
        const first = this.grid.neighbor(body[0], dir);
        if (first === direct[0] || !this.isLegal(body, first)) continue;
        const moved = this.simulate(body, [first], foodCell);
        const path = [first, ...this.findPath(moved, foodCell)];
        const reachesFood = path[path.length - 1] === foodCell;
        if (!reachesFood || (best.length && path.length >= best.length)) continue;
        if (this.isAcceptable(this.simulate(body, path, foodCell))) best = path;
      }
      return best;
    }

    /** The move to make while there is no good path to the food; -1 if doomed. */
    findWaitingMove(body, foodCell) {
      const head = body[0];
      const size = this.grid.size;
      const foodAhead = this.cycleDistance(head, foodCell);
      const canFollowCycle = this.canFollowCycle(body, foodCell);
      let bestMove = -1;
      let bestScore = -1;

      for (let dir = 0; dir < 4; dir++) {
        const cell = this.grid.neighbor(head, dir);
        if (!this.isLegal(body, cell)) continue;

        const moved = this.simulate(body, [cell], foodCell);
        const remaining = this.cycleDistance(cell, foodCell);
        const isNextOnCycle = this.cycleDistance(head, cell) === 1;

        // Each tier is `size` points above the one below it.
        let score;
        if (remaining < foodAhead && this.isOrdered(moved)) {
          score = 5 * size - remaining;
        } else if (isNextOnCycle && canFollowCycle) {
          score = 3 * size;
        } else if (this.isSafe(moved)) {
          // Random, because a fixed preference can repeat the same loop forever.
          score = (isNextOnCycle ? 2 : 1) * size + Math.random();
        } else {
          score = this.countReachable(moved);
        }

        if (score > bestScore) {
          bestScore = score;
          bestMove = cell;
        }
      }
      return bestMove;
    }

    // --- Guarantees --------------------------------------------------------

    isAcceptable(body) {
      return this.isOrdered(body) || (body.length < FLEXIBLE_LENGTH && this.isSafe(body));
    }

    isSafe(body) {
      return this.findPath(body, body[body.length - 1], true).length > 0;
    }

    /** Walking the cycle from the head meets the tail first and the neck last. */
    isOrdered(body) {
      let previous = this.grid.size;
      for (let i = 1; i < body.length; i++) {
        const distance = this.cycleDistance(body[0], body[i]);
        if (distance >= previous) return false;
        previous = distance;
      }
      return true;
    }

    /**
     * Would the snake survive walking the cycle from here, even though its body
     * is not ordered? True if every segment has moved on before the head arrives.
     */
    canFollowCycle(body, foodCell) {
      const foodAhead = this.cycleDistance(body[0], foodCell);
      for (let i = 1; i < body.length; i++) {
        const arrival = this.cycleDistance(body[0], body[i]);
        const growth = arrival > foodAhead ? 1 : 0;
        if (arrival < body.length - i + growth) return false;
      }
      return true;
    }

    /** Steps from one cell to another when walking along the cycle. */
    cycleDistance(from, to) {
      const steps = this.cycleIndex[to] - this.cycleIndex[from];
      return steps < 0 ? steps + this.grid.size : steps;
    }

    // --- Rules, applied to a hypothetical body -----------------------------

    isLegal(body, cell) {
      if (cell === -1) return false;
      const index = body.indexOf(cell);
      return index === -1 || index === body.length - 1;
    }

    /** The body after walking `path`, growing if the path eats the food. */
    simulate(body, path, foodCell) {
      const grown = path.includes(foodCell) ? 1 : 0;
      return path.slice().reverse().concat(body).slice(0, body.length + grown);
    }

    directionTo(from, to) {
      for (let dir = 0; dir < 4; dir++) {
        if (this.grid.neighbor(from, dir) === to) return dir;
      }
      return -1;
    }

    // --- Searches ----------------------------------------------------------

    /**
     * Breadth-first search from the head to `target`. Returns the cells to
     * visit, or an empty array when the target cannot be reached.
     *
     * The body is treated as moving: segment i has left its cell once the head
     * has made (length - i) steps, so a path may cross cells that will be empty
     * on arrival. With `frozen` the body never moves (apart from the target);
     * the safety check uses that stricter version, because its "follow the
     * tail forever" guarantee must also hold if the snake eats on the way.
     */
    findPath(body, target, frozen = false) {
      const { neighbors } = this.grid;
      const { distance, parent, frontier } = this;
      this.markBody(body, frozen);
      if (frozen) this.vacateTime[target] = 0;

      distance.fill(-1);
      distance[body[0]] = 0;
      frontier[0] = body[0];
      let read = 0;
      let write = 1;

      while (read < write) {
        const cell = frontier[read++];
        const arrival = distance[cell] + 1;
        for (let dir = 0; dir < 4; dir++) {
          const next = neighbors[cell * 4 + dir];
          if (next === -1 || distance[next] !== -1 || arrival < this.vacateTime[next]) continue;
          distance[next] = arrival;
          parent[next] = cell;
          if (next === target) return this.tracePath(body[0], target);
          frontier[write++] = next;
        }
      }
      return [];
    }

    tracePath(start, target) {
      const path = [];
      for (let cell = target; cell !== start; cell = this.parent[cell]) path.push(cell);
      return path.reverse();
    }

    /** Flood fill: how many cells the head can get to, given a moving body. */
    countReachable(body) {
      const { neighbors } = this.grid;
      const { distance, frontier } = this;
      this.markBody(body, false);

      distance.fill(-1);
      distance[body[0]] = 0;
      frontier[0] = body[0];
      let read = 0;
      let write = 1;
      while (read < write) {
        const cell = frontier[read++];
        const arrival = distance[cell] + 1;
        for (let dir = 0; dir < 4; dir++) {
          const next = neighbors[cell * 4 + dir];
          if (next === -1 || distance[next] !== -1 || arrival < this.vacateTime[next]) continue;
          distance[next] = arrival;
          frontier[write++] = next;
        }
      }
      return write - 1;
    }

    /** Fill vacateTime: the first step at which each cell may be entered. */
    markBody(body, frozen) {
      this.vacateTime.fill(0);
      for (let i = 0; i < body.length; i++) {
        this.vacateTime[body[i]] = frozen ? 32767 : body.length - i;
      }
    }

    // --- Hamiltonian cycle -------------------------------------------------

    /**
     * Number the cells along a loop through the whole grid. Column 0 is the way
     * back up; the other columns are swept in a zigzag, one row at a time. This
     * needs an even number of rows.
     */
    static buildHamiltonianCycle(grid) {
      if (grid.rows % 2 !== 0) throw new Error('The autoplay AI needs an even number of rows');

      const index = new Int16Array(grid.size);
      let position = 0;
      for (let row = 0; row < grid.rows; row++) {
        for (let i = 1; i < grid.cols; i++) {
          index[grid.cell(row % 2 === 0 ? i : grid.cols - i, row)] = position++;
        }
      }
      for (let row = grid.rows - 1; row >= 0; row--) index[grid.cell(0, row)] = position++;
      return index;
    }
  }

  Snake3D.AIController = AIController;
})(window.Snake3D);

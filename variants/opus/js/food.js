/*
 * food.js - where the food is and where it may appear next.
 */
window.Snake3D = window.Snake3D || {};

(function (Snake3D) {
  'use strict';

  class Food {
    constructor(grid) {
      this.grid = grid;
      this.cell = -1;
    }

    /**
     * Move the food to a uniformly random free cell. Picking the n-th free cell
     * (instead of retrying random cells) stays exact on a nearly full board.
     * Returns false when the snake fills the board and there is nowhere to go.
     */
    spawn(snake) {
      const freeCells = this.grid.size - snake.length;
      if (freeCells === 0) {
        this.cell = -1;
        return false;
      }
      let remaining = Math.floor(Math.random() * freeCells);
      for (let cell = 0; cell < this.grid.size; cell++) {
        if (snake.occupied[cell]) continue;
        if (remaining === 0) {
          this.cell = cell;
          break;
        }
        remaining--;
      }
      return true;
    }
  }

  Snake3D.Food = Food;
})(window.Snake3D);

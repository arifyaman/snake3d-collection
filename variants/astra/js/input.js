class InputManager {
  constructor(game, action) {
    this.game = game;
    this.action = action;
    this.keys = { ArrowUp: -SIZE, KeyW: -SIZE, ArrowRight: 1, KeyD: 1,
      ArrowDown: SIZE, KeyS: SIZE, ArrowLeft: -1 };
    this.rates = document.querySelectorAll('#rates button');
    for (const button of document.querySelectorAll('button')) {
      button.addEventListener('click', event => {
        if (event.detail) button.blur();
        if (button.dataset.rate) {
          this.cancelLeft();
          action('rate', Number(button.dataset.rate));
        } else action(button.id);
      });
    }
    window.addEventListener('keydown', e => this.keydown(e));
    window.addEventListener('keyup', e => {
      if (e.code === 'KeyA' && this.leftTimer) {
        this.cancelLeft();
        action('auto');
      }
    });
    window.addEventListener('blur', () => this.cancelLeft());
    document.addEventListener('visibilitychange', () => {
      this.cancelLeft();
      if (document.hidden && game.state === 'playing') action('pause');
    });
    this.swipes();
  }

  cancelLeft() {
    clearTimeout(this.leftTimer);
    this.leftTimer = null;
  }

  turn(dir) {
    if (this.game.state === 'playing' && !this.game.auto) this.game.snake.turn(dir);
  }

  keydown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    const code = e.code;
    if (/^(Digit|Numpad)[123]$/.test(code)) {
      this.rates[Number(code.at(-1)) - 1].click();
    } else if (code in this.keys) {
      e.preventDefault();
      this.turn(this.keys[code]);
    } else if (code === 'KeyA') {
      // A serves two roles. Resolve taps on release; holds are WASD left.
      if (this.game.auto || this.game.state !== 'playing') this.action('auto');
      else this.leftTimer = setTimeout(() => {
        this.leftTimer = null;
        this.turn(-1);
      }, 140);
    } else if (code === 'KeyP' || code === 'Escape') this.action('pause');
    else if (code === 'KeyM') this.action('sound');
    else if (code === 'Space' || code === 'Enter') {
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (this.game.state === 'menu') this.action('start');
      else if (this.game.state !== 'playing') this.action('again');
    }
  }

  swipes() {
    let start;
    // Cancel the native fling as well as scrolling. Otherwise some mobile
    // browsers consume the first button tap immediately following a swipe.
    window.addEventListener('touchmove', event => {
      if (start && event.cancelable) event.preventDefault();
    }, { passive: false });
    window.addEventListener('pointerdown', e => {
      if (e.isPrimary && !e.target.closest('button')) start = e;
    });
    window.addEventListener('pointermove', e => {
      if (!start || e.pointerId !== start.pointerId) return;
      const dx = e.clientX - start.clientX, dy = e.clientY - start.clientY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
      this.turn(Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : SIZE * Math.sign(dy));
      start = e;
    });
    const end = () => { start = null; };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }
}

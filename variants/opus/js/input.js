/*
 * input.js - keyboard, swipe and d-pad input, translated into actions.
 *
 * `actions` provides: steer(dir), confirm(), togglePause(), toggleAutoplay(),
 * cycleTimeScale(), toggleMute(). This file knows nothing about what they do.
 */
window.Snake3D = window.Snake3D || {};

(function (Snake3D) {
  'use strict';

  const { Dir } = Snake3D;
  const SWIPE_DISTANCE = 24; // px

  // The A key is reserved for autoplay, so Q takes its place as "left".
  const TURN_KEYS = {
    ArrowUp: Dir.UP, ArrowRight: Dir.RIGHT, ArrowDown: Dir.DOWN, ArrowLeft: Dir.LEFT,
    w: Dir.UP, d: Dir.RIGHT, s: Dir.DOWN, q: Dir.LEFT,
  };

  class InputManager {
    constructor({ canvas, dpad, actions }) {
      this.actions = actions;
      this.commandKeys = {
        a: actions.toggleAutoplay,
        f: actions.cycleTimeScale,
        m: actions.toggleMute,
        p: actions.togglePause,
        Escape: actions.togglePause,
        Enter: actions.confirm,
        ' ': actions.confirm,
      };
      window.addEventListener('keydown', (event) => this.onKeyDown(event));
      this.bindDpad(dpad);
      this.bindSwipe(canvas);
    }

    onKeyDown(event) {
      if (event.ctrlKey || event.metaKey || event.altKey) return; // browser shortcuts
      const key = InputManager.normalizeKey(event);

      if (key in TURN_KEYS) {
        event.preventDefault(); // arrows would scroll
        if (!event.repeat) this.actions.steer(TURN_KEYS[key]);
        return;
      }
      if (!(key in this.commandKeys)) return;

      // Enter and Space on a focused button already click that button.
      const isConfirm = key === 'Enter' || key === ' ';
      if (isConfirm && event.target instanceof Element && event.target.closest('button')) return;

      event.preventDefault();
      if (!event.repeat) this.commandKeys[key]();
    }

    /** Letters by their printed label; by position on non-Latin layouts. */
    static normalizeKey(event) {
      if (event.key.length !== 1 || event.key === ' ') return event.key;
      const letter = event.key.toLowerCase();
      if (/^[a-z]$/.test(letter)) return letter;
      return event.code.startsWith('Key') ? event.code.slice(3).toLowerCase() : letter;
    }

    bindDpad(dpad) {
      dpad.addEventListener('pointerdown', (event) => {
        const button = event.target.closest('[data-dir]');
        if (!button) return;
        event.preventDefault();
        this.actions.steer(Number(button.dataset.dir));
      });
      dpad.addEventListener('contextmenu', (event) => event.preventDefault());
    }

    /** Turns register mid-swipe, so one drag can chain several of them. */
    bindSwipe(canvas) {
      let pointerId = null;
      let startX = 0;
      let startY = 0;

      canvas.addEventListener('pointerdown', (event) => {
        if (event.pointerType === 'mouse' || pointerId !== null) return;
        pointerId = event.pointerId;
        startX = event.clientX;
        startY = event.clientY;
      });
      canvas.addEventListener('pointermove', (event) => {
        if (event.pointerId !== pointerId) return;
        const dx = event.clientX - startX;
        const dy = event.clientY - startY;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_DISTANCE) return;
        if (Math.abs(dx) > Math.abs(dy)) this.actions.steer(dx > 0 ? Dir.RIGHT : Dir.LEFT);
        else this.actions.steer(dy > 0 ? Dir.DOWN : Dir.UP);
        startX = event.clientX;
        startY = event.clientY;
      });
      const release = (event) => {
        if (event.pointerId === pointerId) pointerId = null;
      };
      canvas.addEventListener('pointerup', release);
      canvas.addEventListener('pointercancel', release);
    }
  }

  Snake3D.InputManager = InputManager;
})(window.Snake3D);

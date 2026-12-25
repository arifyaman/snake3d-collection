// ============================================================
// input.js - keyboard, swipe and D-pad input.
// All game actions are forwarded through callbacks so the input
// layer never touches game state directly.
// ============================================================

import { DIR } from './snake.js';

// Movement keys. NOTE: `A` is deliberately NOT a movement key - the spec
// reserves it for the autoplay toggle (§1.3) and the acceptance checklist
// tests autoplay via the `A` key. Left movement is therefore on the arrow
// keys; W/S/D still cover up/down/right.
const KEY_DIRS = {
  ArrowUp: DIR.up, KeyW: DIR.up,
  ArrowDown: DIR.down, KeyS: DIR.down,
  ArrowLeft: DIR.left,
  ArrowRight: DIR.right, KeyD: DIR.right,
};

const SWIPE_MIN_PX = 24;
const TAP_MAX_PX = 10;

export class InputManager {
  /**
   * @param {object} handlers
   * @param {(dir:{x:number,z:number}) => void} handlers.onDirection
   * @param {() => void} handlers.onPause
   * @param {() => void} handlers.onAutoplay
   * @param {() => void} handlers.onMute
   * @param {() => void} handlers.onConfirm  (Enter/Space/tap in menu contexts)
   * @param {() => void} handlers.onRestart
   * @param {(dir:number) => void} handlers.onSpeedCycle  (-1 slower, +1 faster)
   * @param {HTMLElement} handlers.canvas
   */
  constructor({ onDirection, onPause, onAutoplay, onMute, onConfirm, onRestart, onSpeedCycle, canvas }) {
    this.canvas = canvas;
    this.h = { onDirection, onPause, onAutoplay, onMute, onConfirm, onRestart, onSpeedCycle };

    window.addEventListener('keydown', (e) => this._onKey(e), { passive: false });
    this._bindTouch(canvas);
    this._bindDpad();
  }

  _onKey(e) {
    // Never hijack keys while a form control has focus (the autoplay
    // switch is a checkbox; let Space/Enter work natively there).
    const tag = document.activeElement && document.activeElement.tagName;
    const inControl = tag === 'INPUT' || tag === 'BUTTON' || tag === 'TEXTAREA';

    const dir = KEY_DIRS[e.code];
    if (dir) {
      e.preventDefault();
      this.h.onDirection(dir);
      return;
    }

    switch (e.code) {
      case 'KeyP':
      case 'Escape':
        e.preventDefault();
        this.h.onPause();
        break;
      case 'KeyA':
        if (!e.repeat) { e.preventDefault(); this.h.onAutoplay(); }
        break;
      case 'KeyM':
        if (!e.repeat) { e.preventDefault(); this.h.onMute(); }
        break;
      case 'KeyR':
        if (!e.repeat) { e.preventDefault(); this.h.onRestart(); }
        break;
      case 'BracketLeft':
        if (!e.repeat) { e.preventDefault(); this.h.onSpeedCycle(-1); }
        break;
      case 'BracketRight':
        if (!e.repeat) { e.preventDefault(); this.h.onSpeedCycle(1); }
        break;
      case 'Enter':
      case 'Space':
        // In menu / game-over contexts these confirm; in control context
        // let the native button activation happen instead.
        if (!inControl) { e.preventDefault(); this.h.onConfirm(); }
        break;
      default:
        break;
    }
  }

  _bindTouch(canvas) {
    let startX = 0;
    let startY = 0;
    let active = false;

    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) { active = false; return; }
      active = true;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    }, { passive: true });

    canvas.addEventListener('touchmove', (e) => {
      if (!active) return;
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN_PX) return;
      // Fire on the dominant axis, then reset the anchor so one continuous
      // drag can chain multiple turns.
      if (Math.abs(dx) > Math.abs(dy)) {
        this.h.onDirection(dx > 0 ? DIR.right : DIR.left);
      } else {
        this.h.onDirection(dy > 0 ? DIR.down : DIR.up);
      }
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    }, { passive: true });

    canvas.addEventListener('touchend', (e) => {
      if (!active) return;
      active = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      // A tap (not a swipe) acts as "confirm" for menu/game-over screens.
      if (Math.max(Math.abs(dx), Math.abs(dy)) <= TAP_MAX_PX) this.h.onConfirm();
    }, { passive: true });
  }

  _bindDpad() {
    document.querySelectorAll('#touch-controls .dpad').forEach((btn) => {
      const dirMap = { up: DIR.up, down: DIR.down, left: DIR.left, right: DIR.right };
      const dir = dirMap[btn.dataset.dir];
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.h.onDirection(dir);
      });
    });
  }
}
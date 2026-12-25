// ============================================================
// ui.js - HUD, overlays, autoplay switch, mute, score bump.
// Pure DOM work; no game logic lives here.
// ============================================================

const $ = (id) => document.getElementById(id);

export class UI {
  constructor() {
    this.el = {
      hud: $('hud'),
      score: $('hud-score'),
      high: $('hud-high'),
      level: $('hud-level'),
      badge: $('auto-badge'),
      autoplayToggle: $('autoplay-toggle'),
      muteBtn: $('mute-btn'),
      pauseBtn: $('pause-btn'),
      overlayMenu: $('overlay-menu'),
      overlayPause: $('overlay-pause'),
      overlayGameover: $('overlay-gameover'),
      btnStart: $('btn-start'),
      btnResume: $('btn-resume'),
      btnAgain: $('btn-again'),
      gameoverTitle: $('gameover-title'),
      finalScore: $('final-score'),
      finalBest: $('final-best'),
      newBest: $('new-best'),
      flash: $('flash'),
      speedBtns: Array.from(document.querySelectorAll('.speed-btn')),
    };
    this._goTimer = null;
    this.el.flash.addEventListener('animationend', () => {
      this.el.flash.classList.remove('flashing');
    });
  }

  /**
   * Wire DOM controls to game callbacks.
   * @param {{onStart:Function,onResume:Function,onAutoplayToggle:Function,
   *          onMute:Function,onPause:Function}} cb
   */
  bind({ onStart, onResume, onAutoplayToggle, onMute, onPause, onSpeed }) {
    this.el.btnStart.addEventListener('click', onStart);
    this.el.btnAgain.addEventListener('click', onStart);
    this.el.btnResume.addEventListener('click', onResume);
    this.el.autoplayToggle.addEventListener('change', (e) => {
      onAutoplayToggle(e.target.checked);
    });
    this.el.muteBtn.addEventListener('click', onMute);
    this.el.pauseBtn.addEventListener('click', onPause);
    for (const btn of this.el.speedBtns) {
      btn.addEventListener('click', () => onSpeed(Number(btn.dataset.speed)));
    }
  }

  /** Highlight the active speed preset button. */
  setSpeed(multiplier) {
    for (const btn of this.el.speedBtns) {
      btn.classList.toggle('active', Number(btn.dataset.speed) === multiplier);
    }
  }

  setScore(v, bump = false) {
    this.el.score.textContent = String(v);
    if (bump) {
      const el = this.el.score;
      el.classList.remove('bump');
      void el.offsetWidth; // restart the CSS animation
      el.classList.add('bump');
    }
  }

  setHigh(v) {
    this.el.high.textContent = String(v);
  }

  setLevel(v) {
    this.el.level.textContent = String(v);
  }

  setAutoplay(on) {
    this.el.autoplayToggle.checked = on;
    this.el.badge.classList.toggle('hidden', !on);
  }

  setMuted(m) {
    this.el.muteBtn.textContent = m ? '🔇' : '🔊';
    this.el.muteBtn.setAttribute('aria-pressed', String(m));
  }

  /**
   * Switch visible screen.
   * @param {'menu'|'game'|'paused'|'gameover'} screen
   */
  showScreen(screen) {
    if (this._goTimer) {
      clearTimeout(this._goTimer);
      this._goTimer = null;
    }
    this.el.hud.classList.toggle('hidden', screen === 'menu');
    this.el.overlayMenu.classList.toggle('visible', screen === 'menu');
    this.el.overlayPause.classList.toggle('visible', screen === 'paused');
    this.el.overlayGameover.classList.toggle(
      'visible',
      screen === 'gameover'
    );
  }

  /**
   * Reveal the game-over panel after a short beat so the death
   * shake/flash can be seen first.
   */
  showGameOver(score, best, isNewBest, win) {
    this.el.gameoverTitle.textContent = win ? 'Perfect! You Win!' : 'Game Over';
    this.el.finalScore.textContent = String(score);
    this.el.finalBest.textContent = String(best);
    this.el.newBest.classList.toggle('hidden', !isNewBest);
    this._goTimer = setTimeout(() => {
      this._goTimer = null;
      this.showScreen('gameover');
    }, 550);
  }

  flash() {
    this.el.flash.classList.remove('flashing');
    void this.el.flash.offsetWidth;
    this.el.flash.classList.add('flashing');
  }
}
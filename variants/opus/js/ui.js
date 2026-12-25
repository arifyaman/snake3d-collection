/*
 * ui.js - HUD, overlays, autoplay switch, and sound effects.
 */
window.Snake3D = window.Snake3D || {};

(function (Snake3D) {
  'use strict';

  const { State } = Snake3D;
  const GAME_OVER_DELAY = 850; // ms; lets the crash play out first
  const EAT_SOUND_GAP = 70; // ms; keeps fast-forward from piling up beeps
  const MUTE_KEY = 'snake3d.muted';

  /** Short oscillator beeps. The audio context is created on first use. */
  class SoundEffects {
    constructor() {
      this.context = null;
      this.lastEat = -Infinity;
      try {
        this.muted = localStorage.getItem(MUTE_KEY) === '1';
      } catch {
        this.muted = false;
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      try {
        localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
      } catch {
        // Not remembered, but still applied.
      }
      return this.muted;
    }

    start() { this.tone(330, 0, 0.1); this.tone(495, 0.09, 0.14); }
    eat() {
      const now = performance.now();
      if (now - this.lastEat < EAT_SOUND_GAP) return;
      this.lastEat = now;
      this.tone(620, 0, 0.07);
      this.tone(930, 0.06, 0.1);
    }

    win() { [523, 659, 784, 1047].forEach((pitch, i) => this.tone(pitch, i * 0.12, 0.2)); }
    die() { this.tone(300, 0, 0.5, { slideTo: 55, type: 'sawtooth' }); }
    toggle(on) { this.tone(on ? 520 : 700, 0, 0.12, { slideTo: on ? 780 : 420, type: 'sine' }); }

    tone(frequency, delay, duration, { slideTo = frequency, type = 'triangle' } = {}) {
      if (this.muted) return;
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      this.context = this.context || new AudioContext();
      if (this.context.state === 'suspended') this.context.resume();

      const begin = this.context.currentTime + delay;
      const end = begin + duration;
      const oscillator = this.context.createOscillator();
      const volume = this.context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, begin);
      oscillator.frequency.exponentialRampToValueAtTime(slideTo, end);
      volume.gain.setValueAtTime(0.0001, begin);
      volume.gain.exponentialRampToValueAtTime(0.12, begin + 0.01);
      volume.gain.exponentialRampToValueAtTime(0.0001, end);
      oscillator.connect(volume).connect(this.context.destination);
      oscillator.start(begin);
      oscillator.stop(end);
    }
  }

  class UI {
    constructor(game) {
      this.game = game;
      this.sound = new SoundEffects();
      this.gameOverTimer = 0;

      const byId = (id) => document.getElementById(id);
      this.elements = {
        hud: byId('hud'),
        score: byId('score'),
        level: byId('level'),
        speed: byId('speed'),
        best: byId('best'),
        badge: byId('auto-badge'),
        autoplay: byId('autoplay-toggle'),
        timeScale: byId('timescale-button'),
        pause: byId('pause-button'),
        mute: byId('mute-button'),
        dpad: byId('dpad'),
        flash: byId('flash'),
        start: byId('start-button'),
        finalTitle: byId('gameover-title'),
        finalScore: byId('final-score'),
        finalBest: byId('final-best'),
        newBest: byId('new-best'),
      };
      this.overlays = {
        [State.MENU]: byId('menu-overlay'),
        [State.PAUSED]: byId('pause-overlay'),
        [State.GAME_OVER]: byId('gameover-overlay'),
      };

      this.bindButtons(byId);
      this.bindGame();

      this.elements.start.disabled = false;
      this.elements.start.textContent = 'Start Game';
      this.updateStats();
      this.updateMuteButton();
      this.onState(game.state);
    }

    // --- Wiring ------------------------------------------------------------

    bindButtons(byId) {
      const { game, elements } = this;
      elements.start.addEventListener('click', () => game.start());
      byId('restart-button').addEventListener('click', () => game.start());
      byId('resume-button').addEventListener('click', () => game.resume());
      byId('pause-restart-button').addEventListener('click', () => game.start());
      elements.autoplay.addEventListener('click', () => game.toggleAutoplay());
      elements.timeScale.addEventListener('click', () => game.cycleTimeScale());
      elements.pause.addEventListener('click', () => game.togglePause());
      elements.mute.addEventListener('click', () => this.toggleMute());
    }

    bindGame() {
      const { game, sound } = this;
      game.on('state', (state) => this.onState(state));
      game.on('start', () => {
        this.updateStats();
        sound.start();
      });
      game.on('eat', () => {
        this.updateStats();
        this.bumpScore();
        sound.eat();
      });
      game.on('end', (result) => this.onEnd(result));
      game.on('autoplay', (enabled) => {
        this.updateAutoplay(enabled);
        sound.toggle(enabled);
      });
      game.on('timescale', (scale) => this.updateTimeScale(scale));
    }

    // --- Actions -----------------------------------------------------------

    /** Enter or Space: start or restart, once the matching screen is showing. */
    confirm() {
      const { game } = this;
      const canStart = game.state === State.MENU || game.state === State.GAME_OVER;
      if (canStart && this.isShowing(game.state)) game.start();
    }

    toggleMute() {
      this.sound.toggleMute();
      this.updateMuteButton();
      this.sound.toggle(true); // silent when it was just muted
    }

    // --- Reactions ---------------------------------------------------------

    onState(state) {
      clearTimeout(this.gameOverTimer);
      const { pause } = this.elements;
      const isPaused = state === State.PAUSED;
      pause.disabled = state !== State.PLAYING && !isPaused;
      pause.setAttribute('aria-label', isPaused ? 'Resume' : 'Pause');
      pause.classList.toggle('is-paused', isPaused);

      // The game over screen is shown by onEnd(), after a short delay.
      this.showOverlay(state === State.GAME_OVER ? null : state);
    }

    onEnd({ score, isNewHighScore, won }) {
      const { elements, game, sound } = this;
      elements.finalTitle.textContent = won ? 'Perfect Game!' : 'Game Over';
      elements.finalScore.textContent = score;
      elements.finalBest.textContent = `Best: ${game.highScore}`;
      elements.finalBest.hidden = isNewHighScore;
      elements.newBest.hidden = !isNewHighScore;
      this.updateStats();

      if (won) {
        sound.win();
      } else {
        sound.die();
        elements.flash.animate([{ opacity: 0.5 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' });
      }
      this.gameOverTimer = setTimeout(() => this.showOverlay(State.GAME_OVER), GAME_OVER_DELAY);
    }

    // --- Views -------------------------------------------------------------

    isShowing(state) { return this.overlays[state].classList.contains('visible'); }

    showOverlay(name) {
      for (const [key, overlay] of Object.entries(this.overlays)) {
        overlay.classList.toggle('visible', key === name);
      }
      if (this.overlays[name]) {
        // A focus ring is only noise on touch screens.
        if (window.matchMedia('(pointer: coarse)').matches) return;
        this.overlays[name].querySelector('.primary').focus({ preventScroll: true });
      } else if (document.activeElement && document.activeElement.closest('.overlay')) {
        document.activeElement.blur();
      }
    }

    updateStats() {
      const { game, elements } = this;
      elements.score.textContent = game.score;
      elements.level.textContent = game.level;
      elements.speed.textContent = game.speed.toFixed(game.timeScale > 1 ? 0 : 1);
      elements.best.textContent = Math.max(game.highScore, game.score);
    }

    bumpScore() {
      if (this.game.timeScale > 1) return; // would restart nonstop
      this.elements.score.animate(
        [{ transform: 'scale(1.45)', color: '#ffffff' }, { transform: 'scale(1)' }],
        { duration: 260, easing: 'ease-out' }
      );
    }

    updateAutoplay(enabled) {
      const { autoplay, badge, dpad, timeScale } = this.elements;
      timeScale.disabled = !enabled;
      autoplay.setAttribute('aria-checked', String(enabled));
      badge.classList.toggle('visible', enabled);
      dpad.classList.toggle('inactive', enabled);
    }

    updateTimeScale(scale) {
      const { timeScale } = this.elements;
      timeScale.textContent = `${scale}x`;
      timeScale.setAttribute('aria-label', `Fast-forward: ${scale}x`);
      timeScale.classList.toggle('is-fast', scale > 1);
      this.updateStats();
    }

    updateMuteButton() {
      const { mute } = this.elements;
      mute.classList.toggle('is-muted', this.sound.muted);
      mute.setAttribute('aria-label', this.sound.muted ? 'Unmute sound' : 'Mute sound');
    }

    /** Window margins covered by the HUD and touch controls, in px. */
    getInsets(width, height) {
      const margin = 12;
      const insets = {
        top: this.elements.hud.getBoundingClientRect().bottom + margin,
        right: margin,
        bottom: margin,
        left: margin,
      };
      const dpad = this.elements.dpad.getBoundingClientRect();
      if (dpad.width > 0) { // hidden unless there is a touch screen
        if (width > height) insets.right = width - dpad.left + margin;
        else insets.bottom = height - dpad.top + margin;
      }
      return insets;
    }
  }

  Snake3D.UI = UI;
})(window.Snake3D);

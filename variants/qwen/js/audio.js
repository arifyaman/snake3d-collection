// ============================================================
// audio.js - procedural sound effects via Web Audio oscillators.
// No audio files; everything is generated. Lazily creates the
// AudioContext on the first user gesture (browser policy).
// ============================================================

const MUTE_KEY = 'neon-snake-3d-muted';

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      /* ignore */
    }
  }

  /** Create/resume the context. Call from a user-gesture handler. */
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  _tone({ freq, end = null, dur = 0.12, type = 'sine', gain = 0.12, delay = 0 }) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (end) osc.frequency.exponentialRampToValueAtTime(end, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  eat() {
    this._tone({ freq: 620, end: 930, dur: 0.09, type: 'square', gain: 0.07 });
    this._tone({ freq: 930, end: 1245, dur: 0.1, type: 'square', gain: 0.06, delay: 0.07 });
  }

  die() {
    this._tone({ freq: 290, end: 52, dur: 0.55, type: 'sawtooth', gain: 0.11 });
    this._tone({ freq: 180, end: 40, dur: 0.6, type: 'triangle', gain: 0.09, delay: 0.05 });
  }

  toggle(on) {
    this._tone({ freq: on ? 680 : 440, dur: 0.07, type: 'triangle', gain: 0.08 });
  }

  start() {
    [392, 523, 659].forEach((f, i) =>
      this._tone({ freq: f, dur: 0.12, type: 'triangle', gain: 0.08, delay: i * 0.09 })
    );
  }

  setMuted(m) {
    this.muted = m;
    try {
      localStorage.setItem(MUTE_KEY, m ? '1' : '0');
    } catch {
      /* ignore */
    }
  }
}
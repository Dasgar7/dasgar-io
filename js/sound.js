// Procedural Web Audio API sound effects for Dasgar.io
(function (root) {
  'use strict';

  class SoundManager {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.lastPelletTime = 0;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = root.AudioContext || root.webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch (_) {
        this.ctx = null;
      }
    }

    setEnabled(val) {
      this.enabled = Boolean(val);
    }

    _canPlay() {
      if (!this.enabled || !this.ctx) return false;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx.state === 'running';
    }

    playPellet() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      if (now - this.lastPelletTime < 0.045) return;
      this.lastPelletTime = now;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const baseFreq = 480 + Math.random() * 240;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, now + 0.055);

      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    }

    playEatCell(massGained = 30) {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const pitch = Math.max(180, 420 - Math.min(massGained, 200) * 0.8);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(pitch * 0.85, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.65, now + 0.14);

      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    }

    playSplit() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.13);

      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    }

    playEject() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.08);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    }

    playVirusPop() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;

      // Low boom + rapid bubble pops
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.28);

      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.31);

      for (let i = 0; i < 3; i++) {
        const pOsc = this.ctx.createOscillator();
        const pGain = this.ctx.createGain();
        const t = now + i * 0.045;
        pOsc.type = 'sine';
        pOsc.frequency.setValueAtTime(300 + i * 130, t);
        pOsc.frequency.exponentialRampToValueAtTime(650 + i * 110, t + 0.05);
        pGain.gain.setValueAtTime(0.08, t);
        pGain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
        pOsc.connect(pGain);
        pGain.connect(this.ctx.destination);
        pOsc.start(t);
        pOsc.stop(t + 0.065);
      }
    }

    playMerge() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(390, now + 0.11);

      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    }

    playDeath() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const notes = [330, 260, 195];
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const t = now + idx * 0.09;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.14);
        gain.gain.setValueAtTime(0.13, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.17);
      });
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { SoundManager };
  } else {
    root.DasgarSound = { SoundManager };
  }
})(typeof window !== 'undefined' ? window : globalThis);

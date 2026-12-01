// Ember Isle sound: tiny synthesised blips through WebAudio, no audio files. The context
// starts on the first click, as browsers require, and every call is safe before that.
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.ctx) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioContext();
    } catch {
      this.ctx = null;
    }
  }

  tone(freq, seconds, type, volume, slideTo) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + seconds);
    } catch {
      // Sound is garnish; a failure never stops the game.
    }
  }

  chop() { this.tone(190, 0.09, 'triangle', 0.16, 90); }
  pickup() { this.tone(660, 0.08, 'sine', 0.12, 990); }
  craft() { this.tone(330, 0.14, 'triangle', 0.15, 520); this.tone(520, 0.18, 'sine', 0.1, 780); }
  hurt() { this.tone(140, 0.22, 'sawtooth', 0.18, 70); }
  eat() { this.tone(520, 0.07, 'sine', 0.12, 700); }
  howl() { this.tone(520, 0.9, 'sine', 0.07, 380); }
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.25, 'sine', 0.12), i * 130)); }
}

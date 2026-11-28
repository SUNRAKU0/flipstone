// Flipstone's voice: small synthesised bleeps (no audio files, nothing to load over the wire).

export class Bleeps {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  /** Browsers only allow audio after a gesture; call this from a click or a key press. */
  unlock() {
    if (!this.ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone({ freq, to, type = 'square', duration = 0.12, gain = 0.25, delay = 0, sweep = 'exponential' }) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq), now);
    if (to && to !== freq) {
      if (sweep === 'exponential') osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), now + duration);
      else osc.frequency.linearRampToValueAtTime(to, now + duration);
    }
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(amp);
    amp.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  noise(duration = 0.18, gain = 0.18, delay = 0) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const frames = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, frames, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames) ** 2;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    const amp = this.ctx.createGain();
    amp.gain.value = gain;
    source.connect(filter);
    filter.connect(amp);
    amp.connect(this.master);
    source.start(now);
  }

  mine(block) {
    this.noise(0.14, 0.15);
    this.tone({ freq: 190 + (block % 5) * 22, to: 90, type: 'square', duration: 0.1, gain: 0.16 });
  }

  place(block) {
    this.tone({ freq: 240 + (block % 5) * 26, to: 400, type: 'triangle', duration: 0.09, gain: 0.2 });
    this.noise(0.06, 0.06);
  }

  flip(upward) {
    this.noise(0.5, 0.12);
    this.tone({ freq: upward ? 130 : 640, to: upward ? 720 : 110, type: 'sawtooth', duration: 0.42, gain: 0.14, sweep: 'linear' });
    this.tone({ freq: upward ? 65 : 320, to: upward ? 320 : 60, type: 'sine', duration: 0.5, gain: 0.2 });
  }

  pickup(count) {
    const root = 780 + Math.min(count, 12) * 12;
    this.tone({ freq: root, to: root, type: 'sine', duration: 0.12, gain: 0.24 });
    this.tone({ freq: root * 1.5, to: root * 1.5, type: 'sine', duration: 0.16, gain: 0.2, delay: 0.07 });
    this.tone({ freq: root * 2, to: root * 2, type: 'triangle', duration: 0.2, gain: 0.12, delay: 0.14 });
  }

  hurt() {
    this.noise(0.4, 0.2);
    this.tone({ freq: 170, to: 55, type: 'sawtooth', duration: 0.45, gain: 0.2, sweep: 'linear' });
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.tone({ freq, to: freq, type: 'triangle', duration: 0.32, gain: 0.22, delay: i * 0.13 });
      this.tone({ freq: freq * 2, to: freq * 2, type: 'sine', duration: 0.28, gain: 0.08, delay: i * 0.13 + 0.02 });
    });
  }

  step() {
    this.noise(0.05, 0.035);
  }
}

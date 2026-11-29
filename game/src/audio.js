// All of Flipstone's sound, made in the browser. There are no audio files and no network
// requests: each cue is a short oscillator sweep, a burst of filtered noise, or both. The audio
// context is created on the player's first interaction, and every cue quietly skips itself when
// the browser refuses audio.

export function createAudio() {
  let context = null;
  let master = null;
  let allowed = false;

  function ensure() {
    if (!allowed) return null;
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return context;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      context = new AudioCtor();
      master = context.createGain();
      master.gain.value = 0.28;
      master.connect(context.destination);
    } catch {
      context = null;
    }
    return context;
  }

  /** One oscillator, optionally sweeping between pitches, shaped by a short envelope. */
  function tone({ from, to = from, dur = 0.14, type = 'sine', gain = 0.5, delay = 0 }) {
    const ctx = ensure();
    if (!ctx || !master) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + dur);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(amp);
    amp.connect(master);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  /** A short decaying noise buffer through a low-pass: picks, thuds and rushing air. */
  function noise({ dur = 0.1, gain = 0.4, cutoff = 1400, delay = 0 }) {
    const ctx = ensure();
    if (!ctx || !master) return;
    const frames = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const amp = ctx.createGain();
    amp.gain.value = gain;
    source.connect(filter);
    filter.connect(amp);
    amp.connect(master);
    source.start(ctx.currentTime + delay);
  }

  return {
    unlock() {
      allowed = true;
      ensure();
    },
    mine() {
      noise({ dur: 0.09, gain: 0.5, cutoff: 900 });
      tone({ from: 260, to: 150, dur: 0.1, type: 'triangle', gain: 0.35 });
    },
    place() {
      noise({ dur: 0.06, gain: 0.3, cutoff: 2200 });
      tone({ from: 200, to: 320, dur: 0.1, type: 'triangle', gain: 0.4 });
    },
    collect() {
      tone({ from: 660, dur: 0.16, type: 'sine', gain: 0.4 });
      tone({ from: 990, dur: 0.22, type: 'sine', gain: 0.32, delay: 0.09 });
    },
    shard() {
      // Colder, higher and longer than a sunstone: a bonus worth hearing.
      tone({ from: 784, dur: 0.14, type: 'triangle', gain: 0.3 });
      tone({ from: 1175, dur: 0.18, type: 'triangle', gain: 0.24, delay: 0.07 });
      tone({ from: 1568, dur: 0.34, type: 'sine', gain: 0.18, delay: 0.15 });
    },
    milestone() {
      tone({ from: 523, dur: 0.16, type: 'sine', gain: 0.26 });
      tone({ from: 784, dur: 0.24, type: 'sine', gain: 0.22, delay: 0.1 });
    },
    flip() {
      // Air rushing past, a rising saw under it, then the low thump of up becoming down.
      noise({ dur: 0.36, gain: 0.24, cutoff: 1500 });
      noise({ dur: 0.5, gain: 0.14, cutoff: 500, delay: 0.08 });
      tone({ from: 90, to: 560, dur: 0.4, type: 'sawtooth', gain: 0.18 });
      tone({ from: 60, to: 300, dur: 0.46, type: 'sine', gain: 0.4 });
      tone({ from: 980, to: 240, dur: 0.3, type: 'triangle', gain: 0.1, delay: 0.04 });
    },
    life() {
      tone({ from: 340, to: 120, dur: 0.5, type: 'triangle', gain: 0.4 });
      noise({ dur: 0.35, gain: 0.2, cutoff: 500 });
    },
    win() {
      [523, 659, 784, 1046].forEach((freq, i) =>
        tone({ from: freq, dur: 0.34, type: 'sine', gain: 0.36, delay: i * 0.13 }),
      );
    },
    over() {
      tone({ from: 220, to: 82, dur: 0.9, type: 'sawtooth', gain: 0.24 });
      tone({ from: 110, to: 55, dur: 1.1, type: 'sine', gain: 0.32 });
    },
    start() {
      tone({ from: 392, to: 523, dur: 0.3, type: 'sine', gain: 0.3 });
      tone({ from: 523, to: 784, dur: 0.34, type: 'sine', gain: 0.22, delay: 0.1 });
    },
  };
}

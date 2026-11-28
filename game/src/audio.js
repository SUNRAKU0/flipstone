// Sound, synthesised in the browser: no audio files, no network. Every cue is a short
// oscillator sweep or a filtered noise burst, made with the Web Audio API the first time the
// player interacts, and silently skipped if the browser refuses an audio context.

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

  function noise({ dur = 0.1, gain = 0.4, cutoff = 1400, delay = 0 }) {
    const ctx = ensure();
    if (!ctx) return;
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
    flip() {
      tone({ from: 150, to: 640, dur: 0.4, type: 'sawtooth', gain: 0.22 });
      tone({ from: 90, to: 380, dur: 0.42, type: 'sine', gain: 0.4 });
      noise({ dur: 0.3, gain: 0.18, cutoff: 600 });
    },
    life() {
      tone({ from: 340, to: 120, dur: 0.5, type: 'triangle', gain: 0.4 });
      noise({ dur: 0.35, gain: 0.2, cutoff: 500 });
    },
    win() {
      const notes = [523, 659, 784, 1046];
      notes.forEach((freq, i) => tone({ from: freq, dur: 0.34, type: 'sine', gain: 0.36, delay: i * 0.13 }));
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

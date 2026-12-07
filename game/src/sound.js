// A tiny WebAudio synth with no sound files: a kick thump, a two-tone whistle and a filtered
// noise swell for a goal. The AudioContext is created only after a user gesture, and every
// call is a no-op when audio is unavailable, so the game never fails because of sound.
export function createSound() {
  let context = null;
  let failed = false;

  function ensure() {
    if (context !== null || failed) return context;
    const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioContextClass) {
      failed = true;
      return null;
    }
    try {
      context = new AudioContextClass();
    } catch {
      failed = true;
      context = null;
    }
    return context;
  }

  function tone(frequency, endFrequency, start, duration, volume, type) {
    const ctx = ensure();
    if (!ctx) return;
    const now = ctx.currentTime + start;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  return {
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    kick() {
      try {
        tone(150, 45, 0, 0.13, 0.25, 'sine');
      } catch {
        failed = true;
      }
    },
    whistle() {
      try {
        tone(1750, 1700, 0, 0.13, 0.12, 'square');
        tone(2100, 2050, 0.16, 0.2, 0.12, 'square');
      } catch {
        failed = true;
      }
    },
    goal() {
      const ctx = ensure();
      if (!ctx) return;
      try {
        const duration = 1.2;
        const frames = Math.floor(ctx.sampleRate * duration);
        const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let index = 0; index < frames; index += 1) data[index] = Math.random() * 2 - 1;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 900;
        filter.Q.value = 0.7;
        const gain = ctx.createGain();
        const now = ctx.currentTime;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.3, now + 0.18);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        source.connect(filter).connect(gain).connect(ctx.destination);
        source.start(now);
        tone(320, 180, 0.05, 0.5, 0.08, 'sine');
      } catch {
        failed = true;
      }
    },
  };
}

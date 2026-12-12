// Synthesised WebAudio: soft garden sounds, no audio files.
// Browsers require a user gesture first, so the context is created lazily
// on the first key/click (main.js calls unlock()).

export function createAudio() {
  let ctx = null;
  let master = null;

  function unlock() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }

  function tone(freq, seconds, type = "sine", gain = 0.18, slideTo = null, delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(env).connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  function noise(seconds, gain = 0.08, delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2400;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    src.connect(filter).connect(env).connect(master);
    src.start(t0);
  }

  const cues = {
    step: () => noise(0.07, 0.05),
    bump: () => tone(140, 0.12, "triangle", 0.12, 90),
    seed: () => { tone(880, 0.18, "sine", 0.2); tone(1318, 0.28, "sine", 0.18, null, 0.09); },
    gate: () => [523, 659, 784].forEach((f, i) => tone(f, 0.3, "triangle", 0.18, null, i * 0.1)),
    locked: () => tone(220, 0.2, "square", 0.06, 196),
    sting: () => tone(160, 0.45, "sawtooth", 0.14, 90),
    chalk: () => noise(0.12, 0.1),
    snip: () => { noise(0.06, 0.16); noise(0.06, 0.12, 0.09); },
    ping: () => tone(1568, 0.5, "sine", 0.14),
    start: () => tone(659, 0.2, "triangle", 0.16),
    levelDone: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, "triangle", 0.2, null, i * 0.13)),
  };

  return {
    unlock,
    play(events, muted) {
      if (muted) return;
      for (const event of events) {
        const cue = cues[event.kind];
        if (cue) cue();
      }
    },
  };
}

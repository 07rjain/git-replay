export const audioTracks = [
  { id: 'lofi', label: 'Lofi Drift', src: '/audio/lofi-drift.mp3' },
  { id: 'pulse', label: 'Night Pulse', src: '/audio/night-pulse.mp3' },
  { id: 'off', label: 'Sound off', src: null },
];

const STORAGE_KEY = 'git-replay-audio-track';
const BASE_VOLUME = 0.24;

export function createAudioController(onChange = () => {}) {
  let trackIndex = 0;
  let userChosenTrack = false;
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY);
    const found = audioTracks.findIndex((t) => t.id === saved);
    if (found >= 0) {
      trackIndex = found;
      userChosenTrack = true;
    }
  } catch { /* ignore storage errors */ }

  let element = null;
  let ctx = null;
  let playing = false;
  let fadeFrame = null;
  let duckTimer = null;

  function ensureContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function ensureElement() {
    if (!element) {
      element = new Audio();
      element.loop = true;
      element.preload = 'auto';
      element.volume = 0;
    }
    return element;
  }

  function fadeVolume(target, ms = 320) {
    if (!element) return;
    cancelAnimationFrame(fadeFrame);
    const start = element.volume;
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / Math.max(1, ms));
      const eased = 1 - (1 - p) ** 2;
      element.volume = Math.max(0, Math.min(1, start + (target - start) * eased));
      if (p < 1) fadeFrame = requestAnimationFrame(tick);
    };
    fadeFrame = requestAnimationFrame(tick);
  }

  function emit() {
    onChange({ track: audioTracks[trackIndex], playing });
  }

  async function startTrack(index, { allowAutoplayFallback = false, persist = true } = {}) {
    trackIndex = index;
    if (persist) {
      try { sessionStorage.setItem(STORAGE_KEY, audioTracks[trackIndex].id); } catch {}
    }
    const track = audioTracks[trackIndex];
    if (!track.src) {
      playing = false;
      if (element) {
        fadeVolume(0, 160);
        setTimeout(() => { if (!playing && element) element.pause(); }, 180);
      }
      emit();
      return false;
    }
    const audio = ensureElement();
    if (!audio.src.endsWith(track.src)) {
      audio.src = track.src;
      audio.currentTime = 0;
    }
    try {
      await audio.play();
      playing = true;
      fadeVolume(BASE_VOLUME, 420);
      ensureContext();
      emit();
      return true;
    } catch {
      playing = false;
      if (allowAutoplayFallback) {
        trackIndex = audioTracks.length - 1;
      }
      emit();
      return false;
    }
  }

  function startForReplay({ userInitiated = false, preferredTrack = null } = {}) {
    if (!userInitiated) {
      playing = false;
      trackIndex = audioTracks.length - 1;
      emit();
      return Promise.resolve(false);
    }
    if (!userChosenTrack && preferredTrack) {
      const preferredIdx = audioTracks.findIndex((t) => t.id === preferredTrack);
      if (preferredIdx >= 0) trackIndex = preferredIdx;
    }
    if (audioTracks[trackIndex].id === 'off') {
      playing = false;
      emit();
      return Promise.resolve(false);
    }
    return startTrack(trackIndex, { allowAutoplayFallback: true, persist: userChosenTrack });
  }

  async function cycleTrack() {
    userChosenTrack = true;
    const next = (trackIndex + 1) % audioTracks.length;
    await startTrack(next, { persist: true });
    if (audioTracks[next].src) playTick(1.1);
    return audioTracks[next];
  }

  function pause() {
    if (element && !element.paused) {
      fadeVolume(0, 140);
      setTimeout(() => { if (!playing && element) element.pause(); }, 160);
    }
    playing = false;
    emit();
  }

  async function resume() {
    if (audioTracks[trackIndex].src) {
      await startTrack(trackIndex, { allowAutoplayFallback: true });
    }
  }

  function stop() {
    clearTimeout(duckTimer);
    cancelAnimationFrame(fadeFrame);
    playing = false;
    if (element) {
      element.pause();
      element.currentTime = 0;
      element.volume = 0;
    }
    emit();
  }

  function playPluck(audioCtx, dest, startTime, midi, pan, gainLevel) {
    const rate = audioCtx.sampleRate;
    const freq = 440 * 2 ** ((midi - 69) / 12);
    const period = Math.max(8, Math.round(rate / freq));
    const ring = new Float32Array(period);
    for (let i = 0; i < period; i++) ring[i] = Math.random() * 2 - 1;
    const length = Math.ceil(rate * 1.45);
    const buffer = audioCtx.createBuffer(1, length, rate);
    const out = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const idx = i % period;
      out[i] = ring[idx] * gainLevel * (1 - i / length);
      ring[idx] = 0.4975 * (ring[idx] + ring[(idx + 1) % period]);
    }
    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    if (audioCtx.createStereoPanner) {
      const panner = audioCtx.createStereoPanner();
      panner.pan.value = pan;
      source.connect(panner);
      panner.connect(dest);
    } else {
      source.connect(dest);
    }
    source.start(startTime);
  }

  function playRevealChime(variant = 'pluck') {
    if (!playing || !audioTracks[trackIndex].src) return;
    const audioCtx = ensureContext();
    if (!audioCtx || audioCtx.state !== 'running') return;

    // Gently duck background loop for 1.2s so the climax chime blooms clearly
    clearTimeout(duckTimer);
    fadeVolume(BASE_VOLUME * 0.52, 140);
    duckTimer = setTimeout(() => {
      if (playing) fadeVolume(BASE_VOLUME, 620);
    }, 1050);

    const now = audioCtx.currentTime + 0.02;
    const master = audioCtx.createGain();
    master.gain.setValueAtTime(0.32, now);
    master.connect(audioCtx.destination);

    if (variant === 'arpeggio') {
      // Crisp 6-note stereo cascading arpeggio for multi-repo maintainers
      const notes = [62, 66, 69, 73, 76, 81];
      notes.forEach((midi, i) => {
        const osc = audioCtx.createOscillator();
        const env = audioCtx.createGain();
        osc.type = i % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
        const t = now + i * 0.055;
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(0.14, t + 0.018);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
        osc.connect(env);
        if (audioCtx.createStereoPanner) {
          const pan = audioCtx.createStereoPanner();
          pan.pan.value = -0.45 + (i / (notes.length - 1)) * 0.9;
          env.connect(pan);
          pan.connect(master);
        } else {
          env.connect(master);
        }
        osc.start(t);
        osc.stop(t + 0.7);
      });
      return;
    }

    if (variant === 'chord' || variant === 'shimmer') {
      // Warm maj9 bell swell for steady streaks, weekend builders, and comeback arcs
      const chord = [60, 67, 71, 74, 76];
      chord.forEach((midi, i) => {
        const osc = audioCtx.createOscillator();
        const env = audioCtx.createGain();
        osc.type = i < 2 ? 'triangle' : 'sine';
        osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
        const t = now + i * 0.048;
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(0.085, t + 0.07);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);
        osc.connect(env);
        env.connect(master);
        osc.start(t);
        osc.stop(t + 1.4);
      });
      return;
    }

    // Default 'pluck': warm plucked acoustic chord (A3-E4-A4-C#5-E5 shimmer)
    const chord = [57, 64, 69, 73, 76];
    chord.forEach((midi, i) => {
      playPluck(audioCtx, master, now + i * 0.042, midi, (i - 2) * 0.22, 0.26);
    });

    [76, 81].forEach((midi, i) => {
      const osc = audioCtx.createOscillator();
      const env = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
      env.gain.setValueAtTime(0.0001, now + i * 0.05);
      env.gain.exponentialRampToValueAtTime(0.045, now + 0.14 + i * 0.05);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
      osc.connect(env);
      env.connect(master);
      osc.start(now + i * 0.05);
      osc.stop(now + 1.4);
    });
  }

  function playTick(pitch = 1) {
    if (!playing || !audioTracks[trackIndex].src) return;
    const audioCtx = ensureContext();
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const env = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(220 * pitch, now + 0.045);
    env.gain.setValueAtTime(0.045, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.connect(env);
    env.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  function playScoreDrop(isHighTier = true) {
    if (!playing || !audioTracks[trackIndex].src) return;
    const audioCtx = ensureContext();
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime + 0.02;
    const master = audioCtx.createGain();
    master.gain.setValueAtTime(0.28, now);
    master.connect(audioCtx.destination);

    // Punchy celebratory synth fanfare stab for Beat 5 Score Drop
    const notes = isHighTier ? [60, 64, 67, 72, 76] : [57, 60, 64, 69];
    notes.forEach((midi, i) => {
      const osc = audioCtx.createOscillator();
      const env = audioCtx.createGain();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
      const t = now + i * 0.036;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(i === 0 ? 0.09 : 0.12, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
      osc.connect(env);
      env.connect(master);
      osc.start(t);
      osc.stop(t + 1.0);
    });
  }

  async function startForCover() {
    if (audioTracks[trackIndex].id === 'off') {
      playing = false;
      emit();
      return false;
    }
    if (playing && element && !element.paused) {
      emit();
      return true;
    }
    return startTrack(trackIndex, { allowAutoplayFallback: false, persist: false });
  }

  async function togglePreview() {
    userChosenTrack = true;
    if (playing) {
      await startTrack(audioTracks.length - 1, { persist: true });
      return audioTracks[trackIndex];
    }
    const targetIdx = audioTracks[trackIndex].src ? trackIndex : 0;
    await startTrack(targetIdx, { persist: true });
    playTick(1.15);
    return audioTracks[targetIdx];
  }

  return {
    getState: () => ({ track: audioTracks[trackIndex], playing }),
    startForCover,
    startForReplay,
    cycleTrack,
    togglePreview,
    pause,
    resume,
    stop,
    playRevealChime,
    playScoreDrop,
    playTick,
  };
}

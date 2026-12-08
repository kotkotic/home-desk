// =========================================================================
// Home Desk v7.2 — Tactile Web Audio SFX Engine (js/sfx_engine.js)
// Soft, filtered, non-clipping micro-sound design (no raw sine beeps).
// Exposes window.HDSfxEngine (idempotent across repeated injections).
// =========================================================================
(() => {
  'use strict';

  if (window.HDSfxEngine && window.HDSfxEngine.version === '7.2.0') {
    return;
  }

  const STORAGE_KEY = 'hd:v7:sfx_prefs';
  const DEFAULT_PREFS = {
    enabled: true,
    volume: 40,
    celebrations: true,
  };

  const DEBOUNCE_MS = {
    tick: 28,
    pop: 40,
    whoosh: 80,
    shutter: 100,
    chord: 250,
  };

  let prefs = { ...DEFAULT_PREFS };
  let audioCtx = null;
  let masterGain = null;
  let compressor = null;
  let pinkBuffer = null;
  let whiteBuffer = null;
  let idleTimer = 0;
  let hasUserGesture = Boolean(
    typeof navigator !== 'undefined' &&
    navigator.userActivation &&
    navigator.userActivation.hasBeenActive
  );
  const lastPlayedAt = Object.create(null);

  function clamp(num, min, max) {
    const n = Number(num);
    if (!Number.isFinite(n)) return min;
    return Math.max(min, Math.min(max, n));
  }

  function normalizePrefs(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_PREFS.enabled,
      volume: Math.round(clamp(src.volume ?? DEFAULT_PREFS.volume, 0, 100)),
      celebrations: typeof src.celebrations === 'boolean' ? src.celebrations : DEFAULT_PREFS.celebrations,
    };
  }

  function loadInitialPrefs() {
    try {
      const lsRaw = localStorage.getItem(STORAGE_KEY);
      if (lsRaw) prefs = normalizePrefs(JSON.parse(lsRaw));
    } catch (_) {}

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      try {
        chrome.storage.local.get(STORAGE_KEY, (res) => {
          if (chrome.runtime && chrome.runtime.lastError) return;
          if (res && res[STORAGE_KEY]) {
            prefs = normalizePrefs(res[STORAGE_KEY]);
          }
        });
      } catch (_) {}
    }
  }

  if (!window.__HD_SFX_STORAGE_WATCHED) {
    window.__HD_SFX_STORAGE_WATCHED = true;
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      try {
        chrome.storage.onChanged.addListener((changes, areaName) => {
          if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
          prefs = normalizePrefs(changes[STORAGE_KEY].newValue);
        });
      } catch (_) {}
    }
  }

  function markUserGesture() {
    hasUserGesture = true;
    window.removeEventListener('pointerdown', markUserGesture, true);
    window.removeEventListener('keydown', markUserGesture, true);
  }

  if (!hasUserGesture) {
    window.addEventListener('pointerdown', markUserGesture, { capture: true, passive: true });
    window.addEventListener('keydown', markUserGesture, { capture: true, passive: true });
  }

  function hasGestureNow() {
    if (hasUserGesture) return true;
    if (typeof navigator !== 'undefined' && navigator.userActivation && navigator.userActivation.hasBeenActive) {
      hasUserGesture = true;
      return true;
    }
    return false;
  }

  function savePrefs(next) {
    prefs = normalizePrefs(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch (_) {}
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      try {
        chrome.storage.local.set({ [STORAGE_KEY]: prefs });
      } catch (_) {}
    }
    return { ...prefs };
  }

  function isEnabled() {
    return Boolean(prefs.enabled && prefs.volume > 0);
  }

  function isCelebrationsEnabled() {
    const reduced = typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return Boolean(prefs.celebrations && !reduced);
  }

  function perceptualGain() {
    const norm = clamp(prefs.volume, 0, 100) / 100;
    return Math.pow(norm, 1.6) * 0.65;
  }

  function ensureAudioGraph() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!audioCtx) {
      audioCtx = new AudioCtx();
      masterGain = audioCtx.createGain();
      compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-6, audioCtx.currentTime);
      compressor.knee.setValueAtTime(12, audioCtx.currentTime);
      compressor.ratio.setValueAtTime(6, audioCtx.currentTime);
      compressor.attack.setValueAtTime(0.003, audioCtx.currentTime);
      compressor.release.setValueAtTime(0.08, audioCtx.currentTime);
      masterGain.connect(compressor);
      compressor.connect(audioCtx.destination);
      pinkBuffer = null;
      whiteBuffer = null;
    }

    if (masterGain && audioCtx) {
      masterGain.gain.setTargetAtTime(perceptualGain(), audioCtx.currentTime, 0.012);
    }
    return audioCtx;
  }

  function getNoiseBuffers(ctx) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * 0.25));
    if (!whiteBuffer) {
      whiteBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = whiteBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    if (!pinkBuffer) {
      pinkBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = pinkBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
    }
    return { pink: pinkBuffer, white: whiteBuffer };
  }

  function scheduleIdleSuspend() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (audioCtx && audioCtx.state === 'running') {
        audioCtx.suspend().catch(() => {});
      }
    }, 15000);
  }

  function synthTick(ctx, dest) {
    const t = ctx.currentTime + 0.002;
    const { pink } = getNoiseBuffers(ctx);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1450, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.018);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, t);
    lp.Q.setValueAtTime(1.2, t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.45, t + 0.0015);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);

    osc.connect(lp);
    lp.connect(env);
    env.connect(dest);
    osc.start(t);
    osc.stop(t + 0.024);

    const noise = ctx.createBufferSource();
    noise.buffer = pink;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800, t);
    bp.Q.setValueAtTime(2.2, t);
    const nEnv = ctx.createGain();
    nEnv.gain.setValueAtTime(0.0001, t);
    nEnv.gain.linearRampToValueAtTime(0.18, t + 0.0012);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.011);

    noise.connect(bp);
    bp.connect(nEnv);
    nEnv.connect(dest);
    noise.start(t);
    noise.stop(t + 0.014);
  }

  function synthPop(ctx, dest) {
    const t = ctx.currentTime + 0.002;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2200, t);
    lp.Q.setValueAtTime(1.0, t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.48, t + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.056);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(290, t);
    osc1.frequency.exponentialRampToValueAtTime(580, t + 0.038);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(580, t);
    osc2.frequency.exponentialRampToValueAtTime(1160, t + 0.036);

    const shimmerGain = ctx.createGain();
    shimmerGain.gain.setValueAtTime(0.14, t);

    osc1.connect(lp);
    osc2.connect(shimmerGain);
    shimmerGain.connect(lp);
    lp.connect(env);
    env.connect(dest);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.062);
    osc2.stop(t + 0.055);
  }

  function synthWhoosh(ctx, dest, opts) {
    const t = ctx.currentTime + 0.002;
    const { pink } = getNoiseBuffers(ctx);
    const reverse = Boolean(opts && opts.reverse);

    const noise = ctx.createBufferSource();
    noise.buffer = pink;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.6, t);
    if (reverse) {
      bp.frequency.setValueAtTime(1150, t);
      bp.frequency.exponentialRampToValueAtTime(420, t + 0.105);
    } else {
      bp.frequency.setValueAtTime(420, t);
      bp.frequency.exponentialRampToValueAtTime(1350, t + 0.105);
    }

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2600, t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.42, t + 0.028);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.112);

    noise.connect(bp);
    bp.connect(lp);
    lp.connect(env);
    env.connect(dest);

    noise.start(t);
    noise.stop(t + 0.12);
  }

  function synthShutter(ctx, dest) {
    const base = ctx.currentTime + 0.002;
    const { pink } = getNoiseBuffers(ctx);

    const masterLp = ctx.createBiquadFilter();
    masterLp.type = 'lowpass';
    masterLp.frequency.setValueAtTime(3400, base);
    masterLp.connect(dest);

    const triggerClick = (offset, bpFreq, qVal, bodyStart, bodyEnd, dur, amp) => {
      const t = base + offset;
      const noise = ctx.createBufferSource();
      noise.buffer = pink;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(bpFreq, t);
      bp.Q.setValueAtTime(qVal, t);

      const nEnv = ctx.createGain();
      nEnv.gain.setValueAtTime(0.0001, t);
      nEnv.gain.linearRampToValueAtTime(amp, t + 0.0015);
      nEnv.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      noise.connect(bp);
      bp.connect(nEnv);
      nEnv.connect(masterLp);
      noise.start(t);
      noise.stop(t + dur + 0.004);

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(bodyStart, t);
      osc.frequency.exponentialRampToValueAtTime(bodyEnd, t + dur);

      const oEnv = ctx.createGain();
      oEnv.gain.setValueAtTime(0.0001, t);
      oEnv.gain.linearRampToValueAtTime(amp * 0.55, t + 0.0015);
      oEnv.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.002);

      osc.connect(oEnv);
      oEnv.connect(masterLp);
      osc.start(t);
      osc.stop(t + dur + 0.006);
    };

    triggerClick(0, 1800, 2.5, 240, 110, 0.015, 0.42);
    triggerClick(0.036, 2600, 3.0, 320, 160, 0.013, 0.46);
  }

  function synthChord(ctx, dest) {
    const base = ctx.currentTime + 0.003;
    const freqs = [261.63, 392.00, 587.33, 659.25];

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1800, base);
    lp.frequency.exponentialRampToValueAtTime(700, base + 0.72);
    lp.Q.setValueAtTime(0.7, base);
    lp.connect(dest);

    freqs.forEach((f, idx) => {
      const t = base + idx * 0.018;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.18, t + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.82);
      env.connect(lp);

      const oscS = ctx.createOscillator();
      oscS.type = 'sine';
      oscS.frequency.setValueAtTime(f, t);

      const oscT = ctx.createOscillator();
      oscT.type = 'triangle';
      oscT.frequency.setValueAtTime(f, t);

      const triGain = ctx.createGain();
      triGain.gain.setValueAtTime(0.15, t);

      oscS.connect(env);
      oscT.connect(triGain);
      triGain.connect(env);

      oscS.start(t);
      oscT.start(t);
      oscS.stop(t + 0.85);
      oscT.stop(t + 0.85);
    });
  }

  function dispatchSynth(soundName, opts) {
    if (!audioCtx || !masterGain) return;
    masterGain.gain.setTargetAtTime(perceptualGain(), audioCtx.currentTime, 0.01);
    switch (soundName) {
      case 'tick':
        synthTick(audioCtx, masterGain);
        break;
      case 'pop':
        synthPop(audioCtx, masterGain);
        break;
      case 'whoosh':
        synthWhoosh(audioCtx, masterGain, opts);
        break;
      case 'shutter':
        synthShutter(audioCtx, masterGain);
        break;
      case 'chord':
        synthChord(audioCtx, masterGain);
        break;
      default:
        break;
    }
    scheduleIdleSuspend();
  }

  function play(soundName, opts = {}) {
    if (!isEnabled()) return;
    if (!DEBOUNCE_MS[soundName]) return;
    if (!hasGestureNow()) return;

    const now = performance.now();
    const minGap = DEBOUNCE_MS[soundName];
    if (now - (lastPlayedAt[soundName] || 0) < minGap) return;
    lastPlayedAt[soundName] = now;

    const ctx = ensureAudioGraph();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      const startedAt = performance.now();
      ctx.resume().then(() => {
        if (!isEnabled()) return;
        if (performance.now() - startedAt > 80) return;
        dispatchSynth(soundName, opts);
      }).catch(() => {});
      return;
    }

    if (ctx.state === 'running') {
      dispatchSynth(soundName, opts);
    }
  }

  loadInitialPrefs();

  window.HDSfxEngine = {
    version: '7.2.0',
    getPrefs: () => ({ ...prefs }),
    setPrefs: (partial) => savePrefs({ ...prefs, ...(partial || {}) }),
    isEnabled,
    isCelebrationsEnabled,
    play,
  };
})();

// ============================================================================
// Home Desk v7 — Focus Site Blocker Interception Page Logic (js/blocked.js)
// Syncs live theme + OKLCH custom accent, live Focus/Pomodoro countdown,
// current "В фокусе" task, procedural Web Audio ambient noise, and
// 5-minute temporary bypass via chrome.alarms in site_blocker_bg.js.
// ============================================================================

const POMO_KEY = 'nt:pomo_live';
const BLOCKER_KEY = 'hd:v7:blocker';

const MODE_LABELS = {
  work: 'Фокус',
  timer: 'Таймер',
  short: 'Перерыв',
  long: 'Отдых',
};

// ---- Query Param Parsing ----
function parseBlockedParams() {
  const search = window.location.search || '';
  const sp = new URLSearchParams(search);
  let domain = (sp.get('domain') || '').trim().toLowerCase();

  // Extract raw target URL safely even if it contains its own query parameters
  let targetUrl = '';
  const urlMatch = search.match(/[?&]url=([^#]*)/);
  if (urlMatch && urlMatch[1]) {
    try {
      targetUrl = decodeURIComponent(urlMatch[1]);
    } catch (_) {
      targetUrl = urlMatch[1];
    }
  } else {
    targetUrl = sp.get('url') || '';
  }

  if (!domain && targetUrl) {
    try {
      domain = new URL(targetUrl).hostname.toLowerCase().replace(/^www\./, '');
    } catch (_) {}
  }

  if (!targetUrl && domain) {
    targetUrl = `https://${domain}/`;
  }

  return { domain: domain || 'unknown', targetUrl };
}

function sendBg(msg) {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      resolve(null);
      return;
    }
    try {
      chrome.runtime.sendMessage(msg, (res) => {
        if (chrome.runtime.lastError) resolve(null);
        else resolve(res || null);
      });
    } catch (_) {
      resolve(null);
    }
  });
}

// ---- Theme & OKLCH Accent Sync ----
async function applyHomeDeskTheme(themeCtx) {
  if (!themeCtx) return;
  const html = document.documentElement;
  const theme = themeCtx.theme || 'clay';
  const palette = themeCtx.palette || 'sand';
  html.setAttribute('data-theme', theme);
  html.setAttribute('data-palette', palette);

  const isDark =
    palette === 'espresso' ||
    palette === 'gta6-night' ||
    palette === 'gta6-dusk' ||
    palette === 'liquid-noir' ||
    palette.startsWith('nothing-');

  if (themeCtx.accent) {
    try {
      const mod = await import('./accent_oklch.js');
      if (typeof mod.applyCustomAccent === 'function') {
        mod.applyCustomAccent(html, themeCtx.accent, { isDark });
      }
    } catch (_) {
      // Fallback if accent_oklch.js is unavailable in standalone preview
      html.style.setProperty('--accent', themeCtx.accent);
    }
  }
}

// ---- Live Countdown Renderer ----
let pomoLive = null;
let blockerManualOn = false;

function computeRemainingSec(p) {
  if (!p) return 0;
  if (p.paused || !p.endAt) return Math.max(0, Math.round(Number(p.remainingSec) || 0));
  return Math.max(0, Math.ceil((Number(p.endAt) - Date.now()) / 1000));
}

function formatMMSS(sec) {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function renderTimer() {
  const digitsEl = document.getElementById('blkTimerDigits');
  const modeEl = document.getElementById('blkModeLabel');
  const hintEl = document.getElementById('blkTimerHint');
  const progTrack = document.getElementById('blkProgTrack');
  const progFill = document.getElementById('blkProgFill');
  if (!digitsEl) return;

  const rem = computeRemainingSec(pomoLive);
  const isRunning = Boolean(pomoLive && pomoLive.active && !pomoLive.paused && rem > 0);
  const isPaused = Boolean(pomoLive && pomoLive.active && pomoLive.paused && rem > 0);

  if (isRunning || isPaused) {
    const total = Math.max(1, Number(pomoLive.totalSec) || rem);
    const pct = Math.max(0, Math.min(100, ((total - rem) / total) * 100));
    digitsEl.textContent = formatMMSS(rem);
    modeEl.textContent = MODE_LABELS[pomoLive.mode] || 'Фокус';
    hintEl.textContent = isPaused ? 'На паузе' : 'Осталось до перерыва';
    progTrack.hidden = false;
    progFill.style.width = `${pct.toFixed(1)}%`;
  } else {
    digitsEl.textContent = blockerManualOn ? 'ВКЛ' : '00:00';
    modeEl.textContent = blockerManualOn ? 'Ручной режим' : 'Сессия завершена';
    hintEl.textContent = blockerManualOn
      ? 'Блокировщик включён вручную'
      : 'Можно вернуться к доске Home Desk';
    progTrack.hidden = true;
  }
}

// ---- Procedural Offline Ambient Noise Engine (Web Audio API) ----
function createAmbientEngine() {
  let ctx = null;
  let source = null;
  let gainNode = null;
  let filterNode = null;
  let playing = false;
  let mode = 'brown'; // 'brown' | 'rain' | 'white'
  let volume = 0.35;

  function buildNoiseBuffer(audioCtx, type) {
    const sampleRate = audioCtx.sampleRate;
    const length = sampleRate * 4;
    const buffer = audioCtx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    if (type === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.6;
      }
    } else if (type === 'rain') {
      // Pink-ish noise for soft rain texture
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
        b6 = white * 0.115926;
      }
    } else {
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.18;
      }
    }
    return buffer;
  }

  function configureFilter(f, type) {
    if (type === 'brown') {
      f.type = 'lowpass';
      f.frequency.value = 340;
    } else if (type === 'rain') {
      f.type = 'bandpass';
      f.frequency.value = 950;
      f.Q.value = 0.55;
    } else {
      f.type = 'lowpass';
      f.frequency.value = 1800;
    }
  }

  function start() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === 'suspended') ctx.resume();

    stopNodes();
    source = ctx.createBufferSource();
    source.buffer = buildNoiseBuffer(ctx, mode);
    source.loop = true;

    filterNode = ctx.createBiquadFilter();
    configureFilter(filterNode, mode);

    gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(0.0001, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(Math.max(0.01, volume * 0.45), ctx.currentTime + 0.25);

    source.connect(filterNode);
    filterNode.connect(gainNode);
    gainNode.connect(ctx.destination);
    source.start();
    playing = true;
  }

  function stopNodes() {
    if (source) {
      try { source.stop(); } catch (_) {}
      try { source.disconnect(); } catch (_) {}
      source = null;
    }
    if (filterNode) {
      try { filterNode.disconnect(); } catch (_) {}
      filterNode = null;
    }
    if (gainNode) {
      try { gainNode.disconnect(); } catch (_) {}
      gainNode = null;
    }
  }

  function stop() {
    if (gainNode && ctx) {
      try {
        gainNode.gain.cancelScheduledValues(ctx.currentTime);
        gainNode.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
      } catch (_) {}
    }
    setTimeout(stopNodes, 150);
    playing = false;
  }

  function toggle() {
    if (playing) stop();
    else start();
    return playing;
  }

  function setMode(nextMode) {
    if (mode === nextMode) return;
    mode = nextMode;
    if (playing) start();
  }

  function setVolume(v) {
    volume = Math.max(0.05, Math.min(1, Number(v) || 0.35));
    if (gainNode && ctx) {
      gainNode.gain.setTargetAtTime(Math.max(0.01, volume * 0.45), ctx.currentTime, 0.05);
    }
  }

  return { toggle, setMode, setVolume, isPlaying: () => playing };
}

// ---- Bootstrap ----
async function init() {
  const { domain, targetUrl } = parseBlockedParams();

  const domainEl = document.getElementById('blkDomain');
  const urlEl = document.getElementById('blkUrlPreview');
  const hitsEl = document.getElementById('blkHits');
  const taskLabelEl = document.getElementById('blkTaskLabel');
  const taskTextEl = document.getElementById('blkTaskText');
  const backBtn = document.getElementById('blkBackBtn');
  const passBtn = document.getElementById('blkPassBtn');

  domainEl.textContent = domain;
  document.title = `${domain} — Режим фокуса · Home Desk`;

  if (targetUrl && targetUrl !== `https://${domain}/`) {
    urlEl.textContent = targetUrl;
    urlEl.hidden = false;
  }

  // Record hit + load state in parallel
  const [stateRes, hitRes] = await Promise.all([
    sendBg({ type: 'HD_BLOCKER_GET_STATE' }),
    sendBg({ type: 'HD_BLOCKER_RECORD_HIT', domain }),
  ]);

  if (stateRes && stateRes.ok) {
    await applyHomeDeskTheme(stateRes.themeCtx);
    pomoLive = stateRes.pomoLive || null;
    blockerManualOn = Boolean(stateRes.config?.enabled);

    if (stateRes.focusTask && stateRes.focusTask.text) {
      taskLabelEl.textContent = stateRes.focusTask.isFocused ? 'В фокусе' : 'Ближайшая задача';
      taskTextEl.textContent = stateRes.focusTask.text;
    } else {
      taskLabelEl.textContent = 'В фокусе';
      taskTextEl.textContent = 'Добавь главную задачу в Режиме фокуса (F)';
    }
  }

  const hitsCount = hitRes?.blockedToday ?? stateRes?.config?.stats?.blockedToday ?? 1;
  if (hitsEl) hitsEl.textContent = `Перехватов сегодня: ${hitsCount}`;

  renderTimer();
  setInterval(renderTimer, 1000);

  // Live storage updates
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      if (changes[POMO_KEY]) {
        pomoLive = changes[POMO_KEY].newValue || null;
        renderTimer();
      }
      if (changes[BLOCKER_KEY]) {
        blockerManualOn = Boolean(changes[BLOCKER_KEY].newValue?.enabled);
        renderTimer();
      }
    });
  }

  // Ambient Noise controls
  const ambient = createAmbientEngine();
  const ambToggle = document.getElementById('blkAmbToggle');
  const ambLabel = document.getElementById('blkAmbLabel');
  const ambVol = document.getElementById('blkAmbVol');

  const syncAmbUi = () => {
    const on = ambient.isPlaying();
    ambToggle.classList.toggle('is-playing', on);
    ambToggle.setAttribute('aria-pressed', on ? 'true' : 'false');
    ambLabel.textContent = on ? 'Пауза' : 'Шум';
  };

  ambToggle.addEventListener('click', () => {
    ambient.toggle();
    syncAmbUi();
  });

  document.querySelectorAll('.blk-amb-mode').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.blk-amb-mode').forEach((b) => b.classList.toggle('active', b === btn));
      ambient.setMode(btn.dataset.noise || 'brown');
    });
  });

  ambVol.addEventListener('input', () => {
    ambient.setVolume(Number(ambVol.value) / 100);
  });

  // Action: Back to work
  const goBackToWork = async () => {
    const res = await sendBg({ type: 'HD_BLOCKER_RETURN_TO_WORK' });
    if (!res || !res.ok) {
      if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
        window.location.href = chrome.runtime.getURL('newtab.html');
      } else {
        window.history.back();
      }
    }
  };
  backBtn.addEventListener('click', goBackToWork);

  // Action: Allow for 5 minutes
  passBtn.addEventListener('click', async () => {
    passBtn.disabled = true;
    passBtn.textContent = 'Открываем на 5 мин…';
    const res = await sendBg({
      type: 'HD_BLOCKER_TEMP_ALLOW',
      domain,
      minutes: 5,
    });
    if (res && res.ok) {
      window.location.replace(targetUrl || `https://${domain}/`);
    } else {
      passBtn.disabled = false;
      passBtn.textContent = 'Пустить на 5 минут';
    }
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault();
      goBackToWork();
    } else if (e.key.toLowerCase() === 'm' || e.key.toLowerCase() === 'ь') {
      e.preventDefault();
      ambient.toggle();
      syncAmbUi();
    }
  });
}

init();

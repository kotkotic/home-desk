// Studio focus & utility widgets: Pomodoro & Text Snippets.
// Both work cleanly in compact tile mode AND unlock studio controls in full-screen Expanded Mode.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const SNIP_SVG = {
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  dup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/><path d="M14 11v6M11 14h6"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>',
  del: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  paste: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
};

export function playSoftChime() {
  window.HDSfxEngine?.play('chord');
}

// =========================================================================
// 1. TIMER & POMODORO (Таймер с секундами ММ:СС + режим Помодоро)
// =========================================================================
const POMO_MODES = [
  { id: 'work', label: 'Фокус', key: 'workMin', def: 25 },
  { id: 'short', label: 'Перерыв', key: 'shortMin', def: 5 },
  { id: 'long', label: 'Отдых', key: 'longMin', def: 15 },
];

const POMO_PRESETS = [
  { label: '25 / 5', work: 25, short: 5, long: 15 },
  { label: '50 / 10', work: 50, short: 10, long: 20 },
  { label: '90 / 20', work: 90, short: 20, long: 30 },
];

const TIMER_QUICK_PRESETS = [
  { label: '30с', min: 0, sec: 30 },
  { label: '1м', min: 1, sec: 0 },
  { label: '5м', min: 5, sec: 0 },
  { label: '15м', min: 15, sec: 0 },
];

const TIMER_EXPANDED_PRESETS = [
  { label: '0:30', min: 0, sec: 30 },
  { label: '1:00', min: 1, sec: 0 },
  { label: '3:00', min: 3, sec: 0 },
  { label: '5:00', min: 5, sec: 0 },
  { label: '15:00', min: 15, sec: 0 },
  { label: '30:00', min: 30, sec: 0 },
];

function getTimerValues(item) {
  const hasMin = item.timerMin != null && item.timerMin !== '';
  const hasSec = item.timerSec != null && item.timerSec !== '';
  let m = hasMin ? Math.max(0, Math.min(180, Math.floor(Number(item.timerMin) || 0))) : 5;
  let s = hasSec ? Math.max(0, Math.min(59, Math.floor(Number(item.timerSec) || 0))) : 0;
  if (m === 0 && s === 0) s = 30;
  return { m, s, total: m * 60 + s };
}

function formatMMSS(sec) {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function renderPomodoro(item, expanded = false) {
  const isPomo = item.timerMode === 'pomodoro';
  const mode = item.mode || 'work';
  const curMode = POMO_MODES.find((m) => m.id === mode) || POMO_MODES[0];
  const sessions = Number(item.sessions) || 0;
  const goal = item.goal || '';
  const curW = Number(item.workMin) || 25;
  const curS = Number(item.shortMin) || 5;
  const tv = getTimerValues(item);

  const initialSec = isPomo
    ? Math.max(1, Number(item[curMode.key]) || curMode.def) * 60
    : tv.total;
  const defaultTitle = isPomo ? 'Помодоро' : 'Таймер';
  const rawLabel = item.label && item.label !== 'Помодоро' && item.label !== 'Таймер'
    ? item.label
    : defaultTitle;
  const showOverlay = item.showOverlay !== false;

  const headerRight = expanded
    ? `<div class="pomo-mode-switch" role="tablist" aria-label="Режим виджета">
        <button type="button" class="pomo-ms-btn${!isPomo ? ' active' : ''}" data-tmode="timer">Таймер</button>
        <button type="button" class="pomo-ms-btn${isPomo ? ' active' : ''}" data-tmode="pomodoro">Режим Помодоро</button>
      </div>`
    : `<div class="pomo-head-right">
        ${isPomo ? `<span class="wg-badge pomo-sess" title="Завершённых фокус-сессий: ${sessions}"><span class="pomo-sess-lbl">Сессий: </span><b class="pomo-sess-num">${sessions}</b></span>` : ''}
        <button type="button" class="pomo-mode-pill${isPomo ? ' active' : ''}" data-tmode="${isPomo ? 'timer' : 'pomodoro'}" title="${isPomo ? 'Переключить в обычный таймер' : 'Включить режим Помодоро'}">${isPomo ? 'Таймер' : 'Помодоро'}</button>
      </div>`;

  const topStrip = isPomo
    ? `<div class="pomo-tabs">
        ${POMO_MODES.map((m) => `<button type="button" class="pomo-tab${mode === m.id ? ' active' : ''}" data-pm="${m.id}">${m.label}</button>`).join('')}
      </div>`
    : `<div class="pomo-timer-presets">
        ${TIMER_QUICK_PRESETS.map((p) => `<button type="button" class="pomo-tpreset${tv.m === p.min && tv.s === p.sec ? ' active' : ''}" data-tm="${p.min}" data-ts="${p.sec}">${p.label}</button>`).join('')}
      </div>`;

  const expandedFoot = expanded
    ? (isPomo
      ? `<div class="pomo-studio-foot">
          <div class="pomo-presets">
            ${POMO_PRESETS.map((p) => `<button type="button" class="pomo-preset-btn${curW === p.work && curS === p.short ? ' active' : ''}" data-w="${p.work}" data-s="${p.short}" data-l="${p.long}">${p.label}</button>`).join('')}
          </div>
          <div class="pomo-kbd-hint">Пробел — старт/пауза · R — сброс · Клик по цифрам — задать время</div>
        </div>`
      : `<div class="pomo-studio-foot">
          <div class="pomo-presets">
            ${TIMER_EXPANDED_PRESETS.map((p) => `<button type="button" class="pomo-tpreset-exp${tv.m === p.min && tv.s === p.sec ? ' active' : ''}" data-tm="${p.min}" data-ts="${p.sec}">${p.label}</button>`).join('')}
          </div>
          <div class="pomo-kbd-hint">Пробел — старт/пауза · R — сброс · Клик по времени — задать ММ:СС</div>
        </div>`)
    : '';

  return `
    <div class="pomo-wrap${expanded ? ' pomo-expanded' : ''}${isPomo ? ' is-pomo-mode' : ' is-timer-mode'}">
      <div class="wg-head pomo-head">
        <div class="title">${esc(rawLabel)}</div>
        ${expanded && isPomo ? `<span class="wg-badge pomo-sess" title="Завершённых фокус-сессий: ${sessions}"><span class="pomo-sess-lbl">Сессий: </span><b class="pomo-sess-num">${sessions}</b></span>` : ''}
        ${headerRight}
      </div>
      ${expanded && isPomo ? `
      <div class="pomo-goal-row">
        <input type="text" class="pomo-goal-inp" value="${esc(goal)}" placeholder="Над чем фокусируешься в этом спринте?">
      </div>` : ''}
      ${topStrip}
      <div class="pomo-ring-wrap">
        <svg class="pomo-svg" viewBox="0 0 120 120">
          <circle class="pomo-track" cx="60" cy="60" r="52" />
          <circle class="pomo-prog" cx="60" cy="60" r="52" stroke-dasharray="326.73" stroke-dashoffset="0" />
        </svg>
        <div class="pomo-time" title="${isPomo ? 'Клик — изменить минуты' : 'Клик — задать минуты и секунды (ММ:СС)'}">${formatMMSS(initialSec)}</div>
      </div>
      <div class="pomo-actions">
        <button type="button" class="pomo-start primary">Старт</button>
        <button type="button" class="pomo-reset ghost">Сброс</button>
      </div>
      <div class="pomo-overlay-row">
        <label class="pomo-overlay-toggle" title="Показывать плавающую капсулу таймера поверх всех сайтов">
          <input type="checkbox" class="pomo-overlay-chk"${showOverlay ? ' checked' : ''}>
          <span class="pomo-overlay-track" aria-hidden="true"><span class="pomo-overlay-thumb"></span></span>
          <span class="pomo-overlay-lbl">Поверх сайтов</span>
        </label>
      </div>
      ${expandedFoot}
    </div>`;
}

const POMO_LIVE_KEY = 'nt:pomo_live';

function hasChromeLocalStorage() {
  return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
}

function readPomoLive() {
  return new Promise((resolve) => {
    if (hasChromeLocalStorage()) {
      try {
        chrome.storage.local.get(POMO_LIVE_KEY, (res) => {
          resolve(res && typeof res[POMO_LIVE_KEY] === 'object' ? res[POMO_LIVE_KEY] : null);
        });
      } catch (_) {
        resolve(null);
      }
      return;
    }
    try {
      const raw = localStorage.getItem(POMO_LIVE_KEY);
      resolve(raw ? JSON.parse(raw) : null);
    } catch (_) {
      resolve(null);
    }
  });
}

function writePomoLive(payload) {
  if (hasChromeLocalStorage()) {
    try { chrome.storage.local.set({ [POMO_LIVE_KEY]: payload }); } catch (_) {}
  } else {
    try { localStorage.setItem(POMO_LIVE_KEY, JSON.stringify(payload)); } catch (_) {}
  }
}

export function attachPomodoro(card, item, ctx, expanded = false) {
  if (typeof card._cleanup === 'function') {
    try { card._cleanup(); } catch (_) {}
    card._cleanup = null;
  }

  const timeEl = card.querySelector('.pomo-time');
  const progEl = card.querySelector('.pomo-prog');
  const sessEl = card.querySelector('.pomo-sess');
  const startBtn = card.querySelector('.pomo-start');
  const resetBtn = card.querySelector('.pomo-reset');
  const overlayChk = card.querySelector('.pomo-overlay-chk');
  const tabs = card.querySelectorAll('.pomo-tab');
  const goalInp = card.querySelector('.pomo-goal-inp');
  const presetBtns = card.querySelectorAll('.pomo-preset-btn');
  const timerPresetBtns = card.querySelectorAll('.pomo-tpreset, .pomo-tpreset-exp');
  const modeBtns = card.querySelectorAll('[data-tmode]');
  const CIRC = 2 * Math.PI * 52;
  const baseTitle = 'New Tab · Clay Studio';
  const isPomo = () => item.timerMode === 'pomodoro';

  const getTotal = () => {
    if (isPomo()) {
      const m = POMO_MODES.find((x) => x.id === (item.mode || 'work')) || POMO_MODES[0];
      return Math.max(1, Number(item[m.key]) || m.def) * 60;
    }
    return getTimerValues(item).total;
  };

  let total = getTotal();
  let left = total;
  let running = false;
  let active = false;
  let endAt = 0;
  let timer = 0;
  let sessionId = '';
  let ignoreNextStorageSync = false;

  const newSessionId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  const pushLive = () => {
    const payload = {
      active: Boolean(active),
      paused: Boolean(active && !running),
      timerMode: isPomo() ? 'pomodoro' : 'timer',
      mode: item.mode || 'work',
      endAt: active && running ? endAt : 0,
      totalSec: total,
      remainingSec: Math.max(0, Math.round(left)),
      goal: String(item.goal || '').trim(),
      showOverlay: item.showOverlay !== false,
      sessionId: active ? (sessionId || (sessionId = newSessionId())) : '',
      updatedAt: Date.now(),
    };
    ignoreNextStorageSync = true;
    writePomoLive(payload);
    setTimeout(() => { ignoreNextStorageSync = false; }, 120);
  };

  const draw = () => {
    const txt = formatMMSS(left);
    if (!timeEl.classList.contains('is-editing')) {
      timeEl.textContent = txt;
    }
    const frac = total > 0 ? left / total : 1;
    progEl.style.strokeDashoffset = String(CIRC * (1 - frac));
    startBtn.textContent = running ? 'Пауза' : (active && left < total ? 'Продолжить' : 'Старт');
    if (running) document.title = `${txt} · ${isPomo() ? 'Помодоро' : 'Таймер'}`;
    else if (document.title.includes('· Помодоро') || document.title.includes('· Таймер')) {
      document.title = baseTitle;
    }
  };

  let hiddenEndTimeout = 0;
  const clearHiddenEnd = () => {
    if (hiddenEndTimeout) {
      clearTimeout(hiddenEndTimeout);
      hiddenEndTimeout = 0;
    }
  };
  const stopTimerInterval = () => {
    running = false;
    clearInterval(timer);
    timer = 0;
    clearHiddenEnd();
  };

  const stop = (resetActive = true) => {
    stopTimerInterval();
    if (resetActive) {
      active = false;
      endAt = 0;
    }
    document.title = baseTitle;
    draw();
  };

  const syncTimerPresetActive = () => {
    const tv = getTimerValues(item);
    timerPresetBtns.forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.tm) === tv.m && Number(b.dataset.ts) === tv.s);
    });
  };

  const handleComplete = () => {
    left = 0;
    stop(true);
    pushLive();
    playSoftChime();
    if (isPomo()) {
      if ((item.mode || 'work') === 'work') {
        item.sessions = (Number(item.sessions) || 0) + 1;
        if (sessEl) {
          const numEl = sessEl.querySelector('.pomo-sess-num');
          if (numEl) numEl.textContent = String(item.sessions);
          else sessEl.textContent = `Сессий: ${item.sessions}`;
          sessEl.title = `Завершённых фокус-сессий: ${item.sessions}`;
        }
        ctx.saveOnly();
        ctx.toast('Фокус-сессия завершена. Время отдохнуть.');
        if (document.documentElement?.getAttribute('data-perf') !== 'lite') {
          import('./delight_confetti.js').then((m) => m.launchConfetti({ originEl: card })).catch(() => {});
        }
      } else {
        ctx.toast('Перерыв окончен. Можно вернуться к задачам.');
      }
    } else {
      ctx.toast('Таймер завершён!');
    }
    left = total;
    draw();
  };

  const tick = () => {
    if (!card.isConnected) {
      stopTimerInterval();
      return;
    }
    if (endAt > 0) {
      left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
    } else {
      left -= 1;
    }
    if (left <= 0) {
      handleComplete();
      return;
    }
    draw();
  };

  const startLoop = () => {
    clearInterval(timer);
    clearHiddenEnd();
    if (document.hidden) {
      timer = 0;
      if (running && endAt > 0) {
        hiddenEndTimeout = setTimeout(() => {
          hiddenEndTimeout = 0;
          if (running && card.isConnected) tick();
        }, Math.max(50, endAt - Date.now() + 50));
      }
      return;
    }
    timer = setInterval(tick, 500);
  };

  const toggleStart = () => {
    if (running) {
      if (endAt > 0) left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      stop(false);
      active = true;
      endAt = 0;
      pushLive();
    } else {
      if (left <= 0) left = total;
      if (!active) sessionId = newSessionId();
      active = true;
      running = true;
      endAt = Date.now() + left * 1000;
      draw();
      startLoop();
      pushLive();
    }
  };

  const doReset = () => {
    stop(true);
    total = getTotal();
    left = total;
    draw();
    pushLive();
  };

  const applyExternalLive = (liveData) => {
    if (!liveData || typeof liveData !== 'object') return;
    if (liveData.sessionId) sessionId = String(liveData.sessionId);
    if (ignoreNextStorageSync) return;
    if (typeof liveData.showOverlay === 'boolean' && overlayChk) {
      item.showOverlay = liveData.showOverlay;
      overlayChk.checked = liveData.showOverlay;
    }
    if (!liveData.active) {
      if (active || running) {
        stop(true);
        total = getTotal();
        left = total;
        draw();
      }
      return;
    }
    if (Number(liveData.totalSec) > 0) total = Number(liveData.totalSec);
    active = true;
    if (liveData.paused) {
      stopTimerInterval();
      endAt = 0;
      left = Math.max(0, Math.round(Number(liveData.remainingSec) || 0));
      draw();
    } else {
      endAt = Number(liveData.endAt) || (Date.now() + Math.max(0, Number(liveData.remainingSec) || 0) * 1000);
      left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      if (left <= 0) {
        handleComplete();
        return;
      }
      running = true;
      draw();
      startLoop();
    }
  };

  startBtn.addEventListener('click', toggleStart);
  resetBtn.addEventListener('click', doReset);

  if (overlayChk) {
    overlayChk.addEventListener('change', (e) => {
      e.stopPropagation();
      item.showOverlay = overlayChk.checked;
      if (item.showOverlay && active) sessionId = newSessionId();
      ctx.saveOnly();
      pushLive();
    });
  }

  // Switch between Timer and Pomodoro mode
  modeBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nextMode = btn.dataset.tmode === 'pomodoro' ? 'pomodoro' : 'timer';
      if ((item.timerMode || 'timer') === nextMode) return;
      stop(true);
      item.timerMode = nextMode;
      total = getTotal();
      left = total;
      pushLive();
      ctx.saveOnly();
      const body = card.querySelector('.card-body');
      if (body) {
        body.innerHTML = renderPomodoro(item, expanded);
        attachPomodoro(card, item, ctx, expanded);
      } else if (typeof ctx.rerenderCard === 'function') {
        ctx.rerenderCard(item);
      }
    });
  });

  // Quick timer presets (30s, 1m, 5m, 15m, ...)
  timerPresetBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      stop(true);
      item.timerMin = Math.max(0, Number(btn.dataset.tm) || 0);
      item.timerSec = Math.max(0, Math.min(59, Number(btn.dataset.ts) || 0));
      total = getTotal();
      left = total;
      syncTimerPresetActive();
      ctx.saveOnly();
      draw();
      pushLive();
    });
  });

  // Inline duration editor on click (when stopped) or double-click directly on timer digits
  const openInlineEditor = (e) => {
    e.stopPropagation();
    if (timeEl.querySelector('input')) return;
    stop();

    if (!isPomo()) {
      // Flexible MM:SS dual input editor
      const tv = getTimerValues(item);
      const pair = document.createElement('div');
      pair.className = 'pomo-inline-pair';

      const minInp = document.createElement('input');
      minInp.type = 'number';
      minInp.className = 'pomo-inline-inp pomo-mm-inp';
      minInp.min = '0';
      minInp.max = '180';
      minInp.step = '1';
      minInp.value = String(tv.m).padStart(2, '0');
      minInp.setAttribute('aria-label', 'Минуты');

      const sep = document.createElement('span');
      sep.className = 'pomo-inline-sep';
      sep.textContent = ':';

      const secInp = document.createElement('input');
      secInp.type = 'number';
      secInp.className = 'pomo-inline-inp pomo-ss-inp';
      secInp.min = '0';
      secInp.max = '59';
      secInp.step = '1';
      secInp.value = String(tv.s).padStart(2, '0');
      secInp.setAttribute('aria-label', 'Секунды');

      pair.append(minInp, sep, secInp);
      timeEl.classList.add('is-editing');
      timeEl.textContent = '';
      timeEl.appendChild(pair);
      minInp.focus();
      minInp.select();

      let finished = false;
      const finish = (save) => {
        if (finished) return;
        finished = true;
        timeEl.classList.remove('is-editing');
        if (save) {
          const pm = Math.max(0, Math.min(180, parseInt(minInp.value, 10) || 0));
          let ps = Math.max(0, Math.min(59, parseInt(secInp.value, 10) || 0));
          if (pm === 0 && ps === 0) ps = 1;
          if (pm !== tv.m || ps !== tv.s) {
            ctx.pushUndo();
            item.timerMin = pm;
            item.timerSec = ps;
            ctx.saveOnly();
            ctx.toast(`Таймер: ${formatMMSS(pm * 60 + ps)}`);
          }
        }
        total = getTotal();
        left = total;
        syncTimerPresetActive();
        draw();
      };

      const onKeyDown = (ke) => {
        ke.stopPropagation();
        if (ke.key === 'Enter') { ke.preventDefault(); finish(true); }
        else if (ke.key === 'Escape') { ke.preventDefault(); finish(false); }
        else if (ke.key === ':' && ke.target === minInp) { ke.preventDefault(); secInp.focus(); secInp.select(); }
      };
      const onBlur = () => {
        setTimeout(() => {
          if (!pair.contains(document.activeElement)) finish(true);
        }, 0);
      };

      [minInp, secInp].forEach((inp) => {
        inp.addEventListener('keydown', onKeyDown);
        inp.addEventListener('blur', onBlur);
        inp.addEventListener('click', (ce) => ce.stopPropagation());
        inp.addEventListener('dblclick', (ce) => ce.stopPropagation());
      });
      return;
    }

    // Pomodoro mode: minutes editor
    const curMode = POMO_MODES.find((x) => x.id === (item.mode || 'work')) || POMO_MODES[0];
    const curMins = Math.max(1, Math.min(180, Math.round(Number(item[curMode.key]) || curMode.def)));

    const inp = document.createElement('input');
    inp.type = 'number';
    inp.className = 'pomo-inline-inp';
    inp.min = '1';
    inp.max = '180';
    inp.step = '1';
    inp.value = String(curMins);
    inp.setAttribute('aria-label', `${curMode.label}, минут`);

    timeEl.classList.add('is-editing');
    timeEl.textContent = '';
    timeEl.appendChild(inp);
    inp.focus();
    inp.select();

    let finished = false;
    const finish = (save) => {
      if (finished) return;
      finished = true;
      timeEl.classList.remove('is-editing');
      if (save) {
        const parsed = parseInt(inp.value, 10);
        if (Number.isFinite(parsed) && parsed >= 1) {
          const clamped = Math.max(1, Math.min(180, parsed));
          if (clamped !== curMins) {
            ctx.pushUndo();
            item[curMode.key] = clamped;
            ctx.saveOnly();
            ctx.toast(`${curMode.label}: ${clamped} мин`);
          }
        }
      }
      total = getTotal();
      left = total;
      const curW = Number(item.workMin) || 25;
      const curS = Number(item.shortMin) || 5;
      presetBtns.forEach((b) => b.classList.toggle('active', Number(b.dataset.w) === curW && Number(b.dataset.s) === curS));
      draw();
    };

    inp.addEventListener('keydown', (ke) => {
      ke.stopPropagation();
      if (ke.key === 'Enter') { ke.preventDefault(); finish(true); }
      else if (ke.key === 'Escape') { ke.preventDefault(); finish(false); }
    });
    inp.addEventListener('blur', () => finish(true));
    inp.addEventListener('click', (ce) => ce.stopPropagation());
    inp.addEventListener('dblclick', (ce) => ce.stopPropagation());
  };

  timeEl.addEventListener('click', (e) => {
    if (!running) openInlineEditor(e);
  });
  timeEl.addEventListener('dblclick', openInlineEditor);

  tabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      stop(true);
      item.mode = btn.dataset.pm;
      tabs.forEach((b) => b.classList.toggle('active', b === btn));
      total = getTotal();
      left = total;
      ctx.saveOnly();
      draw();
      pushLive();
    });
  });

  if (goalInp) {
    goalInp.addEventListener('input', () => {
      item.goal = goalInp.value;
      ctx.saveOnly();
      if (active) pushLive();
    });
  }

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stop();
      item.workMin = Number(btn.dataset.w) || 25;
      item.shortMin = Number(btn.dataset.s) || 5;
      item.longMin = Number(btn.dataset.l) || 15;
      presetBtns.forEach((b) => b.classList.toggle('active', b === btn));
      total = getTotal();
      left = total;
      ctx.saveOnly();
      draw();
      ctx.toast(`Пресет ${btn.textContent} применён`);
    });
  });

  let onKey = null;
  if (expanded) {
    onKey = (e) => {
      if (!card.isConnected) {
        document.removeEventListener('keydown', onKey);
        return;
      }
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
      if (e.code === 'Space') { e.preventDefault(); toggleStart(); }
      else if (e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К') { e.preventDefault(); doReset(); }
    };
    document.addEventListener('keydown', onKey);
  }

  const onChromeStorageChanged = (changes, areaName) => {
    if (areaName !== 'local' || !changes[POMO_LIVE_KEY]) return;
    if (!card.isConnected) return;
    applyExternalLive(changes[POMO_LIVE_KEY].newValue);
  };
  const onWinStorage = (e) => {
    if (e.key !== POMO_LIVE_KEY || !card.isConnected) return;
    try { applyExternalLive(e.newValue ? JSON.parse(e.newValue) : null); } catch (_) {}
  };

  if (hasChromeLocalStorage() && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener(onChromeStorageChanged);
  }
  window.addEventListener('storage', onWinStorage);

  const onPomoVisChange = () => {
    if (!running || !card.isConnected) return;
    if (document.hidden) {
      clearInterval(timer);
      timer = 0;
      clearHiddenEnd();
      if (endAt > 0) {
        hiddenEndTimeout = setTimeout(() => {
          hiddenEndTimeout = 0;
          if (running && card.isConnected) tick();
        }, Math.max(50, endAt - Date.now() + 50));
      }
    } else {
      clearHiddenEnd();
      tick();
      if (running && card.isConnected) startLoop();
    }
  };
  document.addEventListener('visibilitychange', onPomoVisChange);

  card._cleanup = () => {
    stopTimerInterval();
    document.removeEventListener('visibilitychange', onPomoVisChange);
    if (onKey) document.removeEventListener('keydown', onKey);
    if (hasChromeLocalStorage() && chrome.storage.onChanged) {
      try { chrome.storage.onChanged.removeListener(onChromeStorageChanged); } catch (_) {}
    }
    window.removeEventListener('storage', onWinStorage);
  };

  // Hydrate active session from nt:pomo_live if already running/paused across tabs
  readPomoLive().then((liveData) => {
    if (!card.isConnected || !liveData) return;
    if (liveData.sessionId) sessionId = String(liveData.sessionId);
    if (liveData.active) {
      applyExternalLive(liveData);
    }
  });

  draw();
}

// =========================================================================
// 2. TEXT SNIPPETS (Сниппеты текста — Studio 2-pane + 1-click copy + Pin/Tags)
// =========================================================================
function sortSnippets(list, sortMode = 'pinned') {
  const arr = list.slice();
  if (sortMode === 'alpha') {
    arr.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || String(a.title || '').localeCompare(String(b.title || ''), 'ru'));
  } else {
    arr.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  }
  return arr;
}

function collectTags(list) {
  const set = new Set();
  for (const s of list) {
    const tg = String(s.tag || '').trim();
    if (tg) set.add(tg);
  }
  return Array.from(set);
}

function renderSnippetCard(s, expanded, editingId) {
  const pinned = !!s.pinned;
  const tag = String(s.tag || '').trim();
  const lines = String(s.text || '');
  if (!expanded) {
    return `
      <div class="snip-item${pinned ? ' is-pinned' : ''}" data-sid="${esc(s.id)}">
        <button type="button" class="snip-copy" title="Нажми, чтобы скопировать">
          <span class="snip-copy-head">
            ${pinned ? `<span class="snip-pin-dot" title="Закреплён"></span>` : ''}
            <b>${esc(s.title)}</b>
            ${tag ? `<span class="snip-tag">${esc(tag)}</span>` : ''}
            <span class="snip-copied-pill" aria-hidden="true">${SNIP_SVG.check} Скопировано</span>
          </span>
          <small>${esc(lines)}</small>
        </button>
        <div class="snip-item-acts">
          <button type="button" class="snip-icon-btn snip-pin${pinned ? ' active' : ''}" title="${pinned ? 'Открепить' : 'Закрепить'}">${SNIP_SVG.pin}</button>
          <button type="button" class="snip-icon-btn snip-del" title="Удалить">${SNIP_SVG.del}</button>
        </div>
      </div>`;
  }

  return `
    <article class="snip-card${pinned ? ' is-pinned' : ''}${editingId === s.id ? ' editing' : ''}" data-sid="${esc(s.id)}">
      <div class="snip-card-top">
        <div class="snip-card-meta">
          <button type="button" class="snip-icon-btn snip-pin${pinned ? ' active' : ''}" title="${pinned ? 'Открепить' : 'Закрепить сверху'}">${SNIP_SVG.pin}</button>
          <strong class="snip-card-title">${esc(s.title)}</strong>
          ${tag ? `<span class="snip-tag">${esc(tag)}</span>` : ''}
        </div>
        <div class="snip-item-acts">
          <button type="button" class="snip-icon-btn snip-dup" title="Дублировать">${SNIP_SVG.dup}</button>
          <button type="button" class="snip-icon-btn snip-edit" title="Редактировать">${SNIP_SVG.edit}</button>
          <button type="button" class="snip-icon-btn snip-del" title="Удалить">${SNIP_SVG.del}</button>
        </div>
      </div>
      <button type="button" class="snip-card-body snip-copy" title="Кликни для копирования в буфер">
        <pre class="snip-preview">${esc(lines)}</pre>
        <div class="snip-card-foot">
          <span class="snip-hint">${SNIP_SVG.copy} Кликни, чтобы скопировать</span>
          <span class="snip-copied-pill">${SNIP_SVG.check} Скопировано</span>
        </div>
      </button>
    </article>`;
}

export function renderSnippets(item, expanded = false) {
  const list = Array.isArray(item.snippets) ? item.snippets : [];
  const sorted = sortSnippets(list, item.sortMode || 'pinned');

  if (!expanded) {
    return `
      <div class="snip-wrap">
        <div class="wg-head">
          <div class="title">${esc(item.label || 'Сниппеты')}</div>
          <span class="wg-badge">${list.length}</span>
        </div>
        <div class="snip-list">
          ${sorted.map((s) => renderSnippetCard(s, false, null)).join('') || '<div class="empty">Нет сниппетов — добавь частый текст ниже</div>'}
        </div>
        <div class="snip-add-row">
          <input type="text" class="snip-new-title" placeholder="Название">
          <input type="text" class="snip-new-text" placeholder="Текст для копирования…">
          <button type="button" class="snip-add-btn primary" title="Добавить сниппет">+</button>
        </div>
      </div>`;
  }

  const tags = collectTags(list);
  const pinnedCount = list.filter((s) => s.pinned).length;
  return `
    <div class="snip-wrap snip-expanded">
      <div class="snip-studio">
        <div class="snip-main">
          <div class="snip-toolbar">
            <div class="snip-search-box">
              <span class="snip-search-ico">${SNIP_SVG.search}</span>
              <input type="text" class="snip-search" placeholder="Поиск по названию, тексту или тегу…">
            </div>
            <div class="snip-toolbar-right">
              <button type="button" class="snip-sort-btn" data-sort="${esc(item.sortMode || 'pinned')}" title="Порядок сортировки">
                ${(item.sortMode || 'pinned') === 'alpha' ? 'А–Я' : 'По порядку'}
              </button>
              <span class="wg-badge snip-count-badge">${list.length}</span>
            </div>
          </div>
          <div class="snip-filters">
            <button type="button" class="snip-filter-pill active" data-f="all">Все</button>
            ${pinnedCount ? `<button type="button" class="snip-filter-pill" data-f="pinned">Закреплённые (${pinnedCount})</button>` : ''}
            ${tags.map((tg) => `<button type="button" class="snip-filter-pill" data-f="tag:${esc(tg)}">${esc(tg)}</button>`).join('')}
          </div>
          <div class="snip-list snip-grid">
            ${sorted.map((s) => renderSnippetCard(s, true, null)).join('') || '<div class="snip-empty-state">Сниппетов пока нет — создай первый в панели справа</div>'}
          </div>
        </div>

        <aside class="snip-composer">
          <div class="snip-composer-head">
            <strong class="snip-composer-title">Новый сниппет</strong>
            <button type="button" class="snip-paste-btn" title="Вставить из буфера обмена">${SNIP_SVG.paste}<span>Из буфера</span></button>
          </div>
          <label class="snip-field">
            <span>Название</span>
            <input type="text" class="snip-new-title" placeholder="Напр. Почта, Приветствие, Команда">
          </label>
          <label class="snip-field">
            <span>Тег <small>(необязательно)</small></span>
            <input type="text" class="snip-new-tag" placeholder="Напр. Работа, Код, Ответы">
          </label>
          <label class="snip-field snip-field-grow">
            <span>Текст сниппета</span>
            <textarea class="snip-new-text" rows="6" placeholder="Многострочный текст для копирования в 1 клик…"></textarea>
          </label>
          <div class="snip-composer-actions">
            <button type="button" class="snip-cancel-btn ghost" hidden>Отмена</button>
            <button type="button" class="snip-add-btn primary">Сохранить</button>
          </div>
          <div class="snip-composer-hint">Ctrl + Enter — быстрое сохранение</div>
        </aside>
      </div>
    </div>`;
}

export function attachSnippets(card, item, ctx, expanded = false) {
  if (!Array.isArray(item.snippets)) item.snippets = [];
  let editingId = null;
  let activeFilter = 'all';

  const copyText = async (txt, title, cardEl) => {
    try {
      await navigator.clipboard.writeText(txt);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = txt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    if (cardEl) {
      cardEl.classList.remove('is-copied');
      void cardEl.offsetWidth;
      cardEl.classList.add('is-copied');
      clearTimeout(cardEl._copyTimer);
      cardEl._copyTimer = setTimeout(() => cardEl.classList.remove('is-copied'), 1300);
    }
    ctx.toast(`Скопировано: ${title}`);
  };

  const tInp = card.querySelector('.snip-new-title');
  const tagInp = card.querySelector('.snip-new-tag');
  const bInp = card.querySelector('.snip-new-text');
  const addBtn = card.querySelector('.snip-add-btn');
  const cancelBtn = card.querySelector('.snip-cancel-btn');
  const pasteBtn = card.querySelector('.snip-paste-btn');
  const composerTitle = card.querySelector('.snip-composer-title');
  const searchInp = card.querySelector('.snip-search');
  const sortBtn = card.querySelector('.snip-sort-btn');
  const filtersEl = card.querySelector('.snip-filters');

  const resetComposer = () => {
    editingId = null;
    if (tInp) tInp.value = '';
    if (tagInp) tagInp.value = '';
    if (bInp) bInp.value = '';
    if (expanded) {
      if (addBtn) addBtn.textContent = 'Сохранить';
      if (composerTitle) composerTitle.textContent = 'Новый сниппет';
      if (cancelBtn) cancelBtn.hidden = true;
    }
  };

  const drawFilters = () => {
    if (!expanded || !filtersEl) return;
    const tags = collectTags(item.snippets);
    const pinnedCount = item.snippets.filter((s) => s.pinned).length;
    if (activeFilter === 'pinned' && !pinnedCount) activeFilter = 'all';
    if (activeFilter.startsWith('tag:') && !tags.includes(activeFilter.slice(4))) activeFilter = 'all';
    filtersEl.innerHTML = [
      `<button type="button" class="snip-filter-pill${activeFilter === 'all' ? ' active' : ''}" data-f="all">Все</button>`,
      pinnedCount ? `<button type="button" class="snip-filter-pill${activeFilter === 'pinned' ? ' active' : ''}" data-f="pinned">Закреплённые (${pinnedCount})</button>` : '',
      ...tags.map((tg) => `<button type="button" class="snip-filter-pill${activeFilter === `tag:${tg}` ? ' active' : ''}" data-f="tag:${esc(tg)}">${esc(tg)}</button>`),
    ].join('');
  };

  const reRenderList = () => {
    const q = (searchInp?.value || '').trim().toLowerCase();
    const listEl = card.querySelector('.snip-list');
    const badge = card.querySelector('.snip-count-badge, .wg-badge');
    if (badge) badge.textContent = String(item.snippets.length);
    drawFilters();

    const sorted = sortSnippets(item.snippets, item.sortMode || 'pinned');
    const filtered = sorted.filter((s) => {
      if (activeFilter === 'pinned' && !s.pinned) return false;
      if (activeFilter.startsWith('tag:') && String(s.tag || '').trim() !== activeFilter.slice(4)) return false;
      if (!q) return true;
      return (
        String(s.title || '').toLowerCase().includes(q)
        || String(s.text || '').toLowerCase().includes(q)
        || String(s.tag || '').toLowerCase().includes(q)
      );
    });

    listEl.innerHTML = filtered.map((s) => renderSnippetCard(s, expanded, editingId)).join('')
      || `<div class="${expanded ? 'snip-empty-state' : 'empty'}">${item.snippets.length ? 'Ничего не найдено' : (expanded ? 'Сниппетов пока нет — создай первый в панели справа' : 'Нет сниппетов — добавь частый текст ниже')}</div>`;
  };

  filtersEl?.addEventListener('click', (e) => {
    const pill = e.target.closest('.snip-filter-pill');
    if (!pill) return;
    activeFilter = pill.dataset.f || 'all';
    reRenderList();
  });

  sortBtn?.addEventListener('click', () => {
    item.sortMode = (item.sortMode || 'pinned') === 'alpha' ? 'pinned' : 'alpha';
    sortBtn.textContent = item.sortMode === 'alpha' ? 'А–Я' : 'По порядку';
    sortBtn.dataset.sort = item.sortMode;
    ctx.saveOnly();
    reRenderList();
  });

  card.querySelector('.snip-list').addEventListener('click', (e) => {
    const row = e.target.closest('[data-sid]');
    if (!row) return;
    const sid = row.dataset.sid;
    const found = item.snippets.find((s) => s.id === sid);
    if (!found) return;

    if (e.target.closest('.snip-del')) {
      e.stopPropagation();
      if (editingId === sid) resetComposer();
      item.snippets = item.snippets.filter((s) => s.id !== sid);
      ctx.saveOnly();
      reRenderList();
      return;
    }

    if (e.target.closest('.snip-pin')) {
      e.stopPropagation();
      found.pinned = !found.pinned;
      ctx.saveOnly();
      reRenderList();
      return;
    }

    if (e.target.closest('.snip-dup')) {
      e.stopPropagation();
      const copy = {
        id: 'sn_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        title: `${found.title} (копия)`,
        text: found.text,
        tag: found.tag || '',
        pinned: false,
      };
      const idx = item.snippets.findIndex((s) => s.id === sid);
      item.snippets.splice(idx + 1, 0, copy);
      ctx.saveOnly();
      reRenderList();
      ctx.toast('Сниппет продублирован');
      return;
    }

    if (e.target.closest('.snip-edit')) {
      e.stopPropagation();
      editingId = sid;
      if (tInp) tInp.value = found.title || '';
      if (tagInp) tagInp.value = found.tag || '';
      if (bInp) bInp.value = found.text || '';
      if (expanded) {
        if (addBtn) addBtn.textContent = 'Обновить';
        if (composerTitle) composerTitle.textContent = 'Редактирование';
        if (cancelBtn) cancelBtn.hidden = false;
      }
      bInp?.focus();
      reRenderList();
      return;
    }

    copyText(found.text, found.title, row);
  });

  searchInp?.addEventListener('input', reRenderList);
  cancelBtn?.addEventListener('click', () => {
    resetComposer();
    reRenderList();
  });

  pasteBtn?.addEventListener('click', async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip && bInp) {
        bInp.value = clip;
        if (tInp && !tInp.value.trim()) tInp.value = clip.trim().split('\n')[0].slice(0, 28);
        bInp.focus();
        ctx.toast('Вставлено из буфера');
      }
    } catch (_) {
      ctx.toast('Нет доступа к буферу — используй Ctrl+V');
      bInp?.focus();
    }
  });

  const saveOne = () => {
    const title = (tInp?.value || '').trim();
    const tag = (tagInp?.value || '').trim();
    const text = (bInp?.value || '').trim();
    if (!text) { bInp?.focus(); return; }
    if (editingId) {
      const target = item.snippets.find((s) => s.id === editingId);
      if (target) {
        target.title = title || text.split('\n')[0].slice(0, 28);
        target.text = text;
        target.tag = tag;
      }
      resetComposer();
      ctx.toast('Сниппет обновлён');
    } else {
      item.snippets.unshift({
        id: 'sn_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        title: title || text.split('\n')[0].slice(0, 28),
        text,
        tag,
        pinned: false,
      });
      resetComposer();
      ctx.toast('Сниппет добавлен');
    }
    ctx.saveOnly();
    reRenderList();
  };

  addBtn?.addEventListener('click', saveOne);
  bInp?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (!expanded || e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      saveOne();
    }
  });
  tInp?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !expanded) {
      e.preventDefault();
      bInp?.focus();
    }
  });
}

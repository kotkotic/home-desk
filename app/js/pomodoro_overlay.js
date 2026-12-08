// Floating Pomodoro & Timer HUD capsule injected into web pages (Shadow DOM isolated).
// Syncs live timer state via `nt:pomo_live` and visual preferences via `nt:pomo_overlay_prefs`.
(() => {
  'use strict';

  // Never duplicate on extension pages or iframes; idempotent guard for programmatic re-injection.
  if (location.protocol === 'chrome-extension:' || location.protocol === 'moz-extension:') return;
  if (window !== window.top) return;
  if (window.__ntPomoOverlayMounted) {
    if (typeof window.__ntPomoOverlayResync === 'function') {
      try { window.__ntPomoOverlayResync(); } catch (_) {}
    }
    return;
  }
  if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
  window.__ntPomoOverlayMounted = true;

  const LIVE_KEY = 'nt:pomo_live';
  const PREFS_KEY = 'nt:pomo_overlay_prefs';
  const MARGIN = 12;

  const DEFAULT_PREFS = {
    opacity: 0.76,      // 65–80% default resting translucency
    size: 'md',         // 'sm' | 'md' | 'lg'
    theme: 'dark',      // 'dark' | 'light' | 'contrast'
    showProgress: true,
    showMeta: true,
    pos: null,          // { x, y }
  };

  let prefs = { ...DEFAULT_PREFS };
  let live = null;
  let hiddenOnTab = false;
  let lastSessionId = null;
  let lastChimedSessionId = '';
  let hostEl = null;
  let shadow = null;
  let pillEl = null;
  let timeEl = null;
  let metaEl = null;
  let progTrackEl = null;
  let progFillEl = null;
  let toggleBtn = null;
  let menuEl = null;
  let menuOpen = false;
  let tickTimer = 0;
  let doneTimeout = 0;
  let showingDone = false;
  let dragging = false;
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let origX = 0;
  let origY = 0;
  let currentPos = null;

  const MODE_META = {
    timer: { label: 'Таймер', color: '#E8734A' },
    work:  { label: 'Фокус',  color: '#E8734A' },
    short: { label: 'Перерыв', color: '#34D399' },
    long:  { label: 'Отдых',  color: '#60A5FA' },
  };

  const ICON_PAUSE = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3.4" y="2.4" width="3.3" height="11.2" rx="1"/><rect x="9.3" y="2.4" width="3.3" height="11.2" rx="1"/></svg>';
  const ICON_PLAY = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4.2 2.7a.9.9 0 0 1 1.36-.77l8 4.7a.9.9 0 0 1 0 1.54l-8 4.7a.9.9 0 0 1-1.36-.77V2.7Z"/></svg>';
  const ICON_CLOSE = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6"/></svg>';

  function clampOpacity(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return DEFAULT_PREFS.opacity;
    return Math.round(Math.min(1, Math.max(0.5, n)) * 100) / 100;
  }

  function normalizePrefs(raw) {
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS };
    return {
      opacity: clampOpacity(raw.opacity),
      size: ['sm', 'md', 'lg'].includes(raw.size) ? raw.size : 'md',
      theme: ['dark', 'light', 'contrast'].includes(raw.theme) ? raw.theme : 'dark',
      showProgress: raw.showProgress !== false,
      showMeta: raw.showMeta !== false,
      pos: (raw.pos && Number.isFinite(Number(raw.pos.x)) && Number.isFinite(Number(raw.pos.y)))
        ? { x: Number(raw.pos.x), y: Number(raw.pos.y) }
        : null,
    };
  }

  function savePrefs(patch) {
    prefs = normalizePrefs({ ...prefs, ...patch });
    try { chrome.storage.local.set({ [PREFS_KEY]: prefs }); } catch (_) {}
    applyPrefsToDom();
  }

  function formatMMSS(sec) {
    const safe = Math.max(0, Math.floor(sec));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function computeRemaining(data) {
    if (!data) return 0;
    if (data.paused || !data.endAt) {
      return Math.max(0, Math.round(Number(data.remainingSec) || 0));
    }
    return Math.max(0, Math.ceil((Number(data.endAt) - Date.now()) / 1000));
  }

  function clampPos(x, y) {
    const rect = pillEl ? pillEl.getBoundingClientRect() : { width: 240, height: 48 };
    const w = rect.width || 240;
    const h = rect.height || 48;
    const maxX = Math.max(MARGIN, window.innerWidth - w - MARGIN);
    const maxY = Math.max(MARGIN, window.innerHeight - h - MARGIN);
    return {
      x: Math.round(Math.min(Math.max(MARGIN, x), maxX)),
      y: Math.round(Math.min(Math.max(MARGIN, y), maxY)),
    };
  }

  function defaultPos() {
    const rect = pillEl ? pillEl.getBoundingClientRect() : { width: 240, height: 48 };
    const w = rect.width || 240;
    return clampPos(window.innerWidth - w - 22, 18);
  }

  function applyPos(pos) {
    if (!pillEl) return;
    const base = (pos && Number.isFinite(Number(pos.x)) && Number.isFinite(Number(pos.y)))
      ? clampPos(Number(pos.x), Number(pos.y))
      : defaultPos();
    currentPos = base;
    pillEl.style.left = `${base.x}px`;
    pillEl.style.top = `${base.y}px`;
  }

  function snapToCorner(corner) {
    const rect = pillEl ? pillEl.getBoundingClientRect() : { width: 240, height: 48 };
    const w = rect.width || 240;
    const h = rect.height || 48;
    const map = {
      tl: { x: 18, y: 18 },
      tr: { x: window.innerWidth - w - 18, y: 18 },
      bl: { x: 18, y: window.innerHeight - h - 18 },
      br: { x: window.innerWidth - w - 18, y: window.innerHeight - h - 18 },
    };
    const next = clampPos(map[corner].x, map[corner].y);
    applyPos(next);
    savePrefs({ pos: next });
  }

  function applyPrefsToDom() {
    if (!pillEl) return;
    pillEl.dataset.size = prefs.size;
    pillEl.dataset.theme = prefs.theme;
    pillEl.style.setProperty('--rest-opacity', String(prefs.opacity));
    if (progTrackEl) progTrackEl.hidden = !prefs.showProgress;
    if (metaEl) metaEl.hidden = !prefs.showMeta;
    if (menuEl) {
      menuEl.dataset.theme = prefs.theme;
      syncMenuControls();
    }
    if (!dragging && currentPos) applyPos(currentPos);
  }

  function closeMenu() {
    if (!menuOpen) return;
    menuOpen = false;
    if (menuEl) menuEl.hidden = true;
    if (pillEl) pillEl.classList.remove('is-menu-open');
  }

  function syncMenuControls() {
    if (!menuEl) return;
    const pct = Math.round(prefs.opacity * 100);
    const range = menuEl.querySelector('.m-op-range');
    const valEl = menuEl.querySelector('.m-op-val');
    if (range) range.value = String(pct);
    if (valEl) valEl.textContent = `${pct}%`;

    menuEl.querySelectorAll('[data-op-preset]').forEach((b) => {
      b.classList.toggle('active', Math.abs(Number(b.dataset.opPreset) - pct) <= 2);
    });
    menuEl.querySelectorAll('[data-size]').forEach((b) => {
      b.classList.toggle('active', b.dataset.size === prefs.size);
    });
    menuEl.querySelectorAll('[data-theme]').forEach((b) => {
      b.classList.toggle('active', b.dataset.theme === prefs.theme);
    });
    const progChk = menuEl.querySelector('.m-chk-prog');
    const metaChk = menuEl.querySelector('.m-chk-meta');
    if (progChk) progChk.checked = prefs.showProgress;
    if (metaChk) metaChk.checked = prefs.showMeta;

    const pauseBtn = menuEl.querySelector('[data-act="toggle"]');
    if (pauseBtn && live) {
      pauseBtn.textContent = live.paused ? 'Продолжить' : 'Пауза';
    }
  }

  function openMenuAt(clientX, clientY) {
    if (!menuEl || !pillEl) return;
    syncMenuControls();
    menuEl.hidden = false;
    menuOpen = true;
    pillEl.classList.add('is-menu-open');

    // Measure and clamp menu cleanly inside viewport
    const mw = menuEl.offsetWidth || 248;
    const mh = menuEl.offsetHeight || 310;
    const x = Math.min(Math.max(MARGIN, clientX), Math.max(MARGIN, window.innerWidth - mw - MARGIN));
    let y = clientY + 6;
    if (y + mh > window.innerHeight - MARGIN) {
      y = Math.max(MARGIN, clientY - mh - 6);
    }
    menuEl.style.left = `${Math.round(x)}px`;
    menuEl.style.top = `${Math.round(y)}px`;
  }

  function adjustTimeFromOverlay(deltaSec) {
    if (!live || !live.active) return;
    const rem = computeRemaining(live);
    const nextRem = Math.max(10, rem + deltaSec);
    const nextTotal = Math.max(Number(live.totalSec) || nextRem, nextRem);
    const updated = {
      ...live,
      totalSec: nextTotal,
      remainingSec: nextRem,
      endAt: live.paused ? 0 : Date.now() + nextRem * 1000,
      updatedAt: Date.now(),
    };
    live = updated;
    showingDone = false;
    clearTimeout(doneTimeout);
    try { chrome.storage.local.set({ [LIVE_KEY]: updated }); } catch (_) {}
    renderState();
  }

  function resetFromOverlay() {
    if (!live) return;
    const updated = {
      ...live,
      active: false,
      paused: false,
      endAt: 0,
      remainingSec: Number(live.totalSec) || 0,
      updatedAt: Date.now(),
    };
    live = updated;
    closeMenu();
    try { chrome.storage.local.set({ [LIVE_KEY]: updated }); } catch (_) {}
    unmountHost();
  }

  function disableOverlayGlobally() {
    if (!live) return;
    const updated = { ...live, showOverlay: false, updatedAt: Date.now() };
    live = updated;
    closeMenu();
    try { chrome.storage.local.set({ [LIVE_KEY]: updated }); } catch (_) {}
    unmountHost();
  }

  function ensureHost() {
    if (hostEl && hostEl.isConnected) return;
    hostEl = document.createElement('div');
    hostEl.id = 'nt-pomo-overlay-host';
    hostEl.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
    shadow = hostEl.attachShadow({ mode: 'open' });

    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        * { box-sizing: border-box; }

        .pill {
          --accent: #E8734A;
          --rest-opacity: 0.76;
          --bg: rgba(18, 20, 26, 0.86);
          --bg-hover: rgba(24, 27, 35, 0.94);
          --ink: #F5F6FA;
          --ink-muted: rgba(235, 238, 246, 0.72);
          --border: rgba(255, 255, 255, 0.16);
          --bevel: inset 0 1px 0 rgba(255, 255, 255, 0.14);
          --btn-bg: rgba(255, 255, 255, 0.11);
          --btn-hover: rgba(255, 255, 255, 0.22);
          --track-bg: rgba(255, 255, 255, 0.12);
          --shadow: 0 12px 32px rgba(0, 0, 0, 0.34), 0 2px 6px rgba(0, 0, 0, 0.2);

          position: fixed;
          top: 18px;
          left: 18px;
          pointer-events: auto;
          display: inline-flex;
          align-items: center;
          gap: 10px;
          padding: 9px 12px 12px 14px;
          border-radius: 16px;
          background: var(--bg);
          color: var(--ink);
          border: 1px solid var(--border);
          box-shadow: var(--shadow), var(--bevel);
          backdrop-filter: blur(16px) saturate(145%);
          -webkit-backdrop-filter: blur(16px) saturate(145%);
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, Inter, sans-serif;
          font-size: 13px;
          line-height: 1;
          opacity: var(--rest-opacity);
          cursor: grab;
          user-select: none;
          -webkit-user-select: none;
          overflow: hidden;
          transition: opacity 160ms cubic-bezier(0.22, 1, 0.36, 1),
                      background 160ms ease,
                      border-color 160ms ease,
                      box-shadow 160ms ease,
                      transform 140ms ease;
        }

        .pill[data-theme="light"] {
          --bg: rgba(248, 246, 242, 0.88);
          --bg-hover: rgba(252, 250, 247, 0.96);
          --ink: #1E1B18;
          --ink-muted: rgba(46, 40, 34, 0.68);
          --border: rgba(42, 34, 26, 0.16);
          --bevel: inset 0 1px 0 rgba(255, 255, 255, 0.85);
          --btn-bg: rgba(42, 34, 26, 0.08);
          --btn-hover: rgba(42, 34, 26, 0.16);
          --track-bg: rgba(42, 34, 26, 0.12);
          --shadow: 0 12px 28px rgba(30, 22, 14, 0.16), 0 2px 6px rgba(30, 22, 14, 0.08);
        }

        .pill[data-theme="contrast"] {
          --bg: #12141A;
          --bg-hover: #181B23;
          --ink: #FFFFFF;
          --ink-muted: rgba(255, 255, 255, 0.78);
          --border: rgba(255, 255, 255, 0.28);
          --bevel: inset 0 1px 0 rgba(255, 255, 255, 0.18);
          --btn-bg: rgba(255, 255, 255, 0.14);
          --btn-hover: rgba(255, 255, 255, 0.26);
          --track-bg: rgba(255, 255, 255, 0.16);
          backdrop-filter: none;
          -webkit-backdrop-filter: none;
        }

        .pill[data-size="sm"] {
          gap: 8px;
          padding: 7px 10px 10px 12px;
          border-radius: 14px;
        }
        .pill[data-size="sm"] .time { font-size: 14.5px; }
        .pill[data-size="sm"] .meta { font-size: 11.5px; max-width: 120px; }
        .pill[data-size="sm"] .btn { width: 23px; height: 23px; }
        .pill[data-size="sm"] .btn svg { width: 11px; height: 11px; }

        .pill[data-size="lg"] {
          gap: 12px;
          padding: 11px 14px 14px 16px;
          border-radius: 18px;
        }
        .pill[data-size="lg"] .time { font-size: 19px; }
        .pill[data-size="lg"] .meta { font-size: 13px; max-width: 185px; }
        .pill[data-size="lg"] .btn { width: 30px; height: 30px; }
        .pill[data-size="lg"] .btn svg { width: 14px; height: 14px; }
        .pill[data-size="lg"] .dot { width: 9px; height: 9px; }

        .pill:hover,
        .pill.is-dragging,
        .pill.is-menu-open,
        .pill.is-done {
          opacity: 0.97;
          background: var(--bg-hover);
        }
        .pill.is-dragging {
          cursor: grabbing;
          transform: scale(1.015);
          box-shadow: 0 16px 38px rgba(0, 0, 0, 0.42), var(--bevel);
        }
        .pill.is-last-min {
          opacity: max(var(--rest-opacity), 0.86);
          border-color: color-mix(in srgb, var(--accent) 72%, var(--border));
          animation: ntPomoPulse 1.6s ease-in-out infinite;
        }
        @keyframes ntPomoPulse {
          0%, 100% { box-shadow: var(--shadow), 0 0 0 0 color-mix(in srgb, var(--accent) 44%, transparent); }
          50% { box-shadow: var(--shadow), 0 0 0 5px color-mix(in srgb, var(--accent) 0%, transparent); }
        }

        .dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: var(--accent);
          flex-shrink: 0;
          box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--accent) 24%, transparent);
        }
        .pill.is-paused .dot {
          opacity: 0.45;
          box-shadow: none;
        }

        .readout {
          display: flex;
          align-items: baseline;
          gap: 8px;
          min-width: 0;
        }
        .time {
          font-family: ui-monospace, "JetBrains Mono", "SF Mono", "Cascadia Code", Consolas, monospace;
          font-size: 16.5px;
          font-weight: 700;
          letter-spacing: 0.015em;
          font-variant-numeric: tabular-nums;
          color: var(--ink);
          flex-shrink: 0;
        }
        .meta {
          max-width: 154px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: 12px;
          font-weight: 500;
          color: var(--ink-muted);
        }
        .meta:empty,
        .meta[hidden] {
          display: none;
        }

        .controls {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          flex-shrink: 0;
        }
        .btn {
          all: unset;
          width: 26px;
          height: 26px;
          border-radius: 9px;
          display: inline-grid;
          place-items: center;
          color: var(--ink);
          background: var(--btn-bg);
          cursor: pointer;
          flex-shrink: 0;
          transition: background 140ms ease, color 140ms ease, transform 120ms ease;
        }
        .btn:hover {
          background: var(--btn-hover);
        }
        .btn:active {
          transform: scale(0.93);
        }
        .btn:focus-visible {
          outline: 2px solid var(--accent);
          outline-offset: 1px;
        }
        .btn svg {
          width: 12.5px;
          height: 12.5px;
          display: block;
        }
        .btn-close {
          background: transparent;
          color: var(--ink-muted);
        }
        .btn-close:hover {
          background: var(--btn-bg);
          color: var(--ink);
        }

        .prog-track {
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          height: 3px;
          background: var(--track-bg);
        }
        .prog-track[hidden] { display: none; }
        .prog-fill {
          height: 100%;
          width: 100%;
          background: var(--accent);
          transition: width 350ms linear;
        }

        /* --- Right-Click Customization Popover --- */
        .ctx-menu {
          --m-bg: rgba(20, 22, 29, 0.94);
          --m-surface: rgba(255, 255, 255, 0.07);
          --m-surface-hover: rgba(255, 255, 255, 0.13);
          --m-ink: #F5F6FA;
          --m-muted: rgba(226, 230, 240, 0.66);
          --m-border: rgba(255, 255, 255, 0.14);
          --m-accent: #E8734A;
          --m-danger: #F87171;

          position: fixed;
          pointer-events: auto;
          width: 256px;
          padding: 10px;
          border-radius: 14px;
          background: var(--m-bg);
          color: var(--m-ink);
          border: 1px solid var(--m-border);
          box-shadow: 0 18px 44px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.12);
          backdrop-filter: blur(18px) saturate(150%);
          -webkit-backdrop-filter: blur(18px) saturate(150%);
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, Inter, sans-serif;
          font-size: 12px;
          line-height: 1.3;
          display: flex;
          flex-direction: column;
          gap: 9px;
          user-select: none;
          animation: ntMenuIn 130ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .ctx-menu[hidden] { display: none; }
        .ctx-menu[data-theme="light"] {
          --m-bg: rgba(250, 248, 244, 0.96);
          --m-surface: rgba(42, 34, 26, 0.06);
          --m-surface-hover: rgba(42, 34, 26, 0.12);
          --m-ink: #1E1B18;
          --m-muted: rgba(46, 40, 34, 0.65);
          --m-border: rgba(42, 34, 26, 0.15);
          --m-danger: #DC2626;
          box-shadow: 0 16px 38px rgba(30, 22, 14, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.9);
        }
        @keyframes ntMenuIn {
          from { opacity: 0; transform: translateY(-4px) scale(0.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }

        .m-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 2px;
        }
        .m-title {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: var(--m-muted);
        }
        .m-quick-grid {
          display: grid;
          grid-template-columns: 1fr auto auto auto;
          gap: 5px;
        }
        .m-btn {
          all: unset;
          box-sizing: border-box;
          height: 28px;
          padding: 0 8px;
          border-radius: 8px;
          background: var(--m-surface);
          border: 1px solid transparent;
          color: var(--m-ink);
          font-size: 11.5px;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background 130ms ease, border-color 130ms ease, color 130ms ease;
        }
        .m-btn:hover { background: var(--m-surface-hover); }
        .m-btn.active {
          background: color-mix(in srgb, var(--m-accent) 22%, var(--m-surface));
          border-color: color-mix(in srgb, var(--m-accent) 62%, transparent);
          color: var(--m-ink);
        }
        .m-sep {
          height: 1px;
          background: var(--m-border);
          margin: 1px 0;
        }
        .m-group {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }
        .m-label-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 11.5px;
          color: var(--m-muted);
        }
        .m-op-val {
          font-family: ui-monospace, "JetBrains Mono", Consolas, monospace;
          font-size: 11.5px;
          font-weight: 700;
          color: var(--m-ink);
          font-variant-numeric: tabular-nums;
        }
        .m-op-range {
          width: 100%;
          height: 4px;
          accent-color: var(--m-accent);
          cursor: pointer;
          margin: 2px 0;
        }
        .m-seg {
          display: grid;
          grid-auto-flow: column;
          grid-auto-columns: 1fr;
          gap: 4px;
        }
        .m-seg .m-btn {
          height: 26px;
          font-size: 11px;
          padding: 0 6px;
        }
        .m-check-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 3px 2px;
          font-size: 11.5px;
          color: var(--m-ink);
          cursor: pointer;
        }
        .m-check-row input {
          width: 14px;
          height: 14px;
          accent-color: var(--m-accent);
          cursor: pointer;
        }
        .m-foot {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .m-foot-btn {
          all: unset;
          box-sizing: border-box;
          width: 100%;
          padding: 6px 8px;
          border-radius: 8px;
          font-size: 11.5px;
          font-weight: 500;
          color: var(--m-muted);
          cursor: pointer;
          transition: background 130ms ease, color 130ms ease;
        }
        .m-foot-btn:hover {
          background: var(--m-surface-hover);
          color: var(--m-ink);
        }
        .m-foot-btn.danger:hover {
          color: var(--m-danger);
        }
        @media (prefers-reduced-motion: reduce) {
          .pill, .ctx-menu, .prog-fill { animation: none !important; transition: none !important; }
        }
      </style>

      <div class="pill" role="region" aria-label="Плавающий таймер" title="Перетащите или нажмите ПКМ для настройки">
        <span class="dot" aria-hidden="true"></span>
        <div class="readout">
          <span class="time">25:00</span>
          <span class="meta"></span>
        </div>
        <div class="controls">
          <button type="button" class="btn btn-toggle" title="Пауза / Старт" aria-label="Пауза / Старт">${ICON_PAUSE}</button>
          <button type="button" class="btn btn-close" title="Скрыть на этой вкладке" aria-label="Скрыть на этой вкладке">${ICON_CLOSE}</button>
        </div>
        <div class="prog-track" aria-hidden="true"><div class="prog-fill"></div></div>
      </div>

      <div class="ctx-menu" role="menu" aria-label="Настройка плавающего таймера" hidden>
        <div class="m-head">
          <span class="m-title">Настройка капсулы</span>
        </div>
        <div class="m-quick-grid">
          <button type="button" class="m-btn" data-act="toggle">Пауза</button>
          <button type="button" class="m-btn" data-act="add1">+1м</button>
          <button type="button" class="m-btn" data-act="add5">+5м</button>
          <button type="button" class="m-btn" data-act="reset" title="Сбросить таймер">Сброс</button>
        </div>
        <div class="m-sep"></div>
        <div class="m-group">
          <div class="m-label-row">
            <span>Прозрачность</span>
            <span class="m-op-val">76%</span>
          </div>
          <input type="range" class="m-op-range" min="50" max="100" step="1" value="76">
          <div class="m-seg">
            <button type="button" class="m-btn" data-op-preset="65">65%</button>
            <button type="button" class="m-btn" data-op-preset="75">75%</button>
            <button type="button" class="m-btn" data-op-preset="85">85%</button>
            <button type="button" class="m-btn" data-op-preset="100">100%</button>
          </div>
        </div>
        <div class="m-group">
          <div class="m-label-row"><span>Размер</span></div>
          <div class="m-seg">
            <button type="button" class="m-btn" data-size="sm">S</button>
            <button type="button" class="m-btn" data-size="md">M</button>
            <button type="button" class="m-btn" data-size="lg">L</button>
          </div>
        </div>
        <div class="m-group">
          <div class="m-label-row"><span>Стиль</span></div>
          <div class="m-seg">
            <button type="button" class="m-btn" data-theme="dark">Тёмный</button>
            <button type="button" class="m-btn" data-theme="light">Светлый</button>
            <button type="button" class="m-btn" data-theme="contrast">Контраст</button>
          </div>
        </div>
        <div class="m-group">
          <div class="m-label-row"><span>Угол экрана</span></div>
          <div class="m-seg">
            <button type="button" class="m-btn" data-corner="tl" title="Верхний левый">↖</button>
            <button type="button" class="m-btn" data-corner="tr" title="Верхний правый">↗</button>
            <button type="button" class="m-btn" data-corner="bl" title="Нижний левый">↙</button>
            <button type="button" class="m-btn" data-corner="br" title="Нижний правый">↘</button>
          </div>
        </div>
        <div class="m-sep"></div>
        <label class="m-check-row">
          <span>Полоса прогресса</span>
          <input type="checkbox" class="m-chk-prog" checked>
        </label>
        <label class="m-check-row">
          <span>Подпись режима / цели</span>
          <input type="checkbox" class="m-chk-meta" checked>
        </label>
        <div class="m-sep"></div>
        <div class="m-foot">
          <button type="button" class="m-foot-btn" data-act="hide-tab">Скрыть на этой вкладке</button>
          <button type="button" class="m-foot-btn danger" data-act="disable-all">Отключить поверх сайтов</button>
        </div>
      </div>
    `;

    pillEl = shadow.querySelector('.pill');
    timeEl = shadow.querySelector('.time');
    metaEl = shadow.querySelector('.meta');
    progTrackEl = shadow.querySelector('.prog-track');
    progFillEl = shadow.querySelector('.prog-fill');
    toggleBtn = shadow.querySelector('.btn-toggle');
    menuEl = shadow.querySelector('.ctx-menu');
    const closeBtn = shadow.querySelector('.btn-close');

    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (dragMoved) return;
      togglePauseFromOverlay();
    });

    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      hiddenOnTab = true;
      closeMenu();
      unmountHost();
    });

    pillEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openMenuAt(e.clientX, e.clientY);
    });

    menuEl.addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.act === 'toggle') {
        togglePauseFromOverlay();
        syncMenuControls();
      } else if (btn.dataset.act === 'add1') {
        adjustTimeFromOverlay(60);
      } else if (btn.dataset.act === 'add5') {
        adjustTimeFromOverlay(300);
      } else if (btn.dataset.act === 'reset') {
        resetFromOverlay();
      } else if (btn.dataset.act === 'hide-tab') {
        hiddenOnTab = true;
        closeMenu();
        unmountHost();
      } else if (btn.dataset.act === 'disable-all') {
        disableOverlayGlobally();
      } else if (btn.dataset.opPreset) {
        savePrefs({ opacity: Number(btn.dataset.opPreset) / 100 });
      } else if (btn.dataset.size) {
        savePrefs({ size: btn.dataset.size });
      } else if (btn.dataset.theme) {
        savePrefs({ theme: btn.dataset.theme });
      } else if (btn.dataset.corner) {
        snapToCorner(btn.dataset.corner);
      }
    });

    const opRange = menuEl.querySelector('.m-op-range');
    opRange.addEventListener('input', (e) => {
      e.stopPropagation();
      const val = Number(opRange.value) / 100;
      prefs.opacity = clampOpacity(val);
      if (pillEl) pillEl.style.setProperty('--rest-opacity', String(prefs.opacity));
      syncMenuControls();
    });
    opRange.addEventListener('change', (e) => {
      e.stopPropagation();
      savePrefs({ opacity: Number(opRange.value) / 100 });
    });

    menuEl.querySelector('.m-chk-prog').addEventListener('change', (e) => {
      savePrefs({ showProgress: e.target.checked });
    });
    menuEl.querySelector('.m-chk-meta').addEventListener('change', (e) => {
      savePrefs({ showMeta: e.target.checked });
    });

    pillEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('button')) return;
      closeMenu();
      dragging = true;
      dragMoved = false;
      const rect = pillEl.getBoundingClientRect();
      origX = rect.left;
      origY = rect.top;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      pillEl.classList.add('is-dragging');
      try { pillEl.setPointerCapture(e.pointerId); } catch (_) {}
    });

    pillEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragMoved = true;
      applyPos({ x: origX + dx, y: origY + dy });
    });

    const finishDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      pillEl.classList.remove('is-dragging');
      try { if (e && e.pointerId != null) pillEl.releasePointerCapture(e.pointerId); } catch (_) {}
      if (dragMoved && currentPos) {
        savePrefs({ pos: { x: currentPos.x, y: currentPos.y } });
      }
      setTimeout(() => { dragMoved = false; }, 0);
    };

    pillEl.addEventListener('pointerup', finishDrag);
    pillEl.addEventListener('pointercancel', finishDrag);

    (document.documentElement || document.body).appendChild(hostEl);
    applyPrefsToDom();
  }

  function unmountHost() {
    clearInterval(tickTimer);
    tickTimer = 0;
    clearTimeout(doneTimeout);
    doneTimeout = 0;
    showingDone = false;
    menuOpen = false;
    if (hostEl && hostEl.isConnected) hostEl.remove();
    hostEl = null;
    shadow = null;
    pillEl = null;
    menuEl = null;
  }

  function togglePauseFromOverlay() {
    if (!live || !live.active) return;
    const rem = computeRemaining(live);
    if (rem <= 0 && !live.paused) return;
    const nextPaused = !live.paused;
    const updated = {
      ...live,
      paused: nextPaused,
      remainingSec: rem,
      endAt: nextPaused ? 0 : Date.now() + rem * 1000,
      updatedAt: Date.now(),
    };
    live = updated;
    showingDone = false;
    clearTimeout(doneTimeout);
    try { chrome.storage.local.set({ [LIVE_KEY]: updated }); } catch (_) {}
    renderState();
  }

  function renderState() {
    if (hiddenOnTab) {
      unmountHost();
      return;
    }
    const shouldShow = Boolean(live && live.showOverlay && (live.active || showingDone));
    if (!shouldShow) {
      unmountHost();
      return;
    }

    ensureHost();

    const isTimer = live.timerMode === 'timer';
    const modeKey = isTimer ? 'timer' : (live.mode || 'work');
    const modeInfo = MODE_META[modeKey] || MODE_META.work;
    pillEl.style.setProperty('--accent', modeInfo.color);
    if (menuEl) menuEl.style.setProperty('--m-accent', modeInfo.color);

    const totalSec = Math.max(1, Number(live.totalSec) || 1);
    const rem = computeRemaining(live);
    const customGoal = String(live.goal || '').trim();
    const metaLabel = customGoal || modeInfo.label;

    if (live.active && !live.paused && rem <= 0) {
      if (!showingDone) {
        const sid = String(live.sessionId || live.endAt || '');
        if (sid && sid !== lastChimedSessionId) {
          lastChimedSessionId = sid;
          window.HDSfxEngine?.play('chord');
        }
      }
      showingDone = true;
      pillEl.classList.add('is-done');
      pillEl.classList.remove('is-last-min', 'is-paused');
      timeEl.textContent = '00:00';
      metaEl.textContent = isTimer ? 'Таймер завершён' : 'Сессия завершена';
      progFillEl.style.width = '0%';
      toggleBtn.style.display = 'none';
      clearInterval(tickTimer);
      tickTimer = 0;
      clearTimeout(doneTimeout);
      doneTimeout = setTimeout(() => {
        showingDone = false;
        if (!live || !live.active || computeRemaining(live) <= 0) {
          unmountHost();
        }
      }, 6000);
    } else if (showingDone && !live.active) {
      pillEl.classList.add('is-done');
      pillEl.classList.remove('is-last-min', 'is-paused');
      timeEl.textContent = '00:00';
      metaEl.textContent = isTimer ? 'Таймер завершён' : 'Сессия завершена';
      progFillEl.style.width = '0%';
      toggleBtn.style.display = 'none';
    } else {
      showingDone = false;
      pillEl.classList.remove('is-done');
      pillEl.classList.toggle('is-paused', Boolean(live.paused));
      pillEl.classList.toggle('is-last-min', !live.paused && rem > 0 && rem <= 60);
      timeEl.textContent = formatMMSS(rem);
      metaEl.textContent = live.paused ? `${metaLabel} · пауза` : metaLabel;
      const pct = Math.max(0, Math.min(100, (rem / totalSec) * 100));
      progFillEl.style.width = `${pct.toFixed(1)}%`;
      toggleBtn.style.display = '';
      toggleBtn.innerHTML = live.paused ? ICON_PLAY : ICON_PAUSE;
      toggleBtn.title = live.paused ? 'Продолжить' : 'Пауза';
      toggleBtn.setAttribute('aria-label', live.paused ? 'Продолжить' : 'Пауза');
    }

    if (!dragging) {
      applyPos(prefs.pos || live.pos || currentPos);
    }
    if (menuOpen) syncMenuControls();

    clearInterval(tickTimer);
    tickTimer = 0;
    if (live.active && !live.paused && !showingDone) {
      tickTimer = setInterval(() => {
        if (!pillEl || !live || !live.active || live.paused) {
          clearInterval(tickTimer);
          tickTimer = 0;
          return;
        }
        renderState();
      }, 500);
    }
  }

  function loadAllFromStorage() {
    try {
      chrome.storage.local.get([LIVE_KEY, PREFS_KEY], (res) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        if (res && res[PREFS_KEY]) {
          prefs = normalizePrefs(res[PREFS_KEY]);
        }
        const val = res ? res[LIVE_KEY] : null;
        if (val && typeof val === 'object') {
          if (val.sessionId && val.sessionId !== lastSessionId) {
            lastSessionId = val.sessionId;
            hiddenOnTab = false;
          }
          live = val;
          if (live.active && !live.paused && computeRemaining(live) <= 0) {
            unmountHost();
            return;
          }
          renderState();
        } else {
          live = null;
          unmountHost();
        }
      });
    } catch (_) {}
  }

  window.__ntPomoOverlayResync = loadAllFromStorage;

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;

    if (changes[PREFS_KEY] && changes[PREFS_KEY].newValue) {
      prefs = normalizePrefs(changes[PREFS_KEY].newValue);
      applyPrefsToDom();
      if (!dragging && prefs.pos) applyPos(prefs.pos);
    }

    if (changes[LIVE_KEY]) {
      const prev = live;
      const next = changes[LIVE_KEY].newValue || null;

      // Unhide automatically when a brand-new session starts or overlay is toggled back ON
      if (next && next.active && next.showOverlay) {
        const isNewSession = (next.sessionId && next.sessionId !== lastSessionId)
          || (!prev || !prev.active || !prev.showOverlay);
        if (isNewSession) {
          hiddenOnTab = false;
          if (next.sessionId) lastSessionId = next.sessionId;
        }
      }

      live = next;

      if (prev && prev.active && (!next || !next.active) && prev.showOverlay && !prev.paused && computeRemaining(prev) <= 1) {
        showingDone = true;
        live = { ...prev, active: false, remainingSec: 0 };
        renderState();
        clearTimeout(doneTimeout);
        doneTimeout = setTimeout(() => {
          showingDone = false;
          if (!live || !live.active) unmountHost();
        }, 6000);
        return;
      }
      renderState();
    }
  });

  // Close right-click menu on outside click or Escape
  document.addEventListener('pointerdown', (e) => {
    if (!menuOpen) return;
    if (hostEl && e.composedPath && e.composedPath().includes(menuEl)) return;
    closeMenu();
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menuOpen) {
      closeMenu();
    }
  }, true);

  // Re-sync when tab becomes visible, focused, or exits fullscreen (guarantees capsule never gets lost)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') loadAllFromStorage();
  });
  window.addEventListener('focus', () => loadAllFromStorage());
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) loadAllFromStorage();
  });

  window.addEventListener('resize', () => {
    if (pillEl && currentPos) applyPos(currentPos);
    if (menuOpen) closeMenu();
  });

  loadAllFromStorage();
})();
